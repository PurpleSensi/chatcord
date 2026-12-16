import {Worker} from 'node:worker_threads';
export class PostgresSync {
 constructor(){this.worker=new Worker(new URL('./postgres-worker.js',import.meta.url));this.worker.unref();}
 call(sql,args=[],mode='all'){
  const buffer=new SharedArrayBuffer(8*1024*1024), header=new Int32Array(buffer,0,2);
  this.worker.postMessage({sql,args,mode,buffer});
  if(Atomics.wait(header,0,0,20000)==='timed-out')throw new Error('Banco indisponível: tempo limite');
  const result=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,header[1])));
  if(result.error)throw new Error(result.error);return result.value;
 }
 exec(sql){return this.call(sql,[],'exec')}
 prepare(sql){return {all:(...a)=>this.call(sql,a),get:(...a)=>this.call(sql,a,'get'),run:(...a)=>this.call(sql,a,'run')}}
}
