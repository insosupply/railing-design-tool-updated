// drawing.js - Handles Konva drawing logic and events

import * as state from './state.js';
import * as config from './config.js';
import * as utils from './utils.js';
import { createGroupAndTransformer, updateDimLabelVisuals } from './transformer.js';
import { generateBOM } from './bom.js';

// Keep preview element variables accessible in the module scope
let previewLine, alignmentGuide, snapCircle, previewLabel, labelTag, labelText;
let stairPreviewShape = null; // Variable for the stair preview

// *** ADDED: Variables for drag differentiation ***
let isDraggingStage = false;
let startDragPos = null;
let clickStartTime = 0;
const CLICK_THRESHOLD_MS = 200; // Milliseconds to differentiate click from held press for drag
const CLICK_THRESHOLD_PX = 3; // Pixels to differentiate click from drag

// --- NEW FUNCTION: To create or reset preview elements ---
export function createOrResetPreviewElements() {
    if (!state.layer) {
        console.error("createOrResetPreviewElements: Layer not ready!");
        return;
    }
    console.log("Creating/Resetting Preview elements...");

    // Destroy existing preview elements first to prevent duplicates
    // *** FIXED: Iterate over the collection returned by find() ***
    state.layer.find('.previewLine').forEach(node => node.destroy());
    state.layer.find('.alignmentGuide').forEach(node => node.destroy());
    state.layer.find('.snapCircle').forEach(node => node.destroy());
    state.layer.find('.previewLabel').forEach(node => node.destroy());
    state.layer.find('.stairPreview').forEach(node => node.destroy()); // Use name assigned below

    // Recreate preview elements
    previewLine = new Konva.Line({ stroke: 'gray', strokeWidth: 2, dash: [4, 4], lineCap: 'round', listening: false, name:'previewLine' });
    alignmentGuide = new Konva.Line({ stroke: 'gray', strokeWidth: 1, dash: [4, 2], visible: false, listening: false, name: 'alignmentGuide' });
    snapCircle = new Konva.Circle({ radius: 6, fill: 'green', visible: false, listening: false, name: 'snapCircle' });
    previewLabel = new Konva.Label({ visible: false, listening: false, name: 'previewLabel' });
    labelTag = new Konva.Tag({ fill: 'rgba(255, 255, 255, 0.8)', stroke: 'black', strokeWidth: 0.5, cornerRadius: 4 });
    labelText = new Konva.Text({ fontSize: 12, padding: 4, fill: 'black' });

    // Rebuild label structure
    previewLabel.add(labelTag);
    previewLabel.add(labelText);

    // Set stairPreviewShape to null initially, it gets created on demand in mousemove
    stairPreviewShape = null;

    // Add new elements to the layer
    state.layer.add(previewLine, previewLabel, alignmentGuide, snapCircle);
    state.layer.batchDraw(); // Draw the layer after adding new elements
    console.log("Preview elements recreated and added to layer.");
}


export function initializeDrawing() {
    if (!state.layer) { console.error("initializeDrawing: Layer not ready!"); return;}
    console.log("Initializing Drawing module...");

    // *** MODIFIED: Call the new function to create previews ***
    createOrResetPreviewElements();

    attachStageListeners();

    // Listener to deselect stair/transformer when clicking background
    state.stage.on('click tap', function (e) {
        // Check if it was a drag using timestamp (handleMouseUp handles distance check)
        const timeDiff = Date.now() - clickStartTime;
        if (timeDiff > CLICK_THRESHOLD_MS) {
             // console.log("Background click ignored (drag by time)");
             return;
        }

        if (e.target === state.stage) {
            console.log("Background clicked");
            let redrawNeeded = false;
            if (state.selectedStairGroup) {
                console.log("Deselecting stair group");
                state.setSelectedStairGroup(null);
                redrawNeeded = true;
            }
            // Deselect main railing transformer ONLY if clicking background
            if (state.transformer && state.transformer.nodes().length > 0) {
                 console.log("Deselecting main transformer");
                 state.transformer.nodes([]);
                 redrawNeeded = true;
            }
            if(redrawNeeded && state.layer) state.layer.batchDraw();
        }
    });
}


function attachStageListeners() {
    if (!state.stage) { console.error("attachStageListeners: Stage not ready!"); return; }
    // Ensure old listeners are removed
    state.stage.off('mousemove mousedown mouseup click tap contextmenu');
    // Add new listeners
    state.stage.on('mousemove', handleMouseMove);
    state.stage.on('mousedown', handleMouseDown);
    state.stage.on('mouseup', handleMouseUp);
    // Keep click/tap for background deselect, stair select, delete button
    // state.stage.on('click tap', handleClick); // We have a specific one in initializeDrawing now
    // Prevent context menu
    state.stage.on('contextmenu', (e) => e.evt.preventDefault());
    console.log("Drawing listeners attached to stage.");
}


function handleMouseDown(e) {
    if (!state.stage || !state.layer) return;
    const pos = state.stage.getPointerPosition();
    if (!pos) return;

    clickStartTime = Date.now(); // Record time for drag detection
    startDragPos = pos; // Record position for drag detection

    // Prevent drawing/dragging initiation if clicking on interactive elements
    const target = e.target;
    const targetParent = target.getParent();
    if (target.hasName('stair') || target.hasName('stairGroup') || targetParent?.hasName('stairGroup') ||
        target.hasName('deleteButton') || targetParent?.hasName('deleteButton') ||
        targetParent instanceof Konva.Transformer || target.hasName('railingShape') || targetParent?.hasName('railingShape')) {
         console.log("MouseDown on interactive element, preventing drag/draw start.");
         isDraggingStage = false; // Ensure this is false if clicking on objects
        // Allow the click event to propagate for selection/deletion handled by those objects/stage
        return;
    }

    // If not clicking on interactive elements, assume stage drag might start
    isDraggingStage = true; // Set flag initially true if background is pressed
    console.log("MouseDown on background, potentially starting stage drag at:", startDragPos);

    // Do NOT start drawing here, wait for mouseup to confirm it wasn't a drag
}

