const name='all-file-viewer-/*VERSION*/'
const assets=/*FILES*/.map(file=>new URL(file,self.registration.scope).href)
const core=assets.filter(p=>/\/(index.html|app.js|formats.json|icon.svg|style.css|stack.svg|manifest.webmanifest|apple.png|icon.png)$/.test(p))
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(cache=>cache.addAll(core))))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith('all-file-viewer-') && key!==name)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return
  // The fragment selects a renderer but is not part of its cached resource.
  let url=e.request.url.split('#')[0]
  if(url===self.registration.scope)url+='index.html'
  if(!assets.includes(url))return
  e.respondWith((async()=>{
    const cache=await caches.open(name)
    const found=await cache.match(url)
    if(found)return found
    const r=await fetch(url)
    if(r.ok)await cache.put(url,r.clone()).catch(()=>{})
    return r
  })())
})
self.addEventListener('message',e=>{
  if(e.data!=='offline')return
  e.waitUntil((async()=>{
    const cache=await caches.open(name)
    let done=0
    for(let i=0;i<assets.length;i+=6){
      await Promise.all(assets.slice(i,i+6).map(async url=>{
        if(!await cache.match(url))await cache.add(url)
        done++
      }))
      e.ports[0].postMessage(Math.floor(100*done/assets.length))
    }
  })().catch(()=>e.ports[0].postMessage(-1)))
})
