/* Native Web Push. No third-party scripts, session tokens or app asset cache. */
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
const internalUrl = value => { try { const u=new URL(value||'/',self.location.origin);return u.origin===self.location.origin?u.href:self.location.origin+'/'; } catch { return self.location.origin+'/'; } };
const receipt = (data,action) => !data.id||!data.token ? Promise.resolve() : fetch('/api/notification-center/receipt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:data.id,userId:data.userId,token:data.token,action})}).catch(()=>{});
self.addEventListener('push', event => {
  let data;try{data=event.data.json();}catch{data={title:'Sistem Producție',body:'Ai o notificare nouă.',url:'/'};}
  event.waitUntil((async()=>{
    await self.registration.showNotification(data.title||'Sistem Producție',{body:data.body||'',icon:'/icon-192x192.png',badge:'/icon-192x192.png',tag:data.messageId||data.id||'production',renotify:false,silent:!!data.silent,data:{...data,url:internalUrl(data.url)}});
    await Promise.all([receipt(data,'displayed'),self.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>Promise.all(clients.map(client=>client.postMessage({type:'notification-center-refresh'}))))]);
  })());
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();const data=event.notification.data||{},url=internalUrl(data.url);
  event.waitUntil((async()=>{await receipt(data,'opened');const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});const client=clients.find(c=>c.url===url)||clients.find(c=>new URL(c.url).origin===self.location.origin);if(client){await client.focus();await client.navigate(url);}else await self.clients.openWindow(url);})());
});
