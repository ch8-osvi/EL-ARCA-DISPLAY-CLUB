// Scope is limited to the game. Never cache sessions, API calls, RSC or redirects.
export const dynamic = "force-static";
export function GET() {
  const source = String.raw`
const name="arca-guest-25-v1"
const game="/tycoon"
const asset=u=>u.origin===location.origin&&(/^\/elarcagame\/[a-zA-Z0-9_-]+\.(webp|svg)$/.test(u.pathname)||u.pathname.startsWith("/_next/static/"))
self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()))
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()))
self.addEventListener("message",e=>{
 if(!e.source||new URL(e.source.url).pathname!==game||!Array.isArray(e.data))return
 e.waitUntil((async()=>{
 const box=await caches.open(name)
 const paths=[...new Set(e.data.slice(0,160).filter(v=>asset(new URL(v,location.origin))))]
 async function put(path){
 const r=await fetch(path,{credentials:"omit",redirect:"error"})
 if(!r.ok||path===game&&!r.headers.get("content-type")?.includes("text/html"))throw Error()
 await box.put(path,r)
 }
 try{
 const q=[...paths]
 await Promise.all(Array.from({length:4},async()=>{while(q.length)await put(q.pop())}))
 await put(game)
 e.ports[0].postMessage(true)
 }catch{e.ports[0].postMessage(false)}
 })())
})
self.addEventListener("fetch",e=>{
 const r=e.request,u=new URL(r.url)
 if(r.method!=="GET"||u.origin!==location.origin)return
 const doc=u.pathname===game&&r.mode==="navigate"&&!u.search
 if(!doc&&!asset(u))return
 e.respondWith(fetch(r).catch(async()=>await (await caches.open(name)).match(doc?game:r.url,{ignoreVary:true})||Response.error()))
})
`;
  return new Response(source, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Service-Worker-Allowed": "/tycoon",
      "Cache-Control": "no-cache",
    },
  });
}
