const icons={
  book:'M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',
  down:'m6 9 6 6 6-6',power:'M12 2v10 M6 5a9 9 0 1 0 12 0',
  reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 6 5 5',
  undo:'M9 5 3 11l6 6M4 11h10a7 7 0 0 1 7 7',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  expand:'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',pointer:'m4 3 16 10-7 1-3 7z',
  orbit:'M6 6c8-6 13 2 11 10s-9 8-11-2c-1-3-1-5 0-8ZM2 14c1 4 11 2 16-1s5-8-3-7C8 6 1 10 2 14Z',
  hand:'M6 13V6a2 2 0 0 1 4 0v4-6a2 2 0 0 1 4 0v6-4a2 2 0 0 1 4 0v5-2a1.6 1.6 0 0 1 3 0v6a7 7 0 0 1-7 7H9l-7-8c-1-2 1-4 4-1Z',
  minus:'M5 12h14',plus:'M5 12h14M12 5v14',cube:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  wire:'M4 3v5m-2-2h4v3H2zM4 9v3c0 6 8 6 8 0s8-6 8 0v3m-2 0h4v3h-4zM20 18v4',
  list:'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',close:'m6 6 12 12M6 18 18 6',
  wave:'M2 12h5l3-9 4 18 3-9h5',table:'M3 4h18v16H3zM3 10h18M3 15h18M10 10v10',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',check:'m4 12 5 5L20 6'
};
function icon(name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.classList.add('ico');svg.setAttribute('aria-hidden','true');
  const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',icons[name]);svg.append(p);return svg;
}
document.querySelectorAll('[data-icon]').forEach(n=>n.prepend(icon(n.dataset.icon)));
const courses={
  DEC:['DEC','Digital Electronics Circuits','22ECL33','III',dec],
  AEC:['AEC','Analog Electronic Circuits','22ECL32','III',aec],
  C1:['Comm I','Communication Systems I','22ECL52','V',com1],
  COM:['Comm II','Communication Systems II','21ECL63','VI',circuits]
};
let subject='COM',activeBench,settings={},meterValue=null,meterName='',meterText='';
const benches=new Map(),recent=new Map();
const isBread=()=>subject==='AEC'||subject==='C1'&&current.number<=6;
const isBoard=()=>isBread()||subject==='DEC';
const rfLab=()=>subject==='COM'&&['1','2','3','4a','4b','6'].includes(current.id);
const isLoad=id=>current.id==='2'&&(id==='LA'||id==='LB');
const attachedTo=port=>['LA','LB'].find(id=>activeBench.positions.get(id)?.dock===port);
const standYaw=()=>{
  const tx=activeBench.positions.get('TX'),rx=activeBench.positions.get('RX');
  return tx&&rx?Math.atan2(tx.z-rx.z,rx.x-tx.x):0;
};
const cardById=id=>activeBench.config.cards.find(c=>c.id===id);
const allPins=()=>activeBench.config.cards.flatMap(card=>card.terminals.map(([p])=>endpointId(card,p)));
const numberLabel=c=>String(c.number??c.id).toUpperCase().padStart(2,'0');
const isInstrument=id=>(id!=='RF'||subject==='COM')&&['RF','MTR','VS','KLY','GEN','CRO','PSU','DC','MSG','CAR','CTRL','INV','VNA','JIG','OSC'].includes(id);
function kindFor(card){
  if(subject==='DEC')return ['LED','TRAINER'].includes(card.id)?'fixed':'chip';
  if(activeBench.config.blocks)return 'block';
  if(isBread()&&!isInstrument(card.id))return 'discrete';
  if(current.id==='6'&&['TX','RX'].includes(card.id))return 'stand';
  return 'part';
}
function buildConfig(){
  if(active().bench)return active().bench;
  const id=current.id;
  let config=commPatch(id,variant);
  if(rfLab()){
    config.cards=config.cards.map(c=>c.id==='MTR'?terminalPart('MTR','RF power meter','IN'):c);
    config.cards.push(terminalPart('VS','VSWR meter','IN'));
  }else if(['10','11','12'].includes(id)){
    config=coaxBench([terminalPart('VNA','Network analyzer','OUT'),terminalPart('PATCH',current.label,'RF')],'VNA.OUT PATCH.RF');
  }else if(!config){
    config=coaxBench([terminalPart('SRC',id==='7'?'Wave source':id==='8'?'Dipole':'Linear array','OUT'),terminalPart('FIELD',id==='7'?'Field probe':'Pattern analyzer','IN')],'SRC.OUT FIELD.IN');
    config.blocks=id==='7';
  }
  return config;
}
function setupFields(){
  const fields={...current.setup,...active().controls};
  for(const field of ['power','path','det','port','route','link'])delete fields[field];
  if(current.id==='2')delete fields.input;
  if(current.id!=='1'&&rfLab())delete fields.load;
  if(current.id==='6'){
    delete fields.plane;
    Object.assign(fields,{txRoll:range('TX roll',-180,180,1,0,'°'),rxRoll:range('RX roll',-180,180,1,0,'°'),txYaw:range('TX yaw',-180,180,1,0,'°'),txPitch:range('TX pitch',-90,90,1,0,'°'),rxPitch:range('RX pitch',-90,90,1,0,'°'),
      medium:pick('Propagation medium',['Free space','Absorbing medium']),attenuation:range('Medium attenuation',0,12,.1,2,'dB/m')});
  }
  if(rfLab()){
    if(['3','4a','4b'].includes(current.id))fields.level=range('RF level',-30,5,.5,-10,'dBm');
    fields.gain=range('VSWR meter gain',-30,40,.5,0,'dB');
    fields.spanDB=range('Meter range',10,80,10,40,'dB');
  }
  if(current.id==='A5'||current.id==='A6')fields.frequency.max=current.id==='A5'?3000000:1000000;
  if(['4a','4b'].includes(current.id)){fields.gain.min=-50;fields.spanDB.value=80;}
  profile=conditionsFor(fields);
  return Object.assign(fields,profile.controls);
}
function makeBench(){
  const config=buildConfig(),v={power:'Off',...Object.fromEntries(Object.entries({...current.setup,...active().controls,...settings}).map(([n,s])=>[n,s.value]))};
  const bench={config,values:v,positions:new Map(),wires:[],ticks:0,bits:{},memory:{},history:[]};
  return bench;
}
function defaultLocation(card,index){
  const id=card.id,kind=kindFor(card);
  if(kind==='fixed')return {x:0,y:.24,z:id==='LED'?3.56:-3.56,rot:0};
  if(kind==='chip'){
    const n=activeBench.config.cards.filter(c=>kindFor(c)==='chip').indexOf(card);
    return {x:(n%3-1)*4.93,y:.33,z:n<3?-1.22:1.31,rot:0};
  }
  if(isBread()){
    if(kind==='discrete'){
      const parts=activeBench.config.cards.filter(c=>kindFor(c)==='discrete');
      const chips=parts.filter(c=>c.terminals.length>3);
      if(chips.includes(card))return {x:(-20.5+chips.indexOf(card)*9)*.29,z:boardZ,y:.235,rot:0};
      const n=parts.filter(c=>!chips.includes(c)).indexOf(card);
      const cols=6-chips.length;
      return {x:(-20.5+(n%cols+chips.length)*8)*.29,z:boardZ+[-1.47,1.47,-.6,.6][Math.floor(n/cols)],rot:0,y:.235};
    }
    const instruments=activeBench.config.cards.filter(c=>kindFor(c)==='part'),i=instruments.indexOf(card);
    return {x:(i-(instruments.length-1)/2)*3.94,z:-3.52,rot:0};
  }
  let map={};
  if(current.id==='1')map={KLY:[-4.72,-4.16,0],ISO:[-7.4,0,0],ATT:[-3.7,0,0],FREQ:[0,0,0],LINE:[3.7,0,0],LOAD:[7.4,0,0],MTR:[-3.65,4.33,0],VS:[3.65,4.33,0]};
  if(['8','9'].includes(current.id))map={SRC:[-2.75,0,0],FIELD:[3.7,0,0]};
  if(current.id==='2')map={RF:[-5.6,-3.55,.14],MTR:[5.3,-3.32,-.17],TEE:[0,.4,-.56],LA:[-6.8,3,2.56],LB:[-4.05,3,2.56],VS:[6.2,3.48,-.09]};
  if(['3','4a','4b'].includes(current.id))map={RF:[-5,-3,.12],MTR:[5,-3,-.12],DEV:[0,1,-.29],TERM:[-4.9,3.65,.14],PAD:[-4.8,.53,-.25],VS:[5,3.35,-.13]};
  if(id==='PATCH'||id==='VNA')map={VNA:[-4.43,-.3,.18],PATCH:[2,.52,-.4]};
  if(current.id==='6')map={RF:[-5,3.45,.1],MTR:[5,3.45,-.1],TX:[-2,-.45,0],RX:[2,-.45,0],PAD:[0,3.4,0],VS:[-5.6,-3.65,.16]};
  const count=activeBench.config.cards.length,cols=count>6?4:count>2?3:2;
  const [x,z,rot]=map[id]||[(index%cols-(cols-1)/2)*Math.min(4.75,15/cols),count<=cols?0:index<cols?-2.5:2.1,0];
  return {x,z,rot};
}
function layOut(empty=false){
  activeBench.positions.clear();
  activeBench.config.cards.forEach((c,i)=>{
    const kind=kindFor(c);
    if(kind==='fixed'||!empty&&!['chip','discrete'].includes(kind))activeBench.positions.set(c.id,defaultLocation(c,i));
  });
}
function remember(){
  const b=activeBench;
  b.history.push({positions:new Map(b.positions),wires:b.wires.slice(),distance:values.distance,head:current.id==='6'?Object.fromEntries([...headFields('TX'),...headFields('RX')].map(k=>[k,values[k]])):null});
  if(b.history.length>100)b.history.shift();
}
function dockLoad(id,port){
  if(!isLoad(id)||!/^TEE\.[1-4]$/.test(port)||!pins.has(port))return false;
  if(attachedTo(port)===id){rebuild();refresh();return true;}
  if(attachedTo(port)||otherEnd(port)){
    notify('Port '+port.at(-1)+' is occupied. Use a free flange.');rebuild();refresh();return false;
  }
  const card=cardById(id);
  const saved=activeBench.positions.get(id)||defaultLocation(card);
  remember();
  activeBench.positions.set(id,{...saved,dock:port});
  selectedPart=id;changed();
  notify(card.label+' attached to port '+port.at(-1)+'. Drag it away to release.');
  return true;
}
function releaseLoad(id){
  const p=activeBench.positions.get(id);
  if(!p?.dock)return;
  const {dock,...rest}=p;
  activeBench.positions.set(id,rest);
}
function movePart(id,x,z,rotation){
  const card=cardById(id),kind=kindFor(card);
  if(kind==='fixed')return;
  const old=activeBench.positions.get(id),pos={x,z,rot:rotation??old?.rot??0,pitch:old?.pitch||0,roll:old?.roll||0};
  if(subject!=='COM'){pos.x=clamp(x,6.65);pos.z=clamp(z,4.35);}
  else constrainToView(id,pos);
  if(kind==='chip'){
    const slots=Array.from({length:6},(_,i)=>({x:(i%3-1)*4.93,z:i<3?-1.22:1.31,y:.33}));
    const available=slots.filter(p=>![...activeBench.positions].some(([key,v])=>id!==key&&v.x===p.x&&v.z===p.z));
    const dist=p=>Math.hypot(p.x-x,p.z-z);
    const slot=available.sort((a,b)=>dist(a)-dist(b))[0];
    if(!slot){notify('All six sockets are occupied.');rebuild();return;}
    Object.assign(pos,slot);
  }
  if(kind==='discrete'){
    const dip=card.terminals.length>3;
    const offset=card.terminals.length===2||dip&&(card.label.includes('741')||Math.ceil(card.terminals.length/2)%2===0)?.5:0;
    pos.x=clamp(Math.round(x/.29-offset),21)*.29+offset*.29;
    pos.y=.235;
    const rows=holeRows.slice(2,12);
    pos.z=boardZ+(dip?0:rows.reduce((a,b)=>Math.abs(z-boardZ-a)<Math.abs(z-boardZ-b)?a:b));
  }
  if(kind==='stand'){
    const other=activeBench.positions.get(id==='TX'?'RX':'TX');
    if(other){
      const dx=pos.x-other.x,dz=pos.z-other.z,len=Math.hypot(dx,dz);
      if(len<.01){notify('Separate the antenna stands.');rebuild();return;}
      const separation=Math.max(2.4,Math.min(12,Math.round(len/.4)*.4));
      pos.x=other.x+dx*separation/len;pos.z=other.z+dz*separation/len;
      if(len>12)notify('Maximum spacing is 3 m. Move the other tripod closer.');
    }
  }
  const collision=[...activeBench.positions].some(([key,v])=>{
    if(id===key||kindFor(cardById(key))==='fixed'||v.dock)return false;
    if(subject==='COM')return Math.hypot(pos.x-v.x,pos.z-v.z)<1.12;
    const tiny=kind==='discrete'||kindFor(cardById(key))==='discrete';
    return Math.abs(pos.x-v.x)<(tiny?1.45:2.28)&&Math.abs(pos.z-v.z)<(tiny?.49:1.56);
  });
  if(collision){notify('That space is occupied. Try a free position.');rebuild();return;}
  remember();activeBench.positions.set(id,pos);
  if(kind==='stand'&&activeBench.positions.has('TX')&&activeBench.positions.has('RX')){
    const tx=activeBench.positions.get('TX'),rx=activeBench.positions.get('RX');
    values.distance=Number((Math.hypot(tx.x-rx.x,tx.z-rx.z)/4).toFixed(1));syncField('distance');
  }
  selectedPart=id;changed();
}
function removePart(id){
  remember();activeBench.positions.delete(id);
  if(id==='TEE')for(const load of ['LA','LB'])releaseLoad(load);
  activeBench.wires=activeBench.wires.filter(([a,b])=>![a,b].some(t=>t.startsWith(id+'.')));
  selectedPart=null;changed();
}
function changed(){
  selectedPin=null;rebuild();updateLibrary();refresh();
}
$('undo').onclick=()=>{
  const item=activeBench.history.pop();if(!item)return;
  activeBench.positions=item.positions;activeBench.wires=item.wires;
  if(item.head)for(const [k,v] of Object.entries(item.head)){values[k]=v;syncField(k);}
  if(item.distance!==undefined){values.distance=item.distance;syncField('distance');}
  changed();
};
$('clearBench').onclick=()=>{remember();layOut(true);activeBench.wires=[];selectedPart=null;changed();};
function requiredCable(a,b){
  const pair=[a,b];
  if(activeBench.config.blocks)return 'Signal';
  if(subject==='DEC')return 'Jumper';
  if(current.id==='5'&&pair.some(p=>p.startsWith('FIBRE.')))return 'Optical fibre';
  if(current.id==='1'&&!pair.some(p=>/PROBE|MTR\.|VS\./.test(p)))return 'Waveguide';
  if(rfLab()||['10','11','12'].includes(current.id))return 'Coaxial';
  if(pair.some(p=>/^CRO\.CH/.test(p)))return 'BNC probe';
  if(pair.some(p=>/^(PSU|DC)\./.test(p)))return 'Banana';
  if(pair.some(p=>/^(GEN|MSG|CAR|CTRL)\.OUT/.test(p)))return 'Crocodile clip';
  return 'Jumper';
}
function leadColor(a,b){
  if(wireColor)return wireColor;
  const terminals=[a,b];
  if(terminals.some(p=>p.startsWith('GND.')||p.endsWith('.GND')))return palette[5];
  if(terminals.some(p=>p.endsWith('.5V')||p.endsWith('.+')))return palette[1];
  if(terminals.some(p=>p.endsWith('.-')))return palette[4];
  const shared=activeBench.wires.find(w=>w.slice(0,2).some(p=>terminals.includes(p)));
  if(shared)return shared[3];
  if(terminals.some(p=>p.startsWith('TERM')))return palette[5];
  if(terminals.some(p=>/^(MTR|VS)\.|^CRO\.CH2/.test(p)))return palette[2];
  if(terminals.some(p=>p.startsWith('RF.')))return palette[0];
  return palette[[0,2,3,4][activeBench.wires.length%4]];
}
function connect(code){
  if(isLoad(code.split('.')[0])||attachedTo(code)){notify('Drag the matched load onto a free flange.');return;}
  if(!selectedPin){selectedPin=code;renderWires();refresh();return;}
  if(selectedPin===code){selectedPin=null;renderWires();refresh();return;}
  const a=selectedPin,b=code,wires=activeBench.wires;
  const match=wires.findIndex(w=>w.slice(0,2).includes(a)&&w.slice(0,2).includes(b));
  if(match>=0){remember();wires.splice(match,1);}
  else{
    const expected=requiredCable(a,b),choice=$('cable').value;
    if(choice!=='Auto'&&choice!==expected&&!(expected==='Jumper'&&['Crocodile clip','Banana'].includes(choice))){
      notify('Use '+expected+' for this connection.');return;
    }
    if((rfLab()||expected==='Optical fibre'||expected==='Signal')&&wires.some(([u,v])=>[a,b].some(p=>p===u||p===v))){
      notify('Port in use. Remove the existing lead first.');return;
    }
    remember();wires.push([a,b,choice==='Auto'?expected:choice,leadColor(a,b)]);
  }
  selectedPin=null;renderWires();refresh();
}
function hasPair(a,b){return activeBench.wires.some(([x,y])=>x===a&&y===b||x===b&&y===a);}
function otherEnd(pin){
  const wire=activeBench.wires.find(([a,b])=>a===pin||b===pin);
  return wire&&(wire[0]===pin?wire[1]:wire[0]);
}
function rfConnections(){
  const id=current.id;
  values.load='Matched 50 Ω';
  const meter=otherEnd('VS.IN')?'VS.IN':'MTR.IN';
  const out=otherEnd(meter);
  if(id==='2'){
    const source=otherEnd('RF.OUT');
    const free=[ports[2],ports[0],ports[1],ports[3]].filter(p=>!attachedTo('TEE.'+p[0]));
    const detector=free.find(p=>'TEE.'+p[0]===out);
    values.input=free.find(p=>'TEE.'+p[0]===source)||free.find(p=>p!==detector);
    values.det=detector||free.find(p=>p!==values.input);
    if(free.length>2)values.load='Open';
  }else{
    values.path=hasPair('PAD.OUT',meter)?'Direct reference':'Device in circuit';
    if(id==='3'&&/^DEV\.[234]$/.test(out))values.port=current.setup.port.options[Number(out.at(-1))-2];
    if(id==='4b'){
      const src=otherEnd('PAD.OUT');
      values.route=current.setup.route.options.find(o=>o[0]===out?.at(-1)&&o[1]===src?.at(-1))||current.setup.route.options[0];
    }
  }
}
function referenceNets(){
  const config=activeBench.config;
  if(['2','3','4a','4b'].includes(current.id))rfConnections();
  if(current.id==='5')values.link='Connected';
  let nets=typeof config.nets==='function'?config.nets():config.nets;
  if(rfLab()){
    if(otherEnd('VS.IN'))nets=nets.map(net=>net.map(p=>p==='MTR.IN'?'VS.IN':p));
    if(current.id==='4b'&&otherEnd('TERM.B'))nets=nets.map(n=>n.map(p=>p==='TERM.A'?'TERM.B':p));
    if(nets.some(n=>n.includes('TERM.B'))&&nets.some(n=>n.includes('TERM.A'))){
      const a=nets.find(n=>n.includes('TERM.A')).find(p=>p!=='TERM.A');
      const b=nets.find(n=>n.includes('TERM.B')).find(p=>p!=='TERM.B');
      if(hasPair('TERM.B',a)||hasPair('TERM.A',b))nets=nets.map(n=>n.map(p=>p==='TERM.A'?'TERM.B':p==='TERM.B'?'TERM.A':p));
    }
  }
  return nets;
}
function checkPatch(){
  const nets=referenceNets(),expected=new Set(nets.flat());
  const edges=[...activeBench.wires,...implicitConnections()];
  const ids=[...allPins(),...edges.flatMap(([a,b])=>[a,b])];
  const root=connectivity(ids,edges);
  const missing=[...expected].find(p=>!pins.has(p));
  const used=new Map();
  let problem='',open='';
  $('reference').replaceChildren();
  for(const [i,net] of nets.entries()){
    const complete=net.every(p=>pins.has(p)&&root(p)===root(net[0]));
    const load=net.find(p=>isLoad(p.split('.')[0]));
    const instruction=load?'Fit load '+load[1]+' on '+net.find(p=>p!==load):net.join(' ↔ ');
    const row=element('div',(complete?'✓ ':'')+instruction,'net');
    if(complete)row.style.color='#007257';
    $('reference').append(row);
    if(!complete&&!open)open=net.find(p=>root(p)!==root(net[0]))||net[0];
    for(const pin of net){
      const node=root(pin);
      if(used.has(node)&&used.get(node)!==i)problem='Short circuit at '+pin+'. Check the shared nodes.';
      used.set(node,i);
    }
  }
  if(missing)return 'Place '+cardById(missing.split('.')[0])?.label+' from the library.';
  if(problem)return problem;
  if(current.id==='2'&&values.load==='Open')return 'Drag each matched load onto a free port. Wire the source and one meter.';
  if(activeBench.wires.some(w=>w.slice(0,2).some(p=>!p.startsWith('@')&&!expected.has(p))))return 'Check unused terminals and remove stray leads.';
  if(!activeBench.wires.length)return 'Select two terminals to connect them. Open Wiring guide for the pin list.';
  return open?'Open connection at '+open+'. Check the wiring guide.':'';
}
function deviceReading(id){
  if(id==='PSU'&&values.rail)return (current.id==='A12'?'±':'')+values.rail+' V';
  if(id==='PSU'&&values.bias!==undefined)return values.bias+' V';
  if(id==='DC'&&values.vcc)return values.vcc+' V';
  if(id==='RF')return current.id==='2'?values.pin+' dBm':fixed(values.f)+' GHz';
  if(id==='KLY')return fixed(values.f)+' GHz';
  if(id==='MTR'||id==='VS')return otherEnd(id+'.IN')?meterText||'— —':'— —';
  if(id==='DC')return current.id==='C2'||current.id==='C6'?'±12 V':'5.00 V';
  if(id==='CTRL')return values.cv+' V';
  if(id==='MSG')return values.fm+' Hz';
  if(id==='CAR')return values.fc+' Hz';
  if(id==='GEN')return (values.frequency||values.f||1000)+' Hz';
  if(id==='VNA')return values.target+' GHz';
  if(id==='TX')return '950 nm';
  if(id==='FIELD')return values.angle+'°';
  if(id==='LED')return '660 nm';
  return values.power==='On'?'ON':'OFF';
}
function meterFraction(){
  if(meterText==='Over range')return 1;
  if(meterValue===null)return 0;
  return Math.max(0,Math.min(1,1+meterValue/(values.spanDB||60)));
}
function evaluate(){
  const output=runExperiment();
  recordConditions(output.data);
  if(values.power==='On'&&conditionFault(values))output.error=conditionFault(values);
  return output;
}
function runExperiment(){
  const ex=active(),v=values,config=activeBench.config;
  let error=checkPatch();
  const on=v.power==='On';
  if(subject==='DEC'){
    const d=digitalRun(config);
    const fault=digitalEvaluate(config,activeBench.bits,activeBench).fault;
    if(on&&d.plot.levels.every(isBit)&&!fault&&activeBench.config.cards.every(c=>activeBench.positions.has(c.id)))return {data:d,error:''};
    return {data:d,error:fault||error||(on?'Check logic levels.':'Switch on the trainer.')};
  }
  if(!error&&!on)error='Connections complete. Switch on the power.';
  if(current.id==='6'){
    v.plane=Math.abs(v.rxRoll)===90?'H plane':v.rxRoll%180===0?'E plane':v.rxRoll+'° cut';
  }
  if(subject==='COM'&&!error)error=current.check?.(v)||'';
  const actual={...v};
  if(subject==='AEC'&&v.capError!==undefined)for(const k of ['c','c1','c2'])if(k in v)actual[k]*=1+v.capError/100;
  if(v.junction!==undefined)actual.vf=.7-.002*(v.junction-25);
  const data=ex.calc?ex.calc(actual):current.run(actual,variant);
  if(actual.vf!==undefined)data.readings.push(metric('Silicon knee',fixed(actual.vf,3)+' V'));
  if(subject==='AEC'&&v.capError!==undefined)for(const k of ['c','c1','c2'])if(k in v)data.readings.push(metric('Actual '+k.toUpperCase(),fixed(actual[k],3)+' '+settings[k].unit));
  if(['8','9'].includes(current.id)){
    const mm=C/(v.carrierMHz*1000)*(current.id==='8'?parseFloat(v.length):v.spacing);
    const label=current.id==='8'?'Dipole length (mm)':'Element spacing (mm)';
    data.readings.push(metric(label,fixed(mm)));data.row[label]=fixed(mm);
  }
  if(!error&&current.id==='6'){
    const far=2*(v.aperture/100)**2/(C/(v.f*1e9));
    if(v.distance<far)error='Move the antennas at least '+(Math.ceil(far*10)/10).toFixed(1)+' m apart for a far-field measurement.';
  }
  if(!error&&rfLab()){
    const vs=!!otherEnd('VS.IN');
    let power;
    if(current.id==='1')power=10*log(parseFloat(data.readings[0].value)/8);
    else if(current.id==='2')power=Number(data.row['Output (dBm)']);
    else if(current.id==='6')power=Number(data.row['Received (dBm)']);
    else{
      const loss=current.id==='4a'?-45-Number(data.row['Meter (dB)']):Number(data.row['Loss (dB)']);
      power=v.level-3-loss-v.leadLoss;
      data.row['RF level (dBm)']=v.level;
      data.readings=data.readings.filter(m=>!['Reference','Meter'].includes(m.label));
      delete data.row['Meter (dB)'];delete data.row['Reference (dB)'];
    }
    const indicated=vs?power+v.gain:power;
    const units=vs||current.id==='1'?' dB':' dBm';
    const title=vs?'VSWR meter · relative':current.id==='1'?'Relative power':'RF power meter';
    const reading=vs&&indicated>0?'Over range':vs&&indicated< -v.spanDB?'Below range':fixed(indicated)+units;
    data.readings.unshift(metric(title,reading));
    Object.assign(data.row,{'Instrument':title,'Indication':reading,'Gain (dB)':vs?v.gain:'','Range (dB)':vs?v.spanDB:''});
  }
  return {data,error};
}
function refresh(){
  const {data,error}=evaluate();
  last=error?null:data;
  meterName=rfLab()?(otherEnd('VS.IN')?'VSWR meter · dB':'RF power meter'):data.plot.name;
  meterText=last?data.readings[0].value:'— —';
  const n=parseFloat(meterText);
  meterValue=Number.isFinite(n)?n:null;
  const meter=$('meter');
  meter.replaceChildren(element('small',meterName),element('strong',meterText));
  if(rfLab()){
    const scale=element('div',undefined,'scale'),fill=element('b');
    fill.style.width=meterFraction()*100+'%';scale.append(fill);meter.append(scale);
  }
  const status=values.power==='Off'?'POWER OFF':error?'CHECK SETUP':rfLab()?data.readings[1].label+'  '+data.readings[1].value:data.readings[0].label;
  meter.append(element('p',status));
  $('state').textContent=selectedPin?'From '+terminalName(selectedPin)+' · Select the second terminal or press Esc.':error||(subject==='DEC'?data.readings.at(-1).value:'Live · Adjust the controls and record your measurements.');
  $('state').parentElement.classList.toggle('ready',!error);
  $('power').replaceChildren(icon('power'),values.power==='On'?'Power off':'Power on');
  $('power').setAttribute('aria-pressed',values.power==='On');
  $('record').disabled=!!error;$('undo').disabled=!activeBench.history.length;
  const count=activeBench.wires.length;
  $('leads').replaceChildren(icon('list'),count+' lead'+(count===1?'':'s'));
  $('instrument').replaceChildren(icon('wave'),data.plot.name);$('model').textContent=current.model;
  $('chart').setAttribute('aria-label',error||data.plot.name);
  draw(data.plot,error);
  $('legend').replaceChildren(...(error?[]:(data.plot.series||[]).map(s=>{
    const name=element('span'),bar=element('i');bar.style.background=colors[s.color];name.append(bar,s.name);return name;
  })));
  $('readings').replaceChildren(...(error?[]:data.readings.map(m=>{
    const cell=element('div',undefined,'reading');cell.append(element('small',m.label),element('strong',m.value));return cell;
  })));
  $('media').textContent=mediumLabel();
  const report=$('conditions').querySelector('.conditionStatus');
  if(report){
    report.textContent=conditionFault(values)||(error&&values.power==='On'?error:last?data.readings[0].label+' · '+meterText:mediumLabel());
    report.classList.toggle('warn',Boolean(conditionFault(values)||error&&values.power==='On'));
  }
  $('cuts').hidden=current.id!=='6';
  if(current.id==='6'){
    orientation?.sync();
    $('cutE').setAttribute('aria-pressed',values.txRoll===0&&values.rxRoll===0);
    $('cutH').setAttribute('aria-pressed',values.txRoll===90&&values.rxRoll===90);
  }
  if(subject==='DEC')for(const b of stage.querySelectorAll('.pinLed')){
    const id=b.dataset.signal,input=b.dataset.io==='TRAINER';
    const bit=input?(activeBench.bits[id]||0):last?.plot.levels[activeBench.config.outputs.indexOf(id)];
    b.textContent=id==='CLK'?'↑':bit??'–';b.classList.toggle('lit',!!bit&&values.power==='On');
    b.title=input?'Toggle '+id:'Output '+id;
  }
  for(const g of mounted.values())g.userData.read?.();
  render();
}
function mediumLabel(){
  if(subject==='DEC')return values.vcc+' V TTL';
  if(isBread())return values.junction!==undefined?'Silicon · '+values.junction+' °C':values.rail!==undefined?'Breadboard · '+(current.id==='A12'?'±':'')+values.rail+' V':values.vcc!==undefined?'Breadboard · '+values.vcc+' V':'Solderless board';
  if(subject==='C1')return 'Signal flow';
  if(current.id==='1'||current.id==='2')return 'Air-filled waveguide';
  if(current.id==='5')return variant===2?'Fibre · 660 nm':'Fibre · 950 nm';
  if(current.id==='7'&&values.waveEr!==1)return 'Dielectric · εr '+values.waveEr;
  if(['10','11','12'].includes(current.id))return 'Air · substrate εr '+values.er;
  if(current.id==='6')return values.medium+' · '+values.plane+(values.txRoll!==values.rxRoll?' · Roll mismatch':'');
  if(['3','4a','4b'].includes(current.id))return 'Microstrip';
  return 'Free space';
}
function toggleInput(pin){
  const btn=[...$('controls').querySelectorAll('button')].find(b=>pin==='CLK'?b.textContent==='Pulse clock':b.textContent===pin+' '+(activeBench.bits[pin]||0));
  btn?.click();

}
function syncField(name){
  const spec=settings[name],el=$('field-'+name);
  if(!el)return;
  el.value=values[name];
  if(spec.options)return;
  $('val-'+name).value=values[name];
  $('dial-'+name).style.setProperty('--deg',(-140+280*(values[name]-spec.min)/(spec.max-spec.min))+'deg');
}
function setPlane(degrees){
  remember();values.txRoll=values.rxRoll=degrees;
  syncField('txRoll');syncField('rxRoll');refresh();
  notify('TX and RX roll · '+degrees+'°');
}
$('cutE').onclick=()=>setPlane(0);
$('cutH').onclick=()=>setPlane(90);
function changeField(name,value){
  const spec=settings[name];
  if(!spec.options){
    if(value===''||!Number.isFinite(Number(value)))return syncField(name);
    value=Number((spec.min+Math.round((Number(value)-spec.min)/spec.step)*spec.step).toFixed(6));
    value=Math.min(spec.max,Math.max(spec.min,value));
  }
  values[name]=value;syncField(name);
  if(name==='distance'&&current.id==='6'){
    const tx=activeBench.positions.get('TX'),rx=activeBench.positions.get('RX');
    const yaw=standYaw(),x=tx&&rx?(tx.x+rx.x)/2:0,z=tx&&rx?(tx.z+rx.z)/2:-.45;
    for(const [id,sign] of [['TX',-1],['RX',1]]){
      const p=activeBench.positions.get(id);
      if(p)activeBench.positions.set(id,{...p,x:x+sign*2*value*Math.cos(yaw),z:z-sign*2*value*Math.sin(yaw)});
    }
  }
  if(name==='pos'&&current.id==='1')updateProbe();
  if(name==='medium')$('field-attenuation').closest('.field').hidden=value==='Free space';
  if(['length','elements','spacing','kind','distance','r','w','slot','gap','slotWidth','trim','feed','target','er','h'].includes(name)||name==='angle'&&current.id!=='6')rebuild();
  $('feedback').textContent='';refresh();
}
function renderField(name,spec,target=$('controls')){
  const field=element('div',undefined,'field'),head=element('div',undefined,'control-head');
  const label=element('label',spec.label+(spec.unit?' ('+spec.unit+')':''));
  const input=element(spec.options?'select':'input');
  input.id='field-'+name;label.htmlFor=input.id;head.append(label);field.append(head);
  if(spec.options){
    for(const choice of spec.options)input.append(new Option(choice,choice));
    input.onchange=()=>changeField(name,input.value);
    field.append(input);
  }else{
    const tuner=element('div',undefined,'tuner'),dial=element('div',undefined,'dial'),num=element('input',undefined,'output');
    input.type='range';num.type='number';num.id='val-'+name;
    num.setAttribute('aria-label',spec.label+' numeric value');
    for(const el of [input,num]){el.min=spec.min;el.max=spec.max;el.step=spec.step;}
    input.oninput=()=>changeField(name,input.value);
    num.onchange=()=>changeField(name,num.value);
    num.onkeydown=e=>{if(e.key==='Enter')num.blur();};
    dial.id='dial-'+name;dial.title='Drag up or down to tune. Hold Shift for fine adjustment.';
    dial.onpointerdown=e=>{
      dial.setPointerCapture(e.pointerId);
      const start=values[name],y=e.clientY;
      dial.onpointermove=ev=>changeField(name,start+(y-ev.clientY)*(ev.shiftKey?spec.step:(spec.max-spec.min)/160));
      dial.onlostpointercapture=()=>dial.onpointermove=null;
    };
    tuner.append(dial,input);head.append(num);field.append(tuner);
  }
  if(name==='attenuation'&&values.medium==='Free space')field.hidden=true;
  target.append(field);syncField(name);
}
function makeControls(){
  const box=$('controls');box.replaceChildren();buildConditions();
  if(subject==='DEC'){digitalControls(activeBench.config);return;}
  if(rfLab())box.append(element('h3','Instrument settings'));
  for(const [name,spec] of Object.entries(settings)){
    if(name in profile.controls)continue;
    if(name==='gain')box.append(element('h3','VSWR detector'));
    renderField(name,spec);
  }
  if(current.animate){
    const play=element('button','Play wave');play.onclick=()=>{
      if(timer){stopAnimation();play.textContent='Play wave';return;}
      play.textContent='Pause wave';timer=setInterval(()=>changeField('t',(values.t+.2)%40),75);
    };box.append(play);
  }
}
function openPanel(name){
  for(const b of document.querySelectorAll('[data-panel]')){
    b.setAttribute('aria-pressed',b.dataset.panel===name);$(b.dataset.panel).hidden=b.dataset.panel!==name;
  }
}
for(const b of document.querySelectorAll('[data-panel]'))b.onclick=()=>openPanel(b.dataset.panel);
function showPopup(title,...nodes){
  $('popupTitle').textContent=title;$('inside').replaceChildren(...nodes);$('popup').showModal();$('inside').scrollTop=0;
}
$('close').onclick=()=>$('popup').close();
$('popup').onclick=e=>{if(e.target===$('popup'))$('popup').close();};
$('choose').onclick=()=>{
  const options=[];
  courses[subject][4].forEach((c,i)=>{
    if(['C1','COM'].includes(subject)&&(!i||String(c.number??c.id)==='7'))options.push(element('h3',!i?'Part A · Hardware':'Part B · Software'));
    const b=element('button',numberLabel(c)+'　'+c.label);b.setAttribute('aria-pressed',current===c);
    b.onclick=()=>{$('popup').close();setActivity(c);};options.push(b);
  });
  showPopup('Choose experiment',...options);
};
$('manual').onclick=()=>{
  const notes=[
    'Conditions shows the manual starting point and optional model variations. Restore starting values keeps your leads and observations.',
    'Select a device and press 3D to rotate it about three axes. Seated parts have an inspection view. Rotate the Magic Tee to turn its attached loads. On the antenna bench the controls aim each head independently.',
    'Drag a device from the library or click it to place it. Drag its body to move it. Use Orbit to inspect the sides, or the cube for a top view.',
    'Click a terminal, then a second one. Repeat that pair to unplug it. The lead list lets you remove individual cables. Auto picks the lead to match the connector.',
    'Drag a front-panel tuning knob up or down to adjust a linked control. You can also use the knobs in Settings. Hold Shift for smaller steps. Each numeric readout also accepts a typed setting.',
    'Switch on power and check the graph below the bench. Record readings here and export them before reloading the page.'
  ];
  if(isBread())notes.push('Each five-hole column on either side of the centre gap shares one node. The four long power rails are separate. Click a hole or use the component terminal directly. Hover over a hole to see the connected strip. Zoom in to separate dense pins.');
  if(subject==='DEC')notes.push('Fit a chip in a free socket. Patch 5V, GND and the signal pins. Toggle the input switches on the trainer, then compare its LEDs with the truth table. Named terminals on functional modules correspond to signals.');
  if(rfLab())notes.push('Use one meter at a time. The power meter reports level. The VSWR instrument uses a detector and a relative dB scale. Set its range and adjust gain on the reference connection. A standing-wave ratio requires maximum and minimum readings on the slotted line.');
  const list=$('steps').cloneNode(true);list.removeAttribute('id');
  showPopup('Lab manual · '+courses[subject][2],element('h3',current.label+' · pp. '+current.pages),element('p',current.aim),element('p',profile.reference),list,element('p',current.note),
    element('h3','Using this bench'),...notes.map(s=>element('p',s)));
};
$('leads').onclick=()=>{
  const options=activeBench.wires.map(([a,b,type,color],i)=>{
    const btn=element('button','×　'+terminalName(a)+' ↔ '+terminalName(b)+' · '+type);btn.style.borderLeft='5px solid '+color;
    btn.onclick=()=>{remember();activeBench.wires.splice(i,1);changed();$('popup').close();};return btn;
  });
  if(!options.length)options.push(element('p','Select a pair of terminals on the workbench to add a lead.'));
  else{
    const clear=element('button','Remove all leads');clear.onclick=()=>{remember();activeBench.wires=[];changed();$('popup').close();};options.push(clear);
  }
  showPopup('Connected leads',...options);
};
for(const type of ['Auto','Jumper','Coaxial','BNC probe','Crocodile clip','Banana','Optical fibre','Waveguide','Signal'])$('cable').append(new Option(type==='Auto'?'Auto cable':type,type));
const automatic=element('button');
automatic.title='Automatic lead colours';automatic.setAttribute('aria-label',automatic.title);
automatic.style.background='conic-gradient('+palette.join(',')+')';
automatic.setAttribute('aria-pressed',true);
automatic.onclick=()=>{wireColor=null;for(const b of $('swatches').children)b.setAttribute('aria-pressed',b===automatic);};
$('swatches').append(automatic);
for(const [i,color] of palette.entries()){
  const b=element('button');b.style.background=color;b.title=['Blue','Red','Green','Orange','Purple','Black'][i]+' lead';
  b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',false);
  b.onclick=()=>{wireColor=color;for(const item of $('swatches').children)item.setAttribute('aria-pressed',b===item);};
  $('swatches').append(b);
}
$('power').onclick=()=>{values.power=values.power==='On'?'Off':'On';refresh();};
// The library thumbnails use the same geometry as the placed components.
const thumbnails=new Map();
function thumbnail(card){
  const key=card.label+'-'+kindFor(card);
  const c=element('canvas');c.width=150;c.height=126;
  const ctx=c.getContext('2d');
  if(!thumbnails.has(key)){
    const small=new T.Scene(),cam=new T.OrthographicCamera(-1,1,.84,-.84,.01,100);
    small.add(sun.clone(),rim.clone(),scene.children[0].clone());
    const g=makeModel(card);small.add(g);
    const kind=kindFor(card);
    let size=kind==='discrete'?1.17:card.id==='TEE'?3.12:card.id==='PAD'?1.52:kind==='block'?1.82:2.65;
    if(['PATCH','DEV'].includes(card.id))size=3.1;
    if(isLoad(card.id)){size=1.65;g.rotation.y=2.8;}
    if(kind==='stand')size=2.34;
    if(card.id==='SRC')size=3;
    cam.zoom=1/size;
    const center=kind==='stand'?1.56:kind==='discrete'?.4:kind==='chip'||card.id==='TERM'||card.id==='PAD'?.32:.83;
    cam.position.set(3,6+center,8);cam.lookAt(0,center,0);cam.updateProjectionMatrix();
    if(renderer){
      renderer.setSize(150,126,false);renderer.render(small,cam);ctx.drawImage(surface,0,0,150,126);
    }else projectScene(small,cam,c);
    thumbnails.set(key,c);disposeModel(g);
  }else if(thumbnails.has(key))ctx.drawImage(thumbnails.get(key),0,0);
  return c;
}
function updateLibrary(){
  for(const b of $('parts').querySelectorAll('button')){
    const present=activeBench.positions.has(b.dataset.part);
    const symbol=icon(present?'check':'plus');if(present)symbol.classList.add('placed');
    b.querySelector('.ico')?.remove();b.append(symbol);
    b.title=present?'Locate '+b.dataset.part:'Add '+b.dataset.part;
  }
}
function buildLibrary(){
  const parts=$('parts');parts.replaceChildren();
  const buckets=new Map();
  for(const card of activeBench.config.cards){
    const kind=kindFor(card);if(kind==='fixed')continue;
    const category=kind==='chip'?'Integrated circuits':kind==='discrete'?'Components':kind==='block'?'Signal blocks':isInstrument(card.id)?'Instruments':kind==='stand'?'Antenna stands':current.id==='5'?'Optics':'RF components';
    if(!buckets.has(category))buckets.set(category,[]);
    buckets.get(category).push(card);
  }
  for(const [title,cards] of buckets){
    const section=element('div');section.append(element('div',title,'libgroup'));
    for(const card of cards){
      const b=element('button',undefined,'libitem'),text=element('span',card.label);
      text.append(element('small',isLoad(card.id)?'WR90 · Snap to port':card.id+' · '+card.terminals.length+' pin'+(card.terminals.length===1?'':'s')));
      b.dataset.part=card.id;b.append(thumbnail(card),text);b.draggable=true;
      b.ondragstart=e=>{draggedCard=card.id;e.dataTransfer.setData('text/plain',card.id);};
      b.onclick=()=>{
        if(activeBench.positions.has(card.id)){selectPart(card.id);locatePart(card.id);notify(isLoad(card.id)?'Drop this load on a free Magic Tee flange.':card.label+' is on the bench. Drag its body to move it.');return;}
        const pos=defaultLocation(card,activeBench.config.cards.indexOf(card));
        movePart(card.id,pos.x,pos.z,pos.rot);
      };
      section.append(b);
    }
    parts.append(section);
  }
  updateLibrary();view();
}
$('search').oninput=()=>{
  const query=$('search').value.toLowerCase().trim();
  for(const section of $('parts').children){
    const buttons=[...section.querySelectorAll('button')];
    for(const b of buttons)b.hidden=!b.textContent.toLowerCase().includes(query);
    section.hidden=buttons.every(b=>b.hidden);
  }
};
function setActivity(next,part=0,reset=false){
  stopAnimation();current=next;variant=part;
  recent.set(subject,[current,part]);
  const hash='#'+subject+'/'+(current.number??current.id)+(part?'/'+(part+1):'');
  if(location.hash!==hash)history.replaceState(null,'',hash);
  document.title=current.label+' · '+courses[subject][0]+' | ECE Virtual Lab';
  settings=setupFields();selectedPin=null;selectedPart=null;action=null;
  const fresh=reset||!benches.has(key());
  if(fresh)benches.set(key(),makeBench());
  activeBench=benches.get(key());values=activeBench.values;
  if(fresh)layOut();
  const [,course,code,semester]=courses[subject];
  $('course').textContent=course+'  /  '+code+'  ·  Sem '+semester;
  $('expno').textContent=numberLabel(current);$('title').textContent=current.label;
  $('choose').title='Choose experiment';
  $('variant').replaceChildren(...(current.variants||[]).map((v,i)=>new Option(v.title,i)));
  $('variant').hidden=!(current.variants?.length>1);$('variant').value=part;
  $('boardName').textContent=subject==='DEC'?'Digital trainer kit':isBread()?'Breadboard':activeBench.config.blocks?'Signal workspace':'3D workbench';
  if(!renderer)$('boardName').textContent+=' · Canvas';
  $('aim').textContent=current.aim;$('note').textContent=current.note;
  const steps=active().steps.slice();
  if(current.id==='6')steps.splice(0,1,'Use matching antennas. Set AM at 1 kHz. Drag the stands to adjust separation. Drag the receiving antenna head vertically to rotate it.','Use E plane (both rolls 0°) or H plane (both 90°) above the bench. The solid trace follows the RX cut. Adjust the rolls separately to explore polarization loss.');
  if(current.id==='1')steps.splice(1,0,'Drag the orange carriage along its rail. Hold Shift for fine travel or use the probe control for an exact position.');
  if(rfLab())steps.push('Connect either MTR.IN or VS.IN to the detector port. Adjust VSWR meter gain and range on the reference path.');
  if(['3','4a','4b'].includes(current.id))steps.unshift('For reference, patch RF.OUT to PAD.IN and PAD.OUT directly to the meter. Keep the first lead and move the second to the device input. Patch its output to the same meter.');
  if(current.id==='2')steps.splice(1,0,'Drag each matched load onto a free flange until the port lights up. Release to attach. Drag a load away to remove it. Connect only the source and meter with coaxial leads.');
  $('steps').replaceChildren(...steps.map(s=>element('li',s)));
  $('search').value='';$('feedback').textContent='';$('cable').value='Auto';$('hint').textContent='';
  $('conditions').scrollTop=0;$('settings').scrollTop=0;$('guide').scrollTop=0;
  for(const b of $('subjects').children)b.setAttribute('aria-pressed',b.dataset.subject===subject);
  last=null;meterText='';meterValue=null;
  layoutBase();rebuild();makeControls();openPanel('settings');setMode('move');resetView();buildLibrary();refresh();drawLog();
}
$('variant').onchange=()=>setActivity(current,Number($('variant').value));
function showSubject(name){
  subject=name;
  const [c,i]=recent.get(name)||[courses[name][4][0],0];
  setActivity(c,i);
}
for(const [name,[short]] of Object.entries(courses)){
  const b=element('button',short);b.dataset.subject=name;b.onclick=()=>showSubject(name);$('subjects').append(b);
}
recent.set('COM',[circuits[1],0]);
recent.set('DEC',[dec[0],6]);
function openActivityLink(){
  const [s,num,item]=location.hash.slice(1).split('/');
  const course=Object.hasOwn(courses,s)?courses[s]:null;
  const activity=course?.[4].find(c=>String(c.number??c.id)===num);
  if(!activity){showSubject(course?s:'COM');return;}
  subject=s;
  const n=Number(item)-1;
  setActivity(activity,Number.isInteger(n)&&n>=0&&n<activity.variants?.length?n:0);
}
window.addEventListener('hashchange',openActivityLink);
openActivityLink();
window.addEventListener('resize',()=>{view();refresh();});