function handleMouseUp(e) {
    if (!state.stage || !state.layer) { console.error("handleMouseUp: Stage or Layer not ready!"); return; }
    const endPos = state.stage.getPointerPosition();
    if (!endPos) { console.error("handleMouseUp: Failed to get pointer position!"); return; }

    const timeDiff = Date.now() - clickStartTime;
    let dist = 0;
    if (startDragPos) {
        dist = Math.hypot(endPos.x - startDragPos.x, endPos.y - startDragPos.y);
    }

    // Determine if it was a click or a drag
    const wasClick = timeDiff < CLICK_THRESHOLD_MS && dist < CLICK_THRESHOLD_PX;

    // *** DEBUG LOGGING ***
    console.log(`handleMouseUp: wasClick=${wasClick} (time=${timeDiff}ms, dist=${dist.toFixed(1)}px), isDraggingStage=${isDraggingStage}, stairModeActive=${state.stairModeActive}`);

    // Reset dragging flags *after* checking wasClick
    const dragJustEnded = isDraggingStage; // Store before resetting
    isDraggingStage = false;
    startDragPos = null; // Reset start position tracker

    if (!wasClick) {
        console.log("handleMouseUp: Detected drag, ignoring click actions.");
        if (dragJustEnded) {
             // Optional: Actions after stage drag ends (like updating something)
        }
        // Make sure previews are visible again after drag stops
        if (state.layer) state.layer.batchDraw();
        return; // Don't process as a click if it was a drag
    }

    // --- Handle Click Actions (since wasClick is true) ---
    console.log("handleMouseUp: Processing click action."); // *** DEBUG LOGGING ***

    // Prevent actions if clicking on interactive elements (handled by their own listeners)
    const target = e.target;
    const targetParent = target.getParent();
     if (target.hasName('stair') || target.hasName('stairGroup') || targetParent?.hasName('stairGroup') ||
         target.hasName('deleteButton') || targetParent?.hasName('deleteButton') ||
         targetParent instanceof Konva.Transformer || target.hasName('railingShape') || targetParent?.hasName('railingShape')) {
          console.log("handleMouseUp: Click on interactive element, action handled elsewhere.");
         return;
     }

     // Handle Stair Placement Click
     if (state.stairModeActive) {
         console.log("handleMouseUp: In stair mode, attempting stair placement."); // *** DEBUG LOGGING ***
         // Check preview visibility *before* the click logic might hide it
         const previewWasVisible = stairPreviewShape?.visible();
         if (previewWasVisible) {
            placeStair(endPos); // Call dedicated function
         } else {
             console.log("handleMouseUp: Stair placement click ignored, preview not visible/active.")
         }
         return; // Exit after attempting stair placement
     }

     // Handle Normal Drawing Click
     // *** DEBUG LOGGING: Check state right before the condition ***
     console.log(`handleMouseUp: Checking drawing condition: state.isDrawing = ${state.isDrawing}`);
     if (state.isDrawing) {
          // *** DEBUG LOGGING: Confirming call to addDrawingPoint ***
          console.log("handleMouseUp: Condition met. Calling addDrawingPoint at:", endPos);
          addDrawingPoint(endPos); // Call dedicated function
          return; // Exit after drawing point
     } else {
          // *** DEBUG LOGGING: Log if drawing condition fails ***
          console.log("handleMouseUp: Drawing condition failed (state.isDrawing is false).");
     }

     // If it was a click on the background but not drawing/placing stairs
     console.log("handleMouseUp: Click on background, no drawing action taken.");
}


