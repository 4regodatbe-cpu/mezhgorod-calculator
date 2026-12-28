import {validateTollEdges,getPrivateTollTraceChunks} from '../../lib/toll-validator.ts'
import fs from 'node:fs'
process.chdir(new URL('.',import.meta.url).pathname)
for(const [id,y] of [['06',55.168],['60',55.168],['05',51.663]]){
 const line=JSON.parse(fs.readFileSync('pd01/geo/'+id+'-avoid.geojson')).geometry.coordinates.filter(p=>Math.abs(p[1]-y)<.05)
 const v=await validateTollEdges(line)
 const edges=getPrivateTollTraceChunks(v,line)?.flat()
 console.log(id,y,v.status,v.complete,edges?.filter(e=>e.end_node.type==='toll_booth').map(e=>e.end_node.node_id))
 if(v.complete)fs.writeFileSync('checks/avoid-'+id+'-'+y+'.json',JSON.stringify({line,edges}))
}
