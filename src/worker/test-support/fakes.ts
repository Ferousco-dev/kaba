import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { AppDeps, Limiter } from "../modules/shared/deps.ts";
import { localUploadSigner, type PhotoStore } from "../modules/storage/store.ts";

/** Test-only stand-ins for D1, R2 and the rate limiter. Real SQLite, so the SQL is really run. */

const MIGRATIONS = join(import.meta.dirname, "../../../migrations");

class FakeStatement {
  private readonly db: DatabaseSync;
  private readonly sql: string;
  private readonly params: SQLInputValue[];
  constructor(db: DatabaseSync, sql: string, params: SQLInputValue[] = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }
  bind(...params: unknown[]): FakeStatement {
    return new FakeStatement(this.db, this.sql, params as SQLInputValue[]);
  }
  async first<T>(): Promise<T | null> {
    return (this.db.prepare(this.sql).get(...this.params) as T | undefined) ?? null;
  }
  async all<T>(): Promise<{ results: T[] }> {
    return { results: this.db.prepare(this.sql).all(...this.params) as T[] };
  }
  async run(): Promise<{ meta: { changes: number } }> {
    return { meta: { changes: Number(this.db.prepare(this.sql).run(...this.params).changes) } };
  }
}

export function fakeD1(): D1Database {
  const db = new DatabaseSync(":memory:");
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    db.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
  }
  const d1 = {
    prepare: (sql: string) => new FakeStatement(db, sql),
    async batch(statements: FakeStatement[]) {
      db.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        db.exec("COMMIT");
        return results;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
  };
  return d1 as unknown as D1Database;
}

export type MemoryStore = PhotoStore & { files: Map<string, Uint8Array>; failRemoves: boolean };

export function memoryStore(): MemoryStore {
  const files = new Map<string, Uint8Array>();
  const store: MemoryStore = {
    files,
    failRemoves: false,
    async size(key) {
      return files.get(key)?.byteLength ?? null;
    },
    async readStart(key, length) {
      return files.get(key)?.slice(0, length) ?? null;
    },
    async open(key) {
      const bytes = files.get(key);
      if (!bytes) return null;
      return { body: new Blob([bytes]).stream(), size: bytes.byteLength, etag: `"${bytes.byteLength}"` };
    },
    async openRange(key, offset, length) {
      const bytes = files.get(key);
      if (!bytes) return null;
      return { body: new Blob([bytes.slice(offset, offset + length)]).stream(), size: bytes.byteLength, etag: `"${bytes.byteLength}"` };
    },
    async stat(key) {
      const bytes = files.get(key);
      return bytes ? { size: bytes.byteLength, etag: `"${bytes.byteLength}"` } : null;
    },
    async put(key, body) {
      const buffer = body instanceof ArrayBuffer ? body : await new Response(body).arrayBuffer();
      files.set(key, new Uint8Array(buffer));
    },
    async remove(keys) {
      if (store.failRemoves) throw Object.assign(new Error("photos/abc secret key"), { name: "R2Error", code: 10001 });
      for (const key of keys) files.delete(key);
    },
  };
  return store;
}

export function allowAll(): Limiter {
  return { limit: async () => ({ success: true }) };
}

export type TestDeps = AppDeps & { photos: MemoryStore; clock: { now: number } };

export const TEST_ORIGIN = "http://localhost:5173";

/** The share tags from index.html, as the built page has them. */
export const TEST_PAGE = `<!doctype html><html><head><title>Kaba</title>
<meta name="description" content="default" />
<meta property="og:title" content="default" />
<meta property="og:description" content="default" />
<meta property="og:url" content="https://x/" />
<meta property="og:image" content="https://x/og-image.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="default" />
<meta name="twitter:title" content="default" />
<meta name="twitter:description" content="default" />
<meta name="twitter:image" content="https://x/og-image.png" />
</head><body><div id="root"></div></body></html>`;

export function testDeps(overrides: Partial<AppDeps> = {}): TestDeps {
  const clock = { now: Date.UTC(2026, 11, 8, 12, 0, 0) };
  const photos = memoryStore();
  return {
    db: fakeD1(),
    photos,
    signer: localUploadSigner(),
    now: () => clock.now,
    limiters: { create: allowAll(), read: allowAll(), photo: allowAll() },
    appOrigin: TEST_ORIGIN,
    ipHashSecret: "test-secret-that-is-long-enough-for-checks",
    localUploads: true,
    assets: { fetch: async () => new Response(TEST_PAGE, { headers: { "Content-Type": "text/html" } }) },
    ...overrides,
    clock,
  } as TestDeps;
}

export function webpBytes(size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set(new TextEncoder().encode("RIFF"), 0);
  bytes.set(new TextEncoder().encode("WEBP"), 8);
  return bytes;
}

export function jpegBytes(size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set([0xff, 0xd8, 0xff], 0);
  return bytes;
}
