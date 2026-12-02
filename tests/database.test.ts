import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { demoData } from "../lib/demo";
import type { Order } from "../lib/model";

test("database migrations enforce RLS and transact orders, inventory and requests", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    grant usage on schema auth to public;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit integer, allowed_mime_types text[]);
    create table storage.objects(bucket_id text, name text, created_at timestamptz default now());
    grant usage on schema storage to anon, authenticated, service_role;
    grant select, insert on storage.objects to anon, authenticated, service_role;
    alter table storage.objects enable row level security;
    create policy fixture_permissive_storage on storage.objects for all using (true) with check (true);
    insert into storage.objects (bucket_id,name) values ('print-documents','qa-private.pdf'),('product-photos','qa-public.webp');
  `);
  for (const filename of ["202612010001_store.sql", "202612010002_operations.sql", "202612010003_quote_guard.sql", "202612020001_checkout_quote_and_storage.sql"]) {
    await db.exec(await readFile(new URL(`../supabase/migrations/${filename}`, import.meta.url), "utf8"));
  }
  const staff = "11111111-1111-4111-8111-111111111111";
  const visitor = "22222222-2222-4222-8222-222222222222";
  await db.query("insert into auth.users values ($1),($2)", [staff, visitor]);
  await db.query("insert into public.admin_profiles(user_id) values ($1)", [staff]);
  const thums = demoData.products.find(item => item.id === "thums-up")!;
  const sprite = demoData.products.find(item => item.id === "sprite")!;
  const milk = demoData.products.find(item => item.id === "sangam-milk")!;
  await db.exec(`set role authenticated; set "request.jwt.claim.sub" = '${visitor}';`);
  await assert.rejects(db.query("select public.upsert_shop_products($1::jsonb)", [JSON.stringify([thums])]));
  await assert.rejects(db.query("select public.place_order('{}'::jsonb)"));
  await assert.rejects(db.query("select public.place_quoted_order('{}'::jsonb, 0)"));
  await assert.rejects(db.query("select public.place_checked_order('{}'::jsonb, '{}'::jsonb)"));
  await assert.rejects(db.query("select public.print_storage_is_restricted()"));
  assert.equal((await db.query("select * from public.admin_profiles")).rows.length, 0);
  await db.exec(`set "request.jwt.claim.sub" = '${staff}';`);
  await db.query("select public.upsert_shop_products($1::jsonb)", [JSON.stringify([thums, sprite, { ...milk, active: false }])]);
  await db.query("select public.save_shop_config('settings',$1::jsonb)", [JSON.stringify(demoData.settings)]);
  await db.query("select public.save_shop_config('service',$1::jsonb)", [JSON.stringify(demoData.services.find(service => service.id === "xerox"))]);
  const sorted = await db.query<{ data: { updatedAt: string } }>("select data from public.staff_products where id='thums-up'");
  await db.exec("set role anon");
  assert.equal((await db.query("select * from public.public_products")).rows.length, 2);
  await assert.rejects(db.query("select * from public.customers"));
  await assert.rejects(db.query("select * from public.printing_attachments"));
  await assert.rejects(db.query("select * from public.staff_products"));
  assert.deepEqual((await db.query("select bucket_id from storage.objects")).rows, [{ bucket_id: "product-photos" }]);
  await assert.rejects(db.query("insert into storage.objects (bucket_id,name) values ('print-documents','forbidden.pdf')"));
  await db.exec("set role service_role");
  assert.equal((await db.query<{ restricted: boolean }>("select public.print_storage_is_restricted() as restricted")).rows[0].restricted, true);
  assert.equal((await db.query("select * from storage.objects where bucket_id = 'print-documents'")).rows.length, 1);
  await db.exec("reset role; begin; alter table storage.objects disable row level security; set role service_role");
  assert.equal((await db.query<{ restricted: boolean }>("select public.print_storage_is_restricted() as restricted")).rows[0].restricted, false);
  await db.exec("rollback; set role service_role");
  const check = { key: crypto.randomUUID(), lines: [{ sku: "THUMS-UP-3", quantity: 2 }], name: "Sample", phone: "9999999999",
    address: "Sample address", notes: "", method: "delivery", payment: "cod", total: 1 };
  const order = async (input: typeof check, quotedTotal = 22000) => (await db.query<{ order: Order }>(
    "select public.place_quoted_order($1::jsonb, $2) as order", [JSON.stringify(input), quotedTotal])).rows[0].order;
  await assert.rejects(order(check, 21999), { code: "P0002" });
  const expected = { total: 22000, deliveryFee: 3000, lines: [{ sku: "THUMS-UP-3", unitPrice: 9500 }] };
  const checked = async (quote = expected) => (await db.query<{ order: Order }>(
    "select public.place_checked_order($1::jsonb, $2::jsonb) as order", [JSON.stringify(check), JSON.stringify(quote)])).rows[0].order;
  await assert.rejects(checked({ ...expected, deliveryFee: 2000 }), { code: "P0002" });
  await assert.rejects(checked({ ...expected, lines: [{ sku: "THUMS-UP-3", unitPrice: 9000 }] }), { code: "P0002" });
  assert.equal((await db.query("select * from public.orders")).rows.length, 0);
  assert.equal((await db.query("select * from public.customers")).rows.length, 0);
  const first = await checked();
  assert.equal(first.subtotal, 19000);
  assert.equal(first.total, 22000);
  assert.equal((await order(check)).reference, first.reference);
  assert.equal((await checked()).reference, first.reference);
  await assert.rejects(order({ ...check, address: "Other address" }));
  await assert.rejects(order({ ...check, key: crypto.randomUUID(), lines: [{ sku: "SPRITE-1", quantity: 1 }, { sku: "THUMS-UP-3", quantity: 99 }] }));
  const stock = (sku: string) => db.query<{ stock: number }>("select stock from public.inventory where sku = $1", [sku]).then(result => result.rows[0].stock);
  assert.equal(await stock("THUMS-UP-3"), thums.variants[2].stock - 2);
  assert.equal(await stock("SPRITE-1"), sprite.variants[0].stock);
  assert.equal((await db.query("select * from public.orders")).rows.length, 1);
  const service = { key: crypto.randomUUID(), service: "xerox", name: "Sample", phone: "9999999999", visit: "", notes: "", spec: { size: "a4", pages: 2, copies: 1 } };
  const enqueue = async (path: string) => (await db.query<{ receipt: { reference: string; filePath: string } }>(
    "select public.insert_service_request($1::jsonb,400,$2) as receipt", [JSON.stringify(service), path])).rows[0].receipt;
  const receipt = await enqueue("sample.pdf");
  assert.deepEqual(await enqueue("retry.pdf"), receipt);
  assert.equal((await db.query("select * from public.printing_attachments")).rows.length, 1);
  await db.exec(`set role authenticated; set "request.jwt.claim.sub" = '${staff}';`);
  await assert.rejects(db.query("select public.upsert_shop_products($1::jsonb)", [JSON.stringify([{ ...thums, updatedAt: sorted.rows[0].data.updatedAt }])]));
  await assert.rejects(db.query("select public.change_order_status($1,'completed')", [first.reference]));
  await db.query("select public.change_order_status($1,'cancelled')", [first.reference]);
  assert.equal(await stock("THUMS-UP-3"), thums.variants[2].stock);
  await assert.rejects(db.query("select public.change_order_status($1,'cancelled')", [first.reference]));
  assert.equal(await stock("THUMS-UP-3"), thums.variants[2].stock);
  await db.query("select public.change_request_status($1,'reviewing',500)", [receipt.reference]);
  assert((await db.query("select * from public.audit_logs")).rows.length >= 5);
  await db.exec(`set "request.jwt.claim.sub" = '${visitor}';`);
  assert.equal((await db.query("select * from public.orders")).rows.length, 0);
  assert.equal((await db.query("select * from public.service_requests")).rows.length, 0);
});