function handleMouseMove() {
    // *** FIXED: Simplified guard clause - only check stage existence ***
    if (!state.stage) return;

    const pos = state.stage.getPointerPosition();
    if (!pos) return;

    // --- Handle Stage Dragging ---
    // if (isDraggingStage && startDragPos) { ... } // Logic removed for brevity

    // --- Handle Previews (if not dragging stage) ---
    let redrawNeeded = false;

    // *** IMPORTANT: Check if preview elements exist before using them ***
    if (!previewLine || !alignmentGuide || !snapCircle || !previewLabel) {
        // console.warn("handleMouseMove: Preview elements not initialized, skipping preview logic.");
        return;
    }


    if (state.stairModeActive) {
        // --- Stair Preview Logic ---
        // Ensure non-stair previews are hidden
        if (previewLine?.visible()) { previewLine.visible(false); redrawNeeded = true; }
        if (previewLabel?.visible()) { previewLabel.visible(false); redrawNeeded = true; }
        if (alignmentGuide?.visible()) { alignmentGuide.visible(false); redrawNeeded = true; }
        if (snapCircle?.visible()) { snapCircle.visible(false); redrawNeeded = true; }

        // Find closest segment
        let closestDist = Infinity;
        let closestSegmentData = null;
        state.segments.forEach(segData => {
            if (segData.isStair || segData.length < 1) return; // Don't snap to stairs or tiny segments
            const dist = utils.pointToLineDistance(pos, segData.start, segData.end);
            if (dist < closestDist) {
                closestDist = dist;
                closestSegmentData = segData;
            }
        });

        if (closestSegmentData && closestDist < 50) { // Threshold
            // Calculate stair shape points (logic unchanged)
            const dx = closestSegmentData.end.x - closestSegmentData.start.x;
            const dy = closestSegmentData.end.y - closestSegmentData.start.y;
            const len = Math.sqrt(dx * dx + dy * dy);
            const points = [];
            const { run, quantity, width } = state.stairParams;
            const stairPixelWidth = width * config.PIXELS_PER_INCH;
            const stairPixelLength = run * quantity * config.PIXELS_PER_INCH;
            const projPoint = utils.projectPointOnLine(pos, closestSegmentData.start, closestSegmentData.end);
            const lineAngle = Math.atan2(dy, dx);
            const snapRadians = (15 * Math.PI) / 180;
            const snappedAngle = Math.round(lineAngle / snapRadians) * snapRadians;
            const rotatedPerpX = -Math.sin(snappedAngle);
            const rotatedPerpY = Math.cos(snappedAngle);
            const mouseDirection = (pos.x - projPoint.x) * rotatedPerpX + (pos.y - projPoint.y) * rotatedPerpY;
            const isMouseAboveLine = mouseDirection > 0;
            const rotatePoint = (x, y, cx, cy, angle) => ({
                x: cx + (x - cx) * Math.cos(angle) - (y - cy) * Math.sin(angle),
                y: cy + (x - cx) * Math.sin(angle) + (y - cy) * Math.cos(angle)
            });
            // Simplified points definition for example
            const basePoints = isMouseAboveLine ?
                [{ x: stairPixelWidth/2, y: 0 },{ x: stairPixelWidth/2, y: -stairPixelLength },{ x: -stairPixelWidth/2, y: -stairPixelLength },{ x: -stairPixelWidth/2, y: 0 }] :
                [{ x: -stairPixelWidth/2, y: 0 },{ x: -stairPixelWidth/2, y: stairPixelLength },{ x: stairPixelWidth/2, y: stairPixelLength },{ x: stairPixelWidth/2, y: 0 }];

            basePoints.forEach(point => {
                const rotated = rotatePoint(point.x, point.y, 0, 0, snappedAngle);
                points.push(projPoint.x + rotated.x, projPoint.y + rotated.y);
            });

            // Update or create preview shape
            if (!stairPreviewShape) {
                // Create if it doesn't exist (could have been reset)
                stairPreviewShape = new Konva.Line({
                    points: points, stroke: 'blue', fill: 'rgba(0,0,255,0.1)', strokeWidth: 2,
                    closed: true, dash: [5, 5], listening: false, name: 'stairPreview' // Assign name here
                });
                state.layer.add(stairPreviewShape); // Add to layer
            } else {
                stairPreviewShape.points(points);
            }
            if (!stairPreviewShape.visible()) { stairPreviewShape.visible(true); redrawNeeded = true;}
        } else { // Mouse not close to any segment
            if (stairPreviewShape && stairPreviewShape.visible()) {
                stairPreviewShape.visible(false); redrawNeeded = true;
            }
        }
    } else if (state.isDrawing && state.points.length >= 1) {
        // --- Standard Drawing Preview Logic ---
        // Ensure stair preview is hidden
        if (stairPreviewShape && stairPreviewShape.visible()) { stairPreviewShape.visible(false); redrawNeeded = true; }
        if (state.stage?.container()) state.stage.container().style.cursor = 'default'; // Reset cursor if needed

        const start = state.points[state.points.length - 1];
        let end = utils.snapToAngle(start, pos); // Use current mouse pos
        const first = state.points[0];
        const distToFirst = Math.hypot(end.x - first.x, end.y - first.y);
        const shouldSnapToStart = state.points.length > 1 && distToFirst < config.CLOSE_SNAP_THRESHOLD;
        let snapToX = false; let snapToY = false;

        // Check alignment snaps to first point axes
        if (state.points.length > 0) {
            if (Math.abs(pos.x - first.x) < config.SNAP_THRESHOLD) { end.x = first.x; snapToX = true; }
            if (Math.abs(pos.y - first.y) < config.SNAP_THRESHOLD) { end.y = first.y; snapToY = true; }
        }

        // Check closing snap (overrides axis/angle snap if close enough)
        if (shouldSnapToStart) {
            end = { x: first.x, y: first.y }; // Final endpoint is the first point
            if (!snapCircle.visible()) { snapCircle.position(first).visible(true); redrawNeeded = true; }
            if (alignmentGuide.visible()) { alignmentGuide.visible(false); redrawNeeded = true; }
        } else { // Normal drawing or axis snapping
            if (snapCircle.visible()) { snapCircle.visible(false); redrawNeeded = true; }
            // Show alignment guide based on original pos, not angle-snapped 'end'
            if (snapToX || snapToY) {
                let guidePoints = snapToX ? [first.x, first.y, first.x, pos.y] : [first.x, first.y, pos.x, first.y];
                alignmentGuide.points(guidePoints);
                if (!alignmentGuide.visible()) { alignmentGuide.visible(true); redrawNeeded = true; }
            } else {
                if (alignmentGuide.visible()) { alignmentGuide.visible(false); redrawNeeded = true; }
            }
        }

        // Update preview line using the potentially snapped 'end' point
        previewLine.points([start.x, start.y, end.x, end.y]);
        if(!previewLine.visible()) { previewLine.visible(true); redrawNeeded = true; }

        // Update preview label
        const dx = end.x - start.x; const dy = end.y - start.y;
        const lengthPixels = Math.sqrt(dx * dx + dy * dy);
        const dimension = utils.formatInchesToFeetAndInches(lengthPixels);
        const angleDegrees = Math.round(utils.getLineAngleDegrees(start, end));
        const angleText = lengthPixels > 1 ? ` | ${angleDegrees}°` : '';
        // Ensure labelText exists before setting text
        if (labelText) labelText.text(`${dimension}${angleText}`); else console.error("labelText is missing!");
        const midX = (start.x + end.x) / 2; const midY = (start.y + end.y) / 2;
        previewLabel.position({ x: midX + 5, y: midY - 15 });
        const labelShouldBeVisible = lengthPixels > 1;
        if (previewLabel.visible() !== labelShouldBeVisible) {
            previewLabel.visible(labelShouldBeVisible); redrawNeeded = true;
        }

    } else {
        // --- Neither drawing nor stair mode active: Hide all previews ---
        if (previewLine?.visible()) { previewLine.visible(false); redrawNeeded = true; }
        if (previewLabel?.visible()) { previewLabel.visible(false); redrawNeeded = true; }
        if (alignmentGuide?.visible()) { alignmentGuide.visible(false); redrawNeeded = true; }
        if (snapCircle?.visible()) { snapCircle.visible(false); redrawNeeded = true; }
        if (stairPreviewShape && stairPreviewShape.visible()) { stairPreviewShape.visible(false); redrawNeeded = true; }
        if (state.stage?.container()) state.stage.container().style.cursor = 'default';
    }

    // Batch draw if any visibility changes occurred
    if (redrawNeeded && state.layer) {
        state.layer.batchDraw();
    }
 }


