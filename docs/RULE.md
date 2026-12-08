# RULE.md

The rules for everyone who works on this project: people and coding agents alike. Every pull request is reviewed against it.

**How rules work**
- Each rule has a stable id like `SEC-3`. Ids are never reused or renumbered; a retired rule is marked *Retired* and stays.
- Change a rule through a pull request that says why. When rules seem to conflict, ask.
- A correction, a new kind of review finding or a lasting decision becomes a rule in the same pull request.
- If a script can catch a mistake, add the check to `scripts/rules.ts` (with a test in `scripts/rules.test.ts`) instead of only writing a rule. Rules marked **(checked)** are enforced by `npm run check`.

## How we work (WORK)

- **WORK-1** Ask before product, architecture or design decisions. Show the real trade-offs.
- **WORK-2** Do only what the task asks. No extra features, no drive-by refactors.
- **WORK-3** Confirm before anything hard to undo: breaking an API, a URL or data, deleting things, production changes.
- **WORK-4** When you finish, say what changed, what you tested, and what you didn't check.

## Git and pull requests (GIT)

- **GIT-1** Never commit or push to `main`. Branch, commit, push, open a pull request. **(checked by hooks and CI)**
- **GIT-2** Branches: `type/what-it-fixes`, lowercase with dashes, at most 50 characters. Never named after a tool or agent (`claude/`, `agent-`), never vague. **(checked)**
- **GIT-3** Commits: `type: what changed`, at most 72 characters, no full stop. **(checked)**
- **GIT-4** **Never add Claude or any AI as author or co-author.** No `Co-Authored-By` AI lines, no "Generated with" footers. **(checked)**
- **GIT-5** Never commit secrets, `.env`, `.dev.vars`, `dist` or `.wrangler`. **(checked)**
- **GIT-6** Small pull requests about one thing, squash merged after review and green CI. Never `--no-verify`, never force push shared branches.
- **GIT-7** Coding agents commit, push or deploy only when a person asks in that conversation.

## Docs (DOC)

- **DOC-1** Every change gets an "Unreleased" entry in `CHANGELOG.md` in plain words.
- **DOC-2** When an API, data format or setting changes, update `docs/ARCHITECTURE.md` in the same pull request.
- **DOC-3** Every new variable goes in `.dev.vars.example` with a one-line note.

## Writing (TEXT)

- **TEXT-1** Plain, warm and short. No em dashes, no hype words, no filler. **(em dashes checked)**
- **TEXT-2** Same word for the same thing everywhere: a **place** is what people add; it stays up for **one hour**.
- **TEXT-3** People never see how the product works inside: no table names, providers or tool names.

## Errors (ERR)

- **ERR-1** Every error a person sees says what happened and what to do next. Never blame the person; avoid "invalid", "failed", "denied".
- **ERR-2** Never show raw errors: no stack traces, SQL, status codes or internal ids.
- **ERR-3** The API returns `{ ok: false, error, message, requestId }`. Codes and messages live in `src/worker/modules/shared/errors.ts`.
- **ERR-4** Error replies are built only with `AppError` / `errorResponse`. **(checked)**
- **ERR-6** Error messages are short: 40 characters or fewer, one line on a phone. Say what to do, skip the why. **(checked for API errors)**
- **ERR-5** Worker code logs only through `shared/log.ts`: one JSON line, error names and codes only, never messages or values. **(checked)**

## Architecture and code (ARCH, CODE)

- **ARCH-1** Modular monolith: one Worker, modules by business area under `src/worker/modules/` (locations, uploads, listings, expiration, storage, music, shared). No circular imports.
- **ARCH-2** Route handlers parse and reply; logic lives in `service.ts`, SQL in `repo.ts`.
- **ARCH-3** Types shared by the site and the Worker live in `src/shared/`.
- **ARCH-4** Modules read time through `deps.now()`, never `Date.now()`, so tests can move the clock. **(checked)**
- **CODE-1** Follow existing patterns. No abstraction without a real use. Comments only for a security reason or a non-obvious constraint.
- **CODE-2** No TODOs, placeholders or fake implementations in merged code.
- **CODE-3** TypeScript stays strict. Never `any` or `@ts-ignore`. **(checked)**
- **CODE-4** Imports use the `.ts` extension; no TypeScript-only syntax Node can't strip (no enums, no parameter properties).

## Data (DATA)

- **DATA-1** Never add or upgrade a dependency without approval.
- **DATA-2** Every database change is a new file in `migrations/`. Never edit an applied migration.
- **DATA-3** Production migrations are applied on purpose, only after the owner approves.
- **DATA-4** Validate everything from outside: coordinates, notes, areas, upload sizes and types, photo bytes.

## Security (SEC)

- **SEC-1** Secrets live in `.dev.vars` locally and `wrangler secret` in production. Never in code, logs or chat. **(checked)**
- **SEC-2** Never trust the frontend. Expiry, caps, sizes and photo types are decided on the server.
- **SEC-3** Every POST/PUT has a same-origin check, a rate limit and a body size limit. No CORS on the API.
- **SEC-4** A place is gone the moment `expires_at` passes. Every read of `listings` filters `expires_at > now`; the cleanup job only tidies up. **(checked)**
- **SEC-5** Caps (25 places an hour per visitor, 20,000 live in all) are enforced inside the INSERT, so parallel requests can't slip past.
- **SEC-6** Visitors are identified only by an HMAC of their IP with `IP_HASH_SECRET`. Raw IPs are never stored or logged.
- **SEC-7** Photos: signed size and type on upload, magic bytes checked before publishing, re-encoded in the browser (strips location data). Cache lifetimes never run past expiry.
- **SEC-8** Text people write is never rendered as HTML, and strings never run as code. **(checked)**
- **SEC-9** `DEV_LOCAL_UPLOADS` lives only in `.dev.vars` and only works on localhost. Never in `wrangler.jsonc`. **(checked)**
- **SEC-10** Security headers in `public/_headers`: strict CSP with no inline scripts, HSTS, `nosniff`, frame blocking. API replies are `no-store` unless the route says otherwise.

## Speed (PERF)

- **PERF-1** Keep requests to one or two D1 round trips. Area lists use ETags so unchanged maps cost a 304.
- **PERF-2** Measure new hot-path work (p50 and p95) and say the numbers.
- **PERF-3** Music streams through Range requests of at most 512 KB, never the whole file at once.

## UI and design (UI)

- **UI-1** Font is Aspekta, icons are Hugeicons (`src/web/ui/icons.ts`). No Inter, no Lucide, no emoji as icons. **(checked)**
- **UI-2** Colours are the open-circle dark tokens in `styles/tokens.css`; shapes follow Qruify (56px pill buttons, 44px round icon buttons, filled fields, 28px sheets). No one-off colours, no purple gradients or glassmorphism.
- **UI-3** The app opens straight to the map. Everything else is a drop-up sheet over it.
- **UI-4** Every screen works on phones and desktops with no sideways scrolling.
- **UI-5** Accessible: real buttons and labels, keyboard support, visible focus, Escape closes sheets.
- **UI-6** Text never breaks in the middle of a word. **(checked)**

## Testing and done (TEST)

- **TEST-1** Every changed behaviour gets tests, including edge cases. A bug fix comes with a test that would have caught it.
- **TEST-2** Before review: `npm run check`, `npm test`, `npm run build`. Say what ran.
- **TEST-3** Check UI changes in a real browser at phone and desktop widths.

**Done means:** it follows these rules, all checks and CI pass, the changelog and docs are updated, and nothing unrelated is in the change.
