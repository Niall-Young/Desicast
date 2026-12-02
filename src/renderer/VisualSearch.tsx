import { useState, type DragEvent } from "react";
import {
  ClipboardRegular,
  CloseRegular,
  PicAIRegular,
  Refresh1Regular,
  Settings1Regular,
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

export function VisualSearchPopover({
  open,
  onOpenChange,
  active,
  modelReady,
  scopeLabel,
  pasting,
  onPickFile,
  onDropFile,
  onPasteClipboard,
  onConfigureModel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  active: boolean;
  modelReady: boolean;
  scopeLabel: string;
  pasting: boolean;
  onPickFile: () => void;
  onDropFile: (file: File) => void;
  onPasteClipboard: () => void;
  onConfigureModel: () => void;
}) {
  const [dragging, setDragging] = useState(false);

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (!hasDraggedFiles(event.dataTransfer)) return;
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
      <PopoverTrigger
        render={
          <IconButton
            kind="plain"
            size="md"
            selected={active || open}
            aria-label="以图搜图"
            title="以图搜图（支持上传、拖拽或 ⌘V 粘贴）"
          >
            <PicAIRegular size={16} aria-hidden="true" />
          </IconButton>
        }
      />
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={8}
        className="visual-search-popover"
        aria-label="以图搜图"
      >
        <div className="visual-search-popover-head">
          <span className="visual-search-popover-title">以图搜图</span>
          <span className="visual-search-scope-badge" title={`检索范围：${scopeLabel}`}>
            {scopeLabel}
          </span>
        </div>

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
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <span className="visual-search-dropzone-icon" aria-hidden="true">
                {dragging ? (
                  <PicAIRegular size={18} />
                ) : (
                  <Upload2Regular size={18} />
                )}
              </span>
              <span className="visual-search-dropzone-title">
                {dragging ? "松开即可开始检索" : "点击选择或拖入参考图"}
              </span>
              <span className="visual-search-dropzone-hint">
                PNG、JPEG、WebP · 最大 8 MB
              </span>
            </div>

            <div className="visual-search-popover-actions">
              <Button
                kind="tonal"
                size="sm"
                leftIcon={<Upload2Regular size={16} />}
                onClick={() => {
                  onOpenChange(false);
                  onPickFile();
                }}
              >
                选择图片
              </Button>
              <Button
                kind="tonal"
                size="sm"
                loading={pasting}
                leftIcon={<ClipboardRegular size={16} />}
                onClick={onPasteClipboard}
              >
                粘贴剪贴板
              </Button>
            </div>

            <div className="visual-search-popover-tip">
              <span>在图标页随时按</span>
              <kbd>⌘V</kbd>
              <span>粘贴截图，或直接拖入窗口</span>
            </div>
          </>
        ) : (
          <div className="visual-search-setup">
            <span className="visual-search-setup-icon" aria-hidden="true">
              <PicAIRegular size={20} />
            </span>
            <p className="visual-search-setup-title">尚未配置视觉模型</p>
            <p className="visual-search-setup-desc">
              添加支持图片输入的模型后，即可通过截图或本地图片检索相似图标
            </p>
            <Button
              kind="filled"
              size="sm"
              leftIcon={<Settings1Regular size={16} />}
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

export function VisualSearchBar({
  reference,
  busy,
  resultCount,
  scopeLabel,
  error,
  onReplace,
  onRetry,
  onClear,
}: {
  reference: string;
  busy: boolean;
  resultCount: number;
  scopeLabel: string;
  error?: string;
  onReplace: () => void;
  onRetry: () => void;
  onClear: () => void;
}) {
  const statusText = busy
    ? "正在识别参考图并匹配相似图标"
    : error
      ? "以图搜图未完成"
      : resultCount > 0
        ? `以图搜图 · 找到 ${resultCount} 个相似图标`
        : "以图搜图 · 未找到相似图标";

  const metaText = error
    ? error
    : busy
      ? `检索范围：${scopeLabel}`
      : `范围：${scopeLabel} · 按 Esc 清除`;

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
              title="点击放大查看参考图"
            >
              <img src={reference} alt="图片搜索参考" />
            </button>
          }
        />
        <PopoverContent
          side="bottom"
          align="start"
          sideOffset={8}
          className="visual-search-preview-popover"
        >
          <div className="visual-search-preview-stage">
            <img src={reference} alt="参考图放大预览" />
          </div>
          <div className="visual-search-preview-caption">当前参考图</div>
        </PopoverContent>
      </Popover>

      <div className="visual-search-summary">
        <div className="visual-search-status-row">
          <span className="visual-search-status">{statusText}</span>
        </div>
        <span className="visual-search-meta" title={metaText}>
          {metaText}
        </span>
      </div>

      <div className="visual-search-bar-actions">
        {error && !busy && (
          <Button
            kind="tonal"
            size="sm"
            leftIcon={<Refresh1Regular size={16} />}
            onClick={onRetry}
          >
            重试
          </Button>
        )}
        <Button kind="tonal" size="sm" onClick={onReplace}>
          更换图片
        </Button>
        <Button
          kind="plain"
          size="sm"
          className="visual-search-clear-btn"
          leftIcon={<CloseRegular size={16} />}
          aria-label="清除视觉搜索"
          onClick={onClear}
        >
          <span className="visual-search-clear-label">清除</span>
        </Button>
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
