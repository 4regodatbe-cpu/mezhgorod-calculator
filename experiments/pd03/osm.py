import gzip,json,pathlib,subprocess
d=pathlib.Path(__file__).parent
ids=set()
for folder in [d/'traces',d/'../pd02/checks']:
 for path in folder.glob('*.json.gz'):
  for part in json.load(gzip.open(path))['edges']:
   for x in part:
    if x['end_node']['type'].startswith('toll'):ids.add(x['end_node']['node_id'])
for f in [d/'sample-nodes.json',d/'nodes.json',d/'module/checks/gantries.json',*d.glob('extra*.json')]:
 ids.difference_update(x['id'] for x in json.load(open(f))['elements'])
if ids:
 f=d/('extra%s.json'%len(list(d.glob('extra*.json'))))
 raw=subprocess.check_output(['curl','-fsSL','--max-time','20','https://api.openstreetmap.org/api/0.6/nodes.json?nodes='+','.join(map(str,sorted(ids)))])
 for x in json.loads(raw)['elements']:print(x['id'],x.get('tags',{}).get('name'),x.get('tags',{}).get('network'))
 f.write_bytes(raw)
