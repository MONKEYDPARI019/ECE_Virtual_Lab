// Distances on the bench are display units. RF propagation uses the calibrated stand scale.
const T=THREE;
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const steel=0x97a5b7,black=0x1c2939,ivory=0xf5f6f1,gold=0xefa944,blue=0x1464bd,pcb=0x197c71,copper=0xffbd60;
const geoCache=new Map(),paints=new Map();
function geometry(key,create){
  if(!geoCache.has(key))geoCache.set(key,create());
  return geoCache.get(key);
}
function solid(color){
  if(typeof color!=='number')return color;
  if(!paints.has(color))paints.set(color,new T.MeshStandardMaterial({color,roughness:.47,metalness:[steel,copper,gold].includes(color)?.38:.09}));
  return paints.get(color);
}
function group(parent,x=0,y=0,z=0){
  const g=new T.Group();
  if(parent)parent.add(g);
  g.position.set(x,y,z);return g;
}
function body(g,geo,color,x,y,z){
  const m=new T.Mesh(geo,solid(color));m.position.set(x,y,z);g.add(m);return m;
}
function box(g,x,y,z,w,h,d,c,r=0){
  if(r){
    return body(g,geometry([w,h,d,r].join(),()=>new T.RoundedBoxGeometry(w,h,d,2,r)),c,x,y,z);
  }
  const m=body(g,geometry('box',()=>new T.BoxGeometry()),c,x,y,z);m.scale.set(w,h,d);return m;
}
function cylinder(g,x,y,z,r,h,c,axis='y',sides=24){
  const m=body(g,geometry('c'+sides,()=>new T.CylinderGeometry(1,1,1,sides)),c,x,y,z);
  m.scale.set(r,h,r);
  if(axis==='z')m.rotation.x=Math.PI/2;
  if(axis==='x')m.rotation.z=Math.PI/2;
  return m;
}
function rod(g,a,b,r,c){
  const delta=b.clone().sub(a),center=a.clone().lerp(b,.5);
  const m=cylinder(g,...center.toArray(),r,delta.length(),c);
  m.quaternion.setFromUnitVectors(vec(0,1,0),delta.normalize());return m;
}
function decal(g,x,y,z,w,h,paint,flat=false){
  const c=document.createElement('canvas');c.width=640;c.height=Math.max(60,Math.round(640*h/w));
  const ctx=c.getContext('2d'),texture=new T.CanvasTexture(c);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const mat=new T.MeshBasicMaterial({map:texture,transparent:true,side:T.DoubleSide});
  const m=body(g,geometry('plane',()=>new T.PlaneGeometry()),mat,x,y,z);
  m.scale.set(w,h,1);if(flat)m.rotation.x=-Math.PI/2;
  m.userData.dynamic=true;
  function update(fn){ctx.clearRect(0,0,c.width,c.height);fn(ctx,c.width,c.height);texture.needsUpdate=true;}
  update(paint);return update;
}
function printText(text,color='#17263b'){
  return (ctx,w,h)=>{
    ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+Math.floor(h*.81)+'px Arial';
    ctx.fillText(text,w/2,h*.53,w*.98);
  };
}
function disposeModel(g){
  g.traverse(m=>{
    if(m.userData.dynamic){m.material.map.dispose();m.material.dispose();}
    if(m.userData.tube)m.geometry.dispose();
  });
  g.removeFromParent();
}
function mark(g,pin,x,y,z,label=pin,dx=0,dy=19){
  g.userData.ports.set(String(pin),{local:vec(x,y,z),label,dx,dy});
}
function jack(g,pin,x,y,z,c=gold,label=pin){
  cylinder(g,x,y,z,.154,.1,black,'z',6);cylinder(g,x,y,z+.1,.118,.17,c,'z');
  cylinder(g,x,y,z+.19,.077,.03,black,'z');cylinder(g,x,y,z+.215,.025,.05,gold,'z');
  mark(g,pin,x,y,z+.225,label);
}
function knob(g,x,y,z,r){
  cylinder(g,x,y,z,r*1.08,.09,steel,'z');
  cylinder(g,x,y,z+.095,r,.21,black,'z',32);
  cylinder(g,x,y,z+.215,r*.87,.055,0x495972,'z');
  for(let i=0;i<13;i++){
    const a=(i-6)*.34;
    box(g,x+Math.sin(a)*r*1.24,y+Math.cos(a)*r*1.24,z+.012,.018,.06,.015,black).rotation.z=-a;
  }
  const dial=group(g,x,y,z+.247);
  box(dial,0,r*.55,0,.041,r*.63,.02,ivory);return dial;
}
function tuningFor(id){
  const names={RF:['pin','f'],KLY:['f'],VS:['gain'],CTRL:['cv'],GEN:['frequency','f'],MSG:['fm'],CAR:['fc'],VNA:['target'],FIELD:['angle'],ATT:['att'],LINE:['pos'],FREQ:['tune'],RX:['angle'],TX:['txRoll'],POT:['threshold']};
  return names[id]?.find(n=>settings[n]&&!settings[n].options);
}
function instrument(g,card){
  const id=card.id,vswr=id==='VS',scope=id==='CRO';
  for(const x of [-1.47,1.47])for(const z of [-.77,.77])box(g,x,.1,z,.42,.2,.34,black,.04);
  box(g,0,.95,0,3.8,1.68,2.26,0x96a7ba,.14);
  box(g,0,.98,0,3.73,1.68,2.08,0xd2dbe4,.105);
  box(g,0,.94,1.1,3.68,1.55,.17,ivory,.065);
  for(const x of [-1.83,1.83]){
    box(g,x,.95,1.04,.17,1.67,.34,0x465972,.065);
    for(let i=0;i<2;i++)cylinder(g,x,.32+i*1.24,1.223,.036,.02,steel,'z');
  }
  for(let i=0;i<18;i++)box(g,(i-8.5)*.148,1.823,-.46,.061,.014,.58,0x66788a);
  decal(g,-.49,1.51,1.196,2.18,.15,printText(card.label.toUpperCase()));
  box(g,-.55,1.015,1.212,2.13,.75,.105,black,.045);
  const update=decal(g,-.55,1.02,1.271,1.98,.615,()=>{});
  const dial=knob(g,1.19,1.105,1.2,.31);
  const tuner=tuningFor(id);
  if(tuner)g.userData.knob={name:tuner,point:dial.position,radius:.4};
  for(let i=0;i<3;i++)box(g,.72+i*.34,.54,1.22,.25,.146,.109,i===0?0x1b72b5:steel,.025);
  const led=cylinder(g,1.56,1.53,1.205,.065,.06,black,'z');
  card.terminals.forEach(([pin],i)=>jack(g,pin,-1.34+i*.67,.422,1.23,pin==='GND'?black:pin==='+'?0xeb4039:gold));
  let screenKey;
  g.userData.read=()=>{
    const on=values.power==='On';
    led.material=solid(on?0x39d977:0x6b7786);
    if(tuner){
      const spec=settings[tuner];
      dial.rotation.z=(.5-(values[tuner]-spec.min)/(spec.max-spec.min))*4.1;
    }
    const reading=deviceReading(id);
    const key=on+'|'+reading+'|'+(vswr&&otherEnd('VS.IN')?meterFraction():0);
    if(!scope&&screenKey===key)return;
    screenKey=key;
    update((ctx,w,h)=>{
      ctx.fillStyle=vswr?'#fffae7':'#0a2129';ctx.fillRect(0,0,w,h);
      if(vswr){
        ctx.strokeStyle='#16273d';ctx.lineWidth=3;
        for(let i=0;i<=40;i++){
          const a=(i-20)*.036;
          ctx.beginPath();ctx.moveTo(w/2+Math.sin(a)*375,408-Math.cos(a)*375);
          ctx.lineTo(w/2+Math.sin(a)*(i%5?360:340),408-Math.cos(a)*(i%5?360:340));ctx.stroke();
        }
        ctx.fillStyle='#26384b';ctx.font='bold 34px Arial';ctx.fillText('VSWR     dB',224,149);
        const a=((otherEnd('VS.IN')?meterFraction():0)-.5)*1.44;ctx.beginPath();ctx.moveTo(w/2,408);ctx.lineTo(w/2+Math.sin(a)*388,408-Math.cos(a)*388);ctx.lineWidth=7;ctx.strokeStyle='#d13830';ctx.stroke();
      }else if(scope){
        ctx.strokeStyle='#335062';ctx.lineWidth=2;
        for(let x=0;x<w;x+=40)ctx.strokeRect(x,0,40,h);
        for(let y=0;y<h;y+=40)ctx.strokeRect(0,y,w,40);
        const points=last?.plot.series?.[1]?.points||last?.plot.series?.[0]?.points;
        if(points){
          const peak=Math.max(...points.map(p=>Math.abs(p[1])))||1;
          ctx.strokeStyle='#65ffce';ctx.lineWidth=4;ctx.beginPath();
          points.forEach((p,i)=>ctx.lineTo(i*w/points.length,h/2-p[1]/peak*h*.42));ctx.stroke();
        }
      }else printText(reading,on?'#67f6da':'#63a69f')(ctx,w,h);
    });
  };
  g.userData.read();
}
function teeModel(g){
  const navy=0x11467f;
  box(g,0,1,0,1.1,.82,1.1,blue,.055);
  // Rotate each branch from its local flange axis.
  for(let n=1;n<=4;n++){
    const arm=group(g,0,1,0);
    if(n===1||n===2)arm.rotation.y=n===1?-Math.PI/2:Math.PI/2;
    if(n===4)arm.rotation.x=-Math.PI/2;
    const l=n===4?1.66:2.03;
    box(arm,0,0,l/2,1.05,.77,l,blue,.039);
    box(arm,0,0,l-.26,1.16,.9,.14,navy,.025);
    box(arm,0,0,l,1.63,1.46,.29,blue,.065);
    box(arm,0,0,l+.154,1.52,1.36,.043,0x91add0,.025);
    box(arm,0,0,l+.18,1.07,.73,.056,gold);
    box(arm,0,0,l+.213,.92,.56,.06,0x13253d);
    box(arm,0,-.22,l+.249,.9,.09,.02,0x385370);
    for(const x of [-.61,.61])for(const y of [-.49,.49]){
      cylinder(arm,x,y,l+.18,.101,.074,steel,'z',8);
      cylinder(arm,x,y,l+.225,.06,.023,black,'z',6);
    }
    const p=vec(0,0,l+.26).applyQuaternion(arm.quaternion).add(arm.position);
    mark(g,''+n,...p.toArray(),['','1','2','3 · H','4 · E'][n],n===1?-20:n===2?20:0,n===4?-23:n===3?22:4);
    g.userData.ports.get(String(n)).orientation=arm.quaternion.clone();
  }
  for(let x of [-1.05,1.05])decal(g,x,1.39,0,.8,.25,printText(x<0?'P1':'P2','#ffffff'),true);
  for(let x of [-1.34,1.34])box(g,x,.33,0,.25,.65,.7,navy,.035);
}
// Origin of IN is the mating face. The body extends along local +Z.
function waveguideLoad(g,id){
  const navy=0x164575,flange=0x247ac9;
  box(g,0,.73,-.78,1.63,1.46,.23,flange,.05);
  box(g,0,.73,-.912,1.53,1.36,.045,steel,.025);
  box(g,0,.73,-.939,1.04,.71,.017,gold);
  box(g,0,.73,-.952,.92,.56,.015,black);
  for(const x of [-.61,.61])for(const y of [.24,1.22]){
    cylinder(g,x,y,-.94,.094,.035,black,'z');
    cylinder(g,x,y,-.625,.104,.095,steel,'z',6);
    cylinder(g,x,y,-.57,.044,.022,black,'z',6);
  }
  box(g,0,.73,.14,1.18,.96,1.69,navy,.055);
  for(let i=0;i<7;i++)box(g,0,.73,-.45+i*.21,1.28,1.06,.073,flange,.02);
  box(g,0,.73,.987,1.24,1,.12,navy,.035);
  box(g,0,1.263,.12,.98,.036,.58,ivory,.012);
  decal(g,0,1.284,.12,.89,.29,(ctx,w,h)=>{
    ctx.translate(w,h);ctx.rotate(Math.PI);printText('WR90 · '+id[1])(ctx,w,h);
  },true);
  decal(g,0,.72,1.05,.9,.27,printText('LOAD '+id[1],'#fff'));
  mark(g,'IN',0,.73,-.96);
}
function boardModel(g,card){
  const ring=card.label.includes('Ring'),patch=card.id==='PATCH',divider=card.label.includes('divider');
  const w=patch?5:4,h=patch?4:2.95;
  box(g,0,.14,0,w,.22,h,pcb,.055);box(g,0,.033,0,w-.05,.038,h-.05,copper);
  for(const x of [-1,1])for(const z of [-1,1]){
    cylinder(g,x*(w/2-.19),.265,z*(h/2-.19),.094,.035,gold);
    cylinder(g,x*(w/2-.19),.29,z*(h/2-.19),.06,.018,black);
  }
  const trace=(x,z,a,b,c=copper)=>box(g,x,.269,z,a,.03,b,c);
  if(ring){
    const r=values.r*.069;
    const ringMesh=body(g,new T.TorusGeometry(r,values.w*.055,10,72),copper,0,.275,0);
    ringMesh.userData.tube=true;ringMesh.rotation.x=-Math.PI/2;
    for(const side of [-1,1])trace(side*(1+r/2+.13),0,2-r-.26,.17);
  }else if(patch){
    const data=patchLab(values,Number(current.id)).row;
    const a=3.6,b=Math.min(2.85,3.6*data['Length (mm)']/data['Width (mm)']);
    trace(0,-.16,a,b);
    if(current.id!=='10'){
      const inset=Math.min(b*.85,values.feed*.1);
      trace(0,b/2-.16-inset/2,.55,inset,pcb);
      box(g,0,.302,(2+b/2-.16-inset)/2,.23,.02,2-b/2+.16+inset,copper);
    }else cylinder(g,0,.315,b/2-.16-values.feed*.1,.12,.12,gold);
    if(values.slot==='U-slot'){
      const side=1.35-values.gap*.09,t=values.slotWidth*.08;
      for(const x of [-side,side])box(g,x,.298,-.38,t,.02,b*.47,pcb);
      box(g,0,.298,-.38+b*.235,side*2+t,.02,t,pcb);
    }
  }else if(divider){
    trace(-1.53,0,.94,.17);
    for(const sign of [-1,1]){
      trace(-1.06,sign*.39,.16,.86);trace(.47,sign*.78,3.06,.14);
    }
    trace(1,0,.11,1.59);box(g,1,.336,0,.28,.14,.52,black);
  }else{
    const y=values.kind==='Parallel coupled'?.19:.75;
    for(const s of [-1,1]){
      trace(0,s*y,3,.2);
      for(const x of [-1.46,1.46]){
        trace(x,s*(.75+y)/2,.2,.75-y+.2);trace(Math.sign(x)*1.73,s*.75,.54,.2);
      }
    }
    if(y>.2)for(const x of [-.85,.85])trace(x,0,.17,1.55);
  }
  decal(g,0,.31,-h/2+.2,w*.65,.19,printText(card.label.toUpperCase(),'white'),true);
  card.terminals.forEach(([p],i)=>{
    const side=i===0||i===3?-1:1, z=patch?2:ring||divider&&!i?0:divider?(i===1?-.78:.78):i<2?-.75:.75;
    if(patch){jack(g,p,0,.2,z);return;}
    cylinder(g,side*2.19,.21,z,.17,.44,gold,'x',8);
    cylinder(g,side*2.48,.21,z,.12,.2,steel,'x');
    mark(g,p,side*2.59,.21,z,p,side*20,0);
  });
}
function stand(g,card){
  const tx=card.id==='TX',dir=tx?1:-1;
  g.userData.knob={name:tuningFor(card.id),point:vec(0,3,0),radius:.48};
  for(let i=0;i<3;i++){
    const a=i*TAU/3,foot=vec(Math.sin(a)*.95,.05,Math.cos(a)*.95);
    rod(g,vec(0,1.24,0),foot,.064,steel);cylinder(g,...foot.toArray(),.115,.12,black);
  }
  cylinder(g,0,1.63,0,.085,2.52,steel);
  cylinder(g,0,1.27,0,.18,.33,black);
  cylinder(g,0,2.07,0,.14,.23,blue);
  cylinder(g,0,2.45,0,.52,.095,black);
  for(let i=0;i<36;i++)box(g,.445*Math.sin(i*rad*10),2.504,.445*Math.cos(i*rad*10),.022,.012,.075,ivory).rotation.y=i*rad*10;
  const turn=group(g,0,2.99,0);
  const antenna=group(turn);
  g.userData.read=()=>{
    turn.rotation.y=-(tx?values.txYaw:values.angle)*rad;
    turn.rotation.z=dir*(tx?values.txPitch:values.rxPitch)*rad;
    antenna.rotation.x=(tx?values.txRoll:values.rxRoll)*rad;
  };
  g.userData.read();
  box(antenna,0,0,0,.42,.35,.45,black,.05);
  const yagi=values.kind==='Printed Yagi';
  box(antenna,0,0,0,yagi?2.13:.76,.084,1.85,pcb,.04);
  box(antenna,0,.058,0,yagi?2:.72,.03,.078,copper);
  for(let i=0;i<(yagi?6:1);i++)box(antenna,yagi?dir*(i*.355-.92):0,.058,0,.086,.045,1.72-i*.14,copper);
  cylinder(g,-dir*.21,2.51,0,.13,.42,gold,'x');
  mark(g,'RF',-dir*.45,2.51,0,'RF',-dir*17,17);
}
function arrayModel(g){
  const n=values.elements||1,step=Math.min(.7,4.8/Math.max(1,n-1))*(.6+.4*(values.spacing||.5)/1.5);
  const h=values.length?parseFloat(values.length)*3:1.65;
  box(g,0,.16,0,Math.max(1.5,(n-1)*step+.6),.25,.92,0x294458,.08);
  for(let i=0;i<n;i++){
    const x=(i-(n-1)/2)*step;
    cylinder(g,x,.75,-.18,.053,1.1,steel);
    box(g,x,1.3,0,.16,.2,.48,black);
    for(const d of [-1,1])cylinder(g,x,1.3+d*(h*.25+.08),.18,.045,h/2,gold);
  }
  jack(g,'OUT',0,.17,.49);
}
const railX=cm=>(cm-5)*.17;
function slidingProbe(g){
  box(g,0,.95,0,1.96,.06,.19,black);
  for(const z of [-.24,.24])cylinder(g,0,1.01,z,.045,1.96,steel,'x');
  decal(g,0,.939,.366,1.75,.13,(ctx,w,h)=>{
    ctx.fillStyle='#eff4fc';ctx.fillRect(0,0,w,h);ctx.fillStyle='#243143';
    for(let i=0;i<=50;i++)ctx.fillRect(8+i*(w-16)/50,0,i%5?3:5,h*(i%5?.39:.9));
  },true);
  const slider=group(g);
  box(slider,0,1.1,0,.44,.21,.68,0xff982a,.033);
  box(slider,0,1.21,.24,.04,.02,.24,black);
  cylinder(slider,0,1.42,0,.135,.47,steel);
  cylinder(slider,0,1.57,0,.205,.28,black);
  for(let i=0;i<3;i++)cylinder(slider,0,1.48+i*.077,0,.214,.021,0x74879e);
  cylinder(slider,0,1.84,0,.12,.28,gold);
  mark(g,'PROBE',0,1.99,0,'PROBE',0,-18);
  const knob={name:'pos',point:vec(0,1.29,0),radius:.38};
  g.userData.knob=knob;
  g.userData.slide=cm=>{
    slider.position.x=knob.point.x=g.userData.ports.get('PROBE').local.x=railX(cm);
  };
  g.userData.slide(values.pos);
}
function benchModule(g,card){
  const id=card.id;
  if(id==='SRC')arrayModel(g);
  else if(id==='LA'||id==='LB')waveguideLoad(g,id);
  else if(id==='TERM'){
    for(let i=0;i<2;i++){
      const x=(i-.5)*1.6;
      cylinder(g,x,.39,-.16,.342,1.38,black,'z');
      for(let j=0;j<10;j++)cylinder(g,x,.39,-.8+j*.116,.394,.058,0x394858,'z');
      cylinder(g,x,.39,.61,.27,.33,gold,'z',6);jack(g,i?'B':'A',x,.39,.83);
      decal(g,x,.8,-.13,.61,.18,printText('50 Ω','white'),true);
    }
  }else if(id==='PAD'){
    cylinder(g,0,.31,0,.31,1.8,black,'x');
    for(const sign of [-1,1]){
      cylinder(g,sign*.95,.31,0,.26,.47,gold,'x',6);mark(g,sign===1?'OUT':'IN',sign*1.22,.31,0);
    }
    decal(g,0,.64,0,1.08,.22,printText('3 dB','white'),true);
  }else if(id==='FIBRE'){
    for(let i=0;i<3;i++){
      const loop=body(g,geometry('fiber',()=>new T.TorusGeometry(.91,.072,8,58)),0xf38520,0,.09+i*.141,0);
      loop.rotation.x=Math.PI/2;
    }
    for(const s of [-1,1]){box(g,s*.86,.23,.72,.26,.3,.67,black);mark(g,s<0?'A':'B',s*.86,.23,1.05);}
  }else if(['ISO','LINE','FREQ','ATT','LOAD'].includes(id)){
    box(g,0,.59,0,2.4,.68,.87,blue,.04);
    for(const s of [-1,1])box(g,1.07*s,.61,0,.22,1.22,1.38,blue,.045);
    if(id==='LINE')slidingProbe(g);
    if(['ATT','FREQ'].includes(id)){
      const x=0;
      cylinder(g,x,1.38,0,.22,1.2,steel);cylinder(g,x,1.88,0,.292,.41,black);
      for(let i=0;i<9;i++)cylinder(g,x,1.03+i*.066,0,.23,.014,black);
      g.userData.knob={name:tuningFor(id),point:vec(x,1.8,0),radius:.35};
      const pointer=group(g,x,2.09,0);
      box(pointer,0,0,-.15,.036,.03,.24,ivory);
      g.userData.read=()=>{pointer.rotation.y=values[tuningFor(id)]*1.5;};
    }
    mark(g,'IN',-1.13,.6,0,'IN',0,18);
    if(id!=='LOAD')mark(g,'OUT',1.13,.6,0,'OUT',0,-18);
  }else instrument(g,card);
}
function chip(g,card,step=.56){
  const sparse=card.label.includes('741')&&step===.29;
  const num=sparse?8:card.terminals.length,half=Math.ceil(num/2),width=half*step;
  const depth=step<.4?.79:1.18;
  box(g,0,.39,0,width,.4,depth,0x232933,.074);
  cylinder(g,-width/2+.16,.592,depth*.29,.058,.014,steel);
  decal(g,0,.598,0,width*.83,step<.4?.21:.31,printText(card.label.split(' · ')[0],'#edf1ef'),true);
  card.terminals.forEach(([p,name],i)=>{
    if(sparse)i=Number(p)-1;
    const sign=i<half?1:-1,x=((sign===1?i:num-1-i)-(half-1)/2)*step,z=sign*(depth/2+.14);
    box(g,x,.3,z-sign*.08,.1,.12,.3,steel);box(g,x,.175,z,.1,.3,.11,steel);
    mark(g,p,x,.29,z,p,0,sign*10);
  });
}
function discrete(g,card){
  const id=card.id;
  if(card.terminals.length>3){chip(g,card,.29);return;}
  if(id==='GND'){
    cylinder(g,0,.12,0,.26,.18,steel);cylinder(g,0,.29,0,.235,.23,black,'y',10);
    cylinder(g,0,.407,0,.13,.02,gold);mark(g,'0',0,.42,0);return;
  }
  if(id==='POT'){
    box(g,0,.35,0,.79,.45,.49,blue,.04);
    cylinder(g,0,.63,0,.19,.14,gold);
    const knob=group(g,0,.705,0);
    box(knob,0,0,0,.32,.03,.04,black);
    g.userData.read=()=>{knob.rotation.y=values.threshold*1.5;};
    g.userData.knob={name:tuningFor(id),point:vec(0,.65,0),radius:.18};
  }else if(card.terminals.length===3){
    cylinder(g,0,.57,0,.3,.57,black);box(g,0,.56,.19,.48,.55,.16,black);
    cylinder(g,0,.87,0,.232,.035,steel);
  }else if(id.startsWith('C')){
    cylinder(g,0,.58,0,.273,.79,blue);cylinder(g,0,.985,0,.25,.04,steel);box(g,0,1.01,0,.34,.02,.03,black);
  }else if(id.startsWith('D')){
    cylinder(g,0,.33,0,.158,.88,black,'x');cylinder(g,.28,.33,0,.161,.102,ivory,'x');
  }else if(id.startsWith('L')){
    for(let i=-4;i<=4;i++)cylinder(g,i*.11,.34,0,.239,.094,0xc46f29,'x');
  }else{
    cylinder(g,0,.33,0,.17,.92,0xe7c385,'x');
    [0x7c3518,0x202529,0xcf342f,gold].forEach((c,i)=>cylinder(g,-.32+i*.21,.33,0,.175,.08,c,'x'));
  }
  card.terminals.forEach(([p],i)=>{
    const x=(i-(card.terminals.length-1)/2)*(card.terminals.length===3?.29:.87);
    rod(g,vec(0,.33,0),vec(x,.33,0),.03,steel);cylinder(g,x,.16,0,.03,.32,steel);
    mark(g,p,x,.1,0,p);
  });
}
function modelFor(card,kind){
  const g=group();g.userData={ports:new Map(),id:card.id};
  if(kind==='chip')chip(g,card);
  else if(kind==='discrete')discrete(g,card);
  else if(kind==='block'){
    box(g,0,.35,0,2.7,.64,1.5,0xf8fbff,.08);
    box(g,0,.682,-.57,2.66,.025,.22,blue);
    decal(g,0,.69,0,2.36,.32,printText(card.label),true);
    for(const [p] of card.terminals)mark(g,p,p==='IN'?-1.36:1.36,.4,0,p);
  }else if(kind==='stand')stand(g,card);
  else if(card.id==='TEE')teeModel(g);
  else if(['DEV','PATCH'].includes(card.id))boardModel(g,card);
  else benchModule(g,card);
  return g;
}
