import {project} from './geometry.mjs'
import net from './networks.json' with {type:'json'}
export function corridors(edges,r,date,issues,line){
 const covered=new Set(),items=[]
 const frames=[],zone=[]
 let cursor=0
 for(const [i,x] of edges.entries()){
  const id=Number(x.end_node.node_id)
  if(net.km[id]||net.zoneCoords[id]){
   const anchor=net.coords[id]??net.zoneCoords[id]
   while(cursor+1<line.length&&project(line[cursor],line[cursor+1],anchor)[0]>80)cursor++
   if(cursor+1>=line.length){issues.add('off_line:'+id);return {covered,items}}
  }
  if(net.km[id]&&x.end_node.type==='toll_gantry'&&x.toll)frames.push({i,id,index:net.sections.indexOf(net.km[id])})
  if(net.zoneGates[id]===Number(x.way_id)&&x.end_node.type==='toll_booth')zone.push(id)
 }
 if(zone.length===1&&edges.some(e=>e.toll&&e.names?.includes('ЗСД')&&net.zoneWays.includes(Number(e.way_id)))&&edges.filter(e=>e.toll&&e.names?.includes('ЗСД')).every(e=>net.zoneWays.includes(Number(e.way_id)))){
  covered.add(zone[0])
  items.push({key:'zsd',id:'zsd/1',rub:r.zsd1})
 }
 if(frames.length>=2&&date>=r.m12.effectiveFrom.slice(0,10)&&date<='2026-12-31'){
  const first=frames[0],last=frames.at(-1),sign=Math.sign(last.index-first.index)
  const span=edges.slice(first.i,last.i+1)
  // 722 has no calibrated physical marker. Only a continuous paid span between
  // 635 and 764 can establish passage. Excluded gantry is never a tariff stop.
  if(sign&&span.every(x=>x.toll)&&frames.slice(1).every((f,i)=>{
   const a=frames[i].index,b=f.index
   return (b-a)*sign===1||((b-a)*sign===2&&net.sections[a+sign]===722)
  })){
   const a=first.index+Number(sign<0),b=last.index+Number(sign>0)
   const [from,to]=[a,b].map(i=>r.m12.pointOrder[i])
   const rub=r.m12.directRowsByOrigin[from][b]
   if(Number.isSafeInteger(rub)&&rub>0){
    for(const f of frames)covered.add(f.id)
    for(const x of span)if(net.excluded.includes(Number(x.end_node.node_id)))covered.add(Number(x.end_node.node_id))
    items.push({key:'m12',id:'m12/1',from,to,rub})
   }
  }else issues.add('m12_discontinuity')
 }
 return {items,covered}
}
