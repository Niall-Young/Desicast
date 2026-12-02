import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:https";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { IconService } from "../src/core/service";
import {
  browseRepository,
  gitProxyEnv,
  parseMacOsProxy,
} from "../src/core/repository-access";
import {
  buildGitSyncFallbackAttempts,
  classifyGitSyncError,
  formatGitSyncDiagnostic,
  isRetryableNetworkError,
} from "../src/core/repositories";
import { MemorySecrets } from "../src/core/secrets";
const exec = promisify(execFile);
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>';

test("Authenticated HTTPS Git sync works without interactive prompts and atomically applies add/change/delete", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-https-"));
  const seed = join(directory, "seed"),
    repositories = join(directory, "repositories"),
    bare = join(repositories, "icons.git"),
    cert = join(directory, "cert.pem"),
    key = join(directory, "key.pem");
  const previousCA = process.env.GIT_SSL_CAINFO;
  const previousGlobal = process.env.GIT_CONFIG_GLOBAL;
  let rejectCredentials = false;
  const service = new IconService(join(directory, "data"), new MemorySecrets());
  const server = createServer({});
  try {
    await mkdir(join(seed, "icons"), { recursive: true });
    await mkdir(repositories);
    await exec("openssl", [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      key,
      "-out",
      cert,
      "-days",
      "1",
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=DNS:localhost,IP:127.0.0.1",
    ]);
    await exec("git", ["init", "-b", "main", seed]);
    await writeFile(join(seed, "icons/search.svg"), svg);
    await writeFile(join(seed, "icons/old.svg"), svg);
    const commit = async (message: string) => {
      await exec("git", ["-C", seed, "add", "icons"]);
      await exec("git", [
        "-C",
        seed,
        "-c",
        "user.name=DesiCast fixture",
        "-c",
        "user.email=fixture@desicast.invalid",
        "commit",
        "-m",
        message,
      ]);
    };
    await commit("initial fixture");
    await exec("git", ["clone", "--bare", seed, bare]);
    const backend = join(
      (await exec("git", ["--exec-path"])).stdout.trim(),
      "git-http-backend",
    );
    server.setSecureContext({
      key: await readFile(key),
      cert: await readFile(cert),
    });
    server.on("request", (request, response) => {
      if (
        rejectCredentials ||
        request.headers.authorization !==
          `Basic ${Buffer.from("oauth2:fixture-token").toString("base64")}`
      ) {
        response.writeHead(401, {
          "WWW-Authenticate": 'Basic realm="DesiCast fixture"',
        });
        response.end();
        return;
      }
      const url = new URL(request.url!, "https://localhost");
      const child = execFile(
        backend,
        {
          env: {
            ...process.env,
            GIT_PROJECT_ROOT: repositories,
            GIT_HTTP_EXPORT_ALL: "1",
            PATH_INFO: url.pathname,
            QUERY_STRING: url.search.slice(1),
            REQUEST_METHOD: request.method!,
            CONTENT_TYPE: request.headers["content-type"] ?? "",
            CONTENT_LENGTH: request.headers["content-length"] ?? "",
            REMOTE_USER: "fixture",
            HTTP_GIT_PROTOCOL:
              (request.headers["git-protocol"] as string) ?? "",
          },
          encoding: "buffer",
          maxBuffer: 5 * 1024 * 1024,
        },
        (error, output) => {
          if (error) {
            response.writeHead(500);
            response.end();
            return;
          }
          const boundary = output.indexOf("\r\n\r\n"),
            headers = output.subarray(0, boundary).toString().split("\r\n");
          for (const header of headers) {
            const colon = header.indexOf(":");
            if (colon < 0) continue;
            const name = header.slice(0, colon),
              value = header.slice(colon + 1).trim();
            if (name === "Status")
              response.statusCode = Number(value.split(" ")[0]);
            else response.setHeader(name, value);
          }
          response.end(output.subarray(boundary + 4));
        },
      );
      request.pipe(child.stdin!);
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    process.env.GIT_SSL_CAINFO = cert;
    const address = server.address() as { port: number };
    const source = await service.addRepository({
      name: "Private team",
      url: `https://127.0.0.1:${address.port}/icons.git`,
      branch: "main",
      directories: ["icons"],
      token: "fixture-token",
      allowVision: false,
    });
    const metadata = await browseRepository(source.url!, undefined, {
      username: "oauth2",
      password: "fixture-token",
      method: "fixture",
    });
    assert.deepEqual(metadata.branches, ["main"]);
    assert.equal(metadata.branch, "main");
    assert.deepEqual(metadata.directories, ["icons"]);
    assert.equal(JSON.stringify(metadata).includes("fixture-token"), false);
    await assert.rejects(
      browseRepository(source.url!, "missing", {
        username: "oauth2",
        password: "fixture-token",
        method: "fixture",
      }),
    );
    const first = await service.sync(source.id);
    assert.equal(first.iconCount, 2);
    assert.equal(first.changes, undefined);
    assert.ok(first.commit);
    await rm(join(seed, "icons/old.svg"));
    await writeFile(
      join(seed, "icons/search.svg"),
      svg.replace('r="8"', 'r="6"'),
    );
    await writeFile(join(seed, "icons/new.svg"), svg);
    await commit("updated fixture");
    await exec("git", ["-C", seed, "push", bare, "main"]);
    const second = await service.sync(source.id);
    assert.notEqual(second.commit, first.commit);
    assert.equal(second.iconCount, 2);
    assert.deepEqual(
      second.changes && {
        added: second.changes.added,
        updated: second.changes.updated,
        removed: second.changes.removed,
      },
      { added: 1, updated: 1, removed: 1 },
    );
    assert.equal(service.store.icon(`${source.id}:icons/old.svg`), undefined);
    assert.match(
      service.store.icon(`${source.id}:icons/search.svg`)!.svg,
      /r="6"/,
    );
    assert.ok(service.store.icon(`${source.id}:icons/new.svg`));
    const helper = join(directory, "local-credentials.sh");
    await writeFile(
      helper,
      '#!/bin/sh\n[ "$1" = get ] || exit 0\nprintf "username=oauth2\\npassword=fixture-token\\n"\n',
      { mode: 0o700 },
    );
    const config = join(directory, "gitconfig");
    await writeFile(config, `[credential]\n\thelper = ${helper}\n`);
    process.env.GIT_CONFIG_GLOBAL = config;
    const localMetadata = await browseRepository(source.url!);
    assert.equal(localMetadata.authorization, "本机 Git 凭据");
    const localSource = await service.addRepository({
      name: "Local authorization",
      url: source.url!,
      branch: "main",
      directories: ["icons"],
      allowVision: false,
    });
    assert.equal((await service.sync(localSource.id)).iconCount, 2);
    assert.equal(
      JSON.stringify(service.store.sources()).includes("fixture-token"),
      false,
    );
    rejectCredentials = true;
    await assert.rejects(service.sync(source.id));
    assert.equal(service.store.source(source.id)?.commit, second.commit);
    assert.equal(service.store.local("", source.id).length, 2);
  } finally {
    service.close();
    if (previousGlobal === undefined) delete process.env.GIT_CONFIG_GLOBAL;
    else process.env.GIT_CONFIG_GLOBAL = previousGlobal;
    if (previousCA === undefined) delete process.env.GIT_SSL_CAINFO;
    else process.env.GIT_SSL_CAINFO = previousCA;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(directory, { recursive: true, force: true });
  }
});

test("parseMacOsProxy extracts HTTPS, HTTP, or SOCKS system proxy and exceptions", () => {
  const httpsAndSocks = parseMacOsProxy(`
<dictionary> {
  ExceptionsList : <array> {
    0 : 127.0.0.1
    1 : localhost
    2 : *.local
    3 : <local>
  }
  HTTPEnable : 1
  HTTPPort : 7897
  HTTPProxy : 127.0.0.1
  HTTPSEnable : 1
  HTTPSPort : 7897
  HTTPSProxy : 127.0.0.1
  SOCKSEnable : 1
  SOCKSPort : 7897
  SOCKSProxy : 127.0.0.1
}
`);
  assert.equal(httpsAndSocks.proxy, "http://127.0.0.1:7897");
  assert.equal(httpsAndSocks.noProxy, "localhost,127.0.0.1,::1,.local");

  const socksOnly = parseMacOsProxy(`
<dictionary> {
  HTTPSEnable : 0
  HTTPEnable : 0
  SOCKSEnable : 1
  SOCKSPort : 1080
  SOCKSProxy : ::1
}
`);
  assert.equal(socksOnly.proxy, "socks5h://[::1]:1080");
  assert.equal(socksOnly.noProxy, "localhost,127.0.0.1,::1");

  const disabled = parseMacOsProxy(`
<dictionary> {
  HTTPSEnable : 0
  HTTPEnable : 0
  SOCKSEnable : 0
}
`);
  assert.deepEqual(disabled, {});
});

test("gitProxyEnv skips loopback hosts and preserves explicit proxy environment", async () => {
  assert.deepEqual(
    await gitProxyEnv("https://127.0.0.1:8443/icons.git", {}),
    {},
  );
  assert.deepEqual(
    await gitProxyEnv("https://github.com/org/repo.git", {
      HTTPS_PROXY: "http://127.0.0.1:9999",
    }),
    {},
  );
});

test("Partial clone sparse-checkout syncs only selected SVGs and validates directories", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desicast-partial-https-"));
  const seed = join(directory, "seed"),
    repositories = join(directory, "repositories"),
    bare = join(repositories, "icons.git"),
    cert = join(directory, "cert.pem"),
    key = join(directory, "key.pem");
  const previousCA = process.env.GIT_SSL_CAINFO;
  const service = new IconService(join(directory, "data"), new MemorySecrets());
  const server = createServer({});
  try {
    await mkdir(join(seed, "icons/nested"), { recursive: true });
    await mkdir(join(seed, "other"), { recursive: true });
    await mkdir(join(seed, "docs"), { recursive: true });
    await mkdir(repositories);
    await exec("openssl", [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      key,
      "-out",
      cert,
      "-days",
      "1",
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=DNS:localhost,IP:127.0.0.1",
    ]);
    await exec("git", ["init", "-b", "main", seed]);
    await writeFile(join(seed, "icons/nested/star icon.svg"), svg);
    await writeFile(join(seed, "other/unused.svg"), svg);
    await writeFile(join(seed, "docs/readme.md"), "# docs\n");
    await writeFile(join(seed, "large.bin"), Buffer.alloc(1_500_000, 7));
    await exec("git", ["-C", seed, "add", "."]);
    await exec("git", [
      "-C",
      seed,
      "-c",
      "user.name=DesiCast fixture",
      "-c",
      "user.email=fixture@desicast.invalid",
      "commit",
      "-m",
      "initial partial fixture",
    ]);
    await exec("git", ["clone", "--bare", seed, bare]);
    await exec("git", [
      "-C",
      bare,
      "config",
      "uploadpack.allowFilter",
      "true",
    ]);
    await exec("git", [
      "-C",
      bare,
      "config",
      "uploadpack.allowAnySHA1InWant",
      "true",
    ]);
    const backend = join(
      (await exec("git", ["--exec-path"])).stdout.trim(),
      "git-http-backend",
    );
    server.setSecureContext({
      key: await readFile(key),
      cert: await readFile(cert),
    });
    server.on("request", (request, response) => {
      const url = new URL(request.url!, "https://localhost");
      const child = execFile(
        backend,
        {
          env: {
            ...process.env,
            GIT_PROJECT_ROOT: repositories,
            GIT_HTTP_EXPORT_ALL: "1",
            PATH_INFO: url.pathname,
            QUERY_STRING: url.search.slice(1),
            REQUEST_METHOD: request.method!,
            CONTENT_TYPE: request.headers["content-type"] ?? "",
            CONTENT_LENGTH: request.headers["content-length"] ?? "",
            HTTP_GIT_PROTOCOL:
              (request.headers["git-protocol"] as string) ?? "",
          },
          encoding: "buffer",
          maxBuffer: 10 * 1024 * 1024,
        },
        (error, output) => {
          if (error) {
            response.writeHead(500);
            response.end();
            return;
          }
          const boundary = output.indexOf("\r\n\r\n"),
            headers = output.subarray(0, boundary).toString().split("\r\n");
          for (const header of headers) {
            const colon = header.indexOf(":");
            if (colon < 0) continue;
            const name = header.slice(0, colon),
              value = header.slice(colon + 1).trim();
            if (name === "Status")
              response.statusCode = Number(value.split(" ")[0]);
            else response.setHeader(name, value);
          }
          response.end(output.subarray(boundary + 4));
        },
      );
      request.pipe(child.stdin!);
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    process.env.GIT_SSL_CAINFO = cert;
    const address = server.address() as { port: number };
    const repoUrl = `https://127.0.0.1:${address.port}/icons.git`;

    const selected = await service.addRepository({
      name: "Partial icons",
      url: repoUrl,
      branch: "main",
      directories: ["icons"],
      access: "public",
      allowVision: false,
    });
    const synced = await service.sync(selected.id);
    assert.equal(synced.iconCount, 1);
    assert.equal(synced.error, undefined);
    assert.ok(service.store.icon(`${selected.id}:icons/nested/star icon.svg`));
    assert.equal(service.store.icon(`${selected.id}:other/unused.svg`), undefined);

    const emptySvgDir = await service.addRepository({
      name: "Docs only",
      url: repoUrl,
      branch: "main",
      directories: ["docs"],
      access: "public",
      allowVision: false,
    });
    const syncedDocs = await service.sync(emptySvgDir.id);
    assert.equal(syncedDocs.iconCount, 0);
    assert.equal(syncedDocs.error, undefined);

    await service.updateRepository(selected.id, {
      name: "Partial icons",
      url: repoUrl,
      branch: "main",
      directories: ["missing"],
      access: "public",
      allowVision: false,
    });
    await assert.rejects(
      service.sync(selected.id),
      /未找到指定目录：missing/,
    );
    assert.equal(service.store.local("", selected.id).length, 1);
  } finally {
    service.close();
    if (previousCA === undefined) delete process.env.GIT_SSL_CAINFO;
    else process.env.GIT_SSL_CAINFO = previousCA;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(directory, { recursive: true, force: true });
  }
});

test("classifyGitSyncError returns specific Chinese messages without trailing periods", () => {
  const cases: Array<[unknown, string, RegExp]> = [
    [{ code: "ENOENT" }, "main", /未检测到 Git/],
    [
      { code: "ERR_CHILD_PROCESS_STDIO_MAXBUFFER", killed: true },
      "main",
      /仓库文件列表过大/,
    ],
    [{ killed: true }, "main", /超时/],
    [
      {
        stderr:
          "fatal: unable to access: Operation too slow. Less than 1024 bytes/sec transferred the last 20 seconds",
      },
      "main",
      /超时/,
    ],
    [
      { stderr: "fatal: Remote branch release not found in upstream origin" },
      "release",
      /未找到分支 release/,
    ],
    [
      { stderr: "fatal: Authentication failed for 'https://github.com/a/b.git'" },
      "main",
      /仓库认证失败/,
    ],
    [
      { stderr: "remote: Repository not found." },
      "main",
      /未找到该仓库/,
    ],
    [
      { stderr: "fatal: unable to access: SSL_ERROR_SYSCALL" },
      "main",
      /网络连接失败/,
    ],
    [new Error("unknown"), "main", /Git 同步失败/],
  ];
  for (const [err, branch, pattern] of cases) {
    const message = classifyGitSyncError(err, branch);
    assert.match(message, pattern);
    assert.equal(/[。.]$/.test(message), false, `Trailing period in: ${message}`);
  }
});

test("isRetryableNetworkError retries timeouts and proxy stalls without retrying auth or missing refs", () => {
  assert.equal(isRetryableNetworkError({ killed: true }), true);
  assert.equal(isRetryableNetworkError({ code: "ETIMEDOUT" }), true);
  assert.equal(
    isRetryableNetworkError({
      stderr:
        "error: Operation too slow. Less than 1024 bytes/sec transferred the last 20 seconds",
    }),
    true,
  );
  assert.equal(
    isRetryableNetworkError({
      stderr: "fatal: unable to access: Failed to connect to 127.0.0.1 port 7897",
    }),
    true,
  );
  assert.equal(isRetryableNetworkError({ code: "ENOENT" }), false);
  assert.equal(
    isRetryableNetworkError({
      code: "ERR_CHILD_PROCESS_STDIO_MAXBUFFER",
      killed: true,
    }),
    false,
  );
  assert.equal(
    isRetryableNetworkError({
      stderr: "fatal: Authentication failed for 'https://github.com/a/b.git'",
    }),
    false,
  );
  assert.equal(
    isRetryableNetworkError({
      stderr: "fatal: Remote branch nope not found in upstream origin",
    }),
    false,
  );
  assert.equal(
    isRetryableNetworkError({
      stderr: "remote: Repository not found.",
    }),
    false,
  );
});

test("buildGitSyncFallbackAttempts refreshes stale proxy settings and falls back to direct", () => {
  const repoUrl = "https://github.com/Niall-Young/Asky.git";
  const sameProxy = buildGitSyncFallbackAttempts(
    repoUrl,
    { HTTPS_PROXY: "http://127.0.0.1:7897", PATH: "/usr/bin" },
    { HTTPS_PROXY: "http://127.0.0.1:7897", https_proxy: "http://127.0.0.1:7897" },
  );
  assert.deepEqual(
    sameProxy.map((item) => item.label),
    ["retry", "direct"],
  );
  assert.equal(sameProxy[0].env.HTTPS_PROXY, "http://127.0.0.1:7897");
  assert.equal(sameProxy[1].env.HTTPS_PROXY, undefined);

  const staleProxyDisabled = buildGitSyncFallbackAttempts(
    repoUrl,
    { https_proxy: "http://127.0.0.1:7897", ALL_PROXY: "http://127.0.0.1:7897" },
    {},
  );
  assert.deepEqual(
    staleProxyDisabled.map((item) => item.label),
    ["direct"],
  );
  assert.equal(staleProxyDisabled[0].env.https_proxy, undefined);
  assert.equal(staleProxyDisabled[0].env.ALL_PROXY, undefined);

  const proxyPortChanged = buildGitSyncFallbackAttempts(
    repoUrl,
    { HTTPS_PROXY: "http://127.0.0.1:7897" },
    { HTTPS_PROXY: "http://127.0.0.1:7890", https_proxy: "http://127.0.0.1:7890" },
  );
  assert.deepEqual(
    proxyPortChanged.map((item) => item.label),
    ["system-proxy", "direct"],
  );
  assert.equal(proxyPortChanged[0].env.HTTPS_PROXY, "http://127.0.0.1:7890");
  assert.equal(proxyPortChanged[1].env.HTTPS_PROXY, undefined);

  const directToSystemProxy = buildGitSyncFallbackAttempts(
    repoUrl,
    { PATH: "/usr/bin" },
    { HTTPS_PROXY: "http://127.0.0.1:7897" },
  );
  assert.deepEqual(
    directToSystemProxy.map((item) => item.label),
    ["system-proxy"],
  );
  assert.equal(directToSystemProxy[0].env.HTTPS_PROXY, "http://127.0.0.1:7897");

  const loopback = buildGitSyncFallbackAttempts(
    "https://127.0.0.1:8443/icons.git",
    { PATH: "/usr/bin" },
    { HTTPS_PROXY: "http://127.0.0.1:7897" },
  );
  assert.deepEqual(
    loopback.map((item) => item.label),
    ["retry"],
  );
});

test("formatGitSyncDiagnostic includes phase metadata and redacts credentials", () => {
  const token = "ghp_super_secret_token_12345";
  const line = formatGitSyncDiagnostic(
    "partial-checkout",
    {
      code: "ETIMEDOUT",
      killed: true,
      stderr: `fatal: unable to access 'https://oauth2:${token}@github.com/a/b.git/': Authorization: Basic abcdef12345 Operation timed out`,
    },
    21450,
    [token],
  );
  assert.match(line, /partial-checkout/);
  assert.match(line, /21450ms/);
  assert.match(line, /code=ETIMEDOUT/);
  assert.match(line, /killed=true/);
  assert.equal(line.includes(token), false);
  assert.equal(line.includes("abcdef12345"), false);
});
