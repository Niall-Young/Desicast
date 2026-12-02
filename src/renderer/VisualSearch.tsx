import { useState, type DragEvent } from "react";
import { Button as BaseButton } from "@base-ui/react/button";
import {
  ClipboardRegular,
  CloseRegular,
  PicAIRegular,
  Upload2Regular,
} from "@mingcute/react/core-regular";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalHeader,
  ModalTitle,
} from "@/components/ui/modal";
import { Spinner } from "@/components/ui/spinner";
import { hasDraggedFiles } from "./visual-search";
import "./visual-search.css";

export function VisualSearchModal({
  open,
  onOpenChange,
  modelReady,
  scopeLabel,
  hasReference,
  pasting,
  onPickFile,
  onDropFile,
  onPasteClipboard,
  onConfigureModel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  modelReady: boolean;
  scopeLabel: string;
  hasReference: boolean;
  pasting: boolean;
  onPickFile: () => void;
  onDropFile: (file: File) => void;
  onPasteClipboard: () => void;
  onConfigureModel: () => void;
}) {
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
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) setDragging(false);
        onOpenChange(next);
      }}
    >
      <ModalContent
        divider={false}
        className="visual-search-modal"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <ModalHeader closeLabel="关闭以图搜图弹窗">
          <ModalTitle>{hasReference ? "更换参考图" : "以图搜图"}</ModalTitle>
        </ModalHeader>

        <ModalBody className="visual-modal-body">
          {modelReady ? (
            <>
              <BaseButton
                className="visual-modal-dropzone"
                data-dragging={dragging || undefined}
                onClick={onPickFile}
              >
                <span className="visual-modal-dropzone-icon" aria-hidden="true">
                  {dragging ? (
                    <PicAIRegular size={24} />
                  ) : (
                    <Upload2Regular size={24} />
                  )}
                </span>
                <span className="visual-modal-dropzone-title">
                  {dragging
                    ? "松开即可开始检索"
                    : "拖入图片，或点击选择本地文件"}
                </span>
                <span className="visual-modal-dropzone-hint">
                  {`在 ${scopeLabel} 中匹配 · PNG、JPEG、WebP · 最大 8 MB`}
                </span>
              </BaseButton>

              <Button
                kind="tonal"
                size="md"
                loading={pasting}
                leftIcon={<ClipboardRegular size={16} />}
                className="visual-modal-paste"
                onClick={onPasteClipboard}
              >
                <span className="visual-modal-paste-label">粘贴剪贴板图片</span>
                <span className="visual-modal-shortcut" aria-hidden="true">
                  ⌘V
                </span>
              </Button>
            </>
          ) : (
            <div className="visual-modal-setup">
              <p className="visual-modal-setup-title">尚未配置视觉模型</p>
              <p className="visual-modal-setup-desc">
                添加支持图片输入的模型后，即可通过本地图片或截图检索相似图标
              </p>
              <Button
                kind="filled"
                size="md"
                onClick={() => {
                  onOpenChange(false);
                  onConfigureModel();
                }}
              >
                前往模型配置
              </Button>
            </div>
          )}
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}

export function VisualSearchToast({
  reference,
  busy,
  resultCount,
  error,
  onReplace,
  onRetry,
  onCancel,
}: {
  reference: string;
  busy: boolean;
  resultCount: number;
  error?: string;
  onReplace: () => void;
  onRetry: () => void;
  onCancel: () => void;
}) {
  const statusText = busy
    ? "正在匹配相似图标"
    : error
      ? "以图搜图未完成"
      : resultCount > 0
        ? `找到 ${resultCount} 个相似图标`
        : "未找到相似图标";

  const subText = error ? error : "点击更换参考图";

  return (
    <div className="visual-toast-viewport" role="region" aria-label="当前视觉搜索">
      <div
        className="visual-toast"
        data-state={busy ? "loading" : error ? "error" : "ready"}
      >
        <BaseButton
          className="visual-toast-main"
          title="点击更换参考图"
          onClick={onReplace}
        >
          <span className="visual-toast-thumb">
            <img src={reference} alt="图片搜索参考" />
          </span>
          <span className="visual-toast-copy">
            <span className="visual-toast-status-row">
              {busy && (
                <Spinner
                  role={undefined}
                  aria-label={undefined}
                  color="var(--nico-color-icon-subtle)"
                  className="visual-toast-spinner"
                />
              )}
              <span className="visual-toast-status">{statusText}</span>
            </span>
            <span className="visual-toast-sub" title={subText}>
              {subText}
            </span>
          </span>
        </BaseButton>

        <div className="visual-toast-actions">
          {error && !busy && (
            <Button kind="tonal" size="sm" onClick={onRetry}>
              重试
            </Button>
          )}
          <IconButton
            kind="plain"
            size="sm"
            aria-label="取消以图搜图"
            title="取消以图搜图 (Esc)"
            onClick={onCancel}
          >
            <CloseRegular size={16} aria-hidden="true" />
          </IconButton>
        </div>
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
