import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {quote} from './module/index.mjs'
import {quote as old} from '../pd02/engine.mjs'
process.chdir(new URL('.',import.meta.url).pathname)
const cases=[]
for(const dir of ['traces','../pd02/checks']){
 for(const file of fs.readdirSync(dir).filter(x=>x.endsWith('.json.gz'))){
 const f=JSON.parse(fs.readFileSync('../pd02/pd01/geo/'+file.replace('.json.gz','.geojson')))
 const {sha,edges}=JSON.parse(gunzipSync(fs.readFileSync(dir+'/'+file)))
 const departureAt=f.properties.departure,trace=edges.flat()
 cases.push({line:f.geometry.coordinates,departureAt,category:1,payment:'base',evidence:{trace,sha,departureAt,complete:true,mixedWithin12h:true,free:trace.every(x=>!x.toll)}})
 }}
for(const run of [old,quote]){
 const times=[]
 for(let i=0;i<3;i++)for(const c of cases){const start=performance.now();run(c);if(i)times.push(performance.now()-start)}
 times.sort((a,b)=>a-b)
 console.log(run===old?'02':'03',cases.length,times[Math.floor(times.length/2)],times[Math.floor(times.length*.95)],process.resourceUsage().maxRSS)
}
