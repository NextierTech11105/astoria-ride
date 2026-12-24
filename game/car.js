// The N train: three connected cars, built from boxes, with sliding doors on the platform side (+X).
import * as THREE from "three";
import {Batch,adAtlas,stripMapTex,ledTex,AD_COLS,AD_ROWS} from "./gfx.js";

export const CAR={W:1.42,H:2.14,HL:9,PITCH:18.6,DOORS:[-6.6,-2.2,2.2,6.6],DW:.65,T:.07};
const {W,H,HL,PITCH,DOORS,DW,T}=CAR;
const SEG=[[-HL+.15,DOORS[0]-DW-.05],[DOORS[0]+DW+.05,DOORS[1]-DW-.05],[DOORS[1]+DW+.05,DOORS[2]-DW-.05],[DOORS[2]+DW+.05,DOORS[3]-DW-.05],[DOORS[3]+DW+.05,HL-.15]];

function leaf(B,M,s,z0,z1,meet){
  // One door leaf between z0 and z1 on side s. meet = z of the rubber edge.
  const xa=s*(W+.022),xb=s*(W+.052);
  B.box(M.steel,xa,xb,0,.95,z0,z1);
  B.box(M.steel,xa,xb,1.76,1.93,z0,z1);
  B.box(M.steel,xa,xb,.95,1.76,z0,z0+.07);
  B.box(M.steel,xa,xb,.95,1.76,z1-.07,z1);
  B.box(M.rubber,s*(W+.018),s*(W+.056),0,1.93,meet-.012,meet+.012);
  B.box(M.glass,s*(W+.03),s*(W+.04),.95,1.76,z0+.07,z1-.07);
}

function buildCar(M,ads,strip,led,{front,rear}){
  const group=new THREE.Group(),B=new Batch();
  const X1=W+T;
  B.box(M.floor,-X1,X1,-.08,0,-HL,HL,1.4);
  B.box(M.ceil,-X1,X1,H,H+.1,-HL,HL);
  B.box(M.ext,-X1,X1,H+.1,H+.24,-HL,HL,2);
  B.box(M.under,-1.28,1.28,-1.2,-.08,-HL+.25,HL-.25);
  for(const s of [-1,1]){
    const skin=(y0,y1,z0,z1)=>{B.box(M.wall,s*W,s*(W+.02),y0,y1,z0,z1,1.2);B.box(M.ext,s*(W+.02),s*X1,y0,y1,z0,z1,2);};
    skin(1.93,H+.1,-HL,HL);
    const edges=[-HL,...DOORS.flatMap(d=>[d-DW,d+DW]),HL];
    for(let i=0;i<edges.length;i+=2){
      const z0=edges[i],z1=edges[i+1],m=Math.min(.32,(z1-z0)*.22);
      skin(0,.95,z0,z1);skin(1.8,1.93,z0,z1);skin(.95,1.8,z0,z0+m);skin(.95,1.8,z1-m,z1);
      B.box(M.glass,s*(W+.03),s*(W+.04),.95,1.8,z0+m,z1-m);
      B.box(M.rubber,s*(W-.004),s*(W+.004),.93,.95,z0+m,z1-m);
    }
    // benches, partitions, poles, grab bars
    SEG.forEach(([z0,z1],i)=>{
      B.box(M.seat,s*.9,s*W,.4,.47,z0,z1);
      B.box(M.seat,s*(W-.07),s*W,.47,.93,z0,z1);
      B.box(M.dark,s*1.14,s*W,0,.4,z0,z1);
      for(let z=z0+.52;z<z1-.2;z+=.52) B.box(M.dark,s*.905,s*W,.471,.474,z-.006,z+.006);
      const ends=[i>0?z0:null,i<SEG.length-1?z1:null];
      for(const z of ends){
        if(z===null) continue;
        B.box(M.steel,s*.92,s*W,.47,1.42,z-.015,z+.015);
        B.rod(M.pole,.019,"y",0,H,s*.9,z);
      }
      B.rod(M.pole,.016,"z",z0,z1,s*.76,1.9);
      for(let z=z0+.4;z<z1;z+=1.1) B.rod(M.pole,.008,"y",1.9,H,s*.76,z,5);
    });
    // light strip and the air grille line
    B.box(M.light,s*.47,s*.63,H-.025,H+.001,-HL+.5,HL-.5);
    B.box(M.dark,s*.95,s*1.15,H-.012,H+.001,-HL+.5,HL-.5);
    // ad cards over the windows
    let k=s>0?0:3;
    for(const [z0,z1] of SEG){
      const n=Math.max(1,Math.floor((z1-z0)/.66));
      for(let j=0;j<n;j++){
        const z=z0+(z1-z0)*(j+.5)/n,i=k++%8,c=i%AD_COLS,rw=AD_ROWS-1-((i/AD_COLS)|0);
        B.quad(ads,.6,.3,s*(W-.13),2.0,z,-s*Math.PI/2,s*.5,[c/AD_COLS,rw/AD_ROWS,(c+1)/AD_COLS,(rw+1)/AD_ROWS]);
      }
    }
    for(const d of DOORS) B.quad(strip,1.24,.115,s*(W-.006),2.03,d,-s*Math.PI/2,0);
  }
  // left doors never open: fixed leaves
  for(const d of DOORS){leaf(B,M,-1,d-DW,d,d);leaf(B,M,-1,d,d+DW,d);}
  // exterior destination signs on the platform side
  for(const z of [-4.4,4.4]) B.quad(led,1.05,.13,X1+.006,1.865,z,Math.PI/2,0);
  // end walls
  for(const [e,open] of [[-1,!front],[1,!rear]]){
    const za=e*(HL-.1),zb=e*HL;
    B.box(M.wall,-X1,-.4,0,H+.1,za,zb,1.2);B.box(M.wall,.4,X1,0,H+.1,za,zb,1.2);B.box(M.wall,-.4,.4,1.95,H+.1,za,zb,1.2);
    B.box(M.steel,-.44,-.4,0,1.95,e*(HL-.12),zb);B.box(M.steel,.4,.44,0,1.95,e*(HL-.12),zb);
    if(!open){
      B.box(M.steel,-.4,.4,0,1.95,e*(HL-.07),e*(HL-.03));
      B.box(M.glass,-.22,.22,1.15,1.7,e*(HL-.09),e*(HL-.08));
      B.box(M.dark,-.22,.22,1.15,1.7,e*(HL-.05),e*(HL-.045));
    }
  }
  B.build(group);
  // sliding leaves on the platform side: A slides toward -Z, B toward +Z
  const doorA=new THREE.Group(),doorB=new THREE.Group();
  const BA=new Batch(),BB=new Batch();
  for(const d of DOORS){leaf(BA,M,1,d-DW,d,d);leaf(BB,M,1,d,d+DW,d);}
  for(const m of BA.build(doorA)) m.matrixAutoUpdate=false;
  for(const m of BB.build(doorB)) m.matrixAutoUpdate=false;
  group.add(doorA,doorB);
  // places for riders
  const seats=[],stands=[];
  for(const s of [-1,1]) for(const [z0,z1] of SEG){
    const n=Math.floor((z1-z0)/.56);
    for(let j=0;j<n;j++) seats.push({x:s*1.1,z:z0+(z1-z0)*(j+.5)/n,yaw:-s*Math.PI/2});
  }
  for(const d of DOORS){
    stands.push({x:-1.02,z:d-.34,yaw:Math.PI/2+.5},{x:-1.02,z:d+.34,yaw:Math.PI/2-.5});
    stands.push({x:1.04,z:d+.48,yaw:-Math.PI/2+.7});
  }
  return {group,doorA,doorB,seats,stands};
}

