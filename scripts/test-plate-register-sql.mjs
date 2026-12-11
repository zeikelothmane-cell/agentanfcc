// Optional: npm install --no-save @electric-sql/pglite@0.6.3
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
const db=new PGlite()
const admin='10000000-0000-4000-8000-000000000001',op='10000000-0000-4000-8000-000000000002'
const op2='10000000-0000-4000-8000-000000000003'
const first='20000000-0000-4000-8000-000000000001',second='20000000-0000-4000-8000-000000000002',third='20000000-0000-4000-8000-000000000003'
const ownClient='30000000-0000-4000-8000-000000000001',otherClient='30000000-0000-4000-8000-000000000002'
async function actor(id){await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])}
const q=async(s,p=[]) => (await db.query(s,p)).rows
const day=async(offset=0)=>(await q("select public.plate_register_day((now() at time zone 'Africa/Casablanca')::date,$1) as data",[offset]))[0].data
const add=(id,client,name,price)=>q('select public.plate_register_add($1,$2,$3,$4) as date',[id,client,name,price])
const edit=(id,version,remove,price)=>q('select public.admin_plate_register_change($1,$2,$3,$4) as ok',[id,version,remove,price])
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
  create table public.clients(id uuid primary key,owner_id uuid,first_name text,last_name text);
  insert into public.clients values ('30000000-0000-4000-8000-000000000001','${op}','Client','Test'),('30000000-0000-4000-8000-000000000002','${op2}','Client','Autre');
  create table public.ancfcc_service_register(owner_id uuid,id uuid,service text,business_date date,created_at timestamptz,first_name text,last_name text,cpp text,title_keys text[],service_fee numeric,customer_payment_status text,customer_due numeric);
  create table public.rc_service_fees(owner_id uuid,visit_id uuid,business_date date,created_at timestamptz,rc_number text,rc_court text,operation_kind text,service_fee numeric,deleted_at timestamptz);
 `)
 for(const path of ['20261209004000_admin_finance_dossiers.sql','20261209154249_external_portal_operations.sql','20261211133253_daily_plate_register.sql','20261211134100_plate_registration_number.sql']){
  await db.exec(readFileSync(new URL('../supabase/migrations/'+path,import.meta.url),'utf8'))
 }
 await db.exec('set role anon');await assert.rejects(day(),{code:'42501'})
 await db.exec('reset role;set role authenticated');await actor(op)
 await assert.rejects(add(first,otherClient,null,25),{code:'22023'})
 await assert.rejects(add(first,ownClient,null,25.555),{code:'22023'})
 const a=await add(first,ownClient,null,25.5)
 assert.deepEqual(await add(first,ownClient,null,25.5),a)
 await add(second,ownClient,null,30)
 await assert.rejects(edit(first,0,true,null),{code:'42501'})
 await assert.rejects(q('select * from public.plate_register'),{code:'42501'})
 const own=await day()
 assert.equal(own.count,2)
 assert.equal(own.total,55.5)
 assert.deepEqual(own.clients,[{key:'id:'+ownClient,name:'Sans immatriculation · Client Test',count:2,amount:55.5}])
 assert.equal(own.plates[0].operator_name,null)
 assert.deepEqual((await day(2)).plates,[])
 assert.equal((await day(2)).count,2)
 assert.equal((await q("select public.plate_register_day((now() at time zone 'Africa/Casablanca')::date-1,0) as data"))[0].data.count,0)
 await actor(op2)
 assert.equal((await day()).count,0)
 await add(third,null,' Atelier   Autre ',15)
 assert.equal((await day()).clients[0].name,'Sans immatriculation · Atelier Autre')
 await actor(admin)
 const team=await day()
 assert.equal(team.count,3)
 assert.equal(team.total,70.5)
 assert.equal(team.plates[0].operator_name,'Opératrice exemple')
 assert.deepEqual(await edit(first,3,true,null),[{ok:false}])
 assert.deepEqual(await edit(first,0,false,35),[{ok:true}])
 const ledger=()=>q("select source,service,service_fee,received from public.admin_finance_details(current_date-2,current_date+2,'immatriculation',0)")
 assert.equal((await ledger()).length,3)
 assert.deepEqual(await q("select public.admin_finance_record_receipt('plate',$1,$2,12,null) as ok",[op,first]),[{ok:true}])
 const vehicle=(id,client,number,price)=>q('select public.plate_register_add_vehicle($1,$2,$3,$4) as date',[id,client,number,price])
 const plate1='50000000-0000-4000-8000-000000000001',plate2='50000000-0000-4000-8000-000000000002'
 await assert.rejects(vehicle(plate1,null,'Texte',10),{code:'22023'})
 await vehicle(plate1,null,'١٢٣ | أ | ٦',10)
 await vehicle(plate1,null,'789 أ 6',10) // A retry does not replace a saved plate number.
 await vehicle(plate2,null,'123-أ-6',12)
 const group=(await day()).clients.find(x=>x.key==='registration:123 أ 6')
 assert.equal(group.count,2);assert.equal(group.amount,22)
 assert.equal((await day()).plates.find(x=>x.id===plate1).registration,'123 | أ | 6')
 assert.deepEqual((await q("select client_name, reference from public.admin_finance_details(current_date-2,current_date+2,'immatriculation',0) where entry_id=$1",[plate1]))[0],{client_name:null,reference:'123 | أ | 6'})
 assert.deepEqual(await edit(plate1,0,true,null),[{ok:true}])
 assert.deepEqual(await edit(plate2,0,true,null),[{ok:true}])
 const summary=()=>q("select service,dossiers,fees from public.ancfcc_service_summary(current_date-2,current_date+2,'day') where service='immatriculation'")
 assert.deepEqual((await summary()).map(x=>[x.service,Number(x.dossiers),Number(x.fees)]),[['immatriculation',3,80]])
 assert.deepEqual(await edit(first,1,true,null),[{ok:true}])
 assert.equal((await day()).count,2)
 assert.equal((await ledger()).length,2)
 assert.deepEqual((await summary()).map(x=>[Number(x.dossiers),Number(x.fees)]),[[2,45]])
 console.log('PASS: per-client/day totals, durable +1, deduplication, role separation, edit/delete and finances.')
}finally{await db.close()}
