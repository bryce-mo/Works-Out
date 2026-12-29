// Sets the version everywhere at once: node tools/release.mjs        (raises the last number)
//                                      node tools/release.mjs 1.1.0  (sets it)
import{readFileSync,writeFileSync}from'node:fs';
const root=new URL('..',import.meta.url),read=f=>readFileSync(new URL(f,root),'utf8');
const old=read('index.html').match(/VERSION='(\d+\.\d+\.\d+)'/)[1],p=old.split('.'),now=process.argv[2]||`${p[0]}.${p[1]}.${+p[2]+1}`;
if(!/^\d+\.\d+\.\d+$/.test(now))throw Error('Use a version like 1.2.3');
for(const f of['index.html','app.js','app.css'])writeFileSync(new URL(f,root),read(f).replaceAll(`VERSION='${old}'`,`VERSION='${now}'`).replaceAll(`?v=${old}"`,`?v=${now}"`));
console.log(`${old} -> ${now}`);
