import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {signature} from '../pd02/geometry.mjs'
process.chdir(new URL('.',import.meta.url).pathname)
const seen=new Set(['comparison','holdout'].flatMap(n=>JSON.parse(fs.readFileSync('../pd02/checks/'+n+'.json')).map(x=>x.sha)))
const root='../nationwide-tolls/source-snapshots/systemic-road-audit-2026-10-15/runs/'
const list=[]
for(const key of ['single-m3','single-odintsovo','single-khabarovsk','single-zsd','single-m11','single-m12','single-ckad','pair-m11-ckad','pair-m4-a289','single-a289','single-m4','max-chain-m12']){
 let count=0
 for(const name of fs.readdirSync(root).sort().filter(x=>x.startsWith(key))){
 const path=root+name+'/'
 const file=fs.readdirSync(path).find(x=>x.endsWith('-capture.json.gz'))
 if(!file)continue
 const {record,departureAt}=JSON.parse(gunzipSync(fs.readFileSync(path+file)))
 const line=record.route?.coordinates
 if(!line?.length||seen.has(signature(line)))continue
 seen.add(signature(line))
 list.push({name,sha:signature(line),departureAt})
 if(++count===4)break
 }}
fs.writeFileSync('sample.json',JSON.stringify(list,null,1))
console.log(list.length)
