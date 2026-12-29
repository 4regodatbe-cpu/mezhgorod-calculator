import {quote as pd03} from '../pd03/module/index.mjs'
import {quote} from './index.mjs'
import {distance} from '../pd03/module/geometry.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {signature} from '../pd03/module/geometry.mjs'
import {validateTollEdges,getPrivateTollTraceChunks} from '../../lib/toll-validator.ts'
process.chdir(new URL('.',import.meta.url).pathname)
const json=p=>JSON.parse(p.endsWith('.gz')?gunzipSync(fs.readFileSync(p)):fs.readFileSync(p))
const root='../nationwide-tolls/source-snapshots/systemic-road-audit-2026-10-15/runs/'
const profileRun=process.argv.includes('--bench')
const fresh=process.argv.includes('--fresh')
const blind=process.argv.includes('--blind')
const list=blind?json('../pd05/hold.json'):fresh?json('hold.json'):json('../pd03/sample.json').concat(json('../pd03/hold.json'))
const rows=[],seen=new Set(),cost=[]
function check(name,input){
 const sha=input.evidence.sha
 if(seen.has(sha))return
 seen.add(sha)
 const before=pd03(input)
 const start=performance.now(),q=quote(input)
 cost.push(performance.now()-start)
 assert.ok(!q.issues.includes('malformed_input'),name)
 assert.equal(q.totalRub===null,['unknown','partial'].includes(q.status))
 assert.equal(q.totalRub===0,q.status==='free')
 if(before.totalRub!==null)assert.equal(q.totalRub,before.totalRub,name)
 assert.equal(new Set(q.items.map(x=>x.id)).size,q.items.length,name)
 if(q.knownRub!=null)assert.equal(q.items.reduce((s,x)=>s+x.rub,0),q.knownRub)
 rows.push({name,sha,before:before.totalRub,rub:q.totalRub,known:q.knownRub,state:q.status,issues:q.issues,products:q.items.map(x=>[x.key,x.rub])})
}
for(const {name,sha} of list){
 const path=root+name+'/'
 const file=fs.readdirSync(path).find(x=>x.endsWith('-capture.json.gz'))
 const {record,calls,departureAt}=json(path+file)
 const r=record.route,line=r.coordinates
 let misses=0
 global.fetch=async (url,init={})=>{
  const c=calls.find(y=>y.url===String(url)&&(y.body||'')===(init.body||''))
  if(!c){misses++;throw Error('offline miss')}
  return new Response(c.text,{status:c.status,headers:{'content-type':c.contentType}})
 }
 const v=await validateTollEdges(line)
 const trace=getPrivateTollTraceChunks(v,line)?.flat()
 if(misses||!v.complete||sha!==signature(line))throw Error(name)
 const input={line,category:1,payment:'base',departureAt,evidence:{sha,departureAt,trace,complete:true,mixedWithin12h:true,free:trace.every(x=>!x.toll),seconds:r.seconds}}
 check(name,input)
}
if(!fresh&&!blind){
 process.chdir('../pd02')
const raw=json('pd01/route-7.json.gz')
function fragments(calls){
 const parts=calls.filter(x=>x.url.includes('trace_attributes')).map(c=>{
  const a=JSON.parse(c.body).shape
  return {start:[a[0].lon,a[0].lat],end:[a.at(-1).lon,a.at(-1).lat],edges:JSON.parse(c.text).edges}
 })
 const out=[],left=new Set(parts)
 while(left.size){
  const good=[...left].filter(x=>out.length?distance(out.at(-1).end,x.start)<1:!parts.some(y=>distance(y.end,x.start)<1))
  assert.equal(good.length,1)
  left.delete(good[0]);out.push({...good[0],index:out.length,count:parts.length})
 }
 return out
}
function inputFor(feature){
 const {id,departure:departureAt,status}=feature.properties,line=feature.geometry.coordinates
 const sha=signature(line),evidence={sha,departureAt,complete:true,other:[],unresolved:[],expected:[],mixedWithin12h:true}
 // Only external network boundaries are taken from the archived V3 observations.

 if(id.endsWith('-avoid'))evidence.windows=fs.readdirSync('checks').filter(x=>x.startsWith('avoid-')).map(x=>json('checks/'+x))
 const path=(fs.existsSync('checks/'+id+'.json.gz')?'checks/':'../pd03/traces/')+id+'.json.gz'
 if(fs.existsSync(path)){
  const a=json(path);assert.equal(a.sha,sha);evidence.trace=a.edges.flat()
 }
 if(id==='35-fast')evidence.parts=fragments(raw.calls)
 if(id==='94-fast')evidence.parts=fragments(json('pd01/route-8.json.gz').calls)
 if(evidence.trace?.every(x=>x.toll===false)) evidence.free=true
 return {line,category:1,payment:'base',departureAt,evidence}
}
for(const file of fs.readdirSync('pd01/geo').sort()){
 const f=json('pd01/geo/'+file),input=inputFor(f)
 const old=json('../pd03/original.json').find(x=>x.id===f.properties.id)
 check(old.id,input)
 const row=rows.find(x=>x.sha===old.sha)
 row.before=old.rub
 if(old.rub!==null)assert.equal(old.rub,row.rub)
}
process.chdir('../pd04')
}
assert.equal(rows.length,fresh||blind?24:126)
const metrics={count:rows.length,before:rows.filter(x=>x.before!=null).length,after:rows.filter(x=>x.rub!=null).length,states:Object.fromEntries(Object.entries(Object.groupBy(rows,x=>x.state)).map(([k,v])=>[k,v.length]))}
if(!fresh&&!blind){
 const checks=json('../pd03/validation.json')
 for(const v of checks)assert.equal(rows[v.row-1].rub,v.expected)
 const old=json('../pd03/after.json').concat(json('../pd03/hold.json'))
 for(const [i,r] of old.entries()){assert.equal(rows[i].sha,r.sha);assert.equal(rows[i].before,r.rub)}
}
cost.sort((a,b)=>a-b)
if(profileRun)console.log(cost[Math.floor(cost.length/2)],cost[Math.floor(cost.length*.95)],process.resourceUsage().maxRSS)
console.log(metrics)
fs.writeFileSync(blind?'/tmp/blind05.json':fresh?'/tmp/fresh04.json':'/tmp/core04.json',JSON.stringify(rows))
if(fresh){
 const reverse=rows.find(x=>x.name==='single-ckad-rostov-to-dmitrov')
 assert.equal(reverse.rub,null)
 assert.ok(!reverse.products.some(([key])=>key==='ckad'))
}
