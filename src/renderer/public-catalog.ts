import type { Collection } from "../core/types";

export const PUBLIC_CATEGORY_OTHER = "__other__";

export type PublicCatalogStatusFilter = "all" | "installed" | "uninstalled";

export const publicCatalogStatusItems: {
  value: PublicCatalogStatusFilter;
  label: string;
}[] = [
  { value: "all", label: "全部" },
  { value: "installed", label: "已安装" },
  { value: "uninstalled", label: "未安装" },
];

export const publicCategoryLabels: Record<string, string> = {
  "UI 24px": "常用 UI（24px）",
  "UI 16px / 32px": "常用 UI（16px / 32px）",
  "UI Other / Mixed Grid": "常用 UI（其他网格）",
  Material: "Material 风格",
  "UI Multicolor": "多色 UI",
  Programming: "编程与开发",
  Logos: "品牌与 Logo",
  Emoji: "表情符号",
  Location: "地点与地图",
  Flags: "国旗与地区",
  "Holiday / Seasonal": "节日与季节",
  Apps: "应用图标",
  Thematic: "主题图标",
  "High Detail": "高细节线条",
  "High Detail Multicolor": "高细节多色",
  "Archive / Unmaintained": "归档图库",
};

const categoryOrder = Object.keys(publicCategoryLabels);

const featuredPublicOrder = [
  "material-symbols",
  "ph",
  "ri",
  "heroicons",
  "solar",
  "hugeicons",
  "iconoir",
  "mdi",
  "fluent",
  "carbon",
  "bi",
  "ant-design",
  "ion",
  "feather",
  "radix-icons",
  "octicon",
  "fa6-solid",
  "fa6-regular",
  "bx",
  "majesticons",
  "tdesign",
  "proicons",
  "mynaui",
  "si",
  "simple-icons",
  "logos",
  "fluent-emoji",
  "fluent-emoji-flat",
  "noto",
  "twemoji",
  "lucide",
  "tabler",
  "uil",
  "mingcute",
  "ic",
  "eva",
] as const;

const featuredRank = new Map<string, number>(
  featuredPublicOrder.map((id, index) => [id, index]),
);

export function libraryMonogram(
  name: string,
  id: string,
  maxLength: 1 | 2 = 2,
): string {
  const tokens = (name || id)
    .replace(/[^a-zA-Z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .filter(Boolean);
  if (maxLength === 1) {
    const first = tokens[0]?.[0] ?? id[0] ?? "?";
    return first.toUpperCase();
  }
  if (tokens.length >= 2) {
    return `${tokens[0][0]}${tokens[1][0]}`.toUpperCase();
  }
  const single = tokens[0] ?? id;
  return single.slice(0, 2).toUpperCase() || "?";
}

export function formatPublicCategory(category?: string): string {
  if (!category) return "其他";
  return publicCategoryLabels[category] ?? category;
}

export function catalogCategoryItems(
  collections: readonly Collection[],
): { value: string; label: string }[] {
  const present = new Set<string>();
  let hasOther = false;
  for (const item of collections) {
    if (item.category) present.add(item.category);
    else hasOther = true;
  }
  const ordered = [...present].sort((a, b) => {
    const aIndex = categoryOrder.indexOf(a);
    const bIndex = categoryOrder.indexOf(b);
    if (aIndex >= 0 && bIndex >= 0) return aIndex - bIndex;
    if (aIndex >= 0) return -1;
    if (bIndex >= 0) return 1;
    return a.localeCompare(b, "en");
  });
  const items = ordered.map((value) => ({
    value,
    label: formatPublicCategory(value),
  }));
  if (hasOther) items.push({ value: PUBLIC_CATEGORY_OTHER, label: "其他" });
  return items;
}

export function filterAndSortPublicCatalog(
  collections: readonly Collection[],
  options: {
    query?: string;
    category?: string;
    status?: PublicCatalogStatusFilter;
    activeIds?: ReadonlySet<string>;
  } = {},
): Collection[] {
  const query = options.query?.trim().toLocaleLowerCase() ?? "";
  const category = options.category ?? "";
  const status = options.status ?? "all";
  const activeIds = options.activeIds ?? new Set<string>();

  const matches = collections.filter((item) => {
    const isActive = activeIds.has(item.id);
    if (status === "installed" && !isActive) return false;
    if (status === "uninstalled" && isActive) return false;
    if (
      item.hidden &&
      !query &&
      category !== "Archive / Unmaintained" &&
      !isActive
    ) {
      return false;
    }
    if (category) {
      if (category === PUBLIC_CATEGORY_OTHER) {
        if (item.category) return false;
      } else if (item.category !== category) {
        return false;
      }
    }
    if (!query) return true;
    const haystack = [
      item.id,
      item.name,
      item.authorName ?? "",
      item.category ?? "",
      item.category ? formatPublicCategory(item.category) : "",
    ]
      .join(" ")
      .toLocaleLowerCase();
    return haystack.includes(query);
  });

  const queryMatchRank = (item: Collection) => {
    if (!query) return 0;
    const id = item.id.toLocaleLowerCase();
    const name = item.name.toLocaleLowerCase();
    if (id === query || name === query) return 0;
    if (id.startsWith(query) || name.startsWith(query)) return 1;
    return 2;
  };

  return [...matches].sort((a, b) => {
    if (query) {
      const matchDiff = queryMatchRank(a) - queryMatchRank(b);
      if (matchDiff !== 0) return matchDiff;
    }
    const aArchive = a.category === "Archive / Unmaintained" ? 1 : 0;
    const bArchive = b.category === "Archive / Unmaintained" ? 1 : 0;
    if (aArchive !== bArchive) return aArchive - bArchive;

    const aFeatured = featuredRank.get(a.id);
    const bFeatured = featuredRank.get(b.id);
    if (aFeatured !== undefined && bFeatured !== undefined) {
      return aFeatured - bFeatured;
    }
    if (aFeatured !== undefined) return -1;
    if (bFeatured !== undefined) return 1;

    if (b.total !== a.total) return b.total - a.total;
    return a.name.localeCompare(b.name, "en", { sensitivity: "base" });
  });
}
