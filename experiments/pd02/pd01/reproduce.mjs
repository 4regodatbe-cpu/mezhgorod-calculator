// Run with Node 24 in extracted audit directory. Pass path to V3 checkout.
import fs from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const root=resolve(process.argv[2]||'src')
const imp=p=>import(pathToFileURL(resolve(root,p)))
const {quoteAccepted545Working:quote}=await imp('experiments/tariff-proof-selection/m4-545-accepted-working.mjs')
const {matrixM4Component:matrix}=await imp('experiments/nationwide-tolls/engine/m4-route-adapter.mjs')
const {splitM4MatrixAt545:split}=await imp('lib/v3-calculation/m4-545-product-replacement.ts')
const {composeRouteTolls:compose}=await imp('lib/toll-engine/route-toll-composition.ts')
const {M4_PLAZA_NODES:nodes}=await imp('lib/toll-engine/m4-plaza-nodes.ts')
const {calls,departureAt}=JSON.parse(gunzipSync(fs.readFileSync(new URL('./route-7.json.gz',import.meta.url))))
const parts=calls.filter(c=>c.url.includes('trace_attributes')).map(c=>{
 assert.equal(c.status,200)
 const shape=JSON.parse(c.body).shape
 return {start:JSON.stringify(shape[0]),end:JSON.stringify(shape.at(-1)),edges:JSON.parse(c.text).edges}
})
function ordered(items){
 const left=new Set(items),out=[]
 assert.equal(left.size,items.length)
 while(left.size){
  const next=[...left].filter(p=>out.length?p.start===out.at(-1).end:!items.some(q=>q.end===p.start))
  assert.equal(next.length,1,'gap, loop or ambiguous order')
  out.push(next[0]);left.delete(next[0])
 }
 return out.map(p=>p.edges)
}
const chunks=ordered(parts)
assert.throws(()=>ordered(parts.slice(1)))
assert.throws(()=>ordered(parts.concat(parts[0])))
function join(input){
 let offset=0
 return input.flatMap(a=>{
  assert.equal(a[0].begin_shape_index,0)
  const b=a.map(e=>({...e,begin_shape_index:e.begin_shape_index+offset,end_shape_index:e.end_shape_index+offset}))
  offset=b.at(-1).end_shape_index
  return b
 })
}
const assess=(t,date=departureAt)=>quote({traceChunks:t,traceComplete:true,traceChunkCount:t.length,checkedTraceChunkCount:t.length,failedTraceChunkCount:0,departureAt:date,alreadyChargedProductKeys:[]})
const edges=join(chunks),q=assess([edges])
console.log('before / joined',assess(chunks).reason,q.status,q.amount)
assert.equal(q.amount,320)
const gate=edges.findIndex(e=>e.end_node?.node_id==5818209495)
let lost=0
for(let i=gate-2;i<=gate+32;i++){
 const a=edges.slice(0,i),off=a.at(-1).end_shape_index
 const b=edges.slice(i).map(e=>({...e,begin_shape_index:e.begin_shape_index-off,end_shape_index:e.end_shape_index-off}))
 if(!assess([a,b]).amount)lost++
 assert.equal(assess([join([a,b])]).amount,320)
}
console.log('split failures / 35',lost)
const hits=edges.filter(e=>e.end_node?.type==='toll_booth').map(e=>nodes.find(p=>p.nodeIds.includes(String(e.end_node.node_id)))?.km)
assert(hits.every((k,i)=>k&&(!i||hits[i-1]>k)))
const keys=hits.flatMap(k=>k===545&&q.direction==='northbound'?['m4-545-b','m4-545-a']:['m4-'+k])
const get=(end,date=departureAt)=>matrix({exact:true,endpointOnly:true,m4PvpPreview:{confirmedPvps:[keys[0],end]}},date,49765)
const m=get(keys.at(-1))
assert.deepEqual(keys,m.productCoverage.sectionVector)
console.log('raw endpoint',get('m4-545').reason,'directed',m.tolls.amount,split(m,q).matrix.reason)
// Keep original order and amounts. Extract once only when the complete observed vector equals the register.
const rest=get(keys.at(-3))
assert.deepEqual(rest.productCoverage.sectionVector,keys.slice(0,-2))
assert.deepEqual(keys.slice(-2),q.coverageKeys.slice().reverse())
const sum=compose([{id:'m4',detected:true,tolls:rest.tolls},{id:'m4-545',detected:true,tolls:split(m,q).product}])
assert.equal(sum.tolls.amount,m.tolls.amount)
console.log('working estimate',rest.tolls.amount,q.amount,sum.tolls.amount)
for(const when of ['2026-12-30T09:00:00+03:00','2027-01-01T09:00:00+03:00']){
 const whole=get(keys.at(-1),when),tail=assess([edges],when)
 console.log(when,whole.tolls?.amount??whole.reason,tail.amount,tail.period,whole.tolls?.period)
}
