-- Old operations may have no tracking data. The code and e-mail are kept together.
alter table public.rc_service_fees
 add column tracking_code text,
 add column tracking_email text,
 add constraint rc_tracking_pair_check check (
  (tracking_code is null and tracking_email is null) or
  (tracking_code is not null and tracking_email is not null
   and char_length(btrim(tracking_code)) between 1 and 120 and tracking_code !~ '[[:cntrl:]]'
   and char_length(tracking_email) between 3 and 254 and tracking_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
 );
grant select(tracking_code,tracking_email),insert(tracking_code,tracking_email) on public.rc_service_fees to authenticated;

create table private.rc_tracking_settings(
 singleton boolean primary key default true check (singleton),
 email text not null check (char_length(email) between 3 and 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
);
alter table private.rc_tracking_settings enable row level security;
revoke all on private.rc_tracking_settings from public,anon,authenticated;

create function public.rc_tracking_default_email()
returns text language sql stable security definer set search_path='' as $$
 select s.email from private.rc_tracking_settings s where s.singleton
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('admin','operator'));
$$;

create function public.admin_rc_tracking_cards(p_rc_number text,p_offset integer)
returns table(owner_id uuid,visit_id uuid,rc_number text,rc_court text,operation_kind text,
 business_date date,service_fee numeric,version integer,operator_name text,tracking_code text,tracking_email text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
  raise exception 'Accès administrateur requis.' using errcode='42501';
 end if;
 return query
  select r.owner_id,r.visit_id,r.rc_number,r.rc_court,r.operation_kind,r.business_date,r.service_fee,r.version,
         private.rc_card_operator_name(r.owner_id),r.tracking_code,r.tracking_email
  from public.rc_service_fees r
  where r.deleted_at is null and (p_rc_number is null or r.rc_number=p_rc_number)
  order by r.created_at desc,r.owner_id,r.visit_id limit 21 offset greatest(coalesce(p_offset,0),0);
end;
$$;

create function public.admin_manage_rc_tracking_operation(
 p_owner_id uuid,p_visit_id uuid,p_version integer,p_delete boolean,
 p_rc_number text,p_rc_court text,p_operation_kind text,p_service_fee numeric,
 p_tracking_code text,p_tracking_email text
)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 -- Existing function validates admin access, version, and all original fields.
 if not public.admin_manage_rc_operation(p_owner_id,p_visit_id,p_version,p_delete,p_rc_number,p_rc_court,p_operation_kind,p_service_fee) then
  return false;
 end if;
 if not p_delete then
  update public.rc_service_fees r set tracking_code=nullif(btrim(p_tracking_code),''),tracking_email=nullif(btrim(p_tracking_email),'')
  where r.owner_id=p_owner_id and r.visit_id=p_visit_id;
 end if;
 return true;
end;
$$;

revoke execute on function public.rc_tracking_default_email(),public.admin_rc_tracking_cards(text,integer),public.admin_manage_rc_tracking_operation(uuid,uuid,integer,boolean,text,text,text,numeric,text,text) from public,anon,authenticated;
grant execute on function public.rc_tracking_default_email(),public.admin_rc_tracking_cards(text,integer),public.admin_manage_rc_tracking_operation(uuid,uuid,integer,boolean,text,text,text,numeric,text,text) to authenticated;
