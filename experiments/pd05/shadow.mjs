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

// Post-response hook. No return channel for a price, no queue, one job per instance.
export function observer({write,timeoutMs=1500}){
 if(typeof write!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>5000)throw Error('config')
 let active=null,enabled=false
 const emit=event=>{try{Promise.resolve(write(Object.freeze({version:'pd05',...event}))).catch(()=>{})}catch{}}
 return {
  enable(){enabled=true},
  disable(){enabled=false;active?.cancel()},
  afterResponse(input,legacyTollRub){
   if(!enabled)return
   if(active){emit({result:'busy'});return}
   const start=performance.now()
   try{
    const w=new Worker(new URL(import.meta.url),{workerData:{task:'pd05',input,legacyTollRub},execArgv:[],resourceLimits:{maxOldGenerationSizeMb:128}})
    let done=false
    const finish=(result,values={})=>{
     if(done)return
     done=true
     clearTimeout(timer)
     void w.terminate().catch(()=>{})
     if(enabled)emit({result,...values,ms:Math.round(performance.now()-start)})
    }
    const timer=setTimeout(()=>finish('timeout'),timeoutMs)
    active={cancel:()=>finish('cancelled')}
    w.once('message',data=>finish('ok',data))
    w.once('error',()=>finish('failed'))
    w.once('exit',()=>{active=null;finish('failed')})
   }catch{emit({result:'failed'})}
  }
 }
}
