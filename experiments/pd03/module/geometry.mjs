import spans from './checks/straight.json' with {type:'json'}
import atlas from './gates.json' with {type:'json'}
import {createHash} from 'node:crypto'
export const signature=line=>createHash('sha256').update(JSON.stringify(line)).digest('hex')
const factor=y=>111200*Math.cos(y*Math.PI/180)
export function distance(a,b){return Math.hypot((a[0]-b[0])*factor(a[1]),(a[1]-b[1])*111200)}
const good=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90
// Order by the original geometry range, never response arrival time or latitude.
export function joinChunks(parts){
 if(!Array.isArray(parts)||!parts.length)return null
 const out=[]
 let next=0,base=0,last=null
 for(const part of [...parts].sort((a,b)=>a.index-b.index)){
  if(part.index!==next++||part.count!==parts.length||!good(part.start)||!good(part.end)||last&&distance(last,part.start)>1||!part.edges?.length)return null
  let end=0
  for(const e of part.edges){
   if(e.begin_shape_index!==end||!Number.isSafeInteger(e.end_shape_index)||e.end_shape_index<end)return null
   out.push({...e,begin_shape_index:base+end,end_shape_index:base+e.end_shape_index})
   end=e.end_shape_index
  }
  if(!end)return null
  base+=end;last=part.end
 }
 return out
}
export function project(a,b,p){
 const scale=factor(p[1]),x=(a[0]-p[0])*scale,y=(a[1]-p[1])*111200
 const u=(b[0]-a[0])*scale,v=(b[1]-a[1])*111200
 const t=Math.max(0,Math.min(1,-(x*u+y*v)/(u*u+v*v||1)))
 return [Math.hypot(x+t*u,y+t*v),t]
}
export function detect(line,model=atlas){
 if(!Array.isArray(line)||line.length<2||line.length>200000||!line.every(good))return {events:[],issues:['invalid_geometry']}
 const s=new Float64Array(line.length),issues=[],events=[]
 for(let i=1;i<line.length;i++){
  const len=distance(line[i-1],line[i])
  if(len>5000&&!spans.some(x=>distance(x.a,line[i-1])<2&&distance(x.b,line[i])<2&&Math.abs(x.meters-len)<25&&x.refs.every(r=>r==='Р-22')))issues.push('gap')
  s[i]=s[i-1]+len
 }
 function at(x){
  if(x<0||x>s.at(-1))return null
  let lo=0,hi=line.length-1
  while(hi-lo>1){let mid=(lo+hi)>>1;if(s[mid]<x)lo=mid;else hi=mid}
  const t=(x-s[lo])/(s[hi]-s[lo]||1)
  return [0,1].map(j=>line[lo][j]+t*(line[hi][j]-line[lo][j]))
 }
 function near(x,p,tol){const q=at(x);return q&&distance(q,p)<tol}
 for(const g of model.gates){
  let pending=null
  function save(){
   if(!pending)return
   const {pos,err,segment}=pending
   pending=null
   if(!near(pos-220,g.pre,45)||!near(pos+220,g.post,45)){
    if(err<6&&(pos<220||s.at(-1)-pos<220))issues.push('short:'+g.k)
    return
   }
   if(s[segment+1]-s[segment]>1200&&err>3){issues.push('sparse:'+g.k);return}
   const event={k:g.k,north:g.north,pos,err,segment}
   if(g.k==='545'){
    const sign=g.north?1:-1
    event.through=!!(near(pos-sign*3000,g.south,90)&&near(pos+sign*3000,g.upper,90))
   }
   events.push(event)
  }
  for(let i=0;i<line.length-1;i++){
   const a=line[i],b=line[i+1]
   if(g.p[0]<Math.min(a[0],b[0])-.001||g.p[0]>Math.max(a[0],b[0])+.001||
      g.p[1]<Math.min(a[1],b[1])-.001||g.p[1]>Math.max(a[1],b[1])+.001)continue
   const [err,t]=project(a,b,g.p)
   if(err>(g.k==='545'?29:g.k.startsWith('A')?10:17))continue
   const pos=s[i]+t*(s[i+1]-s[i])
   if(pending&&pos-pending.pos>60)save()
   if(!pending||err<pending.err)pending={pos,err,segment:i}
  }
  save()
 }
 events.sort((a,b)=>a.pos-b.pos)
 return {events,issues:[...new Set(issues)],meters:s.at(-1)}
}
