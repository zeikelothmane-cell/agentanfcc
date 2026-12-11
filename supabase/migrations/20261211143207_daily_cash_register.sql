-- Single shop register, business day in Africa/Casablanca. Values are integer centimes.
create table private.cash_day(
 day date primary key,
 opening jsonb not null,
 opening_cents bigint not null check(opening_cents>=0),
 opened_by uuid not null references public.profiles(id),
 opened_at timestamptz not null default now(),
 revision integer not null default 0,
 closing jsonb,
 closing_cents bigint check(closing_cents>=0),
 expected_at_close bigint,
 closed_by uuid references public.profiles(id),
 closed_at timestamptz,
 close_note text,
 check((closed_at is null and closing is null and closing_cents is null and closed_by is null and expected_at_close is null)
  or (closed_at is not null and closing is not null and closing_cents is not null and closed_by is not null and expected_at_close is not null))
);
create table private.cash_entry(
 id uuid primary key,
 day date not null references private.cash_day(day),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 kind text not null check(kind in ('sale','service','out')),
 label text not null check(char_length(btrim(label)) between 1 and 180),
 qty integer not null check(qty between 1 and 999),
 unit_cents bigint not null check(unit_cents between 1 and 9999999999),
 payment text not null check(payment in ('cash','card','transfer','other')),
 voided_at timestamptz,
 voided_by uuid references public.profiles(id),
 void_reason text,
 check(kind='sale' or qty=1),
 check(kind<>'out' or payment='cash')
);
create index cash_entry_day_order on private.cash_entry(day,created_at,id);
alter table private.cash_day enable row level security;
alter table private.cash_entry enable row level security;
revoke all on private.cash_day,private.cash_entry from public,anon,authenticated;

create function private.cash_actor(p_admin boolean)
returns uuid language plpgsql stable set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if not exists(select 1 from public.profiles p where p.id=actor and p.role in ('operator','admin') and (not p_admin or p.role='admin')) then
  raise exception 'Accès caisse non autorisé.' using errcode='42501';
 end if;
 return actor;
end;
$$;

create function private.cash_count(p_counts jsonb)
returns bigint language plpgsql immutable set search_path='' as $$
declare k text; v jsonb; matched bigint:=0;
begin
 if p_counts is null or pg_catalog.jsonb_typeof(p_counts)<>'object' then
  raise exception 'Comptage invalide.' using errcode='22023';
 end if;
 for k,v in select key,value from pg_catalog.jsonb_each(p_counts) loop
  if k not in ('20000','10000','5000','2000','1000','500','200','100','50','20','10','5','1')
     or pg_catalog.jsonb_typeof(v)<>'number' or v::text !~ '^[0-9]{1,4}$' then
   raise exception 'Quantité ou coupure invalide.' using errcode='22023';
  end if;
  matched:=matched+k::bigint*(v::text)::bigint;
 end loop;
 return matched;
end;
$$;

