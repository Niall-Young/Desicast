import { ConfirmRemoveDialog } from "./RemoveLibraryDialog";

export function RemoveModelProviderDialog({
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
      title="删除模型供应商"
      description={`删除「${name}」后将清除该供应商的模型配置和 API Key，如需使用需要重新添加，你确定要这样做吗？`}
      confirmLabel="删除"
      fallbackError="删除失败"
      onClose={onClose}
      onRemove={onRemove}
      onError={onError}
    />
  );
}
