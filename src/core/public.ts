import { randomUUID } from "node:crypto";
import { Store } from "./store";
import { sanitizeSvg } from "./svg";
import { getIconData, iconToSVG } from "@iconify/utils";
import { publicSearchCollections } from "./search-scope";
import type {
  Collection,
  CollectionPreview,
  CollectionPreviewIcon,
  Icon,
} from "./types";

export const aliases: Record<string, string> = {
  搜索: "search",
  设置: "settings",
  首页: "home",
  用户: "user",
  关闭: "close",
  添加: "plus",
  删除: "trash",
  编辑: "edit",
  下载: "download",
  上传: "upload",
  退出登录: "log-out",
  收起侧栏: "panel-left-close",
  文件夹: "folder",
  文件: "file",
  复制: "copy",
  箭头: "arrow",
  菜单: "menu",
  通知: "bell",
  收藏: "heart",
  图片: "image",
  日历: "calendar",
  锁: "lock",
  勾选: "check",
};
export function translateQuery(query: string) {
  let result = query.trim();
  for (const [key, value] of Object.entries(aliases).sort(
    (a, b) => b[0].length - a[0].length,
  ))
    result = result.replaceAll(key, value);
  return result;
}
const DEFAULT_PUBLIC_API_HOSTS = [
  "https://api.iconify.design",
  "https://api.simplesvg.com",
  "https://api.unisvg.com",
] as const;

