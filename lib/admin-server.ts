import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdminData, AdminSection } from "./admin";
import { productSchema, serviceSchema } from "./model";

async function inventory(db: SupabaseClient) {
  const products: AdminData["products"] = [];
  for (let offset = 0; ; offset += 300) {
    const result = await db.from("staff_products").select("data").order("id").range(offset, offset + 299);
    if (result.error) throw new Error("Staff catalogue unavailable");
    products.push(...result.data.map(row => productSchema.parse(row.data)));
    if (result.data.length < 300) return products;
  }
}

export async function staffData(db: SupabaseClient, section: AdminSection): Promise<AdminData> {
  const products = section === "dashboard" || section === "products" || section === "inventory" ? inventory(db) : Promise.resolve([]);
  const orderQuery = db.from("orders").select("reference,method,subtotal,fee,total,status,created_at,address,notes,customers(name,phone),order_items(sku, name, size, price, quantity)")
    .gte("created_at", section === "dashboard" ? new Date(Date.now() - 30 * 86400000).toISOString() : "1970-01-01").order("created_at", { ascending: false });
  const requestQuery = db.from("service_requests").select("reference,service_id,service_group,status,estimate,final_charge,created_at,notes,visit,specifications,poster,customers(name,phone),printing_attachments(path)")
    .in("service_group", section === "printing" ? ["printing"] : section === "services" ? ["online"] : ["printing", "online"])
    .gte("created_at", section === "dashboard" ? new Date(Date.now() - 30 * 86400000).toISOString() : "1970-01-01").order("created_at", { ascending: false });
  const serviceQuery = db.from("service_definitions").select("data").order("id");
  async function pages<T>(load: (offset: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
    const rows: T[] = [];
    for (let offset = 0; ; offset += 200) {
      const result = await load(offset);
      if (result.error || !result.data) throw new Error("Staff records unavailable");
      rows.push(...result.data);
      if (result.data.length < 200) return rows;
    }
  }
  const [catalogue, orders, requests, services] = await Promise.all([
    products,
    section === "orders" || section === "dashboard" ? pages(offset => orderQuery.range(offset, offset + 199)) : [],
    section === "printing" || section === "services" || section === "dashboard" ? pages(offset => requestQuery.range(offset, offset + 199)) : [],
    section === "services" || section === "settings" || section === "printing" ? pages(offset => serviceQuery.range(offset, offset + 199)) : []
  ]);
  const one = <T,>(value: T | T[]) => Array.isArray(value) ? value[0] : value;
  return {
    products: catalogue, services: services.map(row => serviceSchema.parse(row.data)),
    orders: orders.map(row => ({
      reference: row.reference, method: row.method, subtotal: row.subtotal, fee: row.fee, total: row.total,
      status: row.status, createdAt: row.created_at, address: row.address, notes: row.notes,
      name: one(row.customers)?.name, phone: one(row.customers)?.phone, lines: row.order_items
    })),
    requests: requests.map(row => ({
      reference: row.reference, service: row.service_id, group: row.service_group, status: row.status,
      createdAt: row.created_at, estimate: row.estimate, finalCharge: row.final_charge, notes: row.notes, visit: row.visit,
      spec: row.specifications, poster: row.poster, name: one(row.customers)?.name, phone: one(row.customers)?.phone,
      filePath: one(row.printing_attachments)?.path
    }))
  };
}
