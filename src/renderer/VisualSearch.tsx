import { useState, type DragEvent } from "react";
import { Button as BaseButton } from "@base-ui/react/button";
import {
  ClipboardRegular,
  CloseRegular,
  DownRegular,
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
import { Spinner } from "@/components/ui/spinner";
import { hasDraggedFiles } from "./visual-search";
import "./visual-search.css";

export function VisualSearchTray({
  collapsed,
  onToggleCollapse,
  onClose,
  modelReady,
  reference,
  busy,
  resultCount,
  scopeLabel,
  error,
  pasting,
  onPickFile,
  onDropFile,
  onPasteClipboard,
  onRemoveReference,
  onRetry,
  onConfigureModel,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onClose: () => void;
  modelReady: boolean;
  reference?: string;
  busy: boolean;
  resultCount: number;
  scopeLabel: string;
  error?: string;
  pasting: boolean;
  onPickFile: () => void;
  onDropFile: (file: File) => void;
  onPasteClipboard: () => void;
  onRemoveReference: () => void;
  onRetry: () => void;
  onConfigureModel: () => void;
}) {
  const [dragging, setDragging] = useState(false);

  function handleDragOver(event: DragEvent<HTMLElement>) {
    if (!modelReady || !hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "copy";
    if (!dragging) setDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }
    setDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLElement>) {
    if (!modelReady) return;
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) onDropFile(file);
  }

  const hintText = !modelReady
    ? "请先配置支持图片输入的视觉模型"
    : busy
      ? "正在匹配相似图标"
      : error
        ? error
        : reference
          ? resultCount > 0
            ? `找到 ${resultCount} 个相似图标 · ${scopeLabel}`
            : `未找到相似图标 · ${scopeLabel}`
          : "拖入、选图或按 ⌘V 粘贴参考图";

  return (
    <section
      className="visual-tray"
      aria-label="以图搜图"
      data-collapsed={collapsed || undefined}
      data-dragging={dragging || undefined}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="visual-tray-header">
        <div
          className="visual-tray-heading"
          onClick={collapsed ? onToggleCollapse : undefined}
        >
          <PicAIRegular
            size={15}
            className="visual-tray-heading-icon"
            aria-hidden="true"
          />
          <span className="visual-tray-title">以图搜图</span>
          <span
            className="visual-tray-hint"
            data-error={Boolean(error && !busy) || undefined}
            title={hintText}
          >
            {hintText}
          </span>
        </div>

        <div className="visual-tray-controls">
          {error && reference && !busy && (
            <Button kind="plain" size="sm" onClick={onRetry}>
              重试
            </Button>
          )}
          <IconButton
            kind="plain"
            size="sm"
            aria-label={collapsed ? "展开以图搜图" : "收起以图搜图"}
            aria-expanded={!collapsed}
            title={collapsed ? "展开" : "收起"}
            onClick={onToggleCollapse}
          >
            <DownRegular
              size={16}
              className="visual-tray-chevron"
              data-collapsed={collapsed || undefined}
              aria-hidden="true"
            />
          </IconButton>
          <IconButton
            kind="plain"
            size="sm"
            aria-label="关闭以图搜图"
            title={reference ? "关闭并退出以图搜图 (Esc)" : "关闭 (Esc)"}
            onClick={onClose}
          >
            <CloseRegular size={16} aria-hidden="true" />
          </IconButton>
        </div>
      </div>

      <div
        className="visual-tray-body"
        data-collapsed={collapsed || undefined}
        inert={collapsed || undefined}
      >
        <div className="visual-tray-body-inner">
          {!modelReady ? (
            <div className="visual-tray-setup">
              <span className="visual-tray-setup-desc">
                添加支持图片输入的模型后，即可通过本地图片或截图检索相似图标
              </span>
              <Button kind="filled" size="sm" onClick={onConfigureModel}>
                前往模型配置
              </Button>
            </div>
          ) : (
            <div className="visual-tray-content">
              {reference && (
                <div className="visual-tray-thumb-card">
                  <Popover>
                    <PopoverTrigger
                      render={
                        <button
                          type="button"
                          className="visual-tray-thumb-trigger"
                          aria-label="预览参考图"
                          title="点击放大查看参考图"
                        >
                          <img src={reference} alt="图片搜索参考" />
                        </button>
                      }
                    />
                    <PopoverContent
                      side="top"
                      align="start"
                      sideOffset={8}
                      className="visual-search-preview-popover"
                    >
                      <div className="visual-search-preview-stage">
                        <img src={reference} alt="参考图放大预览" />
                      </div>
                      <div className="visual-search-preview-caption">
                        当前参考图
                      </div>
                    </PopoverContent>
                  </Popover>
                  <BaseButton
                    className="visual-tray-thumb-remove"
                    aria-label="移除参考图"
                    title="移除参考图"
                    onClick={onRemoveReference}
                  >
                    <CloseRegular size={12} aria-hidden="true" />
                  </BaseButton>
                </div>
              )}

              <BaseButton
                className={`visual-tray-card visual-tray-drop-card${reference ? " is-compact" : ""}`}
                data-dragging={dragging || undefined}
                onClick={onPickFile}
              >
                <span className="visual-tray-card-icon" aria-hidden="true">
                  {dragging ? (
                    <PicAIRegular size={18} />
                  ) : (
                    <Upload2Regular size={18} />
                  )}
                </span>
                <span className="visual-tray-card-text">
                  <span className="visual-tray-card-title">
                    {dragging
                      ? "松开即可开始检索"
                      : reference
                        ? "更换参考图"
                        : "拖入或选择参考图"}
                  </span>
                  <span className="visual-tray-card-meta">
                    {reference ? "点击或拖入替换" : "PNG、JPEG、WebP · 最大 8 MB"}
                  </span>
                </span>
              </BaseButton>

              <BaseButton
                className={`visual-tray-card${reference ? " is-compact" : ""}`}
                disabled={pasting}
                aria-busy={pasting || undefined}
                onClick={onPasteClipboard}
              >
                <span className="visual-tray-card-icon" aria-hidden="true">
                  {pasting ? (
                    <Spinner
                      role={undefined}
                      aria-label={undefined}
                      color="var(--nico-color-icon-subtle)"
                    />
                  ) : (
                    <ClipboardRegular size={18} />
                  )}
                </span>
                <span className="visual-tray-card-text">
                  <span className="visual-tray-card-title">
                    {reference ? "粘贴新图" : "粘贴剪贴板图片"}
                  </span>
                  <span className="visual-tray-card-meta">快捷键 ⌘V</span>
                </span>
              </BaseButton>
            </div>
          )}
        </div>
      </div>
    </section>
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
