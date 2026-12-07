import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  BackRegular,
  EraserRegular,
  ForwardRegular,
  SearchRegular,
} from "@mingcute/react/core-regular";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import {
  SKETCH_EXPORT_SIZE,
  addStroke,
  clearSketch,
  emptySketchHistory,
  redoStroke,
  sketchExportLineWidth,
  sketchExportTransform,
  traceStroke,
  undoStroke,
  type SketchHistory,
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

function isEditable(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA";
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
  const history = useRef<SketchHistory>(emptySketchHistory());
  const drawing = useRef<SketchStroke | null>(null);
  // Mirrors the history so the actions follow the drawing without a redraw.
  const [strokeCount, setStrokeCount] = useState(0);
  const [canRedo, setCanRedo] = useState(false);
  const hasInk = strokeCount > 0;

  const sync = useCallback((next: SketchHistory) => {
    history.current = next;
    drawing.current = null;
    setStrokeCount(next.strokes.length);
    setCanRedo(next.redo.length > 0);
  }, []);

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
    for (const stroke of history.current.strokes) traceStroke(ctx, stroke);
    const active = drawing.current;
    if (active) traceStroke(ctx, active);
  }, []);

  const undo = useCallback(() => {
    if (!history.current.strokes.length) return;
    sync(undoStroke(history.current));
    redraw();
  }, [redraw, sync]);

  const redo = useCallback(() => {
    if (!history.current.redo.length) return;
    sync(redoStroke(history.current));
    redraw();
  }, [redraw, sync]);

  const clear = useCallback(() => {
    sync(clearSketch());
    redraw();
  }, [redraw, sync]);

  useEffect(() => {
    const box = surface.current;
    if (!box) return;
    const observer = new ResizeObserver(() => redraw());
    observer.observe(box);
    redraw();
    return () => observer.disconnect();
  }, [redraw]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      if (isEditable(event.target)) return;
      event.preventDefault();
      if (key === "y" || event.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [redo, undo]);

  function handlePointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);
    const stroke = [localPoint(element, event)];
    drawing.current = stroke;
    history.current = addStroke(history.current, stroke);
    setStrokeCount(history.current.strokes.length);
    setCanRedo(false);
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

  function search() {
    const transform = sketchExportTransform(history.current.strokes);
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
    for (const stroke of history.current.strokes) traceStroke(ctx, stroke);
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
          title="撤回上一笔（⌘Z）"
          disabled={!hasInk}
          onClick={undo}
        >
          <BackRegular size={16} aria-hidden="true" />
        </IconButton>
        <IconButton
          kind="plain"
          size="md"
          aria-label="重做上一笔"
          title="重做上一笔（⌘⇧Z）"
          disabled={!canRedo}
          onClick={redo}
        >
          <ForwardRegular size={16} aria-hidden="true" />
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
