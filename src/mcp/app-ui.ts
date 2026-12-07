import { APP_VERSION } from "../core/version";

export const APP_RESOURCE_URI = "ui://desicast/browser.html";
export const APP_RESOURCE_MIME_TYPE = "text/html;profile=mcp-app";

export function renderMcpAppHtml(): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>DesiCast</title>
<style>
  :root {
    --bg: #ffffff;
    --surface: #f7f7f8;
    --surface-hover: #efefeff2;
    --surface-active: #e7e7ea;
    --border: #e4e4e7;
    --text: #18181b;
    --text-muted: #71717a;
    --accent: #18181b;
    --accent-fg: #ffffff;
    --danger: #dc2626;
    --code-bg: #f4f4f5;
    --radius: 10px;
    --font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif;
    --mono: ui-monospace, "SF Mono", Menlo, Monaco, Consolas, monospace;
  }
  :root[data-theme="dark"] {
    --bg: #141416;
    --surface: #1d1d21;
    --surface-hover: #26262c;
    --surface-active: #303038;
    --border: #2e2e36;
    --text: #f4f4f5;
    --text-muted: #a1a1aa;
    --accent: #f4f4f5;
    --accent-fg: #141416;
    --danger: #f87171;
    --code-bg: #1b1b20;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: var(--bg);
    color: var(--text);
    font-family: var(--font);
    font-size: 13px;
    line-height: 1.45;
  }
  .shell {
    display: flex;
    flex-direction: column;
    min-height: 520px;
    max-width: 100%;
  }
  .topbar {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--border);
    flex-wrap: wrap;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
    font-size: 14px;
    letter-spacing: -0.01em;
    margin-right: 4px;
  }
  .brand-mark {
    width: 20px;
    height: 20px;
    border-radius: 6px;
    background: linear-gradient(135deg, #27272a 0%, #f97316 100%);
    display: inline-block;
  }
  .tabs {
    display: inline-flex;
    background: var(--surface);
    padding: 2px;
    border-radius: 8px;
    gap: 2px;
  }
  .tab {
    border: 0;
    background: transparent;
    color: var(--text-muted);
    padding: 5px 10px;
    border-radius: 6px;
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }
  .tab.active {
    background: var(--bg);
    color: var(--text);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
  }
  .search-form {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1;
    min-width: 200px;
  }
  .input, .select {
    height: 32px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    padding: 0 10px;
    font: inherit;
    outline: none;
  }
  .input:focus, .select:focus {
    border-color: var(--text-muted);
    background: var(--bg);
  }
  .search-form .input { flex: 1; min-width: 120px; }
  .btn {
    height: 32px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    padding: 0 11px;
    font: inherit;
    font-weight: 500;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    white-space: nowrap;
  }
  .btn:hover { background: var(--surface-hover); }
  .btn:disabled { opacity: 0.55; cursor: not-allowed; }
  .btn-primary {
    background: var(--accent);
    color: var(--accent-fg);
    border-color: transparent;
  }
  .btn-primary:hover { opacity: 0.9; background: var(--accent); }
  .btn-sm { height: 26px; padding: 0 8px; font-size: 12px; border-radius: 6px; }
  .status-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 14px;
    font-size: 12px;
    color: var(--text-muted);
    border-bottom: 1px solid var(--border);
  }
  .chips {
    display: flex;
    align-items: center;
    gap: 6px;
    overflow-x: auto;
    padding: 8px 14px 0;
  }
  .chip {
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text-muted);
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 12px;
    cursor: pointer;
    white-space: nowrap;
  }
  .chip.active {
    background: var(--accent);
    color: var(--accent-fg);
    border-color: transparent;
  }
  .workspace {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 310px;
    flex: 1;
    min-height: 400px;
  }
  @media (max-width: 720px) {
    .workspace { grid-template-columns: 1fr; }
    .inspector { border-left: 0 !important; border-top: 1px solid var(--border); }
  }
  .grid-pane {
    padding: 12px 14px 16px;
    overflow: auto;
  }
  .icon-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    gap: 10px;
  }
  .icon-card {
    border: 1px solid var(--border);
    background: var(--bg);
    border-radius: var(--radius);
    padding: 12px 8px 10px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    text-align: center;
    color: var(--text);
    transition: background 120ms ease, border-color 120ms ease;
  }
  .icon-card:hover { background: var(--surface); }
  .icon-card.selected {
    background: var(--surface-active);
    border-color: var(--text);
  }
  .icon-preview {
    width: 34px;
    height: 34px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text);
  }
  .icon-preview svg { width: 28px; height: 28px; display: block; }
  .icon-name {
    font-size: 12px;
    font-weight: 500;
    width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .icon-meta {
    font-size: 11px;
    color: var(--text-muted);
    width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .inspector {
    border-left: 1px solid var(--border);
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    background: var(--bg);
  }
  .stage {
    height: 124px;
    border-radius: var(--radius);
    border: 1px solid var(--border);
    background: var(--surface);
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
  }
  .stage.invert {
    background: #18181b;
    color: #f4f4f5;
  }
  :root[data-theme="dark"] .stage.invert {
    background: #ffffff;
    color: #18181b;
  }
  .stage svg { width: 56px; height: 56px; }
  .stage-toggle {
    position: absolute;
    top: 8px;
    right: 8px;
  }
  .detail-title { font-size: 15px; font-weight: 600; word-break: break-word; }
  .detail-sub { font-size: 12px; color: var(--text-muted); word-break: break-all; }
  .control-row {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
  .control-row label {
    font-size: 11px;
    color: var(--text-muted);
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1;
    min-width: 80px;
  }
  .code-box {
    background: var(--code-bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px;
    font-family: var(--mono);
    font-size: 11px;
    max-height: 150px;
    overflow: auto;
    white-space: pre-wrap;
    word-break: break-all;
    margin: 0;
  }
  .actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .actions .btn { flex: 1; }
  .empty {
    padding: 36px 16px;
    text-align: center;
    color: var(--text-muted);
  }
  .library-pane {
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
  }
  .section-title { font-weight: 600; font-size: 13px; }
  .list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .row-card {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 10px 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    background: var(--bg);
  }
  .row-info { min-width: 0; }
  .row-title { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row-sub { font-size: 11px; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hidden { display: none !important; }
  .toast {
    position: fixed;
    bottom: 14px;
    right: 14px;
    background: var(--accent);
    color: var(--accent-fg);
    padding: 7px 12px;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 500;
    opacity: 0;
    pointer-events: none;
    transition: opacity 150ms ease;
  }
  .toast.show { opacity: 1; }
</style>
</head>
<body>
<div class="shell" id="app">
  <div class="topbar">
    <div class="brand"><span class="brand-mark"></span><span>DesiCast</span></div>
    <div class="tabs" role="tablist">
      <button class="tab active" id="tab-browse" type="button">图标预览</button>
      <button class="tab" id="tab-libraries" type="button">图库管理</button>
    </div>
    <form class="search-form" id="search-form">
      <input class="input" id="search-input" type="search" placeholder="搜索图标（支持中英文关键词）" />
      <button class="btn btn-primary" id="search-btn" type="submit">搜索</button>
    </form>
  </div>

  <div class="status-bar">
    <span id="status-text">正在加载图标</span>
    <span id="count-text"></span>
  </div>

  <div id="view-browse">
    <div class="chips" id="collection-chips"></div>
    <div class="workspace">
      <div class="grid-pane">
        <div class="icon-grid" id="icon-grid"></div>
        <div class="empty hidden" id="empty-state">暂无匹配图标，请尝试其他关键词或切换图库</div>
      </div>
      <aside class="inspector" id="inspector">
        <div class="empty" id="inspector-empty">选择任意图标查看详情、切换格式或导出到项目</div>
        <div class="hidden" id="inspector-body">
          <div class="stage" id="preview-stage">
            <button class="btn btn-sm stage-toggle" id="invert-btn" type="button">反色预览</button>
            <div id="stage-svg"></div>
          </div>
          <div>
            <div class="detail-title" id="detail-name"></div>
            <div class="detail-sub" id="detail-meta"></div>
          </div>
          <div class="control-row">
            <label>
              输出格式
              <select class="select" id="target-select">
                <option value="svg">SVG</option>
                <option value="html">HTML</option>
                <option value="react">React TSX</option>
                <option value="vue">Vue SFC</option>
                <option value="swiftui">SwiftUI</option>
              </select>
            </label>
            <label>
              尺寸 (px)
              <input class="input" id="size-input" type="number" min="8" max="512" value="24" />
            </label>
            <label>
              颜色
              <input class="input" id="color-input" type="text" placeholder="currentColor" value="currentColor" />
            </label>
          </div>
          <pre class="code-box" id="code-preview"></pre>
          <div class="actions">
            <button class="btn" id="copy-code-btn" type="button">复制代码</button>
            <button class="btn btn-primary" id="insert-btn" type="button">发给 Codex 写入项目</button>
          </div>
        </div>
      </aside>
    </div>
  </div>

  <div class="library-pane hidden" id="view-libraries">
    <div>
      <div class="section-head">
        <span class="section-title">团队与内置图标来源</span>
        <button class="btn btn-sm" id="refresh-sources-btn" type="button">刷新状态</button>
      </div>
      <div class="list" id="sources-list"></div>
    </div>
    <div>
      <div class="section-head">
        <span class="section-title">开源图标库</span>
        <div class="search-form" style="max-width:280px">
          <input class="input" id="library-search-input" type="search" placeholder="筛选 Iconify 图库" />
          <button class="btn btn-sm" id="library-search-btn" type="button">查找</button>
        </div>
      </div>
      <div class="list" id="libraries-list"></div>
    </div>
  </div>
</div>
<div class="toast" id="toast"></div>
<script>
(() => {
  const state = {
    view: "browse",
    query: "",
    sourceId: "",
    collection: "",
    icons: [],
    total: 0,
    warning: "",
    sources: [],
    libraries: [],
    selectedIcon: null,
    exportResult: null,
    target: "svg",
    size: 24,
    color: "currentColor",
    invertStage: false,
    connected: false,
    nextId: 1,
    pending: new Map(),
  };

  const els = {
    tabBrowse: document.getElementById("tab-browse"),
    tabLibraries: document.getElementById("tab-libraries"),
    viewBrowse: document.getElementById("view-browse"),
    viewLibraries: document.getElementById("view-libraries"),
    searchForm: document.getElementById("search-form"),
    searchInput: document.getElementById("search-input"),
    statusText: document.getElementById("status-text"),
    countText: document.getElementById("count-text"),
    chips: document.getElementById("collection-chips"),
    grid: document.getElementById("icon-grid"),
    empty: document.getElementById("empty-state"),
    inspectorEmpty: document.getElementById("inspector-empty"),
    inspectorBody: document.getElementById("inspector-body"),
    stage: document.getElementById("preview-stage"),
    stageSvg: document.getElementById("stage-svg"),
    invertBtn: document.getElementById("invert-btn"),
    detailName: document.getElementById("detail-name"),
    detailMeta: document.getElementById("detail-meta"),
    targetSelect: document.getElementById("target-select"),
    sizeInput: document.getElementById("size-input"),
    colorInput: document.getElementById("color-input"),
    codePreview: document.getElementById("code-preview"),
    copyCodeBtn: document.getElementById("copy-code-btn"),
    insertBtn: document.getElementById("insert-btn"),
    sourcesList: document.getElementById("sources-list"),
    librariesList: document.getElementById("libraries-list"),
    refreshSourcesBtn: document.getElementById("refresh-sources-btn"),
    librarySearchInput: document.getElementById("library-search-input"),
    librarySearchBtn: document.getElementById("library-search-btn"),
    toast: document.getElementById("toast"),
  };

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("show");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => els.toast.classList.remove("show"), 1800);
  }

  function applyTheme(theme) {
    if (theme === "dark" || theme === "light") {
      document.documentElement.dataset.theme = theme;
      return;
    }
    const dark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }

  function renderSafeSvg(container, svgMarkup) {
    container.textContent = "";
    if (!svgMarkup || typeof svgMarkup !== "string") return;
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(svgMarkup, "image/svg+xml");
      const root = doc.documentElement;
      if (!root || root.tagName.toLowerCase() !== "svg") return;
      const forbidden = root.querySelectorAll("script, foreignObject, iframe, object, embed");
      forbidden.forEach((node) => node.remove());
      for (const el of [root, ...root.querySelectorAll("*")]) {
        for (const attr of Array.from(el.attributes)) {
          if (/^on/i.test(attr.name) || /javascript:/i.test(attr.value)) {
            el.removeAttribute(attr.name);
          }
        }
      }
      container.appendChild(document.importNode(root, true));
    } catch {}
  }

  function postRpc(payload) {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(payload, "*");
    }
  }

  function sendRequest(method, params) {
    const id = state.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        state.pending.delete(id);
        reject(new Error("宿主响应超时"));
      }, 20000);
      state.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      postRpc({ jsonrpc: "2.0", id, method, params });
    });
  }

  function sendNotification(method, params) {
    postRpc({ jsonrpc: "2.0", method, params });
  }

  function notifySize() {
    const height = Math.max(520, Math.min(920, document.documentElement.scrollHeight));
    sendNotification("ui/notifications/size-changed", { height });
  }

  function extractToolPayload(result) {
    if (!result || typeof result !== "object") return null;
    if (result.structuredContent && typeof result.structuredContent === "object") {
      return result.structuredContent;
    }
    const textBlock = Array.isArray(result.content)
      ? result.content.find((item) => item && item.type === "text" && typeof item.text === "string")
      : null;
    if (!textBlock) return null;
    try {
      return JSON.parse(textBlock.text);
    } catch {
      return null;
    }
  }

  async function callTool(name, args) {
    const result = await sendRequest("tools/call", { name, arguments: args || {} });
    if (result && result.isError) {
      const msg = Array.isArray(result.content) && result.content[0]?.text
        ? result.content[0].text
        : "操作失败";
      throw new Error(msg);
    }
    return extractToolPayload(result);
  }

  function applyPayload(payload) {
    if (!payload || typeof payload !== "object") return;
    if (Array.isArray(payload.sources)) state.sources = payload.sources;
    if (Array.isArray(payload.libraries)) state.libraries = payload.libraries;
    if (typeof payload.query === "string") {
      state.query = payload.query;
      els.searchInput.value = payload.query;
    }
    if (Array.isArray(payload.icons)) {
      state.icons = payload.icons;
      state.total = typeof payload.total === "number" ? payload.total : payload.icons.length;
      state.warning = typeof payload.warning === "string" ? payload.warning : "";
      renderBrowse();
      if (state.icons.length && (!state.selectedIcon || !state.icons.some((i) => i.id === state.selectedIcon.id))) {
        selectIcon(state.icons[0]);
      }
    }
    if (payload.icon && typeof payload.code === "string") {
      state.selectedIcon = {
        ...payload.icon,
        svg: payload.previewSvg || payload.icon.svg || state.selectedIcon?.svg || "",
      };
      state.exportResult = payload;
      if (payload.target) {
        state.target = payload.target;
        els.targetSelect.value = payload.target;
      }
      renderInspector();
    }
    renderLibraries();
    notifySize();
  }

  function renderChips() {
    els.chips.textContent = "";
    const options = [{ label: "全部图库", sourceId: "", collection: "" }];
    for (const source of state.sources) {
      if (source.kind === "repository") {
        options.push({ label: source.name, sourceId: source.id, collection: "" });
      }
    }
    const seenCollections = new Set();
    for (const icon of state.icons) {
      if (icon.sourceId === "public" && icon.collection && !seenCollections.has(icon.collection)) {
        seenCollections.add(icon.collection);
        options.push({ label: icon.collection, sourceId: "public", collection: icon.collection });
      }
    }
    for (const opt of options) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "chip" +
        (state.sourceId === opt.sourceId && state.collection === opt.collection ? " active" : "");
      btn.textContent = opt.label;
      btn.addEventListener("click", () => {
        state.sourceId = opt.sourceId;
        state.collection = opt.collection;
        runSearch();
      });
      els.chips.appendChild(btn);
    }
  }

  function renderBrowse() {
    renderChips();
    els.grid.textContent = "";
    els.statusText.textContent = state.warning || (state.query ? "关键词：" + state.query : "当前可用图标");
    els.countText.textContent = "显示 " + state.icons.length + " / 共 " + state.total;
    if (!state.icons.length) {
      els.empty.classList.remove("hidden");
      return;
    }
    els.empty.classList.add("hidden");
    for (const icon of state.icons) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "icon-card" + (state.selectedIcon?.id === icon.id ? " selected" : "");
      const preview = document.createElement("div");
      preview.className = "icon-preview";
      if (icon.svg) renderSafeSvg(preview, icon.svg);
      const name = document.createElement("div");
      name.className = "icon-name";
      name.textContent = icon.name;
      const meta = document.createElement("div");
      meta.className = "icon-meta";
      meta.textContent = icon.collection;
      card.append(preview, name, meta);
      card.addEventListener("click", () => selectIcon(icon));
      els.grid.appendChild(card);
    }
  }

  function renderInspector() {
    if (!state.selectedIcon) {
      els.inspectorEmpty.classList.remove("hidden");
      els.inspectorBody.classList.add("hidden");
      return;
    }
    els.inspectorEmpty.classList.add("hidden");
    els.inspectorBody.classList.remove("hidden");
    els.stage.classList.toggle("invert", state.invertStage);
    const svg = state.exportResult?.previewSvg || state.selectedIcon.svg || "";
    renderSafeSvg(els.stageSvg, svg);
    els.detailName.textContent = state.selectedIcon.name;
    const parts = [state.selectedIcon.collection, state.selectedIcon.id];
    if (state.selectedIcon.license) parts.push(state.selectedIcon.license);
    els.detailMeta.textContent = parts.join(" · ");
    els.codePreview.textContent = state.exportResult?.code || "正在生成导出代码";
  }

  async function selectIcon(icon) {
    state.selectedIcon = icon;
    state.exportResult = null;
    renderBrowse();
    renderInspector();
    await loadExport();
  }

  async function loadExport() {
    if (!state.selectedIcon || !state.connected) return;
    try {
      const args = {
        id: state.selectedIcon.id,
        target: state.target,
        size: Number(state.size) || 24,
      };
      if (state.color.trim()) args.color = state.color.trim();
      const payload = await callTool("get_icon", args);
      if (payload) {
        state.exportResult = payload;
        if (payload.previewSvg && state.selectedIcon && !state.selectedIcon.svg) {
          state.selectedIcon.svg = payload.previewSvg;
        }
        renderInspector();
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : "导出失败");
    }
  }

  async function runSearch() {
    if (!state.connected) return;
    els.statusText.textContent = "正在检索图标";
    try {
      const args = { query: state.query, limit: 36 };
      if (state.sourceId) args.sourceId = state.sourceId;
      if (state.collection) args.collection = state.collection;
      const payload = await callTool("browse_icons", args);
      if (payload) applyPayload(payload);
    } catch (error) {
      els.statusText.textContent = error instanceof Error ? error.message : "检索失败";
    }
  }

  async function refreshSources() {
    if (!state.connected) return;
    try {
      const sources = await callTool("list_sources", {});
      if (Array.isArray(sources)) state.sources = sources;
      const libs = await callTool("list_public_libraries", {
        query: els.librarySearchInput.value.trim(),
        limit: 24,
      });
      if (libs && Array.isArray(libs.libraries)) state.libraries = libs.libraries;
      renderLibraries();
      renderChips();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "加载图库失败");
    }
  }

  function renderLibraries() {
    els.sourcesList.textContent = "";
    for (const source of state.sources) {
      const row = document.createElement("div");
      row.className = "row-card";
      const info = document.createElement("div");
      info.className = "row-info";
      const title = document.createElement("div");
      title.className = "row-title";
      title.textContent = source.name;
      const sub = document.createElement("div");
      sub.className = "row-sub";
      sub.textContent =
        source.kind === "public"
          ? "内置开源图库"
          : (source.branch || "main") + " · " + source.iconCount + " 个图标" + (source.error ? " · " + source.error : "");
      info.append(title, sub);
      row.appendChild(info);
      if (source.kind === "repository") {
        const syncBtn = document.createElement("button");
        syncBtn.type = "button";
        syncBtn.className = "btn btn-sm";
        syncBtn.textContent = "同步";
        syncBtn.addEventListener("click", async () => {
          syncBtn.disabled = true;
          syncBtn.textContent = "同步中";
          try {
            await callTool("sync_repository", { sourceId: source.id });
            showToast("同步完成");
            await refreshSources();
          } catch (error) {
            showToast(error instanceof Error ? error.message : "同步失败");
          } finally {
            syncBtn.disabled = false;
            syncBtn.textContent = "同步";
          }
        });
        row.appendChild(syncBtn);
      }
      els.sourcesList.appendChild(row);
    }

    els.librariesList.textContent = "";
    for (const lib of state.libraries) {
      const row = document.createElement("div");
      row.className = "row-card";
      const info = document.createElement("div");
      info.className = "row-info";
      const title = document.createElement("div");
      title.className = "row-title";
      title.textContent = lib.name + " (" + lib.id + ")";
      const sub = document.createElement("div");
      sub.className = "row-sub";
      sub.textContent = (lib.total || 0) + " 个图标" + (lib.license ? " · " + lib.license : "");
      info.append(title, sub);
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "btn btn-sm" + (lib.active ? "" : " btn-primary");
      toggleBtn.textContent = lib.active ? "移除" : "启用";
      toggleBtn.addEventListener("click", async () => {
        toggleBtn.disabled = true;
        try {
          await callTool(lib.active ? "remove_public_library" : "add_public_library", { id: lib.id });
          showToast(lib.active ? "已移除图库" : "已启用图库");
          await refreshSources();
        } catch (error) {
          showToast(error instanceof Error ? error.message : "操作失败");
        } finally {
          toggleBtn.disabled = false;
        }
      });
      row.append(info, toggleBtn);
      els.librariesList.appendChild(row);
    }
  }

  function switchView(view) {
    state.view = view;
    els.tabBrowse.classList.toggle("active", view === "browse");
    els.tabLibraries.classList.toggle("active", view === "libraries");
    els.viewBrowse.classList.toggle("hidden", view !== "browse");
    els.viewLibraries.classList.toggle("hidden", view !== "libraries");
    if (view === "libraries") refreshSources();
    notifySize();
  }

  els.tabBrowse.addEventListener("click", () => switchView("browse"));
  els.tabLibraries.addEventListener("click", () => switchView("libraries"));
  els.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    state.query = els.searchInput.value.trim();
    if (state.view !== "browse") switchView("browse");
    runSearch();
  });
  els.invertBtn.addEventListener("click", () => {
    state.invertStage = !state.invertStage;
    renderInspector();
  });
  els.targetSelect.addEventListener("change", () => {
    state.target = els.targetSelect.value;
    loadExport();
  });
  els.sizeInput.addEventListener("change", () => {
    state.size = Math.max(8, Math.min(512, Number(els.sizeInput.value) || 24));
    loadExport();
  });
  els.colorInput.addEventListener("change", () => {
    state.color = els.colorInput.value.trim();
    loadExport();
  });
  els.copyCodeBtn.addEventListener("click", async () => {
    const text = state.exportResult?.code || "";
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast("代码已复制");
    } catch {
      showToast("当前宿主限制剪贴板访问，请点击发给 Codex");
    }
  });
  els.insertBtn.addEventListener("click", async () => {
    if (!state.selectedIcon) return;
    const text =
      "请使用 DesiCast 导出图标 " +
      state.selectedIcon.id +
      "（目标格式：" +
      state.target +
      "，尺寸：" +
      state.size +
      "px" +
      (state.color ? "，颜色：" + state.color : "") +
      "）并写入当前项目";
    try {
      await sendRequest("ui/message", {
        role: "user",
        content: [{ type: "text", text }],
      });
      showToast("已发送到 Codex 对话");
    } catch {
      showToast("无法直接发送消息，请复制图标 ID：" + state.selectedIcon.id);
    }
  });
  els.refreshSourcesBtn.addEventListener("click", refreshSources);
  els.librarySearchBtn.addEventListener("click", refreshSources);
  els.librarySearchInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      refreshSources();
    }
  });

  window.addEventListener("message", (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== "object") return;
    if (msg.id !== undefined && state.pending.has(msg.id)) {
      const entry = state.pending.get(msg.id);
      state.pending.delete(msg.id);
      if (msg.error) entry.reject(new Error(msg.error.message || "RPC 错误"));
      else entry.resolve(msg.result);
      return;
    }
    if (msg.method === "ui/notifications/host-context-changed" && msg.params?.theme) {
      applyTheme(msg.params.theme);
    } else if (msg.method === "ui/notifications/tool-input" && msg.params?.arguments) {
      const args = msg.params.arguments;
      if (typeof args.query === "string") {
        state.query = args.query;
        els.searchInput.value = args.query;
      }
    } else if (msg.method === "ui/notifications/tool-result" && msg.params) {
      const payload = extractToolPayload(msg.params);
      if (payload) applyPayload(payload);
    }
  });

  applyTheme();
  sendRequest("ui/initialize", {
    protocolVersion: "2026-01-26",
    appInfo: { name: "DesiCast", version: "${APP_VERSION}" },
    appCapabilities: {},
  })
    .then((result) => {
      state.connected = true;
      if (result?.hostContext?.theme) applyTheme(result.hostContext.theme);
      sendNotification("ui/notifications/initialized", {});
      if (!state.icons.length) runSearch();
    })
    .catch(() => {
      els.statusText.textContent = "等待宿主传入图标数据";
    });
})();
</script>
</body>
</html>`;
}
