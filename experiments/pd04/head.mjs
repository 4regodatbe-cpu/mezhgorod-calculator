import data from './rates.json' with {type:'json'}
const ms=3600000
// Returns a component only. Operator's clock is Moscow time at payment.
export function headFare(from,to,instant,editions=data.head){
 if(typeof instant!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(instant)||!Number.isFinite(Date.parse(instant))||new Date(instant.slice(0,10)+'T00:00Z').toISOString().slice(0,10)!==instant.slice(0,10))return null
 const t=Date.parse(instant),day=new Date(t+2*ms),date=day.toISOString().slice(0,10)
 const edition=editions.findLast(x=>x.start<=date)
 if(!edition||date>'2027-12-31'||new Date(t+3*ms).getUTCFullYear()>2027)return null
 const row=edition.rows[from+'>'+to]
 if(!row)return null
 const col=day.getUTCHours()<5?0:row.length===3?(date==='2027-01-10'?2:1):
 ['night','monThu','fri','sat','sun'].indexOf(edition.special[date]??['sun','monThu','monThu','monThu','monThu','fri','sat'][day.getUTCDay()])
 const rub=row[col]
 return Number.isSafeInteger(rub)&&rub>0?{rub,date,edition:edition.start,col}:null
}
export function stable(start,end,fn){
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<start||end-start>48*ms)return null
 const value=fn(new Date(start).toISOString())
 if(value==null||value!==fn(new Date(end).toISOString()))return null
 for(let t=(Math.floor(start/ms)+1)*ms;t<=end;t+=ms)if(value!==fn(new Date(t).toISOString()))return null
 return value
}
