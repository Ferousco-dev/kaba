import { hmac, sha256Hex, toHex } from "../shared/crypto.ts";

/**
 * AWS Signature Version 4 query-string signing, which R2's S3 API accepts. Written here instead
 * of pulling in an SDK: it is one small, tested function.
 */

export type PresignInput = {
  method: "GET" | "PUT";
  host: string;
  path: string;
  region: string;
  service: string;
  accessKeyId: string;
  secretAccessKey: string;
  date: Date;
  expiresSeconds: number;
  /** Extra headers the uploader must send exactly as signed (lowercase names). */
  headers?: Record<string, string>;
};

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);
}

function encodePath(path: string): string {
  return path.split("/").map(encodeRfc3986).join("/");
}

function amzDate(date: Date): { datetime: string; day: string } {
  const datetime = date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return { datetime, day: datetime.slice(0, 8) };
}

export async function presignUrl(input: PresignInput): Promise<string> {
  const { datetime, day } = amzDate(input.date);
  const scope = `${day}/${input.region}/${input.service}/aws4_request`;

  const headers: Record<string, string> = { host: input.host, ...input.headers };
  const headerNames = Object.keys(headers).map((h) => h.toLowerCase()).sort();
  const signedHeaders = headerNames.join(";");
  const canonicalHeaders = headerNames.map((name) => `${name}:${String(headers[name]).trim()}\n`).join("");

  const query: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${input.accessKeyId}/${scope}`,
    "X-Amz-Date": datetime,
    "X-Amz-Expires": String(input.expiresSeconds),
    "X-Amz-SignedHeaders": signedHeaders,
  };
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((key) => `${encodeRfc3986(key)}=${encodeRfc3986(query[key] ?? "")}`)
    .join("&");

  const canonicalPath = encodePath(input.path);
  const canonicalRequest = [input.method, canonicalPath, canonicalQuery, canonicalHeaders, signedHeaders, "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", datetime, scope, await sha256Hex(canonicalRequest)].join("\n");

  let key = await hmac(`AWS4${input.secretAccessKey}`, day);
  key = await hmac(key, input.region);
  key = await hmac(key, input.service);
  key = await hmac(key, "aws4_request");
  const signature = toHex(await hmac(key, stringToSign));

  return `https://${input.host}${canonicalPath}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}
