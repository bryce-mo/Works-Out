/* Works Out notifications. Nothing is kept offline on purpose: the clues live online. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>{
  let m={};try{m=e.data.json()}catch(x){}
  e.waitUntil(Promise.all([
    self.registration.showNotification(m.title||'Works Out',{body:m.body||'',tag:m.tag||undefined,icon:'icon-192.png'}),
    self.clients.matchAll({type:'window'}).then(l=>l.forEach(c=>c.postMessage('clue')))]));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{const c=l.find(c=>c.url.startsWith(self.registration.scope));if(c){c.postMessage('open');return c.focus()}return self.clients.openWindow(self.registration.scope+'#play')}));
});
