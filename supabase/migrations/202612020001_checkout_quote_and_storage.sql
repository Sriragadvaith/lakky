begin;

-- Restrictive policies are ANDed with permissive policies. An unrelated broad
-- storage policy must never grant a browser direct access to customer files.
create policy print_documents_server_only on storage.objects as restrictive
for all to anon, authenticated
using (bucket_id is distinct from 'print-documents')
with check (bucket_id is distinct from 'print-documents');

update storage.buckets
set public = false,
    file_size_limit = 3145728,
    allowed_mime_types = array['application/pdf','image/jpeg','image/png']
where id = 'print-documents';

create function public.print_storage_is_restricted() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from pg_catalog.pg_policies p
    join pg_catalog.pg_namespace n on n.nspname = p.schemaname
    join pg_catalog.pg_class c on c.relnamespace = n.oid and c.relname = p.tablename
    where p.schemaname = 'storage' and p.tablename = 'objects' and c.relrowsecurity
      and p.policyname = 'print_documents_server_only' and p.permissive = 'RESTRICTIVE' and p.cmd = 'ALL'
      and p.roles @> array['anon','authenticated']::name[]
      and p.qual = '(bucket_id IS DISTINCT FROM ''print-documents''::text)'
      and p.with_check = p.qual
  )
$$;
revoke execute on function public.print_storage_is_restricted() from public, anon, authenticated;
grant execute on function public.print_storage_is_restricted() to service_role;

-- The previous function remains available for an application rollback.
-- Both functions execute in one transaction. An unapproved component change
-- rolls back customer/order rows as well as any stock reservation.
create function public.place_checked_order(submission jsonb, expected jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare receipt jsonb; actual_lines jsonb; expected_lines jsonb;
begin
  receipt := public.place_quoted_order(submission, (expected->>'total')::bigint);
  select jsonb_agg(jsonb_build_object(
      'sku', line->>'sku', 'unitPrice', (line->>'price')::bigint
    ) order by line->>'sku')
    into actual_lines
    from jsonb_array_elements(receipt->'lines') as line;
  select jsonb_agg(line order by line->>'sku')
    into expected_lines
    from jsonb_array_elements(expected->'lines') as line;
  if (receipt->>'fee')::bigint is distinct from (expected->>'deliveryFee')::bigint
     or actual_lines is distinct from expected_lines then
    raise exception 'the quoted delivery fee or a unit price changed' using errcode = 'P0002';
  end if;
  return receipt;
end $$;
revoke execute on function public.place_checked_order(jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.place_checked_order(jsonb,jsonb) to service_role;

commit;
