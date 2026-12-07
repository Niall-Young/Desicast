export interface SketchPoint {
  x: number;
  y: number;
}

export type SketchStroke = SketchPoint[];

/** Exported sketch edge length in pixels. */
export const SKETCH_EXPORT_SIZE = 512;
/** Empty margin kept around the drawing so strokes never touch the edge. */
export const SKETCH_EXPORT_PADDING = 56;
/** Drawings smaller than this keep their stroke weight instead of zooming in. */
export const SKETCH_MIN_EXTENT = 48;

export interface SketchContext {
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void;
  stroke(): void;
}

export interface SketchBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface SketchTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export function sketchBounds(
  strokes: readonly SketchStroke[],
): SketchBounds | null {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const stroke of strokes) {
    for (const point of stroke) {
      if (point.x < minX) minX = point.x;
      if (point.y < minY) minY = point.y;
      if (point.x > maxX) maxX = point.x;
      if (point.y > maxY) maxY = point.y;
    }
  }
  if (minX === Infinity) return null;
  return { minX, minY, maxX, maxY };
}

export function hasSketchInk(strokes: readonly SketchStroke[]): boolean {
  return sketchBounds(strokes) !== null;
}

/**
 * Centers the drawing in a square export canvas and scales it to fit inside
 * the padding without changing its proportions.
 */
export function sketchExportTransform(
  strokes: readonly SketchStroke[],
  size = SKETCH_EXPORT_SIZE,
  padding = SKETCH_EXPORT_PADDING,
): SketchTransform | null {
  const bounds = sketchBounds(strokes);
  if (!bounds) return null;
  const inner = Math.max(size - padding * 2, 1);
  const extent = Math.max(
    bounds.maxX - bounds.minX,
    bounds.maxY - bounds.minY,
    SKETCH_MIN_EXTENT,
  );
  const scale = inner / extent;
  return {
    scale,
    offsetX: size / 2 - ((bounds.minX + bounds.maxX) / 2) * scale,
    offsetY: size / 2 - ((bounds.minY + bounds.maxY) / 2) * scale,
  };
}

export interface SketchHistory {
  strokes: SketchStroke[];
  /** Strokes removed by undo, kept so redo can restore them in order. */
  redo: SketchStroke[];
}

export function emptySketchHistory(): SketchHistory {
  return { strokes: [], redo: [] };
}

/** Appends a stroke and discards anything undone before it. */
export function addStroke(
  history: SketchHistory,
  stroke: SketchStroke,
): SketchHistory {
  return { strokes: [...history.strokes, stroke], redo: [] };
}

export function undoStroke(history: SketchHistory): SketchHistory {
  if (!history.strokes.length) return history;
  const last = history.strokes[history.strokes.length - 1];
  return {
    strokes: history.strokes.slice(0, -1),
    redo: [...history.redo, last],
  };
}

export function redoStroke(history: SketchHistory): SketchHistory {
  if (!history.redo.length) return history;
  const next = history.redo[history.redo.length - 1];
  return {
    strokes: [...history.strokes, next],
    redo: history.redo.slice(0, -1),
  };
}

export function clearSketch(): SketchHistory {
  return emptySketchHistory();
}

/** Keeps the exported stroke visible for tiny drawings and bounded for large ones. */
export function sketchExportLineWidth(baseWidth: number, scale: number) {
  return Math.min(Math.max(baseWidth * scale, 6), 28);
}

/** Traces a stroke with midpoint smoothing; a single point renders as a dot. */
export function traceStroke(
  ctx: SketchContext,
  points: readonly SketchPoint[],
) {
  if (!points.length) return;
  const first = points[0];
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  if (points.length === 1) {
    // A zero-length line is invisible; a tiny segment renders the round cap.
    ctx.lineTo(first.x + 0.01, first.y);
    ctx.stroke();
    return;
  }
  for (let index = 1; index < points.length - 1; index += 1) {
    const point = points[index],
      next = points[index + 1];
    ctx.quadraticCurveTo(
      point.x,
      point.y,
      (point.x + next.x) / 2,
      (point.y + next.y) / 2,
    );
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}
