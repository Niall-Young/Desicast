import { useEffect, useMemo, useRef, useState } from "react";
import { Refresh1Regular } from "@mingcute/react/core-regular";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { SearchBox } from "@/components/ui/search-box";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { StatusIndicator } from "@/components/ui/status-indicator";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "@/components/ui/modal";
import type {
  Collection,
  CollectionPreview,
  CollectionPreviewIcon,
} from "../core/types";
import type { LibraryPreferences } from "../core/library-management";
import { api, isMonochrome, svgUrl } from "./api";
import { LibraryMark } from "./design";
import {
  buildActivePublicLibraries,
  isDefaultPublicLibraryId,
  resolvePublicLibrary,
} from "./libraries";
import {
  filterAndSortPublicCatalog,
  formatPublicCategory,
  publicCatalogStatusItems,
  type PublicCatalogStatusFilter,
} from "./public-catalog";
import { Select } from "./Select";
import "./public-library-settings.css";

const PREVIEW_LIMIT = 6;
const PAGE_CHUNK = 24;
const MAX_PREVIEW_CONCURRENCY = 4;

const previewCache = new Map<string, CollectionPreviewIcon[]>();
const previewInFlight = new Map<string, Promise<CollectionPreviewIcon[]>>();
let activePreviewCount = 0;
const previewQueue: Array<() => void> = [];

function previewCacheKey(collection: Collection): string {
  return `${collection.id}:${collection.total}:${collection.version ?? ""}:${collection.lastModified ?? ""}`;
}

function enqueuePreviewTask<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      activePreviewCount++;
      task()
        .then(resolve, reject)
        .finally(() => {
          activePreviewCount--;
          const next = previewQueue.shift();
          if (next) next();
        });
    };
    if (activePreviewCount < MAX_PREVIEW_CONCURRENCY) run();
    else previewQueue.push(run);
  });
}

function loadCollectionPreview(
  collection: Collection,
): Promise<CollectionPreviewIcon[]> {
  const key = previewCacheKey(collection);
  const cached = previewCache.get(key);
  if (cached) return Promise.resolve(cached);
  const pending = previewInFlight.get(key);
  if (pending) return pending;
  const request = enqueuePreviewTask(async () => {
    const result = await api<CollectionPreview>("previewCollection", {
      collection: collection.id,
      limit: PREVIEW_LIMIT,
    });
    previewCache.set(key, result.icons);
    return result.icons;
  }).finally(() => {
    previewInFlight.delete(key);
  });
  previewInFlight.set(key, request);
  return request;
}

