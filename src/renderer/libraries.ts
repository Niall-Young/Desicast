import lucide from "./design-assets/lucide-row.svg?url";
import lucideDark from "./library-marks/lucide-dark.svg?url";
import tabler from "./design-assets/tabler-row.svg?url";
import unicons from "./design-assets/unicons-row.svg?url";
import mingcute from "./design-assets/mingcute-row.svg?url";
import material from "./design-assets/material-row.svg?url";
import eva from "./design-assets/eva-row.svg?url";
import type { Collection, LibraryChanges } from "../core/types";
import type { LibraryPreferences } from "../core/library-management";
import { publicSearchCollections } from "../core/search-scope";
import { libraryMonogram } from "./public-catalog";

export { libraryMonogram };

export interface PublicLibraryEntry {
  id: string;
  name: string;
  mark?: string;
  darkMark?: string;
  isDefault: boolean;
}

const libraryArtwork: Record<
  string,
  { name: string; mark: string; darkMark?: string }
> = {
  lucide: { name: "Lucide", mark: lucide, darkMark: lucideDark },
  tabler: { name: "Tabler Icons", mark: tabler },
  uil: { name: "Unicons", mark: unicons },
  mingcute: { name: "MingCute", mark: mingcute },
  ic: { name: "Material Icons", mark: material },
  eva: { name: "Eva Icons", mark: eva },
};

const defaultPublicSet = new Set<string>(publicSearchCollections);

export function isDefaultPublicLibraryId(id: string): boolean {
  return defaultPublicSet.has(id);
}

export const defaultLibraries: PublicLibraryEntry[] =
  publicSearchCollections.map((id) => ({
    id,
    ...libraryArtwork[id],
    isDefault: true,
  }));

export function resolvePublicLibrary(
  id: string,
  collections: readonly Collection[] = [],
  preferredName?: string,
): PublicLibraryEntry {
  const builtin = libraryArtwork[id];
  if (builtin) {
    return {
      id,
      name: preferredName ?? builtin.name,
      mark: builtin.mark,
      darkMark: builtin.darkMark,
      isDefault: true,
    };
  }
  const metadata = collections.find((item) => item.id === id);
  return {
    id,
    name: preferredName ?? metadata?.name ?? id,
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
