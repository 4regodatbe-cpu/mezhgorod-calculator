import test from 'node:test'
import assert from 'node:assert/strict'
import {observer,compare} from './shadow.mjs'
import {quote} from '../pd04/index.mjs'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
const read=path=>JSON.parse(path.endsWith('.gz')?gunzipSync(readFileSync(new URL(path,import.meta.url))):readFileSync(new URL(path,import.meta.url)))
function route(){
 const line=read('../pd02/pd01/geo/67-fast.geojson').geometry.coordinates
 const {sha,edges}=read('../pd03/traces/67-fast.json.gz')
 const departureAt='2027-01-03T08:00:00+03:00'
 return {category:1,payment:'base',line,departureAt,evidence:{complete:true,sha,departureAt,trace:edges.flat(),headExitAt:'2027-01-03T16:00:00+03:00'}}
}
test('incomplete or absent old amount cannot compare as free',()=>{
 for(const status of ['partial','unknown']){
  assert.equal(compare(0,{status,totalRub:null,knownRub:510}).comparison,'unavailable')
  assert.throws(()=>compare(10,{status,totalRub:10}))
 }
 assert.equal(compare(null,{status:'free',totalRub:0}).comparison,'unavailable')
 for(const [i,result] of ['higher','equal','lower'].entries())assert.equal(compare(i,{status:'estimated',totalRub:1}).comparison,result)
})
test('outside actual journey or reversed ticket cannot bill',()=>{
 const r=route()
 assert.equal(quote(r).status,'partial')
 r.evidence.seconds=600
 assert.equal(quote(r).knownRub,null)
 r.evidence.seconds=36000
 r.evidence.trace.reverse()
 assert.equal(quote(r).knownRub,null)
})
test('default off, single slot, privacy and post-response isolation',async()=>{
 const events=[],input=route()
 const {promise,resolve}=Promise.withResolvers()
 const s=observer({write:e=>{events.push(e);if(e.result!=='busy')resolve(e)}})
 s.afterResponse(input,2500)
 assert.equal(events.length,0)
 s.enable()
 assert.equal(s.afterResponse(input,2500),undefined)
 s.afterResponse(input,2500)
 assert.equal(events[0].result,'busy')
 const event=await promise
 assert.equal(event.status,'partial')
 assert.equal(event.comparison,'unavailable')
 assert.deepEqual(Object.keys(event).sort(),['comparison','ms','result','status','version'])
 console.log('worker ms',event.ms)
 s.disable()
})
test('timeout, logger failure, cancellation',async()=>{
 const {promise,resolve}=Promise.withResolvers()
 const s=observer({timeoutMs:1,write:e=>{resolve(e.result);throw Error()}})
 s.enable();s.afterResponse({},0)
 assert.equal(await promise,'timeout')
 const t=observer({write:()=>Promise.reject(Error())})
 t.enable();t.afterResponse({bad:()=>0},0);t.afterResponse({},0);t.disable()
})
