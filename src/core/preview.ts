import sharp from "sharp";
import { normalizedSvg } from "./svg";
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
 * Renders a crisp labeled PNG contact sheet of up to 16 icons using sharp.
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

  for (let index = 0; index < items.length; index++) {
    const icon = items[index];
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = padding + col * (tileWidth + gap);
    const y = padding + headerHeight + row * (tileHeight + gap);

    cardsSvg.push(
      `<rect x="${x}" y="${y}" width="${tileWidth}" height="${tileHeight}" rx="12" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>`,
      `<rect x="${x + 10}" y="${y + 10}" width="32" height="20" rx="6" fill="${palette.badgeBg}"/>`,
      `<text x="${x + 26}" y="${y + 24}" text-anchor="middle" fill="${palette.badgeText}" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', monospace" font-size="11" font-weight="600">#${index + 1}</text>`,
      `<text x="${x + tileWidth / 2}" y="${y + 128}" text-anchor="middle" fill="${palette.label}" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif" font-size="13" font-weight="500">${escapeXml(truncateLabel(icon.name, 20))}</text>`,
      `<text x="${x + tileWidth / 2}" y="${y + 148}" text-anchor="middle" fill="${palette.meta}" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif" font-size="11">${escapeXml(truncateLabel(icon.collection, 22))}</text>`,
    );

    try {
      const safeSvg = normalizedSvg(icon.svg, iconSize, palette.iconColor);
      const renderedIcon = await sharp(Buffer.from(safeSvg), { density: 144 })
        .resize(iconSize, iconSize, {
          fit: "contain",
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer();
      composites.push({
        input: renderedIcon,
        left: Math.round(x + (tileWidth - iconSize) / 2),
        top: Math.round(y + 40),
      });
    } catch {
      cardsSvg.push(
        `<text x="${x + tileWidth / 2}" y="${y + 76}" text-anchor="middle" fill="${palette.meta}" font-family="sans-serif" font-size="11">SVG</text>`,
      );
    }
  }

  const baseSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="${width}" height="${height}" fill="${palette.canvas}"/>
    ${cardsSvg.join("\n")}
  </svg>`;

  const buffer = await sharp(Buffer.from(baseSvg))
    .composite(composites)
    .png({ compressionLevel: 9 })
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
