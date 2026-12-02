import { NextResponse } from "next/server";
import { failure, hasCronSecret } from "@/lib/http";
import { isLive, privateDatabase } from "@/lib/server";

export async function POST(request: Request) {
  if (!isLive() || !hasCronSecret(request)) return failure("forbidden", 403);
  const db = privateDatabase();
  const before = new Date(Date.now() - 29 * 86400000).toISOString();
  const [stale, orphans] = await Promise.all([
    db.from("printing_attachments").select("request_id,path").lt("created_at", before).order("created_at").limit(500),
    db.rpc("orphan_print_documents")
  ]);
  if (stale.error || orphans.error) return failure("unavailable", 503);
  const paths = [...stale.data.map(item => item.path), ...orphans.data.map((item: { path: string }) => item.path)];
  if (paths.length) {
    const files = await db.storage.from("print-documents").remove(paths);
    if (files.error) return failure("unavailable", 503);
  }
  if (stale.data.length) {
    const clean = await db.from("printing_attachments").delete().in("request_id", stale.data.map(item => item.request_id));
    if (clean.error) return failure("unavailable", 503);
  }
  const { error } = await db.rpc("clear_expired_contact_data");
  return error ? failure("unavailable", 503) : NextResponse.json({ removedDocuments: paths.length });
}
