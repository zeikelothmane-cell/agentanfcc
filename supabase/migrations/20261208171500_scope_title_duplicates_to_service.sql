alter table public.ancfcc_daily_titles add column service text;

update public.ancfcc_daily_titles t
set service = d.service
from public.ancfcc_service_register d
where d.id = t.dossier_id;

alter table public.ancfcc_daily_titles
  alter column service set not null,
  add constraint ancfcc_daily_titles_service_check check (service in ('property', 'plan', 'area')),
  drop constraint ancfcc_daily_titles_pkey,
  add primary key (owner_id, business_date, title_key, service);

create or replace function private.ancfcc_record_daily_titles()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.title_keys = old.title_keys and new.service = old.service then return new; end if;
    delete from public.ancfcc_daily_titles where dossier_id = old.id;
  end if;
  insert into public.ancfcc_daily_titles (owner_id, business_date, title_key, dossier_id, service)
  select new.owner_id, new.business_date, title_key, new.id, new.service
  from unnest(new.title_keys) as keys(title_key)
  order by title_key;
  return new;
end;
$$;

drop trigger ancfcc_record_daily_titles on public.ancfcc_service_register;
create trigger ancfcc_record_daily_titles
  after insert or update of title_keys, service on public.ancfcc_service_register
  for each row execute function private.ancfcc_record_daily_titles();