export function buildTrain(M,adList,stopNames){
  const group=new THREE.Group();
  const ads=new THREE.MeshLambertMaterial({map:adAtlas(adList)});
  const strip=new THREE.MeshBasicMaterial({map:stripMapTex(stopNames)});
  const led=new THREE.MeshBasicMaterial({map:ledTex("Coney Island")});
  const cars=[];
  for(let c=-1;c<=1;c++){
    const car=buildCar(M,ads,strip,led,{front:c===-1,rear:c===1});
    car.index=c;car.z=c*PITCH;car.group.position.z=car.z;
    group.add(car.group);cars.push(car);
  }
  // gangways between cars
  const B=new Batch();
  for(const c of [-1,0]){
    const z0=c*PITCH+HL-.02,z1=(c+1)*PITCH-HL+.02;
    B.box(M.floor,-.52,.52,-.08,0,z0,z1,1.4);
    B.box(M.rubber,-.56,-.5,0,2.02,z0,z1);B.box(M.rubber,.5,.56,0,2.02,z0,z1);
    B.box(M.rubber,-.56,.56,2.0,2.06,z0,z1);
  }
  B.build(group);
  const train={group,cars,open:0,
    setDoors(t){
      this.open=t;
      for(const c of cars){c.doorA.position.z=-.63*t;c.doorB.position.z=.63*t;}
    }};
  return train;
}

// How far from the centre line a person can stand at train coordinate z.
export function halfWidthAt(z){
  const c=Math.max(-1,Math.min(1,Math.round(z/PITCH))),lz=z-c*PITCH,a=Math.abs(lz);
  if(a>HL-.28) return .33;
  for(const d of DOORS) if(Math.abs(lz-d)<DW+.02) return 1.26;
  return .78;
}
export function doorNear(z,reach=DW-.12){
  const c=Math.max(-1,Math.min(1,Math.round(z/PITCH))),lz=z-c*PITCH;
  for(const d of DOORS) if(Math.abs(lz-d)<reach) return c*PITCH+d;
  return null;
}
export const TRAIN_END=PITCH*1.5-.45;
