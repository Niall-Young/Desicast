import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "../src/core/store";
import { sanitizeSvg } from "../src/core/svg";
import { IconService } from "../src/core/service";
import { MemorySecrets } from "../src/core/secrets";
import { publicSearchCollections } from "../src/core/search-scope";
import {
  activePublicCollections,
  addedPublicLibraries,
  addPublicLibrary,
  libraryPreferences,
  removePublicLibrary,
  saveLibraryPreference,
} from "../src/core/library-management";
import {
  catalogCategoryItems,
  filterAndSortPublicCatalog,
  formatPublicCategory,
  libraryMonogram,
  publicCatalogStatusItems,
} from "../src/renderer/public-catalog";
import type { Collection } from "../src/core/types";

const sampleSvg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>';

test("added public libraries default to empty, persist across restarts, and cleanly add/remove", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-public-libs-"));
  let store = new Store(directory);
  try {
    assert.deepEqual(addedPublicLibraries(store), []);
    assert.deepEqual(activePublicCollections(store), [
      ...publicSearchCollections,
    ]);

    const added = addPublicLibrary(store, "ph");
    assert.deepEqual(added.addedPublicLibraries, ["ph"]);
    addPublicLibrary(store, "ph");
    addPublicLibrary(store, "ri");
    addPublicLibrary(store, "lucide");
    saveLibraryPreference(store, { id: "ph", pinned: true });

    assert.throws(() => addPublicLibrary(store, "Invalid Prefix!"));
    assert.throws(() => addPublicLibrary(store, ""));

    store.close();
    store = new Store(directory);
    assert.deepEqual(addedPublicLibraries(store), ["ph", "ri"]);
    assert.deepEqual(activePublicCollections(store), [
      ...publicSearchCollections,
      "ph",
      "ri",
    ]);

    const removed = removePublicLibrary(store, "ph");
    assert.deepEqual(removed.addedPublicLibraries, ["ri"]);
    assert.equal(libraryPreferences(store).ph, undefined);
    assert.deepEqual(activePublicCollections(store), [
      ...publicSearchCollections,
      "ri",
    ]);

    removePublicLibrary(store, "eva");
    assert.equal(libraryPreferences(store).eva?.hidden, true);
    assert.ok(!activePublicCollections(store).includes("eva"));

    addPublicLibrary(store, "eva");
    assert.equal(libraryPreferences(store).eva?.hidden, false);
    assert.ok(activePublicCollections(store).includes("eva"));
  } finally {
    store.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("IconService search scope dynamically expands when adding public libraries and shrinks on removal", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-public-scope-"));
  const searchPrefixes: string[] = [];
  const service = new IconService(
    directory,
    new MemorySecrets(),
    async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/collections") {
        return Response.json({
          lucide: { name: "Lucide", total: 1, samples: ["home"] },
          ph: { name: "Phosphor", total: 2, samples: ["house", "star"] },
        });
      }
      if (url.pathname === "/search") {
        searchPrefixes.push(url.searchParams.get("prefixes") ?? "");
        return Response.json({
          icons: ["lucide:home", "ph:house"],
          total: 2,
        });
      }
      if (url.pathname === "/collection" && url.searchParams.get("prefix") === "ph") {
        return Response.json({ uncategorized: ["house", "star"] });
      }
      if (url.pathname === "/ph.json") {
        return Response.json({
          prefix: "ph",
          width: 24,
          height: 24,
          icons: {
            house: { body: '<path fill="currentColor" d="M3 12l9-9 9 9"/>' },
            star: { body: '<circle cx="12" cy="12" r="6" fill="currentColor"/>' },
          },
        });
      }
      if (url.pathname === "/lucide.json") {
        return Response.json({
          prefix: "lucide",
          width: 24,
          height: 24,
          icons: {
            home: { body: '<path stroke="currentColor" d="M3 12l9-9 9 9"/>' },
          },
        });
      }
      if (url.pathname.endsWith(".svg")) return new Response(sampleSvg);
      return new Response("not found", { status: 404 });
    },
  );
  try {
    const before = await service.search({ query: "home", limit: 10 });
    assert.equal(searchPrefixes[0], publicSearchCollections.join(","));
    assert.deepEqual(
      before.icons.map((icon) => icon.id),
      ["public:lucide:home"],
    );
    assert.equal(
      (await service.search({ query: "", sourceId: "public", collection: "ph" }))
        .total,
      0,
    );

    addPublicLibrary(service.store, "ph");

    const after = await service.search({ query: "home", limit: 10 });
    assert.equal(
      searchPrefixes[1],
      [...publicSearchCollections, "ph"].join(","),
    );
    assert.deepEqual(
      after.icons.map((icon) => icon.id),
      ["public:lucide:home", "public:ph:house"],
    );

    const browsePh = await service.search({
      query: "",
      sourceId: "public",
      collection: "ph",
      limit: 10,
    });
    assert.equal(browsePh.total, 2);
    assert.deepEqual(
      browsePh.icons.map((icon) => icon.id),
      ["public:ph:house", "public:ph:star"],
    );

    removePublicLibrary(service.store, "ph");
    assert.equal(
      (await service.search({ query: "", sourceId: "public", collection: "ph" }))
        .total,
      0,
    );
  } finally {
    service.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("collections populates rich metadata on refresh and previewCollection batches, sanitizes, and caches previews", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-preview-"));
  let collectionRequests = 0;
  let previewRequests = 0;
  let online = true;
  const service = new IconService(
    directory,
    new MemorySecrets(),
    async (input) => {
      if (!online) throw new Error("offline");
      const url = new URL(String(input));
      if (url.pathname === "/collections") {
        collectionRequests++;
        return Response.json({
          ph: {
            name: "Phosphor",
            total: 9072,
            version: "2.1.0",
            author: { name: "Phosphor Icons", url: "https://phosphoricons.com" },
            license: { title: "MIT", spdx: "MIT", url: "https://mit-license.org" },
            category: "UI 24px",
            samples: ["house", "unsafe-icon", "star"],
            palette: false,
          },
          "no-samples": {
            name: "No Samples",
            total: 2,
            category: "Thematic",
          },
        });
      }
      if (url.pathname === "/ph.json") {
        previewRequests++;
        assert.equal(
          url.searchParams.get("icons"),
          "house,unsafe-icon,star",
        );
        return Response.json({
          prefix: "ph",
          width: 24,
          height: 24,
          icons: {
            house: { body: '<path fill="currentColor" d="M3 12l9-9 9 9"/>' },
            "unsafe-icon": { body: '<script>alert(1)</script><path d="M0 0"/>' },
            star: { body: '<circle cx="12" cy="12" r="8" fill="currentColor"/>' },
          },
        });
      }
      if (
        url.pathname === "/collection" &&
        url.searchParams.get("prefix") === "no-samples"
      ) {
        return Response.json({ uncategorized: ["beta", "alpha"] });
      }
      if (url.pathname === "/no-samples.json") {
        return Response.json({
          prefix: "no-samples",
          width: 24,
          height: 24,
          icons: {
            alpha: { body: '<rect x="4" y="4" width="16" height="16"/>' },
            beta: { body: '<circle cx="12" cy="12" r="6"/>' },
          },
        });
      }
      return new Response("not found", { status: 404 });
    },
  );
  try {
    // Seed a legacy v0.1.0 cache without samples; force refresh populates full metadata.
    service.store.saveSetting("collections", {
      time: Date.now(),
      items: [{ id: "ph", name: "Phosphor", total: 9072 }],
    });

    const cachedLegacy = await service.collections();
    assert.equal(collectionRequests, 0);
    assert.equal(cachedLegacy[0].samples, undefined);

    const list = await service.collections(true);
    assert.equal(collectionRequests, 1);
    const ph = list.find((item) => item.id === "ph");
    assert.equal(ph?.authorName, "Phosphor Icons");
    assert.equal(ph?.category, "UI 24px");
    assert.deepEqual(ph?.samples, ["house", "unsafe-icon", "star"]);
    assert.equal(ph?.palette, false);

    // Subsequent call hits cache without refetching.
    await service.collections();
    assert.equal(collectionRequests, 1);

    // Concurrent preview calls deduplicate into a single batch request, and unsafe SVGs are skipped.
    const [first, second] = await Promise.all([
      service.previewCollection("ph", 6),
      service.previewCollection("ph", 6),
    ]);
    assert.equal(previewRequests, 1);
    assert.deepEqual(
      first.icons.map((icon) => icon.name),
      ["house", "star"],
    );
    assert.deepEqual(second, first);
    assert.ok(first.icons.every((icon) => icon.svg.includes("<svg")));
    assert.ok(first.icons.every((icon) => !icon.svg.includes("<script")));

    // Cached in memory even when offline.
    online = false;
    const cached = await service.previewCollection("ph", 6);
    assert.equal(previewRequests, 1);
    assert.equal(cached.icons.length, 2);

    // Fallback to collectionIndex when samples are omitted.
    online = true;
    const fallback = await service.previewCollection("no-samples", 2);
    assert.deepEqual(
      fallback.icons.map((icon) => icon.name),
      ["alpha", "beta"],
    );

    // Offline uncached collection throws a clean Chinese error without trailing period.
    online = false;
    await assert.rejects(
      service.previewCollection("no-samples", 1),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /无法加载图标预览/);
        assert.doesNotMatch(error.message, /[。.]$/);
        return true;
      },
    );
  } finally {
    service.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("catalog filtering, sorting, active library resolution, and monograms work as expected", () => {
  const catalog: Collection[] = [
    {
      id: "legacy-old",
      name: "Legacy Old",
      total: 500,
      category: "Archive / Unmaintained",
      hidden: true,
    },
    {
      id: "zebra-icons",
      name: "Zebra Icons",
      total: 300,
      category: "UI 24px",
      authorName: "Zebra Team",
    },
    {
      id: "ph",
      name: "Phosphor",
      total: 9072,
      category: "UI 24px",
      authorName: "Phosphor Icons",
    },
    {
      id: "fluent-emoji",
      name: "Fluent Emoji",
      total: 3100,
      category: "Emoji",
      palette: true,
    },
  ];

  const defaultBrowse = filterAndSortPublicCatalog(catalog);
  assert.deepEqual(
    defaultBrowse.map((item) => item.id),
    ["ph", "fluent-emoji", "zebra-icons"],
  );

  // Status filter separates installed vs uninstalled collections (and keeps installed hidden items visible).
  const activeIds = new Set(["ph", "legacy-old"]);
  assert.deepEqual(
    publicCatalogStatusItems.map((item) => item.label),
    ["全部", "已安装", "未安装"],
  );
  assert.deepEqual(
    filterAndSortPublicCatalog(catalog, { status: "all", activeIds }).map(
      (item) => item.id,
    ),
    ["ph", "fluent-emoji", "zebra-icons", "legacy-old"],
  );
  assert.deepEqual(
    filterAndSortPublicCatalog(catalog, { status: "installed", activeIds }).map(
      (item) => item.id,
    ),
    ["ph", "legacy-old"],
  );
  assert.deepEqual(
    filterAndSortPublicCatalog(catalog, {
      status: "uninstalled",
      activeIds,
    }).map((item) => item.id),
    ["fluent-emoji", "zebra-icons"],
  );

  // Explicit search surfaces hidden collections and matches author/category labels.
  const searchHidden = filterAndSortPublicCatalog(catalog, { query: "legacy" });
  assert.deepEqual(
    searchHidden.map((item) => item.id),
    ["legacy-old"],
  );
  const searchChineseCategory = filterAndSortPublicCatalog(catalog, {
    query: "表情",
  });
  assert.deepEqual(
    searchChineseCategory.map((item) => item.id),
    ["fluent-emoji"],
  );

  assert.equal(formatPublicCategory("UI 24px"), "常用 UI（24px）");
  const categories = catalogCategoryItems(catalog);
  assert.equal(categories[0].value, "UI 24px");

  assert.equal(libraryMonogram("Material Symbols", "material-symbols", 2), "MS");
  assert.equal(libraryMonogram("Material Symbols", "material-symbols", 1), "M");
  assert.equal(libraryMonogram("Phosphor", "ph", 2), "PH");
});

test("new public library Chinese UI copy never ends with a full stop", async () => {
  for (const relativePath of [
    "src/renderer/PublicLibrarySettings.tsx",
    "src/renderer/public-catalog.ts",
    "src/core/public.ts",
  ]) {
    const content = await readFile(join(process.cwd(), relativePath), "utf8");
    const chineseLiterals = content.match(/["'`][^"'`\n]*[\u4e00-\u9fff][^"'`\n]*["'`]/g) ?? [];
    for (const literal of chineseLiterals) {
      const text = literal.slice(1, -1).trim();
      assert.doesNotMatch(
        text,
        /[。.]$/,
        `${relativePath} contains Chinese copy ending with a full stop: ${text}`,
      );
    }
  }
});

test("bundled public library marks cover every featured library, sanitize cleanly, and match provenance", async () => {
  const marksDir = join(process.cwd(), "src/renderer/library-marks");
  const provenance = JSON.parse(
    await readFile(join(marksDir, "provenance.json"), "utf8"),
  ) as Record<string, { url: string; sha256: string; usage: string }>;

  const files = (await readdir(marksDir)).filter((name) => name.endsWith(".svg"));
  assert.ok(files.length >= 40, "expected bundled marks for all featured libraries");

  const legacyUnnormalized = new Set([
    "eva.svg",
    "lucide.svg",
    "lucide-dark.svg",
    "material.svg",
    "mingcute.svg",
    "ri.svg",
    "tabler.svg",
    "uil.svg",
  ]);

  for (const file of files) {
    const key = file.replace(/\.svg$/, "");
    const raw = await readFile(join(marksDir, file), "utf8");
    assert.ok(provenance[key], `missing provenance entry for ${file}`);
    const digest = createHash("sha256").update(raw).digest("hex");
    assert.equal(
      digest,
      provenance[key].sha256,
      `sha256 mismatch in provenance.json for ${file}`,
    );
    if (!legacyUnnormalized.has(file)) {
      const cleaned = sanitizeSvg(raw);
      assert.ok(cleaned.includes("<svg"), `${file} failed SVG sanitization`);
      assert.match(
        raw,
        /viewBox="0 0 16 16"/,
        `${file} should be normalized to a 16x16 viewBox`,
      );
    }
  }

  const catalogSource = await readFile(
    join(process.cwd(), "src/renderer/public-catalog.ts"),
    "utf8",
  );
  const featuredBlock = catalogSource.match(
    /const featuredPublicOrder = \[([\s\S]*?)\] as const;/,
  );
  assert.ok(featuredBlock, "featuredPublicOrder declaration should exist");
  const featuredIds = [...featuredBlock[1].matchAll(/"([a-z0-9-]+)"/g)].map(
    (match) => match[1],
  );
  const marksSource = await readFile(
    join(process.cwd(), "src/renderer/library-marks.ts"),
    "utf8",
  );
  for (const id of featuredIds) {
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(
      marksSource,
      new RegExp(`(?:"${escaped}"|\\b${escaped})\\s*:`),
      `featured library "${id}" is missing a brand mark mapping in library-marks.ts`,
    );
  }
});
