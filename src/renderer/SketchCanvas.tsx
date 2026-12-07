import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  EraserRegular,
  RefreshAnticlockwise1Regular,
  SearchRegular,
} from "@mingcute/react/core-regular";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import {
  SKETCH_EXPORT_SIZE,
  dropLastStroke,
  sketchExportLineWidth,
  sketchExportTransform,
  traceStroke,
  type SketchPoint,
  type SketchStroke,
} from "./sketch";

/** Pointer travel, in CSS pixels, below which a move is treated as jitter. */
const MIN_POINT_DISTANCE = 1.5;

function strokeWidth(surfaceWidth: number) {
  return Math.max(3, Math.min(surfaceWidth / 44, 8));
}

function localPoint(
  surface: HTMLCanvasElement,
  event: ReactPointerEvent<HTMLCanvasElement>,
): SketchPoint {
  const rect = surface.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

/**
 * Freehand drawing surface for visual search. The drawing is exported as a
 * centered PNG on white so it travels the same vision-model path as an
 * uploaded image.
 */
export function SketchCanvas({
  onSearch,
}: {
  onSearch: (dataUrl: string) => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<SketchStroke[]>([]);
  const drawing = useRef<SketchStroke | null>(null);
  // Mirrors the stroke count so the actions follow the drawing without a redraw.
  const [strokeCount, setStrokeCount] = useState(0);
  const hasInk = strokeCount > 0;

  const redraw = useCallback(() => {
    const element = canvas.current,
      box = surface.current;
    if (!element || !box) return;
    const width = box.clientWidth,
      height = box.clientHeight;
    if (!width || !height) return;
    const ratio = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(width * ratio),
      pixelHeight = Math.round(height * ratio);
    if (element.width !== pixelWidth || element.height !== pixelHeight) {
      element.width = pixelWidth;
      element.height = pixelHeight;
    }
    const ctx = element.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = strokeWidth(width);
    // Read the themed color from CSS so the ink follows light and dark modes.
    ctx.strokeStyle = getComputedStyle(box).color || "#111111";
    for (const stroke of strokes.current) traceStroke(ctx, stroke);
    const active = drawing.current;
    if (active) traceStroke(ctx, active);
  }, []);

  useEffect(() => {
    const box = surface.current;
    if (!box) return;
    const observer = new ResizeObserver(() => redraw());
    observer.observe(box);
    redraw();
    return () => observer.disconnect();
  }, [redraw]);

  function handlePointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);
    const stroke = [localPoint(element, event)];
    drawing.current = stroke;
    strokes.current = [...strokes.current, stroke];
    setStrokeCount(strokes.current.length);
    redraw();
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    const stroke = drawing.current;
    if (!stroke) return;
    const point = localPoint(event.currentTarget, event),
      last = stroke[stroke.length - 1];
    if (Math.hypot(point.x - last.x, point.y - last.y) < MIN_POINT_DISTANCE)
      return;
    stroke.push(point);
    redraw();
  }

  function endStroke(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    drawing.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    redraw();
  }

  function undo() {
    drawing.current = null;
    strokes.current = dropLastStroke(strokes.current);
    setStrokeCount(strokes.current.length);
    redraw();
  }

  function clear() {
    strokes.current = [];
    drawing.current = null;
    setStrokeCount(0);
    redraw();
  }

  function search() {
    const transform = sketchExportTransform(strokes.current);
    if (!transform) return;
    const output = document.createElement("canvas");
    output.width = SKETCH_EXPORT_SIZE;
    output.height = SKETCH_EXPORT_SIZE;
    const ctx = output.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, SKETCH_EXPORT_SIZE, SKETCH_EXPORT_SIZE);
    ctx.translate(transform.offsetX, transform.offsetY);
    ctx.scale(transform.scale, transform.scale);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = sketchExportLineWidth(
      strokeWidth(surface.current?.clientWidth ?? 0),
      transform.scale,
    );
    for (const stroke of strokes.current) traceStroke(ctx, stroke);
    onSearch(output.toDataURL("image/png"));
  }

  return (
    <div className="visual-sketch">
      <div className="visual-sketch-surface" ref={surface}>
        <canvas
          ref={canvas}
          className="visual-sketch-canvas"
          aria-label="手绘画布"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endStroke}
          onPointerCancel={endStroke}
        />
        {!hasInk && (
          <span className="visual-sketch-placeholder" aria-hidden="true">
            在这里画出想找的图形
          </span>
        )}
      </div>
      <div className="visual-sketch-actions">
        <span className="visual-sketch-hint">手绘后点击开始检索</span>
        <IconButton
          kind="plain"
          size="md"
          aria-label="撤回上一笔"
          title="撤回上一笔"
          disabled={!hasInk}
          onClick={undo}
        >
          <RefreshAnticlockwise1Regular size={16} aria-hidden="true" />
        </IconButton>
        <IconButton
          kind="plain"
          size="md"
          aria-label="清空手绘"
          title="清空手绘"
          disabled={!hasInk}
          onClick={clear}
        >
          <EraserRegular size={16} aria-hidden="true" />
        </IconButton>
        <Button
          kind="filled"
          size="md"
          disabled={!hasInk}
          leftIcon={<SearchRegular size={16} aria-hidden="true" />}
          onClick={search}
        >
          开始检索
        </Button>
      </div>
    </div>
  );
}
