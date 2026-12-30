// Static scenes, no remote assets. The same renderer inputs run in Chrome
// and Blood; a missing library, script error or blank output isn't a pass.
function shader(i) {
  const g=canvas.getContext(i===6?"webgl2":"webgl",{antialias:false,preserveDrawingBuffer:true});
  const p=g.createProgram();
  function stage(type,src) {
    const s=g.createShader(type);
    g.shaderSource(s,src); g.compileShader(s);
    if (!g.getShaderParameter(s,g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(s));
    g.attachShader(p,s);
  }
  const header = i===6?'#version 300 es\n':'';
  stage(g.VERTEX_SHADER,header+(i===6?'in':'attribute')+' vec2 a;void main(){gl_Position=vec4(a,0.,1.);}');
  const formula=[
    'vec3 col=vec3(uv,0.2);',
    'vec3 col=mix(vec3(0.,0.4,1.),vec3(1.,.6,0.),smoothstep(.15,.55,length(uv-vec2(.5))));',
    'vec3 col=0.5+0.5*cos(16.*uv.x+vec3(1.,3.,5.)+sin(uv.y*8.)*2.);',
    'vec3 col=vec3(mod(floor(uv.x*10.)+floor(uv.y*10.),2.));',
    'vec3 col=vec3(0.); for(int j=0;j<4;++j){col+=.25*fract(uv.xyx*float(j+1));}',
    'vec3 col=vec3(uv,.7);if(length(uv-.5)>.39)discard;',
    'vec3 col=vec3(abs(dFdx(uv.x*uv.x))*80.,abs(dFdy(uv.y*uv.y))*80.,.6);',
    'vec2 z=vec2(0.);float n=0.;for(int j=0;j<16;++j){z=vec2(z.x*z.x-z.y*z.y,2.*z.x*z.y)+uv*3.-vec2(2.,1.5);if(dot(z,z)<4.) n+=.0625;}vec3 col=vec3(n,n*n,1.-n);'
  ][i];
  stage(g.FRAGMENT_SHADER,header+'precision highp float;uniform vec2 size;'+(i===6?'out vec4 color;':'')+
    'void main(){vec2 uv=gl_FragCoord.xy/size;'+formula+(i===6?'color':'gl_FragColor')+'=vec4(col,1.);}');
  g.linkProgram(p);
  if (!g.getProgramParameter(p,g.LINK_STATUS)) throw Error(g.getProgramInfoLog(p));
  g.useProgram(p);
  g.uniform2f(g.getUniformLocation(p,'size'),canvas.width,canvas.height);
  g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);
  const a=g.getAttribLocation(p,'a');
  g.enableVertexAttribArray(a); g.vertexAttribPointer(a,2,g.FLOAT,false,0,0);
  g.drawArrays(g.TRIANGLES,0,3);
  return g;
}
function three(i) {
  const T=THREE;
  const renderer=new T.WebGLRenderer({canvas,antialias:false,preserveDrawingBuffer:true});
  renderer.setSize(canvas.width,canvas.height,false);
  const scene=new T.Scene();
  scene.background=new T.Color(0x102040);
  const camera=new T.PerspectiveCamera(42,1,0.1,100);
  camera.position.z=4;
  const geometry=i===1 ? new T.TorusGeometry(.8,.3,12,32) :
    i===3 ? new T.ConeGeometry(.9,1.9,10) :
    i===4||i===6||i===7 ? new T.SphereGeometry(1.05,20,16) :
    i===5 ? new T.IcosahedronGeometry(1.2) : new T.BoxGeometry(1.7,1.7,1.7);
  const options={color:0xfd7e33};
  if(i===2){
    const map=new T.DataTexture(new Uint8Array([0,0,255,255,255,255,0,255,0,255,0,255,255,0,0,255]),2,2);
    map.needsUpdate=true;options.map=map;options.color=0xffffff;
  }
  if(i===3){options.transparent=true;options.opacity=.53;}
  if(i===8)options.wireframe=true;
  const material=i===4?new T.MeshNormalMaterial():
    i===5?new T.MeshLambertMaterial(options):
    i===6?new T.MeshPhongMaterial(options):
    i===7?new T.MeshStandardMaterial(options):new T.MeshBasicMaterial(options);
  const mesh=new T.Mesh(geometry,material);
  mesh.rotation.set(0.35,0.7,0.1);
  scene.add(mesh);
  if(i===9) {
    mesh.position.x=-.48;
    const second=mesh.clone();
    second.position.set(.5,.2,.3);second.scale.setScalar(.6);
    second.material=new T.MeshBasicMaterial({color:0x00c5e1});
    scene.add(second);
  }
  const light=new T.DirectionalLight(0xffeeee,2.1);
  light.position.set(-1,2,3);
  scene.add(light,new T.AmbientLight(0xaaaaee,.6));
  renderer.render(scene,camera);
  return renderer.getContext();
}
function regl(i) {
  const r=createREGL({canvas,attributes:{preserveDrawingBuffer:true,antialias:false}});
  const cfg={
    vert:'precision highp float;attribute vec2 pos;varying vec2 v;void main(){v=pos*.5+.5;gl_Position=vec4(pos,0.,1.);gl_PointSize=15.;}',
    frag:'precision highp float; varying vec2 v;uniform vec4 tint;void main(){gl_FragColor=tint*vec4(v,1.,1.);}',
    uniforms:{tint:[1,.8,.9,1]},
    attributes:{pos:[[-.9,-.7],[.9,-.7],[-.5,.9],[.8,.7]]},
    count:3
  };
  if(i===1){cfg.elements=[[0,1,2],[2,1,3]];delete cfg.count;}
  if(i===2){cfg.primitive='points';cfg.count=4;}
  if(i===3){cfg.primitive='line loop';cfg.count=4;}
  if(i===4)cfg.scissor={enable:true,box:{x:50,y:45,width:60,height:60}};
  if(i===5){
    cfg.uniforms={tex:r.texture([[[255,0,0,255],[0,255,0,255]],[[0,0,255,255],[255,255,0,255]]])};
    cfg.frag='precision highp float;varying vec2 v;uniform sampler2D tex;void main(){gl_FragColor=texture2D(tex,v);}';
  }
  r.clear({color:[.02,.08,.2,1],depth:1}); r(cfg)();
  return r._gl;
}
function pixi(i) {
  const P=PIXI;
  const renderer=new P.Renderer({view:canvas,width:160,height:160,backgroundColor:0x182b48,
    antialias:false,preserveDrawingBuffer:true});
  const stage=new P.Container();
  const shape=new P.Graphics();
  shape.beginFill(0xf79c39);
  if(i===0)shape.drawRect(25,34,105,82);
  if(i===1)shape.drawCircle(80,80,54);
  if(i===2)shape.drawPolygon([20,140,80,20,140,140]);
  if(i===3)shape.drawRoundedRect(20,25,120,110,15);
  shape.endFill();
  stage.addChild(shape);
  if(i===4){
    const sprite=new P.Sprite(P.Texture.WHITE);
    sprite.tint=0x5de8bf;sprite.width=80;sprite.height=46;sprite.position.set(65,13);sprite.rotation=.61;
    stage.addChild(sprite);
  }
  renderer.render(stage);
  return renderer.gl;
}
async function babylon(i) {
  const B=BABYLON;
  const engine=new B.Engine(canvas,false,{preserveDrawingBuffer:true,stencil:true,antialias:false});
  const scene=new B.Scene(engine);
  const camera=new B.FreeCamera("camera",new B.Vector3(0,0,-4),scene);
  camera.setTarget(B.Vector3.Zero());
  new B.HemisphericLight("sky",new B.Vector3(.2,.8,-1),scene);
  const geo=[()=>B.MeshBuilder.CreateBox('box',{size:1.75},scene),
    ()=>B.MeshBuilder.CreateSphere('sphere',{diameter:2},scene),
    ()=>B.MeshBuilder.CreateTorus('ring',{diameter:1.8,thickness:.42},scene),
    ()=>B.MeshBuilder.CreateCylinder('column',{height:1.5,diameter:1.4},scene),
    ()=>B.MeshBuilder.CreatePlane('plane',{size:2},scene)][i]();
  geo.rotation.set(.35,.52,0);
  const mat=new B.StandardMaterial('mat',scene);
  mat.diffuseColor=new B.Color3(.15,.79,.92);
  geo.material=mat;
  await scene.whenReadyAsync();
  scene.render();
  return engine._gl;
}
async function maplibre(i) {
  const box=document.createElement('div');
  box.style.cssText='width:160px;height:160px';
  canvas.replaceWith(box);
  const type=['fill','circle','line'][i];
  const geometry=[
    {type:'Polygon',coordinates:[[[-28,-28],[0,35],[28,-28],[-28,-28]]]},
    {type:'Point',coordinates:[3,3]},
    {type:'LineString',coordinates:[[-28,24],[0,-24],[28,24]]}
  ][i];
  const layer={id:'shape',type,source:'local',paint:{[type+'-color']:'#eb7831'}};
  if(i===1)layer.paint['circle-radius']=35;
  if(i===2)layer.paint['line-width']=10;
  const map=new maplibregl.Map({container:box,center:[0,0],zoom:0,interactive:false,attributionControl:false,
    canvasContextAttributes:{preserveDrawingBuffer:true,antialias:false},style:{version:8,
      sources:{local:{type:'geojson',data:{type:'Feature',properties:{},geometry}}},
      layers:[{id:'base',type:'background',paint:{'background-color':'#112e44'}},layer]}});
  await new Promise((ok,fail)=>{map.on('idle',ok);map.on('error',e=>fail(e.error));});
  return map.getCanvas().getContext('webgl2');
}
async function deck(i) {
  const data=[[-28,15],[0,-10],[25,20]];
  const layer=i===0?new layers.ScatterplotLayer({id:'dots',data,getPosition:d=>d,getRadius:15,
    radiusUnits:'pixels',getFillColor:[41,200,224]}):i===1?
    new layers.LineLayer({id:'lines',data:[0,1],getSourcePosition:d=>data[d],getTargetPosition:d=>data[d+1],
      getWidth:6,getColor:[255,78,50]}):
    new layers.SolidPolygonLayer({id:'area',data:[data],getPolygon:d=>d,getFillColor:[73,84,219]});
  await new Promise((resolve,reject)=>{
    new deckgl.Deck({canvas,width:160,height:160,controller:false,useDevicePixels:false,
      initialViewState:{longitude:0,latitude:0,zoom:0},layers:[layer],
      onAfterRender:resolve,onError:reject});
  });
  return canvas.getContext("webgl2");
}
module.exports={shader,three,regl,pixi,babylon,maplibre,deck};
