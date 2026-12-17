const stage=$('stage'),surface=$('scene');
const scene=new T.Scene(),camera=new T.OrthographicCamera(-8,8,6,-6,.01,180);
let renderer;
try{
  renderer=new T.WebGLRenderer({canvas:surface,alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
}catch(error){console.warn('Using projected wiring view',error);}
const sun=new T.DirectionalLight(0xfff8ec,2.2);
sun.position.set(-5,10,7);
const rim=new T.DirectionalLight(0xcce2ff,1.35);
rim.position.set(4,7,-5);
scene.add(new T.HemisphereLight(0xf6faff,0xcbd5e5,1.85),sun,rim);
const mounted=new Map(),pins=new Map(),labels=[],cables=group(scene);
let yaw=0,pitch=47,zoom=1,viewCenter=vec(),mode='move',selectedPin=null,selectedPart=null,action=null;
let base=null,scheduled=false,hoverTimer;
const ray=new T.Raycaster(),plane=new T.Plane(vec(0,1,0),0);
const palette=['#255dd1','#dc4050','#15976e','#ef9125','#884ac3','#27374c'];
let wireColor=null;
function notify(message){
  clearTimeout(hoverTimer);$('hint').textContent=message;
  hoverTimer=setTimeout(()=>$('hint').textContent='',3100);
}
function project(point){
  const p=point.clone().project(camera);
  return [(p.x+1)*stage.clientWidth/2,(1-p.y)*stage.clientHeight/2];
}
function onPlane(e){
  const r=stage.getBoundingClientRect();
  ray.setFromCamera({x:(e.clientX-r.left)*2/r.width-1,y:1-(e.clientY-r.top)*2/r.height},camera);
  return ray.ray.intersectPlane(plane,vec());
}
function view(){
  clearStrip();
  const width=stage.clientWidth,height=stage.clientHeight;
  if(!width||!height)return;
  if(!renderer){surface.width=width;surface.height=height;}
  if(renderer&&(surface.clientWidth!==surface.width/renderer.getPixelRatio()||surface.clientHeight!==surface.height/renderer.getPixelRatio()))
    renderer.setSize(width,height,false);
  const span=Math.max(16.7,11.9*width/height)/zoom;
  camera.left=-span/2;camera.right=span/2;camera.top=span*height/width/2;camera.bottom=-camera.top;
  camera.position.copy(vec(Math.sin(yaw)*Math.cos(pitch*rad),Math.sin(pitch*rad),Math.cos(yaw)*Math.cos(pitch*rad)).multiplyScalar(45).add(viewCenter));
  camera.lookAt(viewCenter);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  $('fit').textContent=Math.round(zoom*100)+'%';
  $('top').setAttribute('aria-pressed',pitch>88);
  render();
}
function render(){
  if(scheduled)return;
  scheduled=true;
  requestAnimationFrame(()=>{
    scheduled=false;
    if(renderer)renderer.render(scene,camera);else projectScene(scene,camera,surface);
    const narrow=stage.clientWidth/(camera.right-camera.left)<34;
    stage.classList.toggle('narrow',narrow);
    for(const {node,point,dx,dy} of labels){
      const [x,y]=project(point);
      node.style.left=x+dx+'px';node.style.top=y+dy+'px';
    }
  });
}
function resetView(){
  yaw=0;pitch=isBread()?67:isBoard()?79:47;zoom=1;viewCenter=vec(0,isBoard()?.25:.62,0);view();
}
function setMode(next){
  mode=next;
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
  stage.style.cursor=mode==='orbit'?'grab':mode==='pan'?'move':'default';
}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>setMode(b.dataset.mode);
function magnify(factor){zoom=Math.min(4,Math.max(.5,zoom*factor));view();}
$('out').onclick=()=>magnify(.82);
$('in').onclick=()=>magnify(1/.82);
$('fit').onclick=resetView;
$('top').onclick=()=>{yaw=0;pitch=pitch>88?(isBread()?67:isBoard()?79:47):89.9;view();};
$('expand').onclick=()=>{document.body.classList.toggle('wide');view();};
stage.addEventListener('wheel',e=>{
  e.preventDefault();
  const before=onPlane(e);
  magnify(Math.exp(-e.deltaY*.001));
  viewCenter.add(before.sub(onPlane(e)));view();
},{passive:false});
new ResizeObserver(view).observe(stage);
function placeLabel(node,point,dx=0,dy=0){
  $('markers').append(node);labels.push({node,point,dx,dy});
}
function baseTexture(ctx,w,h){
  ctx.fillStyle='#fcfcfa';ctx.fillRect(0,0,w,h);
  for(let i=0;i<49;i++){
    const x=w/2+(i-24)*.29*w/15.2;
    ctx.textAlign='center';ctx.font='8px monospace';ctx.fillStyle='#536476';
    if(i%5===4||!i)ctx.fillText(i+1,x,h/2+3);
    for(const row of holeRows){
      const y=h/2+row*w/15.2;
      ctx.fillStyle='#c4cbd0';ctx.fillRect(x-3.9,y-3.9,7.8,7.8);
      ctx.fillStyle='#48515e';ctx.fillRect(x-2.7,y-2.7,5.4,5.4);
    }
  }
  for(const s of [-1,1]){
    ctx.fillStyle='#c5cdd4';ctx.fillRect(0,h/2+s*.225*w/15.2,w,1.5);
    for(const z of [2.13,2.91]){
      ctx.fillStyle=z<2.4?'#2766c6':'#d24142';ctx.fillRect(10,h/2+s*z*w/15.2,w-20,1.9);
    }
  }
}
const holeRows=[-2.72,-2.32,-1.76,-1.47,-1.18,-.89,-.6,.6,.89,1.18,1.47,1.76,2.32,2.72];
const boardZ=1.53;
function holeAt(x,z){
  const col=Math.round(x/.29)+24;
  const row=holeRows.reduce((best,r,i)=>Math.abs(z-boardZ-r)<Math.abs(z-boardZ-holeRows[best])?i:best,0);
  if(col<0||col>=49||Math.abs(z-boardZ-holeRows[row])>.205)return null;
  return '@'+col+','+row;
}
function holePoint(hole){
  const [col,row]=hole.slice(1).split(',').map(Number);
  return vec((col-24)*.29,.24,holeRows[row]+boardZ);
}
function terminalName(code){
  if(!code.startsWith('@'))return code;
  const [col,row]=code.slice(1).split(',').map(Number);
  const name=['Top + rail','Top − rail','A','B','C','D','E','F','G','H','I','J','Bottom − rail','Bottom + rail'][row];
  return name+(name.length>1?' · ':'')+(col+1);
}
const highlight=document.createElementNS('http://www.w3.org/2000/svg','svg');
highlight.setAttribute('aria-hidden','true');
highlight.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
const strip=document.createElementNS(highlight.namespaceURI,'line');
strip.setAttribute('stroke','#00b58f');strip.setAttribute('opacity','.46');strip.setAttribute('stroke-linecap','round');
highlight.append(strip);stage.insertBefore(highlight,$('markers'));
function clearStrip(){highlight.style.display='none';surface.title='';}
function hoverStrip(e){
  if(!isBread()||action||mode!=='move'||e.target!==surface){clearStrip();return;}
  const p=onPlane(e);
  ray.ray.intersectPlane(new T.Plane(vec(0,1,0),-.23),p);
  const code=holeAt(p.x,p.z);
  if(!code){clearStrip();return;}
  const [col,row]=code.slice(1).split(',').map(Number);
  const rail=row<2||row>11;
  const from=rail?[0,row]:[col,row<7?2:7],to=rail?[48,row]:[col,row<7?6:11];
  const [x1,y1]=project(holePoint('@'+from)),[x2,y2]=project(holePoint('@'+to));
  for(const [k,v] of Object.entries({x1,y1,x2,y2,'stroke-width':Math.max(4,.25*stage.clientWidth/(camera.right-camera.left))}))strip.setAttribute(k,v);
  highlight.style.display='block';surface.title=terminalName(code);
}
stage.addEventListener('pointermove',hoverStrip);
stage.addEventListener('pointerleave',clearStrip);
stage.addEventListener('pointerdown',clearStrip);
function holeStrip(hole){
  const [col,row]=hole.slice(1).split(',').map(Number);
  return row<2||row>11?'rail '+row:'strip '+col+' '+(row<7?'top':'bottom');
}
function implicitConnections(){
  if(!isBread())return [];
  const edges=[];
  for(const [id,{point,card}] of pins){
    if(kindFor(card)!=='discrete')continue;
    const hole=holeAt(point.x,point.z);
    if(hole)edges.push([id,holeStrip(hole)]);
  }
  for(const [a,b] of activeBench.wires)for(const p of [a,b])if(p.startsWith('@'))edges.push([p,holeStrip(p)]);
  return edges;
}
function layoutBase(){
  if(base)disposeModel(base);
  base=group(scene);
  if(isBread()){
    box(base,0,.09,boardZ,15.4,.22,6.3,ivory,.09);
    decal(base,0,.205,boardZ,15.2,6.12,baseTexture,true);
  }
  if(subject==='DEC'){
    box(base,0,.07,0,15.7,.27,9.4,0x2a4961,.13);
    box(base,0,.21,0,15.48,.06,9.2,0x135477,.08);
    for(const x of [-7.43,7.43])for(const z of [-4.27,4.27])cylinder(base,x,.266,z,.108,.045,steel);
    for(let i=0;i<6;i++){
      const x=(i%3-1)*4.93,z=i<3?-1.22:1.31;
      box(base,x,.266,z,4.71,.07,1.98,0x173348,.09);
      for(let j=0;j<8;j++)for(const s of [-1,1]){
        box(base,x+(j-3.5)*.54,.314,z+s*.71,.18,.04,.19,steel);
        box(base,x+(j-3.5)*.54,.34,z+s*.71,.105,.02,.12,black);
      }
      decal(base,x,.326,z,2.55,.25,printText('IC SOCKET '+(i+1),'#b8d5e6'),true);
    }
    for(const s of [-1,1])box(base,0,.28,s*3.53,14.6,.09,1.84,0x0c3858,.07);
  }
}
function trainer(g,card){
  const source=card.id==='TRAINER',d=source?-1:1,n=card.terminals.length,step=Math.min(1.28,11.1/n);
  decal(g,-5.92,.18,0,2.04,.34,printText(source?'INPUTS':'OUTPUTS','#ffffff'),true);
  card.terminals.forEach(([pin],i)=>{
    const x=(i-(n-1)/2)*step+1;
    cylinder(g,x,.19,-d*.45,.19,.125,pin==='5V'?0xce332b:pin==='GND'?black:steel);
    mark(g,pin,x,.27,-d*.45);
    if(source&&i>1){
      box(g,x,.2,d*.32,.54,.17,.74,black,.055);
      box(g,x,.34,d*.32+(activeBench.bits[pin]?-.12:.12),.46,.18,.38,0xd7e4eb,.04);
    }else if(!source)cylinder(g,x,.235,d*.32,.21,.2,0x41605a);
  });
}
function makeModel(card){
  if(kindFor(card)!=='fixed')return modelFor(card,kindFor(card));
  const g=group();g.userData={id:card.id,ports:new Map()};trainer(g,card);return g;
}
function projectedModel(card,pos){
  const g=makeModel(card);
  g.position.set(pos.x,pos.y||0,pos.z);g.rotation.y=pos.rot||0;g.updateMatrixWorld();
  return g;
}
function addShadow(g,card){
  if(kindFor(card)==='fixed')return;
  const width=kindFor(card)==='discrete'?1.9:card.id==='TEE'?5.6:4.7;
  const shadow=decal(g,0,.009,0,width,width*.76,(ctx,w,h)=>{
    ctx.scale(w,h);
    const shade=ctx.createRadialGradient(.53,.52,.03,.53,.52,.51);
    shade.addColorStop(0,'#23344a55');shade.addColorStop(.65,'#25364822');shade.addColorStop(1,'#26374800');
    ctx.fillStyle=shade;ctx.fillRect(0,0,1,1);
  },true);
}
function rebuild(){
  for(const g of mounted.values())disposeModel(g);
  mounted.clear();labels.length=0;pins.clear();$('markers').replaceChildren();
  for(const [id,pos] of activeBench.positions){
    const card=cardById(id),kind=kindFor(card),g=projectedModel(card,pos);
    addShadow(g,card);scene.add(g);mounted.set(id,g);
    const compact=['fixed','discrete','chip'].includes(kind);
    if(kind!=='fixed'){
      const title=element('button',compact?id:card.label,'partlabel');
      title.dataset.part=id;title.title=card.label;
      title.onclick=()=>selectPart(id);
      const above=kind==='chip'||kind==='discrete';
      const labelPos=vec(0,0,above?(kind==='chip'||card.terminals.length>3?-1.08:-.56):id==='TEE'?2.94:kind==='stand'?1.15:kind==='block'?1.1:isBread()?-1.38:1.82);
      labelPos.add(g.position);
      if(id==='TEE')labelPos.x+=.66;
      placeLabel(title,labelPos,0,above||isBread()?-7:17);
    }
    for(const [pin,port] of g.userData.ports){
      const code=id+'.'+pin,point=g.localToWorld(port.local.clone());
      const name=card.terminals.find(([p])=>p===pin)?.[1]||pin;
      const node=element('button',compact?pin:undefined,'pin'+(compact?' compact':''));
      if(kind==='discrete'&&card.terminals.length>=3)node.classList.add('dense');
      node.dataset.pin=code;node.title=id+' · '+name;node.setAttribute('aria-label',code+' · '+name);
      node.onclick=()=>connect(code);
      pins.set(code,{point,node,card});
      placeLabel(node,point);
      if(!compact)placeLabel(element('span',port.label,'pintext'),point,port.dx,port.dy);
      if(kind==='fixed'&&(id==='LED'||!['5V','GND'].includes(pin))){
        const b=element('button','0','pinLed');b.dataset.signal=pin;b.dataset.io=id;
        if(id==='TRAINER')b.onclick=()=>toggleInput(pin);else b.disabled=true;
        placeLabel(b,point.clone().add(vec(0,.13,id==='TRAINER'?-.79:.79)));
      }
    }
  }
  renderWires();renderSelection();render();
}
function endpoint(code){return code.startsWith('@')?holePoint(code):pins.get(code)?.point;}
function routeCable(codeA,codeB,type,color,index){
  const a=endpoint(codeA),b=endpoint(codeB),g=group(cables);
  const board=isBoard(),jumper=type==='Jumper',coax=type==='Coaxial',thick=coax||type==='BNC probe';
  const r=jumper?.031:thick?.065:.047;
  const dist=a.distanceTo(b),side=index%2?1:-1;
  const lift=jumper?.21:thick?.42:.28;
  function exit(code){
    const [id,pin]=code.split('.'),model=mounted.get(id);
    let dir=vec(0,0,1);
    if(!model||['discrete','fixed','chip'].includes(kindFor(cardById(id))))return vec(0,1,0);
    if(id==='TEE')dir=[null,vec(-1),vec(1),vec(0,0,1),vec(0,1,0)][pin];
    else if(id==='DEV'||id==='PAD'||kindFor(cardById(id))==='block')dir=vec(Math.sign(model.userData.ports.get(pin).local.x));
    else if(id==='LINE'&&pin==='PROBE')dir=vec(0,1,0);
    else if(kindFor(cardById(id))==='stand')dir=vec(id==='TX'?-1:1);
    return dir.applyQuaternion(model.quaternion);
  }
  function plug(p,code){
    const dir=exit(code),tip=p.clone().addScaledVector(dir,lift);
    const collar=p.clone().addScaledVector(dir,.11);
    const small=code.startsWith('@')||pins.get(code)?.card&&kindFor(pins.get(code).card)==='discrete';
    if(code.startsWith('TEE.')){
      const adaptor=group(g,...p.toArray());
      adaptor.quaternion.setFromUnitVectors(vec(0,0,1),dir);
      box(adaptor,0,0,.044,1.03,.7,.13,steel,.04);
      cylinder(adaptor,0,0,.143,.23,.12,gold,'z',6);
    }
    rod(g,p,collar,r*(small?1.3:2.05),coax?gold:steel);
    rod(g,collar,tip,r*(small?1.24:1.67),thick?black:color);
    if(type==='Crocodile clip'&&small){
      box(g,p.x,p.y+.15,p.z,.105,.23,.105,steel).rotation.z=.39;
      box(g,p.x+.045,p.y+.23,p.z,.114,.18,.119,color).rotation.z=-.32;
    }
    if(type==='BNC probe'&&!small)rod(g,collar,collar.clone().lerp(tip,.55),.139,steel);
    if(type==='Banana'&&!small)rod(g,collar,tip,.117,color);
    return {tip,tangent:tip.clone().addScaledVector(dir,Math.min(.33,dist*.11))};
  }
  if(type==='Waveguide'){
    function guide(u,v){
      const delta=v.clone().sub(u);
      if(delta.length()<.001)return;
      const m=box(g,...u.clone().lerp(v,.5).toArray(),.42,.29,delta.length()+.05,blue);
      m.quaternion.setFromUnitVectors(vec(0,0,1),delta.normalize());
    }
    if(codeA.startsWith('KLY')||codeB.startsWith('KLY')){
      const start=codeA.startsWith('KLY')?a:b,end=start===a?b:a;
      const elbow=vec(end.x-.42,end.y,start.z+.42),bend=vec(elbow.x,end.y,end.z);
      guide(start,elbow);guide(elbow,bend);guide(bend,end);
    }else guide(a,b);
    return;
  }
  const pa=plug(a,codeA),pb=plug(b,codeB);
  const offset=vec(b.z-a.z,0,a.x-b.x).normalize().multiplyScalar(side*Math.min(board?.49:1.05,.086*dist+.038*(index%4)));
  const mid=pa.tangent.clone().lerp(pb.tangent,.5).add(offset);
  mid.y=board?Math.max(a.y,b.y)+lift+.36+.089*(index%4):Math.max(.16,Math.min(a.y,b.y)-.22);
  let through=[mid];
  const tee=mounted.get('TEE');
  if(tee&&(codeA.startsWith('TEE.')||codeB.startsWith('TEE.'))){
    const reverse=codeB.startsWith('TEE.'),from=reverse?pb.tangent:pa.tangent,to=reverse?pa.tangent:pb.tangent;
    const c=tee.position;
    if(from.y>3){
      const p=from.clone().lerp(to,.38);p.y=from.y-.08;
      const q=from.clone().lerp(to,.74);q.y=Math.max(1.48,to.y+.84);
      through=[p,q];
    }else{
      // Carry leads around the flanges, even when the port faces away from the meter.
      const sa=Math.atan2(from.z-c.z,from.x-c.x),ta=Math.atan2(to.z-c.z,to.x-c.x);
      const delta=Math.atan2(Math.sin(ta-sa),Math.cos(ta-sa));
      if(Math.abs(delta)>.85){
        const n=Math.ceil(Math.abs(delta)*2.35);through=[];
        for(let i=1;i<n;i++){
          const phi=sa+delta*i/n;
          const radius=3.34+.18*(index%3);
          through.push(vec(c.x+Math.cos(phi)*radius,.32+.5*(1-i/n),c.z+Math.sin(phi)*radius));
        }
      }
    }
    if(reverse)through.reverse();
  }else if(!board&&dist>3){
    const p=pa.tangent.clone().lerp(mid,.54),q=pb.tangent.clone().lerp(mid,.54);
    p.y=Math.max(.23,p.y);q.y=Math.max(.23,q.y);
    if(mounted.has('DEV')){
      const c=mounted.get('DEV').position;
      for(const v of [p,q,mid])if(Math.hypot(v.x-c.x,v.z-c.z)<2.9)v.y=Math.max(.64,v.y);
      if(codeA.startsWith('TERM')&&pb.tip.x>c.x||codeB.startsWith('TERM')&&pa.tip.x>c.x){
        const reverse=codeB.startsWith('TERM');
        const start=reverse?pb.tip:pa.tip,end=reverse?pa.tip:pb.tip;
        const t=reverse?q:p,u=reverse?p:q;
        t.set(start.x+1.1,.22,start.z+.18);mid.set(c.x,.23,c.z+2.2);
        u.set(end.x+.26,.33,c.z+1.34);
      }
    }
    if(current.id==='1'){
      const reverse=codeA==='LINE.PROBE',m=reverse?pb.tip:pa.tip;
      const gap=m.x+(m.x<0?3.88:1.04);
      (reverse?q:p).set(gap,.22,m.z-.04);mid.set(gap,.34,2.15);
      (reverse?p:q).set(gap,.96,.92);
    }
    through=[p,mid,q];
  }
  const points=[pa.tip,pa.tangent,...through,pb.tangent,pb.tip];
  const tube=new T.TubeGeometry(new T.CatmullRomCurve3(points),48,r,8,false);
  const cable=body(g,tube,color,0,0,0);
  cable.userData.tube=true;cable.userData.route=points;
}
function renderWires(){
  while(cables.children.length)disposeModel(cables.children[0]);
  for(const {node} of pins.values())node.classList.remove('wired','selected');
  activeBench.wires.forEach(([a,b,type,color],i)=>{
    if(endpoint(a)&&endpoint(b))routeCable(a,b,type,parseInt(color.slice(1),16),i);
    for(const code of [a,b]){
      const node=pins.get(code)?.node;
      if(node){node.classList.add('wired');node.style.setProperty('--wire',color);}
    }
  });
  pins.get(selectedPin)?.node.classList.add('selected');
  render();
}
function selectPart(id){selectedPart=id;renderSelection();}
function renderSelection(){
  const area=$('focus');area.replaceChildren();
  const card=cardById(selectedPart);
  area.hidden=!card||!mounted.has(selectedPart)||kindFor(card)==='fixed';
  if(area.hidden)return;
  area.append(element('span',card.label));
  const add=(symbol,label,fn)=>{
    const b=element('button',symbol);b.title=label;b.setAttribute('aria-label',label);b.onclick=fn;area.append(b);
  };
  if(kindFor(card)!=='chip'&&kindFor(card)!=='stand'){
    add('↻','Rotate component',()=>{
      const p=activeBench.positions.get(card.id);
      movePart(card.id,p.x,p.z,p.rot+(kindFor(card)==='discrete'?Math.PI:Math.PI/4));
    });
  }
  add('−','Return to library',()=>removePart(card.id));
  add('×','Deselect',()=>selectPart(null));
}
function hitPart(e){
  if(e.target.dataset.part)return e.target.dataset.part;
  onPlane(e);
  const hit=ray.intersectObjects([...mounted.values()],true).find(h=>!h.object.material.transparent);
  let g=hit?.object;
  while(g&&!g.userData.id)g=g.parent;
  return g?.userData.id;
}
stage.addEventListener('pointerdown',e=>{
  if(e.target.closest('button:not(.partlabel),#focus,#media,#view,#mode'))return;
  const id=hitPart(e),p=activeBench.positions.get(id);
  if(mode==='move'&&!e.target.dataset.part){
    const r=stage.getBoundingClientRect();
    for(const g of mounted.values()){
      const k=g.userData.knob;
      if(!k?.name)continue;
      const [x,y]=project(g.localToWorld(k.point.clone()));
      if(Math.hypot(e.clientX-r.left-x,e.clientY-r.top-y)<Math.max(7,k.radius*r.width/(camera.right-camera.left))){
        action={kind:'tune',name:k.name,x:e.clientX,y:e.clientY,start:values[k.name]};
        stage.setPointerCapture(e.pointerId);
        notify(settings[k.name].label+' · Drag vertically to tune');return;
      }
    }
  }
  const kind=mode==='move'&&p&&kindFor(cardById(id))!=='fixed'?'part':mode;
  action={kind,id,x:e.clientX,y:e.clientY,origin:onPlane(e),p,startYaw:yaw,startPitch:pitch,moved:false};
  stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove',e=>{
  if(!action)return;
  const a=action,dx=e.clientX-a.x,dy=e.clientY-a.y;
  if(!a.moved&&Math.hypot(dx,dy)<4)return;
  a.moved=true;
  if(a.kind==='tune'){
    const spec=settings[a.name];
    changeField(a.name,a.start-dy*(e.shiftKey?spec.step/4:(spec.max-spec.min)/180));
    notify(spec.label+' · '+values[a.name]+' '+(spec.unit||''));
  }else if(a.kind==='orbit'){
    yaw=a.startYaw-dx*.009;pitch=Math.max(18,Math.min(89.9,a.startPitch+dy*.32));view();
  }else if(a.kind==='part'){
    const delta=onPlane(e).sub(a.origin),g=mounted.get(a.id);
    const next=vec(a.p.x+delta.x,a.p.y||0,a.p.z+delta.z);
    const offset=next.clone().sub(g.position);
    for(const l of labels)if(l.node.dataset.part===a.id||l.node.dataset.pin?.startsWith(a.id+'.'))l.point.add(offset);
    g.position.copy(next);renderWires();
  }else{
    viewCenter.add(a.origin.clone().sub(onPlane(e)));view();
  }
});
stage.addEventListener('pointerup',e=>{
  const a=action;if(!a)return;action=null;
  if(a.kind==='tune')return;
  if(a.kind==='part'){
    const g=mounted.get(a.id);selectPart(a.id);
    if(a.moved)movePart(a.id,g.position.x,g.position.z,a.p.rot);
  }else if(!a.moved&&mode==='move'){
    const p=onPlane(e);
    if(isBread())ray.ray.intersectPlane(new T.Plane(vec(0,1,0),-.23),p);
    const hole=isBread()&&holeAt(p.x,p.z);
    if(hole)connect(hole);
    else {selectedPin=null;selectPart(null);renderWires();refresh();}
  }
});
stage.addEventListener('pointercancel',()=>{action=null;rebuild();});
stage.ondragover=e=>e.preventDefault();
stage.ondrop=e=>{
  e.preventDefault();
  const id=e.dataTransfer.getData('text/plain'),p=onPlane(e);
  if(cardById(id))movePart(id,p.x,p.z);
};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    selectedPin=null;selectPart(null);document.body.classList.remove('wide');setMode('move');renderWires();refresh();
  }
});

