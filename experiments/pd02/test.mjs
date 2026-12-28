import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import fs from 'node:fs'
import {quote,select,profile} from './engine.mjs'
import {detect,signature,joinChunks} from './geometry.mjs'
import rates from './tariffs.json' with {type:'json'}
process.chdir(new URL('.',import.meta.url).pathname)
const json=p=>JSON.parse(fs.readFileSync(p))
const line=id=>json('pd01/geo/'+id+'.geojson').geometry.coordinates
const start='2026-12-28T19:59:49+03:00'
function make(line,ev={},departureAt=start){
 return {line,category:1,payment:'base',departureAt,evidence:{sha:signature(line),departureAt,complete:true,mixedWithin12h:true,...ev}}
}
const a=line('02-paid'),south=line('04-fast'),north=line('35-fast')
const northTrace=JSON.parse(gunzipSync(fs.readFileSync('pd01/route-7.json.gz'))).calls.filter(c=>c.url.includes('trace_attributes')).flatMap(c=>JSON.parse(c.text).edges)
const sum=(path,ev,date)=>{
 const trace=path[0]===north[0]?northTrace:JSON.stringify(path[0])===JSON.stringify(line('50-fast')[0])?JSON.parse(gunzipSync(fs.readFileSync('checks/50-fast.json.gz'))).edges.flat():undefined
 return quote(make(path,{trace,...ev},date))
}
test('A289 one frame in either direction',()=>{for(const id of ['02','03','20','30'])assert.equal(sum(line(id+'-paid')).totalRub,415)})
test('adjacent frames form one OD',()=>{const q=sum(line('90-fast'));assert.equal(q.items.length,1);assert.equal(q.totalRub,800)})
test('A289 return after separate visit',()=>assert.equal(sum([...a,...line('20-paid')]).totalRub,830))
test('D46 and A289 and M4 have distinct coverage',()=>assert.equal(sum(line('94-fast')).totalRub,2060))
test('dir/order',()=>{
 const one=sum(north),two=sum(line('50-fast'))
 assert.deepEqual(one.items.slice(-2).map(x=>x.key),['545-b','545-a'])
 assert.deepEqual(two.items.slice(0,2).map(x=>x.key),['545-a','545-b'])
 assert.equal(one.totalRub,3060);assert.equal(two.totalRub,3060)
})
test('holiday at Moscow midnight and no unverified year',()=>{
 assert.equal(sum(north,{},'2026-12-29T20:59:59Z').totalRub,3060)
 assert.equal(sum(north,{},'2026-12-29T21:00:00Z').totalRub,3620)
 for(const x of ['2027-01-03T08:00Z','2026-03-01T10:00Z','2026-02-31T14:00Z','2026-08-03','bad'])assert.equal(profile(x),null)
})
test('inactive profile, missing prices',()=>{
 const r=structuredClone(rates);delete r.m4['1184']
 const p=quote(make(south),r)
 assert.equal(p.status,'partial');assert.equal(p.totalRub,null);assert.equal(p.knownRub,550)
 r.m4['1184']=[0,0];assert.equal(quote(make(south),r).totalRub,null)
 r.m4['1184']=[302,345];assert.equal(quote(make(south),r).totalRub,852)
})
test('unknown never zero',()=>{
 for(const bad of [{category:2},{payment:'tag'},{evidence:null},{line:[]},{departureAt:null}])assert.equal(quote({...make(south),...bad}).totalRub,null)
 const x=make(south);x.line=a;assert.equal(quote(x).status,'unknown')
 assert.equal(sum(south,{complete:false}).totalRub,null)
 assert.equal(sum(south,{free:true}).totalRub,null)
})
test('gap is not a cheap straight shortcut',()=>assert.equal(sum([south[0],south.at(-1)],{free:true}).totalRub,null))
test('parallel / crossing / return',()=>{
 const g=detect(a).events[0],p=a[g.segment]
 assert.equal(detect(a.map(([x,y])=>[x,y+.00055])).events.length,0)
 assert.equal(detect([[p[0],p[1]-.005],[p[0],p[1]+.005]]).events.length,0)
 assert.equal(sum([...south,...line('40-fast')]).totalRub,1700)
})
test('duplicate vertices cannot duplicate charges',()=>assert.equal(sum(a.flatMap(p=>[p,p])).totalRub,415))
test('exact receipt and different receipt',()=>{
 const x=make(south)
 x.evidence.receipt={sha:x.evidence.sha,departureAt:start,id:'test',category:1,payment:'base',verified:true,rub:850}
 assert.equal(quote(x).status,'confirmed')
 x.evidence.receipt.rub=900;assert.equal(quote(x).totalRub,null)
})
test('negative evidence required',()=>{
 const x=line('02-fast')
 assert.equal(sum(x).status,'unknown');assert.equal(sum(x,{free:true}).status,'free')
 assert.equal(sum(x,{free:true,trace:[{toll:true,end_node:{type:'toll_booth'}}]}).totalRub,null)
})
test('overlapping visit rejected',()=>{
 const x=make(south),v={product:'m12',visit:1,source:'test',sha:x.evidence.sha,departureAt:start,category:1,payment:'base',rub:200}
 x.evidence.other=[v,v];const q=quote(x);assert.equal(q.totalRub,null);assert.equal(q.items.filter(i=>i.key==='m12').length,1)
})
test('no charge for bypass and no silent hole',()=>{
 const x=line('70-fast'),q=sum(x)
 assert.equal(q.totalRub,null);assert(!q.items.some(x=>x.key==='322'))
 const y=json('checks/comparison.json').find(x=>x.id==='70-fast')
 assert.equal(y.rub,10204)
})
test('mixed/time proof and 545 partial',()=>{
 const x=line('06-fast')
 assert.equal(sum(x,{mixedWithin12h:null}).totalRub,null)
 assert.equal(sum(x,{mixedWithin12h:false}).totalRub,5270)
 const i=detect(north).events.at(-1).segment
 let fragment=north.slice(0,i+1)
 while(fragment.length<north.length&&detect(fragment).events.at(-1)?.k!=='545')fragment.push(north[fragment.length])
 assert.equal(sum(fragment).totalRub,null)
 assert.equal(sum(fragment,{scopes:[{segment:i,north:true,directedProof:true,product:'545-b'}]}).totalRub,2920)
})
test('chunk permutation continuity and missing coverage',()=>{
 const parts=[0,1,2].map(i=>({index:i,count:3,start:[i,0],end:[i+1,0],edges:[{begin_shape_index:0,end_shape_index:2,way_id:i}]}))
 assert.deepEqual(joinChunks(parts.toReversed()).map(x=>x.end_shape_index),[2,4,6])
 assert.equal(joinChunks(parts.slice(1)),null);assert.equal(joinChunks([...parts,parts[2]]),null)
 parts[2].start=[3,0];assert.equal(joinChunks(parts),null)
})
test('rollback and isolation',()=>{
 let called=0;const old=()=>++called
 const x=make(south)
 assert.equal(select('v3',x,old),1)
 assert.equal(select('shadow',x,old).primary,2)
 assert.equal(select('pd02',x,old).totalRub,850)
 assert.equal(called,2)
})
test('a second trace occurrence cannot be silently merged',()=>{
 const t={end_node:{type:'toll_booth',node_id:9772717210}}
 const q=sum(south,{trace:[t,t]})
 assert.equal(q.status,'partial');assert.equal(q.totalRub,null)
})
test('unregistered row and legacy aggregate cannot enter the total',()=>{
 assert.equal(sum(south,{other:[{product:'m4',coverage:['m4']}]}).totalRub,null)
 assert.equal(sum(south,{other:[{product:'other'}]}).totalRub,null)
})
test('entry between gates and no interpolation to next gate',()=>{
 const events=detect(south).events
 const partial=south.slice(events[0].segment+20,events[2].segment-20)
 assert.equal(sum(partial).totalRub,300)
})
test('out-of-order trace, unknown source, incomplete negative proof',()=>{
 assert.equal(sum(south,{parts:[{}]}).totalRub,null)
 assert.equal(sum(line('02-fast'),{free:true,complete:false}).totalRub,null)
 assert.equal(sum(south,{trace:[{}]}).totalRub,null)
})
