"use strict";
// Film finish: glow around bright windows, lamps and sun, warm-cool grade and a soft vignette.
class Finish{
  constructor(renderer){
    this.r=renderer; const make=(o={})=>new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,...o});
    this.full=make({samples:4}); this.small=[make(),make()]; this.wide=[make(),make()];
    this.camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1); this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2)); this.scene=new THREE.Scene(); this.scene.add(this.quad); this.quad.frustumCulled=false;
    const v="varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}", mat=(fragmentShader,uniforms)=>new THREE.ShaderMaterial({vertexShader:v,fragmentShader,uniforms,depthTest:false,depthWrite:false});
    this.bright=mat("varying vec2 u;uniform sampler2D t;void main(){vec3 c=min(texture2D(t,u).rgb,vec3(9.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.05,2.4,l),1.);}",{t:{value:null}});
    this.blur=mat("varying vec2 u;uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,u).rgb*.227;c+=(texture2D(t,u+d*1.385).rgb+texture2D(t,u-d*1.385).rgb)*.316;c+=(texture2D(t,u+d*3.231).rgb+texture2D(t,u-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}",{t:{value:null},d:{value:new THREE.Vector2()}});
    this.mix=mat(`varying vec2 u;uniform sampler2D t,a,b;uniform float under;void main(){vec3 c=texture2D(t,u).rgb+texture2D(a,u).rgb*.42+texture2D(b,u).rgb*.5;
      float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.16);c=mix(c*vec3(.97,.995,1.035),c*vec3(1.04,1.,.96),smoothstep(.05,.75,l));c*=1.-.30*smoothstep(.45,1.,length(u-.5)*1.25);
      gl_FragColor=vec4(max(c,0.),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,{t:{value:null},a:{value:null},b:{value:null},under:{value:0}});
  }
  size(){ const s=this.r.getDrawingBufferSize(new THREE.Vector2()); this.full.setSize(s.x,s.y); for(const t of this.small) t.setSize(s.x>>2,s.y>>2); for(const t of this.wide) t.setSize(s.x>>4,s.y>>4); }
  pass(material,to){ this.quad.material=material; this.r.setRenderTarget(to); this.r.render(this.scene,this.camera); }
  soften(from,pair){ let src=from; for(let i=0;i<4;i++){ const to=pair[i%2]; this.blur.uniforms.t.value=src; this.blur.uniforms.d.value.set(i%2?0:1/to.width,i%2?1/to.height:0); this.pass(this.blur,to); src=to.texture; } return src; }
  render(scene,camera){
    const auto=this.r.shadowMap.autoUpdate; this.r.setRenderTarget(this.full); this.r.render(scene,camera); this.r.shadowMap.autoUpdate=false;
    this.bright.uniforms.t.value=this.full.texture; this.pass(this.bright,this.small[1]); const a=this.soften(this.small[1].texture,[this.small[0],this.small[1]]), b=this.soften(a,this.wide);
    Object.assign(this.mix.uniforms.t,{value:this.full.texture}); this.mix.uniforms.a.value=a; this.mix.uniforms.b.value=b; this.pass(this.mix,null); this.r.shadowMap.autoUpdate=auto;
  }
}
