// utils.js - Utility functions

import { PIXELS_PER_INCH, SNAP_ANGLE_DEGREES } from './config.js';

export function snapToAngle(start, end) {
  const snapDeg = SNAP_ANGLE_DEGREES;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (dx === 0 && dy === 0) return end;
  const angle = Math.atan2(dy, dx);
  const snapRadians = (snapDeg * Math.PI) / 180;
  const snappedAngle = Math.round(angle / snapRadians) * snapRadians;
  const length = Math.sqrt(dx * dx + dy * dy);
  return {
    x: start.x + length * Math.cos(snappedAngle),
    y: start.y + length * Math.sin(snappedAngle),
  };
}

// *** Use rounding version again ***
export function formatInchesToFeetAndInches(totalPixels) {
  const totalInchesExact = totalPixels * PIXELS_PER_INCH;
  if (isNaN(totalInchesExact)) return "0' 0\"";
  // Round the total inches to the nearest whole number
  const totalInchesRounded = Math.round(totalInchesExact);
  // Calculate feet and remaining whole inches
  const feet = Math.floor(totalInchesRounded / 12);
  const remainingInches = totalInchesRounded % 12;
  // Return formatted string
  return `${feet}' ${remainingInches}"`;
}

export function pointToLineDistance(point, lineStart, lineEnd) {
    const A = point.x - lineStart.x;
    const B = point.y - lineStart.y;
    const C = lineEnd.x - lineStart.x;
    const D = lineEnd.y - lineStart.y;

    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    let param = -1;
    if (lenSq !== 0) param = dot / lenSq;

    let xx, yy;
    if (param < 0) {
        xx = lineStart.x;
        yy = lineStart.y;
    } else if (param > 1) {
        xx = lineEnd.x;
        yy = lineEnd.y;
    } else {
        xx = lineStart.x + param * C;
        yy = lineStart.y + param * D;
    }

    const dx = point.x - xx;
    const dy = point.y - yy;
    return Math.sqrt(dx * dx + dy * dy);
}

export function projectPointOnLine(point, lineStart, lineEnd) {
    const A = point.x - lineStart.x;
    const B = point.y - lineStart.y;
    const C = lineEnd.x - lineStart.x;
    const D = lineEnd.y - lineStart.y;

    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    let param = 0;
    if (lenSq !== 0) param = dot / lenSq;
    param = Math.max(0, Math.min(1, param));

    return {
        x: lineStart.x + param * C,
        y: lineStart.y + param * D
    };
}

export function getLineAngleDegrees(start, end) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return 0;
    let angle = Math.atan2(dy, dx) * (180 / Math.PI);
    return angle;
}

export function getMidpoint(p1, p2) {
    return { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
}