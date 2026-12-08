alter table public.rc_service_fees
  add column version integer not null default 0,
  add column updated_at timestamptz,
  add column updated_by uuid,
  add column deleted_at timestamptz,
  add column deleted_by uuid;

alter policy "Operators see their RC operations" on public.rc_service_fees
  using (deleted_at is null and owner_id=(select auth.uid())
    and exists(select 1 from public.profiles where id=(select auth.uid())));

create or replace function public.admin_rc_operations(p_rc_number text, p_offset integer)
returns table(owner_id uuid, visit_id uuid, rc_number text, rc_court text, operation_kind text,
              business_date date, service_fee numeric, version integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception 'Accès administrateur requis.' using errcode='42501';
  end if;
  return query
    select r.owner_id,r.visit_id,r.rc_number,r.rc_court,r.operation_kind,r.business_date,r.service_fee,r.version
    from public.rc_service_fees r
    where r.deleted_at is null and (p_rc_number is null or r.rc_number=p_rc_number)
    order by r.created_at desc,r.owner_id,r.visit_id
    limit 21 offset greatest(coalesce(p_offset,0),0);
end;
$$;

create or replace function public.admin_manage_rc_operation(
  p_owner_id uuid, p_visit_id uuid, p_version integer, p_delete boolean,
  p_rc_number text, p_rc_court text, p_operation_kind text, p_service_fee numeric
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  affected integer;
begin
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then
    raise exception 'Accès administrateur requis.' using errcode='42501';
  end if;
  if p_delete is true then
    update public.rc_service_fees r
      set deleted_at=pg_catalog.now(), deleted_by=actor, version=r.version+1
      where r.owner_id=p_owner_id and r.visit_id=p_visit_id and r.version=p_version and r.deleted_at is null;
  elsif p_delete is false then
    if p_rc_number is null or p_rc_number !~ '^[0-9]{1,20}$'
       or (p_rc_court is not null and char_length(pg_catalog.btrim(p_rc_court)) not between 1 and 160)
       or p_operation_kind is null or char_length(pg_catalog.btrim(p_operation_kind)) not between 1 and 100
       or p_service_fee is null or p_service_fee < 0 or p_service_fee > 99999999.99
       or p_service_fee <> pg_catalog.round(p_service_fee,2) then
      raise exception 'Champs de l''opération invalides.' using errcode='22023';
    end if;
    update public.rc_service_fees r
      set rc_number=p_rc_number,rc_court=pg_catalog.btrim(p_rc_court),
          operation_kind=pg_catalog.btrim(p_operation_kind),service_fee=p_service_fee,
          updated_at=pg_catalog.now(),updated_by=actor,version=r.version+1
      where r.owner_id=p_owner_id and r.visit_id=p_visit_id and r.version=p_version and r.deleted_at is null;
  else
    raise exception 'Action invalide.' using errcode='22023';
  end if;
  get diagnostics affected = row_count;
  return affected=1;
end;
$$;
revoke execute on function public.admin_rc_operations(text,integer) from public, anon, authenticated;
revoke execute on function public.admin_manage_rc_operation(uuid,uuid,integer,boolean,text,text,text,numeric) from public, anon, authenticated;
grant execute on function public.admin_rc_operations(text,integer) to authenticated;
grant execute on function public.admin_manage_rc_operation(uuid,uuid,integer,boolean,text,text,text,numeric) to authenticated;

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
      where r.deleted_at is null and r.business_date >= period_start and r.business_date < period_end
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
