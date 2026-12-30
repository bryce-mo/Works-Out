/* One Durable Object holds the whole game: puzzles, players, settings and the notification timer.
   A player is one row, so opening the app costs one read and usually no writes. */
import{makeKeys,push,unb64}from'./push.js';
import{addDays,daysBetween,moment,dayAt,nextSlot,goodZone}from'./clock.js';

const HOSTS=/(^|\.)push\.apple\.com$|^fcm\.googleapis\.com$|(^|\.)push\.services\.mozilla\.com$|(^|\.)notify\.windows\.com$/;
const BATCH=40,PLAYERS=2000,CODE='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
class Bad extends Error{constructor(m,status=400){super(m);this.status=status}}
const hash=async t=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,32);
const code=n=>{let o='';while(o.length<n)for(const b of crypto.getRandomValues(new Uint8Array(32)))if(b<248&&o.length<n)o+=CODE[b%31];return o};
const word=v=>String(v??'').normalize('NFD').toUpperCase().replace(/[^A-Z]/g,'').slice(0,20);
const text=(v,n)=>String(v??'').trim().slice(0,n);
const tidyCode=v=>String(v??'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,20);
/* CRANE also accepts CRANES, and the other way round */
export const same=(g,answer,also=[])=>[answer,...also].some(a=>g===a||g===a+'S'||g===a+'ES'||a===g+'S'||a===g+'ES');
const fresh=()=>({played:0,won:0,streak:0,best:0,points:0,dist:[0,0,0,0,0,0],last:null,tz:null});
const DEFAULTS={start:null,beta:true,push:true,letters:'last'};

export class Game{
  constructor(state,env){
    this.store=state.storage;this.sql=state.storage.sql;this.env=env;this.rate=new Map();this.hits=0;
    state.blockConcurrencyWhile(async()=>{
      for(const q of[
        'CREATE TABLE IF NOT EXISTS puzzles(id INTEGER PRIMARY KEY,pos INTEGER NOT NULL,answer TEXT NOT NULL,clues TEXT NOT NULL,also TEXT NOT NULL,note TEXT NOT NULL)',
        'CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY,due INTEGER,data TEXT NOT NULL) WITHOUT ROWID',
        'CREATE TABLE IF NOT EXISTS plays(day TEXT,player TEXT,puzzle INTEGER,result INTEGER,PRIMARY KEY(day,player)) WITHOUT ROWID',
        'CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY,player TEXT,message TEXT)',
        'CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY,v TEXT) WITHOUT ROWID'])this.sql.exec(q);
      this.keys=this.kv('keys');if(!this.keys)this.kv('keys',this.keys=await makeKeys());
      this.set={...DEFAULTS,...this.kv('settings')};this.read();
    });
  }
  all(q,...a){return this.sql.exec(q,...a).toArray()}
  kv(k,v){if(v===undefined){const r=this.all('SELECT v FROM kv WHERE k=?',k)[0];return r?JSON.parse(r.v):null}if(v===null)this.sql.exec('DELETE FROM kv WHERE k=?',k);else this.sql.exec('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v',k,JSON.stringify(v))}
  read(){this.puzzles=this.all('SELECT * FROM puzzles ORDER BY pos').map(p=>({...p,clues:JSON.parse(p.clues),also:JSON.parse(p.also)}))}
  player(id){const r=this.all('SELECT due,data FROM players WHERE id=?',id)[0];if(!r)return null;const p={...JSON.parse(r.data),id};p0.set(p,{json:r.data,due:r.due});return p}
  everyone(){return this.all('SELECT id,due,data FROM players').map(r=>({...JSON.parse(r.data),id:r.id,due:r.due}))}

  async fetch(req){
    try{
      const ip=req.headers.get('cf-connecting-ip')||'?',admin=new URL(req.url).pathname==='/admin';
      this.count();this.limit(ip,admin?240:60);
      const raw=await req.text();if(raw.length>(admin?400000:6000))throw new Bad('That’s too long.');
      let b;try{b=JSON.parse(raw)}catch(e){}if(!b||typeof b!=='object')throw new Bad('That request wasn’t readable.');
      return Response.json(admin?await this.admin(b,ip):await this.play(b));
    }catch(e){if(!(e instanceof Bad))console.error(e.stack||e);return Response.json({error:e instanceof Bad?e.message:'Something went wrong on our side. Try again.'},{status:e instanceof Bad?e.status:500})}
  }
  /* A rough tally so the portal can show how far off the free limit is. Written rarely on purpose. */
  count(){this.hits++;if(this.hits>=25)this.tally()}
  tally(){if(!this.hits)return;const day=new Date().toISOString().slice(0,10),u=this.kv('use');this.kv('use',{day,n:(u?.day===day?u.n:0)+this.hits});this.hits=0}
  limit(key,max){const m=Math.floor(Date.now()/60000);if(this.rate.m!==m){this.rate.clear();this.rate.m=m}const n=(this.rate.get(key)||0)+1;this.rate.set(key,n);if(n>max)throw new Bad('That’s a lot of requests. Wait a minute and try again.',429)}

  /* ---------- where a player is in the day ---------- */
  when(p,now){
    if(p.test){const t=p.test,open=t.step?Math.min(5,1+Math.floor((now-t.at)/(t.step*1000))):t.open;return{key:'t'+t.run,pos:t.pos,open,next:t.step&&open<5?t.at+open*t.step*1000:null,test:true}}
    let d=dayAt(now,p.tz);
    /* Flying east can turn the clock back. Nobody loses a clue they've seen or replays a day. */
    if(p.day&&(d.date<p.day||d.date===p.day&&d.open<p.open))d={date:p.day,open:p.open};
    let next=nextSlot(now,p.tz);
    for(let i=0;i<16;i++){const e=dayAt(next,p.tz);if(e.date>d.date||e.date===d.date&&e.open>d.open)break;next=nextSlot(next,p.tz)}
    const s=this.set.start,n=s?daysBetween(s,d.date)+1:1;
    if(n<1&&!this.set.beta)return{key:d.date,soon:true,open:0,n,opens:moment(s,7,p.tz),next:moment(s,7,p.tz)};
    return{key:d.date,n,pos:Math.max(1,n),open:d.open,next};
  }
  at(pos){const l=this.puzzles.length;return l?this.puzzles[(((pos-1)%l)+l)%l]:null}
  slot(p){return p.test?'tplay':'play'}
  puzzle(p,w){const y=p[this.slot(p)];return y?.key===w.key&&this.puzzles.find(z=>z.id===y.pid)||this.at(w.pos)}
  /* 7 am: file yesterday's unfinished puzzle as a miss, and start clean. */
  roll(p,w){
    if(w.test){if(p.tplay&&p.tplay.key!==w.key)p.tplay=null;return}
    const y=p.play;
    if(y&&y.key<w.key){if(!y.done){const z=this.puzzles.find(z=>z.id===y.pid);if(z)p.missed={on:w.key,answer:z.answer};this.finish(p,y,2,0)}p.play=null}
    if(!w.soon){p.day=w.key;p.open=w.open}
  }
  finish(p,y,done,clue){
    y.done=done;y.clue=clue;if(p.test&&y===p.tplay)return;
    /* y.was lets the portal give someone today back exactly as it was. */
    const s=p.stats||=fresh();y.was=structuredClone(s);s.played++;s.dist[done===1?clue-1:5]++;
    if(done===1){
      const gap=s.last?daysBetween(s.last,y.key):0;
      /* Crossing the date line can skip a whole day, which shouldn't cost anyone a streak. */
      s.streak=s.last&&(gap===1||gap===2&&s.tz!==p.tz)?s.streak+1:1;
      s.won++;s.points+=6-clue;s.best=Math.max(s.best,s.streak);s.last=y.key;s.tz=p.tz;
    }else s.streak=0;
    this.sql.exec('INSERT OR REPLACE INTO plays(day,player,puzzle,result) VALUES(?,?,?,?)',y.key,p.id,y.pid,done===1?clue:0);
  }
  /* Undo today, whether it's half played or finished. */
  resetDay(p,now){
    const key=this.when({...p,test:null},now).key,y=p.play;if(!y||y.key!==key)throw new Bad('They haven’t started today’s puzzle.');
    if(y.done){
      const s=p.stats;if(y.was)p.stats=y.was;
      else{s.played--;s.dist[y.done===1?y.clue-1:5]--;if(y.done===1){s.won--;s.points-=6-y.clue;s.streak--;s.last=s.streak>0?addDays(key,-1):null}}
      this.sql.exec('DELETE FROM plays WHERE day=? AND player=?',key,p.id);
    }
    p.play=null;
  }
  /* Moving a test along. The portal can do this for anyone, and a phone in test mode can do it for itself. */
  moveTest(p,b,now){
    const t=p.test;if(!t)throw new Bad('Test mode has ended.');
    if(b.do==='stop'){delete p.test;delete p.tplay;delete p.pushed;return}
    if(b.do==='again'||b.do==='next'){const pos=b.do==='next'?t.pos%this.puzzles.length+1:t.pos;p.test={run:code(6),pos,open:1};delete p.tplay;return}
    if(t.step){t.open=this.when(p,now).open;delete t.step;delete t.at}
    if(b.do==='clue')t.open=Math.min(5,t.open+1);else if(b.do==='stage')t.open=Math.min(5,Math.max(1,Math.round(+b.open)||1));else throw new Bad('This app needs a refresh.');
  }
  streak(p,w){const s=p.stats;if(!s?.last)return 0;const gap=daysBetween(s.last,p.day||w.key);return gap<=1||gap===2&&s.tz!==p.tz?s.streak:0}

  /* When to wake up for this player next, or null for never. */
  dueAt(p,w){
    if(!p.sub||!p.notify)return null;if(w.test||w.soon)return p.tplay?.done&&w.test?null:w.next;
    if(!p.play?.done&&p.notify===1)return w.next;
    return this.morning(p,w);
  }
  morning(p,w){let t=w.next;for(let i=0;i<8&&dayAt(t,p.tz).open!==1;i++)t=nextSlot(t,p.tz);return t}
  async write(p,w){
    const{id,due:_,...data}=p,due=this.dueAt(p,w),json=JSON.stringify(data);
    if(json===p0.get(p)?.json&&due===p0.get(p)?.due)return;
    this.sql.exec('INSERT INTO players(id,due,data) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET due=excluded.due,data=excluded.data',id,due,json);p0.set(p,{json,due});
    if(due)await this.wake(due);
  }
  async wake(t){const a=await this.store.getAlarm();if(a===null||t<a)await this.store.setAlarm(Math.max(t,Date.now()))}

  /* ---------- players ---------- */
  async play(b){
    if(typeof b.me!=='string'||!/^[a-f0-9]{32}$/.test(b.me))throw new Bad('This app needs a refresh.');
    const now=Date.now(),id=await hash(b.me),tz=goodZone(b.tz)?b.tz:'UTC';
    if(b.op==='claim')return this.claim(b);
    let p=this.player(id);const known=!!p;
    p||={id,tz,made:now,notify:0};
    p.tz=tz;if(b.dw)p.dw=1;const day=new Date(now).toISOString().slice(0,10);if(known)p.seen=day;
    let w=this.when(p,now);this.roll(p,w);let extra={};
    if(b.op==='guess'||b.op==='stop')extra=this.guess(p,w,b,now);
    else if(b.op==='notify')this.notify(p,b);
    else if(b.op==='name')p.name=text(b.name,24);
    else if(b.op==='test'){this.moveTest(p,b,now);w=this.when(p,now);this.roll(p,w)}
    else if(b.op==='move')extra={move:this.move(b.me)};
    else if(b.op!=='state')throw new Bad('This app needs a refresh.');
    /* Just looking around doesn't create a player. */
    if(known||b.op!=='state'&&!extra.stale){if(!known&&this.all('SELECT count(*) n FROM players')[0].n>=PLAYERS)throw new Bad('Works Out is full right now.');p.seen=day;await this.write(p,w)}
    return{...this.view(p,w,now),...extra};
  }
  guess(p,w,b,now){
    const z=this.puzzle(p,w);if(w.soon||!z)throw new Bad('There’s no puzzle yet.');
    if(b.key!==w.key)return{stale:true};
    const k=this.slot(p),y=p[k]||={key:w.key,pid:z.id,guesses:[],done:0};if(y.done)return{};
    if(b.op==='stop'){if(w.open<5)throw new Bad('There are more clues to come.');this.finish(p,y,2,0);return{}}
    const g=word(b.word);if(g.length<2)throw new Bad('Type a word first.');
    if(y.guesses.length>=w.open)throw new Bad('Your next guess comes with the next clue.');
    if(y.guesses.some(x=>x[0]===g))return{again:true};
    y.guesses.push([g,w.open]);
    if(same(g,z.answer,z.also))this.finish(p,y,1,w.open);else if(y.guesses.length>=5)this.finish(p,y,2,0);
    return{};
  }
  notify(p,b){
    const mode=[0,1,2].includes(b.mode)?b.mode:0;
    if(b.sub){let ok=false;try{const u=new URL(b.sub.endpoint);ok=u.protocol==='https:'&&!u.port&&HOSTS.test(u.hostname)&&b.sub.endpoint.length<2000&&unb64(b.sub.keys.p256dh).length===65&&unb64(b.sub.keys.auth).length===16}catch(e){}
      if(!ok)throw new Bad('This phone’s notifications couldn’t be set up.');p.sub={endpoint:b.sub.endpoint,keys:{p256dh:b.sub.keys.p256dh,auth:b.sub.keys.auth}}}
    if(mode&&!p.sub)throw new Bad('This phone’s notifications couldn’t be set up.');
    p.notify=mode;if(!mode)delete p.sub;
  }
  /* A short code that carries a streak to another phone. */
  move(me){const c=code(8);this.kv('move:'+c,{me,until:Date.now()+15*60e3});return c}
  claim(b){
    const now=Date.now();for(const r of this.all("SELECT k,v FROM kv WHERE k LIKE 'move:%'"))if(JSON.parse(r.v).until<now)this.kv(r.k,null);
    this.limit('claim',30);const c=tidyCode(b.code),m=c&&this.kv('move:'+c);if(!m)throw new Bad('That code isn’t right, or it has run out.');this.kv('move:'+c,null);return{me:m.me};
  }
  view(p,w,now){
    const s=p.stats||fresh(),base={now,key:w.key,test:!!w.test,beta:this.set.beta&&!w.test,n:w.test?w.pos:this.set.beta?null:w.n,next:w.next,stats:{...s,streak:this.streak(p,w),last:undefined,tz:undefined},notify:p.sub?p.notify:0,sub:p.sub?p.sub.endpoint.slice(-16):'',name:p.name||'',tag:p.id.slice(0,4).toUpperCase(),vapid:this.keys.pub};
    if(w.soon)return{...base,soon:true,n:null};
    const z=this.puzzle(p,w);if(!z)return{...base,soon:true,n:null,next:null};
    const y=p[this.slot(p)],done=y?.done||0,L=this.set.letters;
    return{...base,next:done&&!w.test?this.morning(p,w):w.next,open:w.open,clues:done?z.clues:z.clues.slice(0,w.open),guesses:y?.guesses||[],left:done?0:Math.max(0,w.open-(y?.guesses.length||0)),done,clue:y?.clue||0,points:done===1?6-y.clue:0,
      ...done?{answer:z.answer,note:z.note}:L==='always'||L==='last'&&w.open===5?{letters:z.answer.length}:{},
      ...p.missed?.on===w.key&&!w.test?{missed:p.missed.answer}:{}};
  }

  /* ---------- notifications ---------- */
  async alarm(){
    const now=Date.now();let room=BATCH;this.tally();
    for(const o of this.all('SELECT * FROM outbox ORDER BY id LIMIT ?',BATCH)){this.sql.exec('DELETE FROM outbox WHERE id=?',o.id);room--;const p=this.player(o.player);if(p?.sub)await this.deliver(p,JSON.parse(o.message))}
    /* Moved on to its next time before sending, so a hiccup can never send a clue twice. */
    if(room>0)for(const r of this.all('SELECT id,due,data FROM players WHERE due<=? ORDER BY due LIMIT ?',now,room)){
      const p={...JSON.parse(r.data),id:r.id};p0.set(p,{json:r.data,due:r.due});
      const w=this.when(p,now);this.roll(p,w);const mark=w.key+':'+w.open,z=this.puzzle(p,w),y=p[this.slot(p)];
      const send=z&&!w.soon&&!y?.done&&p.pushed!==mark&&(p.notify===1||w.open===1||w.test)&&(this.set.push||w.test)&&now-r.due<90*60e3;
      if(send)p.pushed=mark;await this.write(p,w);
      if(send)await this.deliver(p,this.clueNote(z,w));
    }
    await this.rearm();
  }
  clueNote(z,w){return{title:z.clues[w.open-1],body:w.open===5?'Last clue':`Clue ${w.open} of 5`,tag:w.key+':'+w.open}}
  async rearm(){
    if(this.all('SELECT id FROM outbox LIMIT 1').length)return this.store.setAlarm(Date.now()+500);
    const t=this.all('SELECT min(due) t FROM players')[0].t;if(t)await this.store.setAlarm(Math.max(t,Date.now()+500));else await this.store.deleteAlarm();
  }
  async deliver(p,m){
    /* The standard "declarative" shape: iPhones on 18.4 and later show it themselves, even if the app's own script never wakes up.
       Only sent once a phone has the matching script, because the first version would have blanked the words. */
    const full=p.dw?{web_push:8030,notification:{title:m.title,body:m.body,tag:m.tag,navigate:this.env.APP_ORIGIN+'/Works-Out/#play',silent:false},...m}:m;
    try{const r=await push(p.sub,full,this.keys,this.env.APP_ORIGIN);console.log('push',p.id.slice(0,4),r.status,m.tag,r.headers.get('apns-id')||'');this.kv('push:'+p.id,{at:Date.now(),status:r.status});if(r.status===404||r.status===410){const q=this.player(p.id);if(q){delete q.sub;q.notify=0;await this.write(q,this.when(q,Date.now()))}}else if(!r.ok)console.error('push',r.status,await r.text());return r.ok}
    catch(e){console.error('push',e);return false}
  }

  /* ---------- the portal ---------- */
  async admin(b){
    if(b.op==='pair')return this.pair(b);
    const me=await hash(String(b.key||'')),devices=this.kv('devices')||[];
    if(!b.key||!devices.some(d=>d.id===me)){this.limit('admin',20);throw new Bad('This phone isn’t connected to the portal.',401)}
    const tz=goodZone(b.tz)?b.tz:'UTC',now=Date.now(),today=dayAt(now,tz).date;
    /* Puzzle numbers that someone, somewhere on Earth, has already been given. */
    const played=()=>this.set.beta||!this.set.start?0:daysBetween(this.set.start,dayAt(now,'Pacific/Kiritimati').date)+1,live=played();
    const save=()=>this.kv('settings',this.set),renew=async()=>{for(const p of this.everyone()){const w=this.when(p,now);p0.delete(p);await this.write(p,w)}await this.rearm()};
    const one=id=>{const p=this.player(String(id));if(!p)throw new Bad('That player isn’t there any more.');return p};
    let extra={};
    switch(b.op){
      case'load':break;
      case'save':{
        const answer=word(b.answer),clues=(b.clues||[]).map(c=>text(c,18)),also=(b.also||[]).map(word).filter(Boolean).slice(0,6),note=text(b.note,140);
        if(answer.length<2||answer.length>12)throw new Bad('The answer needs to be one word of 2 to 12 letters.');
        if(clues.length!==5||clues.some(c=>!c))throw new Bad('Fill in all five clues.');
        if(new Set(clues.map(c=>c.toLowerCase())).size<5)throw new Bad('Two of the clues are the same.');
        if(clues.some(c=>word(c).includes(answer)))throw new Bad('One of the clues contains the answer.');
        if(b.id)this.sql.exec('UPDATE puzzles SET answer=?,clues=?,also=?,note=? WHERE id=?',answer,JSON.stringify(clues),JSON.stringify(also),note,b.id);
        else{this.sql.exec('INSERT INTO puzzles(pos,answer,clues,also,note) VALUES(?,?,?,?,?)',this.puzzles.length+1,answer,JSON.stringify(clues),JSON.stringify(also),note);extra.id=this.all('SELECT last_insert_rowid() id')[0].id}
        this.read();break}
      case'swap':{
        const x=this.puzzles[b.a-1],y=this.puzzles[b.b-1];if(!x||!y)throw new Bad('There’s no puzzle on that day.');if(Math.min(b.a,b.b)<=live)throw new Bad('That day has already been played, so it can’t move.');
        this.sql.exec('UPDATE puzzles SET pos=? WHERE id=?',y.pos,x.id);this.sql.exec('UPDATE puzzles SET pos=? WHERE id=?',x.pos,y.id);this.read();break}
      case'remove':{
        const z=this.puzzles.find(z=>z.id===b.id);if(!z)throw new Bad('That puzzle isn’t there any more.');if(z.pos<=live)throw new Bad('That day has already been played, so it can’t be deleted.');
        this.sql.exec('DELETE FROM puzzles WHERE id=?',z.id);this.sql.exec('UPDATE puzzles SET pos=pos-1 WHERE pos>?',z.pos);this.read();break}
      case'import':{
        if(!Array.isArray(b.puzzles)||!b.puzzles.length||b.puzzles.length>1500)throw new Bad('That file doesn’t hold any puzzles.');
        const l=b.puzzles.map(([a,c,also,note])=>[word(a),(c||[]).map(x=>text(x,18)),String(also||'').split(/[ ,]+/).map(word).filter(Boolean),text(note,140)]);
        if(l.some(([a,c])=>a.length<2||a.length>12||c.length!==5||c.some(x=>!x)))throw new Bad('Some of those puzzles are incomplete, so nothing was changed.');
        this.store.transactionSync(()=>{this.sql.exec('DELETE FROM puzzles');l.forEach(([a,c,also,note],i)=>this.sql.exec('INSERT INTO puzzles(pos,answer,clues,also,note) VALUES(?,?,?,?,?)',i+1,a,JSON.stringify(c),JSON.stringify(also),note))});
        if(!this.set.start){this.set.start=today;save()}this.read();break}
      case'set':{
        if('push'in b)this.set.push=!!b.push;if(['never','last','always'].includes(b.letters))this.set.letters=b.letters;if('beta'in b)this.set.beta=!!b.beta;save();break}
      /* Today becomes puzzle n. Nothing else changes. */
      case'number':{const n=Math.round(+b.n);if(!(n>=1&&n<=5000))throw new Bad('Pick a number from 1 up.');this.set.start=addDays(today,1-n);save();await renew();break}
      /* The real beginning: puzzle 1 on a date, and everyone starts from zero. */
      case'launch':{
        if(!/^\d{4}-\d\d-\d\d$/.test(b.date||'')||Number.isNaN(Date.parse(b.date))||Math.abs(daysBetween(today,b.date))>400)throw new Bad('Pick a date.');
        this.set.start=b.date;this.set.beta=false;save();this.sql.exec('DELETE FROM plays');
        for(const p of this.everyone()){for(const k of['play','tplay','test','stats','day','open','missed','pushed'])delete p[k];p0.delete(p);await this.write(p,this.when(p,now))}
        await this.rearm();break}
      case'send':{
        const m={title:text(b.title,60)||'Works Out',body:text(b.body,180),tag:'note:'+now};if(!m.body&&!b.title)throw new Bad('Write a message first.');
        const to=this.everyone().filter(p=>p.sub&&(b.to==='all'||p.id===b.to));if(!to.length)throw new Bad(b.to==='all'?'Nobody has notifications on yet.':'That player has notifications off.');
        for(const p of to)this.sql.exec('INSERT INTO outbox(player,message) VALUES(?,?)',p.id,JSON.stringify(m));await this.wake(now);extra.sent=to.length;break}
      /* A few seconds' delay, so there's time to lock the phone. */
      case'ping':{const p=one(b.id);if(!p.sub)throw new Bad('That player has notifications off.');this.sql.exec('INSERT INTO outbox(player,message) VALUES(?,?)',p.id,JSON.stringify({title:'It always works out!',body:'Notifications are working on this phone.',tag:'ping:'+now}));await this.wake(now+5000);break}
      case'test':{
        /* The copy of the game inside Bryce App may not have been played yet, so it can be made here. */
        if(b.make&&/^[a-f0-9]{32}$/.test(b.id||'')&&!this.player(b.id))await this.write({id:b.id,tz,made:now,notify:0,name:'Bryce App'},{});
        const p=one(b.id);let ping=false;
        if(b.do==='start'){const pos=Math.round(+b.pos)||1;if(!this.at(pos))throw new Bad('There’s no puzzle there.');p.test={run:code(6),pos,open:Math.min(5,Math.max(1,+b.open||1)),...b.step?{step:Math.min(3600,Math.max(10,+b.step)),at:now}:{}};delete p.tplay;ping=true}
        else{this.moveTest(p,b,now);ping=b.do!=='stop'}
        const w=this.when(p,now);if(ping)p.pushed=w.key+':'+w.open;await this.write(p,w);
        const z=this.puzzle(p,w);if(ping&&b.push&&p.sub&&z&&!p.tplay?.done){this.sql.exec('INSERT INTO outbox(player,message) VALUES(?,?)',p.id,JSON.stringify(this.clueNote(z,w)));await this.wake(now);extra.sent=1}
        await this.rearm();break}
      case'resetday':{const p=one(b.id);this.resetDay(p,now);await this.write(p,this.when(p,now));break}
      case'forget':one(b.id);this.sql.exec('DELETE FROM players WHERE id=?',b.id);this.sql.exec('DELETE FROM plays WHERE player=?',b.id);this.kv('push:'+b.id,null);break;
      case'code':extra.code=await this.pairCode();break;
      case'unpair':this.kv('devices',devices.filter(d=>d.id!==b.id));break;
      default:throw new Bad('Bryce App needs a refresh.');
    }
    const players=this.everyone().map(p=>{const w=this.when(p,now),y=p[this.slot(p)],on=y?.key===w.key?y:null;return{id:p.id,name:p.name||'',tag:p.id.slice(0,4).toUpperCase(),tz:p.tz,seen:p.seen,notify:p.sub?p.notify:0,last:this.kv('push:'+p.id),streak:this.streak(p,w),played:p.stats?.played||0,points:p.stats?.points||0,day:w.key,open:w.open,guesses:on?on.guesses.map(g=>g[0]):[],done:on?.done||0,clue:on?.clue||0,test:p.test?{pos:p.test.pos,open:w.open,step:p.test.step||0}:null}});
    const u=this.kv('use'),utc=new Date(now).toISOString().slice(0,10);
    return{...extra,settings:this.set,today,todayN:this.set.start?daysBetween(this.set.start,today)+1:1,live:played(),use:(u?.day===utc?u.n:0)+this.hits,players,devices:devices.map(d=>({...d,me:d.id===me})),
      days:this.all('SELECT day,result,count(*) n FROM plays WHERE day>=? GROUP BY day,result ORDER BY day DESC',addDays(today,-14)),
      ...b.op==='load'||['save','swap','remove','import'].includes(b.op)?{puzzles:this.puzzles.map(z=>[z.id,z.answer,z.clues,z.also,z.note])}:{}};
  }
  async pairCode(){const c=code(10);this.kv('pair',{h:await hash(c),until:Date.now()+15*60e3});return c}
  /* The first phone uses the SETUP_CODE secret, which works once. Later phones use a code from a connected one. */
  async pair(b){
    this.limit('pair',10);const h=await hash(tidyCode(b.code)),p=this.kv('pair'),first=this.env.SETUP_CODE&&await hash(tidyCode(this.env.SETUP_CODE));
    if(p&&p.h===h&&p.until>Date.now())this.kv('pair',null);
    else if(first&&h===first&&this.kv('setup')!==h)this.kv('setup',h);
    else throw new Bad('That code isn’t right, or it has already been used.',401);
    const key=[...crypto.getRandomValues(new Uint8Array(24))].map(x=>x.toString(16).padStart(2,'0')).join('');
    this.kv('devices',[...(this.kv('devices')||[]),{id:await hash(key),name:text(b.name,30)||'Phone',added:new Date().toISOString().slice(0,10)}].slice(-10));
    return{key};
  }
}
/* what each loaded player looked like in storage, so unchanged rows aren't written again */
const p0=new WeakMap();
