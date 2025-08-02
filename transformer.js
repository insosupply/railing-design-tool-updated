// transformer.js - Handles Konva transformer setup and updates

import * as state from './state.js';
import * as config from './config.js';
import * as utils from './utils.js';
import { generateBOM } from './bom.js';

export function createGroupAndTransformer() {
    if (state.railingGroup) state.railingGroup.destroy();
    if (state.transformer) state.transformer.destroy();

    const linesOnly = state.drawnLines.filter(node => node instanceof Konva.Line);
    const newGroup = new Konva.Group({ draggable: true, name: 'railingShape' });
    linesOnly.forEach((line) => {
        line.remove();
        newGroup.add(line);
    });
    state.layer.add(newGroup);
    state.setRailingGroup(newGroup);

    state.dimensionLabels.forEach(label => label.moveToTop());

    const newTransformer = new Konva.Transformer({
        nodes: [newGroup],
        keepRatio: false,
        enabledAnchors: ['top-center', 'bottom-center', 'middle-left', 'middle-right'],
        rotateEnabled: false,
        borderStroke: 'dodgerblue', anchorStroke: 'dodgerblue', anchorFill: 'white', anchorSize: 10,
        padding: config.TRANSFORMER_PADDING,
    });
    state.layer.add(newTransformer);
    state.setTransformer(newTransformer);
    newTransformer.moveToTop();

    // Attach listeners TO THE NEW GROUP
    newGroup.on('transform', updateDimLabelVisuals); // Live update
    newGroup.on('dragmove', () => { updateDimLabelVisuals(); });
    newGroup.on('transformend', handleTransformEnd);
    newGroup.on('dragend', handleDragEnd);

    const startMarker = state.layer.findOne('.startMarker');
    if (startMarker) startMarker.destroy();

    updateDimLabelVisuals(); // Initial label update
    state.layer.batchDraw();
}

function handleTransformEnd() {
    console.log("Transform Ended.");
    updateDataFromTransform();
    updateDimLabelVisuals(); // Call normally, deferring happens inside
    if (state.transformer) state.transformer.forceUpdate();
    generateBOM();
    state.layer.batchDraw();
}

function handleDragEnd() {
     console.log("Drag Ended.");
    updateDimLabelVisuals(); // Call normally, deferring happens inside
    if (state.transformer) state.transformer.forceUpdate();
    state.layer.batchDraw();
}


// *** Updated function with deferred layout updates ***
export function updateDimLabelVisuals() {
    if (!state.railingGroup || !state.layer) return;

    const lines = state.railingGroup.find('.segment');
    lines.forEach((line, index) => {
        const label = state.dimensionLabels[index]; if (!label) return;

        // --- Phase 1: Calculate values and Update Text ---
        // Recalculate values needed both now and in timeout
        const linePoints = line.points();
        const transform = line.getAbsoluteTransform();
        const lineAbsStart = transform.point({ x: linePoints[0], y: linePoints[1] });
        const lineAbsEnd = transform.point({ x: linePoints[2], y: linePoints[3] });
        const dxAbs = lineAbsEnd.x - lineAbsStart.x; const dyAbs = lineAbsEnd.y - lineAbsStart.y;
        const lengthPixelsAbs = Math.sqrt(dxAbs * dxAbs + dyAbs * dyAbs);
        const lineAngleDegAbs = utils.getLineAngleDegrees(lineAbsStart, lineAbsEnd);
        const dimensionText = utils.formatInchesToFeetAndInches(lengthPixelsAbs); // Uses rounding function via import
        const isVertical = Math.abs(dxAbs) < 0.1;
        const absMidPoint = utils.getMidpoint(lineAbsStart, lineAbsEnd);

        const textNode = label.findOne('Text');
        // Update text only if needed
        if (textNode && textNode.text() !== dimensionText) {
            textNode.text(dimensionText);
            // Text changed, layout might need recalculation by Konva
        }

        // --- Phase 2: Defer layout-dependent updates ---
        // Use setTimeout to push rotation/offset/position to the next tick
        setTimeout(() => {
            try {
                // Check if label was destroyed or removed before timeout runs
                // Also check if its layer still exists
                if (!label || !label.getLayer()) return;

                let targetRotation = lineAngleDegAbs; // Use angle calculated before timeout
                if (isVertical) { // Use isVertical calculated before timeout
                    targetRotation = -90;
                } else {
                    if (Math.abs(lineAngleDegAbs) > 95) { targetRotation += 180; }
                }
                label.rotation(targetRotation);

                const tag = label.findOne('Tag');
                let offsetX = 0; let offsetY = 0;
                if (tag) {
                    // Ensure using tag's base width/height for consistency
                    offsetX = tag.width() / 2;
                    offsetY = tag.height() / 2;
                 } else { offsetX = 20; offsetY = 8;} // Fallback
                label.offset({ x: offsetX, y: offsetY }); // Use simple offset

                // Use absMidPoint calculated before timeout
                label.absolutePosition(absMidPoint);

                // Redraw layer needed after deferred update
                // Check layer still exists before drawing
                if (state.layer) state.layer.batchDraw();

            } catch (error) {
                 console.error("Error during deferred label update:", error, "for label:", label);
            }
        }, 0); // Defer execution slightly

    });
    // NOTE: Immediate batchDraw removed from end of loop, handled by timeout or caller (transformend/dragend)
}


export function updateDataFromTransform() {
    // Updates the points and segments arrays in the state module
     if (!state.railingGroup) return;
     let newPoints = [];
     let newSegments = [];
     const lines = state.railingGroup.find('.segment');

     lines.forEach((line, index) => {
         const linePoints = line.points();
         const absPosStart = line.getAbsoluteTransform().point({ x: linePoints[0], y: linePoints[1] });
         const absPosEnd = line.getAbsoluteTransform().point({ x: linePoints[2], y: linePoints[3] });
         const startPt = { x: absPosStart.x, y: absPosStart.y };
         const endPt = { x: absPosEnd.x, y: absPosEnd.y };
         const dx = endPt.x - startPt.x; const dy = endPt.y - startPt.y;
         const lengthPixels = Math.sqrt(dx * dx + dy * dy);

         newSegments.push({ start: startPt, end: endPt, length: lengthPixels, isStair: false });

         if (index === 0) newPoints.push(startPt);
         if (newPoints.length === 0 || Math.hypot(newPoints[newPoints.length - 1].x - endPt.x, newPoints[newPoints.length - 1].y - endPt.y) > 0.1) {
             newPoints.push(endPt);
         }
     });

     if (newPoints.length > 1 && state.isClosed) {
         const distStartEnd = Math.hypot(newPoints[0].x - newPoints[newPoints.length - 1].x, newPoints[0].y - newPoints[newPoints.length - 1].y);
         if (distStartEnd > 1.0) {
             console.warn("Reconnecting end point to start point after transform.");
             newPoints[newPoints.length - 1] = newPoints[0];
             if (newSegments.length > 0) {
                 newSegments[newSegments.length - 1].end = newPoints[0];
                 const lastSeg = newSegments[newSegments.length - 1];
                 const dx = lastSeg.end.x - lastSeg.start.x; const dy = lastSeg.end.y - lastSeg.start.y;
                 lastSeg.length = Math.sqrt(dx*dx + dy*dy);
             }
         } else if (distStartEnd < 1.0 && newPoints[0] !== newPoints[newPoints.length - 1]) {
              newPoints.pop();
         }
     }
     state.setPoints(newPoints);
     state.setSegments(newSegments);
}