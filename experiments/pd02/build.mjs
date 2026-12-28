import fs from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {M4_PLAZA_NODES} from '../../lib/toll-engine/m4-plaza-nodes.ts'
process.chdir(new URL('.',import.meta.url).pathname)
const read=p=>JSON.parse(fs.readFileSync(p))
const root='../nationwide-tolls/',src=root+'source-snapshots/'
const m=read(src+'m4-order58-2026-03-02-category1-verified.json')
const a=read(src+'a289-category-columns-2026-10-13.json')
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex')
assert.equal(hash(root+m.sourceFile),m.sourceSha256)
const m4=Object.fromEntries(Object.entries(m.cells).map(([k,v])=>[k.slice(3).replace('416+m4-460','mixed'),[v.monThu,v.friSun]]))
const a289=Object.fromEntries(a.rows.map(v=>[v.from+'>'+v.to,v.categoryIRub]))
for(const [k,v] of Object.entries(a289))a289[k.split('>').reverse().join('>')]=v
const register=read(root+'M4_ACTIVE_ENDPOINT_REGISTER.json').rows.filter(x=>x.runtimeEligible)
const check=register.map(x=>{
 const keys=x.sectionVector.map(k=>k.slice(3)).map(k=>['416','460'].includes(k)?'mixed':k)
 const sum=[...new Set(keys)].reduce((s,k)=>s+(k==='339'&&keys.indexOf('355')>=0&&keys.indexOf('355')<keys.indexOf(k)?0:m4[k][Number(x.profile==='friSun')]),0)
 assert.equal(sum,x.rub)
 return [x.from,x.to,x.profile,sum].join(',')
})
assert.equal(check.length,724)
fs.writeFileSync('checks/registry.csv','from,to,profile,rub\n'+check.join('\n')+'\n')
const rules={revision:'58+59/2026-03-02',category:1,payment:'base',from:'2026-03-02',calendarThrough:'2026-12-31',
 sources:[m.sourceUrl,m.sourceSha256,a.source,hash(root+'source-documents/a289-order55-effective-2026-03-02.pdf')],
 special:['01-01','01-02','01-03','01-04','01-05','01-06','01-07','01-08','02-23','03-08','03-09','04-30','05-01','05-09','05-11','06-11','06-12','11-03','11-04','12-30','12-31'].map(s=>'2026-'+s),m4,a289}
fs.writeFileSync('tariffs.json',JSON.stringify(rules,null,2)+'\n')
// Directional corridors sampled from two through journeys per axis. No price labels.
const gates=[]
const nodes=Object.fromEntries(M4_PLAZA_NODES.map(n=>[n.km,n.nodeIds]))
const distance=(p,q)=>Math.hypot((p[0]-q[0])*111200*Math.cos(p[1]*Math.PI/180),(p[1]-q[1])*111200)
for(const name of ['06','60','14','41','90','09']){
 const line=read('pd01/geo/'+name+'-fast.geojson').geometry.coordinates
 const north=['06','14','90'].includes(name)
 for(const row of fs.readFileSync('pd01/events.csv','utf8').trim().split(/\r?\n/)){
  const [id,,i,k,,x,y]=row.replaceAll(',','.').split(';')
  if(id!==name+'-fast'||['62','355'].includes(k)||k==='460'&&+y>52.3)continue
  if(gates.some(g=>g.k===k&&g.north===north))continue
  const p=[+x,+y]
  function offset(d){
   let last=p
   for(let j=+i+(d>0);line[j];j+=Math.sign(d)){
    const len=distance(last,line[j])
    if(len>=Math.abs(d))return last.map((v,b)=>+(v+(line[j][b]-v)*Math.abs(d)/len).toFixed(7))
    d-=Math.sign(d)*len;last=line[j]
   }
   throw Error('short')
  }
  gates.push({k,north,p,pre:offset(-220),post:offset(220),...(k==='545'?{south:offset(north?-3000:3000),upper:offset(north?3000:-3000)}:{})})
 }
}
for(const k of ['62','355','672'])assert(nodes[k])
fs.writeFileSync('gates.json',JSON.stringify({gates,nodes,osm:'OpenStreetMap contributors ODbL',calibration:['06','60','14','41','90','09']},null,1)+'\n')
console.log(check.length,gates.length,gates.map(g=>g.k).join(' '))
