/* Phone notifications only: this service worker does not intercept or cache game requests. */
self.addEventListener('push', event => {
 let data;
 try { data=event.data.json(); } catch { return; }
 const messages=['A build or upgrade finished.','Your research finished.','Your base was attacked.'];
 if (!messages.includes(data?.body) || typeof data?.tag!=='string' || data.tag.length>120) return;
 event.waitUntil(self.registration.showNotification('Rival Raiders',{
  body:data.body,tag:'rival-raiders:'+data.tag,icon:'/rival-raiders-192.png',renotify:false,
 }));
});
self.addEventListener('notificationclick', event => {
 event.notification.close();
 event.waitUntil((async()=>{
  for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
   const here=new URL(client.url);
   if(here.origin===self.location.origin && ['/','/frontier-islands-v11.html','/frontier-gameplay-v11.html','/rival-raiders.html'].includes(here.pathname))return client.focus();
  }
  return self.clients.openWindow('/');
 })());
});
