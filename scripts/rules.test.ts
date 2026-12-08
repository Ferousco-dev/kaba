import assert from "node:assert/strict";
import { test } from "node:test";
import { findProblems } from "./rules.ts";

function rules(path: string, text: string): string[] {
  return findProblems([{ path, text }]).map((p) => p.rule);
}

test("a listings read without an expiry filter is caught", () => {
  assert.deepEqual(rules("src/worker/modules/listings/repo.ts", 'db.prepare("SELECT * FROM listings WHERE share_token = ?1")'), ["SEC-4"]);
  assert.deepEqual(rules("src/worker/modules/listings/repo.ts", 'db.prepare("SELECT * FROM listings WHERE expires_at > ?1")'), []);
  assert.deepEqual(rules("src/worker/modules/expiration/cleanup.ts", '"SELECT id FROM listings WHERE expires_at <= ?1"'), []);
});

test("raw console logging in the worker is caught", () => {
  assert.deepEqual(rules("src/worker/modules/x/service.ts", "console.error(err);"), ["ERR-5"]);
  assert.deepEqual(rules("src/worker/modules/shared/log.ts", "console.error(line);"), []);
});

test("loose types, hand-built errors and wall-clock reads are caught", () => {
  assert.deepEqual(rules("src/web/App.tsx", "const x: any = 1;"), ["CODE-3"]);
  assert.deepEqual(rules("src/worker/modules/x/routes.ts", "return c.json({ ok: false })"), ["ERR-4"]);
  assert.deepEqual(rules("src/worker/modules/x/service.ts", "const t = Date.now();"), ["ARCH-4"]);
});

test("banned icons, fonts, HTML injection and em dashes are caught", () => {
  assert.deepEqual(rules("src/web/App.tsx", 'import { Plus } from "lucide-react";'), ["UI-1"]);
  assert.deepEqual(rules("src/web/styles/base.css", "font-family: Inter, sans-serif;"), ["UI-1"]);
  assert.deepEqual(rules("src/web/App.tsx", "<p dangerouslySetInnerHTML={{ __html: note }} />"), ["SEC-8"]);
  assert.deepEqual(rules("src/web/App.tsx", "const t = 'Fast — and cheap';"), ["TEXT-1"]);
  assert.deepEqual(rules("src/web/styles/x.css", "word-break: break-all;"), ["UI-6"]);
});

test("secrets, local env files and local upload flags in config are caught", () => {
  assert.deepEqual(rules(".dev.vars", "IP_HASH_SECRET=x"), ["GIT-5"]);
  assert.deepEqual(rules("wrangler.jsonc", '"vars": { "DEV_LOCAL_UPLOADS": "true" }'), ["SEC-9"]);
  assert.deepEqual(rules("docs/x.md", "R2_SECRET_ACCESS_KEY=abcdefghijklmnopqrstuvwxyz123456"), ["SEC-1"]);
  assert.deepEqual(rules(".dev.vars.example", "R2_SECRET_ACCESS_KEY="), []);
});

test("long error messages are caught", () => {
  const path = "src/worker/modules/shared/errors.ts";
  assert.deepEqual(rules(path, '  busy: [503, "Sharing is paused for a moment. Try again soon please."],'), ["ERR-6"]);
  assert.deepEqual(rules(path, '  busy: [503, "Busy right now. Try again soon."],'), []);
});

test("the share page's security policy must match _headers", () => {
  const headers = { path: "public/_headers", text: "/*\n  Content-Security-Policy: default-src 'self'\n" };
  const same = { path: "src/worker/modules/share/routes.ts", text: `export const PAGE_CSP =\n  "default-src 'self'";` };
  const other = { path: "src/worker/modules/share/routes.ts", text: `export const PAGE_CSP =\n  "default-src *";` };
  assert.deepEqual(findProblems([headers, same]).map((p) => p.rule), []);
  assert.deepEqual(findProblems([headers, other]).map((p) => p.rule), ["SEC-10"]);
});
