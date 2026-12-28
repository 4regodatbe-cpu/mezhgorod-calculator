import {detect,signature,distance,joinChunks} from './geometry.mjs'
import defaultRates from './tariffs.json' with {type:'json'}
import atlas from './gates.json' with {type:'json'}
import gantries from './checks/gantries.json' with {type:'json'}
import ways from './checks/ways.json' with {type:'json'}
import ends from './checks/ends.json' with {type:'json'}
const truck=new Set(gantries.elements.filter(x=>x.tags.network==='Платон'&&x.tags['toll:hgv_articulated']==='yes').map(x=>String(x.id)))
const openLinks=new Map(ways.elements.map(w=>[String(w.id),ends.elements.find(n=>n.id===w.nodes[0])]))
const codeByNode=new Map(Object.entries(atlas.nodes).flatMap(([k,ns])=>ns.map(n=>[n,k])))
const ordered=['1223','1184','1093','1046','911','803','636','620','545','515','460','416','339','322','228','133','71']
const pos=k=>ordered.indexOf(k)
const frames=['A23','A82','A103']
const bounds=['Maryanskaya','Slavyansk','Varenikovskaya','Temryuk']
const money=x=>Number.isSafeInteger(x)&&x>0
const unknown=(reason)=>({status:'unknown',totalRub:null,knownRub:null,items:[],issues:[reason]})
export function profile(instant,r=defaultRates){
 if(typeof instant!=='string'||!Number.isFinite(Date.parse(instant.slice(0,10)+'T00:00Z'))||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(instant)||!Number.isFinite(Date.parse(instant))||new Date(instant.slice(0,10)+'T00:00Z').toISOString().slice(0,10)!==instant.slice(0,10))return null
 const t=new Date(Date.parse(instant)+10800000),date=t.toISOString().slice(0,10)
 if(date<r.from||date>r.calendarThrough||r.until&&date>=r.until)return null
 return {date,column:Number([0,5,6].includes(t.getUTCDay())||r.special.includes(date))}
}
// Negative evidence is valid only on a complete trace. A toll flag alone is insufficient.
function verifiedAvoidance(line,trace,windows){
 if(!trace?.length)return false
 let positives=0
 for(const e of trace){
  const n=e.end_node
  if(!n?.type||n.type==='toll_booth'||n.type==='toll_gantry'&&!truck.has(String(n.node_id)))return false
  if(e.toll){
   const place=openLinks.get(String(e.way_id))
   if(!place||!e.names?.includes('М-4')||!line.some(p=>distance(p,[place.lon,place.lat])<500))return false
   positives++
  }
 }
 if(!positives)return false
 const clear=windows.filter(w=>w.edges.length&&w.edges.every(e=>e.toll===false&&e.end_node?.type!=='toll_booth'&&e.end_node?.type!=='toll_gantry'))
 return atlas.gates.every(g=>{
  const nearby=line.filter(p=>distance(p,g.p)<1500)
  return !nearby.length||clear.some(w=>nearby.every(p=>w.line.some(q=>distance(p,q)<3))&&distance(w.line[0],g.p)>3000&&distance(w.line.at(-1),g.p)>3000)
 })
}
export function quote(input,r=defaultRates){
 const {line,departureAt,category,payment,evidence}=input??{}
 if(category!==1||payment!=='base'||category!==r.category||payment!==r.payment)return unknown('vehicle_or_payment')
 const day=profile(departureAt,r)
 if(!day)return unknown('calendar_or_validity')
 const {events,issues,meters}=detect(line)
 if(issues.includes('invalid_geometry')||!meters)return unknown('invalid_geometry')
 const hash=signature(line)
 if(!evidence||hash!==evidence.sha||evidence.departureAt!==departureAt)return unknown('unbound_evidence')
 const {complete,other=[],unresolved=[],free,trace,parts,exemptions=[],expected=[]}=evidence
 if(!Array.isArray(other)||!Array.isArray(unresolved)||!Array.isArray(expected)||!Array.isArray(exemptions))return unknown('invalid_evidence')
 if(parts&&(!Array.isArray(parts)||parts.some(p=>!p||!Array.isArray(p.edges))))return unknown('invalid_parts')
 if(trace&&!Array.isArray(trace))return unknown('invalid_trace')
 if(other.some(x=>x?.coverage?.some?.(k=>['m4','a289','dzok'].includes(k))))return unknown('aggregate_overlap')
 const edges=parts?joinChunks(parts):trace
 if(parts&&!edges)return unknown('trace_gap')
 if(complete!==true)issues.push('incomplete_coverage')
 if(evidence.disputed===true)issues.push('external_conflict')
 if((parts||trace)&&(!Array.isArray(edges)||!edges.length))return unknown('trace_empty')
 if(edges?.some(e=>!e?.end_node?.type))return unknown('malformed_trace')
 if(issues.includes('gap'))return unknown('geometry_gap')
 if(events.some(e=>e.err>6)){
  // A wider plaza lane needs a matching physical witness, including alternative lanes.
  const allowed=new Map(Object.entries({'3717382721':'416','5061777372':'228','5061777334':'228','6257559336':'515'}))
  for(let i=events.length-1;i>=0;i--){
   const e=events[i]
   if(e.err<=6)continue
   const proven=edges?.some(x=>{
    const id=String(x.end_node.node_id)
    return x.end_node.type==='toll_booth'&&(codeByNode.get(id)===e.k||allowed.get(id)===e.k)
   })
   if(!proven){issues.push('lane_unverified:'+e.k);events.splice(i,1)}
  }
 }
 if(unresolved.length)issues.push(...unresolved)
 const items=[],used=new Set()
 const add=(id,key,rub,position,verified=false)=>{
  if(used.has(id)){
   issues.push('overlap:'+id)
   const ix=items.findIndex(v=>v.id===id)
   if(ix>=0&&items[ix].rub!==rub)items.splice(ix,1)
   return
  }
  used.add(id)
  if(!money(rub)){issues.push('missing_price:'+key);return}
  items.push({id,key,rub,position,verified})
 }
 const m4=(k,e)=>add('M4/'+e.segment+'/'+k,k,r.m4[k]?.[day.column],e.pos)
 const road=events.filter(e=>pos(e.k)>=0)
 const missing=new Set()
 for(const k of expected)if(!events.some(e=>e.k===k))missing.add(k)
 const physicalCounts=new Map()
 for(const edge of edges??[]){
  const k=codeByNode.get(String(edge.end_node?.node_id))
  if(k){
   physicalCounts.set(k,1+(physicalCounts.get(k)||0))
   if(physicalCounts.get(k)>road.filter(e=>e.k===k).length)missing.add(k)
  }
 }
 for(let i=1;i<road.length;i++){
  const a=road[i-1],b=road[i]
  if(a.north!==b.north)continue
  const sign=a.north?1:-1
  if((pos(b.k)-pos(a.k))*sign<=0){issues.push('unproven_reentry');continue}
  for(let j=pos(a.k)+sign;j!==pos(b.k);j+=sign){
   const k=ordered[j]
   const proof=exemptions.find(x=>x.k===k&&x.complete&&x.noBooth&&x.freeEdges&&x.start>a.pos&&x.end<b.pos&&x.end>x.start)
   if(!proof||edges?.some(x=>codeByNode.get(String(x.end_node?.node_id))===k))missing.add(k)
  }
 }
 issues.push(...[...missing].map(k=>'unresolved_gate:'+k))
 const paidMixed=new Set()
 for(const [i,e] of road.entries()){
  if(e.k==='545'){
   const keys=e.through?(e.north?['545-b','545-a']:['545-a','545-b']):null
   if(!keys){
    const scope=evidence.scopes?.find(x=>x.segment===e.segment&&x.north===e.north&&x.directedProof&&['545-a','545-b'].includes(x.product))
    if(scope)m4(scope.product,e)
    else issues.push('545_scope')
    continue
   }
   for(const k of keys)m4(k,e)
  }else if(['416','460'].includes(e.k)){
   if(paidMixed.has(i))continue
   const next=road[i+1]
   if(next?.k===(e.north?'416':'460')&&e.k!==next.k&&next.north===e.north&&next.pos-e.pos<90000){
    if(evidence.mixedWithin12h===true)paidMixed.add(i+1)
    else if(evidence.mixedWithin12h!==false){issues.push('mixed_window');paidMixed.add(i+1)}
   }
   m4('mixed',e)
  }else if(e.k==='636'&&(!road.some(x=>x.k==='803'&&x.north===e.north)||missing.has('672'))){
   issues.push('mixed_633_741_scope')
  }else m4(e.k,e)
 }
 for(const e of events.filter(e=>e.k==='D46'))m4('dzok-46',e)
 // One OD per monotone visit. Re-entry and return can use the same physical frame.
 const hits=events.filter(e=>frames.includes(e.k))
 for(let i=0;i<hits.length;i++){
  const first=hits[i],step=first.north?-1:1
  let last=first
  while(hits[i+1]?.north===first.north&&frames.indexOf(hits[i+1].k)===frames.indexOf(last.k)+step&&hits[i+1].pos-last.pos<100000)last=hits[++i]
  const start=frames.indexOf(first.k)+Number(first.north),end=frames.indexOf(last.k)+Number(!first.north)
  const key=bounds[start]+'>'+bounds[end]
  add('A289/'+first.segment,key,r.a289[key],first.pos)
 }
 for(const x of other){
  if(!x||!['m11-head','m11-main','m11-tail','m12','ckad','zsd'].includes(x.product)||!x.source||!x.visit||x.category!==category||x.payment!==payment||x.departureAt!==departureAt||x.sha!==hash){
   issues.push('unbound_component');continue
  }
  add(x.product+'/'+x.visit,x.product,x.rub,x.position,x.verified===true)
 }
 if(!items.length&&!issues.length&&complete===true&&(free===true&&!edges?.some(e=>e.toll||['toll_gantry','toll_booth'].includes(e.end_node?.type))||verifiedAvoidance(line,edges,evidence.windows??[])))
  return {status:'free',totalRub:0,knownRub:0,items,issues,hash,day}
 if(!items.length)return unknown(issues.join(',')||'no_proof')
 if(free)issues.push('free_conflict')
 const knownRub=items.reduce((s,x)=>s+x.rub,0)
 if(!money(knownRub))return unknown('invalid_total')
 const receipt=evidence.receipt
 const checked=receipt?.verified===true&&receipt.sha===hash&&receipt.departureAt===departureAt&&receipt.category===category&&receipt.payment===payment&&receipt.rub===knownRub&&receipt.id
 if(receipt&&!checked)issues.push('receipt_conflict')
 return {status:issues.length?'partial':checked||items.every(x=>x.verified)?'confirmed':'estimated',
 totalRub:issues.length?null:knownRub,knownRub,items,issues,hash,day,revision:r.revision}
}
export function select(mode,input,legacy,rates){
 if(mode==='v3')return legacy()
 if(mode==='shadow')return {primary:legacy(),candidate:quote(input,rates)}
 if(mode==='pd02')return quote(input,rates)
 throw Error('Unsupported mode')
}
