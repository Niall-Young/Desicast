import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  SKETCH_EXPORT_PADDING,
  SKETCH_EXPORT_SIZE,
  SKETCH_MIN_EXTENT,
  addStroke,
  clearSketch,
  emptySketchHistory,
  hasSketchInk,
  redoStroke,
  sketchBounds,
  sketchExportLineWidth,
  sketchExportTransform,
  traceStroke,
  undoStroke,
  type SketchPoint,
  type SketchStroke,
} from "../src/renderer/sketch";

function recorder() {
  const calls: string[] = [];
  return {
    calls,
    ctx: {
      beginPath: () => calls.push("beginPath"),
      moveTo: (x: number, y: number) => calls.push(`moveTo ${x} ${y}`),
      lineTo: (x: number, y: number) => calls.push(`lineTo ${x} ${y}`),
      quadraticCurveTo: (cx: number, cy: number, x: number, y: number) =>
        calls.push(`quad ${cx} ${cy} ${x} ${y}`),
      stroke: () => calls.push("stroke"),
    },
  };
}

test("sketchBounds reports null for an empty canvas and the extent of every stroke", () => {
  assert.equal(sketchBounds([]), null);
  assert.equal(hasSketchInk([]), false);
  assert.equal(sketchBounds([[]]), null);

  const strokes = [
    [
      { x: 10, y: 20 },
      { x: 40, y: 60 },
    ],
    [{ x: 5, y: 30 }],
  ];
  assert.deepEqual(sketchBounds(strokes), {
    minX: 5,
    minY: 20,
    maxX: 40,
    maxY: 60,
  });
  assert.equal(hasSketchInk(strokes), true);
});

test("sketchExportTransform centers the drawing inside the padding and keeps its proportions", () => {
  const strokes = [
    [
      { x: 0, y: 0 },
      { x: 100, y: 40 },
    ],
  ];
  const transform = sketchExportTransform(strokes);
  assert.ok(transform);
  const inner = SKETCH_EXPORT_SIZE - SKETCH_EXPORT_PADDING * 2;
  assert.equal(transform.scale, inner / 100);

  const left = 0 * transform.scale + transform.offsetX,
    right = 100 * transform.scale + transform.offsetX,
    top = 0 * transform.scale + transform.offsetY,
    bottom = 40 * transform.scale + transform.offsetY;
  assert.equal((left + right) / 2, SKETCH_EXPORT_SIZE / 2);
  assert.equal((top + bottom) / 2, SKETCH_EXPORT_SIZE / 2);
  assert.ok(left >= SKETCH_EXPORT_PADDING - 0.001);
  assert.ok(right <= SKETCH_EXPORT_SIZE - SKETCH_EXPORT_PADDING + 0.001);
  assert.ok(Math.abs((right - left) / (bottom - top) - 100 / 40) < 1e-9);
});

test("sketchExportTransform returns null without ink and limits zoom for tiny drawings", () => {
  assert.equal(sketchExportTransform([]), null);
  const dot = sketchExportTransform([[{ x: 30, y: 30 }]]);
  assert.ok(dot);
  const inner = SKETCH_EXPORT_SIZE - SKETCH_EXPORT_PADDING * 2;
  assert.equal(dot.scale, inner / SKETCH_MIN_EXTENT);
  assert.equal(30 * dot.scale + dot.offsetX, SKETCH_EXPORT_SIZE / 2);
  assert.equal(30 * dot.scale + dot.offsetY, SKETCH_EXPORT_SIZE / 2);
});

test("sketch history undoes and redoes one stroke at a time without touching the original", () => {
  const first: SketchStroke = [{ x: 0, y: 0 }],
    second: SketchStroke = [{ x: 10, y: 10 }],
    third: SketchStroke = [{ x: 20, y: 20 }];
  const drawn = addStroke(
    addStroke(addStroke(emptySketchHistory(), first), second),
    third,
  );

  assert.deepEqual(drawn, { strokes: [first, second, third], redo: [] });

  const undone = undoStroke(drawn);
  assert.deepEqual(undone, { strokes: [first, second], redo: [third] });
  assert.deepEqual(undoStroke(undone), { strokes: [first], redo: [third, second] });
  assert.deepEqual(redoStroke(undoStroke(undone)), {
    strokes: [first, second],
    redo: [third],
  });

  // Nothing to undo or redo leaves the history untouched.
  const empty = emptySketchHistory();
  assert.equal(undoStroke(empty), empty);
  assert.equal(redoStroke(empty), empty);

  // A new stroke discards the redo stack, and clearing drops everything.
  assert.deepEqual(addStroke(undone, first), {
    strokes: [first, second, first],
    redo: [],
  });
  assert.deepEqual(clearSketch(), { strokes: [], redo: [] });
  assert.equal(drawn.strokes.length, 3);
});

test("sketchExportLineWidth stays within the visible range", () => {
  assert.equal(sketchExportLineWidth(6, 0.2), 6);
  assert.equal(sketchExportLineWidth(6, 2), 12);
  assert.equal(sketchExportLineWidth(8, 40), 28);
});

test("traceStroke skips empty strokes, draws dots for single points and smooths longer ones", () => {
  const empty = recorder();
  traceStroke(empty.ctx, []);
  assert.deepEqual(empty.calls, []);

  const dot = recorder();
  traceStroke(dot.ctx, [{ x: 4, y: 6 }]);
  assert.deepEqual(dot.calls, [
    "beginPath",
    "moveTo 4 6",
    "lineTo 4.01 6",
    "stroke",
  ]);

  const points: SketchPoint[] = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 20, y: 10 },
    { x: 30, y: 10 },
  ];
  const line = recorder();
  traceStroke(line.ctx, points);
  assert.deepEqual(line.calls, [
    "beginPath",
    "moveTo 0 0",
    "quad 10 0 15 5",
    "quad 20 10 25 10",
    "lineTo 30 10",
    "stroke",
  ]);
});

test("sketch Chinese UI copy never ends with a full stop", async () => {
  for (const path of [
    "src/renderer/SketchCanvas.tsx",
    "src/renderer/sketch.ts",
  ]) {
    const source = await readFile(path, "utf8");
    const literals = source.matchAll(
      /(?:"([^"\n]*)"|'([^'\n]*)'|`([^`\n]*)`)/g,
    );
    for (const match of literals) {
      const value = (match[1] ?? match[2] ?? match[3] ?? "").trim();
      if (!/[\u4e00-\u9fff]/.test(value)) continue;
      assert.doesNotMatch(
        value,
        /[。.]$|。\s*$/,
        `${path} has Chinese copy ending with a full stop: ${value}`,
      );
    }
  }
});
