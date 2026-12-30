import test from'node:test';import assert from'node:assert/strict';import{DatabaseSync}from'node:sqlite';import crypto0 from'node:crypto';
import{Game,same}from'../src/game.js';import{dayAt,moment,nextSlot}from'../src/clock.js';
const realNow=Date.now;let clock=0;Date.now=()=>clock;const at=s=>clock=Date.parse(s);
let sent=[];globalThis.fetch=async(u,o)=>{sent.push(u);return new Response('',{status:u.includes('gone')?410:201})};console.error=()=>{};
async function make(){
  const db=new DatabaseSync(':memory:');let alarm=null;let ready;
  const storage={sql:{exec:(q,...a)=>{const s=db.prepare(q);const rows=/^\s*SELECT/i.test(q)?s.all(...a):(s.run(...a),[]);return{toArray:()=>rows}}},getAlarm:async()=>alarm,setAlarm:async t=>{alarm=t},deleteAlarm:async()=>{alarm=null},transactionSync:f=>f()};
  const g=new Game({storage,blockConcurrencyWhile:f=>ready=f()},{APP_ORIGIN:'https://x',SETUP_CODE:'ABCDE-FGHJK'});await ready;
  const call=async(path,b)=>{const r=await g.fetch(new Request('https://x'+path,{method:'POST',body:JSON.stringify(b),headers:{'cf-connecting-ip':String(Math.random())}}));return{status:r.status,...await r.json()}};
  const key=(await call('/admin',{op:'pair',code:'abcdefghjk'})).key;
  const admin=(op,b={})=>call('/admin',{key,op,tz:'Pacific/Auckland',...b}),player=(n,tz='Pacific/Auckland')=>{const me=String(n).repeat(32).slice(0,32);const f=(op,b={})=>call('/play',{me,op,tz:f.tz,...b});f.tz=tz;return f};
  const run=async until=>{while(alarm!==null&&alarm<=until){clock=Math.max(clock,alarm);alarm=null;await g.alarm()}clock=until};
  return{g,call,admin,player,run,alarm:()=>alarm,db};
}
const P=[['FAKE',['One','Two','Three','Four','Five'],'',''],['SHAM',['Six','Seven','Eight','Nine','Ten'],'','note'],['MOCK',['Red','Blue','Pink','Gold','Teal'],'','']];
const e=crypto0.createECDH('prime256v1');e.generateKeys();const sub=(x='a')=>({endpoint:'https://web.push.apple.com/'+x,keys:{p256dh:e.getPublicKey().toString('base64url'),auth:crypto0.randomBytes(16).toString('base64url')}});
const NZ='Pacific/Auckland';

