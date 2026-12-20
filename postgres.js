import {Worker} from 'node:worker_threads';
export class PostgresSync {
 constructor(){this.worker=new Worker(new URL('./postgres-worker.js',import.meta.url));this.worker.unref();this.buffer=new SharedArrayBuffer(8*1024*1024);this.failed=false;this.worker.on("error",e=>{this.failed=true;console.error("[DB] Worker indisponível:",e.message)});this.worker.on("exit",()=>{this.failed=true});}
 call(sql,args=[],mode='all'){
  if(this.failed)throw new Error('Banco indisponível');
  const buffer=this.buffer, header=new Int32Array(buffer,0,2);
  Atomics.store(header,0,0);Atomics.store(header,1,0);
  this.worker.postMessage({sql,args,mode,buffer});
  if(Atomics.wait(header,0,0,20000)==='timed-out'){
    // A late reply can only write to the abandoned buffer.
    this.buffer=new SharedArrayBuffer(8*1024*1024);
    throw new Error('Banco indisponível: tempo limite');
  }
  const result=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,header[1])));
  if(result.error)throw new Error(result.error);return result.value;
 }
 exec(sql){return this.call(sql,[],'exec')}
 prepare(sql){return {all:(...a)=>this.call(sql,a),get:(...a)=>this.call(sql,a,'get'),run:(...a)=>this.call(sql,a,'run')}}
}
