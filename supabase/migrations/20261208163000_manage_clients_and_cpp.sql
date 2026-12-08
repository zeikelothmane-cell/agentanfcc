grant update (first_name, last_name, first_ar, last_ar, address, cin, phone, land_title, updated_at)
  on public.clients to authenticated;
grant delete on public.clients, public.guided_cases to authenticated;

-- Registered dossiers are snapshots. Keep drafts and legacy records when a client is removed.
alter table public.guided_cases
  alter column client_id drop not null,
  drop constraint guided_cases_client_id_owner_id_fkey,
  add constraint guided_cases_client_id_owner_id_fkey foreign key (client_id, owner_id)
    references public.clients(id, owner_id) on delete set null (client_id);

alter table public.demands
  alter column client_id drop not null,
  drop constraint demands_client_id_fkey,
  drop constraint demands_client_owner_fk,
  add constraint demands_client_owner_fk foreign key (client_id, owner_id)
    references public.clients(id, owner_id) on delete set null (client_id);

grant update (first_name, last_name, phone, service, cpp, service_fee, title_keys)
  on public.ancfcc_service_register to authenticated;
grant delete on public.ancfcc_service_register to authenticated;
create policy "Approved operators edit their ANCFCC dossiers"
  on public.ancfcc_service_register for update to authenticated
  using (owner_id = (select auth.uid()) and exists (select 1 from public.profiles where id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.profiles where id = (select auth.uid())));
create policy "Approved operators delete their ANCFCC dossiers"
  on public.ancfcc_service_register for delete to authenticated
  using (owner_id = (select auth.uid()) and exists (select 1 from public.profiles where id = (select auth.uid())));

alter table public.ancfcc_daily_titles
  drop constraint ancfcc_daily_titles_dossier_id_fkey,
  add constraint ancfcc_daily_titles_dossier_id_fkey foreign key (dossier_id)
    references public.ancfcc_service_register(id) on delete cascade;
create index ancfcc_daily_titles_dossier_idx on public.ancfcc_daily_titles(dossier_id);

create or replace function private.ancfcc_record_daily_titles()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.title_keys = old.title_keys then return new; end if;
    delete from public.ancfcc_daily_titles where dossier_id = old.id;
  end if;
  insert into public.ancfcc_daily_titles (owner_id, business_date, title_key, dossier_id)
  select new.owner_id, new.business_date, title_key, new.id
  from unnest(new.title_keys) as keys(title_key)
  order by title_key;
  return new;
end;
$$;
drop trigger ancfcc_record_daily_titles on public.ancfcc_service_register;
create trigger ancfcc_record_daily_titles
  after insert or update of title_keys on public.ancfcc_service_register
  for each row execute function private.ancfcc_record_daily_titles();
