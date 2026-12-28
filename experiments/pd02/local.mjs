import {validateTollEdges,getPrivateTollTraceChunks} from '../../lib/toll-validator.ts'
import fs from 'node:fs'
process.chdir(new URL('.',import.meta.url).pathname)
for(const [id,y] of [['07',52.931],['06',52.931],['07',51.663],['70',51.663]]){
 const line=JSON.parse(fs.readFileSync('pd01/geo/'+id+'-fast.geojson')).geometry.coordinates.filter(p=>Math.abs(p[1]-y)<.05)
 const v=await validateTollEdges(line)
 const edges=getPrivateTollTraceChunks(v,line)?.flat()
 console.log(id,y,v.status,v.complete,edges?.filter(e=>e.end_node.type==='toll_booth').map(e=>e.end_node.node_id))
 if(v.complete)fs.writeFileSync('checks/'+id+'-'+y+'.json',JSON.stringify({line,edges}))
}
