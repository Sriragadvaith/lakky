begin;

create table public.categories (id text primary key, name jsonb not null);
create table public.subcategories (category_id text references public.categories, name text, primary key (category_id, name));
create table public.brands (name text primary key);
create table public.products (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category_id text not null references public.categories,
  subcategory text not null,
  brand text not null references public.brands,
  data jsonb not null,
  active boolean not null default false,
  updated_at timestamptz not null default now(),
  foreign key (category_id, subcategory) references public.subcategories(category_id,name)
);
create index products_category on public.products(category_id, active);
create index products_brand on public.products(brand);
create table public.product_variants (
  sku text primary key check (sku ~ '^[A-Z0-9_-]+$'),
  product_id text not null references public.products,
  barcode text,
  size text not null,
  price integer not null check (price between 0 and 100000000),
  mrp integer check (mrp between price and 100000000),
  active boolean not null default false,
  position integer not null default 0,
  updated_at timestamptz not null default now()
);
create index variants_product on public.product_variants(product_id);
create unique index variants_barcode on public.product_variants(barcode) where barcode is not null;
create table public.product_images (product_id text references public.products, position int, path text not null, primary key(product_id,position));
create table public.inventory (
  sku text primary key references public.product_variants,
  stock integer not null check (stock between 0 and 1000000),
  low_stock integer not null default 5 check (low_stock between 0 and 1000000),
  updated_at timestamptz not null default now()
);
create table public.customers (id bigint generated always as identity primary key, name text not null, phone text not null, created_at timestamptz not null default now());
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  submission_key uuid not null unique,
  fingerprint text not null,
  reference text not null unique default ('SGS-' || upper(left(replace(gen_random_uuid()::text,'-',''),16))),
  customer_id bigint references public.customers,
  method text not null check (method in ('pickup','delivery')),
  payment text not null check ((method = 'pickup' and payment = 'at-shop') or (method = 'delivery' and payment = 'cod')),
  address text, notes text,
  subtotal bigint not null check (subtotal >= 0),
  fee integer not null check (fee >= 0),
  total bigint generated always as (subtotal + fee) stored,
  status text not null default 'requested' check (status in ('requested','confirmed','preparing','ready','out-for-delivery','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_status_date on public.orders(status, created_at desc);
create index orders_customer on public.orders(customer_id);
create table public.order_items (
  order_id uuid references public.orders on delete cascade,
  sku text references public.product_variants,
  name text not null,
  size text not null,
  price integer not null check (price >= 0),
  quantity integer not null check (quantity between 1 and 99),
  primary key (order_id, sku)
);
create table public.service_definitions (id text primary key, data jsonb not null, active boolean not null default false);
create table public.service_pricing (id text primary key, data jsonb not null);
create table public.shop_settings (id text primary key, data jsonb not null);
create table public.service_requests (
  id uuid primary key default gen_random_uuid(), submission_key uuid not null unique, fingerprint text not null,
  reference text not null unique default ('SRV-' || upper(left(replace(gen_random_uuid()::text,'-',''),16))),
  service_id text not null references public.service_definitions,
  service_group text not null check (service_group in ('printing','online')),
  customer_id bigint references public.customers,
  specifications jsonb, poster jsonb, notes text, visit text,
  estimate bigint check (estimate >= 0), final_charge bigint check (final_charge >= 0),
  status text not null default 'requested' check (status in ('requested','reviewing','ready','completed','cancelled')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- A shared request table keeps the workflow atomic, with separate reporting views.
create index service_requests_group_date on public.service_requests(service_group, created_at desc);
create index service_requests_customer on public.service_requests(customer_id);
create table public.printing_attachments (
  request_id uuid primary key references public.service_requests on delete cascade,
  path text not null unique, created_at timestamptz not null default now()
);
create index attachment_age on public.printing_attachments(created_at);
create table public.admin_profiles (user_id uuid primary key references auth.users on delete cascade, created_at timestamptz not null default now());
create table public.audit_logs (
  id bigint generated always as identity primary key, actor uuid, action text not null,
  entity_id text not null, created_at timestamptz not null default now()
);
create table public.request_limits (
  fingerprint text, action text, window_start timestamptz, request_count integer not null check(request_count > 0),
  primary key (fingerprint, action, window_start)
);

create function public.is_staff() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.admin_profiles where user_id = auth.uid())
$$;
revoke execute on function public.is_staff() from public;
grant execute on function public.is_staff() to authenticated;

do $$
declare tbl text;
begin
  foreach tbl in array array['categories','subcategories','brands','products','product_variants','product_images','inventory',
    'customers','orders','order_items','service_definitions','service_pricing','shop_settings','service_requests',
    'printing_attachments','admin_profiles','audit_logs','request_limits']
  loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on table public.%I from anon, authenticated', tbl);
    execute format('grant all on table public.%I to service_role', tbl);
  end loop;
  foreach tbl in array array['categories','subcategories','brands','products','product_variants','product_images','inventory',
    'customers','orders','order_items','service_requests','printing_attachments','audit_logs']
  loop
    execute format('grant select on table public.%I to authenticated', tbl);
    execute format('create policy staff_read on public.%I for select to authenticated using ((select public.is_staff()))', tbl);
  end loop;
end $$;
grant select on public.shop_settings, public.service_pricing, public.service_definitions to anon, authenticated;
create policy settings_read on public.shop_settings for select using (id = 'main');
create policy rates_read on public.service_pricing for select using (id = 'printing');
create policy services_read on public.service_definitions for select to anon using (active);
create policy staff_services_read on public.service_definitions for select to authenticated using (active or (select public.is_staff()));
grant select on public.admin_profiles to authenticated;
create policy staff_self on public.admin_profiles for select to authenticated using (user_id = (select auth.uid()));

create view public.staff_products with (security_invoker = true) as
select p.id, p.active, p.data || jsonb_strip_nulls(jsonb_build_object(
  'id', p.id, 'active', p.active, 'department', p.category_id, 'subcategory',p.subcategory,'brand',p.brand,'updatedAt',greatest(p.updated_at,packs.inventory_updated_at),
  'image', pics.paths->>0, 'images', pics.paths, 'variants', coalesce(packs.variants,'[]'::jsonb))) as data
from public.products p
left join lateral (select jsonb_agg(i.path order by i.position) as paths from public.product_images i where i.product_id = p.id) pics on true
left join lateral (
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('sku',v.sku,'barcode',v.barcode,'size',v.size,'price',v.price,
    'mrp',v.mrp,'active',v.active,'stock',i.stock,'lowStock',i.low_stock)) order by v.position,v.sku) variants,
    max(i.updated_at) inventory_updated_at
  from public.product_variants v join public.inventory i using(sku) where v.product_id = p.id
) packs on true;
revoke all on public.staff_products from anon, authenticated;
grant select on public.staff_products to authenticated, service_role;

-- The public view exposes an explicit, filtered projection. Security of the
-- private tables does not depend on clients applying filters to their queries.
create view public.public_products with (security_barrier = true) as
select p.id, p.data || jsonb_strip_nulls(jsonb_build_object(
  'id',p.id,'active',p.active,'department',p.category_id,'subcategory',p.subcategory,'brand',p.brand,
  'updatedAt',greatest(p.updated_at,packs.inventory_updated_at),'image',pics.paths->>0,'images',pics.paths,
  'variants',packs.variants)) as data
from public.products p
left join lateral (select jsonb_agg(i.path order by i.position) as paths from public.product_images i where i.product_id = p.id) pics on true
join lateral (
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('sku',v.sku,'size',v.size,'price',v.price,
    'mrp',v.mrp,'active',v.active,'stock',i.stock,'lowStock',i.low_stock)) order by v.position,v.sku) variants,
    max(i.updated_at) inventory_updated_at
  from public.product_variants v join public.inventory i using(sku) where v.product_id = p.id and v.active
) packs on packs.variants is not null
where p.active;
revoke all on public.public_products from anon, authenticated;
grant select on public.public_products to anon, authenticated, service_role;

