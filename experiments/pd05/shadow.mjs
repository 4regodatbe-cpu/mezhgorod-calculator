import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {quote} from '../pd04/index.mjs'

const valid=n=>Number.isSafeInteger(n)&&n>=0
export function compare(v3,q){
 const status=q.status
 if(!['free','confirmed','estimated','partial','unknown'].includes(status))throw Error('status')
 const full=['free','estimated','confirmed'].includes(status)
 if(full?(!valid(q.totalRub)||(q.totalRub===0)!==(status==='free')):q.totalRub!==null)throw Error('amount')
 return {status,comparison:!full||!valid(v3)?'unavailable':q.totalRub===v3?'equal':q.totalRub<v3?'lower':'higher'}
}
if(!isMainThread&&workerData?.task==='pd05'){
 const {input,legacyTollRub}=workerData
 parentPort.postMessage(compare(legacyTollRub,quote(input)))
}

// One reservation across observers in this server module. Never queue another.
let slot=null
export function observer({write,timeoutMs=1500,overloaded=()=>false}){
 if(typeof write!=='function'||typeof overloaded!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>1500)throw Error('config')
 let enabled=false,generation=0,own=null
 function emit(event){
  try{Promise.resolve(write(Object.freeze({version:'pd05',...event}))).catch(()=>{})}catch{}
 }
 function submit(snapshot){
  if(!enabled)return
  if(slot){emit({result:'busy'});return}
  const start=performance.now(),epoch=generation
  let outcome,worker,timer,pending,terminal=false,starting=false
  const job={cancel:()=>finish('cancelled')}
  slot=own=job
  function release(){
   if(slot!==job)return
   if(slot===job)slot=null
   if(own===job)own=null
   if(outcome&&enabled&&generation===epoch)emit(outcome)
  }
  function finish(result,fields={}){
   if(terminal)return
   terminal=true
   outcome={result,...fields,ms:Math.round(performance.now()-start)}
   clearTimeout(timer)
   clearImmediate(pending)
   if(worker)void worker.terminate().then(release,()=>{}) // exit remains authoritative
   else if(!starting)release()
  }
  timer=setTimeout(()=>finish('timeout'),timeoutMs)
  pending=setImmediate(()=>{
   try{
    if(overloaded()||process.memoryUsage.rss()>640*1024**2)return finish('overload')
    if(terminal)return
    if(performance.now()-start>=timeoutMs)return finish('timeout')
    const {input,legacyTollRub}=snapshot()
    if(terminal)return
    starting=true
    worker=new Worker(new URL(import.meta.url),{workerData:{task:'pd05',input,legacyTollRub},execArgv:[],env:{},resourceLimits:{maxOldGenerationSizeMb:128}})
    worker.on('error',()=>finish('failed'))
    worker.once('messageerror',()=>finish('failed'))
    worker.once('message',({status,comparison})=>{
     if(performance.now()-start>=timeoutMs)return finish('timeout')
     if(!['free','estimated','confirmed','partial','unknown'].includes(status)||!['equal','higher','lower','unavailable'].includes(comparison))return finish('failed')
     finish('ok',{status,comparison})
    })
    worker.once('exit',()=>{worker=null;if(terminal)release();else finish('failed')})
    starting=false
    if(terminal)void worker.terminate().then(release,()=>{})
   }catch{starting=false;if(terminal&&!worker)release();else finish('failed')}
  })
 }
 return {
  enable(){enabled=true},
  disable(){enabled=false;generation++;own?.cancel()},
  busy(){return slot!==null},
  afterResponse(input,legacyTollRub){submit(()=>({input,legacyTollRub}))},
  onResponse(res,snapshot){
   if(!enabled||res.writableFinished||res.destroyed)return
   const epoch=generation
   function close(){res.off('finish',finished)}
   function finished(){
    res.off('close',close)
    if(!enabled||generation!==epoch||!res.writableFinished||res.statusCode<200||res.statusCode>=300)return
    submit(snapshot)
   }
   res.once('close',close)
   res.once('finish',finished)
  }
 }
}
