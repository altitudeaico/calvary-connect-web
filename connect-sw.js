/* No offline cache, no authentication tokens, and no message bodies. */
'use strict';
const allowed={notice:'announcements',church:'chat',study:'study-chat',test:'notifications'};
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let v={};try{v=event.data?.json()||{}}catch{}
 const type=Object.keys(allowed).find(k=>'connect-'+k===v.tag),route=type?allowed[type]:'community';
 const messages={notice:'You have a new church announcement.',church:'You have a new church chat message.',study:'You have a new Bible study message.',test:'Notifications are working on this device.'};
 event.waitUntil(self.registration.showNotification('Calvary Connect',{body:messages[type]||'Open Connect to see your updates.',icon:'/assets/push/connect-192.png',tag:'connect-'+(type||'updates'),data:{route},renotify:false}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const route=Object.values(allowed).includes(event.notification.data?.route)?event.notification.data.route:'community';
 const target=new URL('/#'+route,self.location.origin).href;
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const c of windows){try{if(new URL(c.url).origin!==self.location.origin)continue;await c.navigate(target);return await c.focus()}catch{}}
  return self.clients.openWindow(target);
 })());
});