test('clock: the day turns at 7 am and follows daylight saving',()=>{
  assert.deepEqual(dayAt(Date.parse('2027-01-05T17:59:59Z'),NZ),{date:'2027-01-05',open:5});assert.deepEqual(dayAt(Date.parse('2027-01-05T18:00:00Z'),NZ),{date:'2027-01-06',open:1});
  assert.equal(new Date(moment('2027-04-04',7,NZ)).toISOString(),'2027-04-03T19:00:00.000Z');assert.equal(new Date(moment('2027-04-03',7,NZ)).toISOString(),'2027-04-02T18:00:00.000Z');
  assert.equal(new Date(nextSlot(Date.parse('2027-01-06T06:00:00Z'),NZ)).toISOString(),'2027-01-06T18:00:00.000Z');assert.equal(dayAt(Date.parse('2027-01-05T04:15:00Z'),'Asia/Kolkata').open,1);
});
test('answers accept simple plurals',()=>{assert.ok(same('CRANES','CRANE'));assert.ok(same('MATCHES','MATCH'));assert.ok(same('CHIP','CHIPS'));assert.ok(!same('CRAN','CRANE'));assert.ok(same('GREY','GRAY',['GREY']))});
test('a day: one guess per clue, saved guesses, points and hidden answers',async()=>{
  at('2027-01-04T18:00:00Z');const x=await make(),a=x.player(1);await x.admin('import',{puzzles:P});
  let s=await a('state');assert.equal(s.n,null);assert.ok(s.beta);assert.deepEqual(s.clues,['One']);assert.equal(s.left,1);assert.ok(!JSON.stringify(s).includes('FAKE'));
  assert.equal(x.g.everyone().length,0);
  s=await a('guess',{key:s.key,word:'tent'});assert.equal(s.left,0);assert.equal(s.done,0);assert.equal((await a('guess',{key:s.key,word:'x1y'})).status,400);
  at('2027-01-05T00:00:00Z');s=await a('state');assert.equal(s.open,3);assert.equal(s.left,2);
  assert.ok((await a('guess',{key:s.key,word:'Tent'})).again);assert.ok((await a('guess',{key:'2020-01-01',word:'FAKE'})).stale);assert.equal((await a('stop',{key:s.key})).status,400);
  s=await a('guess',{key:s.key,word:'fake '});assert.equal(s.done,1);assert.equal(s.clue,3);assert.equal(s.points,3);assert.equal(s.clues.length,5);assert.equal(s.stats.streak,1);assert.equal(s.answer,'FAKE');assert.equal(new Date(s.next).toISOString(),'2027-01-05T18:00:00.000Z');
  s=await a('guess',{key:s.key,word:'SHAM'});assert.equal(s.guesses.length,2);
});
test('streaks: grow daily, break on a miss, and unfinished puzzles are filed at 7 am',async()=>{
  at('2027-01-04T20:00:00Z');const x=await make(),a=x.player(1);await x.admin('import',{puzzles:P});const win=async w=>{const s=await a('state');return a('guess',{key:s.key,word:w})};
  await win('FAKE');at('2027-01-05T20:00:00Z');assert.equal((await win('SHAM')).stats.streak,2);at('2027-01-06T20:00:00Z');await win('NOPE');
  at('2027-01-07T20:00:00Z');const s=await a('state');assert.equal(s.missed,'MOCK');assert.equal(s.stats.streak,0);assert.equal(s.stats.played,3);assert.equal(s.stats.best,2);assert.deepEqual(s.stats.dist,[2,0,0,0,0,1]);assert.deepEqual(s.clues,['One']);
  assert.equal((await win('FAKE')).stats.streak,1);at('2027-01-10T20:00:00Z');assert.equal((await a('state')).stats.streak,0);
});
test('five misses ends it, and giving up needs all five clues',async()=>{
  at('2027-01-05T07:00:00Z');const x=await make(),a=x.player(1);await x.admin('import',{puzzles:P});let s=await a('state');assert.equal(s.left,5);assert.equal(s.letters,4);
  for(const w of['AB','CD','EF','GH','IJ'])s=await a('guess',{key:s.key,word:w});assert.equal(s.done,2);assert.equal(s.answer,'FAKE');
  const b=x.player(2);s=await b('state');s=await b('stop',{key:s.key});assert.equal(s.done,2);assert.equal(s.stats.played,1);
});
test('travel: flying back never loses clues, and the date line spares a streak',async()=>{
  at('2027-01-05T06:30:00Z');const x=await make(),a=x.player(1);await x.admin('import',{puzzles:P});let s=await a('state');s=await a('guess',{key:s.key,word:'FAKE'});assert.equal(s.key,'2027-01-05');
  a.tz='Pacific/Honolulu';s=await a('state');assert.equal(s.key,'2027-01-05');assert.equal(s.done,1);assert.equal(new Date(s.next).toISOString(),'2027-01-06T17:00:00.000Z');
  at('2027-01-06T18:00:00Z');s=await a('state');assert.equal(s.key,'2027-01-06');s=await a('guess',{key:s.key,word:'SHAM'});assert.equal(s.stats.streak,2);
  /* Hawaii on the 6th, then New Zealand on the 8th: the 7th never happened for them */
  a.tz=NZ;at('2027-01-07T20:00:00Z');s=await a('state');assert.equal(s.key,'2027-01-08');assert.equal(s.stats.streak,2);s=await a('guess',{key:s.key,word:'FAKE'});assert.equal(s.stats.played,3);
});
test('notifications: five a day at local times, stopping once solved',async()=>{
  at('2027-01-04T17:00:00Z');const x=await make(),a=x.player(1),b=x.player(2,'Europe/London'),c=x.player(3);await x.admin('import',{puzzles:P});
  await a('notify',{mode:1,sub:sub('a')});await b('notify',{mode:1,sub:sub('b')});await c('notify',{mode:2,sub:sub('c')});assert.equal((await a('notify',{mode:1,sub:{endpoint:'https://evil.example/',keys:{}}})).status,400);
  const t0=clock;await x.admin('number',{n:1});sent=[];await x.run(Date.parse('2027-01-05T17:30:00Z'));
  assert.equal(sent.filter(u=>u.endsWith('/a')).length,5);assert.equal(sent.filter(u=>u.endsWith('/b')).length,5);assert.equal(sent.filter(u=>u.endsWith('/c')).length,1);
  await x.run(Date.parse('2027-01-05T18:00:30Z'));sent=[];const s=await a('state');await a('guess',{key:s.key,word:{Six:'SHAM',Red:'MOCK',One:'FAKE'}[s.clues[0]]});await x.run(Date.parse('2027-01-06T17:30:00Z'));assert.equal(sent.filter(u=>u.endsWith('/a')).length,0);
  await x.run(Date.parse('2027-01-06T18:00:30Z'));assert.equal(sent.filter(u=>u.endsWith('/a')).length,1);
});
test('a dead phone address is dropped',async()=>{at('2027-01-04T17:00:00Z');const x=await make(),a=x.player(1);await x.admin('import',{puzzles:P});await a('notify',{mode:1,sub:sub('gone')});await x.run(Date.parse('2027-01-04T18:01:00Z'));assert.equal((await a('state')).notify,0)});
test('launch wipes the beta, waits for the day, then numbers from 1',async()=>{
  at('2027-01-04T20:00:00Z');const x=await make(),a=x.player(1);await x.admin('import',{puzzles:P});let s=await a('state');await a('guess',{key:s.key,word:'FAKE'});await a('notify',{mode:1,sub:sub('l')});
  await x.admin('launch',{date:'2027-01-08'});s=await a('state');assert.ok(s.soon);assert.equal(s.stats.played,0);assert.equal(new Date(s.next).toISOString(),'2027-01-07T18:00:00.000Z');assert.equal(s.clues,undefined);
  sent=[];await x.run(Date.parse('2027-01-07T18:00:30Z'));assert.equal(sent.length,1);s=await a('state');assert.equal(s.n,1);assert.deepEqual(s.clues,['One']);
  const r=await x.admin('swap',{a:1,b:3});assert.equal(r.status,400);assert.equal((await x.admin('swap',{a:3,b:3})).status,200);
  at('2027-01-10T20:00:00Z');assert.equal((await a('state')).n,4);assert.deepEqual((await a('state')).clues,['One']);
});
test('testing: any puzzle, clue by clue, without touching real results',async()=>{
  at('2027-01-04T20:00:00Z');const x=await make(),a=x.player(1);await x.admin('import',{puzzles:P});let s=await a('state');s=await a('guess',{key:s.key,word:'FAKE'});await a('notify',{mode:1,sub:sub('t')});const id=x.g.everyone()[0].id;
  sent=[];await x.admin('test',{id,do:'start',pos:2,open:1,push:true});await x.run(clock+1000);assert.equal(sent.length,1);s=await a('state');assert.ok(s.test);assert.deepEqual(s.clues,['Six']);
  await x.admin('test',{id,do:'clue',push:true});s=await a('state');assert.equal(s.open,2);s=await a('guess',{key:s.key,word:'SHAM'});assert.equal(s.done,1);assert.equal(s.points,4);assert.equal(s.note,'note');assert.equal(s.stats.played,1);await x.run(clock+1000);assert.equal(sent.length,2);
  sent=[];await x.admin('test',{id,do:'start',pos:3,step:30,push:true});await x.run(clock+121000);assert.equal(sent.length,5);assert.equal((await a('state')).open,5);
  await x.admin('test',{id,do:'stop'});s=await a('state');assert.ok(!s.test);assert.equal(s.done,1);assert.equal(s.answer,'FAKE');
});
test('portal: codes work once, strangers are kept out, edits are checked',async()=>{
  at('2027-01-04T20:00:00Z');const x=await make();await x.admin('import',{puzzles:P});
  assert.equal((await x.call('/admin',{op:'pair',code:'ABCDEFGHJK'})).status,401);assert.equal((await x.call('/admin',{op:'load',key:'no'})).status,401);assert.equal((await x.call('/admin',{op:'load'})).status,401);
  const c=(await x.admin('code')).code,k=(await x.call('/admin',{op:'pair',code:c})).key;assert.equal((await x.call('/admin',{op:'load',key:k})).puzzles.length,3);assert.equal((await x.call('/admin',{op:'pair',code:c})).status,401);
  assert.equal((await x.admin('save',{answer:'fake',clues:['faker','b','c','d','e']})).status,400);let r=await x.admin('save',{answer:'tea bag',clues:['a','b','c','d','e']});assert.equal(r.puzzles.length,4);assert.equal(r.puzzles[3][1],'TEABAG');
  r=await x.admin('remove',{id:r.puzzles[0][0]});assert.deepEqual(r.puzzles.map(p=>p[1]),['SHAM','MOCK','TEABAG']);r=await x.admin('swap',{a:1,b:3});assert.deepEqual(r.puzzles.map(p=>p[1]),['TEABAG','MOCK','SHAM']);
});
test('a streak moves to a new phone',async()=>{at('2027-01-04T20:00:00Z');const x=await make(),a=x.player(1),b=x.player(2);await x.admin('import',{puzzles:P});let s=await a('state');await a('guess',{key:s.key,word:'FAKE'});const c=(await a('move')).move;assert.equal((await b('claim',{code:c})).me,'1'.repeat(32));assert.equal((await b('claim',{code:c})).status,400)});
test('resetting a day gives back the guesses and the streak',async()=>{
  at('2027-01-04T20:00:00Z');const x=await make(),a=x.player(1);await x.admin('import',{puzzles:P});const win=async w=>{const s=await a('state');return a('guess',{key:s.key,word:w})};await win('FAKE');at('2027-01-05T20:00:00Z');
  const id=x.g.everyone()[0].id;assert.equal((await x.admin('resetday',{id})).status,400);let s=await win('NOPE');assert.equal(s.guesses.length,1);await x.admin('resetday',{id});s=await a('state');assert.equal(s.guesses.length,0);assert.equal(s.left,1);assert.equal(s.stats.streak,1);
  s=await win('SHAM');assert.equal(s.stats.streak,2);assert.equal(s.stats.points,10);const r=await x.admin('resetday',{id});assert.equal(r.days.length,1);s=await a('state');assert.equal(s.done,0);assert.equal(s.stats.streak,1);assert.equal(s.stats.points,5);assert.deepEqual(s.stats.dist,[1,0,0,0,0,0]);
  /* finished before resets existed */
  await win('SHAM');const p=x.g.everyone()[0];delete p.play.was;await x.g.write(p,x.g.when(p,clock));await x.admin('resetday',{id});s=await a('state');assert.equal(s.stats.streak,1);assert.equal(s.stats.played,1);assert.equal((await win('SHAM')).stats.streak,2);
});
test('a phone in test mode can move itself along, and nobody else can',async()=>{
  at('2027-01-04T20:00:00Z');const x=await make(),a=x.player(1);await x.admin('import',{puzzles:P});await a('name',{name:'A'});assert.equal((await a('test',{do:'clue'})).status,400);const id=x.g.everyone()[0].id;
  await x.admin('test',{id,do:'start',pos:2,open:3});let s=await a('state');assert.equal(s.clues.length,3);assert.equal(s.left,3);s=await a('test',{do:'clue'});assert.equal(s.open,4);s=await a('test',{do:'stage',open:1});assert.equal(s.open,1);s=await a('test',{do:'next'});assert.deepEqual(s.clues,['Red']);s=await a('test',{do:'again'});assert.equal(s.open,1);s=await a('test',{do:'stop'});assert.ok(!s.test);assert.deepEqual(s.clues,['One']);
  const n='ab'.repeat(16);await x.admin('test',{id:n,do:'start',pos:1,open:2,make:true});assert.equal(x.g.player(n).name,'Bryce App');assert.equal((await x.admin('test',{id:'cd'.repeat(16),do:'start',pos:1})).status,400);
});
test('the portal can send one phone a test notification, and deliveries are noted',async()=>{
  at('2027-01-04T20:00:00Z');const x=await make(),a=x.player(1);await x.admin('import',{puzzles:P});await a('name',{name:'A'});const id=x.g.everyone()[0].id;assert.equal((await x.admin('ping',{id})).status,400);assert.equal((await a('ping')).status,400);let s=await a('notify',{mode:1,dw:1,sub:sub('sixteen-letters-end')});assert.ok('https://web.push.apple.com/sixteen-letters-end'.endsWith(s.sub)&&s.sub.length===16);
  sent=[];await x.admin('ping',{id});await x.run(clock+4000);assert.equal(sent.length,0);await x.run(clock+2000);assert.equal(sent.length,1);const p=(await x.admin('set')).players[0];assert.equal(p.last.status,201);
  /* the clue still goes out if the app was opened just before the hour */
  at('2027-01-04T20:59:59Z');await a('state');sent=[];await x.run(Date.parse('2027-01-04T21:00:01Z'));assert.equal(sent.length,1);
});
