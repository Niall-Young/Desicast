import { useRef, useState, type DragEvent, type ReactElement } from "react";
import {
  ClipboardRegular,
  CloseRegular,
  PicAIRegular,
  Upload2Regular,
} from "@mingcute/react/core-regular";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { hasDraggedFiles } from "./visual-search";
import "./visual-search.css";

type VisualSearchPickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  modelReady: boolean;
  scopeLabel: string;
  pasting: boolean;
  onPickFile: () => void;
  onDropFile: (file: File) => void;
  onPasteClipboard: () => void;
  onConfigureModel: () => void;
};

function VisualSearchPicker({
  open,
  onOpenChange,
  modelReady,
  scopeLabel,
  pasting,
  onPickFile,
  onDropFile,
  onPasteClipboard,
  onConfigureModel,
  trigger,
}: VisualSearchPickerProps & { trigger: ReactElement }) {
  const [dragging, setDragging] = useState(false);

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (!modelReady || !hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "copy";
    if (!dragging) setDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }
    setDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    if (!modelReady) return;
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      onOpenChange(false);
      onDropFile(file);
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (!next) setDragging(false);
        onOpenChange(next);
      }}
    >
      <PopoverTrigger render={trigger} />
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={6}
        className="visual-search-popover"
        aria-label={`以图搜图 · ${scopeLabel}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {modelReady ? (
          <>
            <div
              role="button"
              tabIndex={0}
              className="visual-search-dropzone"
              data-dragging={dragging || undefined}
              onClick={() => {
                onOpenChange(false);
                onPickFile();
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                onOpenChange(false);
                onPickFile();
              }}
            >
              <span className="visual-search-dropzone-icon" aria-hidden="true">
                {dragging ? (
                  <PicAIRegular size={20} />
                ) : (
                  <Upload2Regular size={20} />
                )}
              </span>
              <span className="visual-search-dropzone-title">
                {dragging ? "松开即可开始检索" : "拖入或选择参考图"}
              </span>
              <span className="visual-search-dropzone-hint">
                PNG、JPEG、WebP · 最大 8 MB
              </span>
            </div>

            <Button
              kind="plain"
              size="md"
              loading={pasting}
              leftIcon={<ClipboardRegular size={16} />}
              className="visual-search-paste-action"
              onClick={onPasteClipboard}
            >
              <span className="visual-search-paste-label">粘贴剪贴板图片</span>
              <span className="visual-search-shortcut" aria-hidden="true">
                ⌘V
              </span>
            </Button>
          </>
        ) : (
          <div className="visual-search-setup">
            <p className="visual-search-setup-title">尚未配置视觉模型</p>
            <p className="visual-search-setup-desc">
              添加支持图片输入的模型后，即可通过本地图片或截图检索相似图标
            </p>
            <Button
              kind="filled"
              size="sm"
              className="visual-search-setup-action"
              onClick={() => {
                onOpenChange(false);
                onConfigureModel();
              }}
            >
              前往模型配置
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function VisualSearchPopover({
  open,
  onOpenChange,
  active,
  ...pickerProps
}: VisualSearchPickerProps & { active: boolean }) {
  const closedByPointerDown = useRef(false);

  if (active) {
    return (
      <IconButton
        kind="plain"
        size="md"
        selected
        aria-label="以图搜图"
        title="以图搜图（拖拽、选择图片或 ⌘V 粘贴）"
        onPointerDown={() => {
          closedByPointerDown.current = open;
        }}
        onClick={() => {
          if (closedByPointerDown.current) {
            closedByPointerDown.current = false;
            return;
          }
          onOpenChange(!open);
        }}
      >
        <PicAIRegular size={16} aria-hidden="true" />
      </IconButton>
    );
  }

  return (
    <VisualSearchPicker
      open={open}
      onOpenChange={onOpenChange}
      {...pickerProps}
      trigger={
        <IconButton
          kind="plain"
          size="md"
          selected={open}
          aria-label="以图搜图"
          title="以图搜图（拖拽、选择图片或 ⌘V 粘贴）"
        >
          <PicAIRegular size={16} aria-hidden="true" />
        </IconButton>
      }
    />
  );
}

export function VisualSearchBar({
  reference,
  busy,
  resultCount,
  scopeLabel,
  error,
  replaceOpen,
  onReplaceOpenChange,
  modelReady,
  pasting,
  onPickFile,
  onDropFile,
  onPasteClipboard,
  onConfigureModel,
  onRetry,
  onClear,
}: {
  reference: string;
  busy: boolean;
  resultCount: number;
  scopeLabel: string;
  error?: string;
  replaceOpen: boolean;
  onReplaceOpenChange: (open: boolean) => void;
  modelReady: boolean;
  pasting: boolean;
  onPickFile: () => void;
  onDropFile: (file: File) => void;
  onPasteClipboard: () => void;
  onConfigureModel: () => void;
  onRetry: () => void;
  onClear: () => void;
}) {
  const statusText = busy
    ? "正在匹配相似图标"
    : error
      ? "以图搜图未完成"
      : resultCount > 0
        ? `找到 ${resultCount} 个相似图标`
        : "未找到相似图标";

  const metaText = error ? error : `以图搜图 · ${scopeLabel}`;

  return (
    <div
      className="visual-search-bar"
      data-state={busy ? "loading" : error ? "error" : "ready"}
      role="region"
      aria-label="当前视觉搜索"
    >
      <Popover>
        <PopoverTrigger
          render={
            <button
              type="button"
              className="visual-search-thumb"
              aria-label="预览参考图"
              title="点击查看参考图"
            >
              <img src={reference} alt="图片搜索参考" />
            </button>
          }
        />
        <PopoverContent
          side="bottom"
          align="start"
          sideOffset={6}
          className="visual-search-preview-popover"
        >
          <div className="visual-search-preview-stage">
            <img src={reference} alt="参考图放大预览" />
          </div>
          <div className="visual-search-preview-caption">当前参考图</div>
        </PopoverContent>
      </Popover>

      <div className="visual-search-summary">
        <span className="visual-search-status">{statusText}</span>
        <span className="visual-search-meta" title={metaText}>
          {metaText}
        </span>
      </div>

      <div className="visual-search-bar-actions">
        {error && !busy && (
          <Button kind="filled" size="sm" onClick={onRetry}>
            重试
          </Button>
        )}
        <VisualSearchPicker
          open={replaceOpen}
          onOpenChange={onReplaceOpenChange}
          modelReady={modelReady}
          scopeLabel={scopeLabel}
          pasting={pasting}
          onPickFile={onPickFile}
          onDropFile={onDropFile}
          onPasteClipboard={onPasteClipboard}
          onConfigureModel={onConfigureModel}
          trigger={
            <Button kind="ghost" size="sm" selected={replaceOpen}>
              更换图片
            </Button>
          }
        />
        <IconButton
          kind="plain"
          size="sm"
          aria-label="清除视觉搜索"
          title="退出以图搜图 (Esc)"
          onClick={onClear}
        >
          <CloseRegular size={16} aria-hidden="true" />
        </IconButton>
      </div>
    </div>
  );
}

export function VisualDropOverlay({
  scopeLabel,
}: {
  scopeLabel: string;
}) {
  return (
    <div className="visual-drop-overlay" aria-hidden="true">
      <div className="visual-drop-card">
        <span className="visual-drop-icon">
          <PicAIRegular size={24} />
        </span>
        <span className="visual-drop-title">松开即可开始以图搜图</span>
        <span className="visual-drop-subtitle">
          将在 {scopeLabel} 中匹配相似图标
        </span>
      </div>
    </div>
  );
}
