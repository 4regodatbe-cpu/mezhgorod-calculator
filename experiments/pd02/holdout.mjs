import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {quote} from './engine.mjs'
import {signature} from './geometry.mjs'
import {calculateLegTolls} from '../../lib/v3-calculation/route-leg-pricing.ts'
import {validateTollEdges,getPrivateTollTraceChunks} from '../../lib/toll-validator.ts'
import {tollsForApi} from '../../lib/v2-calculation/free-route-selection.ts'
process.chdir(new URL('.',import.meta.url).pathname)
const root='../nationwide-tolls/source-snapshots/systemic-road-audit-2026-10-15/runs/'
const results=[]
for(const name of fs.readFileSync('holdout.txt','utf8').trim().split('\n')){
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
 const evidence={sha:signature(line),departureAt,trace,complete:v.complete===true,mixedWithin12h:true}
 const q=quote({line,category:1,payment:'base',departureAt,evidence})
 const row={name,file,departureAt,sha:evidence.sha,misses,complete:v.complete,legacy:t.amount,status:t.pricingStatus,after:q.status,rub:q.totalRub,known:q.knownRub,issues:q.issues,products:q.items.map(x=>x.key)}
 console.log(name,misses,v.complete,t.amount,q.totalRub,q.issues)
 results.push(row)
 fs.writeFileSync('checks/holdout.json',JSON.stringify(results,null,1))
}
