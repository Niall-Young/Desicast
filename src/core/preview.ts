import type sharp from "sharp";
import { normalizedSvg, sanitizeSvg } from "./svg";
import type { Icon } from "./types";

export interface ContactSheetOptions {
  theme?: "light" | "dark";
  columns?: number;
  title?: string;
}

export interface ContactSheetResult {
  mimeType: "image/png";
  buffer: Buffer;
  base64: string;
  width: number;
  height: number;
  count: number;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function truncateLabel(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  return `${value.slice(0, Math.max(1, maxChars - 1))}…`;
}

/**
 * Renders a crisp labeled PNG contact sheet of up to 16 icons using lazily loaded sharp.
 * Each icon SVG is sanitized and rasterized independently before compositing
 * so untrusted or complex icon geometry cannot break the grid layout.
 */
export async function renderIconContactSheet(
  icons: Icon[],
  options: ContactSheetOptions = {},
): Promise<ContactSheetResult> {
  const items = icons.slice(0, 16);
  if (!items.length) {
    throw new Error("没有可预览的图标");
  }

  const sharpLib = (await import("sharp")).default;
  const theme = options.theme === "dark" ? "dark" : "light";
  const palette =
    theme === "dark"
      ? {
          canvas: "#141416",
          card: "#1d1d21",
          border: "#2e2e36",
          badgeBg: "#2b2b33",
          badgeText: "#a1a1aa",
          iconColor: "#f4f4f5",
          title: "#f4f4f5",
          label: "#e4e4e7",
          meta: "#a1a1aa",
        }
      : {
          canvas: "#f7f7f8",
          card: "#ffffff",
          border: "#e4e4e7",
          badgeBg: "#f1f1f4",
          badgeText: "#52525b",
          iconColor: "#18181b",
          title: "#18181b",
          label: "#18181b",
          meta: "#71717a",
        };

  const columns = Math.max(
    1,
    Math.min(options.columns ?? (items.length <= 2 ? items.length : 4), 4, items.length),
  );
  const rows = Math.ceil(items.length / columns);
  const padding = 24;
  const gap = 14;
  const headerHeight = options.title ? 40 : 0;
  const tileWidth = 184;
  const tileHeight = 164;
  const iconSize = 60;
  const width = padding * 2 + columns * tileWidth + (columns - 1) * gap;
  const height =
    padding * 2 + headerHeight + rows * tileHeight + (rows - 1) * gap;

  const cardsSvg: string[] = [];
  const composites: sharp.OverlayOptions[] = [];

  if (options.title) {
    cardsSvg.push(
      `<text x="${padding}" y="${padding + 22}" fill="${palette.title}" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif" font-size="16" font-weight="600">${escapeXml(truncateLabel(options.title, 64))}</text>`,
    );
  }

  const renderedTiles = await Promise.all(
    items.map(async (icon, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      const x = padding + col * (tileWidth + gap);
      const y = padding + headerHeight + row * (tileHeight + gap);
      const tileCards = [
        `<rect x="${x}" y="${y}" width="${tileWidth}" height="${tileHeight}" rx="12" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>`,
        `<rect x="${x + 10}" y="${y + 10}" width="32" height="20" rx="6" fill="${palette.badgeBg}"/>`,
        `<text x="${x + 26}" y="${y + 24}" text-anchor="middle" fill="${palette.badgeText}" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', monospace" font-size="11" font-weight="600">#${index + 1}</text>`,
        `<text x="${x + tileWidth / 2}" y="${y + 128}" text-anchor="middle" fill="${palette.label}" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif" font-size="13" font-weight="500">${escapeXml(truncateLabel(icon.name, 20))}</text>`,
        `<text x="${x + tileWidth / 2}" y="${y + 148}" text-anchor="middle" fill="${palette.meta}" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif" font-size="11">${escapeXml(truncateLabel(icon.collection, 22))}</text>`,
      ];
      try {
        const safeSvg = normalizedSvg(icon.svg, iconSize, palette.iconColor);
        const renderedIcon = await sharpLib(Buffer.from(safeSvg), {
          density: 144,
        })
          .resize(iconSize, iconSize, {
            fit: "contain",
            background: { r: 0, g: 0, b: 0, alpha: 0 },
          })
          .png()
          .toBuffer();
        return {
          tileCards,
          composite: {
            input: renderedIcon,
            left: Math.round(x + (tileWidth - iconSize) / 2),
            top: Math.round(y + 40),
          } as sharp.OverlayOptions,
        };
      } catch {
        tileCards.push(
          `<text x="${x + tileWidth / 2}" y="${y + 76}" text-anchor="middle" fill="${palette.meta}" font-family="sans-serif" font-size="11">SVG</text>`,
        );
        return { tileCards, composite: undefined };
      }
    }),
  );

  for (const tile of renderedTiles) {
    cardsSvg.push(...tile.tileCards);
    if (tile.composite) composites.push(tile.composite);
  }

  const baseSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="${width}" height="${height}" fill="${palette.canvas}"/>
    ${cardsSvg.join("\n")}
  </svg>`;

  const buffer = await sharpLib(Buffer.from(baseSvg))
    .composite(composites)
    .png({ compressionLevel: 6 })
    .toBuffer();

  return {
    mimeType: "image/png",
    buffer,
    base64: buffer.toString("base64"),
    width,
    height,
    count: items.length,
  };
}

/**
 * Generates a self-contained interactive HTML preview (zero external requests,
 * zero sharp dependency, zero resident server) for viewing and picking icons.
 */
export function renderIconPreviewHtml(
  icons: Icon[],
  options: { theme?: "light" | "dark"; title?: string; fragment?: boolean } = {},
): string {
  const items = icons.slice(0, 48).map((icon, index) => ({
    index: index + 1,
    id: icon.id,
    name: icon.name,
    collection: icon.collection,
    license: icon.license ?? "",
    sourceUrl: icon.sourceUrl,
    svg: sanitizeSvg(icon.svg),
  }));
  if (!items.length) throw new Error("没有可预览的图标");

  const theme = options.theme === "dark" ? "dark" : "light";
  const title = options.title?.trim() || "DesiCast 图标预览";
  const dataJson = JSON.stringify(items).replaceAll("<", "\\u003c");
  const rootId = "desicast-preview-root";

  const body = `<div id="${rootId}" data-theme="${theme}" style="font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',sans-serif;background:${theme === "dark" ? "#141416" : "#f7f7f8"};color:${theme === "dark" ? "#f4f4f5" : "#18181b"};padding:16px;border-radius:12px;">
  <style>
    #${rootId} * { box-sizing: border-box; }
    #${rootId}[data-theme="dark"] { --bg:#141416; --card:#1d1d21; --border:#2e2e36; --muted:#a1a1aa; --text:#f4f4f5; --active:#2b2b33; }
    #${rootId}[data-theme="light"] { --bg:#f7f7f8; --card:#ffffff; --border:#e4e4e7; --muted:#71717a; --text:#18181b; --active:#ededf0; }
    #${rootId} { background:var(--bg); color:var(--text); }
    #${rootId} .dc-bar { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:12px; flex-wrap:wrap; }
    #${rootId} .dc-title { font-size:15px; font-weight:600; }
    #${rootId} .dc-btn { border:1px solid var(--border); background:var(--card); color:var(--text); border-radius:8px; padding:5px 10px; font:inherit; font-size:12px; cursor:pointer; }
    #${rootId} .dc-layout { display:grid; grid-template-columns:minmax(0,1fr) 260px; gap:12px; }
    @media (max-width:680px) { #${rootId} .dc-layout { grid-template-columns:1fr; } }
    #${rootId} .dc-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(108px,1fr)); gap:10px; }
    #${rootId} .dc-card { border:1px solid var(--border); background:var(--card); color:var(--text); border-radius:10px; padding:12px 8px 10px; display:flex; flex-direction:column; align-items:center; gap:6px; cursor:pointer; text-align:center; }
    #${rootId} .dc-card.selected { border-color:var(--text); background:var(--active); }
    #${rootId} .dc-svg { width:32px; height:32px; display:flex; align-items:center; justify-content:center; }
    #${rootId} .dc-svg svg { width:28px; height:28px; display:block; }
    #${rootId} .dc-name { font-size:12px; font-weight:500; width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    #${rootId} .dc-meta { font-size:11px; color:var(--muted); width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    #${rootId} .dc-detail { border:1px solid var(--border); background:var(--card); border-radius:10px; padding:14px; display:flex; flex-direction:column; gap:10px; }
    #${rootId} .dc-stage { height:104px; border-radius:8px; border:1px solid var(--border); background:var(--bg); display:flex; align-items:center; justify-content:center; }
    #${rootId} .dc-stage svg { width:52px; height:52px; }
    #${rootId} .dc-cmd { font-family:ui-monospace,Menlo,monospace; font-size:11px; background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:8px; word-break:break-all; margin:0; }
  </style>
  <div class="dc-bar">
    <div class="dc-title">${escapeXml(title)}</div>
    <button type="button" class="dc-btn" data-action="theme">切换明暗</button>
  </div>
  <div class="dc-layout">
    <div class="dc-grid" data-role="grid"></div>
    <div class="dc-detail" data-role="detail">
      <div class="dc-stage" data-role="stage"></div>
      <div style="font-weight:600;font-size:14px" data-role="name"></div>
      <div style="font-size:11px;color:var(--muted);word-break:break-all" data-role="id"></div>
      <pre class="dc-cmd" data-role="cmd"></pre>
      <button type="button" class="dc-btn" data-action="copy-id">复制图标 ID</button>
    </div>
  </div>
  <script>
  (() => {
    const items = ${dataJson};
    const root = document.getElementById("${rootId}");
    const grid = root.querySelector('[data-role="grid"]');
    const stage = root.querySelector('[data-role="stage"]');
    const nameEl = root.querySelector('[data-role="name"]');
    const idEl = root.querySelector('[data-role="id"]');
    const cmdEl = root.querySelector('[data-role="cmd"]');
    let current = items[0];
    function mountSvg(target, markup) {
      target.textContent = "";
      const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
      if (doc.documentElement && doc.documentElement.tagName.toLowerCase() === "svg") {
        target.appendChild(document.importNode(doc.documentElement, true));
      }
    }
    function select(item) {
      current = item;
      grid.querySelectorAll(".dc-card").forEach((el, idx) => el.classList.toggle("selected", items[idx].id === item.id));
      mountSvg(stage, item.svg);
      nameEl.textContent = "#" + item.index + " " + item.name;
      idEl.textContent = item.id + (item.license ? " · " + item.license : "");
      cmdEl.textContent = "desicast get " + item.id + " --target react";
    }
    items.forEach((item) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "dc-card";
      const box = document.createElement("div");
      box.className = "dc-svg";
      mountSvg(box, item.svg);
      const label = document.createElement("div");
      label.className = "dc-name";
      label.textContent = "#" + item.index + " " + item.name;
      const meta = document.createElement("div");
      meta.className = "dc-meta";
      meta.textContent = item.collection;
      card.append(box, label, meta);
      card.addEventListener("click", () => select(item));
      grid.appendChild(card);
    });
    root.querySelector('[data-action="theme"]').addEventListener("click", () => {
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    });
    root.querySelector('[data-action="copy-id"]').addEventListener("click", () => {
      if (current && navigator.clipboard) navigator.clipboard.writeText(current.id).catch(() => {});
    });
    if (current) select(current);
  })();
  </script>
</div>`;

  if (options.fragment) return body;
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeXml(title)}</title>
</head>
<body style="margin:0;padding:12px;background:${theme === "dark" ? "#0f0f11" : "#f1f1f3"};">${body}</body>
</html>`;
}
