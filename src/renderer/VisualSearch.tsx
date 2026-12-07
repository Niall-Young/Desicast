import { useState, type DragEvent } from "react";
import { Button as BaseButton } from "@base-ui/react/button";
import { PicAIRegular, Upload2Regular } from "@mingcute/react/core-regular";
import { Button } from "@/components/ui/button";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalHeader,
  ModalTitle,
} from "@/components/ui/modal";
import { Spinner } from "@/components/ui/spinner";
import { SketchCanvas } from "./SketchCanvas";
import { hasDraggedFiles } from "./visual-search";
import "./visual-search.css";

export function VisualSearchModal({
  open,
  onOpenChange,
  modelReady,
  scopeLabel,
  pasting,
  onPickFile,
  onDropFile,
  onSketch,
  onConfigureModel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  modelReady: boolean;
  scopeLabel: string;
  pasting: boolean;
  onPickFile: () => void;
  onDropFile: (file: File) => void;
  onSketch: (dataUrl: string) => void;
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
          <ModalTitle>以图搜图</ModalTitle>
        </ModalHeader>

        <ModalBody className="visual-modal-body">
          {modelReady ? (
            <>
              <SketchCanvas onSearch={onSketch} />
              <BaseButton
              className="visual-modal-dropzone"
              data-dragging={dragging || undefined}
              disabled={pasting}
              aria-busy={pasting || undefined}
              onClick={onPickFile}
            >
              <span className="visual-modal-dropzone-icon" aria-hidden="true">
                {pasting ? (
                  <Spinner
                    role={undefined}
                    aria-label={undefined}
                    color="var(--nico-color-icon-subtle)"
                  />
                ) : dragging ? (
                  <PicAIRegular size={24} />
                ) : (
                  <Upload2Regular size={24} />
                )}
              </span>
              <span className="visual-modal-dropzone-title">
                {pasting
                  ? "正在读取剪贴板图片"
                  : dragging
                    ? "松开即可开始检索"
                    : "拖入、点击上传或 ⌘V 粘贴图片"}
              </span>
              <span className="visual-modal-dropzone-hint">
                {`在 ${scopeLabel} 中匹配 · PNG、JPEG、WebP · 最大 8 MB`}
              </span>
            </BaseButton>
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
