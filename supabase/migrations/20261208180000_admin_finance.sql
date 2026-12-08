create or replace function public.ancfcc_service_summary(period_start date, period_end date, period_grouping text)
returns table (period date, service text, dossiers bigint, fees numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin') then
    raise exception 'Statistiques financières réservées aux administrateurs.' using errcode = '42501';
  end if;

  return query
    select case period_grouping
        when 'month' then pg_catalog.date_trunc('month', r.business_date::timestamp)::date
        else r.business_date
      end,
      r.service, count(*), sum(r.service_fee)
    from public.ancfcc_service_register r
    where r.business_date >= period_start and r.business_date < period_end
    group by 1, 2
    order by 1, 2;
end;
$$;
revoke all on function public.ancfcc_service_summary(date, date, text) from public, anon;
grant execute on function public.ancfcc_service_summary(date, date, text) to authenticated;

create function private.ancfcc_add_created_operator()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.raw_app_meta_data ->> 'ancfcc_created_role' = 'operator' then
    insert into public.profiles (id, role) values (new.id, 'operator')
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.ancfcc_add_created_operator() from public, anon, authenticated;

create trigger ancfcc_add_created_operator
  after insert on auth.users
  for each row execute function private.ancfcc_add_created_operator();
