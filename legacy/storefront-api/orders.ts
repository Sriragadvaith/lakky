import { allowRequest, bodyFailure, failure, privateJson, sameOrigin } from "@/lib/http";
import { readJson } from "@/lib/request-body";
import { orderSubmissionSchema, type Order } from "@/lib/model";
import { orderMessage, whatsappLink } from "@/lib/business";
import { getSettings, isLive, privateDatabase } from "@/lib/server";

export async function POST(request: Request) {
  if (!isLive()) return failure("closed", 404);
  if (!sameOrigin(request)) return failure("serviceFailure", 403);
  try {
    if (!await allowRequest(request, "orders", 15)) return failure("rateLimit", 429);
    const parsed = orderSubmissionSchema.safeParse(await readJson(request, 16 * 1024));
    if (!parsed.success) return failure("validation", 400);
    const settings = await getSettings();
    const { request: orderRequest, quote } = parsed.data;
    const { data, error } = await privateDatabase().rpc("place_checked_order", { submission: orderRequest, expected: quote });
    if (error?.code === "P0001") return failure("stockChanged", 409);
    if (error?.code === "P0002") return failure("priceChanged", 409);
    if (error) return failure("serviceFailure", 503);
    const order = data as Order;
    const link = whatsappLink(settings.whatsapp, orderMessage(order, orderRequest, settings.name));
    return privateJson({ order, link });
  } catch (error) {
    return bodyFailure(error) ?? failure("serviceFailure", 503);
  }
}