function addDrawingPoint(pos) {
     if (!state.isDrawing) { console.log("addDrawingPoint: Exit because isDrawing is false."); return; }
     if (!state.layer) { console.error("addDrawingPoint: Layer not ready!"); return; }
     console.log("addDrawingPoint: Adding point at:", pos); // Changed log

     // *** Check if preview elements exist before trying to hide them ***
     if (!previewLine || !previewLabel || !alignmentGuide || !snapCircle) {
         console.warn("addDrawingPoint: Preview elements not ready, cannot hide them reliably.");
     }


    // First click
    if (state.points.length === 0) {
        console.log("addDrawingPoint: Processing first point.");
        state.addPoint({ x: pos.x, y: pos.y });
        const startMarker = new Konva.Circle({ x: pos.x, y: pos.y, radius: 3, fill: 'black', name: 'startMarker' });
        try {
            state.layer.add(startMarker);
            state.layer.batchDraw(); // Use batchDraw
            console.log("addDrawingPoint: First point marker added.");
         }
        catch(error) { console.error("addDrawingPoint: Error adding/drawing first point marker:", error); }
        return; // Exits the function here
    }

    // Subsequent clicks
    console.log("addDrawingPoint: Processing subsequent point.");
    const start = state.points[state.points.length - 1];
    let end = utils.snapToAngle(start, pos); // Apply angle snapping first
    const first = state.points[0];

    // Apply axis snapping to first point
    if (state.points.length > 0) {
         if (Math.abs(pos.x - first.x) < config.SNAP_THRESHOLD) { end.x = first.x; }
         if (Math.abs(pos.y - first.y) < config.SNAP_THRESHOLD) { end.y = first.y; }
     }
    // Check for closing snap (overrides axis snap if close enough)
    const distToFirst = Math.hypot(end.x - first.x, end.y - first.y);
    const isClosing = state.points.length > 1 && distToFirst < config.CLOSE_SNAP_THRESHOLD;

    if (isClosing) {
        console.log("addDrawingPoint: Closing shape.");
        end = first; // Snap precisely to the first point
        state.setIsClosed(true);
        state.setIsDrawing(false);
        // Hide previews explicitly on close (check existence first)
        if (snapCircle?.visible()) snapCircle.visible(false);
        if (alignmentGuide?.visible()) alignmentGuide.visible(false);
        if (previewLine?.visible()) previewLine.visible(false);
        if (previewLabel?.visible()) previewLabel.visible(false);
    }

    // Prevent zero-length segments (check after all snapping)
    if (Math.hypot(end.x - start.x, end.y - start.y) < 1) {
        console.log("addDrawingPoint: Skipping zero-length segment.");
        // If closing, still finalize the shape
        if (isClosing) {
             console.log("addDrawingPoint: Finalizing zero-length closing segment.");
             if (state.isClosed) {
                 console.log("addDrawingPoint: Calling createGroupAndTransformer and generateBOM.");
                 createGroupAndTransformer();
                 generateBOM();
             }
             if(state.layer) state.layer.batchDraw();
        }
        return; // Don't draw zero-length line unless it's the closing one
    }

    // --- Create Line, Label, and Segment Data ---
     let line; // Declare line variable here
    try {
        console.log("addDrawingPoint: Creating line.");
        line = new Konva.Line({ // Assign to line here
            points: [start.x, start.y, end.x, end.y],
            stroke: 'black', strokeWidth: 3, lineCap: 'round',
            name: 'segment', strokeScaleEnabled: false // Important for transform
        });
        // Don't add line to layer yet if we are closing, wait for createGroupAndTransformer
        if (!isClosing) {
             state.layer.add(line);
        }
        state.addDrawnLine(line); // Add reference to array always
    } catch (error) { console.error("addDrawingPoint: Error creating/adding line:", error); return; }

    const lengthPixelsFinal = Math.hypot(end.x - start.x, end.y - start.y);
    const segmentData = { start: {...start}, end: {...end}, length: lengthPixelsFinal, isStair: false, konvaLine: line }; // *** Store ref to konva line ***
    state.addSegment(segmentData);

     // Add the end point to the points array (unless closing, where 'end' is the same as 'first')
     if (!isClosing) {
         state.addPoint(end);
     }
     console.log("addDrawingPoint: Updated state arrays (Segment, Point).");

    // --- Create Label ---
    try {
        console.log("addDrawingPoint: Creating label.");
        const dimensionLabel = createDimensionLabel(start, end, lengthPixelsFinal); // Use helper
        segmentData.konvaLabel = dimensionLabel; // *** Store ref to konva label ***
        state.addDimensionLabel(dimensionLabel); // Add reference

        // Don't add label to layer yet if we are closing
         if (!isClosing) {
             state.layer.add(dimensionLabel);
         }
         console.log("addDrawingPoint: Added label reference.");
    } catch(error) { console.error("addDrawingPoint: Error creating/adding label:", error); }


    // --- Finalize Click ---
    if (state.isClosed) {
        console.log("addDrawingPoint: Calling createGroupAndTransformer and generateBOM.");
        createGroupAndTransformer(); // This will add lines/labels to group/layer
        generateBOM();
    } else {
        // Reset preview explicitly after adding a point (check existence first)
        if (previewLine) previewLine.points([]).visible(false);
        if (previewLabel) previewLabel.visible(false);
        if (alignmentGuide) alignmentGuide.visible(false);
        if (snapCircle) snapCircle.visible(false);
    }
    console.log("addDrawingPoint: Reaching end, calling batchDraw.");
    if(state.layer) state.layer.batchDraw();
}


