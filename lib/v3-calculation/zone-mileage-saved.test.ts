import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {zoneMileage} from './zone-mileage.ts';import {crimeaLandMileage} from './crimea-land-mode.ts';import {splitRouteByTerritory} from '../special-territory-geometry.ts';import {SPECIAL_TERRITORY_BOUNDARIES as zones} from '../special-territory-boundaries.ts';
for(const name of ['yalta-moscow','moscow-yalta','yalta-anapa','anapa-yalta','yalta-rostov','rostov-yalta','donetsk-volnovakha'])test(`historical provider geometry ${name}`,()=>{
 const captures=JSON.parse(gunzipSync(readFileSync(`experiments/crimea-routing-2026-11-02/${name}.providers.json.gz`)).toString());
 const entry=captures.find((x:{body?:{routes?:{geometry?:{coordinates?:unknown[]}}[]}})=>x.body?.routes?.[0]?.geometry?.coordinates?.length);
 assert.ok(entry,'saved OSRM geometry');const r=entry.body.routes[0],distance=r.distance/1000;
 const split=splitRouteByTerritory({coordinates:r.geometry.coordinates,routedDistanceMeters:r.distance,routedDurationSeconds:r.duration,zones});const z=zoneMileage(split,distance);assert.equal(z.status,'verified');
 if(z.status==='verified'){
  assert.ok(Math.abs(z.ordinaryKm+z.crimeaKm+z.specialKm-distance)<1e-7);
  if(z.crimeaKm>0&&z.specialKm>0){const old=crimeaLandMileage(split,distance);for(const k of ['ordinaryKm','crimeaKm','specialKm'] as const)assert.ok(Math.abs(z[k]-old[k])<1e-7)}
 }
});
test('historical Krasnodar–Moscow OSRM geometry avoids false Crimea block',()=>{
 const capture=JSON.parse(gunzipSync(readFileSync('experiments/routing-reliability/2026-10-29/krasnodar-moscow-current.json.gz')).toString());
 const osrm=capture.calls.find((c:{url:string;status:number})=>c.url.startsWith('https://router.project-osrm.org/route/')&&c.status===200);assert.ok(osrm);
 const route=JSON.parse(osrm.text).routes[0],distance=route.distance/1000;
 const split=splitRouteByTerritory({coordinates:route.geometry.coordinates,routedDistanceMeters:route.distance,routedDurationSeconds:route.duration,zones});
 const z=zoneMileage(split,distance);assert.equal(z.status,'verified');if(z.status==='verified'){assert.equal(z.crimeaKm,0);assert.ok(Math.abs(z.ordinaryKm+z.specialKm-distance)<1e-7)}
});
