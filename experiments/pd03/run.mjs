import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {quote as baseline} from '../pd02/engine.mjs'
import {quote} from './module/index.mjs'
import {signature} from '../pd02/geometry.mjs'
import {calculateLegTolls} from '../../lib/v3-calculation/route-leg-pricing.ts'
import {validateTollEdges,getPrivateTollTraceChunks} from '../../lib/toll-validator.ts'
import {tollsForApi} from '../../lib/v2-calculation/free-route-selection.ts'
process.chdir(new URL('.',import.meta.url).pathname)
const root='../nationwide-tolls/source-snapshots/systemic-road-audit-2026-10-15/runs/'
const results=[]
const hold=process.argv.includes('--hold')
for(const {name,sha} of JSON.parse(fs.readFileSync(hold?'../pd02/checks/holdout.json':'sample.json'))) {
 const path=root+name+'/'
 const file=fs.readdirSync(path).find(x=>x.endsWith('-capture.json.gz'))
 const {record,calls,departureAt}=JSON.parse(gunzipSync(fs.readFileSync(path+file)))
 const r=record.route,line=r.coordinates
 let misses=0
 global.fetch=async (url,init={})=>{
  const c=calls.find(y=>y.url===String(url)&&(y.body||'')===(init.body||''))
  if(!c){misses++;throw Error('offline miss')}
  return new Response(c.text,{status:c.status,headers:{'content-type':c.contentType}})
 }
 const v=await validateTollEdges(line)
 const old=await calculateLegTolls({routeGeometry:line,routeSeconds:r.seconds,departureAt,selectedFastProvider:record.provider,selectedFastRoute:r,valhallaEvidence:record.provider.startsWith('Valhalla')?r:null,confirmedFreeRoute:null,diagnosticFastValidation:v})
 const t=tollsForApi(old.tolls,old.fastValidation)
 const trace=getPrivateTollTraceChunks(v,line)?.flat()
 const evidence={sha:signature(line),departureAt,trace,complete:v.complete===true,mixedWithin12h:true,free:v.complete===true&&trace?.every(x=>x.toll===false)}
 const input={line,category:1,payment:'base',departureAt,evidence}
 const previous=baseline(input)
 const q=quote(input)
 if(misses||!v.complete)throw Error('offline evidence missing')
 if(sha!==evidence.sha)throw Error(name);const row={pd02:previous.totalRub,booths:trace?.filter(e=>['toll_gantry','toll_booth'].includes(e.end_node.type)).map(e=>e.end_node.node_id),tolled:trace?.some(e=>e.toll),name,file,departureAt,sha:evidence.sha,misses,complete:v.complete,legacy:t.amount,status:t.pricingStatus,after:q.status,rub:q.totalRub,known:q.knownRub,issues:q.issues,products:q.items.map(x=>x.key)}
 console.log(name,misses,v.complete,t.amount,q.totalRub,q.issues)
 results.push(row)
 fs.writeFileSync(hold?'hold.json':'after.json',JSON.stringify(results,null,1))
}
