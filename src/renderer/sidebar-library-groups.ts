export type SidebarLibraryGroupId = "system" | "custom";

export interface SidebarLibraryGroup<Entry> {
  id: SidebarLibraryGroupId;
  label: string;
  entries: Entry[];
}

export interface SidebarLibrarySections<Entry> {
  pinned: Entry[];
  unpinned: Entry[];
  grouped: boolean;
  groups: SidebarLibraryGroup<Entry>[];
}

export interface LogoStackSlice<Entry> {
  visible: Entry[];
  overflowCount: number;
}

export const SIDEBAR_GROUP_LABELS: Record<SidebarLibraryGroupId, string> = {
  system: "系统图标",
  custom: "自定义图标",
};

export const MAX_COLLAPSED_LOGOS = 5;

export function partitionSidebarLibraries<Entry>({
  entries,
  getId,
  isPinned,
  getGroup,
  hasCustomLibraries,
}: {
  entries: readonly Entry[];
  getId: (entry: Entry) => string;
  isPinned: (id: string) => boolean;
  getGroup: (entry: Entry) => SidebarLibraryGroupId;
  hasCustomLibraries: boolean;
}): SidebarLibrarySections<Entry> {
  const pinned: Entry[] = [];
  const unpinned: Entry[] = [];

  for (const entry of entries) {
    if (isPinned(getId(entry))) {
      pinned.push(entry);
    } else {
      unpinned.push(entry);
    }
  }

  if (!hasCustomLibraries) {
    return {
      pinned,
      unpinned,
      grouped: false,
      groups: [],
    };
  }

  const systemEntries: Entry[] = [];
  const customEntries: Entry[] = [];

  for (const entry of unpinned) {
    if (getGroup(entry) === "custom") {
      customEntries.push(entry);
    } else {
      systemEntries.push(entry);
    }
  }

  const groups: SidebarLibraryGroup<Entry>[] = [];
  if (systemEntries.length > 0) {
    groups.push({
      id: "system",
      label: SIDEBAR_GROUP_LABELS.system,
      entries: systemEntries,
    });
  }
  if (customEntries.length > 0) {
    groups.push({
      id: "custom",
      label: SIDEBAR_GROUP_LABELS.custom,
      entries: customEntries,
    });
  }

  return {
    pinned,
    unpinned,
    grouped: true,
    groups,
  };
}

export function sliceCollapsedLogos<Entry>(
  entries: readonly Entry[],
  maxTotal = MAX_COLLAPSED_LOGOS,
): LogoStackSlice<Entry> {
  const limit = Math.max(1, maxTotal);
  if (entries.length <= limit) {
    return { visible: [...entries], overflowCount: 0 };
  }
  const visibleCount = Math.max(1, limit - 1);
  return {
    visible: entries.slice(0, visibleCount),
    overflowCount: entries.length - visibleCount,
  };
}
