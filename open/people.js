"use strict";
// The ride's own people (assets/people and assets/anim: Microsoft Rocketbox, MIT) skinned on the GPU,
// so a street full of them draws in a few calls. open/cop.glb is one more character in the same format.
// Every frame of every clip is baked into a texture of bone matrices; each person only picks a row.
const CLIPS={idle:[10,4],phone:[10,4],look:[10,4],talk:[10,3],walk:[45],run:[45],sit:[6,2]}; // [frames a second, seconds kept]
const LOOPS=new Set(["walk","run"]), STRIDE={walk:1.5,run:2.36}; // metres covered in one cycle, measured from the clips
const SKIN_HEAD=`
attribute vec4 skinIndex; attribute vec4 skinWeight; attribute vec3 anim; uniform highp sampler2D bones;
mat4 boneAt(float b,float f){ ivec2 p=ivec2(int(b+.5)*3,int(f+.5));
  vec4 x=texelFetch(bones,p,0),y=texelFetch(bones,p+ivec2(1,0),0),z=texelFetch(bones,p+ivec2(2,0),0);
  return mat4(x.x,y.x,z.x,0.,x.y,y.y,z.y,0.,x.z,y.z,z.z,0.,x.w,y.w,z.w,1.); }
mat4 poseAt(float f){ return boneAt(skinIndex.x,f)*skinWeight.x+boneAt(skinIndex.y,f)*skinWeight.y+boneAt(skinIndex.z,f)*skinWeight.z+boneAt(skinIndex.w,f)*skinWeight.w; }
`;
const SKIN_POSE="mat4 pose=poseAt(anim.x)*(1.-anim.z)+poseAt(anim.y)*anim.z;\n";
const UNDER_FEET=new THREE.Vector3(.95,1,.95);
class People{
  // lead is the character the player walks as; few keeps a phone to a smaller cast.
  constructor(parent,limit,lead,few){ this.parent=parent; this.limit=limit; this.lead=lead; this.few=few; this.kinds=new Map(); this.street=[]; this.ready=false; }
  async load(){
    const loader=new GLTFLoader(), get=url=>new Promise((ok,no)=>loader.load(url,ok,undefined,no));
    const list=(await (await fetch("assets/cast.json")).json()).people, names=Object.keys(CLIPS);
    const clips=await Promise.all(names.map(n=>get(`assets/anim/${n}.glb`)));
    this.clips={}; this.frames=0;
    names.forEach((n,i)=>{ const clip=clips[i].animations[0], [fps,keep]=CLIPS[n], seconds=Math.min(keep||clip.duration,clip.duration), count=Math.round(seconds*fps); this.clips[n]={clip,seconds,n:count,from:this.frames}; this.frames+=count; });
    const add=async(id,url)=>{ this.add(id,await get(url)); };
    // The lead and the officer first; the street fills in as the others arrive.
    await Promise.all([add(this.lead,`assets/people/${this.lead}.glb`),add("cop","open/cop.glb")]);
    this.ready=true;
    const rest=list.filter(n=>n!==this.lead).sort((a,b)=>hash(a.charCodeAt(0)*31+a.charCodeAt(a.length-1),7)-hash(b.charCodeAt(0)*31+b.charCodeAt(b.length-1),7));
    for(const n of this.few?rest.slice(0,7):rest) await add(n,`assets/people/${n}.glb`).then(()=>this.street.push(n)).catch(error=>console.warn("Character missing",n,error));
  }
  add(id,gltf){
    const max=id===this.lead?2:this.limit, parts=[];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o=>{ if(o.isSkinnedMesh) parts.push(o); });
    const bones=this.bake(gltf.scene,parts[0].skeleton);
    const anim=new THREE.InstancedBufferAttribute(new Float32Array(max*3),3), place=new THREE.InstancedBufferAttribute(new Float32Array(max*16),16);
    anim.setUsage(THREE.DynamicDrawUsage); place.setUsage(THREE.DynamicDrawUsage);
    const meshes=parts.map(part=>{
      const geometry=part.geometry.clone(), hair=part.material.name==="opacity"; geometry.setAttribute("anim",anim);
      const material=new THREE.MeshStandardMaterial({map:part.material.map,color:part.material.color,roughness:.84,alphaTest:hair ? .42 : 0,side:hair?THREE.DoubleSide:THREE.FrontSide});
      const shade=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});
      const teach=(m,key,normals)=>{ m.onBeforeCompile=s=>{ s.uniforms.bones={value:bones}; s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>"+SKIN_HEAD);
        s.vertexShader=normals?s.vertexShader.replace("#include <beginnormal_vertex>",SKIN_POSE+"vec3 objectNormal=mat3(pose)*normal;").replace("#include <begin_vertex>","vec3 transformed=(pose*vec4(position,1.)).xyz;")
          :s.vertexShader.replace("#include <begin_vertex>",SKIN_POSE+"vec3 transformed=(pose*vec4(position,1.)).xyz;"); }; m.customProgramCacheKey=()=>key; };
      teach(material,"people",true); teach(shade,"people-shade",false);
      const mesh=new THREE.InstancedMesh(geometry,material,max); mesh.instanceMatrix=place; mesh.customDepthMaterial=shade;
      mesh.frustumCulled=false; mesh.castShadow=mesh.receiveShadow=true; mesh.renderOrder=SOLID; mesh.count=0; this.parent.add(mesh); return mesh;
    });
    this.kinds.set(id,{meshes,anim,place,max,n:0});
  }
  bake(root,skeleton){
    const count=skeleton.bones.length, wide=count*3, out=new Float32Array(wide*this.frames*4), m=new THREE.Matrix4(), face=new THREE.Matrix4().makeRotationY(Math.PI);
    const hip=root.getObjectByName("Bip01"), feet=skeleton.bones.filter(b=>/Foot|Toe0/.test(b.name)), low=()=>Math.min(...feet.map(b=>b.matrixWorld.elements[13]));
    const standing=low(), mixer=new THREE.AnimationMixer(root);
    for(const [name,c] of Object.entries(this.clips)){
      const clip=new THREE.AnimationClip(name,c.clip.duration,c.clip.tracks.filter(t=>root.getObjectByName(t.name.split(".")[0]))), action=mixer.clipAction(clip); action.play();
      const pose=f=>{ mixer.setTime(c.seconds*f/c.n); if(hip) hip.position.z=0; root.updateMatrixWorld(true); };
      // Leg lengths differ, so each clip is raised or lowered until its lowest foot touches the ground.
      let floor=Infinity; for(let f=0;f<c.n;f+=2){ pose(f); floor=Math.min(floor,low()); }
      for(let f=0;f<c.n;f++){ pose(f); for(let j=0;j<count;j++){
        m.multiplyMatrices(skeleton.bones[j].matrixWorld,skeleton.boneInverses[j]); m.elements[13]+=standing-floor; m.premultiply(face);
        const e=m.elements, o=((c.from+f)*wide+j*3)*4; for(let r=0;r<3;r++) for(let k=0;k<4;k++) out[o+r*4+k]=e[k*4+r];
      } }
      action.stop(); mixer.uncacheClip(clip);
    }
    const t=new THREE.DataTexture(out,wide,this.frames,THREE.RGBAFormat,THREE.FloatType); t.needsUpdate=true; return t;
  }
  frame(name,phase){ const c=this.clips[name]; if(LOOPS.has(name)) return c.from+Math.floor((phase%1+1)%1*c.n)%c.n; const p=(phase%2+2)%2; return c.from+Math.min(c.n-1,Math.floor((p>1?2-p:p)*c.n)); }
  begin(){ for(const k of this.kinds.values()) k.n=0; }
  // phase counts cycles. b and w blend in a second clip. fall tips the body over, in radians.
  put(id,x,y,z,angle,a,phase,b=a,w=0,fall=0,scale=1){
    const k=this.kinds.get(id); if(!k || k.n>=k.max) return false;
    M4.compose(V.set(x,y+Math.abs(Math.sin(fall))*.14,z),Q.setFromEuler(E.set(fall,-angle,0,"YXZ")),ONE.set(scale,scale,scale)).toArray(k.place.array,k.n*16);
    herds.shade.add(x,y+.03,z,0,0xffffff,UNDER_FEET);
    k.anim.setXYZ(k.n++,this.frame(a,phase),this.frame(b,phase),w); return true;
  }
  end(){ for(const k of this.kinds.values()){ k.place.needsUpdate=k.anim.needsUpdate=true; for(const mesh of k.meshes){ mesh.count=k.n; mesh.visible=k.n>0; } } }
  pick(look){ return this.street.length?this.street[look%this.street.length]:null; }
}
