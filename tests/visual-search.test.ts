import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  MAX_VISUAL_IMAGE_BYTES,
  hasDraggedFiles,
  shouldClearVisualOnEscape,
  shouldHandleGlobalImagePaste,
  validateVisualFile,
} from "../src/renderer/visual-search";

class FakeElement {
  isContentEditable = false;
  value = "";
  constructor(public tagName: string) {}
}

function withFakeHTMLElement(fn: () => void) {
  const previous = globalThis.HTMLElement;
  (globalThis as unknown as { HTMLElement: unknown }).HTMLElement = FakeElement;
  try {
    fn();
  } finally {
    (globalThis as unknown as { HTMLElement: unknown }).HTMLElement = previous;
  }
}

test("validateVisualFile accepts supported image formats up to 8 MB and rejects others", () => {
  assert.equal(validateVisualFile({ type: "image/png", size: 1024 }), null);
  assert.equal(
    validateVisualFile({ type: "image/jpeg", size: MAX_VISUAL_IMAGE_BYTES }),
    null,
  );
  assert.equal(validateVisualFile({ type: "image/webp", size: 512 }), null);
  assert.equal(
    validateVisualFile({ type: "image/svg+xml", size: 512 }),
    "请选择小于 8 MB 的 PNG、JPEG 或 WebP",
  );
  assert.equal(
    validateVisualFile({
      type: "image/png",
      size: MAX_VISUAL_IMAGE_BYTES + 1,
    }),
    "请选择小于 8 MB 的 PNG、JPEG 或 WebP",
  );
});

test("shouldHandleGlobalImagePaste allows main search box and non-editable targets only", () => {
  withFakeHTMLElement(() => {
    const searchInput = new FakeElement("INPUT") as unknown as HTMLElement;
    const otherInput = new FakeElement("INPUT") as unknown as HTMLElement;
    const textarea = new FakeElement("TEXTAREA") as unknown as HTMLElement;
    const editableDiv = new FakeElement("DIV");
    editableDiv.isContentEditable = true;
    const bodyDiv = new FakeElement("DIV") as unknown as HTMLElement;

    assert.equal(shouldHandleGlobalImagePaste(searchInput, searchInput), true);
    assert.equal(shouldHandleGlobalImagePaste(bodyDiv, searchInput), true);
    assert.equal(shouldHandleGlobalImagePaste(null, searchInput), true);
    assert.equal(shouldHandleGlobalImagePaste(otherInput, searchInput), false);
    assert.equal(shouldHandleGlobalImagePaste(textarea, searchInput), false);
    assert.equal(
      shouldHandleGlobalImagePaste(
        editableDiv as unknown as HTMLElement,
        searchInput,
      ),
      false,
    );
  });
});

test("shouldClearVisualOnEscape respects open overlays and active input text", () => {
  withFakeHTMLElement(() => {
    const searchInput = new FakeElement("INPUT");
    const otherInput = new FakeElement("INPUT");
    const cardButton = new FakeElement("BUTTON");

    assert.equal(
      shouldClearVisualOnEscape(
        cardButton as unknown as HTMLElement,
        searchInput as unknown as HTMLElement,
        false,
      ),
      true,
    );
    assert.equal(
      shouldClearVisualOnEscape(
        cardButton as unknown as HTMLElement,
        searchInput as unknown as HTMLElement,
        true,
      ),
      false,
    );
    assert.equal(
      shouldClearVisualOnEscape(
        searchInput as unknown as HTMLElement,
        searchInput as unknown as HTMLElement,
        false,
      ),
      true,
    );
    searchInput.value = "arrow";
    assert.equal(
      shouldClearVisualOnEscape(
        searchInput as unknown as HTMLElement,
        searchInput as unknown as HTMLElement,
        false,
      ),
      false,
    );
    assert.equal(
      shouldClearVisualOnEscape(
        otherInput as unknown as HTMLElement,
        searchInput as unknown as HTMLElement,
        false,
      ),
      false,
    );
  });
});

test("hasDraggedFiles detects file drags without triggering on plain text drags", () => {
  assert.equal(hasDraggedFiles(null), false);
  assert.equal(
    hasDraggedFiles({
      types: ["text/plain"],
      files: [] as unknown as FileList,
    }),
    false,
  );
  assert.equal(
    hasDraggedFiles({
      types: ["Files"],
      files: [] as unknown as FileList,
    }),
    true,
  );
  assert.equal(
    hasDraggedFiles({
      types: [],
      files: [new File(["x"], "icon.png", { type: "image/png" })] as unknown as FileList,
    }),
    true,
  );
});

test("visual search Chinese UI copy never ends with a full stop", async () => {
  for (const path of [
    "src/renderer/VisualSearch.tsx",
    "src/renderer/visual-search.ts",
  ]) {
    const source = await readFile(path, "utf8");
    const literals = source.matchAll(/(?:"([^"\n]*)"|'([^'\n]*)'|`([^`\n]*)`)/g);
    for (const match of literals) {
      const value = (match[1] ?? match[2] ?? match[3] ?? "").trim();
      if (!/[\u4e00-\u9fff]/.test(value)) continue;
      assert.doesNotMatch(
        value,
        /[。.]$|。\s*$/,
        `${path} has Chinese copy ending with a full stop: ${value}`,
      );
    }
  }
});
