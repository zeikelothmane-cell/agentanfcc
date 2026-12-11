// Optional dependency: npm install --no-save @electric-sql/pglite@0.6.3
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
const db=new PGlite()
const admin='10000000-0000-4000-8000-000000000001',op='10000000-0000-4000-8000-000000000002'
const dir=new URL('../supabase/migrations/',import.meta.url)
const migrate=async suffix=>db.exec(readFileSync(new URL(readdirSync(dir).find(f=>f.endsWith(suffix)),dir),'utf8'))
try{
 await db.exec(`
  create role anon; create role authenticated; create schema auth; create schema private;
  create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated;
  create table auth.users(id uuid primary key,email varchar,raw_user_meta_data jsonb);
  create table public.profiles(id uuid primary key,role text,full_name text);
  create table public.clients(id uuid,owner_id uuid,primary key(id,owner_id));
  create table public.ancfcc_service_register(business_date date,service text,service_fee numeric);
  create table private.ancfcc_operator_labels(owner_id uuid primary key,display_name text);
  create table public.rc_service_fees(owner_id uuid, visit_id uuid default gen_random_uuid(),
    rc_number text,rc_court text,operation_kind text,business_date date default current_date,service_fee numeric,
    created_at timestamptz default now());
  alter table public.rc_service_fees enable row level security;
  create policy "Operators see their RC operations" on public.rc_service_fees for select to authenticated using(owner_id=auth.uid());
  grant select on public.rc_service_fees,public.profiles to authenticated;
  insert into public.profiles values ('${admin}','admin','Admin Exemple'),('${op}','operator',null);
  insert into private.ancfcc_operator_labels values ('${op}','Ghizlane');
 `)
 await migrate('_commercial_register_cases.sql')
 await migrate('_admin_rc_operation_controls.sql')
 await migrate('_rc_dossier_cards.sql')
 await migrate('_rc_request_tracking.sql')
 await db.exec("insert into private.rc_tracking_settings(email) values ('atelier@example.test')")
 await db.exec(`
  insert into public.rc_service_fees(owner_id,rc_number,service_fee,deleted_at)
   values ('${admin}','0001',30,null),('${op}','0002',40,null),('${op}','0003',70,now());
  insert into public.commercial_register_cases(owner_id,business_name,court,rc_number,first_name,last_name,phone,email,stage,request_code)
   values ('${admin}','A','Tribunal','0001','Client','A','0600000000','a@example.test','draft',null),
          ('${op}','B','Tribunal','0002','Client','B','0600000001','b@example.test','ready','TEST-2');
 `)
 const actor=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
 const cases=async(filter='all',offset=0)=>(await db.query('select * from public.admin_rc_case_cards($1,$2)',[filter,offset])).rows
 const ops=async(rc=null,offset=0)=>(await db.query('select * from public.admin_rc_operation_cards($1,$2)',[rc,offset])).rows
 const tracked=async n=>(await db.query('select * from public.admin_rc_tracking_cards($1,0)',[n])).rows
 const defaults=async()=>(await db.query('select public.rc_tracking_default_email() as email')).rows[0].email
 const manage=async(id,rev,code,email)=>(await db.query("select public.admin_manage_rc_tracking_operation($1,$2,$3,false,'0002',null,'Extrait',42,$4,$5) as ok",[op,id,rev,code,email])).rows[0].ok
 await db.exec('set role anon');await assert.rejects(cases(),{code:'42501'});await assert.rejects(ops(),{code:'42501'})
 await assert.rejects(defaults(),{code:'42501'})
 await db.exec('reset role;set role authenticated');await actor(op)
 await assert.rejects(cases(),{code:'42501'});await assert.rejects(ops(),{code:'42501'})
 assert.equal(await defaults(),'atelier@example.test')
 await assert.rejects(tracked(null),{code:'42501'})
 await assert.rejects(db.query('select email from private.rc_tracking_settings'),{code:'42501'})
 const vid=(await db.query("select visit_id from public.rc_service_fees where rc_number='0002'")).rows[0].visit_id
 await assert.rejects(manage(vid,0,'TEST-123','atelier@example.test'),{code:'42501'})
 assert.deepEqual((await db.query('select rc_number from public.rc_service_fees')).rows,[{rc_number:'0002'}])
 assert.deepEqual((await db.query('select rc_number from public.commercial_register_cases')).rows,[{rc_number:'0002'}])
 await actor(admin)
 const all=await cases()
 assert.equal(all.length,2)
 assert.equal(all.find(r=>r.rc_number==='0001').email,'a@example.test')
 const teammate=all.find(r=>r.rc_number==='0002')
 assert.deepEqual([teammate.operator_name,teammate.email,teammate.phone,Number(teammate.total_count)],['Ghizlane',null,null,2])
 assert.deepEqual((await cases('pending')).map(r=>r.rc_number),['0001'])
 assert.equal((await cases('all',1)).length,1)
 assert.equal((await ops()).length,2)
 assert.deepEqual((await ops('0002')).map(r=>r.operator_name),['Ghizlane'])
 assert.deepEqual(await ops('0003'),[])
 assert.equal(await manage(vid,0,'TEST-123','atelier@example.test'),true)
 assert.equal(await manage(vid,0,'WRONG','autre@example.test'),false)
 const [record]=await tracked('0002')
 assert.equal(record.tracking_code,'TEST-123')
 assert.equal(record.tracking_email,'atelier@example.test')
 assert.equal(Number(record.service_fee),42)
 await assert.rejects(manage(vid,1,'REJECT','invalid'),{code:'23514'})
 assert.equal((await tracked('0002'))[0].version,1)
 await actor(op)
 assert.deepEqual((await db.query('select tracking_code,tracking_email from public.rc_service_fees')).rows,
  [{tracking_code:'TEST-123',tracking_email:'atelier@example.test'}])
 console.log('PASS : cartes RC réservées à l’admin pour l’équipe, attribution, coordonnées restreintes, filtres et lignes supprimées exclues.')
}finally{await db.close()}
