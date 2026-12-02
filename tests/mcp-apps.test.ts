import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { Store } from "../src/core/store";
import { APP_RESOURCE_MIME_TYPE, APP_RESOURCE_URI } from "../src/mcp/app-ui";
import type { Icon, Source } from "../src/core/types";

const sampleSvg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 12h16M12 4v16" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

test("MCP server exposes MCP Apps UI resource, PNG contact sheet preview, and management tools", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-mcp-apps-"));
  const store = new Store(directory);
  const source: Source = {
    id: "repo-app-test",
    kind: "repository",
    name: "App Test Kit",
    url: "https://github.com/example/app-test-kit",
    branch: "main",
    directories: ["icons"],
    access: "public",
    allowVision: true,
    iconCount: 1,
    commit: "1234567890",
    syncedAt: new Date().toISOString(),
  };
  const icon: Icon = {
    id: "repo-app-test:icons/plus.svg",
    name: "plus",
    sourceId: "repo-app-test",
    collection: "App Test Kit",
    svg: sampleSvg,
    sourceUrl: "https://github.com/example/app-test-kit",
    commit: "1234567890",
    path: "icons/plus.svg",
  };
  store.replace(source, [icon]);
  store.close();

  const client = new Client({ name: "desicast-desktop-check", version: "1.0.0" });
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [
          "--import",
          "tsx",
          resolve("src/mcp/server.ts"),
          "--data-dir",
          directory,
        ],
        env: { ...process.env, DESICAST_TEST_MODE: "1" },
        stderr: "pipe",
      }),
    );

    const { tools } = await client.listTools();
    const toolNames = new Set(tools.map((t) => t.name));
    for (const expected of [
      "list_sources",
      "search_icons",
      "browse_icons",
      "preview_icons",
      "get_icon",
      "sync_repository",
      "search_icons_by_image",
      "list_public_libraries",
      "add_public_library",
      "remove_public_library",
      "add_repository",
      "remove_repository",
    ]) {
      assert.ok(toolNames.has(expected), `missing tool ${expected}`);
    }

    for (const uiToolName of ["search_icons", "browse_icons", "preview_icons", "get_icon"]) {
      const tool = tools.find((t) => t.name === uiToolName) as {
        _meta?: { ui?: { resourceUri?: string }; "openai/outputTemplate"?: string };
      };
      assert.equal(tool._meta?.ui?.resourceUri, APP_RESOURCE_URI);
      assert.equal(tool._meta?.["openai/outputTemplate"], APP_RESOURCE_URI);
    }

    // Verify MCP Apps UI resource
    const { resources } = await client.listResources();
    const uiRes = resources.find((r) => r.uri === APP_RESOURCE_URI);
    assert.ok(uiRes);
    assert.equal(uiRes.mimeType, APP_RESOURCE_MIME_TYPE);

    const readRes = await client.readResource({ uri: APP_RESOURCE_URI });
    const htmlContent = readRes.contents[0];
    assert.ok("text" in htmlContent);
    assert.equal(htmlContent.mimeType, APP_RESOURCE_MIME_TYPE);
    assert.match(htmlContent.text, /ui\/initialize/);
    assert.match(htmlContent.text, /tools\/call/);
    assert.match(htmlContent.text, /ui\/message/);

    // preview_icons returns JSON summary + PNG image + structuredContent
    const previewRes = await client.callTool({
      name: "preview_icons",
      arguments: { sourceId: "repo-app-test", query: "plus", theme: "dark" },
    });
    assert.notEqual(previewRes.isError, true);
    const content = previewRes.content as Array<{
      type: string;
      text?: string;
      data?: string;
      mimeType?: string;
    }>;
    const textPart = content.find((c) => c.type === "text");
    const imagePart = content.find((c) => c.type === "image");
    assert.ok(textPart?.text);
    assert.ok(imagePart?.data);
    assert.equal(imagePart.mimeType, "image/png");
    const pngBuffer = Buffer.from(imagePart.data, "base64");
    assert.deepEqual(
      Array.from(pngBuffer.subarray(0, 4)),
      [0x89, 0x50, 0x4e, 0x47],
    );
    const structured = previewRes.structuredContent as {
      icons?: Array<{ id: string; svg?: string }>;
    };
    assert.equal(structured.icons?.[0]?.id, "repo-app-test:icons/plus.svg");
    assert.match(structured.icons?.[0]?.svg ?? "", /<svg/);

    // browse_icons returns structuredContent with sanitized SVG
    const browseRes = await client.callTool({
      name: "browse_icons",
      arguments: { sourceId: "repo-app-test", query: "plus" },
    });
    assert.notEqual(browseRes.isError, true);
    const browseStructured = browseRes.structuredContent as {
      icons?: Array<{ id: string; svg: string }>;
    };
    assert.equal(browseStructured.icons?.[0]?.id, "repo-app-test:icons/plus.svg");

    // add_public_library + remove_public_library
    const addedLib = await client.callTool({
      name: "add_public_library",
      arguments: { id: "heroicons" },
    });
    assert.notEqual(addedLib.isError, true);
    assert.ok(
      JSON.parse((addedLib.content as [{ text: string }])[0].text).activeLibraries.includes(
        "heroicons",
      ),
    );
    const removedLib = await client.callTool({
      name: "remove_public_library",
      arguments: { id: "heroicons" },
    });
    assert.notEqual(removedLib.isError, true);
    assert.ok(
      !JSON.parse(
        (removedLib.content as [{ text: string }])[0].text,
      ).activeLibraries.includes("heroicons"),
    );

    // add_repository (no sync) + remove_repository
    const addedRepo = await client.callTool({
      name: "add_repository",
      arguments: {
        name: "MCP Repo",
        url: "https://github.com/example/mcp-repo",
        branch: "main",
        directories: ["svg"],
        access: "public",
        sync: false,
      },
    });
    assert.notEqual(addedRepo.isError, true);
    const repoId = JSON.parse((addedRepo.content as [{ text: string }])[0].text)
      .source.id;
    const removedRepo = await client.callTool({
      name: "remove_repository",
      arguments: { sourceId: repoId },
    });
    assert.notEqual(removedRepo.isError, true);
  } finally {
    await client.close();
    await rm(directory, { recursive: true, force: true });
  }
});
