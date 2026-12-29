import {createHash} from 'node:crypto'
import {inspect} from '../pd03/module/update.mjs'
import data from './rates.json' with {type:'json'}
const urls=data.head.slice(2)
export async function inspectHead(get=fetch){
 const checked=await Promise.all(urls.map(async x=>{
  try{
   const r=await get(x.url,{signal:AbortSignal.timeout(18000)})
   if(!r.ok)throw Error('HTTP '+r.status)
   const sha=createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex')
   return [x.url,x.sha===sha?'same':'changed']
  }catch{return [x.url,'unavailable']}
 }))
 try{
  const r=await get('https://m11-neva.ru/documentation/',{signal:AbortSignal.timeout(15000)})
  if(!r.ok)throw Error()
  const html=await r.text()
  const found=[...html.matchAll(/href=["']([^"']+\.pdf)["'][^>]*>\s*<h2[^>]*>Приложение\s+(?:3|9)\s*[-–]\s*Действующие тарифы<\/h2>\s*<span[^>]*>([^<]+)/gi)]
  const versions=found.map(m=>new URL(m[1],'https://m11-neva.ru').href+' '+m[2].trim()).sort()
  const digest=createHash('sha256').update(versions.join('\n')).digest('hex')
  checked.push(['index',digest==='59eb9f79e8d65f6d4386d0ce48d701579de53bda22488f42bdae6a6f22d00376'?'same':'review',digest])
 }catch{checked.push(['index','unavailable'])}
 return checked
}
if(process.argv.includes('--online')){
 const [a,b]=await Promise.all([inspectHead(),inspect()])
 console.log(a,b.map(x=>[x.url,x.state]))
 if(a.some(x=>x[1]!=='same')||b.some(x=>x.state!=='same'))process.exitCode=2
}
