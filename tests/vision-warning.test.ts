import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { IconService } from "../src/core/service";
import { MemorySecrets } from "../src/core/secrets";
import { VisionModel } from "../src/core/model";
import { PublicLibrary } from "../src/core/public";
import { Store } from "../src/core/store";
import type { Icon } from "../src/core/types";

const icon: Icon = {
  id: "public:lucide:search",
  name: "search",
  collection: "lucide",
  sourceId: "public",
  svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>',
  sourceUrl: "https://example.com/icons",
};

test("Visual retrieval distinguishes partial failures, cached fallback and no candidates", async (t) => {
  for (const mode of ["success", "partial", "offline", "empty"] as const) {
    await t.test(mode, async (t) => {
      const directory = await mkdtemp(join(tmpdir(), "desicast-warning-"));
      const service = new IconService(directory, new MemorySecrets());
      try {
        if (mode !== "empty") service.store.cache([icon]);
        await service.saveSettings({
          theme: "system",
          model: {
            baseUrl: "https://model.example/v1",
            model: "fixture",
            consent: true,
          },
        });
        t.mock.method(VisionModel.prototype, "describe", async () => ({
          keywords: ["search", "circle"],
          shape: "circle",
          style: "outline",
        }));
        t.mock.method(
          VisionModel.prototype,
          "rank",
          async (_image: string, candidates: Icon[]) => candidates,
        );
        t.mock.method(
          service.publicLibrary,
          "search",
          async (query: string) => {
            if (
              mode === "offline" ||
              mode === "empty" ||
              (mode === "partial" && query === "circle")
            )
              throw new Error("request failed");
            return { icons: [icon], total: 1 };
          },
        );
        const result = await service.vision({
          dataUrl: "data:image/png;base64,aGVsbG8=",
        });
        if (mode === "success") assert.equal(result.warning, undefined);
        if (mode === "partial") {
          assert.equal(result.icons.length, 1);
          assert.equal(result.warning, "部分公共图库检索失败，结果可能不完整");
        }
        if (mode === "offline") {
          assert.equal(result.icons.length, 1);
          assert.equal(
            result.warning,
            "公共图库检索失败，当前仅使用本地缓存候选",
          );
        }
        if (mode === "empty") {
          assert.equal(result.icons.length, 0);
          assert.match(result.warning!, /未获取到候选图标/);
          assert.doesNotMatch(result.warning!, /本地缓存/);
          assert.equal(
            (await service.search({ query: "search" })).warning,
            "公共图库检索失败，暂时无法获取结果",
          );
        }
      } finally {
        service.close();
        await rm(directory, { recursive: true, force: true });
      }
    });
  }
});

test("PublicLibrary fails over to Iconify backup mirrors on transient errors", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-failover-"));
  const store = new Store(directory);
  const requests: string[] = [];
  const library = new PublicLibrary(store, (async (url) => {
    const address = String(url);
    requests.push(address);
    if (address.startsWith("https://api.iconify.design/search?"))
      return new Response("rate limited", { status: 429 });
    if (address.startsWith("https://api.simplesvg.com/search?"))
      throw new Error("connection reset");
    if (address.startsWith("https://api.unisvg.com/search?"))
      return Response.json({ icons: ["lucide:search"], total: 1 });
    if (address.endsWith("/collections"))
      return Response.json({
        lucide: { name: "Lucide", total: 100, license: { spdx: "ISC" } },
      });
    if (address.endsWith("/last-modified"))
      return Response.json({ lastModified: { lucide: 1 } });
    return new Response(icon.svg, { status: 200 });
  }) as typeof fetch);
  try {
    const result = await library.search("clip", "lucide", 12, 0);
    assert.equal(result.icons.length, 1);
    assert.equal(result.icons[0].id, "public:lucide:search");
    assert.deepEqual(
      requests.filter((url) => url.includes("/search?")).map((url) => new URL(url).origin),
      [
        "https://api.iconify.design",
        "https://api.simplesvg.com",
        "https://api.unisvg.com",
      ],
    );
  } finally {
    store.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("PublicLibrary does not retry non-retryable 4xx search errors", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-noretry-"));
  const store = new Store(directory);
  let attempts = 0;
  const library = new PublicLibrary(store, (async () => {
    attempts++;
    return new Response("bad request", { status: 400 });
  }) as typeof fetch);
  try {
    await assert.rejects(
      library.search("clip", "lucide", 12, 0),
      /HTTP 400/,
    );
    assert.equal(attempts, 1);
  } finally {
    store.close();
    await rm(directory, { recursive: true, force: true });
  }
});
