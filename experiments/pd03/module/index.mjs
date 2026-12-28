import {corridors} from './corridor.mjs'
import {quote as south,profile} from './engine.mjs'
import {signature,distance,joinChunks} from './geometry.mjs'
import rates from './tariffs.json' with {type:'json'}
import anchors from './anchors.json' with {type:'json'}
import atlas from './gates.json' with {type:'json'}
import net from './networks.json' with {type:'json'}
const local=new Set(['6257559336',...Object.values(atlas.nodes).flat(),...Object.values(net.plazas).flat().map(String)])
const nil=reason=>({status:'unknown',totalRub:null,knownRub:null,items:[],issues:[reason]})
// Ordered exit/entry pairs. Only measured boundaries may close a ticket.
export function tickets(hits,at,r=rates){
 const day=new Date(Date.parse(at)+7200000)
 if(!Number.isFinite(+day)||!profile(at,r))return null
 const date=day.toISOString().slice(0,10)
 if(date<'2026-09-04'||date>'2026-12-31'||hits.length%2||!hits.length)return null
 const col=[0,5,6].includes(day.getUTCDay())||r.m11Calendar.includes(date)?'friSun':'monThu'
 const out=[]
 for(let i=0;i<hits.length;i+=2){
  const a=hits[i],b=hits[i+1],key=a.point+'>'+b.point
  const rub=r.m11[key+'@'+col]
  if(!a.entry||b.entry!==false||!(a.m>=0&&b.m>a.m)||i&&!(a.m>hits[i-1].m)||!Number.isSafeInteger(rub)||rub<=0)return null
  out.push({key,rub,position:a.m,id:'m11-main/'+i/2})
 }
 return out
}
export function quote(input,r=rates){
 try{return calculate(input,r)}catch(err){if(err instanceof TypeError||err instanceof RangeError)return nil('malformed_input');throw err}
}
function calculate(input,r){
 const {line,evidence:e,departureAt:at}=input
 const day=profile(at,r)
 if(!day||input.category!==1||input.payment!=='base'||e.sha!==signature(line)||at!==e.departureAt)return nil('input_or_validity')
 const edges=e.parts?joinChunks(e.parts):e.trace
 if(!edges?.length||edges.some(x=>!x.end_node?.type||typeof x.toll!=='boolean'))return nil('trace_required')
 const issues=new Set(e.unresolved??[]),fixed=[],north=[],zones=[],seen=new Set()
 const corridor=corridors(edges,r,day.date,issues,line)
 fixed.push(...corridor.items)
 let cursor=0,m=0,truckOnly=true,service=false
 for(const [i,x] of edges.entries()){
  const id=String(x.end_node.node_id)
  if(net.service.includes(Number(x.way_id))||id==='3598837931'){issues.add('service_lane:339');service=true}
  if(!['toll_booth','toll_gantry'].includes(x.end_node.type))continue
  if(corridor.covered.has(Number(id))){truckOnly=false;continue}
  const a=anchors[id]
  if(!a){truckOnly=false;if(!local.has(id))issues.add('unmapped:'+id);continue}
  const [k,lon,lat]=a
  if(k!=='truck')truckOnly=false
  if(seen.has(id)){issues.add('repeat:'+id);continue}
  seen.add(id)
  let j=cursor
  while(j<line.length&&distance(line[j],[lon,lat])>12)j++
  for(let t=j+1,stop=Math.min(line.length,j+100);t<stop;t++)if(distance(line[t],[lon,lat])<distance(line[j],[lon,lat]))j=t
  if(j===line.length){issues.add('off_line:'+id);continue}
  while(cursor<j){m+=distance(line[cursor],line[cursor+1]);cursor++}
  if(k==='truck')continue
  if(r.fixed[k]){
   if(x.end_node.type!=='toll_booth'||day.date<r.fixedFrom[k.split('-')[0]]||day.date>'2026-12-31'){issues.add('gate_condition:'+k);continue}
   if(fixed.some(y=>y.key===k)){issues.add('repeat:'+k);continue}
   fixed.push({id:k,key:k,rub:r.fixed[k][day.column],position:m})
  }else if(k==='rvp64'||k==='pvp6')zones.push(k)
  else north.push({point:k,m,i,node:id})
 }
 if(zones.length)issues.add('zsd_cash_scope:'+zones.join('>'))
 const candidate=[],other=e.other??[]
 if(other.length)return nil('external_scope_not_validated')
 if(north.length){
  // Head lane alone does not establish a p58 transaction. Keep hypothetical amounts separate.
  const path=north.map((h,i)=>({...h,entry:i%2===0,point:h.point==='head'?'p58':h.point}))
  const km=h=>h.point==='head'?21:Number(h.point.slice(1))
  const plausible=north.every((h,i)=>i%2===0||Math.abs((h.m-north[i-1].m)/1000-Math.abs(km(h)-km(north[i-1])))<8)
  const split=plausible&&tickets(path,at,r)
  const up=north[0].node==='7171625012'&&['7014845616','2492861246'].includes(north.at(-1).node)
  const down=north[0].node==='2492861243'&&north.at(-1).node==='7171624764'
  const hasWay=(h,delta,id)=>edges.slice(Math.max(0,h.i+Math.min(0,delta)),h.i+Math.max(0,delta)+1).some(x=>x.way_id==id)
  const full=up&&hasWay(north[0],-35,819500020)&&hasWay(north.at(-1),20,241668043)||
    down&&hasWay(north[0],-20,241668022)&&hasWay(north.at(-1),20,425419773)
  if(split&&full&&north.length===2)fixed.push(...split)
  else {
   if(split)candidate.push(...split)
   issues.add(split?'m11_verify_tickets':'m11_unpaired_or_unmapped')
  }
  if(full&&day.date>='2026-09-04'&&day.date<='2026-12-31'){
   fixed.push({key:'m11-tail',id:'m11-tail/1',rub:r.tail})
   // A departure is not a payment time. Require the exact external exit time.
   const t=e.headExitAt,paid=profile(t,r)
   if(paid&&Date.parse(t)>=Math.max(Date.parse(at),Date.parse(r.head.from))&&paid.date<='2026-12-31'&&!r.special.includes(paid.date)){
    const local=new Date(Date.parse(t)+10800000)
    const h=local.getUTCHours()
    if(h>=1){
     const key=h<6?'night':['sun','monThu','monThu','monThu','monThu','fri','sat'][local.getUTCDay()]
     fixed.push({key:'m11-head',id:'m11-head/1',rub:r.head[up?'north':'south'][key]})
    }else issues.add('head_day_boundary')
   }else issues.add('head_exit_time_or_version')
  }else issues.add('m11_boundary')
 }
 const clean=truckOnly&&edges.every(x=>!x.toll)&&!issues.size&&e.complete===true
 const q=south({...input,evidence:{...e,free:clean&&e.free===true,parts:undefined,trace:clean?edges.filter(x=>x.end_node.type!=='toll_gantry'):edges}},r)
 if(q.status==='unknown'&&q.issues[0]!=='no_proof')return q
 if(e.complete!==true)issues.add('incomplete_coverage')
 if(e.disputed)issues.add('external_conflict')
 for(const [key,ids] of Object.entries(net.plazas)){
  if(edges.some(x=>ids.includes(Number(x.end_node.node_id)))&&!q.items.some(x=>key==='a289'?x.id.startsWith('A289/'):x.key===key))issues.add('unresolved:'+key)
 }
 if(e.free&&!clean)issues.add('free_conflict')
 for(const reason of q.issues)if(reason!=='no_proof')issues.add(reason)
 const items=[...q.items.filter(x=>!(service&&x.key==='339')),...fixed]
 if(!items.length&&!issues.size)return q
 if(q.status==='free'&&fixed.length)issues.add('free_conflict')
 const sum=items.reduce((v,x)=>v+x.rub,0)
 if(items.some(x=>!Number.isSafeInteger(x.rub)||x.rub<=0)||!Number.isSafeInteger(sum))return nil('invalid_price')
 if(!items.length)return {...nil([...issues].join(',')),candidate}
 return {status:issues.size?'partial':fixed.length?'estimated':q.status,totalRub:issues.size?null:sum,knownRub:sum,issues:[...issues],items,candidate,revision:r.revision}
}
export function select(mode,input,legacy,r){
 if(mode==='v3')return legacy()
 if(mode==='shadow')return {primary:legacy(),candidate:quote(input,r)}
 if(mode==='pd03')return quote(input,r)
 throw Error('Unsupported mode')
}
export function calendar2027(date,r=rates){
 const c=r.future
 if(!/^2027-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return null
 const md=date.slice(5),holiday=c.statutory.includes(md)
 const rest=holiday||Object.values(c.transfers).includes(md)||c.observed.includes(md)||(!Object.hasOwn(c.transfers,md)&&[0,6].includes(new Date(date).getUTCDay()))
 return {holiday,rest,order58:c.order58.includes(md),order274:c.order274.includes(md),pricingEnabled:c.enabled}
}
