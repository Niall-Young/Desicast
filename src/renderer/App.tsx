import { flushSync } from "react-dom";
import { GlobalSearchDialog } from "./GlobalSearchDialog";
import { VisualDropOverlay, VisualSearchModal } from "./VisualSearch";
import {
  hasDraggedFiles,
  shouldClearVisualOnEscape,
  shouldHandleGlobalImagePaste,
  validateVisualFile,
} from "./visual-search";
import { ModelSettings } from "./ModelSettings";
import { PublicLibrarySettings } from "./PublicLibrarySettings";
import { AddLibraryDialog } from "./AddLibraryDialog";
import { IconViewSwitch } from "./IconViewSwitch";
import { IconLoading } from "./IconLoading";
import { useMinimumLoading } from "./use-minimum-loading";
import { HomeLibraryPager } from "./HomeLibraryPager";
import { SettingsPage } from "./SettingsPage";
import { applyBrandColor } from "./appearance";
import { MCPSettings } from "./MCPSettings";
import { LibraryFilterMenu } from "./LibraryFilterMenu";
import {
  defaultLibraryFilter,
  filterLibraries,
  type LibraryFilter,
} from "./library-filter";
import { LibraryContextMenu } from "./LibraryContextMenu";
import { SidebarLibraryNavigation } from "./SidebarLibraryNavigation";
import { RemoveLibraryDialog } from "./RemoveLibraryDialog";
import { RepositoryEmptyState } from "./RepositoryEmptyState";
import { LibraryUpdateMessage } from "./LibraryUpdateMessage";
import type {
  LibraryPreferences,
  LibraryPreference,
} from "../core/library-management";
import type { ReactElement } from "react";
import brandLogo from "../../assets/icon.svg";
import { DesignIcon, LibraryMark, designNames } from "./design";
import {
  buildActivePublicLibraries,
  changeDescription,
  defaultLibraries,
  isDefaultPublicLibraryId,
  type PublicLibraryEntry,
} from "./libraries";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  SearchRegular,
  ClassifyRegular,
  Settings1Regular,
  CopyRegular,
  DownloadRegular,
  AddRegular,
  CloseRegular,
  Refresh1Regular,
  PicAIRegular,
  PicRegular,
  LinkRegular,
  CodeRegular,
  TerminalRegular,
  GridRegular,
} from "@mingcute/react/core-regular";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { GithubFilled, WarningFilled } from "@mingcute/react/core-filled";
import { IconButton } from "@/components/ui/icon-button";
import { useMessage } from "@/components/ui/message";
import { SearchBox } from "@/components/ui/search-box";
import { Select } from "./Select";
import { Pagination } from "@/components/ui/pagination";
import { Segmented, SegmentedList, SegmentedItem } from "./Segmented";
import { StatusIndicator } from "@/components/ui/status-indicator";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalTitle,
  ModalBody,
  ModalFooter,
} from "@/components/ui/modal";

import type {
  Collection,
  LibraryChanges,
  ExportResult,
  Icon,
  SearchResult,
  Settings,
  Source,
  Target,
} from "../core/types";
import { api, initialSettings, svgUrl, isMonochrome } from "./api";
import { clipboardImage } from "./clipboard-image";

type Page = "home" | "library" | "repositories" | "model" | "appearance";
const publicLibraryOrigins: Record<string, string> = {
  lucide: "https://lucide.dev",
  tabler: "https://tabler.io/icons",
  ri: "https://remixicon.com",
  uil: "https://iconscout.com/unicons",
  mingcute: "https://www.mingcute.com",
  ic: "https://fonts.google.com/icons",
  eva: "https://akveo.github.io/eva-icons",
};
const targets: Target[] = ["svg", "react", "vue", "swiftui"];
const labels: Record<Target, string> = {
  svg: "SVG",
  html: "HTML",
  react: "React",
  vue: "Vue",
  swiftui: "SwiftUI",
};
const SIDEBAR_WIDTH_KEY = "desicast.sidebar.width";
const MIN_SIDEBAR_WIDTH = 160;
const MAX_SIDEBAR_WIDTH = 480;

function clampSidebarWidth(value: number): number {
  return Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, Math.round(value)));
}

function readSidebarWidth(): number | undefined {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_WIDTH_KEY);
    if (!raw) return undefined;
    const value = Number.parseFloat(raw);
    return Number.isFinite(value) ? clampSidebarWidth(value) : undefined;
  } catch {
    return undefined;
  }
}

function writeSidebarWidth(value: number | undefined): void {
  try {
    if (value === undefined) {
      window.localStorage.removeItem(SIDEBAR_WIDTH_KEY);
    } else {
      window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(value));
    }
  } catch {
    // Ignore storage unavailability in restricted environments.
  }
}

