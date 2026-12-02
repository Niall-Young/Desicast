import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { IconService } from "../src/core/service";
import { MemorySecrets } from "../src/core/secrets";
import { VisionModel } from "../src/core/model";
import { publicSearchCollections } from "../src/core/search-scope";
import type { Icon } from "../src/core/types";

const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>';
const publicIcon = (collection: string): Icon => ({
  id: `public:${collection}:search`,
  name: "search",
  collection,
  sourceId: "public",
  svg,
  sourceUrl: "https://example.com/icons",
});

test("Global retrieval scopes network requests and rejects unrelated results before preview download", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-scope-"));
  const requests: URL[] = [];
  const service = new IconService(
    directory,
    new MemorySecrets(),
    async (input) => {
      const url = new URL(String(input));
      requests.push(url);
      if (url.pathname === "/search") {
        assert.equal(
          url.searchParams.get("prefixes"),
          publicSearchCollections.join(","),
        );
        return Response.json({
          icons: [
            "coolicons:search",
            "material-symbols:search",
            "solar:search",
            "ri:search",
            "lucide:search",
          ],
          total: 5,
        });
      }
      if (url.pathname === "/collections")
        return Response.json({ lucide: { name: "Lucide", total: 1 } });
      if (url.pathname.endsWith(".svg")) return new Response(svg);
      return new Response("unavailable", { status: 404 });
    },
  );
  try {
    const result = await service.search({ query: "搜索", limit: 1 });
    assert.deepEqual(
      result.icons.map((icon) => icon.id),
      ["public:lucide:search"],
    );
    assert.equal(result.total, 1);
    assert.ok(
      requests.every(
        (url) => !/coolicons|material-symbols|solar|\/ri\//.test(url.pathname),
      ),
    );
  } finally {
    service.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("Offline keyword and vision search exclude foreign cache and hidden libraries; only vision requires opt-in", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-scope-"));
  const service = new IconService(directory, new MemorySecrets(), async () => {
    throw new Error("offline");
  });
  try {
    for (const [id, allowVision] of [
      ["enabled", true],
      ["disabled", false],
      ["hidden", true],
    ] as const) {
      service.store.saveSource({
        id,
        name: id,
        kind: "repository",
        allowVision,
        iconCount: 0,
      });
      service.store.cache([
        { ...publicIcon("Team"), id: `${id}:search`, sourceId: id },
      ]);
    }
    service.store.saveSetting("library-preferences", {
      hidden: { hidden: true },
      eva: { hidden: true },
    });
    service.store.cache(
      [
        ...publicSearchCollections,
        "coolicons",
        "material-symbols",
        "solar",
        "ri",
      ].map(publicIcon),
    );
    const keyword = await service.search({ query: "search" });
    assert.deepEqual(
      new Set(keyword.icons.map((icon) => icon.id)),
      new Set([
        "enabled:search",
        "disabled:search",
        ...publicSearchCollections
          .filter((id) => id !== "eva")
          .map((id) => `public:${id}:search`),
      ]),
    );
    assert.equal(
      (
        await service.search({
          query: "search",
          sourceId: "public",
          collection: "solar",
        })
      ).total,
      0,
    );
    await service.saveSettings({
      theme: "system",
      model: {
        baseUrl: "https://model.example/v1",
        model: "fixture",
        consent: true,
      },
    });
    t.mock.method(VisionModel.prototype, "describe", async () => ({
      keywords: ["search"],
      shape: "circle",
      style: "outline",
    }));
    t.mock.method(
      VisionModel.prototype,
      "rank",
      async (_image: string, candidates: Icon[]) => {
        assert.ok(
          candidates.every(
            (icon) =>
              icon.sourceId === "enabled" ||
              (icon.sourceId === "public" &&
                publicSearchCollections.some((id) => id === icon.collection) &&
                icon.collection !== "eva"),
          ),
        );
        return candidates;
      },
    );
    const dataUrl = "data:image/png;base64,aGVsbG8=";
    const visual = await service.vision({ dataUrl });
    assert.equal(visual.icons.length, 6);
    service.store.saveSource({
      ...service.store.source("public")!,
      allowVision: false,
    });
    assert.deepEqual(
      (await service.vision({ dataUrl })).icons.map((icon) => icon.id),
      ["enabled:search"],
    );
    await assert.rejects(
      service.vision({ dataUrl, sourceId: "disabled" }),
      /禁用/,
    );
  } finally {
    service.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("All-icons browse aggregates custom and visible system catalogs with accurate totals and pagination", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-all-icons-"));
  const catalogs: Record<string, string[]> = {
    lucide: ["alpha", "beta"],
    tabler: ["gamma", "delta"],
    uil: ["epsilon"],
    mingcute: ["zeta"],
    ic: ["eta"],
    eva: ["hidden-a", "hidden-b"],
  };
  const requests: URL[] = [];
  const service = new IconService(
    directory,
    new MemorySecrets(),
    async (input) => {
      const url = new URL(String(input));
      requests.push(url);
      if (url.pathname === "/collections")
        return Response.json(
          Object.fromEntries(
            Object.entries(catalogs).map(([id, names]) => [
              id,
              { name: id, total: names.length },
            ]),
          ),
        );
      if (url.pathname === "/collection") {
        const prefix = url.searchParams.get("prefix") ?? "";
        const names = catalogs[prefix];
        if (!names) return new Response("not found", { status: 404 });
        return Response.json({ uncategorized: names });
      }
      if (url.pathname === "/search") {
        return Response.json({
          icons: ["lucide:alpha", "tabler:gamma"],
          total: 100,
        });
      }
      if (url.pathname.endsWith(".svg")) return new Response(svg);
      return new Response("unavailable", { status: 404 });
    },
  );
  try {
    service.store.saveSource({
      id: "team",
      name: "Team",
      kind: "repository",
      allowVision: true,
      iconCount: 0,
    });
    service.store.cache(
      Array.from({ length: 5 }, (_, index) => ({
        id: `team:icon-${index}`,
        name: `icon-${index}`,
        collection: "Team",
        sourceId: "team",
        svg,
        sourceUrl: "https://example.com/team",
      })),
    );
    service.store.saveSetting("library-preferences", {
      eva: { hidden: true },
    });

    const page1 = await service.search({ query: "", limit: 3, offset: 0 });
    assert.equal(page1.total, 12);
    assert.deepEqual(
      page1.icons.map((icon) => icon.id),
      ["team:icon-0", "team:icon-1", "team:icon-2"],
    );
    assert.ok(
      requests.every(
        (url) => !url.pathname.endsWith(".svg") && !url.pathname.endsWith(".json"),
      ),
    );
    assert.ok(
      requests.every((url) => url.searchParams.get("prefix") !== "eva"),
    );

    const page2 = await service.search({ query: "", limit: 3, offset: 3 });
    assert.equal(page2.total, 12);
    assert.deepEqual(
      page2.icons.map((icon) => icon.id),
      ["team:icon-3", "team:icon-4", "public:lucide:alpha"],
    );

    const page3 = await service.search({ query: "", limit: 3, offset: 6 });
    assert.equal(page3.total, 12);
    assert.deepEqual(
      page3.icons.map((icon) => icon.id),
      ["public:lucide:beta", "public:tabler:delta", "public:tabler:gamma"],
    );

    const page4 = await service.search({ query: "", limit: 3, offset: 9 });
    assert.equal(page4.total, 12);
    assert.deepEqual(
      page4.icons.map((icon) => icon.id),
      ["public:uil:epsilon", "public:mingcute:zeta", "public:ic:eta"],
    );

    const beforeKeywordCount = requests.length;
    const keywordPage1 = await service.search({
      query: "icon",
      limit: 3,
      offset: 0,
    });
    assert.equal(keywordPage1.total, 105);
    assert.deepEqual(
      keywordPage1.icons.map((icon) => icon.id),
      ["team:icon-0", "team:icon-1", "team:icon-2"],
    );
    assert.ok(
      requests
        .slice(beforeKeywordCount)
        .every(
          (url) =>
            !url.pathname.endsWith(".svg") && !url.pathname.endsWith(".json"),
        ),
    );
  } finally {
    service.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("All-icons browse tolerates partial system catalog failures with a warning", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-partial-all-"));
  const service = new IconService(
    directory,
    new MemorySecrets(),
    async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/collections")
        return Response.json({
          lucide: { name: "Lucide", total: 1 },
          tabler: { name: "Tabler", total: 1 },
          uil: { name: "Unicons", total: 1 },
          mingcute: { name: "MingCute", total: 1 },
          ic: { name: "Google Material", total: 1 },
          eva: { name: "Eva", total: 1 },
        });
      if (url.pathname === "/collection") {
        const prefix = url.searchParams.get("prefix") ?? "";
        if (prefix === "tabler") return new Response("error", { status: 500 });
        return Response.json({ uncategorized: [`${prefix}-icon`] });
      }
      if (url.pathname.endsWith(".svg")) return new Response(svg);
      return new Response("unavailable", { status: 404 });
    },
  );
  try {
    const result = await service.search({ query: "", limit: 10, offset: 0 });
    assert.equal(result.total, 5);
    assert.deepEqual(
      result.icons.map((icon) => icon.id),
      [
        "public:lucide:lucide-icon",
        "public:uil:uil-icon",
        "public:mingcute:mingcute-icon",
        "public:ic:ic-icon",
        "public:eva:eva-icon",
      ],
    );
    assert.ok(result.warning);
    assert.doesNotMatch(result.warning, /[。.]$/);
  } finally {
    service.close();
    await rm(directory, { recursive: true, force: true });
  }
});
