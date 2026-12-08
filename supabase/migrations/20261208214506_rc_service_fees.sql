create table public.rc_service_fees (
  owner_id uuid not null default auth.uid() references public.profiles(id),
  visit_id uuid not null,
  service_fee numeric(10,2) not null check (service_fee >= 0 and service_fee <> 'NaN'::numeric),
  created_at timestamptz not null default now(),
  business_date date generated always as ((created_at at time zone 'Africa/Casablanca')::date) stored,
  primary key (owner_id,visit_id)
);
alter table public.rc_service_fees enable row level security;
revoke all on public.rc_service_fees from public, anon, authenticated;
grant insert (visit_id,service_fee) on public.rc_service_fees to authenticated;
create policy "Approved operators record their RC fees"
  on public.rc_service_fees for insert to authenticated
  with check (owner_id=(select auth.uid()) and exists(select 1 from public.profiles where id=(select auth.uid())));
create index rc_service_fees_by_date on public.rc_service_fees (business_date);

create or replace function public.ancfcc_service_summary(period_start date, period_end date, period_grouping text)
returns table (period date, service text, dossiers bigint, fees numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin') then
    raise exception 'Statistiques financières réservées aux administrateurs.' using errcode = '42501';
  end if;

  return query
    with fee_entries as (
      select r.business_date, r.service, r.service_fee
      from public.ancfcc_service_register r
      where r.business_date >= period_start and r.business_date < period_end
      union all
      select r.business_date, 'commercial_register'::text, r.service_fee
      from public.rc_service_fees r
      where r.business_date >= period_start and r.business_date < period_end
    )
    select case period_grouping
        when 'month' then pg_catalog.date_trunc('month', r.business_date::timestamp)::date
        else r.business_date
      end,
      r.service, count(*), sum(r.service_fee)
    from fee_entries r
    group by 1, 2
    order by 1, 2;
end;
$$;
revoke all on function public.ancfcc_service_summary(date,date,text) from public, anon;
grant execute on function public.ancfcc_service_summary(date,date,text) to authenticated;
