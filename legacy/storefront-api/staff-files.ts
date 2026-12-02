import { NextResponse } from "next/server";
import { bodyFailure, failure, privateJson, sameOrigin, validAttachment } from "@/lib/http";
import { printingFilesMax } from "@/lib/model";
import { readMultipart } from "@/lib/request-body";
import { authenticatedStaff, isLive, privateDatabase, privatePrintBucket } from "@/lib/server";

export async function GET(request: Request) {
  if (!isLive() || !await authenticatedStaff()) return failure("forbidden", 403);
  const ref = new URL(request.url).searchParams.get("reference");
  if (!ref || !/^SRV-[A-Z0-9]{16}$/.test(ref)) return failure("unavailable", 404);
  const db = privateDatabase();
  const result = await db.from("service_requests").select("id").eq("reference", ref).maybeSingle();
  if (!result.data) return failure("unavailable", 404);
  const attachment = await db.from("printing_attachments").select("path").eq("request_id", result.data.id).maybeSingle();
  const path = attachment.data?.path;
  if (!path) return failure("unavailable", 404);
  const bucket = await privatePrintBucket(db);
  if (!bucket) return failure("unavailable", 503);
  const signed = await bucket.createSignedUrl(path, 60, { download: `printing-${ref}.${path.split(".").at(-1)}` });
  if (!signed.data) return failure("unavailable", 404);
  const response = NextResponse.redirect(signed.data.signedUrl);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function POST(request: Request) {
  if (!isLive() || !sameOrigin(request)) return failure("forbidden", 403);
  const staff = await authenticatedStaff();
  if (!staff) return failure("forbidden", 403);
  const db = privateDatabase();
  try {
    const form = await readMultipart(request, printingFilesMax + 16 * 1024);
    const ref = form.get("reference");
    if (typeof ref === "string" && /^SRV-[A-Z0-9]{16}$/.test(ref)) {
      const found = await db.from("service_requests").select("id").eq("reference", ref).maybeSingle();
      if (!found.data) return failure("unavailable", 404);
      const attachment = await db.from("printing_attachments").select("path").eq("request_id", found.data.id).maybeSingle();
      const path = attachment.data?.path;
      if (!path) return failure("unavailable", 404);
      if ((await db.storage.from("print-documents").remove([path])).error) return failure("saveFailed", 503);
      if ((await db.from("printing_attachments").delete().eq("request_id", found.data.id)).error) return failure("saveFailed", 503);
      await db.from("audit_logs").insert({ actor: staff.user.id, action: "attachment.delete", entity_id: ref });
      return privateJson({ ok: true });
    }
    const file = form.get("image");
    if (!(file instanceof File)) return failure("fileInvalid", 400);
    const accepted = ["image/png", "image/jpeg", "image/webp"].includes(file.type) && await validAttachment(file, true);
    if (!accepted) return failure("fileInvalid", 400);
    const path = `${crypto.randomUUID()}.${file.name.split(".").at(-1)?.toLowerCase()}`;
    const bucket = db.storage.from("product-photos");
    const saved = await bucket.upload(path, file, { contentType: file.type });
    if (saved.error) return failure("saveFailed", 503);
    return privateJson({ url: bucket.getPublicUrl(path).data.publicUrl });
  } catch (error) {
    return bodyFailure(error) ?? failure("saveFailed", 503);
  }
}
