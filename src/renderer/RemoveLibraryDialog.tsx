import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogBody,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import warning from "./design-assets/remove-library-warning.svg?url";

export function ConfirmRemoveDialog({
  title,
  description,
  confirmLabel,
  fallbackError,
  srOnlyText,
  onClose,
  onRemove,
  onError,
}: {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  fallbackError: string;
  srOnlyText?: string;
  onClose: () => void;
  onRemove: () => Promise<void>;
  onError: (error: unknown) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent negative className="remove-library-dialog">
        <DialogHeader
          icon={<img src={warning} width="20" height="20" alt="" />}
        >
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>{description}</DialogDescription>
          {srOnlyText && <span className="sr-only">{srOnlyText}</span>}
          {error && (
            <p role="alert" className="repository-error">
              {error}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button kind="tonal" disabled={busy} onClick={onClose}>
            取消
          </Button>
          <Button
            color="negative"
            loading={busy}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await onRemove();
                onClose();
              } catch (error) {
                setError(
                  error instanceof Error ? error.message : fallbackError,
                );
                onError(error);
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RemoveLibraryDialog({
  name,
  onClose,
  onRemove,
  onError,
}: {
  name: string;
  onClose: () => void;
  onRemove: () => Promise<void>;
  onError: (error: unknown) => void;
}) {
  return (
    <ConfirmRemoveDialog
      title="移除图标库"
      description="图标库移除后将不会再显示在此处，你需要重新添加，你确定要这样做吗？"
      confirmLabel="移除"
      fallbackError="移除失败"
      srOnlyText={name}
      onClose={onClose}
      onRemove={onRemove}
      onError={onError}
    />
  );
}
