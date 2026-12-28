import { CRIMEA_RING, inCrimea } from '../crimea-geography.ts';
import { routeFractionInRing, type GeoPoint, type TerritorySplit } from '../special-territory-geometry.ts';

export type ZoneMileage = {status:'verified';ordinaryKm:number;crimeaKm:number;specialKm:number}
 | {status:'unknown';ordinaryKm:null;crimeaKm:null;specialKm:null};
const unknown = ():ZoneMileage => ({status:'unknown',ordinaryKm:null,crimeaKm:null,specialKm:null});
// A route running along a zone boundary cannot be classified unambiguously.
function overlapsBoundary(points:GeoPoint[]):boolean {
 const eps=1e-10;
 for(let i=1;i<points.length;i++)for(let j=0;j<CRIMEA_RING.length;j++){
  const a=points[i-1],b=points[i],c=CRIMEA_RING[j],d=CRIMEA_RING[(j+1)%CRIMEA_RING.length];
  const rx=b[0]-a[0],ry=b[1]-a[1],sx=d[0]-c[0],sy=d[1]-c[1],len=rx*rx+ry*ry;
  if(len<=eps*eps||Math.abs(rx*sy-ry*sx)>eps||Math.abs((c[0]-a[0])*ry-(c[1]-a[1])*rx)>eps)continue;
  const t0=((c[0]-a[0])*rx+(c[1]-a[1])*ry)/len,t1=((d[0]-a[0])*rx+(d[1]-a[1])*ry)/len;
  if(Math.min(1,Math.max(t0,t1))-Math.max(0,Math.min(t0,t1))>eps)return true;
 }
 return false;
}
// Same precedence as crimeaLandMileage: overlapping area is Crimea, not special.
// This optional result is isolated: an unverified split must not break V3 pricing.
export function zoneMileage(split:TerritorySplit|undefined,routeKm:number):ZoneMileage {
 try {
  if(!split||split.verified!==true||!Number.isFinite(routeKm)||routeKm<=0||!Number.isFinite(split.ordinaryKm)||!Number.isFinite(split.specialKm)||split.ordinaryKm<0||split.specialKm<0||Math.abs(split.ordinaryKm+split.specialKm-routeKm)>Math.max(1e-7,routeKm*1e-9)||!Array.isArray(split.pieces)||split.pieces.length===0)return unknown();
  let total=0,ordinary=0,crimea=0,special=0;
  for(const piece of split.pieces){
   if(!Number.isFinite(piece.meters)||piece.meters<=0||!Array.isArray(piece.coordinates)||piece.coordinates.length<2||!piece.coordinates.every(p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90)||!piece.coordinates.some((p,i)=>i>0&&(p[0]!==piece.coordinates[i-1][0]||p[1]!==piece.coordinates[i-1][1]))||!(piece.territory===null||['dnr','lnr','zaporizhzhia','kherson'].includes(piece.territory))||overlapsBoundary(piece.coordinates))return unknown();
   const fraction=routeFractionInRing(piece.coordinates,CRIMEA_RING,inCrimea);
   if(!Number.isFinite(fraction)||fraction<0||fraction>1)return unknown();
   const c=piece.meters*fraction,other=piece.meters-c;total+=piece.meters;crimea+=c;if(piece.territory)special+=other;else ordinary+=other;
  }
  if(!(total>0)||Math.abs(ordinary+crimea+special-total)>total*1e-12)return unknown();
  const km=[ordinary,crimea,special].map(n=>n===0?0:routeKm*(n/total));
  const sum=km[0]+km[1]+km[2],largest=km.indexOf(Math.max(...km));
  if(Math.abs(sum-routeKm)>Math.max(1e-9,routeKm*1e-12))return unknown();
  km[largest]+=routeKm-sum;
  if(!km.every(n=>Number.isFinite(n)&&n>=0))return unknown();
  return {status:'verified',ordinaryKm:km[0],crimeaKm:km[1],specialKm:km[2]};
 } catch {return unknown()}
}