create function public.cash_register_open(p_counts jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.cash_actor(true); d date:=(now() at time zone 'Africa/Casablanca')::date;
begin
 insert into private.cash_day(day,opening,opening_cents,opened_by)
 values(d,p_counts,private.cash_count(p_counts),actor) on conflict(day) do nothing;
 if not found then raise exception 'La journée est déjà ouverte ou clôturée.' using errcode='55000'; end if;
 return true;
end;
$$;

create function public.cash_register_add(p_id uuid,p_kind text,p_label text,p_qty integer,p_unit_cents bigint,p_payment text)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.cash_actor(coalesce(p_kind='out',false));
 d date:=(now() at time zone 'Africa/Casablanca')::date; closed timestamptz; day_exists boolean;
 existing private.cash_entry%rowtype; clean text:=btrim(regexp_replace(p_label,'[[:space:]]+',' ','g'));
begin
 if p_id is null or p_kind is null or p_kind not in ('sale','service','out')
    or coalesce(char_length(clean),0) not between 1 and 180
    or p_qty is null or p_qty not between 1 and 999 or (p_kind<>'sale' and p_qty<>1)
    or p_unit_cents is null or p_unit_cents not between 1 and 9999999999
    or p_payment is null or p_payment not in ('cash','card','transfer','other') or (p_kind='out' and p_payment<>'cash') then
  raise exception 'Mouvement invalide.' using errcode='22023';
 end if;
 select h.closed_at into closed from private.cash_day h where h.day=d for update;
 day_exists:=found;
 select * into existing from private.cash_entry t where t.id=p_id;
 if found then
  if existing.created_by=actor and existing.kind=p_kind and existing.label=clean and existing.qty=p_qty
    and existing.unit_cents=p_unit_cents and existing.payment=p_payment and existing.voided_at is null then return true; end if;
  raise exception 'Référence déjà utilisée.' using errcode='23505';
 end if;
 if closed is not null or not day_exists then
  raise exception 'Caisse fermée.' using errcode='55000';
 end if;
 insert into private.cash_entry(id,day,created_by,kind,label,qty,unit_cents,payment)
 values(p_id,d,actor,p_kind,clean,p_qty,p_unit_cents,p_payment);
 update private.cash_day h set revision=h.revision+1 where h.day=d;
 return true;
end;
$$;

create function public.cash_register_void(p_id uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.cash_actor(true); d date; closed timestamptz;
begin
 if coalesce(char_length(btrim(p_reason)),0) not between 1 and 180 then
  raise exception 'Motif obligatoire.' using errcode='22023';
 end if;
 select t.day into d from private.cash_entry t where t.id=p_id;
 if not found then return false; end if;
 select h.closed_at into closed from private.cash_day h where h.day=d for update;
 if closed is not null then raise exception 'Caisse clôturée.' using errcode='55000'; end if;
 update private.cash_entry t set voided_at=now(),voided_by=actor,void_reason=btrim(p_reason)
 where t.id=p_id and t.voided_at is null;
 if not found then return false; end if;
 update private.cash_day h set revision=h.revision+1 where h.day=d;
 return true;
end;
$$;

create function public.cash_register_close(p_day date,p_counts jsonb,p_revision integer,p_note text)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.cash_actor(true); h private.cash_day%rowtype;
 counted bigint:=private.cash_count(p_counts); expected bigint;
begin
 if p_day is null or p_revision is null or char_length(coalesce(btrim(p_note),''))>250 then
  raise exception 'Clôture invalide.' using errcode='22023';
 end if;
 select * into h from private.cash_day d where d.day=p_day for update;
 if not found or h.closed_at is not null then raise exception 'Caisse clôturée ou absente.' using errcode='55000'; end if;
 if h.revision<>p_revision then return false; end if;
 select h.opening_cents+coalesce(sum(e.qty*e.unit_cents*case when e.kind='out' then -1 else 1 end),0)
 into expected from private.cash_entry e where e.day=p_day and e.payment='cash' and e.voided_at is null;
 update private.cash_day d set closing=p_counts,closing_cents=counted,expected_at_close=expected,
  closed_by=actor,closed_at=now(),close_note=nullif(btrim(p_note),''),revision=d.revision+1 where d.day=p_day;
 return true;
end;
$$;

create function public.cash_register_read(p_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=private.cash_actor(false); is_admin boolean;
 h private.cash_day%rowtype; lines jsonb; totals jsonb; incoming bigint; outgoing bigint; target bigint;
begin
 if p_day is null or p_day>(now() at time zone 'Africa/Casablanca')::date then
  raise exception 'Date invalide.' using errcode='22023';
 end if;
 select p.role='admin' into is_admin from public.profiles p where p.id=actor;
 select * into h from private.cash_day d where d.day=p_day;
 if not found then return jsonb_build_object('day',p_day,'is_admin',is_admin,'status','absent','entries','[]'::jsonb); end if;

 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'kind',e.kind,'label',e.label,'qty',e.qty,
  'unit_cents',e.unit_cents,'payment',e.payment,'created_at',e.created_at,'voided',e.voided_at is not null,'void_reason',e.void_reason,
  'operator',case when is_admin then private.rc_card_operator_name(e.created_by) else null end)
  order by e.created_at,e.id),'[]'::jsonb)
 into lines from private.cash_entry e where e.day=p_day and (is_admin or e.created_by=actor);
 if not is_admin then
  return jsonb_build_object('day',p_day,'is_admin',false,'status',case when h.closed_at is null then 'open' else 'closed' end,'entries',lines);
 end if;

 select coalesce(sum(e.qty*e.unit_cents) filter(where e.payment='cash' and e.kind<>'out'),0),
  coalesce(sum(e.qty*e.unit_cents) filter(where e.kind='out'),0)
 into incoming,outgoing from private.cash_entry e where e.day=p_day and e.voided_at is null;
 select coalesce(jsonb_object_agg(s.payment,s.total),'{}'::jsonb)
 into totals from (select e.payment,sum(e.qty*e.unit_cents) as total from private.cash_entry e
  where e.day=p_day and e.voided_at is null and e.kind<>'out' group by e.payment) s;
 target:=coalesce(h.expected_at_close,h.opening_cents+incoming-outgoing);
 return jsonb_build_object(
  'day',p_day,'is_admin',true,'status',case when h.closed_at is null then 'open' else 'closed' end,
  'revision',h.revision,'opening',h.opening,'closing',h.closing,'opening_cents',h.opening_cents,
  'closing_cents',h.closing_cents,'expected_cents',target,'difference_cents',h.closing_cents-target,
  'opened_at',h.opened_at,'closed_at',h.closed_at,'opened_by',private.rc_card_operator_name(h.opened_by),
  'closed_by',case when h.closed_by is null then null else private.rc_card_operator_name(h.closed_by) end,
  'close_note',h.close_note,'cash_in',incoming,'cash_out',outgoing,'totals',totals,'entries',lines);
end;
$$;

revoke execute on function private.cash_actor(boolean),private.cash_count(jsonb) from public,anon,authenticated;
revoke execute on function public.cash_register_open(jsonb),public.cash_register_add(uuid,text,text,integer,bigint,text),
 public.cash_register_void(uuid,text),public.cash_register_close(date,jsonb,integer,text),public.cash_register_read(date) from public,anon,authenticated;
grant execute on function public.cash_register_open(jsonb),public.cash_register_add(uuid,text,text,integer,bigint,text),
 public.cash_register_void(uuid,text),public.cash_register_close(date,jsonb,integer,text),public.cash_register_read(date) to authenticated;
