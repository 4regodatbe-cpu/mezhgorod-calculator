// Offline staging gate. Never replaces the running product.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import current from './tariffs.json' with {type:'json'}
const path=process.argv[2]
const data=path?JSON.parse(fs.readFileSync(path)):current
const validDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&new Date(d+'T00:00Z').toISOString().slice(0,10)===d
assert(validDate(data.from)&&validDate(data.calendarThrough)&&data.from<=data.calendarThrough)
assert(!data.until||validDate(data.until)&&data.until>data.from)
assert.equal(data.payment,'base');assert.equal(data.category,1)
assert(data.revision&&data.special.every(v=>validDate(v)&&v<=data.calendarThrough))
assert.equal(new Set(data.special).size,data.special.length)
for(const i of [0,2]){
 assert(new URL(data.sources[i]).protocol==='https:')
 assert(/^[a-f0-9]{64}$/.test(data.sources[i+1]))
 if(path){
  const file=process.argv[3+i/2]
  assert(file&&createHash('sha256').update(fs.readFileSync(file)).digest('hex')===data.sources[i+1])
 }
}
let changes=0
for(const table of ['m4','a289']){
 assert.deepEqual(Object.keys(data[table]).sort(),Object.keys(current[table]).sort())
 for(const [k,v] of Object.entries(data[table])){
  const amounts=table==='m4'?v:[v]
  assert(Array.isArray(amounts)&&amounts.length===(table==='m4'?2:1)&&amounts.every(n=>Number.isSafeInteger(n)&&n>0))
  if(JSON.stringify(v)!==JSON.stringify(current[table][k])){console.log(table,k,current[table][k],v);changes++}
 }
}
if(changes)assert(data.revision!==current.revision&&data.from>=current.from)
console.log('schema OK',data.revision,changes,'price changes. Approval of source, dates and route tests still required.')
