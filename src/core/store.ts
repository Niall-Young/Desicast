import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Icon, Settings, Source } from "./types";

export const defaults: Settings = {
  theme: "system",
  brandColor: "grey",
  zoom: 100,
  showInMenuBar: false,
  model: { baseUrl: "https://api.openai.com/v1", model: "", consent: false },
};

function escapeLike(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

export interface LocalQueryOptions {
  query: string;
  altQuery?: string;
  sourceId?: string;
  collection?: string;
  allowedSources?: string[];
  allowedPublicCollections?: string[];
  limit?: number;
  offset?: number;
}

export class Store {
  readonly db: DatabaseSync;
  settingsVersion = 0;
  constructor(readonly directory: string) {
    this.directory = resolve(directory);
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(join(directory, "desicast.sqlite"));
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=10000;
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sources (id TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS icons (id TEXT PRIMARY KEY, source TEXT NOT NULL, name TEXT NOT NULL, collection TEXT NOT NULL, path TEXT NOT NULL DEFAULT '', value TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS icons_source ON icons(source);
      CREATE INDEX IF NOT EXISTS icons_source_name ON icons(source, name);
      CREATE INDEX IF NOT EXISTS icons_source_collection_name ON icons(source, collection, name);
      CREATE TABLE IF NOT EXISTS locks (key TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL);`);
    const columns = this.db.prepare("PRAGMA table_info(icons)").all() as {
      name: string;
    }[];
    if (!columns.some((col) => col.name === "path")) {
      this.db.exec(`ALTER TABLE icons ADD COLUMN path TEXT NOT NULL DEFAULT '';
        UPDATE icons SET path = COALESCE(json_extract(value, '$.path'), '') WHERE path = '';`);
    }
    this.db.prepare("INSERT OR IGNORE INTO sources VALUES (?,?)").run(
      "public",
      JSON.stringify({
        id: "public",
        kind: "public",
        name: "开源图库",
        allowVision: true,
        iconCount: 0,
      }),
    );
  }
  close() {
    this.db.close();
  }
  setting<T>(key: string, fallback: T): T {
    const row = this.db
      .prepare("SELECT value FROM settings WHERE key=?")
      .get(key) as { value: string } | undefined;
    return row ? JSON.parse(row.value) : fallback;
  }
  settingsByPrefix<T>(prefix: string): Map<string, T> {
    const end =
      prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1);
    const rows = this.db
      .prepare("SELECT key, value FROM settings WHERE key >= ? AND key < ?")
      .all(prefix, end) as { key: string; value: string }[];
    const result = new Map<string, T>();
    for (const row of rows) {
      result.set(row.key.slice(prefix.length), JSON.parse(row.value) as T);
    }
    return result;
  }
  saveSetting(key: string, value: unknown) {
    this.db
      .prepare("INSERT OR REPLACE INTO settings VALUES (?,?)")
      .run(key, JSON.stringify(value));
    this.settingsVersion++;
  }
  settings(): Settings {
    return { ...defaults, ...this.setting<Settings>("preferences", defaults) };
  }
  sources(): Source[] {
    const counts = new Map<string, number>();
    for (const row of this.db
      .prepare("SELECT source, count(*) AS n FROM icons GROUP BY source")
      .all() as { source: string; n: number }[]) {
      counts.set(row.source, row.n);
    }
    return (
      this.db.prepare("SELECT value FROM sources ORDER BY rowid").all() as {
        value: string;
      }[]
    ).map((row) => {
      const source: Source = JSON.parse(row.value);
      source.iconCount = counts.get(source.id) ?? 0;
      return source;
    });
  }
  source(id: string): Source | undefined {
    const row = this.db
      .prepare("SELECT value FROM sources WHERE id=?")
      .get(id) as { value: string } | undefined;
    if (!row) return undefined;
    const source: Source = JSON.parse(row.value);
    source.iconCount = (
      this.db
        .prepare("SELECT count(*) AS n FROM icons WHERE source=?")
        .get(id) as { n: number }
    ).n;
    return source;
  }
  saveSource(source: Source) {
    const previous = this.source(source.id);
    source = {
      ...source,
      createdAt: previous
        ? previous.createdAt
        : source.createdAt ?? new Date().toISOString(),
    };
    this.db
      .prepare(
        "INSERT INTO sources VALUES (?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value",
      )
      .run(source.id, JSON.stringify(source));
  }
  removeSource(id: string) {
    this.transaction(() => {
      this.db.prepare("DELETE FROM icons WHERE source=?").run(id);
      this.db.prepare("DELETE FROM sources WHERE id=?").run(id);
    });
  }
  icon(id: string): Icon | undefined {
    const row = this.db
      .prepare("SELECT value FROM icons WHERE id=?")
      .get(id) as { value: string } | undefined;
    return row ? JSON.parse(row.value) : undefined;
  }
  cache(icons: Icon[]) {
    if (!icons.length) return;
    this.transaction(() => {
      const stmt = this.db.prepare(
        "INSERT OR REPLACE INTO icons (id, source, name, collection, path, value) VALUES (?,?,?,?,?,?)",
      );
      for (const icon of icons)
        stmt.run(
          icon.id,
          icon.sourceId,
          icon.name,
          icon.collection,
          icon.path ?? "",
          JSON.stringify(icon),
        );
    });
  }
  replace(source: Source, icons: Icon[]) {
    this.transaction(() => {
      const previous = this.source(source.id);
      const oldRows = this.db
        .prepare(
          "SELECT id, json_extract(value, '$.svg') AS svg FROM icons WHERE source=?",
        )
        .all(source.id) as { id: string; svg: string }[];
      const oldIcons = new Map(oldRows.map((row) => [row.id, row.svg]));
      let added = 0,
        updated = 0;
      const toUpsert: Icon[] = [];
      for (const icon of icons) {
        const oldSvg = oldIcons.get(icon.id);
        if (oldSvg === undefined) {
          added++;
          toUpsert.push(icon);
        } else {
          if (oldSvg !== icon.svg) {
            updated++;
          }
          // Always upsert when metadata (commit, path, collection, etc.) may have changed
          toUpsert.push(icon);
          oldIcons.delete(icon.id);
        }
      }
      const removed = oldIcons.size;
      if (previous?.syncedAt) {
        source = { ...source, changes: previous.changes };
        if (added || updated || removed)
          source.changes = {
            revision: randomUUID(),
            detectedAt: new Date().toISOString(),
            added: added + (previous.changes?.added ?? 0),
            updated: updated + (previous.changes?.updated ?? 0),
            removed: removed + (previous.changes?.removed ?? 0),
          };
      }
      if (oldIcons.size > 0) {
        const del = this.db.prepare("DELETE FROM icons WHERE id=?");
        for (const id of oldIcons.keys()) del.run(id);
      }
      this.cache(toUpsert);
      this.saveSource(source);
    });
  }
  acknowledgeChanges(id: string, revision: string) {
    this.transaction(() => {
      if (id.startsWith("public:")) {
        const key = `collection-changes:${id.slice(7)}`;
        const changes = this.setting<
          import("./types").LibraryChanges | undefined
        >(key, undefined);
        if (changes?.revision === revision) this.saveSetting(key, null);
      } else {
        const source = this.source(id);
        if (source?.changes?.revision === revision) {
          delete source.changes;
          this.saveSource(source);
        }
      }
    });
  }
  private depth = 0;
  transaction(fn: () => void) {
    if (this.depth) return fn();
    this.db.exec("BEGIN IMMEDIATE");
    this.depth++;
    try {
      fn();
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    } finally {
      this.depth--;
    }
  }
  queryLocal(options: LocalQueryOptions): { icons: Icon[]; total: number } {
    const clauses: string[] = [];
    const params: (string | number)[] = [];

    if (options.sourceId) {
      clauses.push("source = ?");
      params.push(options.sourceId);
    }
    if (options.collection) {
      clauses.push("collection = ?");
      params.push(options.collection);
    }
    if (options.allowedSources !== undefined || options.allowedPublicCollections !== undefined) {
      const scopeClauses: string[] = [];
      const teamSources = (options.allowedSources ?? []).filter((id) => id !== "public");
      if (teamSources.length > 0) {
        scopeClauses.push(`source IN (${teamSources.map(() => "?").join(",")})`);
        params.push(...teamSources);
      }
      const pubCols = options.allowedPublicCollections ?? [];
      if (pubCols.length > 0) {
        scopeClauses.push(
          `(source = 'public' AND collection IN (${pubCols.map(() => "?").join(",")}))`,
        );
        params.push(...pubCols);
      }
      if (scopeClauses.length === 0) return { icons: [], total: 0 };
      clauses.push(`(${scopeClauses.join(" OR ")})`);
    }

    const q1 = options.query.trim();
    const q2 =
      options.altQuery && options.altQuery.trim() !== q1
        ? options.altQuery.trim()
        : undefined;

    const buildTermsClause = (q: string): { sql: string; args: string[] } => {
      const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
      if (!terms.length) return { sql: "1=1", args: [] };
      const parts = terms.map(
        () => "lower(name || ' ' || path || ' ' || collection) LIKE ? ESCAPE '\\'",
      );
      return {
        sql: `(${parts.join(" AND ")})`,
        args: terms.map((term) => `%${escapeLike(term)}%`),
      };
    };

    const m1 = q1 ? buildTermsClause(q1) : undefined;
    const m2 = q2 ? buildTermsClause(q2) : undefined;
    if (m1 && m2) {
      clauses.push(`(${m1.sql} OR ${m2.sql})`);
      params.push(...m1.args, ...m2.args);
    } else if (m1) {
      clauses.push(m1.sql);
      params.push(...m1.args);
    } else if (m2) {
      clauses.push(m2.sql);
      params.push(...m2.args);
    }

    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const orderParts: string[] = [];
    const orderParams: (string | number)[] = [];

    if (m1 && m2) {
      orderParts.push(`CASE WHEN ${m1.sql} THEN 0 ELSE 1 END`);
      orderParams.push(...m1.args);
    }
    if (q1 || q2) {
      const primary = (q1 || q2)!.toLowerCase();
      if (q1 && q2) {
        const alt = q2.toLowerCase();
        orderParts.push(
          `CASE WHEN lower(name) = ? OR lower(name) = ? THEN 0 WHEN lower(name) LIKE ? ESCAPE '\\' OR lower(name) LIKE ? ESCAPE '\\' THEN 1 ELSE 2 END`,
        );
        orderParams.push(primary, alt, `${escapeLike(primary)}%`, `${escapeLike(alt)}%`);
      } else {
        orderParts.push(
          `CASE WHEN lower(name) = ? THEN 0 WHEN lower(name) LIKE ? ESCAPE '\\' THEN 1 ELSE 2 END`,
        );
        orderParams.push(primary, `${escapeLike(primary)}%`);
      }
    }
    orderParts.push("CASE WHEN source='public' THEN 1 ELSE 0 END", "name");
    const orderBy = `ORDER BY ${orderParts.join(", ")}`;

    if (options.limit !== undefined) {
      const total = (
        this.db
          .prepare(`SELECT count(*) AS n FROM icons ${where}`)
          .get(...params) as { n: number }
      ).n;
      if (total === 0 || (options.offset ?? 0) >= total) {
        return { icons: [], total };
      }
      const rows = this.db
        .prepare(`SELECT value FROM icons ${where} ${orderBy} LIMIT ? OFFSET ?`)
        .all(...params, ...orderParams, options.limit, options.offset ?? 0) as {
        value: string;
      }[];
      return {
        icons: rows.map((row) => JSON.parse(row.value) as Icon),
        total,
      };
    }

    const rows = this.db
      .prepare(`SELECT value FROM icons ${where} ${orderBy}`)
      .all(...params, ...orderParams) as { value: string }[];
    return {
      icons: rows.map((row) => JSON.parse(row.value) as Icon),
      total: rows.length,
    };
  }
  local(query: string, sourceId?: string, collection?: string): Icon[] {
    return this.queryLocal({ query, sourceId, collection }).icons;
  }
  acquire(key: string, owner: string): boolean {
    let acquired = false;
    this.transaction(() => {
      this.db.prepare("DELETE FROM locks WHERE expires<?").run(Date.now());
      const result = this.db
        .prepare("INSERT OR IGNORE INTO locks VALUES (?,?,?)")
        .run(key, owner, Date.now() + 180_000);
      acquired = Number(result.changes) === 1;
    });
    return acquired;
  }
  unlock(key: string, owner: string) {
    this.db
      .prepare("DELETE FROM locks WHERE key=? AND owner=?")
      .run(key, owner);
  }
}
