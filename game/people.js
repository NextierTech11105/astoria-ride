// Riders: skinned human models (Microsoft Rocketbox, MIT license) with shared animation clips.
import * as THREE from "three";
import {GLTFLoader} from "three/addons/GLTFLoader.js";
import {clone as cloneSkinned} from "three/addons/SkeletonUtils.js";

const HIP=.894;                 // standing hip height the clips were recorded at
const ONCE=new Set(["walk","run"]);
export const WALK_SPEED=1.25,RUN_SPEED=3.4;

export async function loadCast(onProgress){
  const cast=await (await fetch("assets/cast.json")).json();
  const loader=new GLTFLoader(),models={},clips={};
  const total=cast.people.length+cast.clips.length;let done=0;
  const load=url=>new Promise((res,rej)=>loader.load(url,g=>{onProgress?.(++done/total);res(g);},undefined,rej));
  await Promise.all([
    ...cast.people.map(async n=>{
      const scene=(await load(`assets/people/${n}.glb`)).scene,mats=new Map();
      scene.traverse(o=>{
        if(!o.isMesh) return;
        o.frustumCulled=false;
        const src=o.material,hair=src.name==="opacity";
        let m=mats.get(src);
        if(!m){
          m=new THREE.MeshLambertMaterial({map:src.map,color:src.color,side:hair?THREE.DoubleSide:THREE.FrontSide,alphaTest:hair?.42:0});
          m.name=src.name;mats.set(src,m);
        }
        o.material=m;
      });
      const hip=scene.getObjectByName("Bip01");
      models[n]={scene,yOff:hip?hip.position.y-HIP:0,female:/^(f|bf)/.test(n)};
      if(Math.abs(models[n].yOff)>.2) models[n].yOff=0;
    }),
    ...cast.clips.map(async n=>{
      const clip=(await load(`assets/anim/${n}.glb`)).animations[0];
      clip.name=n;
      const root=clip.tracks.find(t=>t.name==="Bip01.position");
      if(root){const v=root.values,x0=v[0],z0=v[2];for(let i=0;i<v.length;i+=3){v[i]-=x0;v[i+2]-=z0;}}
      clips[n]=clip;
    })
  ]);
  return {models,clips,names:cast.people};
}

const blobGeo=new THREE.CircleGeometry(.4,14).rotateX(-Math.PI/2);
const blobMat=new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:.34,depthWrite:false});

export class Person{
  constructor(cast,name){
    const tpl=cast.models[name];
    this.cast=cast;this.name=name;this.female=tpl.female;
    this.root=new THREE.Group();
    this.model=cloneSkinned(tpl.scene);this.model.position.y=tpl.yOff;
    this.root.add(this.model);
    this.blob=new THREE.Mesh(blobGeo,blobMat);this.blob.position.y=.014;this.blob.renderOrder=1;this.root.add(this.blob);
    this.mixer=new THREE.AnimationMixer(this.model);
    this.actions={};this.clip=null;this.rest="idle";
    this.target=null;this.path=[];this.speed=WALK_SPEED;this.r=.3;
    this.head=this.model.getObjectByName("Bip01_Head");
  }
  get pos(){return this.root.position;}
  place(x,z,yaw=0){this.root.position.set(x,0,z);this.root.rotation.y=yaw;return this;}
  play(name,fade=.25){
    if(this.clip===name || !this.cast.clips[name]) return this;
    const a=this.actions[name]||(this.actions[name]=this.mixer.clipAction(this.cast.clips[name]));
    a.reset();a.setLoop(ONCE.has(name)?THREE.LoopRepeat:THREE.LoopPingPong,Infinity);
    a.time=Math.random()*a.getClip().duration*.9;
    a.setEffectiveWeight(1).fadeIn(fade).play();
    if(this.action) this.action.fadeOut(fade);
    this.action=a;this.clip=name;
    this.blob.visible=name!=="sit";
    return this;
  }
  // Walk through a list of points, then go back to the resting clip.
  go(points,speed=WALK_SPEED,then){
    this.path=points.map(p=>({x:p[0],z:p[1]}));this.speed=speed;this.then=then;
    this.play(speed>2.2?"run":"walk");
    return this;
  }
  stop(){this.path=[];this.play(this.rest);}
  get moving(){return this.path.length>0;}
  face(x,z,dt,rate=6){
    const want=Math.atan2(x-this.pos.x,z-this.pos.z);
    let d=want-this.root.rotation.y;d=Math.atan2(Math.sin(d),Math.cos(d));
    this.root.rotation.y+=d*Math.min(1,dt*rate);
  }
  update(dt){
    if(this.path.length){
      const t=this.path[0],dx=t.x-this.pos.x,dz=t.z-this.pos.z,d=Math.hypot(dx,dz),step=this.speed*dt;
      if(d<=step){this.pos.x=t.x;this.pos.z=t.z;this.path.shift();if(!this.path.length){this.play(this.rest);const f=this.then;this.then=null;f?.(this);}}
      else{this.pos.x+=dx/d*step;this.pos.z+=dz/d*step;this.face(t.x,t.z,dt,9);}
      if(this.action && ONCE.has(this.clip)) this.action.timeScale=this.speed/(this.clip==="run"?RUN_SPEED:WALK_SPEED);
    }
    this.mixer.update(dt);
  }
  dispose(){this.mixer.stopAllAction();this.root.removeFromParent();}
}
