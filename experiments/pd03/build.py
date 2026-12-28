import json,pathlib
d=pathlib.Path(__file__).parent
read=lambda p:json.loads((d/p).read_text())
r=read('../pd02/tariffs.json')
r['fixed']={'m1-46':[230,230],**{'m3-'+k:v for k,v in read('../nationwide-tolls/source-snapshots/m3-tolyatti-uploaded-pdf-verified-2026-10-14.json')['m3']['pvpRates'].items()}}
r['revision']='PD03.1'
r['fixedFrom']={'m1':'2026-10-01','m3':'2026-03-02'}
r['m11']={x['from']+'>'+x['to']+'@'+x['profile']:x['rub'] for x in read('../nationwide-tolls/TARIFF_SELECTION_REGISTER.json')['selected'] if x['road']=='m11-58-679'}
r['m11Calendar']=read('../nationwide-tolls/source-snapshots/m11/order274-calendar-2026-verified.json')['friSunDates2026']
r['future']={'year':2027,'statutory':['01-%02d'%i for i in range(1,9)]+['02-23','03-08','05-01','05-09','06-12','11-04'],'order58':['02-22','03-07'],'order274':['02-22'],'transfers':{'01-02':'11-05','01-03':'12-31','02-20':'02-22'},'observed':['05-03','05-10','06-14'],'decree':'1187 2026-09-17','enabled':False}
(d/'module/tariffs.json').write_text(json.dumps(r,indent=1))
a=read('sample-nodes.json')['elements']+read('nodes.json')['elements']
g={n['id']:[n['lon'],n['lat']] for n in a}
nodes={n['id']:'truck' for n in a if n.get('tags',{}).get('network')=='Платон' and n['tags'].get('toll:hgv_articulated')=='yes'}
for n in a:
 if n.get('tags',{}).get('name') in ['ПВП 136 км','ПВП 168 км','ПВП 86км','ПВП 46 км']:nodes[n['id']]=('m1-' if n['id']==361416763 else 'm3-')+n['tags']['name'].split()[1].replace('км','')
nodes.update({2492861243:'p679',4348128722:'p444',4348128721:'p444',3183012434:'p258',5286254520:'p258',7171624764:'head',13020687195:'rvp64',933975069:'pvp6'})
(d/'module/anchors.json').write_text(json.dumps({i:[k,*g[i]] for i,k in nodes.items()},indent=1))
m=read('../nationwide-tolls/source-snapshots/m12-order302-2026-10-08-category1-direct-pair-matrix.json')
r['m12']={k:m[k] for k in ['pointOrder','directRowsByOrigin','effectiveFrom']}
z=read('../nationwide-tolls/source-snapshots/zsd/2026-10-15-zone1/zone1-readiness.json')
r['zsd1']=z['category1Zone1Rub']
(d/'module/tariffs.json').write_text(json.dumps(r,indent=1))
frames=read('../../data/tolls/m12-rvp-evidence-2026-09-30.json')
km={i:h['rvpKm'] for h in frames['anchors'] for i in h['osmIds']}
(d/'module/networks.json').write_text(json.dumps(dict(km=km,excluded=frames['excludedPhysicalEvents'][0]['osmIds'],sections=[s['rvpKm'] for s in read('../../data/tolls/m12-2026-03-02-category1.json')['sections']],zoneWays=[int(x['id']) for x in z['ways']],zoneGates={h['gate']['id']:int(h['wayId']) for h in z['gates']}),indent=1))
a+=read('module/checks/gantries.json')['elements']
for p in d.glob('extra*.json'):a+=read(p.name)['elements']
for n in a:
 if n.get('tags',{}).get('network')=='Платон' and n['tags'].get('toll:hgv_articulated')=='yes':nodes[n['id']]='truck'
 g[n['id']]=[n['lon'],n['lat']]
nodes.update({7014845616:'p679',2492861246:'p679',7171625012:'head'})
(d/'module/anchors.json').write_text(json.dumps({i:[k,*g[i]] for i,k in nodes.items()},indent=1))
head=read('../../data/tolls/m11/2026-11-02-15-58-category1-no-transponder.json')
r['head']={'from':head['effectiveFrom'],'north':head['tariffs']['moscow']['solnechnogorsk'],'south':head['tariffs']['solnechnogorsk']['moscow']}
r['tail']=read('../nationwide-tolls/source-snapshots/m11/2026-09-04-679-684-category1.json')['fares']['pulkovo_access_plus_mainline']
(d/'module/tariffs.json').write_text(json.dumps(r,indent=1))

net=read('module/networks.json')
net['coords']={i:h['center'] for h in frames['anchors'] for i in h['osmIds']}
net['zoneCoords']={h['gate']['id']:[h['gate']['lon'],h['gate']['lat']] for h in z['gates']}
net['plazas']={'dzok-46':[6761599487,10979205243],'a289':[12787972033,13022464436,13022464435,12439881648,12787971946,12439892927,12806246303,9516280711]}
net['service']=[354106209]
(d/'module/networks.json').write_text(json.dumps(net,indent=1))
