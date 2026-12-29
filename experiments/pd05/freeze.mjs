import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {signature} from '../pd03/module/geometry.mjs'
process.chdir(new URL('.',import.meta.url).pathname)
const seen=new Set(fs.readFileSync('../pd03/PD-03-results.csv','utf8').trim().split('\n').slice(1).map(l=>l.split(';')[1]))
const root='../nationwide-tolls/source-snapshots/systemic-road-audit-2026-10-15/runs/'
for(const x of JSON.parse(fs.readFileSync('../pd04/hold.json')))seen.add(x.sha)
const sample=[]
for(const key of ['single-m11','single-zsd','single-ckad','single-m12','single-m3','single-odintsovo','single-khabarovsk','pair-m11-ckad','pair-m4-a289','triple-m11-ckad','pair-m12-ckad','triple-m4-m11']){
 let n=0
 for(const name of fs.readdirSync(root).sort().filter(x=>x.startsWith(key))){
 const path=root+name+'/'
 const file=fs.readdirSync(path).find(x=>x.endsWith('-capture.json.gz'))
 if(!file)continue
 const {record}=JSON.parse(gunzipSync(fs.readFileSync(path+file)))
 const sha=signature(record.route.coordinates)
 if(seen.has(sha))continue
 seen.add(sha);sample.push({name,sha})
 if(++n===2)break
 }}
console.log(sample.length)
fs.writeFileSync('hold.json',JSON.stringify(sample,null,1))
