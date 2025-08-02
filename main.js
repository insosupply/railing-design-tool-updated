// main.js - Main application entry point

import { initializeUI } from './ui.js';
import { initializeDrawing } from './drawing.js';
// Import state setters AND the new settings initializer
import { setStage, setLayer, initializeRailingSettings } from './state.js';

// Keep these references module-local if only used here for initialization
let konvaStage;
let konvaLayer;

function initializeKonva() {
    const width = window.innerWidth * 0.95;
    const height = window.innerHeight * 0.75;

    konvaStage = new Konva.Stage({ container: 'container', width, height });
    konvaLayer = new Konva.Layer();
    konvaStage.add(konvaLayer);

    // Store references in shared state module
    setStage(konvaStage);
    setLayer(konvaLayer);

    // Initialize drawing module (depends on Konva stage/layer being set)
    initializeDrawing();
}

// --- Initial Setup ---
document.addEventListener('DOMContentLoaded', (event) => {
    console.log("DOM Ready. Initializing App.");
    // Initialize settings AFTER DOM is ready
    initializeRailingSettings();
    // Setup Konva (creates stage/layer needed by drawing)
    initializeKonva();
    // Setup UI event listeners (reads initial state)
    initializeUI();
    console.log("App Initialized.");
});