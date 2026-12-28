import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {quote,select,tickets,calendar2027} from './module/index.mjs'
import {active,promote,inspect} from './module/update.mjs'
import rates from './module/tariffs.json' with {type:'json'}
import {signature} from './module/geometry.mjs'
import sample from './after.json' with {type:'json'}
import original from './original.json' with {type:'json'}
import hold from './hold.json' with {type:'json'}
process.chdir(new URL('.',import.meta.url).pathname)
function example(id){
 const f=JSON.parse(fs.readFileSync('../pd02/pd01/geo/'+id+'.geojson'))
 const line=f.geometry.coordinates,departureAt=f.properties.departure
 const a=JSON.parse(gunzipSync(fs.readFileSync('../pd02/checks/'+id+'.json.gz')))
 return {line,category:1,payment:'base',departureAt,evidence:{sha:signature(line),departureAt,trace:a.edges.flat(),complete:true,mixedWithin12h:true}}
}
test('retained cohorts',()=>{
 const rows=[...sample,...hold,...original]
 assert.equal(rows.length,130)
 assert.equal(new Set(rows.map(x=>x.sha)).size,126)
 assert.equal(new Set(rows.filter(x=>x.rub!==null).map(x=>x.sha)).size,98)
 for(const x of rows){
  assert.equal(['partial','unknown'].includes(x.after),x.rub===null)
  assert.equal(x.rub===0,x.after==='free')
  assert.ok(!x.issues.includes('malformed_input'))
 }
})
test('service lane has no automatic 339 fee',()=>{
 const q=quote(example('07-fast'))
 assert.equal(q.status,'partial')
 assert.ok(q.issues.includes('service_lane:339')&&!q.items.some(x=>x.key==='339'))
})
test('three M11 tickets remain conditional, unresolved ZSD',()=>{
 const q=quote(example('76-fast'))
 assert.equal(q.totalRub,null)
 assert.equal(q.knownRub,94)
 assert.deepEqual(q.candidate.map(x=>x.rub),[1440,1080,1480])
 assert.ok(q.issues.includes('zsd_cash_scope:rvp64>pvp6'))
})
test('M11 day rolls at 01 MSK',()=>{
 const pair=[{point:'p58',m:0,entry:true},{point:'p679',m:621000,entry:false}]
 assert.equal(tickets(pair,'2026-10-16T00:59+03:00')[0].rub,3900)
 assert.equal(tickets(pair,'2026-10-16T01:00+03:00')[0].rub,4200)
 assert.equal(tickets(pair.slice(1),'2026-10-16T01:00+03:00'),null)
})
test('unclassified gantry blocks total',()=>{
 const v=example('06-fast')
 v.evidence.trace.push({toll:true,end_node:{type:'toll_gantry',node_id:99999999999}})
 assert.equal(quote(v).status,'partial')
})
test('no external duplicate',()=>{
 const v=example('06-fast')
 v.evidence.other=[{product:'m11-main'}]
 assert.equal(quote(v).totalRub,null)
})
test('negative proof cannot be assumed',()=>{
 for(const patch of [{trace:[]},{complete:false},{sha:'bad'},{trace:undefined},{disputed:true}]){
  const v=example('06-fast')
  Object.assign(v.evidence,patch)
  assert.equal(quote(v).totalRub,null)
 }
})
test('calendar distinct from fare activation',()=>{
 assert.equal(calendar2027('2027-02-20').rest,false)
 for(const d of ['02-22','05-03','11-05','12-31'])assert.equal(calendar2027('2027-'+d).rest,true)
 assert.equal(calendar2027('2027-02-29'),null)
 const x=example('06-fast')
 x.evidence.departureAt=x.departureAt='2027-01-02T10:00+03:00'
 assert.equal(quote(x).status,'unknown')
})
test('legacy stays primary',()=>{
 const v=example('06-fast')
 let count=0
 const old=()=>++count
 assert.equal(select('v3',v,old),1)
 assert.equal(select('shadow',v,old).primary,2)
 assert.equal(select('pd03',v,old).totalRub,5040)
 assert.equal(count,2)
})
test('invalid update preserves active version and future data is isolated',async()=>{
 const dir=fs.mkdtempSync(tmpdir()+'/pd03-')
 const put=x=>{const b=JSON.stringify(x);promote(dir,b,createHash('sha256').update(b).digest('hex'))}
 try{
  const x={...structuredClone(rates),revision:'example',from:'2026-12-30'}
  put(x)
  assert.equal(active(dir,'2026-12-29').revision,rates.revision)
  assert.equal(active(dir,'2026-12-30').revision,'example')
  x.fixed['m3-136'][0]=-1
  assert.throws(()=>put({...x,revision:'bad',from:'2026-12-31'}))
  assert.ok((await inspect(async()=>{throw Error('offline')})).every(x=>x.state==='unavailable'))
  assert.equal(active(dir,'2026-12-31').revision,'example')
  assert.equal(active(dir,'2027-01-01'),null)
 }finally{fs.rmSync(dir,{recursive:true})}
})
