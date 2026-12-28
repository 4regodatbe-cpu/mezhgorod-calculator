import {detect} from './geometry.mjs'
import fs from 'node:fs'
process.chdir(new URL('.',import.meta.url).pathname)
for(const name of fs.readdirSync('pd01/geo')){
 const line=JSON.parse(fs.readFileSync('pd01/geo/'+name)).geometry.coordinates
 const {events,issues}=detect(line)
 if(issues.length||events.length||/paid/.test(name))console.log(name.split('.')[0],events.map(e=>e.k+(e.through===false?'?':'')).join(','),issues.join(','))
}
