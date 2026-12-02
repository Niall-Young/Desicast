import type { Collection, LibraryChanges } from "../core/types";
import type { LibraryPreferences } from "../core/library-management";
import { publicSearchCollections } from "../core/search-scope";
import { resolvePublicLibraryMark } from "./library-marks";
import { libraryMonogram } from "./public-catalog";

export { libraryMonogram };

export interface PublicLibraryEntry {
  id: string;
  name: string;
  mark?: string;
  darkMark?: string;
  isDefault: boolean;
}

const defaultLibraryNames: Record<string, string> = {
  lucide: "Lucide",
  tabler: "Tabler Icons",
  uil: "Unicons",
  mingcute: "MingCute",
  ic: "Material Icons",
  eva: "Eva Icons",
};

const defaultPublicSet = new Set<string>(publicSearchCollections);

export function isDefaultPublicLibraryId(id: string): boolean {
  return defaultPublicSet.has(id);
}

export const defaultLibraries: PublicLibraryEntry[] =
  publicSearchCollections.map((id) => ({
    id,
    name: defaultLibraryNames[id] ?? id,
    ...resolvePublicLibraryMark(id),
    isDefault: true,
  }));

export function resolvePublicLibrary(
  id: string,
  collections: readonly Collection[] = [],
  preferredName?: string,
): PublicLibraryEntry {
  const artwork = resolvePublicLibraryMark(id);
  const isDefault = defaultPublicSet.has(id);
  if (isDefault) {
    return {
      id,
      name: preferredName ?? defaultLibraryNames[id] ?? id,
      ...artwork,
      isDefault: true,
    };
  }
  const metadata = collections.find((item) => item.id === id);
  return {
    id,
    name: preferredName ?? metadata?.name ?? id,
    ...artwork,
    isDefault: false,
  };
}

export function buildActivePublicLibraries(
  addedIds: readonly string[],
  collections: readonly Collection[],
  preferences: LibraryPreferences,
): PublicLibraryEntry[] {
  const orderedIds = [
    ...publicSearchCollections,
    ...addedIds.filter((id) => !defaultPublicSet.has(id)),
  ];
  const seen = new Set<string>();
  const entries: PublicLibraryEntry[] = [];
  for (const id of orderedIds) {
    if (seen.has(id) || preferences[id]?.hidden) continue;
    seen.add(id);
    entries.push(resolvePublicLibrary(id, collections, preferences[id]?.name));
  }
  return entries;
}

export function changeDescription(changes: LibraryChanges) {
  return [
    changes.versionUpdated ? "版本更新" : changes.catalogUpdated && "图库更新",
    changes.added && `新增 ${changes.added}`,
    changes.updated && `更新 ${changes.updated}`,
    changes.removed && `删除 ${changes.removed}`,
  ]
    .filter(Boolean)
    .join(" · ");
}
