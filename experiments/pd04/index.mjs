import {quote as pd03,tickets,calendar2027} from '../pd03/module/index.mjs'
import {distance,project,joinChunks,signature} from '../pd03/module/geometry.mjs'
import {profile} from '../pd03/module/engine.mjs'
import base from '../pd03/module/tariffs.json' with {type:'json'}
import rates from './rates.json' with {type:'json'}
import {headFare,stable} from './head.mjs'
import points from '../pd03/sample-nodes.json' with {type:'json'}
import otherPoints from '../pd03/nodes.json' with {type:'json'}
import bypass from '../pd02/pd01/70-322.json' with {type:'json'}
export {headFare,calendar2027}
const coords=new Map([...points.elements,...otherPoints.elements].map(p=>[p.id,[p.lon,p.lat]]))
const booth=x=>['toll_booth','toll_gantry'].includes(x.end_node.type)
const id=x=>Number(x.end_node.node_id)
const nil=reason=>({status:'unknown',totalRub:null,knownRub:null,items:[],issues:[reason]})
function bypassProof(line,e){
 if(e.complete!==true||!bypass.complete||!bypass.edges.every(x=>x.toll===false&&!booth(x)))return e
 const l=bypass.line,i=line.findIndex(p=>distance(p,l[0])<1)
 if(i<0||i+l.length>line.length||!l.every((p,j)=>distance(p,line[i+j])<1))return e
 let start=0,end=0
 for(let j=1;j<i+l.length;j++){end+=distance(line[j-1],line[j]);if(j===i)start=end}
 return {...e,exemptions:[...(e.exemptions??[]),{k:'322',complete:true,freeEdges:true,noBooth:true,start,end}]}
}
// One directed visit. No extrapolation across unobserved exits.
function resolve(input,edges,previous){
 const {line,departureAt:at,evidence:e}=input
 const day=profile(at),start=Date.parse(at),end=start+1000*e.seconds
 const gates=edges.filter(booth),used=new Set(),done=new Set(),added=[],extra=[]
 const seq=(...ways)=>{
  let j=0
  for(const x of edges)if(Number(x.way_id)===ways[j]&&++j===ways.length)return true
  return false
 }
 const has=(...ids)=>{
  let p=0,k=0
  for(const node of ids){
   if(gates.filter(x=>id(x)===node).length!==1)return false
   const j=gates.findIndex(x=>id(x)===node)
   if(j<k)return false
   k=j+1
   const anchor=coords.get(node)
   if(!anchor)return false
   while(p+1<line.length&&project(line[p],line[p+1],anchor)[0]>18)p++
   if(p+1>=line.length)return false
  }
  return true
 }
 function add(key,rub,ids=[]){
  if(!Number.isSafeInteger(rub)||rub<=0||ids.some(i=>used.has(i))||[...previous.items,...added].some(x=>x.key===key)){extra.push('overlap_or_rate:'+key);return}
  ids.forEach(i=>used.add(i))
  added.push({key,id:key+'/pd04',rub,verified:false})
 }
 const fromM7=edges.some((x,i)=>{
  if(i<2||!x.toll||!x.names?.includes('А-113'))return false
  const road=edges[i-2],ramp=edges[i-1]
  return road.names?.includes('М-7')&&!road.toll&&!ramp.toll&&(
   road.way_id===934470652&&ramp.way_id===791933421&&x.way_id===934470665||
   road.way_id===289461255&&ramp.way_id===867260756&&x.way_id===867260755)
 })
 const a=8120716327,b=8120716326
 const west=[8120716325,11070700113,7376960883,8120716328]
 const to11=[...west,2947490866,11078697997,8120716329,11078819010]
 const to4=[a,b,11072845296,8513080398,8238636581,10782061694,11082694637,11072842067,8109476236,10782082604]
 const ck=(from,to,nodes)=>{
  const first=gates.findIndex(x=>id(x)===nodes[0])
  if(first>=0&&nodes.every((n,i)=>id(gates[first+i]??{end_node:{}})===n)&&has(...nodes))add('ckad',rates.ckad[rates.points[from]][rates.points[to]],nodes)
 }
 if(seq(1382748926,689903688,1186979090,1417003429,1051304965))ck(3,11,to4)
 else if(seq(1382748926,689903688,934673528,289461255))ck(3,5,[a,b])
 else if(fromM7&&seq(934470665,1193561166,954011576,1270188032))ck(5,1,to11)
 else if(fromM7&&seq(934470665,614587879,1382748917,1455104859))ck(5,3,west)
 if(seq(1080462756,1080462753,1080462767)&&has(12443433262))add('ckad-vyazemy',rates.vyazemy,[12443433262])
 if(seq(1067836106,374972862)&&has(3109177688,3783549013)&&day?.date>='2026-03-02'){
  const fare=stable(start,end,t=>{
   const d=new Date(Date.parse(t)+10800000),h=d.getUTCHours()
   if(d.getUTCDay()===0||d.getUTCDay()===6||base.special.includes(d.toISOString().slice(0,10)))return null
   return h>=7&&h<13?700:null
  })
  if(fare)add('odintsovo',fare,[3109177688,3783549013])
 }
 const kad=seq(1122966006,381576632,397223751)&&has(933974870)
 const blag=seq(28935158,685882716,397223751)&&has(6428471634)
 if(day?.date>='2026-10-01'&&kad!==blag){
  const first=kad?933974870:6428471634
  if(kad&&seq(381576632,435710009,183902370)&&has(first,4336096017))add('zsd',rates.zone*2,[first,4336096017])
  else if(seq(721839717,165031082,355755817,151490260)&&has(first,1766158781))add('zsd',rates.zone*(kad?3:2),[first,1766158781])
  else if(seq(224933669,143207558,86983543,396914309)&&[1766158809,1766158812].some(n=>has(first,n)))extra.push('zsd_lane_no_cash_card')
 }
 const mkad=edges.some((x,i)=>x.way_id===1198418227&&x.toll&&edges[i-1]?.way_id===319076792&&!edges[i-1].toll&&edges[i-2]?.way_id===243293417)
 const fromM=(seq(819500020,319360670,1270188032)||(mkad&&seq(156283302,1198418227,319360670,1270188032)))&&has(7171625012)
 const fromC=seq(1193561166,954011576,1270188032)&&has(8087316065)
 const exits=[
  [4348992195,545,351495566,351495551],[11188803093,214,766468435,1205157519],
  [5709360884,89,780900345,594553954],[12007034961,159,1220146782,1210580893],
  [6588472831,147,1307036920,900434333],[2492861246,679,1395997597,241668043]
 ]
 const entry=fromM?7171625012:8087316065
 const match=exits.filter(([node,,way,out])=>(seq(1270188032,way,out)||(node===5709360884&&seq(1270188032,way,780900344,600416296,317955178,1169135136)))&&has(entry,node))
 if(fromM!==fromC&&match.length===1){
  const [node,km]=match[0],i=edges.findIndex(x=>id(x)===entry),j=edges.findIndex(x=>id(x)===node)
  const mid=edges.slice(i+1,j).filter(booth).map(id)
  const direct=i<j&&!mid.length
  const split=i<j&&[545,679].includes(km)&&mid.join()==='4348128722,4348128721'&&
    has(entry,...mid,node)&&seq(1270188032,436980132,436980129,416552263,436980131,436980130,match[0][2])&&
    edges.slice(i+1,j).some(x=>!x.toll&&x.names?.includes('А-122'))
  const key='p58>p'+km
  const charge=t=>tickets([{point:'p58',entry:true,m:0},{point:'p'+km,entry:false,m:1}],t)?.[0].rub
  const head=t=>headFare(fromM?'moscow':'tskad','solnechnogorsk',t)?.rub
  const time=e.headExitAt&&Date.parse(e.headExitAt)
  const window=fn=>time>=start&&(!Number.isFinite(end)||time<=end)?fn(e.headExitAt):time==null?stable(start,end,fn):null
  const main=stable(start,end,charge),amount=window(head)
  if(split){
   const parts=['p58>p444','p444>p'+km].map(k=>stable(start,end,t=>{
    const [a,b]=k.split('>')
    return tickets([{point:a,entry:true,m:0},{point:b,entry:false,m:1}],t)?.[0].rub
   }))
   if(parts.every(Boolean)&&amount&&!previous.items.some(x=>x.key.startsWith('p'))){
    add('p58>p444',parts[0],[mid[0]])
    add('p444>p'+km,parts[1],[mid[1]])
    add('m11-head',amount,[entry])
    if(km===679)add('m11-tail',base.tail,[node])
    else used.add(node)
    done.add('m11_unpaired_or_unmapped');done.add('m11_boundary')
   }else extra.push('separate_ticket_windows')
  }else if(direct&&main&&amount){
   const existing=previous.items.find(x=>x.key===key)
   if(existing&&existing.rub!==main)return nil('main_rate_conflict')
   if(!existing)add(key,main)
   if(km===679&&!previous.items.some(x=>x.key==='m11-tail'))add('m11-tail',base.tail)
   if(!previous.items.some(x=>x.key==='m11-head'))add('m11-head',amount)
   used.add(node);used.add(entry)
   for(const issue of ['m11_unpaired_or_unmapped','m11_boundary','head_exit_time_or_version'])done.add(issue)
  }else if(direct)extra.push('payment_window')
 }
 const issues=[...previous.issues.flatMap(x=>x.split(',')).filter(s=>!done.has(s)&&!(s.startsWith('unmapped:')&&used.has(Number(s.slice(9))))),...extra]
 if(!added.length&&!extra.length)return previous
 if(e.receipt&&added.length)issues.push('verify_composite_receipt')
 const items=[...previous.items,...added],sum=items.reduce((s,x)=>s+x.rub,0)
 if(!items.length)return {...previous,issues}
 if(e.receipt&&e.receipt.rub!==sum)issues.push('receipt_conflict')
 return {status:issues.length?'partial':'estimated',totalRub:issues.length?null:sum,knownRub:sum,issues,items,candidate:previous.candidate??[]}
}
function dayGuard(at){return profile(at)?.date>='2026-03-02'}
export function quote(input){
 try{
 let e=bypassProof(input.line,input.evidence)
 if(!e.parts&&Array.isArray(e.trace)){
  // At a chunk seam a non-booth endpoint may shadow the actual booth.
  const trace=e.trace.filter((edge,i,a)=>{
   const next=a[i+1]
   return !(next?.begin_shape_index===0&&edge.end_shape_index>0&&edge.end_node?.type==='street_intersection'&&
    next.end_node?.type==='toll_booth'&&id(edge)===id(next)&&edge.way_id===next.way_id&&edge.toll===next.toll)
  })
  if(trace.length!==e.trace.length)e={...e,trace}
 }
 const x={...input,evidence:e}
 if(input.category===1&&input.payment==='base'&&e.complete===true&&!e.disputed&&!e.free&&!e.other?.length&&!e.unresolved?.length&&e.sha===signature(input.line)&&input.departureAt===e.departureAt&&Number.isFinite(Date.parse(input.departureAt))&&Date.parse(input.departureAt)>=Date.parse('2027-01-01T00:00+03:00')){
  const trace=e.parts?joinChunks(e.parts):e.trace
  if(!profile(input.departureAt,{...base,calendarThrough:'2027-12-31'})||!trace?.length||trace.some(x=>!x.end_node?.type||typeof x.toll!=='boolean'))return nil('trace_required')
  const seq=trace.map(x=>Number(x.way_id))
  const z=trace.filter(x=>booth(x)&&id(x)===7171625012&&x.way_id==319360670)
  const pos=seq.indexOf(319360670)
  if(z.length===1&&seq.slice(0,pos).includes(819500020)&&seq.slice(pos).includes(1270188032)&&seq.indexOf(241668043,pos)>seq.indexOf(1270188032,pos)&&trace.filter(x=>booth(x)&&id(x)===2492861246).length===1&&trace.findIndex(x=>booth(x)&&id(x)===2492861246)>seq.indexOf(1270188032,pos)&&
     [7171625012,2492861246].every(n=>input.line.some((p,i,l)=>i&&project(l[i-1],p,coords.get(n))[0]<18))){
   const pay=(!Number.isFinite(e.seconds)||Date.parse(e.headExitAt)-Date.parse(input.departureAt)<=1000*e.seconds)&&e.headExitAt&&Date.parse(e.headExitAt)>=Date.parse(input.departureAt)&&Date.parse(e.headExitAt)-Date.parse(input.departureAt)<=48*3600000&&headFare('moscow','solnechnogorsk',e.headExitAt)
   if(pay)return {status:'partial',totalRub:null,knownRub:pay.rub,items:[{key:'m11-head',rub:pay.rub}],issues:['remaining_2027_unverified']}
  }
  return nil('network_terms_not_verified_2027')
 }
 const q=pd03(x)
 if(q.status==='free'||e.complete!==true||e.disputed||e.free||e.other?.length||e.unresolved?.length||e.sha!==signature(input.line)||!q.issues.length)return q
 const edges=e.parts?joinChunks(e.parts):e.trace
 if(!edges?.length||!profile(input.departureAt)||input.category!==1||input.payment!=='base'||input.departureAt!==e.departureAt)return q
 if(!dayGuard(input.departureAt)||!q.issues.some(s=>/unmapped:|head_exit_time_or_version/.test(s)))return q
 return resolve(x,edges,q)
 }catch{return nil('malformed_input')}
}
export function select(mode,input,legacy){
 if(mode==='v3')return legacy()
 if(mode==='shadow')return {primary:legacy(),candidate:quote(input)}
 if(mode==='pd04')return quote(input)
 if(mode==='pd03')return pd03(input)
 throw Error('Unsupported mode')
}
