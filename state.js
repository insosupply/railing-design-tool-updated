// state.js - Shared application state

// Railing settings (initialized by initializeRailingSettings)
export let railingSettings = {};

// Drawing state
export let points = [];
export let segments = [];
export let drawnLines = [];
export let dimensionLabels = [];
export let isDrawing = true; // Start in drawing mode
export let isClosed = false;

// Stair State
export let stairModeActive = false; // Are we in stair placement mode?
export let stairParams = { // Default parameters
    rise: 7,
    run: 11,
    quantity: 10,
    width: 36
};
export let selectedStairGroup = null; // *** ADDED: Track selected stair ***

// Konva object references
export let stage = null;
export let layer = null;
export let railingGroup = null;
export let transformer = null;
// export let deleteButton = null; // Optional: Store delete button reference globally if needed elsewhere

// Function to initialize settings from DOM
export function initializeRailingSettings() {
    railingSettings = {
        series: document.getElementById("series") ? document.getElementById("series").value : 'american',
        infill: document.getElementById("infill") ? document.getElementById("infill").value : 'vertical-cable',
        height: document.getElementById("height") ? parseInt(document.getElementById("height").value) : 36,
        postSize: document.getElementById("postSize") ? document.getElementById("postSize").value : '2-1/2',
    };
     if (railingSettings.series === "chesapeake") {
        railingSettings.postSize = "3-1/4";
        const postSizeSelect = document.getElementById("postSize");
        if(postSizeSelect) { postSizeSelect.value = "3-1/4"; postSizeSelect.disabled = true; }
     }
    console.log("Initialized railingSettings:", railingSettings);
}

// --- Functions to Modify State ---
export function setStage(konvaStage) { stage = konvaStage; }
export function setLayer(konvaLayer) { layer = konvaLayer; }
export function setRailingGroup(group) { railingGroup = group; }
export function setTransformer(konvaTransformer) { transformer = konvaTransformer; }
export function setPoints(newPoints) { points = newPoints; }
export function setSegments(newSegments) { segments = newSegments; }
export function addPoint(point) { points.push(point); }
export function addSegment(segment) { segments.push(segment); }
export function addDrawnLine(line) { drawnLines.push(line); }
export function addDimensionLabel(label) { dimensionLabels.push(label); }

export function resetDrawingState() {
    // Reset state variables first
    points = [];
    segments = [];
    drawnLines = [];
    dimensionLabels = [];
    isDrawing = true;
    isClosed = false;
    stairModeActive = false; // Also reset stair mode on full reset
    selectedStairGroup = null; // *** ADDED: Reset selected stair ***

    // Clear Konva objects
    if(layer) {
        console.log("Resetting Konva objects...");
        // Destroy main drawing elements
        layer.find('.stairGroup').forEach(node => node.destroy()); // Use forEach for clarity/safety
        layer.find('.segment').forEach(node => node.destroy());
        layer.find('.dimensionLabel').forEach(node => node.destroy());
        layer.find('.startMarker').forEach(node => node.destroy());
        layer.find('.deleteButton').forEach(node => node.destroy()); // Ensure stair delete buttons are gone

        // Destroy Group and Transformer directly if they exist
        if(railingGroup) {
            railingGroup.destroy();
            console.log("Railing group destroyed.");
        }
        if(transformer) {
            transformer.destroy();
            console.log("Transformer destroyed.");
        }

        // *** ADDED: Destroy Preview Elements ***
        layer.find('.previewLine').forEach(node => node.destroy());
        layer.find('.alignmentGuide').forEach(node => node.destroy());
        layer.find('.snapCircle').forEach(node => node.destroy());
        layer.find('.previewLabel').forEach(node => node.destroy());
        layer.find('.stairPreview').forEach(node => node.destroy());
        console.log("Preview elements destroyed.");

        // Redraw the layer to reflect removals
        layer.batchDraw(); // Use batchDraw for efficiency
    } else {
        console.warn("ResetDrawingState: Layer not found, cannot clear Konva objects.");
    }

    // Reset state references to Konva objects
    railingGroup = null;
    transformer = null;

    // Ensure arrays are definitely empty after clearing objects
    drawnLines = [];
    dimensionLabels = [];
    segments = [];
    points = [];

    console.log("Drawing state reset complete.");
}

export function setIsDrawing(state) { isDrawing = state; }
export function setIsClosed(state) { isClosed = state; }

// Stair State Modifiers
export function setStairModeActive(active) { stairModeActive = active; }
export function updateStairParam(param, value) {
    if (stairParams.hasOwnProperty(param)) {
        const numValue = parseFloat(value);
        if (!isNaN(numValue) && numValue >= 0) { // Basic validation: ensure number >= 0
             stairParams[param] = numValue;
             console.log("Updated stair params:", stairParams);
        } else {
            console.warn(`Invalid value "${value}" for stair parameter "${param}". Keeping previous value: ${stairParams[param]}`);
            // Optionally reset the input field value here if invalid
             const inputEl = document.getElementById(`stair${param.charAt(0).toUpperCase() + param.slice(1)}`); // e.g., stairRise
             if (inputEl) inputEl.value = stairParams[param];
        }
    }
}
// *** ADDED: Function to set selected stair ***
export function setSelectedStairGroup(stairGroup) {
    // Deselect previous one if any
    if (selectedStairGroup && selectedStairGroup !== stairGroup) {
        // Remove visual indication from previous selection
        const prevStairShape = selectedStairGroup.findOne('.stair');
        if (prevStairShape) {
            prevStairShape.stroke('black'); // Revert to default
            prevStairShape.strokeWidth(2);
        }
        // Hide its delete button
         const prevDeleteButton = selectedStairGroup.findOne('.deleteButton');
         if (prevDeleteButton) prevDeleteButton.visible(false);
    }

    selectedStairGroup = stairGroup; // Update selected group

    // Add visual indication to the new selection (if any)
    if (selectedStairGroup) {
        const currentStairShape = selectedStairGroup.findOne('.stair');
        if (currentStairShape) {
            currentStairShape.stroke('dodgerblue'); // Highlight color
            currentStairShape.strokeWidth(3);
        }
         // Show its delete button (positioning handled elsewhere)
         const currentDeleteButton = selectedStairGroup.findOne('.deleteButton');
         if (currentDeleteButton) currentDeleteButton.visible(true).moveToTop();

        // Deselect the main railing transformer
        // *** Corrected: Access transformer via state ***
        if (state.transformer && state.transformer.nodes().length > 0) {
             state.transformer.nodes([]);
        }
    }

    if(layer) layer.batchDraw(); // Redraw to show changes
}