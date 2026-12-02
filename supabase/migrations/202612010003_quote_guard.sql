begin;
create function public.place_quoted_order(submission jsonb, quoted_total bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare receipt jsonb;
begin
  receipt := public.place_order(submission);
  -- This check runs in the same transaction as the stock reservation.
  if (receipt->>'total')::bigint is distinct from quoted_total then
    raise exception 'the quoted order total changed' using errcode = 'P0002';
  end if;
  return receipt;
end $$;
revoke execute on function public.place_quoted_order(jsonb,bigint) from public, anon, authenticated;
grant execute on function public.place_quoted_order(jsonb,bigint) to service_role;
commit;
