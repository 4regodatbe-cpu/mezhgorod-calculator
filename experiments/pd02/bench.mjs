import fs from 'node:fs'
import {performance} from 'node:perf_hooks'
import {signature} from './geometry.mjs'
import {quote} from './engine.mjs'
import {gunzipSync} from 'node:zlib'
process.chdir(new URL('.',import.meta.url).pathname)
const keys=['01-fast','04-fast','14-fast','05-fast','06-fast','07-fast','06-avoid']
const rows=[]
for(const key of keys){
 const f=JSON.parse(fs.readFileSync('pd01/geo/'+key+'.geojson'))
 const line=f.geometry.coordinates,departureAt=f.properties.departure
 const file='checks/'+key+'.json.gz'
 const trace=fs.existsSync(file)?JSON.parse(gunzipSync(fs.readFileSync(file))).edges.flat():undefined
 const evidence={sha:signature(line),departureAt,complete:true,mixedWithin12h:true,trace}
 if(key==='06-avoid')evidence.windows=[JSON.parse(fs.readFileSync('checks/avoid-06-55.168.json'))]
 const x={line,category:1,payment:'base',departureAt,evidence}
 for(let i=0;i<4;i++)quote(x)
 global.gc()
 const start=process.memoryUsage(),cpu=process.cpuUsage()
 const times=[]
 let max=start.heapUsed,rss=start.rss
 for(let i=0;i<40;i++){
  const t=performance.now()
  quote(x)
  times.push(performance.now()-t)
  const m=process.memoryUsage()
  max=Math.max(max,m.heapUsed);rss=Math.max(rss,m.rss)
 }
 const elapsed=process.cpuUsage(cpu)
 times.sort((a,b)=>a-b)
 const round=n=>+n.toFixed(2)
 rows.push({key,points:line.length,msP50:round(times[19]),msP95:round(times[37]),msMax:round(times.at(-1)),cpuMsMean:round((elapsed.user+elapsed.system)/40000),heapDeltaMiB:round((max-start.heapUsed)/1048576),rssDeltaMiB:round((rss-start.rss)/1048576),processRSSMiB:round(rss/1048576)})
}
console.table(rows)
fs.writeFileSync('checks/bench.json',JSON.stringify({node:process.version,runs:40,rows},null,1))
