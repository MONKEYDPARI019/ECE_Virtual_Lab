// Intrinsic Y-X-Z rotations for free hardware. On a tripod the boresight is ±X.
const axes = ['Yaw','Pitch','Roll'];
const headFields = id => id==='TX'?['txYaw','txPitch','txRoll']:['angle','rxPitch','rxRoll'];
const inspectOnly = card => ['discrete','chip','block'].includes(kindFor(card));
let orientation=null;
function applyPose(g,p){
  g.rotation.set(p.pitch||0,p.rot||0,p.roll||0,'YXZ');
  g.position.set(p.x,0,p.z);
  // Rest tilted hardware on its lowest physical corner. Ignore decals and shadows.
  if(p.pitch||p.roll){
    g.updateMatrixWorld(true);
    let floor=Infinity;
    g.traverse(m=>{
      if(!m.isMesh||m.material.transparent)return;
      if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
      const {min,max}=m.geometry.boundingBox,a=m.matrixWorld.elements;
      floor=Math.min(floor,a[13]+a[1]*(a[1]<0?max.x:min.x)+a[5]*(a[5]<0?max.y:min.y)+a[9]*(a[9]<0?max.z:min.z));
    });
    if(g.userData.id==='TEE'){
      for(const v of activeBench.positions.values())if(v.dock){
        const face=g.userData.ports.get(v.dock.at(-1));
        for(const x of [-.815,.815])for(const y of [-.73,.73])for(const z of [0,2.01]){
          const corner=vec(x,y,z).applyQuaternion(face.orientation).add(face.local);
          floor=Math.min(floor,corner.applyQuaternion(g.quaternion).y);
        }
      }
    }
    if(Number.isFinite(floor))g.position.y=-floor;
  }
  const shade=g.userData.shade;
  if(shade){
    shade.quaternion.copy(g.quaternion).invert();
    shade.position.set(0,-g.position.y/g.scale.y,0).applyQuaternion(shade.quaternion);
  }
  g.updateMatrixWorld(true);
}
function moveMarkers(id){
  const g=mounted.get(id),p=activeBench.positions.get(id);
  for(const [pin,port] of g.userData.ports)pins.get(id+'.'+pin).point.copy(g.localToWorld(port.local.clone()));
  const title=labels.find(l=>l.node.dataset.part===id);
  if(!title)return;
  if(p.dock)title.point.copy(g.localToWorld(vec(0,.73,.92)));
  else if(current.id==='1'&&isInstrument(id))title.point.copy(g.localToWorld(vec(0,1.84,-.07)));
  else title.point.y=g.position.y;
}
function rotateHardware(id,angles){
  const p=activeBench.positions.get(id),g=mounted.get(id);
  const next={...p,rot:angles[0]*rad,pitch:angles[1]*rad,roll:angles[2]*rad};
  activeBench.positions.set(id,next);
  applyPose(g,next);moveMarkers(id);
  if(id==='TEE')for(const [key,v] of activeBench.positions)if(v.dock){
    mate(mounted.get(key),v.dock);moveMarkers(key);
  }
  renderWires();$('undo').disabled=false;
}
function closeRotation(){
  if(orientation?.preview)disposeModel(orientation.preview);
  orientation=null;
  $('rotation').hidden=true;$('rotation').replaceChildren();
}
function showRotation(id){
  if(orientation?.id===id){closeRotation();return;}
  closeRotation();
  const card=cardById(id),pos=activeBench.positions.get(id),panel=$('rotation');
  const inspect=inspectOnly(card),head=kindFor(card)==='stand',keys=headFields(id);
  const [x,y]=project(mounted.get(id).position);
  panel.classList.toggle('rightSide',x<stage.clientWidth/2-1);
  panel.classList.toggle('above',y>stage.clientHeight*.55);
  const angles=head?keys.map(k=>values[k]):inspect?[0,0,0]:[pos.rot,pos.pitch,pos.roll].map(a=>Math.round(wrap(a||0)/rad));
  const state=orientation={id,angles,edit:false};
  const header=element('div',undefined,'axisTitle'),done=element('button','Done');
  done.onclick=closeRotation;
  header.append(element('strong',(inspect?'Inspect · ':head?'Antenna · ':'Rotate · ')+id),done);
  panel.append(header);panel.hidden=false;
  if(inspect){
    const preview=state.preview=makeModel(card),canvas=element('canvas');
    canvas.width=480;canvas.height=188;panel.append(canvas);
    const cam=new T.OrthographicCamera(-3,3,1.175,-1.175,.01,100);
    cam.position.set(2,4,8);cam.lookAt(0,0,0);
    const pivot=group();pivot.add(preview);preview.position.y=kindFor(card)==='chip'?-.4:-.28;
    state.paint=()=>{
      pivot.rotation.set(angles[1]*rad,angles[0]*rad,angles[2]*rad,'YXZ');
      const extent=kindFor(card)==='chip'?Math.max(1.2,card.terminals.length*.14):kindFor(card)==='block'?1.65:1.15;
      cam.zoom=1/Math.max(1,extent*(.5+Math.abs(Math.sin(angles[2]*rad))*.6+Math.abs(Math.sin(angles[0]*rad))*.25));
      cam.updateProjectionMatrix();projectScene(pivot,cam,canvas);
    };
    state.paint();
  }
  const controls=[];
  function apply(){
    if(inspect){state.paint();return;}
    if(!state.edit){remember();state.edit=true;}
    if(head){
      keys.forEach((k,i)=>{values[k]=angles[i];syncField(k);});
      refresh();
    }else rotateHardware(id,angles);
  }
  axes.forEach((name,i)=>{
    const row=element('label',undefined,'axis'),slider=element('input'),number=element('input');
    slider.type='range';number.type='number';
    for(const el of [slider,number]){
      const spec=head?settings[keys[i]]:{min:-180,max:180,step:1};
      el.min=spec.min;el.max=spec.max;el.step=spec.step;el.value=angles[i];
      el.setAttribute('aria-label',id+' '+name+(el===number?' degrees':''));
    }
    slider.oninput=()=>{number.value=slider.value;angles[i]=+slider.value;apply();};
    slider.onchange=()=>state.edit=false;
    number.onchange=()=>{
      if(number.value===''){number.value=angles[i];return;}
      slider.value=number.value;slider.oninput();state.edit=false;
    };
    number.onkeydown=e=>{if(e.key==='Enter')number.blur();};
    row.append(element('span',name),slider,number,'°');panel.append(row);controls.push([slider,number]);
  });
  state.sync=()=>controls.forEach(([slider,num],i)=>{
    if(head)angles[i]=values[keys[i]];
    slider.value=num.value=angles[i];
  });
  const reset=element('button','Zero axes');
  reset.onclick=()=>{angles.fill(0);apply();state.sync();state.edit=false;};
  const foot=element('div',undefined,'axisTitle');
  foot.append(element('small',inspect?'Preview only · placement stays fixed':head?'Changes link alignment':'Leads follow the ports'),reset);
  panel.append(foot);
}