function Glyph({ children }: { children: ReactNode }) {
  return <span className="glyph">{children}</span>;
}
function ChangeBadge({ changes }: { changes?: LibraryChanges }) {
  if (!changes) return null;
  const description = changeDescription(changes);
  return (
    <StatusIndicator
      className="library-change-dot"
      color="positive"
      role="img"
      aria-label={`未读变更：${description}`}
      title={description}
    />
  );
}
function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span className="field-title">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function App() {
  const message = useMessage();
  const [page, setPage] = useState<Page>("home"),
    [sources, setSources] = useState<Source[]>([]),
    [collections, setCollections] = useState<Collection[]>([]),
    [settings, setSettings] = useState<Settings>(initialSettings);
  const [libraryPreferences, setLibraryPreferences] =
    useState<LibraryPreferences>({});
  const [addedPublicLibraries, setAddedPublicLibraries] = useState<string[]>(
    [],
  );
  const [removeLibrary, setRemoveLibrary] = useState<{
    id: string;
    name: string;
    public: boolean;
  }>();
  const [configureLibrary, setConfigureLibrary] = useState<Source>();
  const [addLibraryOpen, setAddLibraryOpen] = useState(false);
  const openAddLibrary = () => setAddLibraryOpen(true);
  async function saveLibrary(id: string, patch: LibraryPreference) {
    const value = await api<LibraryPreferences>("saveLibraryPreference", {
      id,
      ...patch,
    });
    setLibraryPreferences(value);
  }
  async function handleAddPublicLibrary(id: string) {
    const value = await api<{
      addedPublicLibraries: string[];
      preferences: LibraryPreferences;
    }>("addPublicLibrary", id);
    setAddedPublicLibraries(value.addedPublicLibraries);
    setLibraryPreferences(value.preferences);
    setRevision((current) => current + 1);
  }
  async function handleRemovePublicLibrary(id: string) {
    const value = await api<{
      addedPublicLibraries: string[];
      preferences: LibraryPreferences;
    }>("removePublicLibrary", id);
    setAddedPublicLibraries(value.addedPublicLibraries);
    setLibraryPreferences(value.preferences);
    setRevision((current) => current + 1);
    if (sourceId === "public" && collection === id) {
      generation.current++;
      setSourceId("");
      setCollection("");
      setSelected(undefined);
      setResult({ icons: [], total: 0 });
      if (!settingsOpen) navigate("home");
    }
  }
  function libraryMenu(
    id: string,
    name: string,
    isPublic: boolean,
    button: ReactElement,
  ) {
    const preference = libraryPreferences[id];
    const open = () => {
      chooseSource(isPublic ? "public" : id);
      if (isPublic) setCollection(id);
    };
    return (
      <LibraryContextMenu
        key={id}
        pinned={preference?.pinned}
        onOpen={open}
        onPin={() => {
          saveLibrary(id, { pinned: !preference?.pinned }).catch(report);
        }}
        onConfigure={
          isPublic
            ? undefined
            : () => {
                const source = sources.find((item) => item.id === id);
                if (source) setConfigureLibrary(source);
              }
        }
        onSource={() => {
          const url = isPublic
            ? (collections.find((item) => item.id === id)?.authorUrl ??
              publicLibraryOrigins[id] ??
              `https://icon-sets.iconify.design/${id}/`)
            : sources.find((item) => item.id === id)?.url;
          if (url) api("openUrl", url).catch(report);
          else report(new Error("图库来源暂不可用"));
        }}
        onRemove={
          isPublic && isDefaultPublicLibraryId(id)
            ? undefined
            : () => setRemoveLibrary({ id, name, public: isPublic })
        }
      >
        {button}
      </LibraryContextMenu>
    );
  }
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState<number | undefined>(
    readSidebarWidth,
  );
  const [sidebarResizing, setSidebarResizing] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);

  function startSidebarResize(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const aside = sidebarRef.current;
    if (!aside) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const startX = event.clientX;
    const startWidth = aside.getBoundingClientRect().width;
    let latest: number | undefined;
    handle.setPointerCapture(event.pointerId);
    setSidebarResizing(true);
    const move = (moveEvent: PointerEvent) => {
      latest = clampSidebarWidth(startWidth + moveEvent.clientX - startX);
      setSidebarWidth(latest);
    };
    const stop = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", stop);
      handle.removeEventListener("pointercancel", stop);
      setSidebarResizing(false);
      if (latest !== undefined) writeSidebarWidth(latest);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  }

  function handleSidebarResizeKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 32 : 8;
    const current =
      sidebarWidth ?? sidebarRef.current?.getBoundingClientRect().width ?? 300;
    let next: number | undefined;
    if (event.key === "ArrowLeft") next = clampSidebarWidth(current - step);
    else if (event.key === "ArrowRight") next = clampSidebarWidth(current + step);
    else if (event.key === "Home") next = MIN_SIDEBAR_WIDTH;
    else if (event.key === "End") next = MAX_SIDEBAR_WIDTH;
    if (next === undefined) return;
    event.preventDefault();
    setSidebarWidth(next);
    writeSidebarWidth(next);
  }

  function resetSidebarWidth() {
    setSidebarWidth(undefined);
    writeSidebarWidth(undefined);
  }
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState("general");
  const openSettings = (section = "general") => {
    setSettingsSection(section);
    setSettingsOpen(true);
  };
  const [mcpOpen, setMcpOpen] = useState(false);
  const [libraryFilter, setLibraryFilter] = useState("");
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [librarySearchOpen, setLibrarySearchOpen] = useState(false);
  const librarySearchButton = useRef<HTMLButtonElement>(null);
  const [libraryOptions, setLibraryOptions] =
    useState<LibraryFilter>(defaultLibraryFilter);
  const [previousPage, setPreviousPage] = useState<Page>();
  const [nextPage, setNextPage] = useState<Page>();
  function navigate(next: Page) {
    setPreviousPage(page);
    setNextPage(undefined);
    setPage(next);
    setSettingsOpen(false);
  }
  const [sourceId, setSourceId] = useState(""),
    [collection, setCollection] = useState(""),
    [query, setQuery] = useState(""),
    [queryInput, setQueryInput] = useState(""),
    [offset, setOffset] = useState(0),
    [result, setResult] = useState<SearchResult>({ icons: [], total: 0 }),
    [selected, setSelected] = useState<Icon>(),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0);
  const globalVisionEnabled = sources.some((source) => source.allowVision);
  const visionEnabled = sourceId
    ? Boolean(sources.find((source) => source.id === sourceId)?.allowVision)
    : globalVisionEnabled;
  const modelReady = Boolean(settings.model.model && settings.model.consent);
  const canDropOrPasteVision =
    !settingsOpen &&
    !mcpOpen &&
    !globalSearchOpen &&
    !addLibraryOpen &&
    !removeLibrary &&
    !configureLibrary &&
    ((page === "library" && visionEnabled) ||
      (page === "home" && globalVisionEnabled));
  const [target, setTarget] = useState<Target>("svg"),
    [exported, setExported] = useState<ExportResult>(),
    [exportPending, setExportPending] = useState(false),
    [detailOpen, setDetailOpen] = useState(false);
  const [codeAnimation, setCodeAnimation] = useState<{
    key: number;
    direction: "forward" | "backward";
  }>({ key: 0, direction: "forward" });
  const [detailMounted, setDetailMounted] = useState(false);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [viewDirection, setViewDirection] = useState<"forward" | "backward">();
  const [reference, setReference] = useState<string>(),
    [visionResult, setVisionResult] = useState(false),
    [visionError, setVisionError] = useState<string>(),
    [visualModalOpen, setVisualModalOpen] = useState(false),
    [pastingClipboard, setPastingClipboard] = useState(false),
    [draggingFile, setDraggingFile] = useState(false);
  const dragDepth = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null),
    generation = useRef(0),
    pendingSearchIcon = useRef<Icon | undefined>(undefined),
    searchInput = useRef<HTMLInputElement>(null),
    syncing = useRef(new Set<string>());
  const lastExportTarget = useRef<Target>(target),
    pendingExportDirection = useRef<"forward" | "backward">("forward"),
    lastExportIconId = useRef<string | undefined>(undefined);
  const sourceSnapshot = useRef(""),
    catalogSnapshot = useRef("");
  const refreshSources = () =>
    api<Source[]>("sources").then((value) => {
      const next = JSON.stringify(
        value.map((source) => [source.id, source.commit, source.iconCount]),
      );
      if (sourceSnapshot.current && sourceSnapshot.current !== next)
        setRevision((revision) => revision + 1);
      sourceSnapshot.current = next;
      setSources(value);
    });
  const refreshCollections = (force = false) =>
    api<Collection[]>("collections", force).then((value) => {
      const next = JSON.stringify(
        value.map((item) => [
          item.id,
          item.total,
          item.version,
          item.lastModified,
        ]),
      );
      if (catalogSnapshot.current && catalogSnapshot.current !== next)
        setRevision((revision) => revision + 1);
      catalogSnapshot.current = next;
      setCollections(value);
    });
  const flash = (text: string) => {
    message.add({ title: text, color: "positive" });
  };
  const report = (err: unknown) =>
    message.add({
      title: err instanceof Error ? err.message : "操作失败",
      color: "negative",
      timeout: 8000,
    });
  useEffect(() => {
    api<LibraryPreferences>("libraryPreferences")
      .then(setLibraryPreferences)
      .catch(report);
    api<string[]>("addedPublicLibraries")
      .then(setAddedPublicLibraries)
      .catch(report);
    refreshSources().catch(report);
    api<Settings>("settings").then(setSettings).catch(report);
    refreshCollections().catch(() => {});
    const collectionTimer = setInterval(
      () => refreshCollections(true).catch(() => {}),
      3_600_000,
    );
    const timer = setInterval(() => refreshSources().catch(() => {}), 4000);
    return () => {
      clearInterval(timer);
      clearInterval(collectionTimer);
    };
  }, []);
  useEffect(() => {
    if (
      sourceSnapshot.current &&
      sourceId &&
      !sources.some((source) => source.id === sourceId)
    ) {
      setSourceId("");
      setCollection("");
      setOffset(0);
    }
  }, [sources, sourceId]);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark =
        settings.theme === "dark" ||
        (settings.theme === "system" && media.matches);
      document.documentElement.classList.toggle("dark", dark);
      applyBrandColor(
        document.documentElement,
        settings.brandColor ?? "grey",
        dark,
      );
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [settings.theme, settings.brandColor]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "k") {
        event.preventDefault();
        setGlobalSearchOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  useEffect(() => {
    if (detailOpen) {
      setDetailMounted(true);
      return;
    }
    const timer = setTimeout(() => setDetailMounted(false), 180);
    return () => clearTimeout(timer);
  }, [detailOpen]);
  useEffect(() => {
    if (page !== "library" || reference) return;
    let cancelled = false;
    const current = ++generation.current;
    const timer = setTimeout(() => {
      if (cancelled || current !== generation.current) return;
      setBusy(true);
      setVisionResult(false);
      api<SearchResult>("search", {
        query,
        sourceId: sourceId || undefined,
        collection: collection || undefined,
        limit: 48,
        offset,
      })
        .then((value) => {
          if (cancelled || current !== generation.current) return;
          const opened = pendingSearchIcon.current;
          pendingSearchIcon.current = undefined;
          if (opened && !value.icons.some((icon) => icon.id === opened.id)) {
            value = {
              ...value,
              icons: [opened, ...value.icons],
              total: Math.max(value.total, 1),
            };
          }
          setResult(value);
          setSelected(
            (previous) =>
              value.icons.find((icon) => icon.id === previous?.id) ??
              value.icons[0],
          );
        })
        .catch((err) => {
          if (!cancelled && current === generation.current) report(err);
        })
        .finally(() => {
          if (!cancelled && current === generation.current) setBusy(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, sourceId, collection, offset, revision, page, reference]);
  useEffect(() => {
    let alive = true;
    const switchingIcon =
      selected !== undefined && lastExportIconId.current !== selected.id;
    if (switchingIcon) {
      lastExportIconId.current = selected.id;
      setExported(undefined);
    }
    if (!selected) {
      setExportPending(false);
      return;
    }
    if (switchingIcon) setExportPending(true);
    api<ExportResult>("getIcon", {
      id: selected.id,
      target,
      color: "currentColor",
    })
      .then((value) => {
        if (!alive) return;
        setExported(value);
        if (lastExportTarget.current !== target) {
          lastExportTarget.current = target;
          setCodeAnimation((previous) => ({
            key: previous.key + 1,
            direction: pendingExportDirection.current,
          }));
        }
      })
      .catch(report)
      .finally(() => {
        if (alive) setExportPending(false);
      });
    return () => {
      alive = false;
    };
  }, [selected?.id, selected?.svg, target]);
  function clearVisualSearch(focusSearch = false) {
    generation.current++;
    setBusy(false);
    setVisionResult(false);
    setVisionError(undefined);
    setReference(undefined);
    setVisualModalOpen(false);
    setQuery("");
    setQueryInput("");
    setOffset(0);
    if (focusSearch) searchInput.current?.focus();
  }
  function chooseSource(id: string) {
    pendingSearchIcon.current = undefined;
    generation.current++;
    setBusy(false);
    setVisionResult(false);
    setVisionError(undefined);
    setReference(undefined);
    setVisualModalOpen(false);
    setSourceId(id);
    setCollection("");
    setOffset(0);
    setQuery("");
    setQueryInput("");
    navigate("library");
  }
  async function acknowledgeChanges() {
    if (!activeChanges) return;
    try {
      await api("acknowledgeChanges", {
        id: collection ? `public:${collection}` : sourceId,
        revision: activeChanges.revision,
      });
      await refreshSources();
      await refreshCollections();
    } catch (err) {
      report(err);
    }
  }
  const [libraryRefreshing, setLibraryRefreshing] = useState(false);
  const [syncingLibraryIds, setSyncingLibraryIds] = useState<Set<string>>(
    () => new Set(),
  );
  const iconsLoading = useMinimumLoading(
    busy || libraryRefreshing || syncingLibraryIds.has(sourceId),
  );
  const libraryRefreshPending = useRef(false);
  async function refreshLibrary() {
    if (libraryRefreshPending.current) return;
    libraryRefreshPending.current = true;
    setLibraryRefreshing(true);
    try {
      if (activeSource?.kind === "repository") {
        await sync(activeSource);
        return;
      }
      await refreshCollections(true);
      setRevision((value) => value + 1);
      flash("图库目录已更新");
    } catch (err) {
      report(err);
    } finally {
      libraryRefreshPending.current = false;
      setLibraryRefreshing(false);
    }
  }
  async function sync(source: Source) {
    if (syncing.current.has(source.id)) return;
    syncing.current.add(source.id);
    setSyncingLibraryIds(new Set(syncing.current));
    flash(`正在同步 ${source.name}`);
    try {
      await api("sync", source.id);
      flash("仓库已同步");
      setRevision((value) => value + 1);
    } catch (err) {
      report(err);
    } finally {
      syncing.current.delete(source.id);
      setSyncingLibraryIds(new Set(syncing.current));
      refreshSources();
    }
  }
  async function loadFile(file: File) {
    const global = page === "home";
    if (global ? !globalVisionEnabled : !visionEnabled) return;
    const validationError = validateVisualFile(file);
    if (validationError) {
      message.add({
        title: validationError,
        color: "negative",
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      void searchImage(String(reader.result), global);
    };
    reader.onerror = () =>
      message.add({
        title: "图片读取失败，请重新选择",
        color: "negative",
      });
    reader.readAsDataURL(file);
  }
  async function searchImage(dataUrl: string, global = false) {
    if (global ? !globalVisionEnabled : !visionEnabled) return;
    if (!modelReady) {
      setVisualModalOpen(false);
      openSettings("model");
      message.add({
        title: "请先配置视觉模型，再使用以图搜图",
        color: "information",
      });
      return;
    }
    if (global) {
      // Settle navigation before starting the request in its new scope.
      flushSync(() => chooseSource(""));
    }
    setVisualModalOpen(false);
    setVisionError(undefined);
    setReference(dataUrl);
    const current = ++generation.current;
    setBusy(true);
    try {
      const value = await api<SearchResult>("vision", {
        dataUrl,
        sourceId: global ? undefined : sourceId || undefined,
        collection: global ? undefined : collection || undefined,
      });
      if (current !== generation.current) return;
      const recognized = value.keywords?.[0]?.trim() ?? "";
      if (recognized) setQueryInput(recognized);
      setResult(value);
      setSelected(value.icons[0]);
      setDetailOpen(Boolean(value.icons.length));
      setVisionResult(true);
    } catch (err) {
      if (current === generation.current) {
        const reason = err instanceof Error ? err.message : "视觉检索失败";
        setVisionError(reason);
        report(err);
      }
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }
  async function pasteFromClipboard(silentWhenEmpty = false) {
    if (pastingClipboard) return;
    const global = page === "home";
    if (global ? !globalVisionEnabled : !visionEnabled) return;
    setPastingClipboard(true);
    try {
      const dataUrl = await api<string | null>("clipboardImage");
      if (!dataUrl) {
        if (!silentWhenEmpty) {
          message.add({
            title: "剪贴板中没有可用图片，可先截图或复制图片后再试",
            color: "information",
          });
        }
        return;
      }
      await searchImage(dataUrl, global);
    } catch (err) {
      report(err);
    } finally {
      setPastingClipboard(false);
    }
  }
  const pasteHandlers = useRef({ loadFile, pasteFromClipboard });
  pasteHandlers.current = { loadFile, pasteFromClipboard };
  useEffect(() => {
    if (!canDropOrPasteVision) return;
    const handlePaste = (event: ClipboardEvent) => {
      if (!shouldHandleGlobalImagePaste(event.target, searchInput.current)) {
        return;
      }
      const data = event.clipboardData;
      const file = data ? clipboardImage(data) : undefined;
      if (file) {
        event.preventDefault();
        void pasteHandlers.current.loadFile(file);
        return;
      }
      if (visualModalOpen) {
        event.preventDefault();
        void pasteHandlers.current.pasteFromClipboard(false);
        return;
      }
      if (
        event.target !== searchInput.current &&
        !data?.getData("text/plain")
      ) {
        void pasteHandlers.current.pasteFromClipboard(true);
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [canDropOrPasteVision, visualModalOpen]);
  useEffect(() => {
    const resetDrag = () => {
      dragDepth.current = 0;
      setDraggingFile(false);
    };
    window.addEventListener("blur", resetDrag);
    window.addEventListener("dragend", resetDrag);
    return () => {
      window.removeEventListener("blur", resetDrag);
      window.removeEventListener("dragend", resetDrag);
    };
  }, []);
  useEffect(() => {
    if (page !== "library" || !reference) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const hasOpenOverlay =
        settingsOpen ||
        mcpOpen ||
        globalSearchOpen ||
        addLibraryOpen ||
        visualModalOpen ||
        Boolean(removeLibrary) ||
        Boolean(configureLibrary) ||
        Boolean(
          document.querySelector(
            '[data-slot="popover-content"], [role="dialog"]',
          ),
        );
      if (
        !shouldClearVisualOnEscape(
          event.target,
          searchInput.current,
          hasOpenOverlay,
        )
      ) {
        return;
      }
      event.preventDefault();
      clearVisualSearch();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    page,
    reference,
    visualModalOpen,
    settingsOpen,
    mcpOpen,
    globalSearchOpen,
    addLibraryOpen,
    removeLibrary,
    configureLibrary,
  ]);
  async function copy() {
    if (!exported || exportPending) return;
    try {
      await api("copy", exported.code);
      flash("代码已复制");
    } catch (err) {
      report(err);
    }
  }
  async function download() {
    if (!selected) return;
    try {
      const value = await api<{ canceled: boolean; path?: string }>("export", {
        id: selected.id,
        target,
        color: "currentColor",
      });
      if (!value.canceled) flash(`已导出到 ${value.path}`);
    } catch (err) {
      report(err);
    }
  }
  const activeSource = sources.find((source) => source.id === sourceId),
    heading =
      libraryPreferences[collection]?.name ??
      designNames[collection] ??
      defaultLibraries.find((item) => item.id === collection)?.name ??
      collections.find((item) => item.id === collection)?.name ??
      activeSource?.name ??
      "全部图标";
  const activeChanges = collection
    ? collections.find((item) => item.id === collection)?.changes
    : activeSource?.changes;
  const teams = sources.filter((source) => source.kind === "repository");
  const hasCustomLibraries = teams.some(
    (source) => !libraryPreferences[source.id]?.hidden,
  );
  const availablePublicLibraries = buildActivePublicLibraries(
    addedPublicLibraries,
    collections,
    libraryPreferences,
  );
  const searchLibraries = [
    ...availablePublicLibraries.map((library) => ({
      id: library.id,
      name: library.name,
      public: true,
    })),
    ...teams
      .filter((source) => !libraryPreferences[source.id]?.hidden)
      .map((source) => ({ id: source.id, name: source.name, public: false })),
  ];
  const iconLibraryNames = new Map([
    ...collections.map((item) => [item.id, item.name] as const),
    ...searchLibraries.map((item) => [item.id, item.name] as const),
  ]);
  const visibleLibraries = filterLibraries(
    availablePublicLibraries,
    teams,
    collections,
    libraryOptions,
    libraryFilter,
  )
    .filter(
      (entry) =>
        !libraryPreferences[entry.library?.id ?? entry.source!.id]?.hidden,
    )
    .sort(
      (a, b) =>
        Number(
          Boolean(libraryPreferences[b.library?.id ?? b.source!.id]?.pinned),
        ) -
        Number(
          Boolean(libraryPreferences[a.library?.id ?? a.source!.id]?.pinned),
        ),
    );
  const homeEntries: {
    id: string;
    library?: PublicLibraryEntry & { designName: string };
    source?: Source;
  }[] = [
    ...availablePublicLibraries.map((library) => ({
      id: library.id,
      library: {
        ...library,
        designName: designNames[library.id] ?? library.name,
      },
    })),
    ...teams.map((source) => ({ id: source.id, source })),
  ]
    .filter((entry) => !libraryPreferences[entry.id]?.hidden)
    .sort(
      (a, b) =>
        Number(Boolean(libraryPreferences[b.id]?.pinned)) -
        Number(Boolean(libraryPreferences[a.id]?.pinned)),
    );
  const titles: Record<Page, string> = {
    home: "首页",
    library: heading,
    repositories: "团队仓库",
    model: "视觉模型",
    appearance: "外观",
  };
  return (
    <div
      className={`app ${sidebarOpen ? "" : "sidebar-collapsed"} ${sidebarResizing ? "sidebar-resizing" : ""} ${settingsOpen ? "settings-view" : page === "home" ? "home-view" : page === "library" ? "library-view" : ""}`}
      style={
        sidebarWidth
          ? ({ "--sidebar-width": `${sidebarWidth}px` } as CSSProperties)
          : undefined
      }
      onDragEnter={(event) => {
        if (!canDropOrPasteVision || !hasDraggedFiles(event.dataTransfer)) {
          return;
        }
        event.preventDefault();
        dragDepth.current++;
        setDraggingFile(true);
      }}
      onDragOver={(event) => {
        if (!canDropOrPasteVision || !hasDraggedFiles(event.dataTransfer)) {
          return;
        }
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={() => {
        if (dragDepth.current > 0) {
          dragDepth.current--;
          if (dragDepth.current === 0) setDraggingFile(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        dragDepth.current = 0;
        setDraggingFile(false);
        if (canDropOrPasteVision && event.dataTransfer.files[0]) {
          void loadFile(event.dataTransfer.files[0]);
        }
      }}
    >
      <header className="titlebar">
        <div className="window-navigation">
          <div className="native-controls-space" aria-hidden="true" />
          <div className="window-actions">
            <IconButton
              kind="plain"
              size="sm"
              aria-label="返回"
              disabled={!settingsOpen && !previousPage}
              onClick={() => {
                if (settingsOpen) {
                  setSettingsOpen(false);
                } else if (previousPage) {
                  setNextPage(page);
                  setPage(previousPage);
                  setPreviousPage(undefined);
                }
              }}
            >
              <DesignIcon name="back" />
            </IconButton>
            <IconButton
              kind="plain"
              size="sm"
              aria-label="前进"
              disabled={settingsOpen || !nextPage}
              onClick={() => {
                if (nextPage) {
                  setPreviousPage(page);
                  setPage(nextPage);
                  setNextPage(undefined);
                }
              }}
            >
              <DesignIcon name="forward" />
            </IconButton>
            <IconButton
              kind="plain"
              size="sm"
              aria-controls="app-sidebar"
              aria-label="切换侧栏"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen((value) => !value)}
            >
              <DesignIcon name="sidebar" />
            </IconButton>
          </div>
        </div>
        {page === "library" && !settingsOpen ? (
          <div className="library-window-heading">
            <div className="window-library-select">
              <Select
                appearance="button"
                aria-label="选择图标库"
                value={
                  collection
                    ? `public:${collection}`
                    : sourceId
                      ? `source:${sourceId}`
                      : ""
                }
                items={[
                  {
                    value: "",
                    label: "全部图标",
                    leading: <ClassifyRegular size={16} aria-hidden="true" />,
                  },
                  ...searchLibraries.map((library) => ({
                    value: `${library.public ? "public" : "source"}:${library.id}`,
                    label: library.name,
                    leading: library.public ? (
                      <LibraryMark
                        library={availablePublicLibraries.find(
                          (item) => item.id === library.id,
                        )!}
                      />
                    ) : (
                      <DesignIcon name="book-row" />
                    ),
                  })),
                ]}
                onValueChange={(value) => {
                  const library = searchLibraries.find(
                    (item) =>
                      `${item.public ? "public" : "source"}:${item.id}` ===
                      value,
                  );
                  chooseSource(
                    library ? (library.public ? "public" : library.id) : "",
                  );
                  if (library?.public) setCollection(library.id);
                }}
              />
            </div>
            <IconButton
              kind="plain"
              size="sm"
              selected={detailOpen}
              aria-label="切换详情面板"
              aria-expanded={detailOpen}
              onClick={() => setDetailOpen((value) => !value)}
            >
              <DesignIcon name="code" />
            </IconButton>
          </div>
        ) : (
          <div className="window-title">
            {settingsOpen ? (
              <Settings1Regular size={20} aria-hidden="true" />
            ) : (
              <img src={brandLogo} width="28" height="28" alt="DesiCast Logo" />
            )}
            <span>{settingsOpen ? "设置" : "DesiCast"}</span>
          </div>
        )}
      </header>
      {settingsOpen ? (
        <SettingsPage
          sidebarOpen={sidebarOpen}
          initialSection={settingsSection}
          settings={settings}
          onSettings={setSettings}
          onClose={() => {
            setSettingsOpen(false);
            setSettingsSection("general");
          }}
          onError={report}
          onNotice={flash}
          modelContent={
            <ModelSettings
              settings={settings}
              onSettings={setSettings}
              onError={report}
              onNotice={flash}
            />
          }
          libraryContent={
            <div className="settings-libraries-stack">
              <PublicLibrarySettings
                collections={collections}
                addedPublicLibraries={addedPublicLibraries}
                libraryPreferences={libraryPreferences}
                onAddPublicLibrary={handleAddPublicLibrary}
                onRemovePublicLibrary={handleRemovePublicLibrary}
                onRefreshCollections={refreshCollections}
                onError={report}
                onNotice={flash}
              />
              <RepositorySettings
                sources={teams}
                syncingIds={syncingLibraryIds}
                onRemove={(source) =>
                  setRemoveLibrary({
                    id: source.id,
                    name: source.name,
                    public: false,
                  })
                }
                onRefresh={() => {
                  refreshSources();
                  setRevision((value) => value + 1);
                }}
                onSync={sync}
                onError={report}
                onNotice={flash}
              />
            </div>
          }
        />
      ) : (
        <div className="shell">
          <aside
            id="app-sidebar"
            className="sidebar"
            ref={sidebarRef}
            aria-label="图库导航"
            aria-hidden={!sidebarOpen}
            inert={!sidebarOpen}
          >
            <div className="sidebar-inner">
              <div className="sidebar-menu">
                <Button
                  className="nav-item"
                  kind="plain"
                  onClick={openAddLibrary}
                >
                  <AddRegular size={16} />
                  <span>添加图标库</span>
                </Button>
                <Button
                  className="nav-item"
                  selected={page === "library" && !sourceId && !collection}
                  kind="plain"
                  onClick={() => chooseSource("")}
                >
                  <ClassifyRegular size={16} aria-hidden="true" />
                  <span>全部图标</span>
                </Button>
              </div>
              <SidebarLibraryNavigation
                entries={visibleLibraries}
                getId={(entry) => entry.library?.id ?? entry.source!.id}
                isPinned={(id) => Boolean(libraryPreferences[id]?.pinned)}
                onUnpin={(id) =>
                  saveLibrary(id, { pinned: false }).catch(report)
                }
                hasCustomLibraries={hasCustomLibraries}
                getGroup={(entry) => (entry.library ? "system" : "custom")}
                renderLogo={(entry) =>
                  entry.library ? (
                    <LibraryMark library={entry.library} />
                  ) : (
                    <DesignIcon name="book-row" />
                  )
                }
                forceExpanded={Boolean(
                  libraryFilter.trim() ||
                    libraryOptions.types.length ||
                    libraryOptions.statuses.length,
                )}
                pinnedLabel="置顶"
                unpinLabel="取消置顶"
                emptyLabel="没有符合条件的图标库"
                heading={
                  <div className="library-heading">
                    {librarySearchOpen ? (
                      <SearchBox
                        size="sm"
                        wrapperClassName="library-heading-search"
                        aria-label="搜索图标库"
                        placeholder="搜索图标库"
                        autoFocus
                        value={libraryFilter}
                        onValueChange={setLibraryFilter}
                        onBlur={() => {
                          if (!libraryFilter) setLibrarySearchOpen(false);
                        }}
                        onKeyDown={(event) => {
                          if (event.key !== "Escape") return;
                          event.preventDefault();
                          setLibraryFilter("");
                          setLibrarySearchOpen(false);
                          requestAnimationFrame(() =>
                            librarySearchButton.current?.focus(),
                          );
                        }}
                      />
                    ) : (
                      <span className="library-heading-title">图标库</span>
                    )}
                    <div className="library-heading-actions">
                      {!librarySearchOpen && (
                        <IconButton
                          ref={librarySearchButton}
                          kind="plain"
                          size="sm"
                          aria-label="搜索图标库"
                          onClick={() => setLibrarySearchOpen(true)}
                        >
                          <DesignIcon name="library-search" />
                        </IconButton>
                      )}
                      <LibraryFilterMenu
                        value={libraryOptions}
                        onChange={setLibraryOptions}
                      />
                      <IconButton
                        kind="plain"
                        size="sm"
                        aria-label="添加图标库"
                        onClick={openAddLibrary}
                      >
                        <AddRegular size={16} />
                      </IconButton>
                    </div>
                  </div>
                }
              >
                {(entry) => {
                  const library = entry.library;
                  const source = entry.source;
                  const metadata = library
                    ? collections.find((item) => item.id === library.id)
                    : undefined;
                  const id = library?.id ?? source!.id;
                  const name = library
                    ? (libraryPreferences[id]?.name ??
                      designNames[library.id] ??
                      library.name)
                    : source!.name;
                  const changes = metadata?.changes ?? source?.changes;
                  return libraryMenu(
                    id,
                    name,
                    Boolean(library),
                    <Button
                      key={id}
                      data-testid={`library-${id}`}
                      className="nav-item"
                      kind="plain"
                      selected={
                        page === "library" &&
                        (library
                          ? sourceId === "public" && collection === id
                          : sourceId === id)
                      }
                      title={`${library?.name ?? name} · ${library ? (metadata ? metadata.total.toLocaleString() + " 个图标" : "数量暂不可用") : source!.iconCount.toLocaleString() + " 个图标"}${changes ? " · " + changeDescription(changes) : ""}`}
                      onClick={() => {
                        chooseSource(library ? "public" : id);
                        if (library) setCollection(id);
                      }}
                    >
                      <span className="nav-logo">
                        {library ? (
                          <LibraryMark library={library} />
                        ) : (
                          <DesignIcon name="book-row" />
                        )}
                        <ChangeBadge changes={changes} />
                      </span>
                      <span>{name}</span>
                      <span className="nav-count">
                        {library
                          ? metadata
                            ? metadata.total.toLocaleString()
                            : "—"
                          : source!.iconCount.toLocaleString()}
                      </span>
                    </Button>,
                  );
                }}
              </SidebarLibraryNavigation>
              <div className="sidebar-foot">
                <IconButton
                  kind="plain"
                  aria-label="设置"
                  onClick={() => openSettings("general")}
                >
                  <DesignIcon name="settings" />
                </IconButton>
                <Button
                  kind="plain"
                  className="mcp-badge"
                  aria-label="CLI 与 Skill 配置"
                  onClick={() => setMcpOpen(true)}
                >
                  <DesignIcon name="check" />
                  <span>CLI</span>
                </Button>
              </div>
            </div>
            <div
              className="sidebar-resizer"
              role="separator"
              aria-orientation="vertical"
              aria-label="调整侧边栏宽度"
              aria-valuemin={MIN_SIDEBAR_WIDTH}
              aria-valuemax={MAX_SIDEBAR_WIDTH}
              aria-valuenow={sidebarWidth}
              tabIndex={0}
              onPointerDown={startSidebarResize}
              onKeyDown={handleSidebarResizeKey}
              onDoubleClick={resetSidebarWidth}
            />
          </aside>
          <main className="workspace">
            {draggingFile && canDropOrPasteVision && (
              <VisualDropOverlay
                scopeLabel={page === "home" ? "全部图标" : heading}
              />
            )}
            {page === "library" && activeChanges && (
              <LibraryUpdateMessage
                key={`${collection ? `public:${collection}` : sourceId}:${activeChanges.revision}`}
                changes={activeChanges}
                onAcknowledge={acknowledgeChanges}
              />
            )}
            {page !== "home" && page !== "library" && (
              <div className="page-heading">
                <div className="heading-title">{titles[page]}</div>
              </div>
            )}
            {page === "home" ? (
              <section className="home-content" aria-label="选择图标库">
                <div className="home-center">
                  <h1>Hello，今天想用什么图标库？</h1>
                  <HomeLibraryPager
                    items={homeEntries.map(({ id, library, source }) => {
                      const name = library
                        ? (libraryPreferences[id]?.name ?? library.designName)
                        : source!.name;
                      return libraryMenu(
                        id,
                        name,
                        Boolean(library),
                        <Button
                          key={id}
                          kind="plain"
                          className="home-library-card"
                          data-testid={`home-library-${id}`}
                          title={name}
                          onClick={() => {
                            chooseSource(library ? "public" : id);
                            if (library) setCollection(id);
                          }}
                        >
                          {library ? (
                            <LibraryMark library={library} card />
                          ) : (
                            <span className="home-team-mark">
                              <DesignIcon name="book-card" />
                            </span>
                          )}
                          <span>{name}</span>
                        </Button>,
                      );
                    })}
                  />
                </div>
              </section>
            ) : page === "library" ? (
              <div className="library-layout">
                <section className="library-main">
                  <div className="search-toolbar">
                    <SearchBox
                      ref={searchInput}
                      wrapperClassName="main-search"
                      size="md"
                      aria-label="搜索图标"
                      placeholder="搜索图标名称"
                      value={queryInput}
                      onValueChange={setQueryInput}
                      onKeyDown={(event) => {
                        if (
                          event.key !== "Enter" ||
                          event.nativeEvent.isComposing ||
                          event.nativeEvent.keyCode === 229
                        ) {
                          return;
                        }
                        event.preventDefault();
                        if (reference) {
                          setVisionResult(false);
                          setVisionError(undefined);
                          setReference(undefined);
                        }
                        setQuery(queryInput.trim());
                        setOffset(0);
                        setRevision((value) => value + 1);
                      }}
                    />
                    <div className="grid-toolbar-actions">
                      <div className="grid-search-actions">
                        {visionEnabled && (
                          <IconButton
                            kind="plain"
                            size="md"
                            selected={visualModalOpen}
                            aria-label="以图搜图"
                            title="以图搜图（拖拽、上传或 ⌘V 粘贴）"
                            onClick={() => setVisualModalOpen(true)}
                          >
                            <PicAIRegular size={16} aria-hidden="true" />
                          </IconButton>
                        )}
                        <IconButton
                          kind="plain"
                          size="md"
                          aria-label={
                            libraryRefreshing ? "正在刷新图库" : "刷新图库"
                          }
                          loading={libraryRefreshing}
                          onClick={refreshLibrary}
                        >
                          <DesignIcon name="refresh-library" />
                        </IconButton>
                      </div>
                      <IconViewSwitch
                        value={view}
                        onValueChange={(next) => {
                          if (next === view) return;
                          setViewDirection(
                            next === "list" ? "forward" : "backward",
                          );
                          setView(next);
                        }}
                      />
                    </div>
                    <input
                      ref={fileInput}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      hidden
                      onChange={(event) => {
                        if (event.target.files?.[0])
                          void loadFile(event.target.files[0]);
                        event.target.value = "";
                      }}
                    />
                  </div>
                  {result.warning && (
                    <div className="inline-warning" role="status">
                      {result.warning}
                    </div>
                  )}
                  <div className="icon-results-region" aria-busy={iconsLoading}>
                    <div
                      className={`grid-scroll ${iconsLoading ? "is-loading" : ""}`}
                      inert={iconsLoading}
                    >
                      {result.icons.length ? (
                        <div
                          key={view}
                          className={`icon-grid ${view === "list" ? "icon-list" : ""} ${viewDirection ? `code-slide-${viewDirection}` : ""}`}
                          onAnimationEnd={() => setViewDirection(undefined)}
                        >
                          {result.icons.map((icon) => (
                            <button
                              key={icon.id}
                              data-testid="icon-card"
                              className={`icon-card ${selected?.id === icon.id ? "selected" : ""}`}
                              aria-pressed={
                                selected?.id === icon.id && detailOpen
                              }
                              onClick={() => {
                                setSelected(icon);
                                setDetailOpen(true);
                              }}
                              title={`${icon.name} · ${iconLibraryNames.get(icon.sourceId === "public" ? icon.collection : icon.sourceId) ?? designNames[icon.collection] ?? icon.collection}`}
                            >
                              <div className="card-art">
                                <img
                                  className={
                                    isMonochrome(icon.svg) ? "monochrome" : ""
                                  }
                                  src={svgUrl(icon.svg)}
                                  alt=""
                                  width="48"
                                  height="48"
                                />
                              </div>
                              <span className="card-labels">
                                <span className="card-name">{icon.name}</span>
                                <span className="card-source">
                                  {iconLibraryNames.get(
                                    icon.sourceId === "public"
                                      ? icon.collection
                                      : icon.sourceId,
                                  ) ??
                                    designNames[icon.collection] ??
                                    icon.collection}
                                </span>
                              </span>
                              {icon.sourceId !== "public" && (
                                <span className="team-mark" title="团队图标" />
                              )}
                            </button>
                          ))}
                        </div>
                      ) : iconsLoading ? null : (
                        <div className="empty-state">
                          <Glyph>
                            {visionResult || visionError ? (
                              <PicAIRegular />
                            ) : (
                              <SearchRegular />
                            )}
                          </Glyph>
                          <h2>
                            {visionError
                              ? "以图搜图未完成"
                              : visionResult
                                ? "没有找到相似的图标"
                                : activeSource?.kind === "repository"
                                  ? "这个仓库还没有匹配的图标"
                                  : "没有找到图标"}
                          </h2>
                          <p>
                            {visionError
                              ? visionError
                              : visionResult
                                ? "可更换更清晰的参考图，或移除后改用关键词搜索"
                                : activeSource?.kind === "repository"
                                  ? "同步仓库或试试其他关键词"
                                  : "试试英文关键词，或检查网络连接"}
                          </p>
                          {visionResult || visionError ? (
                            <div className="empty-state-actions">
                              {visionError && reference && (
                                <Button
                                  kind="filled"
                                  onClick={() => void searchImage(reference)}
                                >
                                  重试
                                </Button>
                              )}
                              <Button
                                kind="ghost"
                                onClick={() => setVisualModalOpen(true)}
                              >
                                更换图片
                              </Button>
                              <Button
                                kind="plain"
                                onClick={() => clearVisualSearch(true)}
                              >
                                取消以图搜图
                              </Button>
                            </div>
                          ) : (
                            activeSource?.kind === "repository" && (
                              <Button
                                kind="ghost"
                                onClick={() => sync(activeSource)}
                              >
                                同步仓库
                              </Button>
                            )
                          )}
                        </div>
                      )}
                    </div>
                    {iconsLoading && <IconLoading />}
                  </div>
                  <footer
                    className="grid-footer"
                    hidden={result.total <= 48 || visionResult}
                  >
                    <span>{`${result.total.toLocaleString()} 个图标`}</span>
                    <Pagination
                      size="sm"
                      count={Math.ceil(result.total / 48)}
                      page={Math.floor(offset / 48) + 1}
                      disabled={iconsLoading}
                      onPageChange={(value) => setOffset((value - 1) * 48)}
                    />
                  </footer>
                  {visionEnabled && (
                    <VisualSearchModal
                      open={visualModalOpen}
                      onOpenChange={setVisualModalOpen}
                      modelReady={modelReady}
                      scopeLabel={heading}
                      pasting={pastingClipboard}
                      onPickFile={() => fileInput.current?.click()}
                      onDropFile={(file) => void loadFile(file)}
                      onSketch={(dataUrl) => void searchImage(dataUrl)}
                      onConfigureModel={() => openSettings("model")}
                    />
                  )}
                </section>
                {detailMounted && (
                  <aside
                    className={`detail ${detailOpen ? "" : "detail-exit"}`}
                    aria-label="图标详情"
                    aria-hidden={!detailOpen}
                    inert={!detailOpen}
                  >
                    {selected ? (
                      <>
                        <div className="detail-preview">
                          <img
                            className={
                              isMonochrome(selected.svg) ? "monochrome" : ""
                            }
                            src={svgUrl(exported?.previewSvg ?? selected.svg)}
                            alt={selected.name}
                            width="80"
                            height="80"
                          />
                        </div>
                        <div className="detail-identity">
                          <div className="identity-row">
                            <span>名称</span>
                            <h2>{selected.name}</h2>
                            <IconButton
                              kind="plain"
                              size="sm"
                              aria-label="复制图标名称"
                              onClick={() =>
                                api("copy", selected.name)
                                  .then(() => flash("图标名称已复制"))
                                  .catch(report)
                              }
                            >
                              <DesignIcon name="copy-name" />
                            </IconButton>
                          </div>
                          <div className="identity-row">
                            <span>来源</span>
                            <LinkButton
                              color="link"
                              onClick={() =>
                                api("openUrl", selected.sourceUrl).catch(report)
                              }
                              leftIcon={
                                selected.sourceUrl.includes("github.com") ? (
                                  <GithubFilled />
                                ) : (
                                  <LinkRegular size={16} />
                                )
                              }
                            >
                              {selected.sourceUrl.includes("github.com")
                                ? "GitHub"
                                : "查看来源"}
                            </LinkButton>
                          </div>
                          {selected.reason && (
                            <div className="identity-row identity-row-reason">
                              <span>匹配</span>
                              <p className="identity-reason">
                                {selected.reason}
                              </p>
                            </div>
                          )}
                        </div>
                        <div className="export-section">
                          <Segmented
                            value={target}
                            onValueChange={(value) => {
                              const next = value as Target;
                              pendingExportDirection.current =
                                targets.indexOf(next) > targets.indexOf(target)
                                  ? "forward"
                                  : "backward";
                              setTarget(next);
                            }}
                          >
                            <SegmentedList aria-label="导出格式">
                              {targets.map((value) => (
                                <SegmentedItem key={value} value={value}>
                                  {labels[value]}
                                </SegmentedItem>
                              ))}
                            </SegmentedList>
                          </Segmented>
                          <div className="code-preview">
                            <pre
                              key={codeAnimation.key}
                              className={`code-slide-${codeAnimation.direction}`}
                            >
                              {exported?.code.replace(
                                /^(?:\/\/ Source:[^\n]*\n|<!-- Source:[^\n]* -->\n)/,
                                "",
                              ) ?? "正在生成…"}
                            </pre>
                          </div>
                          <div className="export-actions">
                            <Button
                              disabled={!exported || exportPending}
                              onClick={copy}
                            >
                              复制代码
                            </Button>
                            <IconButton
                              kind="tonal"
                              aria-label="导出资源文件"
                              title={
                                target === "swiftui"
                                  ? "导出后将 .imageset 拖入 Assets.xcassets"
                                  : "导出资源文件"
                              }
                              disabled={!exported || exportPending}
                              onClick={download}
                            >
                              <DesignIcon name="download" />
                            </IconButton>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="detail-empty">
                        <CodeRegular size={24} />
                        <p>
                          选择一个图标
                          <br />
                          查看预览和使用代码
                        </p>
                      </div>
                    )}
                  </aside>
                )}
              </div>
            ) : (
              <div className="settings-scroll">
                {page === "repositories" ? (
                  <>
                    {defaultLibraries.some(
                      (library) => libraryPreferences[library.id]?.hidden,
                    ) && (
                      <div className="removed-public-libraries">
                        <h2>已移除的公共图标库</h2>
                        {defaultLibraries
                          .filter(
                            (library) => libraryPreferences[library.id]?.hidden,
                          )
                          .map((library) => (
                            <Button
                              key={library.id}
                              kind="ghost"
                              onClick={() =>
                                saveLibrary(library.id, {
                                  hidden: false,
                                }).catch(report)
                              }
                            >
                              重新添加{" "}
                              {libraryPreferences[library.id]?.name ??
                                library.name}
                            </Button>
                          ))}
                      </div>
                    )}
                    <RepositorySettings
                      onRemove={(source) =>
                        setRemoveLibrary({
                          id: source.id,
                          name: source.name,
                          public: false,
                        })
                      }
                      sources={teams}
                      syncingIds={syncingLibraryIds}
                      onRefresh={() => {
                        refreshSources();
                        setRevision((value) => value + 1);
                      }}
                      onSync={sync}
                      onError={report}
                      onNotice={flash}
                    />
                  </>
                ) : page === "model" ? (
                  <ModelSettings
                    settings={settings}
                    onSettings={setSettings}
                    onError={report}
                    onNotice={flash}
                  />
                ) : (
                  <div className="settings-content">
                    <div className="settings-intro">
                      <h1>让工作空间适合你</h1>
                      <p>界面使用 Gendesign 组件与 Nico 主题。</p>
                    </div>
                    <Field label="外观">
                      <Select
                        aria-label="外观主题"
                        items={[
                          { value: "system", label: "跟随系统" },
                          { value: "light", label: "浅色" },
                          { value: "dark", label: "深色" },
                        ]}
                        value={settings.theme}
                        onValueChange={(value) => {
                          if (!value) return;
                          const next = {
                            ...settings,
                            theme: value as Settings["theme"],
                          };
                          api<Settings>("saveSettings", { settings: next })
                            .then(setSettings)
                            .catch(report);
                        }}
                      />
                    </Field>
                    <div className="settings-note">
                      DesiCast 0.3.0 · 本地图库与零常驻 CLI
                      <br />
                      图标本身保留来源的视觉风格
                    </div>
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      )}
      {mcpOpen && (
        <MCPSettings
          onClose={() => setMcpOpen(false)}
          onError={report}
          onNotice={flash}
        />
      )}
      {removeLibrary && (
        <RemoveLibraryDialog
          name={removeLibrary.name}
          onClose={() => setRemoveLibrary(undefined)}
          onError={report}
          onRemove={async () => {
            if (removeLibrary.public) {
              await handleRemovePublicLibrary(removeLibrary.id);
            } else {
              await api("removeRepository", removeLibrary.id);
              await refreshSources();
              if (sourceId === removeLibrary.id) {
                generation.current++;
                setSourceId("");
                setCollection("");
                setSelected(undefined);
                setResult({ icons: [], total: 0 });
                navigate("home");
              }
            }
            flash("图标库已移除");
          }}
        />
      )}
      {configureLibrary && (
        <AddLibraryDialog
          key={configureLibrary.id}
          source={configureLibrary}
          onClose={() => setConfigureLibrary(undefined)}
          onSaved={() => {
            refreshSources();
            setRevision((value) => value + 1);
          }}
          onNotice={flash}
        />
      )}
      {globalSearchOpen && (
        <GlobalSearchDialog
          libraries={searchLibraries}
          onClose={() => setGlobalSearchOpen(false)}
          onLibrary={(library) => {
            chooseSource(library.public ? "public" : library.id);
            if (library.public) setCollection(library.id);
            setGlobalSearchOpen(false);
          }}
          onIcon={(icon) => {
            chooseSource(icon.sourceId);
            if (icon.sourceId === "public") setCollection(icon.collection);
            generation.current++;
            pendingSearchIcon.current = icon;
            setRevision((value) => value + 1);
            setQuery(icon.name);
            setQueryInput(icon.name);
            setSelected(icon);
            setDetailOpen(true);
            setGlobalSearchOpen(false);
          }}
        />
      )}
      {addLibraryOpen && (
        <AddLibraryDialog
          onClose={() => setAddLibraryOpen(false)}
          onSaved={() => {
            refreshSources();
            setRevision((value) => value + 1);
          }}
          onNotice={flash}
        >
          {defaultLibraries.some(
            (library) => libraryPreferences[library.id]?.hidden,
          ) && (
            <div className="add-library-restores">
              <p>已移除的公共图标库</p>
              {defaultLibraries
                .filter((library) => libraryPreferences[library.id]?.hidden)
                .map((library) => (
                  <Button
                    key={library.id}
                    kind="tonal"
                    size="sm"
                    onClick={() => {
                      saveLibrary(library.id, { hidden: false })
                        .then(() => setAddLibraryOpen(false))
                        .catch(report);
                    }}
                  >
                    重新添加{" "}
                    {libraryPreferences[library.id]?.name ?? library.name}
                  </Button>
                ))}
            </div>
          )}
        </AddLibraryDialog>
      )}
    </div>
  );
}

function formatRepositoryUrl(url?: string) {
  if (!url) return "";
  return url.replace(/^https?:\/\//i, "").replace(/\.git$/i, "");
}

function RepositorySettings({
  onRemove,
  sources,
  syncingIds,
  onRefresh,
  onSync,
  onNotice,
}: {
  onRemove: (source: Source) => void;
  sources: Source[];
  syncingIds?: ReadonlySet<string>;
  onRefresh: () => void;
  onSync: (source: Source) => void;
  onError: (err: unknown) => void;
  onNotice: (message: string) => void;
}) {
  const [editing, setEditing] = useState<Source>();
  const [showForm, setShowForm] = useState(false);
  function edit(source?: Source) {
    setEditing(source);
    setShowForm(true);
  }
  return (
    <div className="settings-content wide settings-library-block">
      <div className="settings-intro intro-row">
        <div>
          <h1>团队图标，一个来源</h1>
          <p>连接 GitHub 或 GitLab，让团队维护的 SVG 随时可用</p>
        </div>
        <Button leftIcon={<AddRegular size={16} />} onClick={() => edit()}>
          添加仓库
        </Button>
      </div>
      <div className="settings-subsection-header">
        <div>
          <h3>自定义仓库</h3>
          <p className="settings-cell-description">
            连接 GitHub 或 GitLab，同步团队维护的 SVG 图标
          </p>
        </div>
        <Button
          className="settings-library-add"
          kind="ghost"
          onClick={() => edit()}
        >
          添加仓库
        </Button>
      </div>
      {showForm && (
        <AddLibraryDialog
          source={editing}
          onClose={() => setShowForm(false)}
          onSaved={onRefresh}
          onNotice={onNotice}
        />
      )}
      {sources.length ? (
        <div className="settings-list repository-list">
          {sources.map((source) => {
            const isSyncing = Boolean(syncingIds?.has(source.id));
            const displayUrl = formatRepositoryUrl(source.url);
            const status = isSyncing
              ? { color: "information" as const, label: "同步中" }
              : source.error
                ? { color: "negative" as const, label: "同步失败" }
                : !source.syncedAt
                  ? { color: "neutral" as const, label: "待同步" }
                  : undefined;
            const iconCountText =
              source.syncedAt || source.iconCount > 0
                ? `${source.iconCount.toLocaleString()} 个图标`
                : undefined;
            return (
              <div className="repository-row" key={source.id}>
                <div className="repository-row-main">
                  <div className="repository-identity">
                    <DesignIcon name="book-row" />
                    <div className="repository-main">
                      <div className="repository-title-line">
                        <span className="repository-name" title={source.name}>
                          {source.name}
                        </span>
                        {status && (
                          <StatusIndicator
                            className="repository-status"
                            color={status.color}
                          >
                            {status.label}
                          </StatusIndicator>
                        )}
                      </div>
                      {(displayUrl || iconCountText) && (
                        <p className="repository-meta-line">
                          {displayUrl && (
                            <span
                              className="repository-url"
                              title={source.url}
                            >
                              {displayUrl}
                            </span>
                          )}
                          {displayUrl && iconCountText && (
                            <span
                              className="repository-sep"
                              aria-hidden="true"
                            >
                              ·
                            </span>
                          )}
                          {iconCountText && (
                            <span className="repository-stat">
                              {iconCountText}
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="repository-actions">
                    <Button
                      size="sm"
                      kind="tonal"
                      loading={isSyncing}
                      onClick={() => onSync(source)}
                    >
                      同步
                    </Button>
                    <Button
                      size="sm"
                      kind="plain"
                      disabled={isSyncing}
                      onClick={() => edit(source)}
                    >
                      编辑
                    </Button>
                    <Button
                      size="sm"
                      kind="plain"
                      color="negative"
                      disabled={isSyncing}
                      onClick={() => onRemove(source)}
                    >
                      移除
                    </Button>
                  </div>
                </div>
                {source.error && !isSyncing && (
                  <div className="repository-error-banner" role="alert">
                    <WarningFilled
                      size={14}
                      className="repository-error-icon"
                      aria-hidden="true"
                    />
                    <span>{source.error}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        !showForm && <RepositoryEmptyState onAdd={() => edit()} />
      )}
    </div>
  );
}
