/* Works Out, VERSION='1.0.5'
   Draws whatever the server says is true. Answers and future clues never reach this page early. */
(()=>{
const VERSION='1.0.5',API='https://works-out.brycemo.workers.dev/play',SITE='https://bryce-mo.github.io/Works-Out/';
const HOURS=['7 am','10 am','1 pm','4 pm','7 pm'],$=(q,e=document)=>e.querySelector(q),app=$('#app'),sheet=$('#sheet');
const ua=navigator.userAgent,ios=/iPhone|iPad|iPod/.test(ua)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1,android=/Android/.test(ua);
const boxed=window.top!==window.self,installed=navigator.standalone===true||matchMedia('(display-mode:standalone)').matches;
const inApp=/FBAN|FBAV|Instagram|Messenger|Line\/|Snapchat|TikTok|musical_ly/.test(ua);
if(boxed)document.body.classList.add('boxed');

/* this phone's saved bits */
const get=k=>{try{return localStorage.getItem('works-out:'+k)}catch(e){return null}},put=(k,v)=>{try{localStorage.setItem('works-out:'+k,v)}catch(e){}};
let me=get('me');if(!/^[a-f0-9]{32}$/.test(me||'')){me=[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');put('me',me)}

let s=null,view='home',typed='',busy=false,trouble='',said='',skew=0,asked=0,born=Date.now(),flash='',words=null,sure='',install=null;
const zone=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'}catch(e){return'UTC'}};
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ICON={help:'M9 9.200a3.100 3.100 0 1 1 4.400 2.900c-.900.400-1.400 1-1.400 2M12 17.300v.1',stats:'M5 20v-7M12 20V4M19 20v-11',bell:'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 21h4',back:'M15 5l-7 7 7 7',shut:'M6 6l12 12M18 6 6 18',tick:'M5 12.500l4.500 4.500L19 7.500',share:'M12 15V3.500M8 7l4-4 4 4M7 11H5v10h14V11h-2',del:'M9 6h11v12H9l-6-6zM12.500 9.500l4.500 5M17 9.500l-4.500 5',more:'M5 12h.01M12 12h.01M19 12h.01',plus:'M4 4h16v16H4zM12 8.500v7M8.500 12h7'};
const ic=n=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${n==='help'?'<circle cx="12" cy="12" r="10"/>':''}<path d="${ICON[n]}"/></svg>`;
/* An open sheet covers everything outside it, so messages move inside while one is up. */
const note=$('#toast');let toastT;const toast=t=>{const e=note;(sheet.open?sheet:document.body).append(e);e.textContent=t;e.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>e.hidden=true,2600)};
const now=()=>Date.now()+skew;

async function ask(op,more={}){
  let r;try{r=await fetch(API,{method:'POST',body:JSON.stringify({me,tz:zone(),op,dw:1,...more}),signal:AbortSignal.timeout(15000)})}catch(e){throw Error(navigator.onLine===false?'You’re offline. Works Out needs a connection.':'Couldn’t reach Works Out. Check your connection.')}
  const j=await r.json().catch(()=>null);if(!r.ok||!j)throw Error(j?.error||'Something went wrong. Try again.');return j;
}
function take(j){const old=s;s=j;skew=j.now-Date.now();asked=Date.now();trouble='';
  if(old&&old.key!==j.key){typed='';said='';flash=''}else if(old&&j.open>old.open&&!j.done){flash='clue';said=''}return old}
async function refresh(){try{take(await ask('state'))}catch(e){trouble=e.message}draw();plan();keepBuzz()}
/* Nothing polls. It asks when it's opened or brought back, and once when the next clue is due. */
let planT;function plan(){clearTimeout(planT);if(s?.next)planT=setTimeout(()=>{if(!document.hidden)refresh()},Math.min(2**31-1,Math.max(1500,s.next-now()+800+Math.random()*1200)))}
function awake(){if(document.hidden)return;if(Date.now()-born>864e5)return location.reload();if(!s||Date.now()-asked>1500)refresh();else draw()}

/* the logo: five equal bars, each a step further on */
const MARK='<svg class="mark" viewBox="0 0 380 338" aria-hidden="true">'+[1,2,3,4,5].map(n=>`<rect x="${(n-1)*32.500}" y="${(n-1)*70}" width="250" height="58" rx="29" fill="var(--b${n})"/>`).join('')+'</svg>';
const tint=n=>`--i:${n-1};--c:var(--b${n})${n>3?';--t:#fff':''}`;

/* ---------- pages ---------- */
const until=t=>{let m=Math.max(0,Math.ceil((t-now())/1000));if(m<60)return m+' s';m=Math.ceil(m/60);return m<60?m+' min':`${Math.floor(m/60)} h ${m%60} min`};
const label=()=>s.test?`Test, puzzle ${s.n}`:s.n?`No. ${s.n}`:'Beta';
const days=n=>`${n} day${n===1?'':'s'}`;
function draw(){view==='gate'?gate():view==='play'&&s&&!s.soon?play():home()}
function home(){
  const started=s?.guesses?.length,go=!s?'Play':s.done?'See result':started?'Keep going':'Play';
  const opens=s?.soon&&s.next?new Date(s.next).toLocaleDateString('en-NZ',{weekday:'long',day:'numeric',month:'long'}):'';
  app.innerHTML=`<div class="home"><nav>${iconBtn('stats','Your stats')}${iconBtn('bell','Settings and notifications')}${iconBtn('help','How to play')}</nav>
  <div class="hero">${MARK}<h1>Works Out</h1><p class="tag">One word. Five clues.<br>All day to work it out.</p></div>
  <div class="foot">${trouble?`<p class="note" role="alert">${esc(trouble)}</p>`:s?.missed&&!started&&!s.done?`<p class="note">Yesterday’s word was ${esc(s.missed)}.</p>`:''}
    ${s&&!trouble?`<div class="when"><span>${s.soon?(opens?`Starts ${opens}, 7\u00a0am`:'The first puzzle is on its way'):label()}</span>${s.stats.streak?`<span>${s.stats.streak} day streak</span>`:''}</div>`:''}
    ${trouble?'<button class="btn" data-do="retry">Try again</button>':s?.soon?'':`<button class="btn" data-do="play" ${s?'':'disabled'}>${s?go:'One moment…'}</button>`}
    ${s&&!trouble&&quiet()?'<button class="btn line" data-do="buzz">Turn on notifications</button>':''}</div></div>`;
}
const iconBtn=(n,l)=>`<button class="icon" data-do="${n}" aria-label="${l}">${ic(n)}</button>`;
function play(){
  const tried=s.guesses.filter((g,i)=>!(s.done===1&&i===s.guesses.length-1)).map(g=>`<s>${esc(g[0].toLowerCase())}</s>`);
  app.innerHTML=`<div class="play ${flash==='end'&&s.done===1?'now':''}">${testing()}<div class="head">${iconBtn('back','Back')}<h1>${label()}</h1>${iconBtn('help','How to play')}</div>
  <ol class="day">${HOURS.map((h,i)=>{const c=s.clues[i],n=i+1;return c?`<li class="bar ${flash==='clue'&&n===s.open?'new':''}" style="${tint(n)}">${esc(c)}</li>`:`<li class="bar shut" style="--i:${i}"><span>${s.test?`Clue ${n}`:h}</span>${n===s.open+1&&s.next?`<span data-until>in ${until(s.next)}</span>`:''}</li>`}).join('')}</ol>
  <div class="desk">${tried.length?`<p class="tried">Already Guessed: ${tried.join(' ')}</p>`:''}${s.done?end():s.left?keys():wait()}</div></div>`;
  if(flash){const f=flash;flash='';if(f==='clue')setTimeout(()=>$('.bar.new')?.classList.remove('new'),700)}
  if(!s.done&&s.left){entry();loadWords()}
}
const testing=()=>s.test?`<div class="testing"><b>Test</b>${s.open<5&&!s.done?'<button data-test="clue">Next clue</button>':''}<button data-test="again">Restart</button><button data-test="next">Next puzzle</button><button data-test="stop">Exit</button></div>`:'';
async function moveTest(what){if(busy)return;busy=true;try{take(await ask('test',{do:what}));typed='';said='';if(what!=='clue')flash='clue'}catch(e){toast(e.message)}busy=false;draw();plan()}
const worth=()=>6-s.open;
const CHEER=['Not that one.','Not that one. It’ll work out.','It’ll work out. It always does.','You’ll get it. It always works out!'],cheer=()=>CHEER[Math.min(4,s.guesses.length)-1]||'It’ll work out.';
function keys(){
  const k=r=>[...r].map(c=>`<button class="key" data-key="${c}">${c}</button>`).join('');
  return `<div class="entry" aria-live="polite"></div><p class="status" role="status"></p><div class="keys"><div>${k('QWERTYUIOP')}</div><div>${k('ASDFGHJKL')}</div><div><button class="key go" data-key="Enter">Guess</button>${k('ZXCVBNM')}<button class="key del" data-key="Backspace" aria-label="Delete">${ic('del')}</button></div></div>${s.open===5&&s.guesses.length?'<button class="btn plain" data-do="stop">Show me the answer</button>':''}`;
}
function entry(){
  const e=$('.entry'),st=$('.status');if(!e)return;const L=s.letters||0;
  e.innerHTML=typed||L?[...typed].map(c=>`<b>${c}</b>`).join('')+(L>typed.length?'<i></i>'.repeat(L-typed.length):''):'<span class="blank">What links them?</span>';
  if(s.open===1&&!typed&&!L)e.innerHTML='<span class="blank">What could it be?</span>';
  const n=s.left;st.textContent=said||`${n} guess${n===1?'':'es'} ready. Worth ${worth()} point${worth()===1?'':'s'} right now.${s.open<5&&n===1&&!typed?' Or save it.':''}`;
  $('.key.go')?.setAttribute('aria-disabled',busy||typed.length<2);
}
function wait(){
  return `<div class="wait"><h2>${cheer()}</h2><p>${s.open<5&&s.next?`Your next clue and guess land <span class="count" data-until>in ${until(s.next)}</span>.`:s.test?'Tap Next clue at the top.':''}</p>${quiet()?'<button class="btn" data-do="buzz">Buzz me when it lands</button>':''}</div>`;
}
/* out of five: a star for each point, a circle for each one that got away */
const marks=()=>'⚪'.repeat(5-s.points)+'⭐'.repeat(s.points);
/* One line per guess, one circle per letter. Guess 2 belongs to clue 2: red if it was made then, hollow if it was saved for later. */
const dot=([w,c],i)=>s.done===1&&i===s.guesses.length-1?'🟢':c>i+1?'⭕️':'🔴';
const grid=()=>hush()?s.guesses.map(dot).join(''):s.guesses.map((g,i)=>['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣'][i]+' '+dot(g,i).repeat(g[0].length)).join('\n');
/* A hidden extra: hold the share button for a second to share one circle per guess, which gives no word lengths away. */
const hush=()=>get('hush')==='1',shareLabel=()=>ic('share')+`Share ${s.done===1?`${s.points} point${s.points===1?'':'s'}`:'result'}${hush()?', no spoilers':''}`;
let holdT,held=false;
document.addEventListener('pointerdown',e=>{const b=e.target.closest('.share');held=false;if(!b||e.button)return;b.classList.add('hold');
  holdT=setTimeout(()=>{held=true;put('hush',hush()?'0':'1');navigator.vibrate?.(15);b.classList.remove('hold');b.classList.add('flip');b.querySelector('span').innerHTML=shareLabel();setTimeout(()=>b.classList.remove('flip'),400)},1000)});
for(const n of['pointerup','pointercancel','pointerleave'])document.addEventListener(n,()=>{clearTimeout(holdT);$('.share.hold')?.classList.remove('hold')});
document.addEventListener('contextmenu',e=>{if(e.target.closest('.share'))e.preventDefault()});
function end(){
  const won=s.done===1;
  return `<div class="end ${won?'':'lost'}" role="status"><div class="word">${esc(s.answer[0]+s.answer.slice(1).toLowerCase())}</div><h2>${won?'It always works out!':'I’m sure it’ll work out tomorrow.'}</h2>${s.note?`<p class="why">${esc(s.note)}</p>`:''}
  <p class="marks" aria-hidden="true">${marks()}</p><button class="btn share" data-do="share"><span>${shareLabel()}</span></button>
  <p class="later">${s.test?'Test finished.':`${s.stats.streak>1?`${s.stats.streak} days in a row. `:''}Next puzzle <span data-until>in ${until(s.next)}</span>.`}</p></div>`;
}
setInterval(()=>{if(document.hidden||!s?.next)return;for(const e of document.querySelectorAll('[data-until]'))e.textContent='in '+until(s.next)},1000);

/* ---------- guessing ---------- */
/* A big ordinary word list, only used to catch typos before they cost a guess. */
async function loadWords(){if(words)return;words=new Set();try{const r=await fetch('words.txt');if(r.ok)words=new Set((await r.text()).split('\n'))}catch(e){}}
function press(k){
  if(view!=='play'||!s||s.done||!s.left||busy||sheet.open)return;
  if(k==='Enter')return guess();said='';sure='';
  if(k==='Backspace')typed=typed.slice(0,-1);else if(/^[a-z]$/i.test(k)&&typed.length<14)typed+=k.toUpperCase();else return;entry();
}
const shake=()=>{const e=$('.entry');if(!e)return;e.classList.remove('no');void e.offsetWidth;e.classList.add('no')};
async function guess(){
  if(typed.length<2){said='Type a word first.';entry();return}
  if(s.guesses.some(g=>g[0]===typed)){said='You’ve already tried that one.';entry();shake();return}
  if(words?.size&&!words.has(typed.toLowerCase())&&sure!==typed){sure=typed;said='Is that spelled right? Tap Guess again if so.';entry();shake();return}
  busy=true;said='';entry();
  try{const j=await ask('guess',{key:s.key,word:typed});take(j);
    if(j.stale){toast('A new puzzle has started.');typed=''}else if(j.again)said='You’ve already tried that one.';else{typed='';if(j.done)flash='end';else said=cheer()}
    busy=false;draw();if(!j.done&&!j.stale)shake();plan();
  }catch(e){busy=false;said=e.message;entry()}
}
async function stop(){if(!stop.sure){stop.sure=true;toast('Tap again to give up on today’s word.');setTimeout(()=>stop.sure=false,3000);return}stop.sure=false;try{take(await ask('stop',{key:s.key}));flash='end'}catch(e){toast(e.message)}draw();plan()}
async function share(){
  if(held){held=false;return}
  const text=`Works Out ${s.n&&!s.test?`No. ${s.n}`:s.test?'test':'beta'}\n${marks()} ${s.points} point${s.points===1?'':'s'}\n${s.guesses.length?'\n'+grid()+'\n':''}\n${SITE}`;
  if(navigator.share&&(ios||android))try{await navigator.share({text});return}catch(e){if(e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(text);toast('Copied. Paste it anywhere.')}catch(e){toast('Couldn’t copy that here.')}
}

/* ---------- notifications ---------- */
/* Inside Bryce App the alerts would belong to the wrong app, so they're only offered in the real one. */
const canBuzz=()=>!boxed&&'Notification'in window&&'PushManager'in window&&'serviceWorker'in navigator&&(!ios||installed);
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const signUp=r=>r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:s.vapid});
/* Phones can quietly drop or change their notification address. Each time the app opens it checks the server still has the
   right one, and offers the button again if notifications have stopped working. */
let lost=false;const quiet=()=>canBuzz()&&s&&(!s.notify||lost);
async function keepBuzz(){
  if(!canBuzz()||!s?.notify||s.test)return;const was=lost;
  try{
    if(Notification.permission!=='granted')throw 0;const r=await navigator.serviceWorker.ready,sub=(await r.pushManager.getSubscription()||await signUp(r)).toJSON();
    if(!sub.endpoint.endsWith(s.sub))take(await ask('notify',{mode:s.notify,sub}));lost=false;
  }catch(e){lost=true}
  if(lost!==was)draw();
}
async function buzz(mode){
  try{if(!s)take(await ask('state'));
    let sub;if(mode){
      const p=Notification.requestPermission();if(await p!=='granted')throw Error(ios?'Notifications are off for Works Out. Turn them on in your phone’s Settings, under Notifications.':'Your browser is blocking notifications for this site. Allow them in its settings.');
      const r=await navigator.serviceWorker.ready,old=await r.pushManager.getSubscription();
      /* Turning them on from off starts with a fresh address, so off and on again is a real fix. */
      if(old&&(quiet()||b64(old.options.applicationServerKey)!==s.vapid))await old.unsubscribe();
      sub=(await signUp(r)).toJSON();
    }
    take(await ask('notify',{mode,sub}));lost=false;toast(mode===1?'You’ll get all five clues.':mode===2?'You’ll get the first clue each morning.':'Notifications are off.');
  }catch(e){toast(e.message||'That didn’t work. Try again.')}
  draw();plan();return!!s?.notify===!!mode&&!lost;
}

/* ---------- sheets ---------- */
function open(title,html){sheet.className='';sheet.innerHTML=`<div class="sheet"><header><h2 tabindex="-1" autofocus>${title}</h2>${iconBtn('shut','Close')}</header>${html}</div>`;if(!sheet.open)sheet.showModal();sheet.scrollTop=0}
sheet.addEventListener('click',e=>{if(e.target===sheet&&slide<0)sheet.close()});
const RULES=()=>`<p>Find the one word that connects all five clues.</p>
  <ul class="demo">${[['Bouncy','7 am',1],['Chess','10 am',2],['Sand','1 pm',3],['Castle','The answer',4]].map(([w,h,n])=>`<li class="bar" style="${tint(n)}">${w}<small>${h}</small></li>`).join('')}</ul>
  <p>Some clues are another meaning of the word. Others finish a phrase with it.</p>
  <h3>Clues land through the day</h3><p>7 am, 10 am, 1 pm, 4 pm and 7 pm, wherever you are. You have until 7 the next morning.</p>
  <h3>One guess per clue</h3><p>Use it straight away, or save it for when you know more. Saved guesses add up.</p>
  <h3>The sooner, the better</h3><p>Solve it on the first clue for 5 points, down to 1 point on the last.</p>`;
function help(first){open('How to play',`${RULES()}<button class="btn" style="margin-top:24px" data-do="${first?'begin':'shut'}">${first?'Let’s play':'Got it'}</button>`)}

/* ---------- first launch from the Home Screen ----------
   Four slides. It can't be waved away, and comes back until it's been finished. */
let slide=-1;
function intro(n){
  const S=[
    ['Welcome to Works Out',`${MARK}<h2 tabindex="-1" autofocus>Welcome to Works Out</h2><p>One word. Five clues.<br>All day to work it out.</p>`,'<button class="btn" data-slide="1">Get started</button><button class="btn plain" data-do="bring">I have a code from my old phone</button>'],
    ['Your name',`<h2 tabindex="-1">What’s your name?</h2><p>Bryce can see your name and how your games went.</p><form id="hello" data-form="hello"><input id="name" maxlength="24" autocomplete="given-name" autocapitalize="words" autocorrect="off" enterkeyhint="done" aria-label="Your name" placeholder="Your name"></form>`,'<button class="btn" form="hello">Continue</button>'],
    ['Notifications',`<div class="pings" aria-hidden="true">${[['Bouncy','Clue 1 of 5','7 am'],['Chess','Clue 2 of 5','10 am'],['Sand','Clue 3 of 5','1 pm']].map(([w,c,h],i)=>`<div class="ping" style="--i:${i}">${MARK}<span><b>${w}</b>${c}</span><small>${h}</small></div>`).join('')}</div><h2 tabindex="-1" autofocus>${s?.notify?'Notifications are on':'Get each clue as it lands'}</h2><p>${s?.notify?'Each clue will come straight to your phone.':'It’s the best way to play. The clue is right there on your phone, and they stop once you’ve solved it.'}</p>`,s?.notify?'<button class="btn" data-slide="3">Continue</button>':'<button class="btn" data-do="introbuzz">Turn on notifications</button><button class="btn plain" data-slide="3">Not now</button>'],
    ['How to play',`<div class="rules"><h2 tabindex="-1" autofocus>How to play</h2>${RULES()}</div>`,'<button class="btn" data-do="ready">Let’s play</button>']];
  const back=n<slide;slide=n;sheet.className='intro';
  sheet.innerHTML=`<div class="steps" role="img" aria-label="Step ${n+1} of 4">${S.map((_,i)=>`<i class="${i<=n?'on':''}" style="${tint(i+1)}"></i>`).join('')}</div><div class="slide ${back?'back':''} s${n}">${S[n][1]}</div><div class="acts">${S[n][2]}</div>`;
  if(!sheet.open)sheet.showModal();if(n===1)$('#name').value=s?.name||'';
}
sheet.addEventListener('cancel',e=>{if(slide>=0)e.preventDefault()});
function stats(){const t=s?.stats;if(!t)return;const top=Math.max(1,...t.dist);
  open('Your stats',`<div class="nums"><div><b>${t.streak}</b><span>Streak</span></div><div><b>${t.best}</b><span>Best</span></div><div><b>${t.played}</b><span>Played</span></div><div><b>${t.points}</b><span>Points</span></div></div>
  <h3>${t.played?`Solved ${Math.round(100*t.won/t.played)}% of the time`:'Your results will show up here'}</h3><div class="bars">${t.dist.map((n,i)=>`<div><span>${i<5?`Clue ${i+1}`:'Missed'}</span><i style="--w:${100*n/top}%;--c:${i<5?`var(--b${i+1})`:'var(--ink)'};${i>2?'--t:#fff':''}">${n}</i></div>`).join('')}</div>${s.beta?'<p class="dim" style="margin-top:20px">This is the beta, so these start again at launch.</p>':''}`)}
function settings(){if(!s)return;const m=lost?0:s.notify;
  open('Settings',`<h3 style="margin-top:4px">Notifications</h3>${canBuzz()?`<div class="pick" role="radiogroup" aria-label="Notifications">${[[1,'Every clue, as it lands'],[2,'Just the first clue at 7 am'],[0,'Off']].map(([v,t])=>`<button role="radio" aria-checked="${m===v}" data-mode="${v}">${t}</button>`).join('')}</div>${m?'<button class="btn plain" data-do="ping">Send me a test</button>':''}`:`<p class="dim">${boxed?'Turn these on in the Works Out app itself.':ios&&!installed?'Add Works Out to your Home Screen first, then open it from there.':'This browser can’t show notifications.'}</p>`}
  <h3>Your name</h3><form class="field" data-form="name"><input id="name" maxlength="24" autocomplete="off" aria-label="Your name" autocapitalize="words"><button class="btn">Save</button></form><p class="dim" style="margin-top:8px;font-size:15.500px">Bryce can see your name and how your games went.</p>
  <h3>Changing phones</h3><p class="dim">Take your streak with you. Get a code here, then type it into Works Out on the new phone.</p><div id="move" style="margin:12px 0"><button class="btn line" data-do="move">Get a code</button></div><form class="field" data-form="claim"><input id="claim" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" aria-label="Code from your other phone" placeholder="Code from old phone"><button class="btn">Use it</button></form>
  <p class="dim" style="margin-top:26px;font-size:15px">Version ${VERSION}. Player ${s.tag}.</p>`);$('#name').value=s.name}
/* Shows its working, then a tick. */
async function working(b,job,done='Saved'){const was=b.innerHTML;b.disabled=true;b.classList.add('busy');try{await job();b.innerHTML=ic('tick')+done;b.classList.replace('busy','did');await new Promise(ok=>setTimeout(ok,900));return true}catch(x){toast(x.message);return false}finally{b.disabled=false;b.classList.remove('busy','did');b.innerHTML=was}}
sheet.addEventListener('submit',async e=>{e.preventDefault();const f=e.target.dataset.form,b=e.submitter||e.target.querySelector('.btn')||$(`[form=${e.target.id}]`);document.activeElement?.blur();
  if(f==='hello'){const name=$('#name').value.trim();if(!name){toast('Pop your name in first.');return}if(await working(b,async()=>take(await ask('name',{name})),'Nice to meet you'))intro(canBuzz()?2:3);return}
  if(f==='bring'){let j;if(await working(b,async()=>{j=await ask('claim',{code:$('#claim').value});me=j.me;put('me',me);take(await ask('state'))},'Welcome back'))intro(s.name?canBuzz()?2:3:1);return}
  try{if(f==='name'){if(!$('#name').value.trim())throw Error('Your name can’t be empty.');if(await working(b,async()=>take(await ask('name',{name:$('#name').value}))))toast('Your name is saved.')}
    if(f==='claim'){const j=await ask('claim',{code:$('#claim').value});me=j.me;put('me',me);sheet.close();toast('Your streak is here now.');view='home';s=null;refresh()}}catch(x){toast(x.message)}});

/* ---------- add to home screen ---------- */
function gate(){
  const share=ic('share'),more=ic('more');
  const steps=inApp?[`Open this page in ${ios?'Safari':'Chrome'}<small>Look for a menu or compass button on this screen, or copy the link below.</small>`,`Tap Share, then Add to Home Screen`]:ios?[`Tap ${share} Share<small>Can’t see it? Tap ${more} first.</small>`,`Tap ${ic('plus')} Add to Home Screen<small>You may need to scroll down, or tap View More.</small>`,'Tap Add, then open Works Out from its icon']:['Tap the menu in the corner of your browser','Tap Add to Home screen, or Install app','Open Works Out from its icon'];
  app.innerHTML=`<div class="gate">${MARK}<h1>Add to Home Screen</h1><p>Works Out needs a spot on your Home Screen so it can keep your streak and send you each clue.</p>${install&&!inApp?'<button class="btn" data-do="install">Add to Home Screen</button>':`<ol>${steps.map(t=>`<li><div>${t}</div></li>`).join('')}</ol>${inApp?'<button class="btn" data-do="copy">Copy the link</button>':''}`}<div class="last"><button class="btn plain" data-do="browser">Continue in browser</button></div></div>`;
}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e;if(view==='gate')draw()});
addEventListener('appinstalled',()=>{install=null;toast('Added. Open Works Out from its icon.')});

/* ---------- taps ---------- */
const enter=()=>{view='home';if(installed&&!boxed){if(!get('ready'))intro(0)}else if(!get('seen'))help(true)};
const DO={play(){view='play';flash='clue';draw();history.replaceState(null,'','#play')},back(){view='home';said='';draw();history.replaceState(null,'','#')},retry:refresh,share,stop,stats,help(){help(false)},bell:settings,buzz(){buzz(1)},shut(){sheet.close()},
  begin(){sheet.close();if(s&&!s.soon)DO.play()},browser(){try{sessionStorage.setItem('works-out:browser','1')}catch(e){}enter();draw()},
  ready(){put('ready','1');slide=-1;DO.begin()},async introbuzz(){const b=$('[data-do=introbuzz]');b.disabled=true;b.classList.add('busy');const ok=await buzz(1);if(slide===2){if(ok)intro(3);else{b.disabled=false;b.classList.remove('busy')}}},
  bring(){$('.slide',sheet).innerHTML='<h2 tabindex="-1">Bring your streak</h2><p>On your old phone, open Settings in Works Out and tap Get a code.</p><form id="bring" data-form="bring"><input id="claim" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" aria-label="Code from your old phone" placeholder="Code"></form>';$('.acts',sheet).innerHTML='<button class="btn" form="bring">Bring it over</button><button class="btn plain" data-slide="0">Back</button>'},
  async install(){const p=install;install=null;p?.prompt();await p?.userChoice.catch(()=>{});draw()},async copy(){try{await navigator.clipboard.writeText(SITE);toast('Link copied.')}catch(e){toast(SITE)}},
  async ping(){try{take(await ask('ping'));toast('Coming in a few seconds. Lock your phone to see it.')}catch(e){toast(e.message)}},
  async move(){try{const j=await ask('move');take(j);$('#move').innerHTML=`<p class="code">${j.move}</p><p class="dim">Works once, for the next 15 minutes.</p>`}catch(e){toast(e.message)}}};
sheet.addEventListener('close',()=>{put('seen','1');if(sheet.contains(note))document.body.append(note)});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.key)press(d.key);else if(d.test)moveTest(d.test);else if(d.slide)intro(+d.slide);else if(d.mode){sheet.close();buzz(+d.mode)}else if(d.do)DO[d.do]?.()});
document.addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.altKey||e.target.matches('input'))return;if(e.key==='Enter'&&document.activeElement?.matches('button:not(.key)'))return;if(view==='play'&&(e.key==='Enter'||e.key==='Backspace'||/^[a-z]$/i.test(e.key))){e.preventDefault();press(e.key)}});
document.addEventListener('visibilitychange',awake);addEventListener('hashchange',()=>{if(location.hash==='#play'&&slide<0&&view!=='gate'){view='play';refresh()}});addEventListener('pageshow',e=>{if(e.persisted)awake()});addEventListener('online',()=>{if(trouble)refresh()});
if('serviceWorker'in navigator){navigator.serviceWorker.register('sw.js').catch(()=>{});navigator.serviceWorker.addEventListener('message',e=>{if(e.data==='open'&&s){view='play'}if(!document.hidden)refresh()})}

const skipped=(()=>{try{return sessionStorage.getItem('works-out:browser')}catch(e){return 0}})();
if(!boxed&&!installed&&(ios||android)&&!skipped)view='gate';else{enter();if(location.hash==='#play'&&slide<0)view='play'}
draw();refresh();
})();
