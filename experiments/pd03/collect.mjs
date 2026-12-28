import {validateTollEdges,getPrivateTollTraceChunks} from '../../lib/toll-validator.ts'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
process.chdir(new URL('.',import.meta.url).pathname)
for(const key of process.argv.slice(2)){
 const file='traces/'+key+'.json.gz'
 if(fs.existsSync(file))continue
 const line=JSON.parse(fs.readFileSync('../pd02/pd01/geo/'+key+'.geojson')).geometry.coordinates
 const v=await validateTollEdges(line)
 console.log(key,v.status,v.complete,v.checkedEdgeCount,v.roadNames?.slice(0,4))
 if(v.complete)fs.writeFileSync(file,gzipSync(JSON.stringify({sha:createHash('sha256').update(JSON.stringify(line)).digest('hex'),status:v.status,edges:getPrivateTollTraceChunks(v,line)})))
 await new Promise(r=>setTimeout(r,1500))
}
