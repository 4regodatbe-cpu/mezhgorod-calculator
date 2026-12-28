"""Independent table controls. Row numbers are one-based in the frozen manifest."""
from pathlib import Path
import json,csv
d=Path(__file__).parent
read=lambda f:json.loads((d/f).read_text())
snap='../nationwide-tolls/source-snapshots/'
m4=read(snap+'m4-order58-2026-03-02-category1-verified.json')['cells']
m3=read(snap+'m3-tolyatti-uploaded-pdf-verified-2026-10-14.json')['m3']['pvpRates']
a=read(snap+'a289-category-columns-2026-10-13.json')['rows']
m12=read(snap+'m12-order302-2026-10-08-category1-direct-pair-matrix.json')
m1=read('../../data/tolls/2026-10-01-avtodor-other-roads-category1.json')['roads']['m1-33-66'][0]
def fare(s):
 if s=='46':return m1['allDays']['noTransponder']
 if s in ('86','136','168'):return m3[s][0]
 if '>' in s:
  u,v=s.split('>')
  if u in m12['pointOrder']:return m12['directRowsByOrigin'][u][m12['pointOrder'].index(v)]
  return next(x['categoryIRub'] for x in a if {x['from'],x['to']}=={u,v})
 return m4['m4-'+s]['monThu']
# Independent manual selection by OSM booth sequence, direction and physical limits.
south='1223 1184 1093'
mid=south+' 1046 911 803 636 620 545-b 545-a'
reverse=lambda s:' '.join(reversed(s.split()))
near='Maryanskaya>Varenikovskaya'
cases={1:'136 168',2:'136',3:'136 86',4:'136',7:'46',23:'ivanovskoe_p241>vladimir',24:'ivanovskoe_p241>murom',33:'Varenikovskaya>Maryanskaya dzok-46 '+mid,36:'71 133 228 322 339 416+m4-460 515 545-a 545-b 620 636 803 911 1046 1093 Slavyansk>Temryuk',37:'Varenikovskaya>Maryanskaya',38:near,39:'Maryanskaya>Temryuk',40:near,41:south,42:mid,43:reverse(south),44:reverse(mid)}
sample=read('sample.json')
controls=[]
for i,s in cases.items():
 row=sample[i-1]
 assert row['departureAt']=='2026-10-15T09:00:00+03:00'
 controls.append(dict(row=i,scope=s,expected=sum(map(fare,s.split()))))
rows=read('after.json')
assert len(rows)==len(set(x['sha'] for x in rows))==48
for c in controls:
 x=rows[c['row']-1]
 assert x['sha']==sample[c['row']-1]['sha']
 c.update(pd02=x['pd02'],pd03=x['rub'],nodes=x['booths'])
assert all(c['expected']==c['pd03'] for c in controls)
(d/'validation.json').write_text(json.dumps(controls,indent=1))
old={x['id']:x['rub'] for x in read('../pd02/checks/comparison.json')}
groups=[read('original.json'),read('hold.json'),rows]
seen={}
with (d/'PD-03-results.csv').open('w',encoding='utf-8-sig') as f:
 w=csv.writer(f,delimiter=';')
 w.writerow(['Маршрут','SHA256','Уникальная','ПД02','ПД03','Статус','Известно','Причина'])
 for group in groups:
  for x in group:
   prev=x.get('pd02',old.get(x.get('id')))
   key=x['sha']
   w.writerow([x.get('name',x.get('id')),key,int(key not in seen),prev,x['rub'],x['after'],x['known'],'|'.join(x['issues'])])
   if key in seen:assert seen[key]==(prev,x['rub'])
   seen[key]=(prev,x['rub'])
  print(len(seen),[sum(x[i]!=None for x in seen.values()) for i in [0,1]])
print('Control rows',len(controls),[sum(x[k]==x['expected'] for x in controls) for k in ['pd02','pd03']])
