alter table public.rc_service_fees
  add column rc_number text check (rc_number is null or rc_number ~ '^[0-9]{1,20}$'),
  add column rc_court text check (rc_court is null or char_length(btrim(rc_court)) between 1 and 160),
  add column operation_kind text check (operation_kind is null or char_length(btrim(operation_kind)) between 1 and 100);

grant insert (rc_number,rc_court,operation_kind)
  on public.rc_service_fees to authenticated;

-- Column-level projection for the history. Staff cannot read the fee amount.
grant select (visit_id,rc_number,rc_court,operation_kind,business_date,created_at)
  on public.rc_service_fees to authenticated;
create policy "Operators see their RC operations"
  on public.rc_service_fees for select to authenticated
  using (owner_id=(select auth.uid()) and exists(select 1 from public.profiles where id=(select auth.uid())));
create index rc_operations_number_by_owner
  on public.rc_service_fees (owner_id,rc_number,created_at desc);
