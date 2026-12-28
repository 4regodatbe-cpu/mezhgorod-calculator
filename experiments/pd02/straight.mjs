import fs from 'node:fs'
import {distance} from './geometry.mjs'
process.chdir(new URL('.',import.meta.url).pathname)
const rows=[]
for(const id of ['06-avoid','60-avoid']){
 const p=JSON.parse(fs.readFileSync('pd01/geo/'+id+'.geojson')).geometry.coordinates
 for(let i=1;i<p.length;i++){
 const a=p[i-1],b=p[i],d=distance(a,b)
 if(d<=5000)continue
 const response=await fetch('https://router.project-osrm.org/route/v1/driving/'+a.join(',')+';'+b.join(',')+'?overview=full&steps=true&geometries=geojson')
 const road=(await response.json()).routes[0]
 rows.push({a,b,d,meters:road.distance,refs:road.legs[0].steps.map(x=>x.ref),path:road.geometry.coordinates})
 console.log(d,road.distance,rows.at(-1).refs)
 await new Promise(r=>setTimeout(r,1500))
 }}
fs.writeFileSync('checks/straight.json',JSON.stringify(rows))
