import { z } from "zod";
import { publicSearchCollections } from "./search-scope";
import type { Store } from "./store";

export const publicLibraryIdSchema = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .min(1)
  .max(100);

export const libraryPreferenceSchema = z.object({
  id: z.string().min(1).max(200),
  pinned: z.boolean().optional(),
  hidden: z.boolean().optional(),
  name: z.string().trim().min(1).max(100).optional(),
});
export interface LibraryPreference {
  pinned?: boolean;
  hidden?: boolean;
  name?: string;
}
export type LibraryPreferences = Record<string, LibraryPreference>;

const defaultPublicSet = new Set<string>(publicSearchCollections);

export function isDefaultPublicLibrary(id: string): boolean {
  return defaultPublicSet.has(id);
}

export function libraryPreferences(store: Store): LibraryPreferences {
  return store.setting("library-preferences", {});
}
export function saveLibraryPreference(store: Store, input: unknown) {
  const { id, ...patch } = libraryPreferenceSchema.parse(input);
  const preferences = libraryPreferences(store);
  preferences[id] = { ...preferences[id], ...patch };
  store.saveSetting("library-preferences", preferences);
  return preferences;
}

export function addedPublicLibraries(store: Store): string[] {
  const raw = store.setting<unknown>("added-public-libraries", []);
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (
      typeof item !== "string" ||
      !publicLibraryIdSchema.safeParse(item).success ||
      defaultPublicSet.has(item) ||
      seen.has(item)
    ) {
      continue;
    }
    seen.add(item);
    result.push(item);
  }
  return result;
}

export function activePublicCollections(store: Store): string[] {
  const preferences = libraryPreferences(store);
  return [...publicSearchCollections, ...addedPublicLibraries(store)].filter(
    (id) => !preferences[id]?.hidden,
  );
}

export function addPublicLibrary(store: Store, rawId: unknown) {
  const id = publicLibraryIdSchema.parse(rawId);
  store.transaction(() => {
    const preferences = libraryPreferences(store);
    if (defaultPublicSet.has(id)) {
      if (preferences[id]?.hidden) {
        preferences[id] = { ...preferences[id], hidden: false };
        store.saveSetting("library-preferences", preferences);
      }
      return;
    }
    const added = addedPublicLibraries(store);
    if (!added.includes(id)) {
      store.saveSetting("added-public-libraries", [...added, id]);
    }
    if (preferences[id]?.hidden) {
      preferences[id] = { ...preferences[id], hidden: false };
      store.saveSetting("library-preferences", preferences);
    }
  });
  return {
    addedPublicLibraries: addedPublicLibraries(store),
    preferences: libraryPreferences(store),
  };
}

export function removePublicLibrary(store: Store, rawId: unknown) {
  const id = publicLibraryIdSchema.parse(rawId);
  store.transaction(() => {
    const preferences = libraryPreferences(store);
    if (defaultPublicSet.has(id)) {
      preferences[id] = { ...preferences[id], hidden: true, pinned: false };
      store.saveSetting("library-preferences", preferences);
      return;
    }
    const added = addedPublicLibraries(store).filter((item) => item !== id);
    store.saveSetting("added-public-libraries", added);
    if (preferences[id]) {
      delete preferences[id];
      store.saveSetting("library-preferences", preferences);
    }
  });
  return {
    addedPublicLibraries: addedPublicLibraries(store),
    preferences: libraryPreferences(store),
  };
}
