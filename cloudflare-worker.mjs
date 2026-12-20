// Chatcord Edge — free-plan compatibility gateway. No secrets or database here.
const ORIGIN = 'https://chatcord1.onrender.com';
const PUBLIC = new Set(['/icon-192.png','/icon-512.png','/manifest.webmanifest',
  '/motion.css','/motion.js','/orbit.css','/stream-quality.js','/studio.css','/studio.js','/community.js']);
const edgeHeaders = {'x-chatcord-edge':'1','cache-control':'no-store'};
export default {
  async fetch(request, env, ctx) {
    const incoming = new URL(request.url);
    if (incoming.pathname === '/__chatcord_edge_health') {
      return Response.json({ok:true, service:'chatcord-edge', mode:'gateway', origin:ORIGIN}, {headers:edgeHeaders});
    }
    const ws = request.headers.get('upgrade')?.toLowerCase() === 'websocket';
    const safe = request.method === 'GET' || request.method === 'HEAD';
    const source = request.headers.get('origin');
    // The browser's original Origin is checked before translating it for Render.
    if ((source && source !== incoming.origin && source !== ORIGIN) ||
        (!safe && !source)) {
      return new Response('Origem inválida', {status:403,headers:edgeHeaders});
    }
    const asset = request.method === 'GET' && !ws && PUBLIC.has(incoming.pathname) &&
      !request.headers.has('range') && !request.headers.has('authorization');
    const key = new Request(incoming.href,{method:'GET'});
    if(asset) {
      const hit = await caches.default.match(key).catch(()=>null);
      if(hit) return hit;
    }
    const upstream = new URL(ORIGIN);
    upstream.pathname = incoming.pathname;
    upstream.search = incoming.search;
    const headers = new Headers(request.headers);
    headers.delete('host');
    if(source) headers.set('origin',ORIGIN);
    // Never allow client-supplied forwarded addresses to masquerade as another client.
    for (const name of ['x-forwarded-for','x-real-ip','forwarded','x-forwarded-host']) headers.delete(name);
    const ip = request.headers.get('cf-connecting-ip');
    if(ip) headers.set('x-forwarded-for',ip);
    headers.set('x-forwarded-proto','https');
    if(asset) {
      for(const name of ['cookie','if-none-match','if-modified-since']) headers.delete(name);
    }
    try {
      const outgoing = new Request(upstream.href, {
        method: request.method, headers, body:safe?undefined:request.body, redirect:'manual'
      });
      const response = await fetch(outgoing,{cf:{cacheTtl:0}});
      // A WebSocket response must be returned unchanged to preserve its socket.
      if(response.status === 101) return response;
      const result = new Response(response.body,response);
      result.headers.set('x-chatcord-edge','1');
      result.headers.set('cache-control','no-store');
      const location = result.headers.get('location');
      if(location) {
        const target = new URL(location,ORIGIN);
        if(target.origin === ORIGIN) result.headers.set('location',incoming.origin+target.pathname+target.search+target.hash);
      }
      if(asset && response.status === 200 && !response.headers.has('set-cookie') &&
         !response.headers.get('vary')?.toLowerCase().includes('cookie')) {
        result.headers.set('cache-control','public, max-age=60, s-maxage=60');
        ctx.waitUntil(caches.default.put(key,result.clone()).catch(()=>{}));
      }
      return result;
    } catch {
      return new Response('Servidor Chatcord temporariamente indisponível. Tente novamente em instantes.', {
        status:503,headers:{...edgeHeaders,'retry-after':'5','content-type':'text/plain; charset=utf-8'}
      });
    }
  }
};
