import { AsyncLocalStorage } from "node:async_hooks";

/**
 * One JSON line per event, so a value from a request can't forge a log line. Errors are logged by
 * name and code only: database and storage errors can repeat query values and keys.
 */

const ids = new AsyncLocalStorage<string>();
const VALID_ID = /^[A-Za-z0-9-]{8,64}$/;

export function runWithRequestId<T>(incoming: string | undefined, fn: (id: string) => T): T {
  const id = incoming && VALID_ID.test(incoming) ? incoming : crypto.randomUUID();
  return ids.run(id, () => fn(id));
}

export function currentRequestId(): string | undefined {
  return ids.getStore();
}

type Fields = Record<string, string | number | boolean | null | undefined>;

function write(level: "error" | "warn" | "info", scope: string, msg: string, fields: Fields): void {
  const line = JSON.stringify({ level, scope, msg, ...fields, requestId: currentRequestId(), at: new Date().toISOString() });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export function errorSummary(err: unknown): Fields {
  const e = (err ?? {}) as { name?: unknown; code?: unknown; status?: unknown };
  return {
    error: typeof e.name === "string" ? e.name.slice(0, 60) : typeof err,
    code: typeof e.code === "string" || typeof e.code === "number" ? String(e.code).slice(0, 40) : undefined,
    status: typeof e.status === "number" ? e.status : undefined,
  };
}

export function logError(scope: string, msg: string, err?: unknown, fields: Fields = {}): void {
  write("error", scope, msg, { ...(err === undefined ? {} : errorSummary(err)), ...fields });
}

export function logEvent(scope: string, msg: string, fields: Fields = {}, level: "info" | "warn" = "info"): void {
  write(level, scope, msg, fields);
}
