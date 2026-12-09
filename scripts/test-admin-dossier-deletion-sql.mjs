// Optional dependency: npm install --no-save @electric-sql/pglite@0.6.3
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
const db=new PGlite()
const admin='10000000-0000-4000-8000-000000000001'
const op='10000000-0000-4000-8000-000000000002'
const id='20000000-0000-4000-8000-000000000001'
const kept='20000000-0000-4000-8000-000000000002'
try{
 await db.exec(`
  create role anon; create role authenticated;create schema auth;
  create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated;
  create table public.profiles(id uuid primary key,role text);
  grant select on public.profiles to authenticated;
  create table public.ancfcc_service_register(id uuid primary key,owner_id uuid,cpp text);
  create table public.finance_fixture(dossier_id uuid references public.ancfcc_service_register on delete cascade);
  insert into public.profiles values ('${admin}','admin'),('${op}','operator');
  insert into public.ancfcc_service_register values ('${id}','${op}','CPP-1'),('${kept}','${op}','CPP-2');
  insert into public.finance_fixture values ('${id}'),('${kept}');
  alter table public.ancfcc_service_register enable row level security;
  grant select,delete on public.ancfcc_service_register to authenticated;
  create policy own_select on public.ancfcc_service_register for select to authenticated using(owner_id=auth.uid());
  create policy "Approved operators delete their ANCFCC dossiers" on public.ancfcc_service_register for delete to authenticated using(owner_id=auth.uid());
 `)
 await db.exec(readFileSync(new URL('../supabase/migrations/20261209123433_reserve_dossier_deletion_for_admins.sql',import.meta.url),'utf8'))
 const actor= id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
 const remove=async(owner=op,cpp='CPP-1')=>(await db.query('select public.admin_delete_ancfcc_dossier($1,$2,$3) as removed',[id,owner,cpp])).rows[0].removed
 await db.exec('set role anon');await assert.rejects(remove(),{code:'42501'})
 await db.exec('reset role;set role authenticated');await actor(op)
 await assert.rejects(remove(),{code:'42501'})
 await assert.rejects(db.query('delete from public.ancfcc_service_register where id=$1',[id]),{code:'42501'})
 assert.equal((await db.query('select * from public.ancfcc_service_register')).rows.length,2)
 await actor(admin)
 assert.equal(await remove(admin),false)
 assert.equal(await remove(op,'OLD-CPP'),false)
 assert.equal(await remove(),true)
 assert.equal(await remove(),false)
 await db.exec('reset role')
 assert.deepEqual((await db.query('select id from public.ancfcc_service_register')).rows,[{id:kept}])
 assert.deepEqual((await db.query('select dossier_id from public.finance_fixture')).rows,[{dossier_id:kept}])
 console.log('PASS: operator and anonymous deletion denied; admin confirmation target verified; only chosen dossier and linked fee removed.')
}finally{await db.close()}
