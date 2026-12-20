const prefix='travel-'+self.registration.scope+'-',cache=prefix+'72242c138f095dfd'
self.oninstall=e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(['./','index.html','style.css','world.json','levels.json','discovery.js','pair.js','merge.js','ai.js','places.js','app.js','backup.js','plan.js','journal.js','manifest.webmanifest','icon192.png','icon512.png'])))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cache).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith(caches.open(cache).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)))}
