export const VISUAL_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export const MAX_VISUAL_IMAGE_BYTES = 8 * 1024 * 1024;

export function validateVisualFile(
  file: Pick<File, "type" | "size">,
): string | null {
  if (
    !VISUAL_IMAGE_TYPES.includes(
      file.type as (typeof VISUAL_IMAGE_TYPES)[number],
    ) ||
    file.size > MAX_VISUAL_IMAGE_BYTES
  ) {
    return "请选择小于 8 MB 的 PNG、JPEG 或 WebP";
  }
  return null;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA";
}

/**
 * Allows global Cmd/Ctrl+V image paste on non-editable surfaces and in the main
 * icon search box, while leaving other text inputs (such as sidebar library
 * filter or dialogs) untouched.
 */
export function shouldHandleGlobalImagePaste(
  target: EventTarget | null,
  searchInput: HTMLElement | null,
): boolean {
  if (searchInput && target === searchInput) return true;
  return !isEditableElement(target);
}

/**
 * Allows pressing Escape to clear an active visual search when no overlay is
 * open and the user is not editing another input field.
 */
export function shouldClearVisualOnEscape(
  target: EventTarget | null,
  searchInput: HTMLElement | null,
  hasOverlayOpen: boolean,
): boolean {
  if (hasOverlayOpen) return false;
  if (searchInput && target === searchInput) {
    return (searchInput as HTMLInputElement).value.length === 0;
  }
  return !isEditableElement(target);
}

export function hasDraggedFiles(
  dataTransfer: Pick<DataTransfer, "types" | "files"> | null,
): boolean {
  if (!dataTransfer) return false;
  if (dataTransfer.files && dataTransfer.files.length > 0) return true;
  return Array.from(dataTransfer.types ?? []).includes("Files");
}
