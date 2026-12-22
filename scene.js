"use strict";

function streetScene(){
  const T=THREE, scene=new T.Scene(), eye=new T.PerspectiveCamera();
  const origin=mapboxgl.MercatorCoordinate.fromLngLat(route[0]);
  const unit=origin.meterInMercatorCoordinateUnits();
  const basis=new T.Matrix4().makeTranslation(origin.x,origin.y,0).scale(new T.Vector3(unit,-unit,unit));
  const local=p=>new T.Vector3((p.x-origin.x)/unit,(origin.y-p.y)/unit,p.z/unit);
  const track=d=>local(mapboxgl.MercatorCoordinate.fromLngLat(point(d)));
  const cube=new T.BoxGeometry(), drum=new T.CylinderGeometry(.5,.5,1,14).rotateX(Math.PI/2);
  const cap=new T.ConeGeometry(.5,1,14).rotateX(Math.PI/2);
  const steel=new T.MeshLambertMaterial(), luminous=new T.MeshBasicMaterial();
  let seed=731;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);

  function paint(w,h,draw){
    const canvas=document.createElement("canvas");
    canvas.width=w; canvas.height=h;
    const c=canvas.getContext("2d");
    function rect(color,x,y,width,height){
      c.fillStyle=color;
      c.fillRect(x,y,width,height);
    }
    function gradient(y,height,...colors){
      const g=c.createLinearGradient(0,y,0,y+height);
      colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
      return g;
    }
    draw(c,rect,gradient);
    const texture=new T.CanvasTexture(canvas);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=4;
    return texture;
  }

  function facade(base,glass){
    return paint(512,512,(c,rect,gradient)=>{
      rect(base,0,0,512,512);
      if(!glass && base!=="#756965"){
        for(let y=0;y<512;y+=4){
          for(let x=(y%8?-6:0);x<512;x+=12){
            rect(random()<.6?"#311b1544":"#f9dbac26",x,y,11,3);
          }
        }
      }
      for(let row=0;row<4;row++){
        const y=row*128;
        rect(gradient(y,22,"#180c0975","#21160900"),0,y,512,22);
        for(let col=0;col<4;col++){
          const x=col*128+(glass?5:29), width=glass?118:70;
          const lit=random()<.19;
          rect("#1b1714bb",x-6,y+14,width+12,93);
          rect(gradient(y+19,84,...(lit?["#ffcb79","#bd6836","#6e412f"]:["#7897ab","#3f5060","#151e2a"])),x,y+19,width,84);
          if(random()<.48) rect(lit?"#ffdfa099":"#cbc4ae66",x,y+19,width,random()*50);
          rect("#19252b",x+width/2-2,y+19,4,84);
          rect("#152029",x,y+57,width,5);
          rect("#10151c88",x-8,y+110,width+16,7);
          rect(glass?"#c7b191":"#cab398",x-10,y+104,width+20,6);
          if(!glass && random()<.22){
            rect("#25232788",x+1,y+91,37,29);
            rect("#a49e90",x-1,y+88,33,20);
            for(let k=0;k<6;k++) rect("#434847",x+2,y+90+k*2.6,24,1.5);
          }
        }
        if(!glass){
          rect("#1a1414",88,y+90,174,6);
          rect("#1c1818",88,y+56,174,3);
          for(let x=88;x<264;x+=10) rect("#211d1b",x,y+56,2,35);
          for(let i=0;i<13;i++) rect("#2d2422",96+i*9,y+91+i*10,29,3);
          c.strokeStyle="#211c1c"; c.lineWidth=4;
          c.beginPath(); c.moveTo(96,y+90); c.lineTo(213,y+219); c.stroke();
        }
      }
    });
  }

  // Batch the small steelwork, roof equipment and sleepers instead of a draw per part.
  function kit(){
    const batches=new Map();
    function part(x,y,z,w,l,h,color,angle=0,shape=cube){
      const matrix=new T.Matrix4().makeRotationZ(-angle);
      matrix.scale(new T.Vector3(w,l,h)).setPosition(x,y,z);
      if(!batches.has(shape)) batches.set(shape,[]);
      batches.get(shape).push([matrix,new T.Color(color)]);
    }
    function finish(){
      const group=new T.Group();
      for(const [shape,parts] of batches){
        const mesh=new T.InstancedMesh(shape,finishes.get(shape)||steel,parts.length);
        parts.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
        group.add(mesh);
      }
      return group;
    }
    return {part,finish};
  }
  const lamp=new T.BoxGeometry(), tiles=new T.BoxGeometry().rotateX(Math.PI/2);
  const tileMap=paint(512,512,(_,rect,gradient)=>{
    rect("#383a40",0,0,512,512);
    for(let i=0;i<32;i++) for(let j=0;j<16;j++) rect(random()<.2?"#c8c6b9":"#ece5d5",j*32,i*16,31,15);
    rect("#17334a",0,175,512,32);
    rect("#d6983a",0,182,512,8);
    rect(gradient(0,512,"#08111ff0","#09132504","#071022f5"),0,0,512,512);
  });
  const finishes=new Map([[lamp,luminous],[tiles,new T.MeshBasicMaterial({map:tileMap})]]);

  function pixelFacade(i){
    const texture=paint(64,64,(_,rect)=>{
      rect(["#b44871","#f68f72","#79559a","#566cc0","#7a5991"][i],0,0,64,64);
      for(let y=0;y<64;y+=16){
        rect("#28144588",0,y,64,2);
        if(i===4) continue;
        for(let x=0;x<64;x+=16){
          rect("#321858",x+2,y+3,12,10);
          rect(random()<.4?"#ffbd4d":"#5586bd",x+3,y+4,10,7);
          rect("#331c66",x+7,y+4,2,8);
          rect("#faacc3",x+2,y+12,12,1);
        }
      }
    });
    texture.magFilter=T.NearestFilter;
    texture.minFilter=T.NearestMipmapNearestFilter;
    texture.anisotropy=1;
    return texture;
  }

  function city(){
    const districts=new Map();
    const textures=[facade("#aa6041",false),facade("#dbc4a1",false),facade("#756965",false),facade("#687683",true),
      paint(512,512,(_,rect)=>{
        rect("#8a8580",0,0,512,512);
        for(let i=0;i<512;i+=32) rect("#231a1626",i,0,2,512);
        for(let i=0;i<7000;i++) rect(random()<.5?"#211b1530":"#fff5df29",random()*512,random()*512,5,2);
      })];
    const materials=textures.map(map=>new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide}));
    const pixels=textures.map((_,i)=>pixelFacade(i));
    const buildings=new T.Group();
    buildings.userData.setLook=()=>materials.forEach((material,i)=>{material.map=classic?pixels[i]:textures[i];});
    for(const row of BLOCKS){
      const height=row[0]/4, outline=[];
      for(let i=1;i<row.length;i+=2) outline.push(new T.Vector2(row[i]/4,row[i+1]/4));
      const key=Math.floor(outline[0].x/300)+":"+Math.floor(outline[0].y/300);
      if(!districts.has(key)) districts.set(key,{roof:kit(),faces:materials.map(()=>({xyz:[],uv:[],rgb:[],index:[]}))});
      const {roof,faces}=districts.get(key);
      const walls=faces[height>27?3:Math.floor(random()*3)], top=faces[4];
      const floors=Math.max(1,Math.round(height/3.3)), start=top.xyz.length/3;
      const tint=.76+random()*.38, u=Math.floor(random()*4)/4;
      for(let i=0;i<outline.length;i++){
        const a=outline[i], b=outline[(i+1)%outline.length];
        const length=a.distanceTo(b), k=walls.xyz.length/3;
        const sun=Math.max(0,(-.75*(b.y-a.y)-.66*(b.x-a.x))/(length||1));
        const light=new T.Color(0xa7bcd8).lerp(new T.Color(0xffdeaf),sun).multiplyScalar(tint*(.68+.72*sun));
        walls.xyz.push(a.x,a.y,0,b.x,b.y,0,b.x,b.y,height,a.x,a.y,height);
        const end=u+Math.max(1,Math.round(length/3.1))/4;
        walls.uv.push(u,0,end,0,end,floors/4,u,floors/4);
        for(const shade of [.38,.38,1,1]) walls.rgb.push(light.r*shade,light.g*shade,light.b*shade);
        walls.index.push(k,k+1,k+2,k,k+2,k+3);
        top.xyz.push(a.x,a.y,height);
        top.uv.push(a.x/12,a.y/12);
        top.rgb.push(1.25*tint,1.02*tint,.86*tint);
      }
      let largest=0, center;
      for(const [a,b,c] of T.ShapeUtils.triangulateShape(outline,[])){
        top.index.push(start+a,start+b,start+c);
        const area=Math.abs(T.ShapeUtils.area([outline[a],outline[b],outline[c]]));
        if(area>largest){
          largest=area;
          center=outline[a].clone().add(outline[b]).add(outline[c]).divideScalar(3);
        }
      }
      if(largest<14) continue;
      const {x,y}=center;
      if(height>13 && largest>63 && random()<.18){
        for(const dx of [-1,1]) for(const dy of [-1,1]) roof.part(x+dx,y+dy,height+1.3,.16,.16,2.6,0x362f2b);
        roof.part(x,y,height+4,3.9,3.9,3.6,0x825035,0,drum);
        for(let j=0;j<4;j++) roof.part(x,y,height+2.6+j*.9,4,4,.1,0x322c26,0,drum);
        roof.part(x,y,height+6.5,4.5,4.5,1.5,0x4e4640,0,cap);
      }else{
        roof.part(x,y,height+.42,2,1.45,.84,0x88847e,.6);
        roof.part(x,y,height+.89,2.1,1.55,.1,0xced0c8,.6);
        roof.part(x,y,height+.96,.92,.92,.06,0x383838,0,drum);
        if(random()<.36){
          roof.part(x+1,y,height+2.1,.05,.05,4.2,0x3c3835);
          roof.part(x+1,y,height+3.85,1.9,.05,.06,0x474441,.6);
        }
      }
    }
    for(const [key,{roof,faces}] of districts){
      const block=roof.finish();
      const [x,y]=key.split(":").map(Number);
      block.userData.center=new T.Vector2(x*300+150,y*300+150);
      buildings.add(block);
      faces.forEach(({xyz,uv,rgb,index},i)=>{
        if(!index.length) return;
        const geo=new T.BufferGeometry();
        geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
        geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
        geo.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
        geo.setIndex(index);
        block.add(new T.Mesh(geo,materials[i]));
      });
    }
    return buildings;
  }

  function railway(){
    const chunks=new Map(), stations=[];
    function build(d){
      const parts=kit(), walls=kit();
      for(let step=0;step<192;step++){
        const s=d+step*.75, {x,y}=track(s), a=bearing(s)*rad;
        const at=(side,z,w,l,h,color,shape)=>parts.part(x+Math.cos(a)*side,y-Math.sin(a)*side,z,w,l,h,color,a,shape);
        for(const lane of [0,-6]) at(lane,9.72,2.75,.24,.22,step%3?0x49362c:0x614737);
        if(step%4===0){
          for(const edge of [-7.9,1.9]){
            at(edge,10.22,.07,.07,1.29,0x474f52);
            at(edge,10.85,.07,3.05,.075,0xb6b2a9);
            at(edge,10.34,.05,3.05,.05,0x655a50);
            at(edge,9.46,.16,3.05,.67,0x364549);
          }
        }
        if(step===72){
          at(1.58,11.38,.11,.13,3.55,0x3f4848);
          at(1.58,12.95,.46,.37,1.25,0x172022);
          at(1.58,13.25,.22,.4,.22,0x75ffac,lamp);
        }
        if(step%8!==0) continue;
        const area=zone(s), station=platforms.some(p=>Math.abs(s-p)<84);
        const wall=(side,z,w,h,color,shape)=>walls.part(x+Math.cos(a)*side,y-Math.sin(a)*side,z,w,6.9,h,color,a,shape);
        if(area==="tunnel" || area==="cut"){
          if(area==="tunnel") wall(-3,16.8,17,.45,0x26252d);
          for(const edge of [-10.8,4.8]){
            wall(edge,12.5,.25,8,station?0xffffff:area==="cut"?0x947c65:0x302d32,station?tiles:cube);
            const inside=edge+(edge<0 ? .3 : -.3);
            walls.part(x+Math.cos(a)*inside,y-Math.sin(a)*inside,12.8,.35,.38,7.6,0x2e353d,a);
            if(!station) for(const h of [11.6,11.85,12.1]) wall(inside,h,.09,.09,0x14161a);
            if(station || step%32===0) wall(inside,15.4,.14,.09,station?0xffffe6:0xf2a350,lamp);
          }
        }
        if(area==="bridge"){
          for(const edge of [-8.5,2.5]){
            at(edge,13.4,.38,.48,8.5,0x526876);
            at(edge,17.65,.6,6.05,.4,0x698193);
            if(step%32===0) at(edge,17.8,.4,.45,.35,0xffbd6f,lamp);
          }
          if(Math.abs(s-distances[339]-800)<4 || Math.abs(s-distances[340]+760)<4){
            for(const edge of [-9.5,3.5]) at(edge,31,2.1,3.4,62,0x405668);
            for(const h of [20,36,58]) at(-3,h,15,2,2,0x617989);
          }
        }
      }
      const group=parts.finish(), shell=walls.finish();
      group.add(shell);
      scene.add(group);
      return {group,shell};
    }
    for(const at of platforms){
      const parts=kit();
      for(let k=-72;k<=72;k+=6){
        const s=at+k, {x,y}=track(s), a=bearing(s)*rad;
        const put=(side,z,w,l,h,color,shape)=>parts.part(x+Math.cos(a)*side,y-Math.sin(a)*side,z,w,l,h,color,a,shape);
        put(-3,15.14,3.7,6.1,.22,0x385158);
        put(-3,14.9,3.7,.22,.36,0x27393a);
        for(const side of [-4.68,-1.32]){
          put(side,14.89,.14,6.1,.45,0x344945);
          put(side,14.64,.16,4,.06,0xffeec5,lamp);
        }
        if(Math.abs(k)%24===12){
          put(-3,11.26,.51,2.5,.48,0x3a4142);
          put(-3,11.55,.62,2.6,.1,0x99704b);
          put(-3.26,11.89,.09,2.6,.58,0x966442);
        }
      }
      const group=parts.finish();
      stations.push({at,group});scene.add(group);
    }
    // Keep only the track detail around the rider resident, not the whole line.
    let previous;
    return aerial=>{
      const here=Math.floor(distance/144);
      if(here!==previous){
        previous=here;
        for(const [key,{group}] of chunks){
          if(Math.abs(key-here)<=3) continue;
          scene.remove(group);
          group.traverse(mesh=>{if(mesh.isInstancedMesh) mesh.dispose();});
          chunks.delete(key);
        }
        for(let k=here-3;k<=here+3;k++){
          if(!chunks.has(k) && k>=-1 && k*144<platforms.at(-1)+144) chunks.set(k,build(k*144));
        }
      }
      for(const {shell} of chunks.values()) shell.visible=!aerial;
      for(const section of stations) section.group.visible=Math.abs(distance-section.at)<500;
    };
  }

  function subway(){
    const side=paint(2048,384,(c,rect,gradient)=>{
      rect(gradient(0,384,"#fbf5df","#a7a7a1","#e6e2d9","#5f696e"),0,0,2048,384);
      for(let y=0;y<384;y+=3) rect("#26262622",0,y,2048,1);
      rect("#2f4654",0,45,2048,9);
      for(let i=0;i<4;i++){
        const x=i*512;
        rect("#313739",x+45,62,158,315);
        rect("#a6a79d",x+51,68,146,304);
        rect("#363934",x+122,68,4,304);
        for(const left of [x+63,x+137,x+235,x+375]){
          const width=left<x+210?49:110;
          rect("#0d191f",left-7,99,width+14,130);
          rect(gradient(102,120,"#e7c687","#4e646a","#162733","#253747"),left,105,width,116);
          rect("#ffefb8",left+2,110,width-4,5);
        }
        for(let y=262;y<378;y+=10) rect("#4d5254",x+210,y,333,3);
      }
      rect("#192126",876,54,290,32);
      c.font="bold 21px monospace";c.fillStyle="#ffd458";c.fillText("N  ASTORIA",899,78);
    });
    const face=paint(320,340,(c,rect,gradient)=>{
      rect("#aaaba0",0,0,320,340);
      rect(gradient(0,240,"#172431","#2e3739","#0b1319"),6,12,308,230);
      for(const x of [18,119,220]) rect("#496272",x,84,82,129);
      for(const x of [38,282]){
        rect("#fff8d5",x-18,260,36,22);
        rect("#c63d28",x-18,292,36,10);
      }
      c.fillStyle="#ffd229";c.beginPath();c.arc(160,48,30,0,Math.PI*2);c.fill();
      c.fillStyle="#0c151d";c.font="bold 44px Arial";c.textAlign="center";c.fillText("N",160,64);
    });
    const panel=new T.MeshBasicMaterial({map:side}), cab=new T.MeshBasicMaterial({map:face});
    const shell=new T.MeshLambertMaterial({color:0xb3b6b5});
    const car=new T.Group();
    const body=new T.Mesh(new T.BoxGeometry(3,3.28,17.5),[panel,panel,shell,shell,cab,cab]);
    body.rotation.x=Math.PI/2;body.position.z=12.0;car.add(body);
    const details=kit();
    for(const y of [-5,5]){
      details.part(0,y,13.78,2.44,3.6,.29,0x868f90);
      for(const dy of [-.8,.8]) details.part(0,y+dy,13.95,1.22,1.22,.1,0x4d5558,0,drum);
      details.part(0,y,10.26,2.02,2.4,.55,0x1e2326);
    }
    car.add(details.finish());
    return Array.from({length:8},()=>{
      const next=car.clone();scene.add(next);return next;
    });
  }

  function boardwalk(){
    const wheel=new T.Group(), a=bearing(platforms.at(-1))*rad;
    wheel.position.copy(track(platforms.at(-1)));
    wheel.position.x-=81*Math.cos(a);
    wheel.position.y+=81*Math.sin(a);
    wheel.position.z=26;
    wheel.rotation.z=-a;
    const rim=new T.Mesh(new T.TorusGeometry(22,.47,6,48),new T.MeshBasicMaterial({color:0xf56750}));
    rim.rotation.y=Math.PI/2;
    wheel.add(rim);
    const cars=kit();
    for(let i=0;i<16;i++){
      const angle=i*Math.PI/8;
      const spoke=new T.Mesh(cube,steel);
      spoke.scale.set(.28,.28,22);
      spoke.position.set(0,-11*Math.sin(angle),11*Math.cos(angle));
      spoke.rotation.x=angle;
      wheel.add(spoke);
      cars.part(0,-22*Math.sin(angle),22*Math.cos(angle),2.8,2.8,2,i%2?0xffba39:0x2db9cf,0,lamp);
    }
    cars.part(0,0,-13,1.2,2,26,0x635d57);
    wheel.add(cars.finish());
    scene.add(wheel);
  }

  let renderer, buildings, updateTrack, train, oncoming, previousLook, previousNight;
  const ambient=new T.HemisphereLight(0xfff3e4,0x889eb2,1.85);
  const sun=new T.DirectionalLight(0xffda9f,2.55);
  return {
    id:"astoria",type:"custom",renderingMode:"3d",
    onAdd(map,gl){
      renderer=new T.WebGLRenderer({canvas:map.getCanvas(),context:gl,antialias:true});
      renderer.autoClear=false;
      eye.up.set(0,0,1);
      scene.fog=new T.FogExp2(0xf3cba6,.0028);
      ambient.position.set(0,0,1);scene.add(ambient);
      sun.position.set(-75,66,48);scene.add(sun);
      buildings=city();scene.add(buildings);
      updateTrack=railway();train=subway();boardwalk();
      oncoming=train.map(car=>{const other=car.clone();scene.add(other);return other;});
    },
    render(gl,matrix){
      const aerial=view==="Aerial";
      if(previousLook!==classic || previousNight!==night){
        buildings.userData.setLook();
        ambient.color.setHex(night?0x889ada:classic?0xbfc2ff:0xfff3e4);
        sun.color.setHex(night?0xb489cd:classic?0xff73af:0xffda9f);
        previousLook=classic;
        previousNight=night;
      }
      buildings.visible=!aerial && !underground;
      scene.fog.color.setHex(underground?0x151425:night?0x43426a:classic?0xf794ab:0xf3cba6);
      scene.fog.density=aerial?0:underground ? .018 : localWire.weather?.condition==="Mist" ? .007 : .0028;
      updateTrack(aerial);
      function place(car,d,side){
        const a=bearing(d)*rad;
        car.position.copy(track(d));
        car.position.x+=side*Math.cos(a);
        car.position.y-=side*Math.sin(a);
        car.rotation.z=-a;
      }
      train.forEach((car,i)=>{
        car.visible=aerial;
        if(!car.visible) return;
        place(car,distance-i*18,0);
      });
      oncoming.forEach((car,i)=>{
        car.visible=passing!==null;
        if(car.visible) place(car,passing+i*18,-6);
      });
      // Keep a true eye-space depth for haze while Mapbox supplies the final projection.
      eye.position.copy(local(map.getFreeCameraOptions().position));
      eye.lookAt(local(mapboxgl.MercatorCoordinate.fromLngLat(map.getCenter())));
      eye.updateMatrixWorld();
      for(const block of buildings.children) block.visible=block.userData.center.distanceTo(eye.position)<1020;
      eye.projectionMatrix.fromArray(matrix).multiply(basis).multiply(eye.matrixWorld);
      renderer.resetState();
      renderer.render(scene,eye);
    },
    onRemove(){
      renderer.dispose();
    }
  };
}