function createDimensionLabel(start, end, lengthPixels) {
     const dimensionText = utils.formatInchesToFeetAndInches(lengthPixels);
     let lineAngleDeg = utils.getLineAngleDegrees(start, end);
     let initialRotation = lineAngleDeg;
     const isVertical = Math.abs(end.x - start.x) < 0.1; // Check if line is visually vertical

     // Adjust rotation for readability
     if (isVertical) {
         initialRotation = -90; // Make vertical labels read bottom-to-top
     } else if (Math.abs(lineAngleDeg) > 95) { // If angle is > 95 or < -95
         initialRotation += 180; // Flip upside-down labels
     }

     const midPoint = utils.getMidpoint(start, end);
     const labelTagInstance = new Konva.Tag({ fill: 'white', stroke: 'white', strokeWidth: 1, cornerRadius: 2 });
     const labelTextInstance = new Konva.Text({ text: dimensionText, fontSize: 10, padding: 2, fill: 'black' });
     const dimensionLabel = new Konva.Label({
         x: midPoint.x, y: midPoint.y,
         rotation: initialRotation,
         name: 'dimensionLabel',
         listening: false // Labels themselves don't need clicks
     });
     dimensionLabel.add(labelTagInstance);
     dimensionLabel.add(labelTextInstance);

     // Calculate offset AFTER adding text to get correct size
     dimensionLabel.offset({
         x: dimensionLabel.width() / 2,
         y: dimensionLabel.height() / 2
     });

     // Store references to the points for easier updates/finding later
     dimensionLabel.startPointRef = start;
     dimensionLabel.endPointRef = end;

     return dimensionLabel;
}


