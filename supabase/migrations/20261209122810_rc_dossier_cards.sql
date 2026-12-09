-- The label resolver stays private; both card endpoints authorize before reading.
create function private.rc_card_operator_name(p_owner uuid)
returns text
language sql stable security invoker set search_path=''
as $$
 select coalesce(a.display_name,nullif(pg_catalog.btrim(p.full_name),''),
   nullif(pg_catalog.btrim(pg_catalog.left(u.raw_user_meta_data ->> 'full_name',100)),''),
   nullif(pg_catalog.btrim(pg_catalog.left(u.raw_user_meta_data ->> 'name',100)),''),
   u.email::text,'Compte '||pg_catalog.left(p_owner::text,8))
 from (select p_owner as id) r
 left join private.ancfcc_operator_labels a on a.owner_id=r.id
 left join public.profiles p on p.id=r.id
 left join auth.users u on u.id=r.id;
$$;
revoke execute on function private.rc_card_operator_name(uuid) from public,anon,authenticated;

create function public.admin_rc_operation_cards(p_rc_number text,p_offset integer)
returns table(owner_id uuid,visit_id uuid,rc_number text,rc_court text,operation_kind text,
              business_date date,service_fee numeric,version integer,operator_name text)
language plpgsql stable security definer set search_path=''
as $$
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception 'Accès administrateur requis.' using errcode='42501';
  end if;
  return query
    select r.owner_id,r.visit_id,r.rc_number,r.rc_court,r.operation_kind,r.business_date,r.service_fee,r.version,
           private.rc_card_operator_name(r.owner_id)
    from public.admin_rc_operations(p_rc_number,p_offset) r;
end;
$$;

create function public.admin_rc_case_cards(p_filter text,p_offset integer)
returns table(id uuid,owner_id uuid,client_id uuid,business_name text,court text,rc_number text,
              first_name text,last_name text,phone text,email text,request_code text,stage text,
              customer_payment_status text,customer_due numeric,delivery_channel text,whatsapp_sent_at timestamptz,
              created_at timestamptz,updated_at timestamptz,operator_name text,total_count bigint)
language plpgsql stable security definer set search_path=''
as $$
declare actor uuid:=auth.uid();
begin
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then
    raise exception 'Accès administrateur requis.' using errcode='42501';
  end if;
  if p_filter is null or p_filter not in ('all','pending','due','whatsapp') then
    raise exception 'Filtre RC invalide.' using errcode='22023';
  end if;
  return query
    with page as (
      select r.*,count(*) over() as matched
      from public.commercial_register_cases r
      where p_filter='all'
         or (p_filter='pending' and r.stage<>'ready')
         or (p_filter='due' and r.customer_payment_status='on_account')
         or (p_filter='whatsapp' and r.stage='ready' and r.delivery_channel='whatsapp' and r.whatsapp_sent_at is null)
      order by r.updated_at desc,r.id
      limit 20 offset greatest(coalesce(p_offset,0),0)
    )
    select r.id,r.owner_id,case when r.owner_id=actor then r.client_id end,r.business_name,r.court,r.rc_number,
           r.first_name,r.last_name,case when r.owner_id=actor then r.phone end,case when r.owner_id=actor then r.email end,
           r.request_code,r.stage,r.customer_payment_status,r.customer_due,r.delivery_channel,r.whatsapp_sent_at,
           r.created_at,r.updated_at,private.rc_card_operator_name(r.owner_id),r.matched
    from page r
    order by r.updated_at desc,r.id;
end;
$$;

revoke execute on function public.admin_rc_operation_cards(text,integer) from public,anon,authenticated;
revoke execute on function public.admin_rc_case_cards(text,integer) from public,anon,authenticated;
grant execute on function public.admin_rc_operation_cards(text,integer) to authenticated;
grant execute on function public.admin_rc_case_cards(text,integer) to authenticated;
