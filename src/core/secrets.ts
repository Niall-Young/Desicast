import { execFile } from "node:child_process";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";
import {
  chmod,
  mkdir,
  readFile,
  rename,
  writeFile,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import type { SecretStore } from "./types";

const exec = promisify(execFile);

export class KeychainSecrets implements SecretStore {
  private cache = new Map<string, { value: string | undefined; expiresAt: number }>();
  constructor(
    private service = "com.niallyoung.desicast",
    private ttlMs = 30_000,
  ) {}
  async get(key: string) {
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
    try {
      const value = (
        await exec("/usr/bin/security", [
          "find-generic-password",
          "-s",
          this.service,
          "-a",
          key,
          "-w",
        ])
      ).stdout.trimEnd();
      this.cache.set(key, { value, expiresAt: Date.now() + this.ttlMs });
      return value;
    } catch {
      this.cache.set(key, { value: undefined, expiresAt: Date.now() + this.ttlMs });
      return undefined;
    }
  }
  async set(key: string, value: string) {
    try {
      await exec("/usr/bin/security", [
        "add-generic-password",
        "-U",
        "-s",
        this.service,
        "-a",
        key,
        "-w",
        value,
      ]);
      this.cache.set(key, { value, expiresAt: Date.now() + this.ttlMs });
    } catch {
      throw new Error("无法保存到 macOS Keychain，请检查钥匙串访问权限");
    }
  }
  async delete(key: string) {
    try {
      await exec("/usr/bin/security", [
        "delete-generic-password",
        "-s",
        this.service,
        "-a",
        key,
      ]);
      this.cache.set(key, { value: undefined, expiresAt: Date.now() + this.ttlMs });
    } catch {
      this.cache.delete(key);
    }
  }
}

export class MemorySecrets implements SecretStore {
  private values = new Map<string, string>();
  async get(key: string) {
    return this.values.get(key);
  }
  async set(key: string, value: string) {
    this.values.set(key, value);
  }
  async delete(key: string) {
    this.values.delete(key);
  }
}

interface EncryptedVaultPayload {
  v: 1;
  iv: string;
  tag: string;
  data: string;
}

/**
 * Restricted encrypted credential store for non-macOS environments where
 * macOS Keychain is unavailable. Kept strictly outside SQLite configuration,
 * repository URLs, logs, and MCP responses.
 */
export class FileSecrets implements SecretStore {
  private readonly directory: string;
  private readonly vaultPath: string;
  private readonly keyPath: string;

  constructor(directory: string) {
    this.directory = resolve(directory);
    this.vaultPath = join(this.directory, "secrets.vault");
    this.keyPath = join(this.directory, ".vault.key");
  }

  private async ensureKey(createIfMissing: boolean): Promise<Buffer | undefined> {
    try {
      const raw = (await readFile(this.keyPath, "utf8")).trim();
      const key = Buffer.from(raw, "base64");
      if (key.length === 32) return key;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    if (!createIfMissing) return undefined;
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const key = randomBytes(32);
    const temporary = `${this.keyPath}.${process.pid}.tmp`;
    await writeFile(temporary, key.toString("base64"), { mode: 0o600 });
    await chmod(temporary, 0o600).catch(() => {});
    await rename(temporary, this.keyPath);
    return key;
  }

  private async readMap(): Promise<Record<string, string>> {
    const key = await this.ensureKey(false);
    if (!key) return {};
    let raw: string;
    try {
      raw = await readFile(this.vaultPath, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
      throw error;
    }
    try {
      const payload = JSON.parse(raw) as EncryptedVaultPayload;
      if (payload.v !== 1) return {};
      const decipher = createDecipheriv(
        "aes-256-gcm",
        key,
        Buffer.from(payload.iv, "base64"),
      );
      decipher.setAuthTag(Buffer.from(payload.tag, "base64"));
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(payload.data, "base64")),
        decipher.final(),
      ]);
      const parsed = JSON.parse(decrypted.toString("utf8"));
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  private async writeMap(entries: Record<string, string>) {
    const key = (await this.ensureKey(true))!;
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(entries), "utf8"),
      cipher.final(),
    ]);
    const payload: EncryptedVaultPayload = {
      v: 1,
      iv: iv.toString("base64"),
      tag: cipher.getAuthTag().toString("base64"),
      data: encrypted.toString("base64"),
    };
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const temporary = `${this.vaultPath}.${process.pid}.tmp`;
    await writeFile(temporary, JSON.stringify(payload), { mode: 0o600 });
    await chmod(temporary, 0o600).catch(() => {});
    await rename(temporary, this.vaultPath);
  }

  async get(key: string) {
    const map = await this.readMap();
    return map[key];
  }

  async set(key: string, value: string) {
    const map = await this.readMap();
    map[key] = value;
    await this.writeMap(map);
  }

  async delete(key: string) {
    const map = await this.readMap();
    if (!(key in map)) return;
    delete map[key];
    await this.writeMap(map);
  }
}

export class EnvFallbackSecrets implements SecretStore {
  constructor(
    private readonly primary: SecretStore,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {}

  private fromEnv(key: string): string | undefined {
    const normalized = key.replace(/[^a-zA-Z0-9]+/g, "_").toUpperCase();
    const specific = this.env[`DESICAST_SECRET_${normalized}`]?.trim();
    if (specific) return specific;
    if (key === "model" || key.startsWith("model:")) {
      return this.env.DESICAST_MODEL_API_KEY?.trim() || undefined;
    }
    if (key.startsWith("repository:")) {
      return this.env.DESICAST_REPO_TOKEN?.trim() || undefined;
    }
    return undefined;
  }

  async get(key: string) {
    return (await this.primary.get(key)) ?? this.fromEnv(key);
  }

  async set(key: string, value: string) {
    await this.primary.set(key, value);
  }

  async delete(key: string) {
    await this.primary.delete(key);
  }
}

export function createDefaultSecrets(
  dataDir: string,
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): SecretStore {
  if (env.DESICAST_TEST_MODE === "1") {
    return new EnvFallbackSecrets(new MemorySecrets(), env);
  }
  const primary =
    platform === "darwin" ? new KeychainSecrets() : new FileSecrets(dataDir);
  return new EnvFallbackSecrets(primary, env);
}
