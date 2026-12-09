-- Disable the old REST deletion route regardless of the deployed UI version.
alter policy "Approved operators delete their ANCFCC dossiers" on public.ancfcc_service_register using (false);
revoke delete on public.ancfcc_service_register from public, anon, authenticated;

-- The admin's existing team list is read-only except for this explicit action.
create function public.admin_delete_ancfcc_dossier(p_id uuid,p_owner_id uuid,p_cpp text)
returns boolean
language plpgsql volatile security definer set search_path=''
as $$
declare affected integer;
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception 'Accès administrateur requis.' using errcode='42501';
  end if;

  delete from public.ancfcc_service_register r
  where r.id=p_id and r.owner_id=p_owner_id and r.cpp=p_cpp;
  get diagnostics affected = row_count;
  return affected=1;
end;
$$;
revoke execute on function public.admin_delete_ancfcc_dossier(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.admin_delete_ancfcc_dossier(uuid,uuid,text) to authenticated;
