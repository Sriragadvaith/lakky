import { adminActionSchema, validateBatch } from "@/lib/admin";
import { allowRequest, bodyFailure, failure, privateJson, sameOrigin } from "@/lib/http";
import { readJson } from "@/lib/request-body";
import { authenticatedStaff, isLive, staffDatabase } from "@/lib/server";
import { z } from "zod";

const credentials = z.object({ email: z.email().max(254), password: z.string().min(1).max(256) });
export async function POST(request: Request) {
  if (!isLive()) return failure("closed", 404);
  if (!sameOrigin(request)) return failure("forbidden", 403);
  try {
    const raw = await readJson(request, 4 * 1024 * 1024);
    const action = typeof raw === "object" && raw !== null ? (raw as { action?: unknown }).action : undefined;
    if (action === "login") {
      if (!await allowRequest(request, "staff-login", 12)) return failure("rateLimit", 429);
      const details = credentials.safeParse(raw);
      if (!details.success) return failure("invalidLogin", 400);
      const db = await staffDatabase();
      const { data, error } = await db.auth.signInWithPassword(details.data);
      if (error || !data.user) return failure("invalidLogin", 401);
      const member = await db.from("admin_profiles").select("user_id").eq("user_id", data.user.id).maybeSingle();
      if (!member.data) { await db.auth.signOut(); return failure("invalidLogin", 401); }
      return privateJson({ ok: true });
    }
    if (action === "logout") {
      const db = await staffDatabase();
      const { error } = await db.auth.signOut({ scope: "local" });
      return error ? failure("saveFailed", 503) : privateJson({ ok: true });
    }
    const staff = await authenticatedStaff();
    if (!staff) return failure("forbidden", 403);
    const parsed = adminActionSchema.safeParse(raw);
    if (!parsed.success) return failure("validation", 400);
    const input = parsed.data;
    const { db } = staff;
    let result;
    switch (input.action) {
      case "products":
        if (!validateBatch(input.items, [])) return failure("duplicateSku", 409);
        result = await db.rpc("upsert_shop_products", { items: input.items });
        break;
      case "order":
        result = await db.rpc("change_order_status", { order_ref: input.ref, next_status: input.status });
        break;
      case "request":
        result = await db.rpc("change_request_status", { request_ref: input.ref, next_status: input.status, charge: input.charge ?? null });
        break;
      default:
        result = await db.rpc("save_shop_config", { kind: input.action, item: input.item });
    }
    if (result.error?.code === "23505") return failure("duplicateSku", 409);
    if (result.error?.code === "40001") return failure("staleInventory", 409);
    if (result.error) return failure("saveFailed", 400);
    return privateJson({ ok: true });
  } catch (error) {
    return bodyFailure(error) ?? failure("saveFailed", 503);
  }
}
