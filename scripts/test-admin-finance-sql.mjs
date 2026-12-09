// Optional SQL integration test: npm install --no-save @electric-sql/pglite@0.6.3
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'

const db=new PGlite()
const admin='10000000-0000-4000-8000-000000000001'
const operator='10000000-0000-4000-8000-000000000002'
const dossier='20000000-0000-4000-8000-000000000001'
const activeRc='30000000-0000-4000-8000-000000000001'
try{
 await db.exec(`
  create role anon; create role authenticated;
  create schema auth; create schema private;
  create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create table auth.users(id uuid primary key, email varchar);
  create table public.profiles(id uuid primary key,role text);
  create table public.ancfcc_service_register(id uuid primary key,owner_id uuid,service text,business_date date,created_at timestamptz,first_name text,last_name text,cpp text,title_keys text[],service_fee numeric(10,2),customer_payment_status text,customer_due numeric(10,2));
  create table public.rc_service_fees(visit_id uuid,owner_id uuid,business_date date,created_at timestamptz,rc_number text,rc_court text,operation_kind text,service_fee numeric(10,2),deleted_at timestamptz,primary key(owner_id,visit_id));
  insert into auth.users values ('${admin}','admin@example.test'),('${operator}','operator@example.test');
  insert into public.profiles values ('${admin}','admin'),('${operator}','operator');
  insert into public.ancfcc_service_register values ('${dossier}','${operator}','property','2026-12-08','2026-12-08 17:28+00','Test','Client','CPP-TEST',array['["Fès","123","00"]'],20,'on_account',30);
  insert into public.rc_service_fees values
   ('${activeRc}','${operator}','2026-12-08','2026-12-08 18:00+00','00042','Fès','Extrait',35,null),
   ('30000000-0000-4000-8000-000000000002','${operator}','2026-12-08','2026-12-08 19:00+00','00099','Fès','Extrait',100,now());
 `)
 await db.exec(readFileSync(new URL('../supabase/migrations/20261209004000_admin_finance_dossiers.sql',import.meta.url),'utf8'))
 const actor=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
 const details=async(service=null,offset=0)=>(await db.query("select * from admin_finance_details('2026-12-08','2026-12-09',$1,$2)",[service,offset])).rows
 const write=async(n,revision=null,source='ancfcc',entry=dossier)=>(await db.query('select admin_finance_record_receipt($1,$2,$3,$4,$5) as ok',[source,operator,entry,n,revision])).rows[0].ok
 await db.exec('set role authenticated'); await actor(operator)
 await assert.rejects(details(),{code:'42501'})
 await assert.rejects(write(5),{code:'42501'})
 await assert.rejects(db.query('select * from private.ancfcc_finance_receipts'),{code:'42501'})
 await db.exec('reset role; set role anon');await assert.rejects(details(),{code:'42501'})
 await db.exec('reset role; set role authenticated');await actor(admin)
 const entries=await details()
 assert.deepEqual(entries.map(r=>[r.reference,r.creator_email,r.service_fee,r.received]),[['00042','operator@example.test','35.00',null],['CPP-TEST','operator@example.test','20.00',null]])
 assert.equal((await details('property'))[0].customer_due,'30.00')
 assert.equal((await details(null,1))[0].entry_id,dossier)
 await assert.rejects(write(-1),{code:'22023'})
 await assert.rejects(write('NaN'),{code:'22023'})
 await assert.rejects(write('0.001'),{code:'22023'})
 assert.equal(await write('17.50'),true)
 assert.equal(await write(40),false)
 const saved=(await details('property'))[0]
 assert.deepEqual([saved.service_fee,saved.customer_due,saved.received],['20.00','30.00','17.50'])
 assert.equal(await write(0,saved.receipt_revision),true)
 assert.equal(await write(5,saved.receipt_revision),false)
 assert.equal((await details('property'))[0].received,'0.00')
 assert.equal(await write(25,null,'rc',activeRc),true)
 assert.equal(await write(90,null,'rc','30000000-0000-4000-8000-000000000002'),false)
 assert.equal((await details('commercial_register'))[0].received,'25.00')
 console.log('PASS: admin-only reports and writes, creator, correct payment, RC tombstones and concurrency.')
}finally{await db.close()}