function placeStair(pos) {
    // Check if stair preview exists and is visible before proceeding
    if (!state.layer || !stairPreviewShape?.visible()) {
         console.log("placeStair aborted: layer missing or preview not visible");
         return; // Guard clauses
    }

    // Find the segment data that was used for the preview
    let closestDist = Infinity;
    let segmentToSplitData = null;
    let segmentToSplitIndex = -1; // Keep track of index

    state.segments.forEach((segData, index) => {
        if (segData.isStair || segData.length < 1) return; // Avoid splitting stairs or tiny segments
        const dist = utils.pointToLineDistance(pos, segData.start, segData.end);
        if (dist < closestDist) {
            closestDist = dist;
            segmentToSplitData = segData;
            segmentToSplitIndex = index;
        }
    });

    if (!segmentToSplitData || closestDist >= 50) {
        console.warn("Stair placement click too far from any segment.");
         // Hide preview explicitly if placement fails
         if (stairPreviewShape) stairPreviewShape.visible(false);
         if (state.layer) state.layer.batchDraw();
        return; // Click was not close enough to a segment
    }

    console.log("Placing stairs on segment:", segmentToSplitData, "at index:", segmentToSplitIndex);

    // Get the current preview points
    const stairPoints = stairPreviewShape.points();
    const stairPixelWidth = state.stairParams.width * config.PIXELS_PER_INCH;
    const projPoint = utils.projectPointOnLine(pos, segmentToSplitData.start, segmentToSplitData.end); // Projected center

    // Get the original Konva line and label associated with this segment data
    const originalLine = segmentToSplitData.konvaLine; // Use stored reference
    const originalLabel = segmentToSplitData.konvaLabel; // Use stored reference

    // --- Create the Stair Group and Shape ---
    const stairGroup = new Konva.Group({
        x: projPoint.x, y: projPoint.y,
        draggable: true,
        name: 'stairGroup'
    });

    // Calculate stair points relative to the group's origin (projPoint)
    const relativeStairPoints = [];
    for (let i = 0; i < stairPoints.length; i += 2) {
        relativeStairPoints.push(stairPoints[i] - projPoint.x);
        relativeStairPoints.push(stairPoints[i + 1] - projPoint.y);
    }
    const stairShape = new Konva.Line({
        points: relativeStairPoints,
        stroke: 'black', fill: '#f0f0f0', strokeWidth: 2,
        closed: true, name: 'stair'
    });
    stairGroup.add(stairShape);

    // *** Create Delete Button for the Stair ***
     const stairBounds = stairShape.getClientRect({relativeTo: stairGroup}); // Calculate bounds *before* adding button
     const deleteButtonSize = 16; // Diameter of button background
     const deleteButtonOffset = 8; // Offset from corner

    const deleteButton = new Konva.Label({
         // Position top-right relative to stair shape bounds
         x: stairBounds.x + stairBounds.width + deleteButtonOffset,
         y: stairBounds.y - deleteButtonOffset,
         opacity: 1,
         visible: false, // Initially hidden
         name: 'deleteButton'
     });

    deleteButton.add(new Konva.Tag({
        fill: '#ff4444', // Red background
        cornerRadius: deleteButtonSize / 2, // Make it circular
    }));
    deleteButton.add(new Konva.Text({
        text: 'X',
        fontSize: 12, fontStyle: 'bold', fill: 'white',
        padding: 2, // Adjust padding for visual centering
        width: deleteButtonSize, height: deleteButtonSize, // Ensure circle by matching Tag size
        align: 'center', verticalAlign: 'middle'
    }));
    // Set offset for centering the label origin on the visual center
    deleteButton.offset({ x: deleteButtonSize / 2, y: deleteButtonSize / 2 });

    // Add delete action listener
    deleteButton.on('click tap', (e) => {
        e.cancelBubble = true; // Prevent click bubbling
        console.log("Delete button clicked for stair:", stairGroup);
        handleDeleteStair(stairGroup);
    });
    stairGroup.add(deleteButton); // Add button to the group


    // Add click listener to the stair group itself for selection
    stairGroup.on('click tap', (e) => {
         e.cancelBubble = true; // Prevent click bubbling to the stage
         console.log("Stair clicked:", stairGroup);
         state.setSelectedStairGroup(stairGroup); // Select this stair
     });

    state.layer.add(stairGroup); // Add group to layer

    // --- Split the Original Segment ---
    // Destroy original Konva objects
    if (originalLine) {
        const lineIndex = state.drawnLines.indexOf(originalLine);
        if (lineIndex > -1) state.drawnLines.splice(lineIndex, 1);
        originalLine.destroy();
    } else { console.warn("Original Konva line not found for split."); }

    if (originalLabel) {
        const labelIndex = state.dimensionLabels.indexOf(originalLabel);
        if (labelIndex > -1) state.dimensionLabels.splice(labelIndex, 1);
        originalLabel.destroy();
    } else { console.warn("Original Konva label not found for split."); }

    // Remove original segment data from state array
    if (segmentToSplitIndex !== -1) {
        state.segments.splice(segmentToSplitIndex, 1);
    } else {
        console.error("Segment data to split not found in state array!");
        stairGroup.destroy(); // Clean up partially added stair
        if(state.layer) state.layer.draw();
        return;
    }

    // Calculate unit vector of the original segment
    const dx = segmentToSplitData.end.x - segmentToSplitData.start.x;
    const dy = segmentToSplitData.end.y - segmentToSplitData.start.y;
    const segLength = Math.sqrt(dx * dx + dy * dy);
    const unitX = segLength === 0 ? 0 : dx / segLength;
    const unitY = segLength === 0 ? 0 : dy / segLength;

    // Calculate split points
    const startLineEndPoint = {
        x: projPoint.x - (unitX * stairPixelWidth / 2),
        y: projPoint.y - (unitY * stairPixelWidth / 2)
    };
    const endLineStartPoint = {
        x: projPoint.x + (unitX * stairPixelWidth / 2),
        y: projPoint.y + (unitY * stairPixelWidth / 2)
    };

    // --- Create New Segments (Line, Label, Data) ---
    let startLine, endLine;
    let startLabel, endLabel;
    let startSegmentData, endSegmentData;
    const segmentsToAdd = []; // Collect new segments to add in order

    // Create Start Segment (if long enough)
    const startDist = Math.hypot(startLineEndPoint.x - segmentToSplitData.start.x, startLineEndPoint.y - segmentToSplitData.start.y);
    if (startDist > 1) { // Threshold
        startLine = new Konva.Line({
            points: [segmentToSplitData.start.x, segmentToSplitData.start.y, startLineEndPoint.x, startLineEndPoint.y],
            stroke: 'black', strokeWidth: 3, name: 'segment', strokeScaleEnabled: false
        });
        startLabel = createDimensionLabel(segmentToSplitData.start, startLineEndPoint, startDist);
        startSegmentData = {
            start: { ...segmentToSplitData.start }, // Clone points
            end: { ...startLineEndPoint },
            length: startDist, isStair: false,
            konvaLine: startLine, konvaLabel: startLabel
        };
        segmentsToAdd.push(startSegmentData);
        state.addDrawnLine(startLine);
        state.addDimensionLabel(startLabel);
    } else { startSegmentData = null; startLine = null; startLabel = null;}

    // Create End Segment (if long enough)
    const endDist = Math.hypot(segmentToSplitData.end.x - endLineStartPoint.x, segmentToSplitData.end.y - endLineStartPoint.y);
    if (endDist > 1) { // Threshold
        endLine = new Konva.Line({
            points: [endLineStartPoint.x, endLineStartPoint.y, segmentToSplitData.end.x, segmentToSplitData.end.y],
            stroke: 'black', strokeWidth: 3, name: 'segment', strokeScaleEnabled: false
        });
        endLabel = createDimensionLabel(endLineStartPoint, segmentToSplitData.end, endDist);
        endSegmentData = {
            start: { ...endLineStartPoint },
            end: { ...segmentToSplitData.end },
            length: endDist, isStair: false,
            konvaLine: endLine, konvaLabel: endLabel
        };
        segmentsToAdd.push(endSegmentData);
        state.addDrawnLine(endLine);
        state.addDimensionLabel(endLabel);
    } else { endSegmentData = null; endLine = null; endLabel = null;}

    // --- Update State and Attach References ---
    if (segmentToSplitIndex !== -1) {
        state.segments.splice(segmentToSplitIndex, 0, ...segmentsToAdd);
    } else { // Fallback
        console.error("Original segment index lost during split operation. Appending new segments.");
        state.segments.push(...segmentsToAdd);
    }

    // Add Konva lines and labels to the railingGroup or layer
    segmentsToAdd.forEach(seg => {
        const line = seg.konvaLine;
        const label = seg.konvaLabel;
        if (line) {
             if (state.railingGroup) state.railingGroup.add(line);
             else state.layer.add(line);
        }
         if(label) {
             state.layer.add(label); // Always add labels to layer? Or group? Layer seems safer.
             label.moveToTop();
         }
    });

    // Store references ON THE STAIR GROUP for deletion/merging later
    stairGroup.startSegmentDataRef = startSegmentData; // May be null
    stairGroup.endSegmentDataRef = endSegmentData;     // May be null
    stairGroup.originalSegmentStart = { ...segmentToSplitData.start }; // Clone
    stairGroup.originalSegmentEnd = { ...segmentToSplitData.end }; // Clone

    // --- Set Drag Behavior for Stair Group ---
    stairGroup.dragBoundFunc(function(pos) {
        const proj = utils.projectPointOnLine(pos, this.originalSegmentStart, this.originalSegmentEnd);
        return proj; // TODO: Add bounds check?
    });

    stairGroup.on('dragmove', function() { handleStairDragMove(this); }); // Use helper
    stairGroup.on('dragend', function() { generateBOM(); }); // Update BOM after dragging

    // --- Finalize Stair Placement ---
    state.setStairModeActive(false); // Exit stair mode
    if (!state.isClosed) { state.setIsDrawing(true); } // Re-enable drawing if shape open
    else { // Keep transformer active if shape closed
        if (state.transformer && state.railingGroup) {
            state.transformer.nodes([state.railingGroup]); state.transformer.forceUpdate();
        }
    }
    if (state.stage?.container()) state.stage.container().style.cursor = 'default'; // Reset cursor
    // Hide previews after successful placement
    if (stairPreviewShape) { stairPreviewShape.visible(false); }


    generateBOM();
    updateDimLabelVisuals(); // Update all labels
    if(state.layer) state.layer.draw();
    console.log("Stair placement complete. Segments:", state.segments.map(s => ({ start: s.start, end: s.end })));
}


