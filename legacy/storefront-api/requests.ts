import { allowRequest, bodyFailure, failure, privateJson, sameOrigin, validAttachment } from "@/lib/http";
import { readMultipart } from "@/lib/request-body";
import { posterOptions, quoteService } from "@/lib/business";
import { perPageServices, printingFilesMax, requestSchema } from "@/lib/model";
import { getServiceConfig, isLive, privateDatabase, privatePrintBucket } from "@/lib/server";

export async function POST(request: Request) {
  if (!isLive()) return failure("closed", 404);
  if (!sameOrigin(request)) return failure("serviceFailure", 403);
  try {
    if (!await allowRequest(request, "services", 15)) return failure("rateLimit", 429);
    const form = await readMultipart(request, printingFilesMax + 16 * 1024);
    const raw = form.get("request");
    let payload: unknown;
    try { payload = typeof raw === "string" ? JSON.parse(raw) : null; }
    catch { return failure("validation", 400); }
    const parsed = requestSchema.safeParse(payload);
    if (!parsed.success) return failure("validation", 400);
    const input = parsed.data;
    const store = await getServiceConfig();
    const service = store.services.find(item => item.id === input.service && item.active);
    if (!store.settings.open || !service) return failure("closed", 409);
    const requiresSpec = service.group === "printing" && perPageServices.includes(service.id);
    const requiresPoster = service.group === "printing" && service.id === "poster-printing";
    if (requiresPoster !== Boolean(input.poster) || requiresSpec !== Boolean(input.spec)) return failure("validation", 400);
    if (input.poster) {
      const options = posterOptions(store.rates);
      if (!options.sizes.includes(input.poster.dimensions) || !options.papers.includes(input.poster.paper) || (!input.poster.colour && !options.mono)) {
        return failure("validation", 400);
      }
    }
    const estimate = quoteService(service, store.rates, input);
    const db = privateDatabase();
    const attachment = form.get("file");
    let path: string | null = null;
    let bucket: Awaited<ReturnType<typeof privatePrintBucket>> = null;
    if (attachment !== null) {
      if (!(attachment instanceof File) || service.group !== "printing" || !store.settings.uploads || !await validAttachment(attachment)) return failure("fileInvalid", 400);
      bucket = await privatePrintBucket(db);
      if (!bucket) return failure("uploadUnavailable", 503);
      path = `${input.key}/${crypto.randomUUID()}.${attachment.name.split(".").at(-1)?.toLowerCase()}`;
      const upload = await bucket.upload(path, attachment, { contentType: attachment.type, cacheControl: "0" });
      if (upload.error) return failure("invalidUpload", 503);
    }
    // Ambiguous network failures leave the object for retention rather than risking deletion of an attached document.
    const { data, error } = await db.rpc("insert_service_request", {
      submission: input, estimated_charge: estimate, attached_path: path
    });
    if (error) return failure("serviceFailure", 503);
    if (path && bucket && data.filePath !== path) await bucket.remove([path]);
    return privateJson({ reference: data.reference });
  } catch (error) {
    return bodyFailure(error) ?? failure("serviceFailure", 503);
  }
}
