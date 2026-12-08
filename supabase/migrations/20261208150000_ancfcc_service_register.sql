create table public.ancfcc_service_register (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  business_date date generated always as ((created_at at time zone 'Africa/Casablanca')::date) stored,
  service text not null check (service in ('property', 'plan', 'area')),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 120),
  first_name text not null check (char_length(btrim(first_name)) between 1 and 120),
  phone text not null check (phone ~ '^\+?[0-9]{8,15}$'),
  cpp text not null check (cpp = upper(cpp) and cpp !~ '[[:space:]]' and char_length(cpp) between 1 and 100),
  service_fee numeric(10,2) not null check (service_fee >= 0 and service_fee <> 'NaN'::numeric),
  title_keys text[] not null check (cardinality(title_keys) > 0)
);

alter table public.ancfcc_service_register enable row level security;
revoke all on public.ancfcc_service_register from anon, authenticated;
grant select on public.ancfcc_service_register to authenticated;
grant insert (service, last_name, first_name, phone, cpp, service_fee, title_keys)
  on public.ancfcc_service_register to authenticated;
create policy "Operators view their ANCFCC register"
  on public.ancfcc_service_register for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "Approved operators record ANCFCC services"
  on public.ancfcc_service_register for insert to authenticated
  with check (
    owner_id = (select auth.uid()) and
    exists (select 1 from public.profiles where id = (select auth.uid()))
  );

create index ancfcc_service_register_owner_date_idx
  on public.ancfcc_service_register (owner_id, business_date);

create table public.ancfcc_daily_titles (
  owner_id uuid not null,
  business_date date not null,
  title_key text not null check (char_length(title_key) between 1 and 500),
  dossier_id uuid not null references public.ancfcc_service_register(id),
  primary key (owner_id, business_date, title_key)
);
alter table public.ancfcc_daily_titles enable row level security;
revoke all on public.ancfcc_daily_titles from anon, authenticated;
grant select on public.ancfcc_daily_titles to authenticated;
create policy "Operators check their registered titles"
  on public.ancfcc_daily_titles for select to authenticated
  using (owner_id = (select auth.uid()));

create schema if not exists private;
create function private.ancfcc_record_daily_titles()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.ancfcc_daily_titles (owner_id, business_date, title_key, dossier_id)
  select new.owner_id, new.business_date, title_key, new.id
  from unnest(new.title_keys) as keys(title_key);
  return new;
end;
$$;
revoke all on function private.ancfcc_record_daily_titles() from public, anon, authenticated;
create trigger ancfcc_record_daily_titles
  after insert on public.ancfcc_service_register
  for each row execute function private.ancfcc_record_daily_titles();

alter table public.guided_cases
  add column service text not null default 'property' check (service in ('property', 'plan', 'area')),
  add column phone text;

create function public.ancfcc_service_summary(period_start date, period_end date, period_grouping text)
returns table (period date, service text, dossiers bigint, fees numeric)
language sql stable security invoker set search_path = ''
as $$
  select case period_grouping
      when 'month' then date_trunc('month', r.business_date::timestamp)::date
      else r.business_date
    end as period,
    r.service, count(*), sum(r.service_fee)
  from public.ancfcc_service_register r
  where r.owner_id = (select auth.uid())
    and r.business_date >= period_start and r.business_date < period_end
  group by 1, 2
  order by 1, 2
$$;
revoke all on function public.ancfcc_service_summary(date, date, text) from public, anon;
grant execute on function public.ancfcc_service_summary(date, date, text) to authenticated;
