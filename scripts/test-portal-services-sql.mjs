// Optional: npm install --no-save @electric-sql/pglite@0.6.3
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
const db=new PGlite()
const admin='10000000-0000-4000-8000-000000000001',op='10000000-0000-4000-8000-000000000002'
const op2='10000000-0000-4000-8000-000000000003'
const urban='20000000-0000-4000-8000-000000000001',visit='20000000-0000-4000-8000-000000000002'
async function actor(id){await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])}
const q=async(s,p=[]) => (await db.query(s,p)).rows
const list=(portal)=>q('select * from public.admin_portal_operations($1,null,0)',[portal])
const correct=(portal,id,version,remove,fee)=>q("select public.admin_manage_portal_operation($1,$2,$3,$4,$5,'Prénom','Famille','0600000042','consultation',$6) as ok",[portal,op,id,version,remove,fee])
try{
 await db.exec(`
  create role anon;create role authenticated;create schema auth;create schema private;
  create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated;
  create table auth.users(id uuid primary key,email text);
  create table public.profiles(id uuid primary key,role text);
  grant select on public.profiles to authenticated;
  insert into public.profiles values ('${admin}','admin'),('${op}','operator'),('${op2}','operator');
  create function private.rc_card_operator_name(uuid) returns text language sql as $$select 'Opératrice exemple'::text$$;
  create table public.ancfcc_service_register(owner_id uuid,id uuid,service text,business_date date,created_at timestamptz,first_name text,last_name text,cpp text,title_keys text[],service_fee numeric,customer_payment_status text,customer_due numeric);
  create table public.rc_service_fees(owner_id uuid,visit_id uuid,business_date date,created_at timestamptz,rc_number text,rc_court text,operation_kind text,service_fee numeric,deleted_at timestamptz);
 `)
 for(const path of ['20261209004000_admin_finance_dossiers.sql','20261209154249_external_portal_operations.sql']){
  await db.exec(readFileSync(new URL('../supabase/migrations/'+path,import.meta.url),'utf8'))
 }
 await db.exec('set role anon');await assert.rejects(list('urbanisme'),{code:'42501'})
 await db.exec('reset role;set role authenticated');await actor(op)
 const insert=(id,portal,kind,fee)=>q("insert into public.portal_service_operations(visit_id,portal,operation_kind,first_name,last_name,phone,service_fee) values($1,$2,$3,'Prénom','Famille','0600000042',$4)",[id,portal,kind,fee])
 await insert(urban,'urbanisme','consultation',40)
 await insert(visit,'ziara','visit',20)
 await assert.rejects(insert(visit,'ziara','visit',20),{code:'23505'})
 await assert.rejects(insert('20000000-0000-4000-8000-000000000003','ziara','consultation',20),{code:'23514'})
 await assert.rejects(list('ziara'),{code:'42501'})
 await assert.rejects(correct('urbanisme',urban,0,true,null),{code:'42501'})
 await assert.rejects(q('select service_fee from public.portal_service_operations'),{code:'42501'})
 assert.equal((await q('select visit_id from public.portal_service_operations')).length,2)
 await actor(op2);assert.deepEqual(await q('select visit_id from public.portal_service_operations'),[])
 await actor(admin)
 assert.deepEqual((await list('urbanisme')).map(r=>r.operator_name),['Opératrice exemple'])
 assert.deepEqual((await list('ziara')).map(r=>r.visit_id),[visit])
 assert.deepEqual(await correct('urbanisme',urban,4,true,null),[{ok:false}])
 assert.deepEqual(await correct('urbanisme',urban,0,false,45),[{ok:true}])
 const ledger=()=>q("select source,service,service_fee,received from public.admin_finance_details(current_date-2,current_date+2,null,0) order by service")
 assert.deepEqual((await ledger()).map(x=>[x.source,x.service,Number(x.service_fee),x.received]),[['portal','urbanisme',45,null],['portal','ziara',20,null]])
 assert.deepEqual(await q("select public.admin_finance_record_receipt('portal',$1,$2,12,null) as ok",[op,urban]),[{ok:true}])
 assert.equal(Number((await ledger())[0].received),12)
 const summary=()=>q("select service,dossiers,fees from public.ancfcc_service_summary(current_date-2,current_date+2,'day') order by service")
 assert.deepEqual((await summary()).map(x=>[x.service,Number(x.dossiers),Number(x.fees)]),[['urbanisme',1,45],['ziara',1,20]])
 assert.deepEqual(await correct('urbanisme',urban,1,true,null),[{ok:true}])
 assert.deepEqual(await list('urbanisme'),[])
 assert.deepEqual((await summary()).map(x=>x.service),['ziara'])
 await actor(op);assert.deepEqual(await q('select visit_id from public.portal_service_operations'),[{visit_id:visit}])
 console.log('PASS: two separate portals; own-only access; admin editing, soft delete and finance.')
}finally{await db.close()}
