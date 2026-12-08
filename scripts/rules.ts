/**
 * Code rules `npm run check` enforces. Each one exists because a mistake is easy to make and a
 * script can catch it. The rule ids point to docs/RULE.md.
 */

export type SourceFile = { path: string; text: string };
export type Problem = { path: string; line: number; rule: string; message: string };

const TEST = /(\.test\.tsx?$|\/test-support\/)/;
const WORKER = /^src\/worker\/.*\.ts$/;
const SRC = /^src\/.*\.(ts|tsx)$/;
const CSS = /^src\/web\/styles\/.*\.css$/;

type LineRule = { rule: string; applies: (path: string) => boolean; pattern: RegExp; message: string };

const LINE_RULES: LineRule[] = [
  {
    rule: "ERR-5",
    applies: (p) => WORKER.test(p) && !TEST.test(p) && !p.endsWith("shared/log.ts"),
    pattern: /\bconsole\.(log|error|warn|info|debug)\(/,
    message: "Log with logError/logEvent from shared/log.ts. Raw console calls can leak query values.",
  },
  {
    rule: "CODE-3",
    applies: (p) => SRC.test(p) && !p.endsWith("worker-configuration.d.ts"),
    pattern: /(:\s*any\b|\bas any\b|<any>|@ts-ignore|@ts-nocheck|@ts-expect-error)/,
    message: "Keep TypeScript strict: no any, no @ts-ignore.",
  },
  {
    rule: "ERR-4",
    applies: (p) => WORKER.test(p) && !TEST.test(p) && !p.endsWith("shared/errors.ts"),
    pattern: /ok:\s*false/,
    message: "Build error replies with errorResponse or throw AppError, so every error has a code and a plain message.",
  },
  {
    rule: "ARCH-4",
    applies: (p) => WORKER.test(p) && !TEST.test(p) && /\/modules\//.test(p),
    pattern: /\bDate\.now\(\)/,
    message: "Use deps.now() in modules so tests can move the clock.",
  },
  {
    rule: "UI-1",
    applies: (p) => SRC.test(p) || CSS.test(p) || p === "index.html" || p === "package.json",
    pattern: /(lucide|["']Inter["']|font-family:[^;]*\bInter\b)/i,
    message: "No Lucide icons and no Inter font. Icons come from src/web/ui/icons.ts, the font is Aspekta.",
  },
  {
    rule: "UI-6",
    applies: (p) => CSS.test(p),
    pattern: /(word-break:\s*break-all|overflow-wrap:\s*anywhere)/,
    message: "Never break words in the middle. Change the layout instead.",
  },
  {
    rule: "SEC-8",
    applies: (p) => SRC.test(p) && !TEST.test(p),
    pattern: /(dangerouslySetInnerHTML|\.innerHTML\s*=|\beval\(|new Function\()/,
    message: "Never render text people wrote as HTML or run strings as code.",
  },
  {
    rule: "TEXT-1",
    applies: (p) => (SRC.test(p) || p.endsWith(".md")) && !p.endsWith("worker-configuration.d.ts"),
    pattern: /—/,
    message: "No em dashes in text people read. Use a full stop or a comma.",
  },
];

/** SQL that reads listings must hide expired ones itself (SEC-4). Only the cleanup job is exempt. */
function listingReadsWithoutExpiry(file: SourceFile): Problem[] {
  if (!WORKER.test(file.path) || TEST.test(file.path) || file.path.includes("/expiration/")) return [];
  const problems: Problem[] = [];
  const literal = /(`[^`]*`|"[^"\n]*")/g;
  for (const match of file.text.matchAll(literal)) {
    const sql = match[0];
    if (!/FROM\s+listings\b/i.test(sql)) continue;
    if (/expires_at\s*>/i.test(sql) || /^`?\s*INSERT/i.test(sql)) continue;
    const line = file.text.slice(0, match.index).split("\n").length;
    problems.push({ path: file.path, line, rule: "SEC-4", message: "A query that reads listings must include `expires_at > now`." });
  }
  return problems;
}

/** Error messages people see stay short enough for one line on a phone (ERR-6). */
const MESSAGE_MAX = 40;

function longErrorMessages(file: SourceFile): Problem[] {
  if (!file.path.endsWith("shared/errors.ts")) return [];
  const problems: Problem[] = [];
  file.text.split("\n").forEach((text, i) => {
    const message = /\[\d{3}, "([^"]*)"\]/.exec(text)?.[1];
    if (message && message.length > MESSAGE_MAX) {
      problems.push({ path: file.path, line: i + 1, rule: "ERR-6", message: `Keep error messages to ${MESSAGE_MAX} characters or fewer.` });
    }
  });
  return problems;
}

function devUploadsInConfig(file: SourceFile): Problem[] {
  if (file.path !== "wrangler.jsonc" || !file.text.includes("DEV_LOCAL_UPLOADS")) return [];
  return [{ path: file.path, line: 1, rule: "SEC-9", message: "DEV_LOCAL_UPLOADS is for .dev.vars only, never wrangler.jsonc." }];
}

const SECRET_PATTERNS: [RegExp, string][] = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"],
  [/\b(R2_SECRET_ACCESS_KEY|IP_HASH_SECRET|R2_ACCESS_KEY_ID)\s*=\s*[A-Za-z0-9/+_-]{16,}/, "a secret value"],
  [/\bAKIA[0-9A-Z]{16}\b/, "an access key id"],
];

function secrets(file: SourceFile): Problem[] {
  if (file.path.endsWith(".example") || TEST.test(file.path)) return [];
  const problems: Problem[] = [];
  file.text.split("\n").forEach((text, i) => {
    for (const [pattern, what] of SECRET_PATTERNS) {
      if (pattern.test(text)) problems.push({ path: file.path, line: i + 1, rule: "SEC-1", message: `Looks like ${what}. Secrets go in .dev.vars or wrangler secrets.` });
    }
  });
  return problems;
}

const FORBIDDEN_FILES = [/(^|\/)\.env(\..*)?$/, /(^|\/)\.dev\.vars$/, /^dist\//, /^\.wrangler\//];

/** The share page sets its own security policy; it must match the one for static pages (SEC-10). */
function cspDrift(files: SourceFile[]): Problem[] {
  const headers = files.find((f) => f.path === "public/_headers");
  const share = files.find((f) => f.path === "src/worker/modules/share/routes.ts");
  if (!headers || !share) return [];
  const fromHeaders = /Content-Security-Policy: (.+)/.exec(headers.text)?.[1]?.trim();
  const fromShare = /PAGE_CSP =\s*"([^"]+)"/.exec(share.text)?.[1];
  if (fromHeaders && fromHeaders === fromShare) return [];
  return [{ path: share.path, line: 1, rule: "SEC-10", message: "PAGE_CSP must match the Content-Security-Policy in public/_headers." }];
}

export function findProblems(files: SourceFile[]): Problem[] {
  const problems: Problem[] = [...cspDrift(files)];
  for (const file of files) {
    if (file.path.endsWith("worker-configuration.d.ts")) continue;
    if (FORBIDDEN_FILES.some((p) => p.test(file.path)) && !file.path.endsWith(".example")) {
      problems.push({ path: file.path, line: 1, rule: "GIT-5", message: "This file must never be committed." });
      continue;
    }
    const lines = file.text.split("\n");
    for (const rule of LINE_RULES) {
      if (!rule.applies(file.path)) continue;
      lines.forEach((text, i) => {
        if (rule.pattern.test(text)) problems.push({ path: file.path, line: i + 1, rule: rule.rule, message: rule.message });
      });
    }
    problems.push(...listingReadsWithoutExpiry(file), ...longErrorMessages(file), ...devUploadsInConfig(file), ...secrets(file));
  }
  return problems;
}
