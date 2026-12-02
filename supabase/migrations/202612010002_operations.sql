begin;
create function public.upsert_shop_products(items jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare item jsonb; last_edit timestamptz;
begin
  if not (select public.is_staff()) then raise exception 'forbidden' using errcode='42501'; end if;
  if jsonb_array_length(items) not between 1 and 150 then raise exception 'invalid batch'; end if;
  for item in select value from jsonb_array_elements(items) order by value->>'id'
  loop
    if item ? 'updatedAt' then
      perform 1 from public.products where id = item->>'id' for update;
      perform 1 from public.inventory where sku in (select sku from public.product_variants where product_id = item->>'id') order by sku for update;
      select greatest(p.updated_at,max(i.updated_at)) into last_edit from public.products p
        left join public.product_variants v on v.product_id=p.id left join public.inventory i on i.sku=v.sku
        where p.id=item->>'id' group by p.updated_at;
      if last_edit is distinct from (item->>'updatedAt')::timestamptz then raise exception 'inventory changed' using errcode='40001'; end if;
    end if;
    perform public.upsert_shop_product(item);
  end loop;
end $$;
revoke execute on function public.upsert_shop_products(jsonb) from public, anon;
revoke execute on function public.upsert_shop_product(jsonb) from authenticated;
grant execute on function public.upsert_shop_products(jsonb) to authenticated;

-- The owner can configure this scheduled operation on the application host.
create function public.clear_expired_contact_data() returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set address=null, notes=null, customer_id=null
    where updated_at < now()-interval '180 days' and status in ('completed','cancelled') and customer_id is not null;
  update public.service_requests set notes=null, visit=null, customer_id=null
    where updated_at < now()-interval '180 days' and status in ('completed','cancelled') and customer_id is not null;
  delete from public.customers c where c.created_at < now()-interval '180 days'
    and not exists(select 1 from public.orders o where o.customer_id=c.id)
    and not exists(select 1 from public.service_requests r where r.customer_id=c.id);
  delete from public.request_limits where window_start < now()-interval '1 day';
end $$;
revoke execute on function public.clear_expired_contact_data() from public, anon, authenticated;
grant execute on function public.clear_expired_contact_data() to service_role;

create function public.orphan_print_documents() returns table(path text)
language sql security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id='print-documents' and o.created_at < now()-interval '1 day'
  and not exists(select 1 from public.printing_attachments a where a.path=o.name)
  order by o.created_at limit 350
$$;
revoke execute on function public.orphan_print_documents() from public, anon, authenticated;
grant execute on function public.orphan_print_documents() to service_role;
commit;