function handleStairDragMove(stairGroup) {
    const projPoint = stairGroup.position(); // Current constrained position
    const stairWidth = state.stairParams.width * config.PIXELS_PER_INCH;

    const startSegmentData = stairGroup.startSegmentDataRef;
    const endSegmentData = stairGroup.endSegmentDataRef;
    const startLine = startSegmentData?.konvaLine;
    const endLine = endSegmentData?.konvaLine;

    const segStartX = stairGroup.originalSegmentStart.x; const segStartY = stairGroup.originalSegmentStart.y;
    const segEndX = stairGroup.originalSegmentEnd.x; const segEndY = stairGroup.originalSegmentEnd.y;
    const dx = segEndX - segStartX; const dy = segEndY - segStartY;
    const segLength = Math.sqrt(dx * dx + dy * dy);
    const unitX = segLength === 0 ? 0 : dx / segLength;
    const unitY = segLength === 0 ? 0 : dy / segLength;

    const startLineNewEndX = projPoint.x - unitX * (stairWidth / 2);
    const startLineNewEndY = projPoint.y - unitY * (stairWidth / 2);
    const endLineNewStartX = projPoint.x + unitX * (stairWidth / 2);
    const endLineNewStartY = projPoint.y + unitY * (stairWidth / 2);

    if (startLine && startSegmentData) {
        startLine.points([startSegmentData.start.x, startSegmentData.start.y, startLineNewEndX, startLineNewEndY]);
        startSegmentData.end = { x: startLineNewEndX, y: startLineNewEndY };
        startSegmentData.length = Math.hypot(startLineNewEndX - startSegmentData.start.x, startLineNewEndY - startSegmentData.start.y);
         if(startSegmentData.konvaLabel) {
            startSegmentData.konvaLabel.startPointRef = startSegmentData.start;
            startSegmentData.konvaLabel.endPointRef = startSegmentData.end;
         }
    }
    if (endLine && endSegmentData) {
        endLine.points([endLineNewStartX, endLineNewStartY, endSegmentData.end.x, endSegmentData.end.y]);
        endSegmentData.start = { x: endLineNewStartX, y: endLineNewStartY };
        endSegmentData.length = Math.hypot(endSegmentData.end.x - endLineNewStartX, endSegmentData.end.y - endLineNewStartY);
         if(endSegmentData.konvaLabel) {
            endSegmentData.konvaLabel.startPointRef = endSegmentData.start;
            endSegmentData.konvaLabel.endPointRef = endSegmentData.end;
         }
    }

    updateDimLabelVisuals();

    // Update delete button position dynamically
    const deleteButton = stairGroup.findOne('.deleteButton');
    if (deleteButton) {
       const stairShape = stairGroup.findOne('.stair');
       if (stairShape) {
           const bounds = stairShape.getClientRect({ relativeTo: stairGroup });
            const deleteButtonOffset = 8;
            const deleteButtonSize = 16;
            // Recalculate position based on current bounds
            deleteButton.position({
                x: bounds.x + bounds.width + deleteButtonOffset,
                y: bounds.y - deleteButtonOffset
            });
       }
    }
    if(state.layer) state.layer.batchDraw();
}