export function PublicLibrarySettings({
  collections,
  addedPublicLibraries,
  libraryPreferences,
  onAddPublicLibrary,
  onRemovePublicLibrary,
  onRefreshCollections,
  onError,
  onNotice,
}: {
  collections: Collection[];
  addedPublicLibraries: string[];
  libraryPreferences: LibraryPreferences;
  onAddPublicLibrary: (id: string) => Promise<void>;
  onRemovePublicLibrary: (id: string) => Promise<void>;
  onRefreshCollections: (force?: boolean) => Promise<void>;
  onError: (error: unknown) => void;
  onNotice: (message: string) => void;
}) {
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [removingId, setRemovingId] = useState<string>();

  const activeLibraries = useMemo(
    () =>
      buildActivePublicLibraries(
        addedPublicLibraries,
        collections,
        libraryPreferences,
      ),
    [addedPublicLibraries, collections, libraryPreferences],
  );
  const activeIds = useMemo(
    () => new Set(activeLibraries.map((item) => item.id)),
    [activeLibraries],
  );
  const collectionMap = useMemo(
    () => new Map(collections.map((item) => [item.id, item])),
    [collections],
  );

  async function handleRemove(id: string) {
    if (removingId) return;
    setRemovingId(id);
    try {
      await onRemovePublicLibrary(id);
      onNotice("图标库已移除");
    } catch (error) {
      onError(error);
    } finally {
      setRemovingId(undefined);
    }
  }

  return (
    <div className="settings-library-block">
      <div className="settings-subsection-header">
        <div>
          <h3>开源图标库</h3>
          <p className="settings-cell-description">
            默认包含 6 个常用开源图标库，可从 Iconify 目录按需添加更多并预览图标样式
          </p>
        </div>
        <Button kind="ghost" onClick={() => setCatalogOpen(true)}>
          添加开源图标库
        </Button>
      </div>
      <div className="settings-list public-library-list">
        {activeLibraries.length ? (
          activeLibraries.map((library) => {
            const metadata = collectionMap.get(library.id);
            const metaParts = [
              library.id,
              metadata ? `${metadata.total.toLocaleString()} 个图标` : undefined,
              metadata?.license,
            ].filter(Boolean);
            return (
              <div
                className="settings-cell public-library-row"
                key={library.id}
                data-testid={`settings-public-library-${library.id}`}
              >
                <div className="public-library-info">
                  <LibraryMark library={library} />
                  <div className="public-library-text">
                    <p className="public-library-name">{library.name}</p>
                    <p className="settings-cell-description public-library-meta">
                      {metaParts.join(" · ")}
                    </p>
                  </div>
                </div>
                <div className="public-library-actions">
                  {library.isDefault ? (
                    <span className="public-library-default-tag">默认</span>
                  ) : (
                    <Button
                      size="sm"
                      kind="plain"
                      color="negative"
                      loading={removingId === library.id}
                      disabled={Boolean(removingId)}
                      onClick={() => void handleRemove(library.id)}
                    >
                      移除
                    </Button>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="public-library-empty">
            <p className="settings-cell-description">
              当前未启用任何开源图标库，可在目录中重新添加
            </p>
            <Button kind="tonal" onClick={() => setCatalogOpen(true)}>
              浏览开源图标库
            </Button>
          </div>
        )}
      </div>
      {catalogOpen && (
        <AddPublicLibraryModal
          collections={collections}
          activeIds={activeIds}
          onAdd={onAddPublicLibrary}
          onRemove={onRemovePublicLibrary}
          onRefresh={onRefreshCollections}
          onError={onError}
          onNotice={onNotice}
          onClose={() => setCatalogOpen(false)}
        />
      )}
    </div>
  );
}

function AddPublicLibraryModal({
  collections,
  activeIds,
  onAdd,
  onRemove,
  onRefresh,
  onError,
  onNotice,
  onClose,
}: {
  collections: Collection[];
  activeIds: ReadonlySet<string>;
  onAdd: (id: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onRefresh: (force?: boolean) => Promise<void>;
  onError: (error: unknown) => void;
  onNotice: (message: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<PublicCatalogStatusFilter>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_CHUNK);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());
  const bodyRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const initialRefreshAttempted = useRef(false);

  const needsCatalogRefresh =
    collections.length === 0 ||
    collections.every((item) => item.samples === undefined);

  async function refreshCatalog(force = true) {
    setCatalogLoading(true);
    setCatalogError("");
    try {
      await onRefresh(force);
    } catch (error) {
      setCatalogError(
        error instanceof Error ? error.message : "无法获取开源图库目录，请检查网络",
      );
    } finally {
      setCatalogLoading(false);
    }
  }

  useEffect(() => {
    if (initialRefreshAttempted.current || !needsCatalogRefresh) return;
    initialRefreshAttempted.current = true;
    void refreshCatalog(collections.length > 0);
  }, [needsCatalogRefresh, collections.length]);

  useEffect(() => {
    setVisibleCount(PAGE_CHUNK);
    bodyRef.current?.scrollTo({ top: 0 });
  }, [query, statusFilter]);

  const filtered = useMemo(
    () =>
      filterAndSortPublicCatalog(collections, {
        query,
        status: statusFilter,
        activeIds,
      }),
    [collections, query, statusFilter, activeIds],
  );

  const displayed = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    const root = bodyRef.current;
    if (!sentinel || !root || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((current) =>
            Math.min(filtered.length, current + PAGE_CHUNK),
          );
        }
      },
      { root, rootMargin: "240px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, filtered.length]);

  async function mutateLibrary(id: string, action: "add" | "remove") {
    if (pendingIds.has(id)) return;
    setPendingIds((previous) => new Set(previous).add(id));
    try {
      if (action === "add") {
        await onAdd(id);
        onNotice("图标库已添加");
      } else {
        await onRemove(id);
        onNotice("图标库已移除");
      }
    } catch (error) {
      onError(error);
    } finally {
      setPendingIds((previous) => {
        const next = new Set(previous);
        next.delete(id);
        return next;
      });
    }
  }

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <ModalContent className="public-catalog-dialog" initialFocus={false}>
        <ModalHeader closeLabel="关闭添加开源图标库">
          <ModalTitle>添加开源图标库</ModalTitle>
        </ModalHeader>
        <div className="public-catalog-toolbar">
          <SearchBox
            wrapperClassName="public-catalog-search"
            size="md"
            aria-label="搜索开源图标库"
            placeholder="搜索图标库名称、前缀或作者"
            value={query}
            onValueChange={setQuery}
          />
          <div className="public-catalog-status">
            <Select
              aria-label="筛选图标库状态"
              items={publicCatalogStatusItems}
              value={statusFilter}
              onValueChange={(value) =>
                setStatusFilter(
                  value === "installed" || value === "uninstalled"
                    ? value
                    : "all",
                )
              }
            />
          </div>
          <IconButton
            kind="plain"
            size="md"
            aria-label="刷新开源图标库目录"
            title="刷新目录"
            loading={catalogLoading}
            onClick={() => void refreshCatalog(true)}
          >
            <Refresh1Regular size={16} aria-hidden="true" />
          </IconButton>
        </div>
        <ModalBody className="public-catalog-body" ref={bodyRef}>
          {catalogLoading && !collections.length ? (
            <div className="public-catalog-state-box" role="status">
              <Spinner width={18} height={18} />
              <span>正在加载开源图标库目录</span>
            </div>
          ) : catalogError && !collections.length ? (
            <div className="public-catalog-state-box" role="alert">
              <p>{catalogError}</p>
              <Button
                size="sm"
                kind="tonal"
                onClick={() => void refreshCatalog(true)}
              >
                重试
              </Button>
            </div>
          ) : !filtered.length ? (
            <div className="public-catalog-state-box" role="status">
              <p>
                {!query.trim() && statusFilter === "installed"
                  ? "当前没有已安装的开源图标库"
                  : !query.trim() && statusFilter === "uninstalled"
                    ? "所有开源图标库均已安装"
                    : "没有找到匹配的开源图标库，试试其他关键词或筛选状态"}
              </p>
            </div>
          ) : (
            <>
              <div className="public-catalog-grid">
                {displayed.map((collection) => (
                  <PublicCatalogCard
                    key={collection.id}
                    collection={collection}
                    scrollRoot={bodyRef}
                    active={activeIds.has(collection.id)}
                    isDefault={isDefaultPublicLibraryId(collection.id)}
                    pending={pendingIds.has(collection.id)}
                    onAdd={() => void mutateLibrary(collection.id, "add")}
                    onRemove={() => void mutateLibrary(collection.id, "remove")}
                  />
                ))}
              </div>
              {hasMore && (
                <div
                  ref={sentinelRef}
                  className="public-catalog-more"
                  aria-hidden="true"
                />
              )}
            </>
          )}
        </ModalBody>
        <ModalFooter
          additionItem={
            <span>
              已启用 {activeIds.size} 个开源图标库 · 共 {filtered.length} 个结果
            </span>
          }
        >
          <Button kind="tonal" onClick={onClose}>
            完成
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function PublicCatalogCard({
  collection,
  scrollRoot,
  active,
  isDefault,
  pending,
  onAdd,
  onRemove,
}: {
  collection: Collection;
  scrollRoot: React.RefObject<HTMLDivElement | null>;
  active: boolean;
  isDefault: boolean;
  pending: boolean;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const cacheKey = previewCacheKey(collection);
  const [icons, setIcons] = useState<CollectionPreviewIcon[] | undefined>(() =>
    previewCache.get(cacheKey),
  );
  const [visible, setVisible] = useState(Boolean(previewCache.get(cacheKey)));
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const cached = previewCache.get(cacheKey);
    if (cached) {
      setIcons(cached);
      setVisible(true);
      setFailed(false);
      return;
    }
    const element = cardRef.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { root: scrollRoot.current, rootMargin: "200px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [cacheKey, scrollRoot]);

  useEffect(() => {
    if (!visible) return;
    const cached = previewCache.get(cacheKey);
    if (cached) {
      setIcons(cached);
      setLoading(false);
      setFailed(false);
      return;
    }
    let alive = true;
    setLoading(true);
    setFailed(false);
    loadCollectionPreview(collection)
      .then((result) => {
        if (!alive) return;
        setIcons(result);
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setFailed(true);
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [visible, cacheKey, attempt, collection]);

  const metaItems = [
    `${collection.total.toLocaleString()} 个图标`,
    collection.license,
    collection.category ? formatPublicCategory(collection.category) : undefined,
  ].filter(Boolean);

  const libraryEntry = useMemo(
    () => resolvePublicLibrary(collection.id, [collection]),
    [collection],
  );

  return (
    <article
      ref={cardRef}
      className="public-catalog-card"
      data-testid={`catalog-card-${collection.id}`}
    >
      <div className="public-catalog-card-header">
        <div className="public-catalog-card-title-group">
          <div className="public-catalog-card-title-row">
            <LibraryMark library={libraryEntry} />
            <h4 title={collection.name}>{collection.name}</h4>
            {collection.palette && (
              <span className="public-catalog-chip">多色</span>
            )}
          </div>
          <p className="public-catalog-card-meta" title={metaItems.join(" · ")}>
            {metaItems.join(" · ")}
          </p>
        </div>
        <div className="public-catalog-card-action">
          {active && isDefault ? (
            <StatusIndicator color="neutral">默认</StatusIndicator>
          ) : (
            <Button
              size="sm"
              kind="tonal"
              loading={pending}
              disabled={pending}
              onClick={active ? onRemove : onAdd}
            >
              {active ? "移除" : "添加"}
            </Button>
          )}
        </div>
      </div>
      <div
        className="public-catalog-previews"
        aria-label={`${collection.name} 样式预览`}
      >
        {icons?.length ? (
          icons.map((icon) => (
            <span
              key={icon.id}
              className="public-catalog-preview-tile"
              title={icon.name}
            >
              <img
                className={isMonochrome(icon.svg) ? "monochrome" : ""}
                src={svgUrl(icon.svg)}
                alt={icon.name}
                width="22"
                height="22"
              />
            </span>
          ))
        ) : failed ? (
          <div className="public-catalog-preview-error">
            <span>预览加载失败</span>
            <Button
              size="sm"
              kind="plain"
              onClick={() => setAttempt((value) => value + 1)}
            >
              重试
            </Button>
          </div>
        ) : (
          Array.from({ length: PREVIEW_LIMIT }, (_, index) => (
            <Skeleton
              key={index}
              animated={loading}
              className="public-catalog-preview-skeleton"
            />
          ))
        )}
      </div>
    </article>
  );
}