// Orthographic Canvas2D projection for browsers with hardware acceleration disabled.
// It uses the same scene, camera and picking coordinates as the WebGL view.
function projectScene(scene,cam,target){
  const ctx=target.getContext('2d');
  if(!ctx)return;
  scene.updateMatrixWorld(true);cam.updateMatrixWorld(true);
  const w=target.width,h=target.height,scale=w*cam.zoom/(cam.right-cam.left);
  ctx.clearRect(0,0,w,h);
  const jobs=[];
  function screen(p){
    const v=p.clone().project(cam);return [(v.x+1)*w*.5,(1-v.y)*h*.5,v.z];
  }
  function path(points){
    ctx.beginPath();
    for(const p of points)ctx.lineTo(p[0],p[1]);
  }
  scene.traverse(m=>{
    if(!m.isMesh)return;
    const mat=m.material,geo=m.geometry;
    const local=(x,y,z)=>screen(vec(x,y,z).applyMatrix4(m.matrixWorld));
    const [x,y,z]=local(0,0,0);
    const paint=mat.color.getStyle();
    const job=(fn,depth=z)=>jobs.push({depth,fn});
    if(m.userData.dynamic){
      const a=local(-.5,.5,0),b=local(.5,.5,0),c=local(-.5,-.5,0);
      job(()=>{
        ctx.save();
        ctx.transform(b[0]-a[0],b[1]-a[1],c[0]-a[0],c[1]-a[1],a[0],a[1]);
        ctx.drawImage(mat.map.image,0,0,1,1);ctx.restore();
      });
    }else if(m.userData.route||geo.type==='TorusGeometry'){
      const points=m.userData.route?.map(screen)||Array.from({length:60},(_,i)=>local(geo.parameters.radius*Math.cos(i*TAU/59),geo.parameters.radius*Math.sin(i*TAU/59),0));
      job(()=>{path(points);ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=paint;ctx.lineWidth=Math.max(1,(geo.parameters.radius&&m.userData.route?geo.parameters.radius:geo.parameters.tube)*2*scale);ctx.stroke();},m.userData.route?-1:z);
    }else if(geo.type==='CylinderGeometry'){
      const a=local(0,-.5,0),b=local(0,.5,0);
      job(()=>{path([a,b]);ctx.strokeStyle=paint;ctx.lineCap='round';ctx.lineWidth=Math.max(.65,m.scale.x*scale*2);ctx.stroke();});
    }else{
      if(!geo.boundingBox)geo.computeBoundingBox();
      const lo=geo.boundingBox.min,hi=geo.boundingBox.max;
      const vertices=Array.from({length:8},(_,i)=>local(i&1?hi.x:lo.x,i&2?hi.y:lo.y,i&4?hi.z:lo.z));
      for(const [indexes,shade] of [[[0,1,5,4],.26],[[2,6,7,3],0],[[0,4,6,2],.17],[[1,3,7,5],.24],[[0,2,3,1],.16],[[4,5,7,6],.07]]){
        const pts=indexes.map(i=>vertices[i]),[a,b,c]=pts;
        if((b[0]-a[0])*(c[1]-a[1])>(b[1]-a[1])*(c[0]-a[0]))continue;
        job(()=>{path(pts);ctx.closePath();ctx.fillStyle=paint;ctx.fill();ctx.fillStyle='rgba(12,27,53,'+shade+')';ctx.fill();},pts.reduce((d,p)=>d+p[2]/4,0));
      }
    }
  });
  jobs.sort((a,b)=>b.depth-a.depth).forEach(j=>j.fn());
}
