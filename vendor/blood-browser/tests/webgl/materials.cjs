// three.js, one scene for each common material and feature. Everything is made here; nothing is loaded from a network.
const NAMES=['basic','lambert','phong','standard','physical','transmission','toon','points','line','sprite','shader','shadows','environment','gltf','skinned','normalmap','instanced','clearcoat'];
async function materials(i) {
  const T=THREE,name=NAMES[i];
  const renderer=new T.WebGLRenderer({canvas,antialias:false,preserveDrawingBuffer:true});
  renderer.setSize(canvas.width,canvas.height,false);
  const errors=[];
  renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getProgramInfoLog(p)+' | '+gl.getShaderInfoLog(v)+' | '+gl.getShaderInfoLog(f));
  const scene=new T.Scene();scene.background=new T.Color(0x20304c);
  const camera=new T.PerspectiveCamera(42,1,.1,100);camera.position.set(0,.8,4.4);camera.lookAt(0,0,0);
  const sun=new T.DirectionalLight(0xfff2e0,2.4);sun.position.set(-2,3,2.5);
  scene.add(sun,new T.HemisphereLight(0x99bbff,0x443322,.9));
  // A picture with colours, and one of bumps.
  const picture=(paint,srgb)=>{const n=32,d=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++)d.set(paint(x,y),(y*n+x)*4);const t=new T.DataTexture(d,n,n);t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;if(srgb)t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true;return t};
  const checks=()=>picture((x,y)=>(x>>3)+(y>>3)&1?[230,120,40,255]:[40,150,210,255],true);
  const bumps=()=>picture((x,y)=>[128+90*Math.sin(x*Math.PI/8),128+90*Math.cos(y*Math.PI/8),200,255],false);
  const knot=()=>new T.TorusKnotGeometry(.75,.26,64,12);
  const show=(g,m)=>{const o=new T.Mesh(g,m);o.rotation.set(.3,.6,0);scene.add(o);return o};
  const room=()=>{const s=new T.Scene();const box=new T.Mesh(new T.BoxGeometry(10,10,10),new T.MeshBasicMaterial({side:T.BackSide,color:0x8899aa}));s.add(box);
    for(const [x,y,z,c] of [[-4,3,2,0xffffff],[4,2,-2,0xffaa55],[0,-4,3,0x3355aa]]){const l=new T.Mesh(new T.BoxGeometry(2,2,2),new T.MeshBasicMaterial({color:c}));l.material.color.multiplyScalar(4);l.position.set(x,y,z);s.add(l)}
    const p=new T.PMREMGenerator(renderer);const e=p.fromScene(s,.04).texture;return e};
  const base64=(a)=>{let s='';const b=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);for(const x of b)s+=String.fromCharCode(x);return 'data:application/octet-stream;base64,'+btoa(s)};
  const model=(g,extra,material,images)=>{const d={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{},material:0}]}],materials:[material],buffers:[],bufferViews:[],accessors:[],...extra};
    const put=(a,type,n,ends)=>{d.buffers.push({uri:base64(a),byteLength:a.byteLength});d.bufferViews.push({buffer:d.buffers.length-1,byteLength:a.byteLength});const at={bufferView:d.bufferViews.length-1,componentType:a instanceof Float32Array?5126:a instanceof Uint16Array?5123:5121,count:a.length/n,type};if(ends){at.min=ends[0];at.max=ends[1]}d.accessors.push(at);return d.accessors.length-1};
    const at=d.meshes[0].primitives[0].attributes;g.computeBoundingBox();
    at.POSITION=put(g.attributes.position.array,'VEC3',3,[g.boundingBox.min.toArray(),g.boundingBox.max.toArray()]);at.NORMAL=put(g.attributes.normal.array,'VEC3',3);at.TEXCOORD_0=put(g.attributes.uv.array,'VEC2',2);
    d.meshes[0].primitives[0].indices=put(new Uint16Array(g.index.array),'SCALAR',1);return [d,put]};
  const load=(d)=>new Promise((ok,no)=>new GLTFLoader().parse(JSON.stringify(d),'',ok,no));
  if(name==='basic')show(new T.BoxGeometry(1.7,1.7,1.7),new T.MeshBasicMaterial({map:checks()}));
  if(name==='lambert')show(knot(),new T.MeshLambertMaterial({color:0xe0b050,emissive:0x101030}));
  if(name==='phong')show(knot(),new T.MeshPhongMaterial({color:0x44aa88,specular:0xffffff,shininess:60}));
  if(name==='standard')show(knot(),new T.MeshStandardMaterial({color:0xcc5533,roughness:.35,metalness:.2}));
  if(name==='physical')show(knot(),new T.MeshPhysicalMaterial({color:0x8855cc,roughness:.4,sheen:1,sheenColor:new T.Color(0xffccaa),iridescence:.6}));
  if(name==='clearcoat'){scene.environment=room();show(knot(),new T.MeshPhysicalMaterial({color:0x881122,roughness:.6,clearcoat:1,clearcoatRoughness:.05,anisotropy:.5}))}
  if(name==='transmission'){show(new T.BoxGeometry(.9,.9,.9),new T.MeshStandardMaterial({color:0xffaa00})).position.z=-1;show(new T.SphereGeometry(1,32,24),new T.MeshPhysicalMaterial({transmission:1,thickness:.8,roughness:.1,ior:1.4,color:0xddeeff}))}
  if(name==='toon'){const steps=new T.DataTexture(new Uint8Array([60,140,255]),3,1,T.RedFormat);steps.needsUpdate=true;show(knot(),new T.MeshToonMaterial({color:0x66cc44,gradientMap:steps}))}
  if(name==='points'){const g=new T.SphereGeometry(1.2,16,12);scene.add(new T.Points(g,new T.PointsMaterial({color:0xffee88,size:.12})))}
  if(name==='line'){const p=[];for(let k=0;k<=80;k++)p.push(new T.Vector3(Math.cos(k*.3)*1.2,k*.025-1,Math.sin(k*.3)*1.2));scene.add(new T.Line(new T.BufferGeometry().setFromPoints(p),new T.LineBasicMaterial({color:0x66ffcc})));const e=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.2,1.2,1.2)),new T.LineDashedMaterial({color:0xff8866,dashSize:.1,gapSize:.06}));e.computeLineDistances();e.rotation.y=.5;scene.add(e)}
  if(name==='sprite')for(let k=0;k<3;k++){const s=new T.Sprite(new T.SpriteMaterial({map:checks(),color:[0xffffff,0xffaaaa,0xaaffaa][k],rotation:k*.4,opacity:.8}));s.position.set(k-1,0,-k*.5);s.scale.setScalar(1.1);scene.add(s)}
  if(name==='shader')show(knot(),new T.ShaderMaterial({uniforms:{time:{value:1.3},tint:{value:new T.Color(0x33aaff)}},vertexShader:'varying vec3 n;varying vec2 w;uniform float time;void main(){n=normalMatrix*normal;w=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position+normal*.06*sin(uv.x*60.+time),1.);}',fragmentShader:'varying vec3 n;varying vec2 w;uniform vec3 tint;void main(){float d=max(dot(normalize(n),normalize(vec3(-.4,.7,.6))),0.);gl_FragColor=vec4(tint*d+.2*fract(w.x*12.),1.);}'}));
  if(name==='shadows'){renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;sun.castShadow=true;sun.shadow.mapSize.set(256,256);const o=show(new T.TorusKnotGeometry(.5,.18,64,12),new T.MeshStandardMaterial({color:0xee7744}));o.castShadow=o.receiveShadow=true;
    const f=new T.Mesh(new T.PlaneGeometry(6,6),new T.MeshStandardMaterial({color:0xbbbbbb}));f.rotation.x=-Math.PI/2;f.position.y=-1;f.receiveShadow=true;scene.add(f);
    const spot=new T.SpotLight(0x88aaff,30,0,.5,.4);spot.position.set(2.5,3,1);spot.castShadow=true;spot.shadow.mapSize.set(256,256);const bulb=new T.PointLight(0xffaa66,4);bulb.position.set(0,.2,1.6);bulb.castShadow=true;bulb.shadow.mapSize.set(128,128);scene.add(spot,bulb)}
  if(name==='environment'){scene.environment=room();for(let k=0;k<3;k++){const o=show(new T.SphereGeometry(.55,32,24),new T.MeshStandardMaterial({color:0xffffff,metalness:1,roughness:k*.4+.05}));o.position.x=(k-1)*1.2}}
  if(name==='normalmap')show(new T.SphereGeometry(1.1,32,24),new T.MeshStandardMaterial({map:checks(),normalMap:bumps(),roughnessMap:bumps(),roughness:1}));
  if(name==='instanced'){const m=new T.InstancedMesh(new T.BoxGeometry(.3,.3,.3),new T.MeshStandardMaterial(),27),x=new T.Matrix4();for(let k=0;k<27;k++){m.setMatrixAt(k,x.makeTranslation(k%3*.6-.6,(k/3|0)%3*.6-.6,(k/9|0)*.6-.6));m.setColorAt(k,new T.Color().setHSL(k/27,.8,.5))}m.rotation.set(.3,.5,0);scene.add(m)}
  if(name==='gltf'){const cv=document.createElement('canvas');cv.width=cv.height=16;const x=cv.getContext('2d');for(let k=0;k<256;k++){x.fillStyle=(k%16>>2)+(k>>6)&1?'#e06030':'#3060d0';x.fillRect(k%16,k>>4,1,1)}
    const [d]=model(new T.BoxGeometry(1.6,1.6,1.6),{images:[{uri:cv.toDataURL()}],textures:[{source:0}]},{pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:.1,roughnessFactor:.6}});const g=await load(d);g.scene.rotation.set(.3,.6,0);scene.add(g.scene)}
  if(name==='skinned'){const g=new T.CylinderGeometry(.35,.35,2.4,16,12);const n=g.attributes.position.count,j=new Uint8Array(n*4),w=new Float32Array(n*4);for(let k=0;k<n;k++){const y=Math.min(1,Math.max(0,g.attributes.position.getY(k)/1.2*.9+.5));j.set([0,1,0,0],k*4);w.set([1-y,y,0,0],k*4)}
    const [d,put]=model(g,{nodes:[{mesh:0,skin:0},{children:[2]},{rotation:[0,0,.38268,.92388]}],skins:[{joints:[1,2],skeleton:1}],scenes:[{nodes:[0,1]}]},{pbrMetallicRoughness:{baseColorFactor:[.3,.8,.5,1],metallicFactor:0,roughnessFactor:.5}});
    const at=d.meshes[0].primitives[0].attributes;at.JOINTS_0=put(j,'VEC4',4);at.WEIGHTS_0=put(w,'VEC4',4);const s=await load(d);scene.add(s.scene)}
  renderer.render(scene,camera);
  if(errors.length)throw Error(errors.join('\n').slice(0,500));
  return renderer.getContext();
}
module.exports={names:NAMES,code:'const NAMES='+JSON.stringify(NAMES)+';return ('+materials+')'};
