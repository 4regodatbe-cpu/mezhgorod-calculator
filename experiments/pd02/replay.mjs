import {signature,detect,distance} from './geometry.mjs'
import {quote} from './engine.mjs'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {performance} from 'node:perf_hooks'
import assert from 'node:assert/strict'
process.chdir(new URL('.',import.meta.url).pathname)
const json=p=>JSON.parse(p.endsWith('.gz')?gunzipSync(fs.readFileSync(p)):fs.readFileSync(p))
const selected=json('../nationwide-tolls/TARIFF_SELECTION_REGISTER.json').selected
const hdr=json('../../data/tolls/m11/2026-11-02-15-58-category1-no-transponder.json')
const m12=json('../nationwide-tolls/source-snapshots/m12-order302-2026-10-08-category1-direct-pair-matrix.json')
const tail=json('../nationwide-tolls/source-snapshots/m11/2026-09-04-679-684-category1.json')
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
 const other=(product,rub,source)=>evidence.other.push({product,rub,source,visit:1,category:1,payment:'base',sha,departureAt})
 if(id.endsWith('-avoid'))evidence.windows=fs.readdirSync('checks').filter(x=>x.startsWith('avoid-')).map(x=>json('checks/'+x))
 const path='checks/'+id+'.json.gz'
 if(fs.existsSync(path)){
  const a=json(path);assert.equal(a.sha,sha);evidence.trace=a.edges.flat()
 }
 if(id==='35-fast')evidence.parts=fragments(raw.calls)
 if(id==='94-fast')evidence.parts=fragments(json('pd01/route-8.json.gz').calls)
 if(id==='70-fast'){
  const proof=json('pd01/70-322.json')
  const i=line.findIndex(p=>distance(p,proof.line[0])<1)
  assert(i>=0&&proof.line.every((p,j)=>distance(p,line[i+j])<1))
  const length=q=>q.slice(1).reduce((s,p,j)=>s+distance(p,q[j]),0)
  const start=length(line.slice(0,i+1))
  evidence.exemptions=[{k:'322',complete:proof.complete,noBooth:proof.edges.every(x=>x.end_node.type!=='toll_booth'),freeEdges:proof.edges.every(x=>!x.toll),start,end:start+length(proof.line)}]
 }
 // Archived road products, never old route totals or city-pair fares.
 const north=line[0][1]<line.at(-1)[1]
 if(['07-fast','70-fast','67-fast','76-fast'].includes(id)){
  const [a,b]=north?['moscow','solnechnogorsk']:['solnechnogorsk','moscow']
  const [p,q]=north?['p58','p679']:['p679','p58']
  other('m11-head',hdr.tariffs[a][b].monThu,hdr.source.url)
  if(id!=='76-fast')other('m11-main',selected.find(x=>x.road==='m11-58-679'&&x.from===p&&x.to===q&&x.profile==='monThu').rub,'274')
  other('m11-tail',tail.fares.pulkovo_access_plus_mainline,'owner-2026-10-15')
  if(id==='76-fast')evidence.unresolved.push('zsd_access_and_unmapped_booth','m11_multiple_intermediate_booths')
  else other('zsd',json('../nationwide-tolls/source-snapshots/zsd/2026-10-15-zone1/zone1-readiness.json').category1Zone1Rub*(id==='67-fast'?2:1),'32/96')
 }
 if(['6a-fast','a6-fast'].includes(id)){
  const [a,b]=line[0][0]<line.at(-1)[0]?['vladimir','ivanovskoe_p241']:['ivanovskoe_p241','vladimir']
  other('m12',m12.directRowsByOrigin[a][m12.pointOrder.indexOf(b)],'302')
 }
 // Archived negative trace evidence. In PD-01 free+free is two contiguous legs.
 if(['free','free+free'].includes(status)||['67-avoid','76-avoid'].includes(id))evidence.free=true
 return {line,category:1,payment:'base',departureAt,evidence}
}
const rows=[],times=[]
for(const file of fs.readdirSync('pd01/geo').sort()){
 const f=json('pd01/geo/'+file),{id,amountRub,status}=f.properties
 const input=inputFor(f)
 const t=performance.now(),q=quote(input)
 times.push(performance.now()-t)
 const row={id,before:status,oldRub:amountRub,after:q.status,rub:q.totalRub,known:q.knownRub,issues:q.issues,products:q.items.map(x=>[x.key,x.rub]),sha:input.evidence.sha}
 rows.push(row)
 fs.writeFileSync('checks/comparison.json',JSON.stringify(rows,null,1))
 if(status==='unknown'||q.totalRub!==amountRub&&amountRub!==null||q.issues.length)console.log(id,amountRub,q.status,q.totalRub,q.knownRub,q.issues)
}
assert.equal(rows.length,70)
console.log(Object.fromEntries(Object.entries(Object.groupBy(rows,x=>x.after)).map(([k,a])=>[k,a.length])))
