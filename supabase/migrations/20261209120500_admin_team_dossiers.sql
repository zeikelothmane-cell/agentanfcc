-- User-chosen display names live in the private database, not source control.
create table private.ancfcc_operator_labels (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  display_name text not null check (pg_catalog.char_length(pg_catalog.btrim(display_name)) between 1 and 100)
);
alter table private.ancfcc_operator_labels enable row level security;
revoke all on private.ancfcc_operator_labels from public, anon, authenticated;

create function public.admin_team_dossiers(p_start date,p_end date,p_filter text,p_offset integer)
returns table (
  id uuid, owner_id uuid, business_date date, first_name text, last_name text, phone text, cpp text, service text,
  title_keys text[], service_fee numeric, customer_payment_status text, customer_due numeric, delivery_channel text,
  whatsapp_sent_at timestamptz, operator_name text, total_count bigint
)
language plpgsql stable security definer set search_path=''
as $$
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception 'Accès administrateur requis.' using errcode='42501';
  end if;
  if (p_start is null) <> (p_end is null)
     or (p_start is not null and (p_end <= p_start or p_end - p_start > 366))
     or p_filter is null or p_filter not in ('all','due','whatsapp') then
    raise exception 'Filtres de dossier invalides.' using errcode='22023';
  end if;
  return query
    with page as (
      select r.id,r.owner_id,r.business_date,r.first_name,r.last_name,r.phone,r.cpp,r.service,r.title_keys,
             r.service_fee,r.customer_payment_status,r.customer_due,r.delivery_channel,r.whatsapp_sent_at,r.created_at,
             count(*) over () as total_count
      from public.ancfcc_service_register r
      where (p_start is null or (r.business_date>=p_start and r.business_date<p_end))
        and (p_filter='all'
          or (p_filter='due' and r.customer_payment_status='on_account')
          or (p_filter='whatsapp' and r.delivery_channel='whatsapp' and r.whatsapp_sent_at is null))
      order by r.created_at desc,r.id desc
      limit 25 offset greatest(coalesce(p_offset,0),0)
    )
    select r.id,r.owner_id,r.business_date,r.first_name,r.last_name,r.phone,r.cpp,r.service,r.title_keys,
           r.service_fee,r.customer_payment_status,r.customer_due,r.delivery_channel,r.whatsapp_sent_at,
           coalesce(a.display_name,
             nullif(pg_catalog.btrim(pg_catalog.left(u.raw_user_meta_data ->> 'full_name',100)),''),
             nullif(pg_catalog.btrim(pg_catalog.left(u.raw_user_meta_data ->> 'name',100)),''),
             u.email::text,'Compte '||pg_catalog.left(r.owner_id::text,8)),
           r.total_count
    from page r
    left join private.ancfcc_operator_labels a on a.owner_id=r.owner_id
    left join auth.users u on u.id=r.owner_id
    order by r.created_at desc,r.id desc;
end;
$$;
revoke execute on function public.admin_team_dossiers(date,date,text,integer) from public, anon, authenticated;
grant execute on function public.admin_team_dossiers(date,date,text,integer) to authenticated;
