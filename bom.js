// bom.js - Handles Bill of Materials calculation and display

import * as state from './state.js';
import * as config from './config.js';
import * as utils from './utils.js';

export function generateBOM() {
    if (!state.segments || state.segments.length === 0) {
        const outputEl = document.getElementById("bomOutput");
        if (outputEl) outputEl.innerText = "Draw a railing layout first.";
        return;
    }

    const bom = { posts: 0, railKits_6ft: 0, railKits_8ft: 0, extraBrackets: 0, rodRailCutKits: 0 };

    state.segments.forEach((seg) => {
        const lengthInInches = seg.length * config.PIXELS_PER_INCH; // Use exact length for logic
        if (lengthInInches <= 0.1) return; // Ignore tiny segments

        // Use config constants for kit lengths
        if (lengthInInches <= config.MAX_LEN_6FT_KIT) {
            bom.railKits_6ft += 1;
            if (lengthInInches < config.MAX_LEN_6FT_KIT - 1) { // Needs cut? Example threshold
                bom.extraBrackets += 1;
                if (state.railingSettings.infill === "rod-rail") bom.rodRailCutKits += 1;
            }
        } else if (lengthInInches <= config.MAX_LEN_8FT_KIT) {
            bom.railKits_8ft += 1;
            if (lengthInInches < config.MAX_LEN_8FT_KIT - 1) { // Needs cut? Example threshold
                bom.extraBrackets += 1;
                if (state.railingSettings.infill === "rod-rail") bom.rodRailCutKits += 1;
            }
        } else {
            // Handle segments longer than the longest kit (needs splitting logic)
            console.warn(`Segment longer than ${config.MAX_LEN_8FT_KIT / 12}' (${lengthInInches.toFixed(1)}"). Basic splitting applied.`);
            let remaining = lengthInInches;
            while (remaining > 0) {
                if (remaining > config.MAX_LEN_8FT_KIT) {
                    bom.railKits_8ft += 1; bom.extraBrackets += 1; // Bracket for split
                    if (state.railingSettings.infill === "rod-rail") bom.rodRailCutKits += 1;
                    remaining -= config.MAX_LEN_8FT_KIT; // TODO: Add intermediate post logic here
                } else if (remaining > config.MAX_LEN_6FT_KIT) {
                    bom.railKits_8ft += 1; bom.extraBrackets += 1; // Assume cut needed
                    if (state.railingSettings.infill === "rod-rail") bom.rodRailCutKits += 1;
                    remaining = 0;
                } else { // Less than or equal to 6ft kit max span
                    bom.railKits_6ft += 1;
                     if (remaining < config.MAX_LEN_6FT_KIT -1) { // Needs cut?
                        bom.extraBrackets += 1;
                        if (state.railingSettings.infill === "rod-rail") bom.rodRailCutKits += 1;
                     }
                    remaining = 0;
                }
            }
        }
    });

    // Post Calculation (simple vertex count for now)
    if (state.points && state.points.length > 0) {
        bom.posts = state.points.length; // Assumes closed loop, needs refinement for post types
    } else {
        bom.posts = 0;
    }

    // Calculate total length display using formatted inches
    const totalLengthPixels = state.segments.reduce((sum, seg) => sum + seg.length, 0);
    const totalDimText = utils.formatInchesToFeetAndInches(totalLengthPixels);

    // Display BOM
    const output = `
🔩 Railing Takeoff Summary

• Series: ${state.railingSettings.series}
• Infill: ${state.railingSettings.infill}
• Height: ${state.railingSettings.height}"
• Post Size: ${state.railingSettings.postSize}"

📐 Layout:
- Segments: ${state.segments.length}
- Total Length (approx): ${totalDimText}

📦 Materials (Estimated):
- ${bom.posts} × ${state.railingSettings.postSize}" Posts (Type not specified)
- ${bom.railKits_6ft} × 6' Rail Kits (${state.railingSettings.height}" ${state.railingSettings.infill})
- ${bom.railKits_8ft} × 8' Rail Kits (${state.railingSettings.height}" ${state.railingSettings.infill})
- ${bom.extraBrackets} × Extra Bracket Kits
${state.railingSettings.infill === "rod-rail" && bom.rodRailCutKits > 0 ? `- ${bom.rodRailCutKits} × Rod Rail Cut Kits\n` : ""}
  `;
    const outputEl = document.getElementById("bomOutput");
    if (outputEl) outputEl.innerText = output;
    // console.log("Generated BOM:", bom); // Optional logging
}