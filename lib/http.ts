import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { privateDatabase } from "./server";
import { printingFilesMax } from "./model";
import { BodyError } from "./request-body";

export const privateJson = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const failure = (error: string, status: number) => privateJson({ error }, status);
export function bodyFailure(error: unknown) {
  return error instanceof BodyError ? failure(error.status === 413 ? "payloadTooLarge" : "validation", error.status) : null;
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || request.headers.get("sec-fetch-site") === "cross-site") return false;
  try { return new URL(process.env.SITE_URL || request.url).origin === origin; }
  catch { return false; }
}

export async function allowRequest(request: Request, action: string, limit: number) {
  const hostIdentity = (process.env.VERCEL === "1" ? request.headers.get("x-vercel-forwarded-for") : null) ?? "self-hosted";
  const hash = createHash("sha256").update(`${process.env.SUPABASE_SERVICE_ROLE_KEY}:${hostIdentity.split(",")[0].trim()}`).digest("hex");
  const { data, error } = await privateDatabase().rpc("allow_request", { fingerprint: hash, action, request_limit: limit });
  if (error) throw new Error("Rate limiter unavailable");
  return data === true;
}

export function hasCronSecret(request: Request) {
  const secret = process.env.RETENTION_CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function validAttachment(file: File, allowWebp = false) {
  if (file.size < 16 || file.size > printingFilesMax) return false;
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const startsWith = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte);
  const type = /\.([a-z]+)$/i.exec(file.name)?.[1].toLowerCase();
  if (file.type === "application/pdf") {
    return type === "pdf" && startsWith(37, 80, 68, 70, 45) &&
      /%%EOF\s*$/.test(await file.slice(-1024).text());
  }
  if (file.type === "image/png") return type === "png" && startsWith(137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82);
  if (allowWebp && file.type === "image/webp" && type === "webp") {
    const chunkType = String.fromCharCode(...bytes.slice(12, 16));
    return startsWith(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP" &&
      ["VP8 ", "VP8L", "VP8X"].includes(chunkType) && new DataView(bytes.buffer).getUint32(4, true) + 8 === file.size;
  }
  return file.type === "image/jpeg" && (type === "jpg" || type === "jpeg") && startsWith(255, 216, 255);
}
