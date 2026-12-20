import assert from 'node:assert/strict';
import {makeTurnConfig} from './turn-config.js';
let now=0, calls=0, status=200, notices=[];
const config=makeTurnConfig({env:{TURN_KEY_ID:'a'.repeat(32),TURN_KEY_API_TOKEN:'test'},clock:()=>now,logger:{warn:x=>notices.push(x)},fetcher:async()=>{
 const n=++calls;return new Response(status===200?JSON.stringify({iceServers:[{urls:'turn:example.test:3478',username:'u'+n,credential:'fake'}]}):'fail',{status})
}});
const [a,b]=await Promise.all([config(1),config(1)]);assert.equal(calls,1);assert.deepEqual(a,b);assert(a.turn);
assert.notEqual((await config(2)).ice[0].username,a.ice[0].username);assert.equal(calls,2);
assert.equal((await config(1)).ice[0].username,a.ice[0].username);assert.equal(calls,2);
now=3330000;status=503;
const stale=await config(1);assert(stale.turn);assert.equal(stale.ice[0].username,a.ice[0].username);assert.equal(calls,4);assert(stale.ttl<=300);
assert.equal((await config(3)).turn,false);assert.equal(calls,4);
now=3601000;status=200;
assert.notEqual((await config(1)).ice[0].username,a.ice[0].username);assert.equal(calls,5);
const missing=makeTurnConfig({env:{}});assert.equal((await missing(1)).errorCode,'TURN_NOT_CONFIGURED');
console.log('OK TURN: cache por usuário, deduplicação, expiração, fallback, retry e pausa durante falha');