function handleDeleteStair(stairGroupToDelete) {
    console.log("Attempting to delete stair:", stairGroupToDelete);
    if (!stairGroupToDelete || !state.layer) return;

    const startSegmentData = stairGroupToDelete.startSegmentDataRef;
    const endSegmentData = stairGroupToDelete.endSegmentDataRef;
    const originalStartPoint = stairGroupToDelete.originalSegmentStart;
    const originalEndPoint = stairGroupToDelete.originalSegmentEnd;

    if (!originalStartPoint || !originalEndPoint) {
        console.error("Cannot delete stair: Missing original segment point references.");
        stairGroupToDelete.destroy(); // Still try to remove the visual element
        return;
    }

    const startLine = startSegmentData?.konvaLine;
    const startLabel = startSegmentData?.konvaLabel;
    const endLine = endSegmentData?.konvaLine;
    const endLabel = endSegmentData?.konvaLabel;

    let startIndex = -1, endIndex = -1;
    let insertionIndex = -1;

    // Find indices of segments being removed
    if (startSegmentData) startIndex = state.segments.indexOf(startSegmentData);
    if (endSegmentData) endIndex = state.segments.indexOf(endSegmentData);

    // Determine insertion index - should be the index of the first segment found
    if(startIndex !== -1) insertionIndex = startIndex;
    else if (endIndex !== -1) insertionIndex = endIndex;
    else {
        // Fallback if segment refs weren't found (shouldn't happen often with direct refs)
        console.warn("Could not find segment indices directly, attempting fallback based on points.");
        const segBeforeStart = state.segments.findIndex(seg => seg.end.x === startSegmentData?.start.x && seg.end.y === startSegmentData?.start.y);
        if (segBeforeStart !== -1) {
             insertionIndex = segBeforeStart + 1;
        } else {
             const segAfterEnd = state.segments.findIndex(seg => seg.start.x === endSegmentData?.end.x && seg.start.y === endSegmentData?.end.y);
             if (segAfterEnd !== -1) {
                 insertionIndex = segAfterEnd; // Insert *before* the segment after
             }
        }
        console.log("Fallback insertion index:", insertionIndex);
    }
    // If still not found, default to end
     if (insertionIndex === -1) {
         console.warn("Could not determine insertion index, appending merged segment.");
         insertionIndex = state.segments.length;
     }

    // Remove Stair Group, Adjacent Lines, Labels, and Data
    stairGroupToDelete.destroy(); // Remove Konva group first

    const segmentsToRemove = [startSegmentData, endSegmentData].filter(Boolean);
    segmentsToRemove.forEach(segData => {
        const index = state.segments.indexOf(segData);
        if (index > -1) {
            state.segments.splice(index, 1);
        } else {
             console.warn("Segment data not found in state array during removal:", segData);
        }
    });

    const objectsToDestroy = [startLine, startLabel, endLine, endLabel].filter(Boolean);
    objectsToDestroy.forEach(obj => {
        if (obj instanceof Konva.Line) {
            const index = state.drawnLines.indexOf(obj);
            if (index > -1) state.drawnLines.splice(index, 1);
        } else if (obj instanceof Konva.Label) {
            const index = state.dimensionLabels.indexOf(obj);
            if (index > -1) state.dimensionLabels.splice(index, 1);
        }
        obj.destroy();
    });

    // Create Merged Segment
    const mergedLength = Math.hypot(originalEndPoint.x - originalStartPoint.x, originalEndPoint.y - originalStartPoint.y);
    let mergedLine, mergedLabel, mergedSegmentData;

    if (mergedLength > 1) {
         mergedLine = new Konva.Line({
             points: [originalStartPoint.x, originalStartPoint.y, originalEndPoint.x, originalEndPoint.y],
             stroke: 'black', strokeWidth: 3, name: 'segment', strokeScaleEnabled: false
         });
         mergedLabel = createDimensionLabel(originalStartPoint, originalEndPoint, mergedLength);
         mergedSegmentData = {
             start: { ...originalStartPoint }, end: { ...originalEndPoint },
             length: mergedLength, isStair: false,
             konvaLine: mergedLine, konvaLabel: mergedLabel
         };

        // Add Merged items back to State and Konva
        state.segments.splice(insertionIndex, 0, mergedSegmentData);
        state.addDrawnLine(mergedLine);
        state.addDimensionLabel(mergedLabel);

        if (state.railingGroup) state.railingGroup.add(mergedLine);
        else state.layer.add(mergedLine);
        state.layer.add(mergedLabel);
        mergedLabel.moveToTop();
    } else {
        console.warn("Merged segment is too short, not recreating.");
        // Handle potential need to connect adjacent segments if merge is skipped
        if (insertionIndex > 0 && insertionIndex < state.segments.length) {
             const prevSeg = state.segments[insertionIndex - 1];
             const nextSeg = state.segments[insertionIndex]; // Segment that is now at insertionIndex
             if (prevSeg && nextSeg && prevSeg.konvaLine && nextSeg.konvaLine) { // Ensure segments and lines exist
                 console.log("Attempting to connect adjacent segments after deleting short merge.");
                 // Update the end point of the previous segment TO the start point of the next one
                 prevSeg.end = { ...nextSeg.start };
                 prevSeg.length = Math.hypot(prevSeg.end.x - prevSeg.start.x, prevSeg.end.y - prevSeg.start.y);
                 // Update the Konva line points for the previous segment
                 prevSeg.konvaLine.points([prevSeg.start.x, prevSeg.start.y, prevSeg.end.x, prevSeg.end.y]);

                 // Update the dimension label for the previous segment
                 if (prevSeg.konvaLabel) {
                     prevSeg.konvaLabel.startPointRef = prevSeg.start;
                     prevSeg.konvaLabel.endPointRef = prevSeg.end;
                     // TODO: Update label text and position via updateDimLabelVisuals or similar
                 }

                 // Remove the next segment data and its Konva objects
                 const nextSegIndex = state.segments.indexOf(nextSeg);
                 if (nextSegIndex > -1) state.segments.splice(nextSegIndex, 1);

                 if (nextSeg.konvaLine) {
                     const lineIdx = state.drawnLines.indexOf(nextSeg.konvaLine);
                     if (lineIdx > -1) state.drawnLines.splice(lineIdx, 1);
                     nextSeg.konvaLine.destroy();
                 }
                 if (nextSeg.konvaLabel) {
                     const labelIdx = state.dimensionLabels.indexOf(nextSeg.konvaLabel);
                     if (labelIdx > -1) state.dimensionLabels.splice(labelIdx, 1);
                     nextSeg.konvaLabel.destroy();
                 }
                 console.log("Removed next segment after merging points.");
             }
        }
    }

    // Update State and UI
    state.setSelectedStairGroup(null); // Deselect
    updateDimLabelVisuals(); // Recalculate all label positions/text
    generateBOM(); // Update BOM
    if(state.layer) state.layer.batchDraw(); // Redraw

    console.log("Stair deleted. Segments:", state.segments.map(s => ({ start: s.start, end: s.end })));
}