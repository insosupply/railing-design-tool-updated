// ui.js - Handles UI interactions (dropdowns, button)

import * as state from './state.js';
import { generateBOM as calculateBOM } from './bom.js';
// *** ADDED: Import the new function from drawing.js ***
import { createOrResetPreviewElements } from './drawing.js';

export function initializeUI() {
    // Existing railing setting elements
    const seriesSelect = document.getElementById("series");
    const infillSelect = document.getElementById("infill");
    const heightSelect = document.getElementById("height");
    const postSizeSelect = document.getElementById("postSize");
    const bomButton = document.getElementById("bomButton");
    const resetButton = document.getElementById("resetButton"); // Assuming a reset button exists

    // *** Stair UI Elements ***
    const addStairsButton = document.getElementById("addStairsButton");
    const stairInputDiv = document.getElementById("stairInputDiv");
    const placeStairsButton = document.getElementById("placeStairsButton");
    const cancelStairsButton = document.getElementById("cancelStairsButton");
    const stairRiseInput = document.getElementById("stairRise");
    const stairRunInput = document.getElementById("stairRun");
    const stairQuantityInput = document.getElementById("stairQuantity");
    const stairWidthInput = document.getElementById("stairWidth");
    const stairDirectionSelect = document.getElementById("stairDirection"); // *** ADDED ***
    // *** End Stair UI Elements ***

    // Initial setup based on state
    if (state.railingSettings && state.railingSettings.series === "chesapeake") {
         if(postSizeSelect) { postSizeSelect.value = "3-1/4"; postSizeSelect.disabled = true; }
    }

    // --- Event Listeners ---
    if (seriesSelect) seriesSelect.addEventListener("change", handleSettingChange);
    if (infillSelect) infillSelect.addEventListener("change", handleSettingChange);
    if (heightSelect) heightSelect.addEventListener("change", handleSettingChange);
    if (postSizeSelect) postSizeSelect.addEventListener("change", handleSettingChange);
    if (bomButton) bomButton.addEventListener('click', calculateBOM);
    else { console.error("BOM Button not found!"); }

    if (resetButton) { // Listener for reset button
        resetButton.addEventListener('click', () => {
             console.log("Reset button clicked.");
             // 1. Reset the state and destroy existing Konva objects
             state.resetDrawingState();
             // *** ADDED: 2. Recreate the necessary preview elements ***
             createOrResetPreviewElements();
             // Optionally reset UI inputs to defaults if needed
             // initializeRailingSettings(); // Re-read initial DOM settings?
             // Or manually set them:
             // if(seriesSelect) seriesSelect.value = 'american'; ... etc.
             const bomOutputEl = document.getElementById("bomOutput");
             if (bomOutputEl) bomOutputEl.innerText = ""; // Clear BOM output
        });
    } else { console.warn("Reset Button not found!"); }


    // *** Stair Button Listeners ***
    if (addStairsButton && stairInputDiv) {
        addStairsButton.addEventListener('click', () => {
             stairInputDiv.style.display = 'block'; // Show stair inputs
             state.setIsDrawing(false); // Disable normal drawing
             state.setStairModeActive(false); // Ensure not in placement mode yet

             // Reset UI to current state params when opening
             if(stairRiseInput) stairRiseInput.value = state.stairParams.rise;
             if(stairRunInput) stairRunInput.value = state.stairParams.run;
             if(stairQuantityInput) stairQuantityInput.value = state.stairParams.quantity;
             if(stairWidthInput) stairWidthInput.value = state.stairParams.width;
             if(stairDirectionSelect) stairDirectionSelect.value = state.stairParams.direction;

             console.log("Add Stairs clicked. Drawing disabled.");
             // Hide transformer handles when entering stair setup
             if (state.transformer) state.transformer.nodes([]);
             if (state.layer) state.layer.draw(); // Update layer to hide handles
        });
    } else { console.error("Add Stairs button or input div not found"); }

    if (cancelStairsButton && stairInputDiv) {
        cancelStairsButton.addEventListener('click', () => {
            stairInputDiv.style.display = 'none'; // Hide stair inputs
            state.setStairModeActive(false); // Ensure placement mode is off
            // Re-enable drawing only if shape wasn't closed, otherwise keep transform active
            if (!state.isClosed) {
                 state.setIsDrawing(true);
            }
            // Re-attach transformer if group exists
            if (state.transformer && state.railingGroup) {
                state.transformer.nodes([state.railingGroup]);
                state.transformer.forceUpdate(); // Ensure it shows
            }
            if (state.layer) state.layer.draw();
            if (state.stage?.container()) state.stage.container().style.cursor = 'default'; // Reset cursor
            console.log("Cancel Stairs clicked. Mode reset.");
        });
    } else { console.error("Cancel Stairs button or input div not found"); }

     if (placeStairsButton && stairInputDiv) {
        placeStairsButton.addEventListener('click', () => {
            // Update state with final values from inputs before hiding
            if(stairRiseInput) state.updateStairParam('rise', stairRiseInput.value);
            if(stairRunInput) state.updateStairParam('run', stairRunInput.value);
            if(stairQuantityInput) state.updateStairParam('quantity', stairQuantityInput.value);
            if(stairWidthInput) state.updateStairParam('width', stairWidthInput.value);
            if(stairDirectionSelect) state.updateStairParam('direction', stairDirectionSelect.value); // *** ADDED ***

            stairInputDiv.style.display = 'none'; // Hide inputs
            state.setStairModeActive(true); // Enter placement mode
            state.setIsDrawing(false); // Keep drawing disabled
            if (state.transformer) state.transformer.nodes([]); // Ensure transformer hidden
            console.log("Place Stairs clicked. Enter stair placement mode.");
            if (state.stage?.container()) state.stage.container().style.cursor = 'crosshair'; // Change cursor
        });
    } else { console.error("Place Stairs button or input div not found"); }

    // Listeners for stair input changes (update state directly)
    if(stairRiseInput) stairRiseInput.addEventListener('change', (e) => state.updateStairParam('rise', e.target.value));
    if(stairRunInput) stairRunInput.addEventListener('change', (e) => state.updateStairParam('run', e.target.value));
    if(stairQuantityInput) stairQuantityInput.addEventListener('change', (e) => state.updateStairParam('quantity', e.target.value));
    if(stairWidthInput) stairWidthInput.addEventListener('change', (e) => state.updateStairParam('width', e.target.value));
    if(stairDirectionSelect) stairDirectionSelect.addEventListener('change', (e) => state.updateStairParam('direction', e.target.value)); // *** ADDED ***
    // *** End Stair Button Listeners ***
}

// Combined handler for railing settings
function handleSettingChange(e) {
    const setting = e.target.id;
    let value = e.target.value;

    // Ensure railingSettings exists before modifying
    if (!state.railingSettings) {
        console.error("Railing settings not initialized yet!");
        return;
    }

    if (setting === 'height') {
        value = parseInt(value);
    }

    state.railingSettings[setting] = value;

    if (setting === 'series') {
        const postSizeSelect = document.getElementById("postSize");
        if (value === "chesapeake") {
            if(postSizeSelect) { postSizeSelect.value = "3-1/4"; postSizeSelect.disabled = true; }
            state.railingSettings.postSize = "3-1/4";
        } else {
            if(postSizeSelect) { postSizeSelect.disabled = false; }
            // Update state based on current selection if enabling
            if(postSizeSelect && !postSizeSelect.disabled) {
                 state.railingSettings.postSize = postSizeSelect.value;
            }
        }
    }

    console.log("Updated Settings:", state.railingSettings);
    // Recalculate BOM if shape is closed and settings change
    if (state.isClosed) calculateBOM();
}