import test from 'node:test';
import assert from 'node:assert/strict';
import {zoneMileage} from './zone-mileage.ts';
import {splitRouteByTerritory} from '../special-territory-geometry.ts';
import {SPECIAL_TERRITORY_BOUNDARIES as zones} from '../special-territory-boundaries.ts';
const routes = [
 ['Краснодар → Москва', [[38.98,45.04],[37.62,55.75]]],
 ['Краснодар → Анапа', [[38.98,45.04],[37.32,44.9]]],
 ['Ялта → Краснодар', [[34.16,44.50],[38.98,45.04]]],
 ['Краснодар → Ялта', [[38.98,45.04],[34.16,44.50]]],
 ['Ялта → Москва', [[34.16,44.50],[37.62,55.75]]],
 ['Симферополь → Ялта', [[34.10,44.95],[34.16,44.50]]],
 ['Донецк → Ростов-на-Дону', [[37.8,48],[39.7,47.23]]],
] as const;
for(const [name,coordinates] of routes)test(`synthetic geometry ${name} and reverse`,()=>{
 const make=(p: readonly (readonly number[])[])=>{const s=splitRouteByTerritory({coordinates:p.map(x=>[x[0],x[1]]),routedDistanceMeters:500000,routedDurationSeconds:36000,zones});return zoneMileage(s,500)};
 const a=make(coordinates),b=make([...coordinates].reverse());assert.equal(a.status,'verified');assert.equal(b.status,'verified');if(a.status==='verified'&&b.status==='verified'){assert.ok(Math.abs(a.ordinaryKm+a.crimeaKm+a.specialKm-500)<1e-8);for(const k of ['ordinaryKm','crimeaKm','specialKm'] as const)assert.ok(Math.abs(a[k]-b[k])<1e-7)}
});
test('synthetic three zones and overlap do not double count',()=>{
 const coords:[[number,number],[number,number]]=[[34.1,44.8],[34.2,44.8]];
 const split={verified:true,ordinaryKm:200,specialKm:200,territoryKm:{dnr:0,lnr:0,zaporizhzhia:0,kherson:200},specialSeconds:0,territorySeconds:{dnr:0,lnr:0,zaporizhzhia:0,kherson:0},timeIsEstimated:true,pieces:[{territory:null,coordinates:[[38,48],[39,48]],meters:100},{territory:null,coordinates:coords,meters:100},{territory:'kherson',coordinates:coords,meters:100},{territory:'kherson',coordinates:[[36,47],[36.1,47]],meters:100}]} as const;
 const z=zoneMileage(split as unknown as Parameters<typeof zoneMileage>[0],400);assert.deepEqual(z,{status:'verified',ordinaryKm:100,crimeaKm:200,specialKm:100});
});
test('missing geometry or ambiguous boundary results unknown',()=>{
 assert.equal(zoneMileage(undefined,100).status,'unknown');
 const bad={verified:true,ordinaryKm:100,specialKm:0,pieces:[{territory:null,meters:100,coordinates:[[32.45,45.35],[33.6,44.35]]}]} as unknown as Parameters<typeof zoneMileage>[0];
 assert.equal(zoneMileage(bad,100).status,'unknown');
});
test('zero-length geometry is unknown even if reported length is positive',()=>{
 const bad={verified:true,ordinaryKm:100,specialKm:0,pieces:[{territory:null,meters:100,coordinates:[[38,48],[38,48]]}]} as unknown as Parameters<typeof zoneMileage>[0];
 assert.equal(zoneMileage(bad,100).status,'unknown');
});
test('each candidate geometry has its own zone mileage',()=>{
 const make=(coordinates:[number,number][])=>zoneMileage(splitRouteByTerritory({coordinates,routedDistanceMeters:100000,routedDurationSeconds:3600,zones}),100);
 const ordinary=make([[38.9,45],[38.8,45.1]]),crimea=make([[34.1,44.95],[34.16,44.5]]);
 assert.equal(ordinary.status,'verified');assert.equal(crimea.status,'verified');if(ordinary.status==='verified'&&crimea.status==='verified'){assert.equal(ordinary.crimeaKm,0);assert.equal(crimea.ordinaryKm,0);assert.equal(crimea.crimeaKm,100)}
});
