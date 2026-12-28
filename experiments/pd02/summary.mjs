import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
process.chdir(new URL('.',import.meta.url).pathname)
const read=p=>JSON.parse(readFileSync('checks/'+p+'.json'))
const main=read('comparison'),blind=read('holdout')
assert.equal(main.length,70);assert.equal(blind.length,12)
assert(blind.every(x=>x.misses===0&&x.complete))
assert(blind.every(x=>!main.some(y=>y.sha===x.sha)))
const rows=main.concat(blind.map(x=>({...x,id:x.name,before:x.status,oldRub:x.legacy})))
const totals=rs=>({count:rs.length,lines:new Set(rs.map(x=>x.sha)).size,oldNumeric:rs.filter(x=>x.oldRub!=null).length,newNumeric:rs.filter(x=>x.rub!=null).length,paired:rs.filter(x=>x.rub!=null&&x.oldRub!=null).length,match:rs.filter(x=>x.rub!=null&&x.rub===x.oldRub).length})
const paired=rows.filter(x=>x.oldRub!=null&&x.rub!=null)
const summary={fast:totals(main.filter(x=>x.id.endsWith('-fast'))),main:totals(main),holdout:totals(blind.map(x=>({...x,oldRub:x.legacy}))),all:totals(rows),comparable:totals(rows.filter(x=>!/-avoid2$|-via$/.test(x.id))),maeVsLegacy:paired.reduce((s,x)=>s+Math.abs(x.oldRub-x.rub),0)/paired.length}
for(const x of rows){
 assert.equal(x.rub===null,['unknown','partial'].includes(x.after))
 assert(x.rub!==0||x.after==='free')
}
console.log(summary)
writeFileSync('checks/summary.json',JSON.stringify(summary,null,1))
writeFileSync('checks/results.csv','\ufeffID;V3_status;V3_RUB;PD02_status;PD02_RUB;known_RUB;absolute_delta;reason;geometry_sha256\r\n'+rows.map(x=>[x.id,x.before,x.oldRub??'',x.after,x.rub??'',x.known??'',x.rub!=null&&x.oldRub!=null?Math.abs(x.oldRub-x.rub):'',x.issues.join(','),x.sha].join(';')).join('\r\n')+'\r\n')
