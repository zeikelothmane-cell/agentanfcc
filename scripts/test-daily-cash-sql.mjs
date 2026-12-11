// Optional: npm install --no-save @electric-sql/pglite@0.6.3
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
const db=new PGlite()
const admin='10000000-0000-4000-8000-000000000001',op='10000000-0000-4000-8000-000000000002',op2='10000000-0000-4000-8000-000000000003'
const id=i=>'20000000-0000-4000-8000-'+String(i).padStart(12,'0')
const day="(now() at time zone 'Africa/Casablanca')::date"
async function actor(id){await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])}
const q=async(s,a=[])=>(await db.query(s,a)).rows
const register=async()=> (await q('select public.cash_register_read('+day+') as cash'))[0].cash
const open=counts=>q('select public.cash_register_open($1)',[JSON.stringify(counts)])
const add=(i,kind,label,qty,price,mode)=>q('select public.cash_register_add($1,$2,$3,$4,$5,$6) as ok',[id(i),kind,label,qty,price,mode])
const voidEntry=(i,reason)=>q('select public.cash_register_void($1,$2) as ok',[id(i),reason])
const close=(counts,rev,note=null)=>q('select public.cash_register_close('+day+',$1,$2,$3) as ok',[JSON.stringify(counts),rev,note])
try{
 await db.exec(`
  create role anon;create role authenticated;create schema auth;create schema private;
  create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create table public.profiles(id uuid primary key,role text);
  insert into public.profiles values ('${admin}','admin'),('${op}','operator'),('${op2}','operator');
  create function private.rc_card_operator_name(uuid) returns text language sql as $$select 'Opérateur test'::text$$;
 `)
 await db.exec(readFileSync(new URL('../supabase/migrations/20261211143207_daily_cash_register.sql',import.meta.url),'utf8'))
 await db.exec('set role anon');await assert.rejects(register(),{code:'42501'})
 await db.exec('reset role;set role authenticated');await actor(op)
 assert.equal((await register()).status,'absent')
 await assert.rejects(open({2000:5}),{code:'42501'})
 await assert.rejects(add(1,'sale','Cahier',2,1250,'cash'),{code:'55000'})
 await actor(admin)
 await assert.rejects(open({199:1}),{code:'22023'})
 await assert.rejects(open({5000:1.5}),{code:'22023'})
 await open({2000:5,500:1})
 await assert.rejects(open({2000:0}),{code:'55000'})
 await actor(op)
 await add(1,'sale','Cahier',2,1250,'cash')
 await add(1,'sale','Cahier',2,1250,'cash')
 await assert.rejects(add(1,'sale','Cahier',2,1500,'cash'),{code:'23505'})
 await assert.rejects(voidEntry(1,'Test'),{code:'42501'})
 await assert.rejects(add(2,'out','Fournitures',1,1000,'cash'),{code:'42501'})
 await add(3,'sale','Papeterie',1,1450,'card')
 const own=await register()
 assert.equal(own.entries.length,2);assert.equal(own.opening,undefined)
 await assert.rejects(q('select * from private.cash_entry'),{code:'42501'})
 await actor(op2);assert.equal((await register()).entries.length,0)
 await add(4,'service','Registre RC exemple',1,2000,'cash')
 await actor(admin)
 await add(2,'out','Fournitures',1,1000,'cash')
 await add(5,'sale','Test annulé',1,50000,'cash')
 assert.deepEqual(await voidEntry(5,'Saisie en double'),[{ok:true}])
 const before=await register()
 assert.equal(before.opening_cents,10500);assert.equal(before.cash_in,4500);assert.equal(before.cash_out,1000)
 assert.equal(before.totals.card,1450);assert.equal(before.expected_cents,14000)
 assert.equal(before.entries.length,5);assert.equal(before.entries.find(e=>e.id===id(5)).voided,true)
 assert.deepEqual(await close({10000:1,2000:2},before.revision-1),[{ok:false}])
 assert.deepEqual(await close({10000:1,2000:1,1000:1,500:1},before.revision,'Écart de test'),[{ok:true}])
 const closed=await register()
 assert.equal(closed.status,'closed');assert.equal(closed.closing_cents,13500)
 assert.equal(closed.difference_cents,-500);assert.equal(closed.expected_cents,14000)
 await assert.rejects(add(6,'sale','Après clôture',1,200,'cash'),{code:'55000'})
 await assert.rejects(voidEntry(1,'Après clôture'),{code:'55000'})
 assert.deepEqual(await add(2,'out','Fournitures',1,1000,'cash'),[{ok:true}])
 await assert.rejects(close({},closed.revision),{code:'55000'})
 console.log('PASS : espèces et hors espèces, rôles, idempotence, annulés, révision, écart et verrouillage.')
}finally{await db.close()}