create view public.printing_requests with (security_invoker = true) as select * from public.service_requests where service_group = 'printing';
create view public.online_service_requests with (security_invoker = true) as select * from public.service_requests where service_group = 'online';
revoke all on public.printing_requests, public.online_service_requests from anon,authenticated;
grant select on public.printing_requests, public.online_service_requests to authenticated,service_role;

create function public.allow_request(fingerprint text, action text, request_limit integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare used integer;
begin
  insert into public.request_limits values (fingerprint, action, date_trunc('minute', now()) - make_interval(mins => extract(minute from now())::int % 10), 1)
  on conflict on constraint request_limits_pkey do update set request_count = public.request_limits.request_count + 1
  returning request_count into used;
  return used <= request_limit;
end $$;

create function public.order_result(order_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('reference',o.reference,'method',o.method,'subtotal',o.subtotal,'fee',o.fee,'total',o.total,
    'status',o.status,'createdAt',o.created_at,'lines',(select jsonb_agg(jsonb_build_object(
      'sku',i.sku,'name',i.name,'size',i.size,'quantity',i.quantity,'price',i.price) order by i.sku) from public.order_items i where i.order_id = o.id))
  from public.orders o where o.id = order_result.order_id
$$;

create function public.place_order(submission jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  idempotency uuid := (submission->>'key')::uuid;
  request_hash text := md5(submission::text);
  shop jsonb;
  line record;
  saved public.orders;
  customer bigint;
  order_subtotal bigint := 0;
  fee integer := 0;
  snapshots jsonb := '[]'::jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended(idempotency::text, 0));
  select * into saved from public.orders where submission_key = idempotency;
  if found then
    if saved.fingerprint <> request_hash then raise exception 'different submission'; end if;
    return public.order_result(saved.id);
  end if;
  select data into shop from public.shop_settings where id = 'main';
  if not coalesce((shop->>'open')::boolean,false) then raise exception 'store closed'; end if;
  if submission->>'method' = 'delivery' then
    if not (coalesce((shop->>'delivery')::boolean,false) and coalesce((shop->>'cod')::boolean,false)) then raise exception 'delivery closed'; end if;
    fee := (shop->>'deliveryFee')::integer;
  end if;
  if jsonb_array_length(submission->'lines') not between 1 and 40 then raise exception 'invalid cart'; end if;
  for line in
    select d.sku, d.quantity, v.size, v.price, i.stock, p.data->'name'->>'en' as name
    from jsonb_to_recordset(submission->'lines') as d(sku text, quantity integer)
    join public.product_variants v on v.sku = d.sku and v.active
    join public.inventory i on i.sku = v.sku
    join public.products p on p.id = v.product_id and p.active
    order by v.sku for update of i
  loop
    if line.quantity not between 1 and 99 or line.stock < line.quantity then raise exception 'stock unavailable'; end if;
    order_subtotal := order_subtotal + line.price::bigint * line.quantity;
    snapshots := snapshots || jsonb_build_array(to_jsonb(line));
  end loop;
  if jsonb_array_length(snapshots) <> jsonb_array_length(submission->'lines')
    or (select count(distinct value->>'sku') from jsonb_array_elements(snapshots)) <> jsonb_array_length(snapshots) then raise exception 'invalid variant'; end if;
  insert into public.customers(name,phone) values (submission->>'name',submission->>'phone') returning id into customer;
  insert into public.orders(submission_key,fingerprint,customer_id,method,payment,address,notes,subtotal,fee)
    values (idempotency,request_hash,customer,submission->>'method',submission->>'payment',nullif(submission->>'address',''),nullif(submission->>'notes',''),order_subtotal,fee)
    returning * into saved;
  for line in select * from jsonb_to_recordset(snapshots) as d(sku text,quantity integer,price integer,size text,name text)
  loop
    update public.inventory set stock = stock - line.quantity, updated_at = now() where sku = line.sku;
    insert into public.order_items values(saved.id,line.sku,line.name,line.size,line.price,line.quantity);
  end loop;
  return public.order_result(saved.id);
end $$;

create function public.insert_service_request(submission jsonb, estimated_charge bigint, attached_path text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  idempotency uuid := (submission->>'key')::uuid;
  request_hash text := md5(submission::text);
  target public.service_requests;
  svc jsonb;
  customer bigint;
  file_path text;
begin
  perform pg_advisory_xact_lock(hashtextextended(idempotency::text, 1));
  select * into target from public.service_requests where submission_key = idempotency;
  if found then
    if target.fingerprint <> request_hash then raise exception 'different submission'; end if;
    select path into file_path from public.printing_attachments where request_id = target.id;
    return jsonb_build_object('reference',target.reference,'filePath',file_path);
  end if;
  select data into svc from public.service_definitions where id = submission->>'service' and active;
  if svc is null or not coalesce((select (data->>'open')::boolean from public.shop_settings where id = 'main'),false) then raise exception 'closed'; end if;
  insert into public.customers(name,phone) values (submission->>'name',submission->>'phone') returning id into customer;
  insert into public.service_requests(submission_key,fingerprint,service_id,service_group,customer_id,specifications,poster,notes,visit,estimate)
    values (idempotency,request_hash,submission->>'service',svc->>'group',customer,submission->'spec',submission->'poster',
      nullif(submission->>'notes',''),nullif(submission->>'visit',''),estimated_charge) returning * into target;
  if attached_path is not null then
    if svc->>'group' <> 'printing' then raise exception 'invalid attachment'; end if;
    insert into public.printing_attachments(request_id,path) values (target.id,attached_path);
  end if;
  return jsonb_build_object('reference',target.reference,'filePath',attached_path);
end $$;

create function public.upsert_shop_product(item jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  pack jsonb; product_key text := item->>'id'; category text := item->>'department';
  variant_position int := 0; photo text; image_position int := 0; pack_sku text;
begin
  if not (select public.is_staff()) then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.brands values (item->>'brand') on conflict do nothing;
  insert into public.subcategories values (category,item->>'subcategory') on conflict do nothing;
  insert into public.products(id,category_id,subcategory,brand,data,active) values (
    product_key,category,item->>'subcategory',item->>'brand',
    jsonb_strip_nulls(jsonb_build_object('name',item->'name','aliases',item->'aliases','description',item->'description','featured',item->'featured')),
    (item->>'active')::boolean)
  on conflict(id) do update set category_id = excluded.category_id, subcategory = excluded.subcategory,
    brand = excluded.brand, data = excluded.data, active = excluded.active, updated_at = now();
  perform 1 from public.inventory where sku in (select sku from public.product_variants where product_id = product_key) order by sku for update;
  update public.product_variants set active = false where product_id = product_key;
  for pack in select value from jsonb_array_elements(item->'variants')
  loop
    pack_sku := upper(pack->>'sku');
    insert into public.product_variants(sku,product_id,barcode,size,price,mrp,active,position)
      values (pack_sku,product_key,nullif(pack->>'barcode',''),pack->>'size',(pack->>'price')::int,(pack->>'mrp')::int,(pack->>'active')::boolean,variant_position)
    on conflict(sku) do update set barcode=excluded.barcode,size=excluded.size,price=excluded.price,mrp=excluded.mrp,
      active=excluded.active,position=excluded.position,updated_at=now()
    where public.product_variants.product_id = product_key;
    if not found then raise exception 'sku already assigned' using errcode='23505'; end if;
    insert into public.inventory(sku,stock,low_stock) values(pack_sku,(pack->>'stock')::int,(pack->>'lowStock')::int)
      on conflict(sku) do update set stock=excluded.stock,low_stock=excluded.low_stock,updated_at=now();
    variant_position := variant_position + 1;
  end loop;
  delete from public.product_images where product_id = product_key;
  for photo in select distinct on (value) value from jsonb_array_elements_text(
    (case when nullif(item->>'image','') is null then '[]'::jsonb else jsonb_build_array(item->>'image') end)
    || coalesce(item->'images','[]'::jsonb)) with ordinality as images(value,position) order by value,position
  loop
    insert into public.product_images values(product_key,
      case when photo = item->>'image' then -1 else image_position end, photo);
    image_position := image_position + 1;
  end loop;
  insert into public.audit_logs(actor,action,entity_id) values(auth.uid(),'product.save',product_key);
end $$;

create function public.change_order_status(order_ref text, next_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare target public.orders;
begin
  if not (select public.is_staff()) then raise exception 'forbidden' using errcode='42501'; end if;
  select * into target from public.orders where reference = order_ref for update;
  if not found then raise exception 'unknown order'; end if;
  if not coalesce(case target.status
    when 'requested' then next_status in ('confirmed','cancelled')
    when 'confirmed' then next_status in ('preparing','cancelled')
    when 'preparing' then next_status in ('cancelled',case when target.method='pickup' then 'ready' else 'out-for-delivery' end)
    when 'ready' then next_status in ('completed','cancelled')
    when 'out-for-delivery' then next_status in ('completed','cancelled')
    else false end,false) then raise exception 'invalid transition'; end if;
  if next_status = 'cancelled' then
    perform 1 from public.inventory where sku in (select sku from public.order_items where order_id = target.id) order by sku for update;
    update public.inventory i set stock = i.stock + line.quantity, updated_at = now()
      from public.order_items line where line.order_id = target.id and i.sku = line.sku;
  end if;
  update public.orders set status = next_status, updated_at = now() where id = target.id;
  insert into public.audit_logs(actor,action,entity_id) values(auth.uid(),'order.'||next_status,order_ref);
end $$;

create function public.change_request_status(request_ref text, next_status text, charge bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare target public.service_requests;
begin
  if not (select public.is_staff()) then raise exception 'forbidden' using errcode='42501'; end if;
  select * into target from public.service_requests where reference = request_ref for update;
  if not found then raise exception 'unknown request'; end if;
  if next_status <> target.status and not coalesce(case target.status
    when 'requested' then next_status in ('reviewing','cancelled') when 'reviewing' then next_status in ('ready','cancelled')
    when 'ready' then next_status in ('completed','cancelled') else false end,false) then raise exception 'invalid transition'; end if;
  update public.service_requests set status = next_status, final_charge = charge, updated_at = now() where id = target.id;
  insert into public.audit_logs(actor,action,entity_id) values(auth.uid(),'request.'||next_status,request_ref);
end $$;

create function public.save_shop_config(kind text, item jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare entity text;
begin
  if not (select public.is_staff()) then raise exception 'forbidden' using errcode = '42501'; end if;
  case kind
    when 'settings' then entity := 'main'; update public.shop_settings set data = item where id = entity;
    when 'rates' then entity := 'printing'; update public.service_pricing set data = item where id = entity;
    when 'service' then entity := item->>'id';
      insert into public.service_definitions values(entity,item,(item->>'active')::boolean)
      on conflict(id) do update set data = excluded.data, active = excluded.active;
    else raise exception 'unknown configuration';
  end case;
  insert into public.audit_logs(actor,action,entity_id) values(auth.uid(),kind||'.save',entity);
end $$;

revoke execute on function public.allow_request(text,text,integer), public.place_order(jsonb), public.order_result(uuid),
  public.insert_service_request(jsonb,bigint,text), public.upsert_shop_product(jsonb), public.change_order_status(text,text),
  public.change_request_status(text,text,bigint), public.save_shop_config(text,jsonb) from public, anon, authenticated;
grant execute on function public.allow_request(text,text,integer), public.place_order(jsonb), public.insert_service_request(jsonb,bigint,text) to service_role;
grant execute on function public.upsert_shop_product(jsonb), public.change_order_status(text,text),
  public.change_request_status(text,text,bigint), public.save_shop_config(text,jsonb) to authenticated;

-- Applications create short-lived attachment downloads after checking staff
-- membership. Neither anon nor ordinary authenticated users have bucket access.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('print-documents','print-documents',false,3145728,array['application/pdf','image/png','image/jpeg']),
       ('product-photos','product-photos',true,3145728,array['image/png','image/jpeg','image/webp'])
on conflict(id) do nothing;

insert into public.categories values
  ('groceries','{"en":"Kirana & Groceries","te":"కిరాణా సరుకులు"}'),
  ('sangam-dairy','{"en":"Sangam Dairy","te":"సంగం డెయిరీ"}'),
  ('beverages','{"en":"Cold Beverages","te":"శీతల పానీయాలు"}'),
  ('chocolates','{"en":"Chocolates & Sweets","te":"చాక్లెట్లు మరియు మిఠాయిలు"}'),
  ('stationery','{"en":"Stationery","te":"స్టేషనరీ"}'),
  ('snacks','{"en":"Biscuits & Snacks","te":"బిస్కెట్లు మరియు చిరుతిళ్లు"}'),
  ('personal-care','{"en":"Personal Care","te":"వ్యక్తిగత సంరక్షణ"}'),
  ('household','{"en":"Household Cleaning","te":"గృహ శుభ్రత"}'),
  ('oils-ghee','{"en":"Cooking Oils & Ghee","te":"వంట నూనెలు మరియు నెయ్యి"}');
insert into public.shop_settings values ('main', '{
  "name":"Smart General Store","teluguName":"స్మార్ట్ జనరల్ స్టోర్","location":"India","address":"","hours":"",
  "phone":"","whatsapp":"","logo":"","delivery":false,"deliveryArea":"","deliveryFee":0,"cod":false,"open":false,"uploads":false,
  "headline":{"en":"Everything You Need.|All Under One Roof.","te":"మీకు కావాల్సినవన్నీ.|ఒకే చోట."},
  "subhead":{"en":"From everyday essentials to digital solutions.","te":"రోజువారీ అవసరాల నుంచి డిజిటల్ పరిష్కారాల వరకు."},
  "featuredDepartments":["groceries","sangam-dairy","beverages","chocolates","stationery"],"defaultLanguage":"en"
}');
insert into public.service_pricing values ('printing','{"a4Mono":0,"a4Colour":0,"a3Mono":0,"a3Colour":0,"duplexBySheet":false}');
commit;
