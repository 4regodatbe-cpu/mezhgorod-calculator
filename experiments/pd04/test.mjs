import {test} from 'node:test'
import assert from 'node:assert/strict'
import {headFare,calendar2027,quote,select} from './index.mjs'
import {stable} from './head.mjs'
import {inspectHead} from './check.mjs'
import rates from './rates.json' with {type:'json'}
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
const read=path=>JSON.parse(path.endsWith('.gz')?gunzipSync(readFileSync(new URL(path,import.meta.url))):readFileSync(new URL(path,import.meta.url)))
const price=(time,a='moscow',b='solnechnogorsk')=>headFare(a,b,'2027-'+time+'+03:00')?.rub
function example(id='67-fast',at='2027-01-03T08:00:00+03:00'){
 const line=read('../pd02/pd01/geo/'+id+'.geojson').geometry.coordinates
 const {sha,edges}=read((id==='67-fast'?'../pd03/traces/':'../pd02/checks/')+id+'.json.gz')
 return {category:1,payment:'base',line,departureAt:at,evidence:{complete:true,sha,departureAt:at,trace:edges.flat()}}
}
test('42 directed pairs per edition',()=>{
 for(const r of rates.head)assert.equal(Object.keys(r.rows).length,42)
})
test('new rates never apply early',()=>{
 assert.equal(headFare('moscow','solnechnogorsk','2026-12-29T12:00+03:00').rub,1130)
 assert.equal(headFare('moscow','solnechnogorsk','2027-01-01T00:59+03:00').edition,'2026-11-02')
 assert.equal(price('01-01T01:00'),850)
 assert.equal(price('01-01T06:00'),1500)
})
test('second change and Moscow clock',()=>{
 assert.equal(price('01-11T00:59'),1260)
 assert.equal(price('01-11T01:00'),900)
 assert.equal(price('01-11T06:00'),1200)
 assert.equal(headFare('moscow','solnechnogorsk','2027-01-10T22:00Z').rub,900)
})
test('reverse and TsKAD',()=>{
 assert.equal(price('01-10T12:00','solnechnogorsk','moscow'),1500)
 assert.equal(price('01-11T12:00','tskad'),300)
 assert.equal(price('01-15T12:00','solnechnogorsk','moscow'),1350)
})
test('operator exceptions independent of civil rest day',()=>{
 assert.equal(calendar2027('2027-02-20').rest,false)
 assert.equal(price('02-22T11:00'),1600)
 assert.equal(price('02-23T11:00'),1350)
 assert.equal(price('11-03T15:00'),1600)
 assert.equal(price('02-29T15:00'),undefined)
})
test('interval with internal rate change',()=>{
 const t=Date.parse('2027-01-11T00:00+03:00')
 assert.equal(stable(t,t+86400000,x=>headFare('moscow','solnechnogorsk',x)?.rub),null)
})
test('January head only, never entire route',()=>{
 const x=example();assert.equal(quote(x).status,'unknown')
 x.evidence.headExitAt='2027-01-03T16:00+03:00'
 const q=quote(x);assert.equal(q.knownRub,1500);assert.equal(q.totalRub,null)
 x.evidence.complete=false;assert.equal(quote(x).knownRub,null)
})
test('no charge for mere date or displaced trace',()=>{
 const x=example();x.evidence.headExitAt='2027-01-03T16:00+03:00'
 x.evidence.sha='invalid';assert.equal(quote(x).knownRub,null)
 assert.equal(quote(example('06-fast')).totalRub,null)
})
test('mixed service lane remains blocked',()=>{
 const x=example('07-fast','2026-12-28T19:59:49.513+03:00')
 const q=quote(x);assert.ok(q.issues.includes('service_lane:339'));assert.equal(q.totalRub,null)
})
test('failed update leaves accepted tables intact',async()=>{
 const before=JSON.stringify(rates)
 assert.ok((await inspectHead(async()=>{throw Error()})).every(x=>x[1]==='unavailable'))
 assert.equal(JSON.stringify(rates),before)
})
test('reversible selector',()=>{
 const x=example()
 assert.equal(select('shadow',x,()=>17).primary,17)
 assert.equal(select('v3',x,()=>19),19)
})
