import assert from "node:assert/strict";
import { test } from "node:test";
import { presignUrl } from "./presign.ts";
import { sniffPhotoType } from "./sniff.ts";
import { jpegBytes, webpBytes } from "../../test-support/fakes.ts";

test("presignUrl matches the AWS documented example", async () => {
  // From the AWS S3 docs: "Authenticating Requests: Using Query Parameters (AWS Signature Version 4)".
  const url = await presignUrl({
    method: "GET",
    host: "examplebucket.s3.amazonaws.com",
    path: "/test.txt",
    region: "us-east-1",
    service: "s3",
    accessKeyId: "AKIAIOSFODNN7EXAMPLE",
    secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    date: new Date("2013-05-24T00:00:00Z"),
    expiresSeconds: 86400,
  });
  assert.equal(
    url,
    "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256" +
      "&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request" +
      "&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host" +
      "&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404",
  );
});

test("presignUrl signs extra headers so the uploader must send them unchanged", async () => {
  const base = {
    method: "PUT" as const,
    host: "acct.r2.cloudflarestorage.com",
    path: "/bucket/photos/abc/full",
    region: "auto",
    service: "s3",
    accessKeyId: "id",
    secretAccessKey: "secret",
    date: new Date("2026-12-08T12:00:00Z"),
    expiresSeconds: 120,
  };
  const small = await presignUrl({ ...base, headers: { "content-type": "image/webp", "content-length": "100" } });
  const big = await presignUrl({ ...base, headers: { "content-type": "image/webp", "content-length": "101" } });
  assert.match(small, /X-Amz-SignedHeaders=content-length%3Bcontent-type%3Bhost/);
  assert.notEqual(new URL(small).searchParams.get("X-Amz-Signature"), new URL(big).searchParams.get("X-Amz-Signature"));
});

test("sniffPhotoType reads the real type from the first bytes", () => {
  assert.equal(sniffPhotoType(webpBytes(20)), "image/webp");
  assert.equal(sniffPhotoType(jpegBytes(20)), "image/jpeg");
  assert.equal(sniffPhotoType(new TextEncoder().encode("<svg onload=alert(1)>")), null);
  assert.equal(sniffPhotoType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0])), null);
  assert.equal(sniffPhotoType(new Uint8Array([])), null);
});
