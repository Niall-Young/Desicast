import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { readMcpConnections, trackMcpConnection } from "../src/mcp/connections";

test("MCP connection tracking is a no-op and never writes heartbeat files to disk", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-no-heartbeat-"));
  const stop = trackMcpConnection(directory, { name: "Codex", version: "1" });
  try {
    assert.deepEqual(readMcpConnections(directory), []);
    assert.equal(existsSync(join(directory, "mcp-connections")), false);
  } finally {
    stop();
    await rm(directory, { recursive: true, force: true });
  }
});

test("optional stdio MCP server connects cleanly without creating heartbeat files", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-stdio-no-poll-"));
  const client = new Client({ name: "Codex", version: "test" });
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
    assert.ok(tools.length >= 5);
    assert.equal(existsSync(join(directory, "mcp-connections")), false);
  } finally {
    await client.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("optional stdio MCP server supports --idle-timeout auto-exit", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-mcp-idle-"));
  try {
    const child = spawn(
      process.execPath,
      [
        "--import",
        "tsx",
        resolve("src/mcp/server.ts"),
        "--data-dir",
        directory,
        "--idle-timeout",
        "1",
      ],
      {
        env: { ...process.env, DESICAST_TEST_MODE: "1" },
        stdio: ["pipe", "pipe", "pipe"],
      },
    );
    const exitCode = await new Promise<number | null>((resolveExit, reject) => {
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        reject(new Error("MCP server did not exit on idle timeout"));
      }, 6000);
      child.on("exit", (code) => {
        clearTimeout(timer);
        resolveExit(code);
      });
    });
    assert.equal(exitCode, 0);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
