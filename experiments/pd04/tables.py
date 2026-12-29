"""Offline compilation after document review. Keep the last accepted edition on failure."""
from pathlib import Path
import json,re,hashlib,subprocess,sys
d=Path(__file__).parent
n=d/'../nationwide-tolls/source-snapshots'
read=lambda f:json.loads(f.read_text())
sources=[
 ('f35/o11un3sydg6rfcz79vk7oagdyblahiid','4e41ea1a37177b3ef0f6519b18fc3c04eee42dee36c8a73d028c0ecfa554cdbe','2027-01-01',3),
 ('c63/98nzhf79f9p1cn09e41xbk9a6l297ey1','fc87338069f5c411032a8e6bebeb6e8d03142ff08886bfacd58252623d8d2b33','2027-01-11',5)]
head=[]
for p in [n/'2026-04-24-15-58-category1.json',d/'../../data/tolls/m11/2026-11-02-15-58-category1-no-transponder.json']:
 t=read(p)
 head.append(dict(start=t['effectiveFrom'][:10],special=t['holidayProfileOverrides2026'],rows={a+'>'+b:[row[k] for k in ['night','monThu','fri','sat','sun']] for a,m in t['tariffs'].items() for b,row in m.items() if row}))
names=dict(zip(['Москва','Шереметьево-2','Шереметьево-1','Зеленоград','ЦКАД','ММК (А107)','Солнечногорск'],['moscow','sheremetyevo2','sheremetyevo1','zelenograd','tskad','mmk_a107','solnechnogorsk']))
for path,sha,start,width in sources:
 file=Path(sys.argv[1])/(path[:3]+'.pdf')
 if hashlib.sha256(file.read_bytes()).hexdigest()!=sha:raise ValueError('review new PDF')
 text=subprocess.check_output(['pdftotext','-layout',file,'-']).decode()
 rows={}
 for line in text.splitlines():
  parts=re.split('  +',line.strip())
  if len(parts)!=width+1 or ' - ' not in parts[0]:continue
  a,b=parts[0].split(' - ')
  if a not in names or b not in names:continue
  key=names[a]+'>'+names[b]
  if key in rows:break
  rows[key]=[int(x.replace(' ','')) for x in parts[1:]]
 special={'2027-'+day:profile for profile,days in [('fri','11-03 12-30'),('sat','02-21 02-22 03-07 05-02 05-09 06-13 11-04 11-05 12-31'),('sun','02-23 03-08 05-03 05-10 06-14')] for day in days.split()}
 if len(rows)!=42:raise ValueError((len(rows),set(head[0]['rows'])-set(rows)))
 head.append(dict(start=start,rows=rows,special=special if width==5 else {},url='https://m11-neva.ru/upload/iblock/'+path+'.pdf',sha=sha))
for edition in head:
 if set(edition['rows'])!={a+'>'+b for a in names.values() for b in names.values() if a!=b} or any(v<=0 for row in edition['rows'].values() for v in row):raise ValueError('matrix')
c=read(n/'ckad-2026-03-02-category1-direct-pair-matrix.json')
data=dict(head=head,ckad=c['directFareRub'],points=c['nodes'],vyazemy=c['separateProduct']['rub'],zone=read(n/'zsd/2026-10-15-zone1/zone1-readiness.json')['category1Zone1Rub'])
target=d/'rates.json'
tmp=target.with_suffix('.tmp')
tmp.write_text(json.dumps(data,ensure_ascii=False,indent=1))
tmp.replace(target)