export class PublicLibrary {
  constructor(
    private store: Store,
    private fetcher: typeof fetch = fetch,
    private baseUrl: string = DEFAULT_PUBLIC_API_HOSTS[0],
  ) {}
  private directoryRequest?: Promise<Collection[]>;
  private indexRequests = new Map<string, Promise<string[]>>();
  private previewRequests = new Map<string, Promise<CollectionPreview>>();
  private previewCache = new Map<
    string,
    { revision: string; preview: CollectionPreview }
  >();
  private catalogCache?: {
    version: number;
    time: number;
    items: Collection[];
    byId: Map<string, Collection>;
  };
  private readCatalog() {
    if (this.catalogCache?.version === this.store.settingsVersion) {
      return this.catalogCache;
    }
    const cached = this.store.setting<{ time: number; items: Collection[] }>(
      "collections",
      { time: 0, items: [] },
    );
    const byId = new Map(cached.items.map((item) => [item.id, item]));
    this.catalogCache = {
      version: this.store.settingsVersion,
      time: cached.time,
      items: cached.items,
      byId,
    };
    return this.catalogCache;
  }
  private isRetryableStatus(status: number) {
    return status === 408 || status === 429 || status >= 500;
  }
  private async request(path: string, timeoutMs: number): Promise<Response> {
    const targets =
      this.baseUrl === DEFAULT_PUBLIC_API_HOSTS[0]
        ? DEFAULT_PUBLIC_API_HOSTS
        : [this.baseUrl, this.baseUrl];
    let lastError: unknown;
    let lastResponse: Response | undefined;
    for (const host of targets) {
      try {
        const response = await this.fetcher(`${host}${path}`, {
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (response.ok || !this.isRetryableStatus(response.status))
          return response;
        lastResponse = response;
      } catch (error) {
        lastError = error;
      }
    }
    if (lastResponse) return lastResponse;
    throw lastError ?? new Error("公共图库请求失败");
  }
  private async prefetch(ids: string[]) {
    const collections = await this.collections();
    const byId = new Map(collections.map((item) => [item.id, item]));
    const groups = new Map<string, string[]>();
    for (const id of ids) {
      if (!/^public:[a-z0-9-]+:[a-z0-9-]+$/.test(id)) continue;
      const [, prefix, name] = id.split(":");
      const metadata = byId.get(prefix);
      const cached = this.store.icon(id);
      if (
        !metadata ||
        (cached && cached.publicRevision === this.publicRevision(metadata))
      )
        continue;
      const list = groups.get(prefix);
      if (list) list.push(name);
      else groups.set(prefix, [name]);
    }
    // One icon-set payload replaces many SVG requests, including aliases and
    // transforms through Iconify's renderer. Existing SVG retrieval is fallback.
    const entries = [...groups.entries()];
    for (let start = 0; start < entries.length; start += 4) {
      await Promise.all(
        entries.slice(start, start + 4).map(async ([prefix, names]) => {
          try {
            const response = await this.request(
              `/${prefix}.json?${new URLSearchParams({ icons: [...new Set(names)].join(",") })}`,
              15_000,
            );
            if (!response.ok) return;
            const data = (await response.json()) as Parameters<
              typeof getIconData
            >[0];
            if (data.prefix !== prefix) return;
            const metadata = byId.get(prefix)!;
            const revision = this.publicRevision(metadata);
            const batch: Icon[] = [];
            for (const name of names) {
              const artwork = getIconData(data, name);
              if (!artwork) continue;
              const rendered = iconToSVG(artwork);
              const attributes = Object.entries(rendered.attributes)
                .map(([key, value]) => `${key}="${value}"`)
                .join(" ");
              const svg = sanitizeSvg(
                `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${rendered.body}</svg>`,
              );
              batch.push({
                id: `public:${prefix}:${name}`,
                name,
                sourceId: "public",
                collection: prefix,
                svg,
                publicRevision: revision,
                sourceUrl:
                  metadata.authorUrl ??
                  `https://icon-sets.iconify.design/${prefix}/${name}/`,
                license: metadata.license,
                licenseUrl: metadata.licenseUrl,
              });
            }
            if (batch.length) this.store.cache(batch);
          } catch {
            /* Keep individual SVG retrieval and cached fallback available. */
          }
        }),
      );
    }
  }
  collections(force = false): Promise<Collection[]> {
    if (this.directoryRequest) return this.directoryRequest;
    this.directoryRequest = this.loadCollections(force).finally(() => {
      this.directoryRequest = undefined;
    });
    return this.directoryRequest;
  }
  private withChanges(items: Collection[]) {
    const changesById = this.store.settingsByPrefix<Collection["changes"]>(
      "collection-changes:",
    );
    return items.map((item) => ({
      ...item,
      changes: changesById.get(item.id) ?? undefined,
    }));
  }
  private async loadCollections(force: boolean): Promise<Collection[]> {
    const cached = this.readCatalog();
    if (!force && cached.time > Date.now() - 86_400_000)
      return this.withChanges(cached.items);
    try {
      const response = await this.request("/collections", 15_000);
      if (!response.ok)
        throw new Error(`图库目录不可用（HTTP ${response.status}）`);
      const data = (await response.json()) as Record<
        string,
        {
          name: string;
          total: number;
          version?: string;
          license?: { title?: string; spdx?: string; url?: string };
          author?: { name?: string; url?: string };
          category?: string;
          samples?: string[];
          palette?: boolean;
          hidden?: boolean;
        }
      >;
      let modificationTimes: Record<string, number> = {};
      try {
        const modified = await this.request("/last-modified", 15_000);
        if (modified.ok)
          modificationTimes = (await modified.json()).lastModified ?? {};
      } catch {
        /* Keep previous modification metadata when this optional endpoint is unavailable. */
      }
      const items: Collection[] = Object.entries(data).map(([id, info]) => ({
        id,
        name: info.name,
        total: info.total,
        version: info.version,
        lastModified:
          modificationTimes[id] ??
          cached.items.find((item) => item.id === id)?.lastModified,
        license: info.license?.spdx ?? info.license?.title,
        licenseUrl: info.license?.url,
        authorName: info.author?.name,
        authorUrl: info.author?.url,
        category: info.category,
        samples: Array.isArray(info.samples)
          ? info.samples.filter(
              (name): name is string =>
                typeof name === "string" && name.length > 0,
            )
          : undefined,
        palette: typeof info.palette === "boolean" ? info.palette : undefined,
        hidden: typeof info.hidden === "boolean" ? info.hidden : undefined,
      }));
      this.store.transaction(() => {
        for (const item of items) {
          const previous = cached.items.find((old) => old.id === item.id);
          if (!previous) continue;
          const versionUpdated = Boolean(
            previous.version &&
            item.version &&
            previous.version !== item.version,
          );
          const catalogUpdated = Boolean(
            previous.lastModified &&
            item.lastModified &&
            previous.lastModified !== item.lastModified,
          );
          if (
            previous.total === item.total &&
            !versionUpdated &&
            !catalogUpdated
          )
            continue;
          const indexKey = `collection-index:${item.id}`;
          const index = this.store.setting<
            { time: number; names: string[] } | undefined
          >(indexKey, undefined);
          if (index) this.store.saveSetting(indexKey, { ...index, time: 0 });
          const key = `collection-changes:${item.id}`;
          const pending = this.store.setting<Collection["changes"]>(
            key,
            undefined,
          );
          const delta = item.total - previous.total;
          this.store.saveSetting(key, {
            revision: randomUUID(),
            detectedAt: new Date().toISOString(),
            added: (pending?.added ?? 0) + Math.max(0, delta),
            removed: (pending?.removed ?? 0) + Math.max(0, -delta),
            updated: 0,
            versionUpdated: versionUpdated || pending?.versionUpdated,
            catalogUpdated: catalogUpdated || pending?.catalogUpdated,
          });
        }
        this.store.saveSetting("collections", {
          time: Date.now(),
          items,
        });
      });
      return this.withChanges(items);
    } catch {
      if (cached.items.length && !force) return this.withChanges(cached.items);
      throw new Error("无法获取开源图库目录，请检查网络");
    }
  }
  async get(id: string): Promise<Icon> {
    const cached = this.store.icon(id);
    const metadata = this.readCatalog().byId.get(id.split(":")[1]);
    if (
      cached &&
      (!metadata || cached.publicRevision === this.publicRevision(metadata))
    )
      return cached;
    try {
      return await this.fetchIcon(id);
    } catch (error) {
      if (cached) return cached;
      throw error;
    }
  }
  private publicRevision(collection: Collection) {
    return `${collection.total}:${collection.version ?? ""}:${collection.lastModified ?? ""}`;
  }
  private async fetchIcon(id: string): Promise<Icon> {
    if (!/^public:[a-z0-9-]+:[a-z0-9-]+$/.test(id))
      throw new Error("公共图标标识无效");
    const [, prefix, name] = id.split(":");
    const collections = await this.collections(),
      collection = collections.find((item) => item.id === prefix);
    if (!collection) throw new Error("图标集不存在");
    const response = await this.request(`/${prefix}/${name}.svg`, 15_000);
    if (!response.ok)
      throw new Error(`图标获取失败：${prefix}:${name}（HTTP ${response.status}）`);
    const svg = sanitizeSvg(await response.text());
    const icon: Icon = {
      id,
      name,
      sourceId: "public",
      publicRevision: this.publicRevision(collection),
      collection: prefix,
      svg,
      sourceUrl:
        collection.authorUrl ??
        `https://icon-sets.iconify.design/${prefix}/${name}/`,
      license: collection.license,
      licenseUrl: collection.licenseUrl,
    };
    this.store.cache([icon]);
    return icon;
  }
  private collectionIndex(collection: string): Promise<string[]> {
    const pending = this.indexRequests.get(collection);
    if (pending) return pending;
    const request = this.loadCollectionIndex(collection).finally(() => {
      this.indexRequests.delete(collection);
    });
    this.indexRequests.set(collection, request);
    return request;
  }
  private async loadCollectionIndex(collection: string): Promise<string[]> {
    const key = `collection-index:${collection}`;
    const cached = this.store.setting<
      { time: number; names: string[] } | undefined
    >(key, undefined);
    if (cached && cached.time >= Date.now() - 86_400_000) return cached.names;
    try {
      const response = await this.request(
        `/collection?prefix=${encodeURIComponent(collection)}`,
        20_000,
      );
      if (!response.ok)
        throw new Error(`无法获取图库图标目录（HTTP ${response.status}）`);
      const data = (await response.json()) as {
        uncategorized?: string[];
        categories?: Record<string, string[]>;
      };
      const names = [
        ...new Set([
          ...(data.uncategorized ?? []),
          ...Object.values(data.categories ?? {}).flat(),
        ]),
      ].sort();
      this.store.saveSetting(key, { time: Date.now(), names });
      return names;
    } catch (error) {
      if (cached?.names.length) return cached.names;
      throw error;
    }
  }
  previewCollection(prefix: string, limit = 6): Promise<CollectionPreview> {
    if (!/^[a-z0-9-]+$/.test(prefix))
      return Promise.reject(new Error("公共图标集标识无效"));
    const safeLimit = Math.max(1, Math.min(limit, 12));
    const key = `${prefix}:${safeLimit}`;
    const pending = this.previewRequests.get(key);
    if (pending) return pending;
    const request = this.loadCollectionPreview(prefix, safeLimit).finally(
      () => {
        this.previewRequests.delete(key);
      },
    );
    this.previewRequests.set(key, request);
    return request;
  }
  private async loadCollectionPreview(
    prefix: string,
    limit: number,
  ): Promise<CollectionPreview> {
    const collections = await this.collections();
    const metadata = collections.find((item) => item.id === prefix);
    if (!metadata) throw new Error("图标集不存在");
    const revision = this.publicRevision(metadata);
    const cacheKey = `${prefix}:${limit}`;
    const cached = this.previewCache.get(cacheKey);
    if (cached && cached.revision === revision) return cached.preview;
    try {
      const sampleNames = metadata.samples?.length
        ? metadata.samples
        : await this.collectionIndex(prefix);
      const names = [...new Set(sampleNames)].slice(0, limit);
      if (!names.length) return { id: prefix, icons: [] };
      const response = await this.request(
        `/${prefix}.json?${new URLSearchParams({ icons: names.join(",") })}`,
        15_000,
      );
      if (!response.ok)
        throw new Error(`图标预览获取失败（HTTP ${response.status}）`);
      const data = (await response.json()) as Parameters<typeof getIconData>[0];
      if (data.prefix !== prefix) throw new Error("图标预览数据不匹配");
      const icons: CollectionPreviewIcon[] = [];
      for (const name of names) {
        const artwork = getIconData(data, name);
        if (!artwork) continue;
        const rendered = iconToSVG(artwork);
        const attributes = Object.entries(rendered.attributes)
          .map(([key, value]) => `${key}="${value}"`)
          .join(" ");
        try {
          const svg = sanitizeSvg(
            `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${rendered.body}</svg>`,
          );
          icons.push({
            id: `public:${prefix}:${name}`,
            name,
            svg,
          });
        } catch {
          /* Skip unsafe preview SVG rather than failing the whole preview strip. */
        }
      }
      if (!icons.length) throw new Error("未获取到可用的图标预览");
      const preview: CollectionPreview = { id: prefix, icons };
      this.previewCache.set(cacheKey, { revision, preview });
      return preview;
    } catch {
      const local = this.store.local("", "public", prefix).slice(0, limit);
      if (local.length) {
        return {
          id: prefix,
          icons: local.map((icon) => ({
            id: icon.id,
            name: icon.name,
            svg: icon.svg,
          })),
        };
      }
      throw new Error("无法加载图标预览，请检查网络");
    }
  }
  async search(
    query: string,
    collection?: string,
    limit = 48,
    offset = 0,
    prefixes: readonly string[] = publicSearchCollections,
  ): Promise<{ icons: Icon[]; total: number; warning?: string }> {
    const safeOffset = Math.max(0, offset),
      safeLimit = Math.max(0, limit);
    if (!collection && !prefixes.length) return { icons: [], total: 0 };
    let page: string[] = [],
      total = 0,
      warning: string | undefined;
    if (!query.trim() && !collection) {
      const results: PromiseSettledResult<{ prefix: string; names: string[] }>[] =
        [];
      for (let start = 0; start < prefixes.length; start += 6) {
        const batch = await Promise.allSettled(
          prefixes.slice(start, start + 6).map(async (prefix) => ({
            prefix,
            names: await this.collectionIndex(prefix),
          })),
        );
        results.push(...batch);
      }
      const entries: { prefix: string; names: string[] }[] = [];
      let firstError: unknown,
        failed = 0;
      for (const result of results) {
        if (result.status === "fulfilled") entries.push(result.value);
        else {
          failed++;
          firstError ??= result.reason;
        }
      }
      if (!entries.length)
        throw firstError instanceof Error
          ? firstError
          : new Error("无法获取图库图标目录，请检查网络");
      if (failed > 0)
        warning = "部分系统图库目录加载失败，当前结果可能不完整";
      total = entries.reduce((sum, entry) => sum + entry.names.length, 0);
      let remainingOffset = safeOffset,
        remainingLimit = safeLimit;
      for (const entry of entries) {
        if (remainingLimit <= 0) break;
        if (remainingOffset >= entry.names.length) {
          remainingOffset -= entry.names.length;
          continue;
        }
        const slice = entry.names.slice(
          remainingOffset,
          remainingOffset + remainingLimit,
        );
        for (const name of slice) page.push(`public:${entry.prefix}:${name}`);
        remainingOffset = 0;
        remainingLimit -= slice.length;
      }
    } else if (!query.trim() && collection) {
      const names = await this.collectionIndex(collection);
      total = names.length;
      page = safeLimit
        ? names
            .slice(safeOffset, safeOffset + safeLimit)
            .map((name) => `public:${collection}:${name}`)
        : [];
    } else {
      const params = new URLSearchParams({
        query: translateQuery(query) || "icon",
        limit: "999",
      });
      if (collection) params.set("prefix", collection);
      else params.set("prefixes", prefixes.join(","));
      const response = await this.request(`/search?${params}`, 20_000);
      if (!response.ok)
        throw new Error(`公共图标搜索失败（HTTP ${response.status}）`);
      const data = (await response.json()) as {
        icons?: string[];
        total?: number;
      };
      const rawIcons = Array.isArray(data.icons) ? data.icons : [];
      const ids = rawIcons
        .filter((id) =>
          collection
            ? id.split(":")[0] === collection
            : prefixes.includes(id.split(":")[0]),
        )
        .map((id) => `public:${id}`);
      total = Math.max(
        0,
        Math.min(data.total ?? rawIcons.length, 999) -
          (rawIcons.length - ids.length),
      );
      page = safeLimit ? ids.slice(safeOffset, safeOffset + safeLimit) : [];
    }
    const icons: Icon[] = [];
    if (page.length) await this.prefetch(page).catch(() => {});
    for (let start = 0; start < page.length; start += 12) {
      const batch = await Promise.allSettled(
        page.slice(start, start + 12).map((id) => this.get(id)),
      );
      for (const result of batch)
        if (result.status === "fulfilled") icons.push(result.value);
    }
    if (page.length && !icons.length)
      throw new Error("无法下载图标预览，请检查网络");
    return warning ? { icons, total, warning } : { icons, total };
  }
}
