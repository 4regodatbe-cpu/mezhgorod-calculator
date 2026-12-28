import {readFileSync,writeFileSync,renameSync,existsSync,mkdirSync} from 'node:fs'
import {createHash,randomUUID} from 'node:crypto'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import base from './tariffs.json' with {type:'json'}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const sources=[
 ['https://avtodor-tr.ru/road/tariffs/',null],
 ['https://whsd.ru/tarifyi-na-proezd/',null],
 ['https://m11-neva.ru/',null],
 [base.sources[0],base.sources[1]],
 ['https://avtodor-tr.ru/upload/iblock/b40/0dbxelqoqelj4yx3ey7yfieo3odimmkn.pdf','6b52ca130ee7e8a7948c2b39982c00d82174e4e45ec5dcd3983355238c403b91']]
export async function inspect(get=fetch){
 return Promise.all(sources.map(async ([url,expected])=>{
  try{
   const res=await get(url,{signal:AbortSignal.timeout(12000)})
   if(!res.ok)throw Error('HTTP '+res.status)
   const bytes=Buffer.from(await res.arrayBuffer())
   if(bytes.length<1000||expected&&bytes.toString('ascii',0,5)!=='%PDF-')throw Error('content')
   const sha=hash(bytes)
   return {url,sha,state:sha===expected?'same':'review'}
  }catch(err){return {url,state:'unavailable',reason:err.message}}
 }))
}
function check(template,x){
 if(typeof template==='number'){
  if(!Number.isSafeInteger(x)||x<=0)throw Error('invalid price')
 }else if(template&&typeof template==='object'){
  if(!x||Object.keys(template).length!==Object.keys(x).length||Array.isArray(template)!==Array.isArray(x))throw Error('shape')
  for(const key of Object.keys(template))check(template[key],x[key])
 }else if(x!==template)throw Error('metadata or calendar')
}
function validate(x){
 if(!x?.revision||typeof x.revision!=='string'||!/^\d{4}-\d\d-\d\d$/.test(x.from)||new Date(x.from).toISOString().slice(0,10)!==x.from||x.from<base.from||x.from>x.calendarThrough)throw Error('version')
 check({...base,revision:x.revision,from:x.from},x)
 if(x.category!==1)throw Error('category')
}
export function active(dir,day){
 const path=join(dir,'history.json')
 const versions=existsSync(path)?JSON.parse(readFileSync(path)):[]
 for(const x of versions)validate(x)
 return [base,...versions].filter(x=>x.from<=day&&day<=x.calendarThrough).at(-1)??null
}
// Manual promotion only after independent verification. One local writer.
export function promote(dir,bytes,approvedSha){
 if(hash(bytes)!==approvedSha)throw Error('unapproved')
 const x=JSON.parse(bytes)
 validate(x)
 mkdirSync(dir,{recursive:true})
 const file=join(dir,'history.json'),tmp=file+'.'+randomUUID()
 const versions=existsSync(file)?JSON.parse(readFileSync(file)):[]
 for(const v of versions)validate(v)
 if(x.from<=(versions.at(-1)??base).from||[base,...versions].some(v=>v.revision===x.revision))throw Error('rollback or conflict')
 writeFileSync(tmp,JSON.stringify([...versions,x]),{flag:'wx',flush:true})
 renameSync(tmp,file)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=await inspect()
 console.log(JSON.stringify(report,null,1))
 if(report.some(x=>x.state!=='same'))process.exitCode=2
}
