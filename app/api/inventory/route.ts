import { NextResponse } from "next/server";
import { InventoryProblem, inventorySnapshot, saveInventory } from "@/lib/inventory-db";
import { inventoryActionSchema } from "@/lib/inventory";
import { BodyError, readJson } from "@/lib/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export function GET() {
  try {
    return json(inventorySnapshot());
  } catch (error) {
    console.error("Could not read local inventory", error);
    return json({ error: "The local database could not be read." }, 500);
  }
}

export async function POST(request: Request) {
  const host = request.headers.get("host");
  const origin = request.headers.get("origin");
  if (!host || (origin !== `http://${host}` && origin !== `https://${host}`)) {
    return json({ error: "Open the inventory workspace on this computer to make changes." }, 403);
  }
  let input: unknown;
  try {
    input = await readJson(request, 16 * 1024);
  } catch (error) {
    return json({ error: "The submission could not be read." }, error instanceof BodyError ? error.status : 400);
  }
  const parsed = inventoryActionSchema.safeParse(input);
  if (!parsed.success) {
    const target = parsed.error.issues.find(issue => issue.path.join(".") === "details.target");
    return json({ error: target?.message ?? "Check the required fields, SKU, and whole-number stock counts." }, 400);
  }
  try {
    return json(saveInventory(parsed.data));
  } catch (error) {
    if (error instanceof InventoryProblem) return json({ error: error.message, item: error.current }, error.status);
    console.error("Could not save local inventory", error);
    return json({ error: "The local database could not save this change. Try again." }, 500);
  }
}
