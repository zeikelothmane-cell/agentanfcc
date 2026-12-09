// Optional dependency: npm install --no-save @electric-sql/pglite@0.6.3
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
const db=new PGlite()
const admin='10000000-0000-4000-8000-000000000001'
const op='10000000-0000-4000-8000-000000000002'
try{
 await db.exec(`
  create role anon; create role authenticated; create schema auth; create schema private;
  create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  grant usage on schema auth to authenticated;
  create table auth.users(id uuid primary key,email varchar,raw_user_meta_data jsonb);
  create table public.profiles(id uuid primary key,role text);
  create table public.ancfcc_service_register(id uuid primary key,owner_id uuid,service text,business_date date,created_at timestamptz,first_name text,last_name text,phone text,cpp text,title_keys text[],service_fee numeric,customer_payment_status text,customer_due numeric,delivery_channel text,whatsapp_sent_at timestamptz);
  alter table public.ancfcc_service_register enable row level security;
  grant select on public.ancfcc_service_register to authenticated;
  create policy own on public.ancfcc_service_register for select to authenticated using (owner_id=auth.uid());
  insert into auth.users values ('${admin}','admin@example.test','{"full_name":"Admin Exemple"}'),('${op}','operator@example.test','{"name":"Nom remplacé"}');
  insert into public.profiles values ('${admin}','admin'),('${op}','operator');
  insert into public.ancfcc_service_register values
   ('20000000-0000-4000-8000-000000000001','${admin}','plan','2026-12-09','2026-12-09 11:00+00','Nom','Client','0600000000','CPP-ADMIN',array['["FES","3","07"]'],25,null,null,null,null),
   ('20000000-0000-4000-8000-000000000002','${op}','property','2026-12-08','2026-12-08 11:00+00','Test','Client','0600000001','CPP-OP',array['["FES","4","07"]'],20,'on_account',30,'whatsapp',null);
 `)
 await db.exec(readFileSync(new URL('../supabase/migrations/20261209120500_admin_team_dossiers.sql',import.meta.url),'utf8'))
 await db.query('insert into private.ancfcc_operator_labels values($1,$2)',[op,'Ghizlane'])
 const actor=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
 const dossiers=async(filter='all',start=null,end=null,offset=0)=>(await db.query("select * from public.admin_team_dossiers($1,$2,$3,$4)",[start,end,filter,offset])).rows
 await db.exec('set role anon');await assert.rejects(dossiers(),{code:'42501'})
 await db.exec('reset role;set role authenticated');await actor(op)
 await assert.rejects(dossiers(),{code:'42501'})
 assert.deepEqual((await db.query('select cpp from public.ancfcc_service_register')).rows,[{cpp:'CPP-OP'}])
 await assert.rejects(db.query('select * from private.ancfcc_operator_labels'),{code:'42501'})
 await actor(admin)
 assert.deepEqual((await dossiers()).map(r=>[r.cpp,r.operator_name,Number(r.total_count)]),[['CPP-ADMIN','Admin Exemple',2],['CPP-OP','Ghizlane',2]])
 for(const f of ['due','whatsapp'])assert.deepEqual((await dossiers(f)).map(r=>r.cpp),['CPP-OP'])
 assert.deepEqual((await dossiers('all','2026-12-08','2026-12-09')).map(r=>r.cpp),['CPP-OP'])
 assert.deepEqual((await dossiers('all',null,null,1)).map(r=>r.cpp),['CPP-OP'])
 assert.deepEqual((await db.query('select cpp from public.ancfcc_service_register')).rows,[{cpp:'CPP-ADMIN'}])
 console.log('PASS: administrator sees both dossiers and names; no broader table permissions, filters and pagination work.')
}finally{await db.close()}
