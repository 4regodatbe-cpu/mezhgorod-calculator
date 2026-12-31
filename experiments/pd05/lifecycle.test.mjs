import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once,EventEmitter} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {observer} from './shadow.mjs'
async function idle(s){
 for(let i=0;i<500&&s.busy();i++)await delay(5)
 assert.equal(s.busy(),false)
}
test('slot shared through exit, immediate restart cannot overlap',async()=>{
 const log=[],a=observer({write:e=>log.push(e.result)}),b=observer({write:e=>log.push(e.result)})
 a.enable();b.enable()
 a.afterResponse({},0)
 await new Promise(resolve=>setImmediate(resolve))
 a.disable();a.enable()
 b.afterResponse({},0)
 await idle(a)
 assert.deepEqual(log,['busy'])
 for(let i=0;i<2;i++){a.afterResponse({},0);await idle(a)}
 assert.deepEqual(log,['busy','ok','ok'])
})
test('timeout, serialization failure, overload and pending cancellation',async()=>{
 const log=[],write=e=>log.push(e.result)
 for(const opts of [{timeoutMs:5},{},{overloaded:()=>true}]){
  const s=observer({write,...opts});s.enable()
  s.afterResponse(opts.timeoutMs?{}:{bad:()=>0},0)
  await idle(s)
  s.afterResponse({},0);s.disable()
  assert.ok(!s.busy())
 }
 assert.deepEqual(log,['timeout','failed','overload'])
})
test('real HTTP response independent, worker starts after finish only',async t=>{
 const events=[],s=observer({write:e=>{events.push(e);throw Error('private')}})
 s.enable()
 let finished=false,sampled=false
 const server=createServer((req,res)=>{
  res.once('finish',()=>{finished=true})
  s.onResponse(res,()=>{
   sampled=finished&&res.writableFinished
   return {input:{line:[[123,44]],private:'secret'},legacyTollRub:4567}
  })
  res.end('V3 only')
 })
 server.listen(0,'127.0.0.1');await once(server,'listening')
 t.after(()=>server.close())
 const response=await fetch('http://127.0.0.1:'+server.address().port)
 assert.equal(await response.text(),'V3 only')
 await idle(s)
 assert.ok(sampled)
 assert.equal(events.length,1)
 assert.equal(events[0].result,'ok')
 assert.deepEqual(Object.keys(events[0]).sort(),['comparison','ms','result','status','version'])
})
test('close, HTTP error and stale generation skip snapshot',()=>{
 const s=observer({write:()=>{}})
 for(const action of ['close','disable','error']){
  s.enable()
  const res=Object.assign(new EventEmitter(),{statusCode:action==='error'?500:200})
  s.onResponse(res,()=>{throw Error()})
  if(action==='close')res.emit('close')
  if(action==='disable'){s.disable();s.enable()}
  res.writableFinished=true;res.emit('finish')
  assert.ok(!s.busy())
 }
})
test('disable during clone keeps slot until worker stops',async()=>{
 const log=[],s=observer({write:e=>log.push(e.result)})
 s.enable()
 s.afterResponse({get value(){s.disable();s.enable();s.afterResponse({},0);return 1}},0)
 await idle(s)
 assert.deepEqual(log,['busy'])
})
test('worker error wins once over a late message',async t=>{
 const {Worker}=await import('node:worker_threads')
 const on=Worker.prototype.on
 let w
 t.mock.method(Worker.prototype,'on',function(...args){
  w=this
  return on.apply(this,args)
 })
 const events=[],s=observer({write:e=>events.push(e)})
 s.enable();s.afterResponse({},0)
 await new Promise(resolve=>setImmediate(resolve))
 w.emit('error',Error('private'))
 w.emit('message',{status:'free',comparison:'equal'})
 await idle(s)
 assert.deepEqual(events.map(x=>x.result),['failed'])
 assert.ok(!JSON.stringify(events).includes('private'))
})
