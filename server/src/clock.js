/* Local time without a library. A puzzle day runs from 7 am to 7 am on the player's own clock. */
export const SLOTS=[7,10,13,16,19];
const cache=new Map();
const format=tz=>{let f=cache.get(tz);if(!f)cache.set(tz,f=new Intl.DateTimeFormat('en-US',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}));return f};
export const goodZone=tz=>{try{if(typeof tz!=='string'||tz.length>60)return false;format(tz);return true}catch(e){return false}};
const parts=(ms,tz)=>{const o={};for(const p of format(tz).formatToParts(ms))o[p.type]=+p.value;return o};
const offset=(ms,tz)=>{const p=parts(ms,tz);return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second)-Math.floor(ms/1000)*1000};
export const addDays=(d,n)=>new Date(Date.parse(d+'T00:00Z')+n*864e5).toISOString().slice(0,10);
export const daysBetween=(a,b)=>Math.round((Date.parse(b+'T00:00Z')-Date.parse(a+'T00:00Z'))/864e5);
/* The moment a clock in tz reads hour o'clock on date. Works either side of a daylight saving change. */
export function moment(date,hour,tz){const want=Date.parse(date+'T00:00Z')+hour*36e5;return want-offset(want-offset(want,tz),tz)}
/* Which puzzle day it is, and how many of its clues are out. */
export function dayAt(ms,tz){
  const p=parts(ms,tz),date=`${p.year}-${String(p.month).padStart(2,'0')}-${String(p.day).padStart(2,'0')}`;
  return p.hour<7?{date:addDays(date,-1),open:5}:{date,open:SLOTS.filter(h=>h<=p.hour).length};
}
export function nextSlot(ms,tz){
  const from=addDays(dayAt(ms,tz).date,-1);
  for(let d=0;d<5;d++)for(const h of SLOTS){const t=moment(addDays(from,d),h,tz);if(t>ms)return t}
}
