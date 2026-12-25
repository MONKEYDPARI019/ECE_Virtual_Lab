const $ = id => document.getElementById(id);
const C = 299792458, rad = Math.PI/180, colors = ['#1764bd','#097e86','#b86420','#7a50af'];
const fixed = (x,n=2) => x.toFixed(n);
const log = Math.log10;
const seq = (a,b,n,fn) => Array.from({length:n+1},(_,i)=>{const x=a+(b-a)*i/n;return [x,fn(x)];});
const line = (name,points,color=0) => ({name,points,color});
const range = (label,min,max,step,value,unit='') => ({label,min,max,step,value,unit});
const pick = (label,options,value=options[0]) => ({label,options,value});
const metric = (label,value) => ({label,value:String(value)});
const db = p => 10*log(Math.max(p,1e-6));
const wrap = x => Math.atan2(Math.sin(x),Math.cos(x));
const fGHz = f => fixed(f,2)+' GHz';
const dB = x => fixed(x)+' dB';
const mm = x => fixed(x)+' mm';
const curve = (name,xlabel,ylabel,series,markers=[]) => ({name,xlabel,ylabel,series,markers});
const result = (plot,readings,row={}) => ({plot,readings,row});
const polar = (series, angle) => ({name:'Radiation pattern',polar:true,series,angle});
const powerPattern = (f) => {
  const raw = seq(-180,180,720,f);
  const max = Math.max(...raw.map(p=>p[1]),1e-12);
  return raw.map(([x,y])=>[x,y/max]);
};
function beam(points) {
  let peak = points.slice(0,-1).reduce((best,p,i)=>p[1]>points[best][1]+1e-10?i:best,0);
  const normalized = points.slice(0,-1), n=normalized.length;
  const at = i => normalized[(i+n)%n][1];
  const cross = dir => {
    for(let i=1;i<n;i++){
      const lower=at(peak+dir*i);
      if(lower<=0.5){
        const upper=at(peak+dir*(i-1));
        return (i-1+(upper-0.5)/(upper-lower))*0.5;
      }
    }
    return 180;
  };
  return {angle:points[peak][0],width:cross(-1)+cross(1)};
}
function dipole(theta,length) {
  const den=Math.sin(theta);
  return Math.abs(den)<1e-8 ? 0 : ((Math.cos(Math.PI*length*Math.cos(theta))-Math.cos(Math.PI*length))/den)**2;
}
const calibrated = pick('RF path',['Direct reference','Device in circuit'],'Device in circuit');
const source = pick('Virtual RF source',['Off','On'],'Off');
const loads = pick('Unused ports',['Open','Matched 50 Ω'],'Open');
function microwave(v) {
  const lambda0=C/(v.f*1e7), lc=v.wall/5, lg=1/Math.sqrt(1/lambda0**2-1/lc**2);
  const sw=Math.max(v.resistance/50,50/v.resistance);
  const peak=v.detectorPeak, min=peak/sw**2, loss=0.72*v.att;
  const at=x=>(min+(peak-min)*Math.sin(2*Math.PI*(x-0.5)/lg)**2)*10**(-loss/10);
  const tap=at(v.pos), dip=1-(0.58/(1+((v.tune-v.f)/0.028)**2));
  const wavelength=sw===1?0:2*Math.abs(v.b-v.a); const calc=wavelength ? (C/1e7)*Math.hypot(1/wavelength,1/lc) : NaN;
  const plot=v.view==='Slotted-line scan'
    ? curve('Slotted-line detector','Probe position (cm)','Detector (mV)',[line('Standing wave',seq(0,10,350,at))],[v.pos])
    : curve('Frequency meter','Dial frequency (GHz)','Detector (mV)',[line('Absorption dip',seq(8.2,12.4,420,x=>tap*(1-0.58/(1+((x-v.f)/0.028)**2))))],[v.tune]);
  return result(plot,[metric('Detector',fixed(v.view==='Slotted-line scan'?tap:tap*dip,3)+' mV'),metric('Guide wavelength',wavelength?fixed(wavelength)+' cm':'—'),metric('Calculated frequency',wavelength?fGHz(calc):'—'),metric('VSWR (√Amax/Amin)',fixed(Math.sqrt(peak/min))),metric('TE₁₀ cutoff',fGHz(C/(2*v.wall*1e6))),metric('Added attenuation',dB(loss)),metric('Relative detector power',dB(10*log(tap/peak)))],
    {'Probe (cm)':v.pos,'Detector (mV)':fixed(v.view==='Slotted-line scan'?tap:tap*dip,3),'Dial (GHz)':v.tune,'Minimum 1 (cm)':v.a,'Minimum 2 (cm)':v.b,'Guide wavelength (cm)':wavelength?fixed(wavelength):'','Calculated (GHz)':wavelength?fixed(calc):'','Load (Ω)':v.resistance,'VSWR':fixed(sw),'Attenuator (mm)':v.att,'Loss (dB)':fixed(loss)});
}
function magic(v) {
  const matrix=[[0,.012,.675,.675],[.012,0,.675,-.675],[.675,.675,0,.008],[.675,-.675,.008,0]];
  const i=Number(v.input[0])-1, j=Number(v.det[0])-1;
  const paths=matrix[i].map(x=>x===0?null:20*log(Math.abs(x)));
  const loss=paths[j]===null?null:-paths[j];
  const plot={name:'Magic Tee port response',bars:paths,labels:['1 · Collinear','2 · Collinear','3 · H arm','4 · E arm'],selected:j};
  return result(plot,[metric('Reference',v.pin.toFixed(1)+' dBm'),metric('Detector',loss===null?'—':fixed(v.pin-loss-v.leadLoss)+' dBm'),metric('Device loss',loss===null?'—':dB(loss)),metric('Relative phase',loss===null||loss>25?'—':matrix[i][j]<0?'180°':'0°')],
    {'Source port':v.input,'Detector port':v.det,'Reference (dBm)':v.pin,'Output (dBm)':loss===null?'':fixed(v.pin-loss-v.leadLoss),'Loss (dB)':loss===null?'':fixed(loss)});
}
function coupler(v) {
  const parallel=v.kind==='Parallel coupled';
  const loss = (f,p) => {
    const z=(f-2.5)/.25;
    if(p===4)return (parallel?32:36)-9*Math.log1p(z*z);
    const coupled=10**(-(parallel?13:3.25)/10)/ (1+(parallel?.16:.42)*z*z);
    return p===3?-db(coupled):-db(.94-coupled);
  };
  const p=Number(v.port[0]), reference=-30-.8*(v.f-2.3), direct=v.path==='Direct reference', measured=reference-(direct?0:loss(v.f,p));
  return result(curve('Coupler frequency sweep','Frequency (GHz)','Loss (dB)',[2,3,4].map((port,i)=>line(['Through S21','Coupling S31','Isolation S41'][i],seq(2.3,2.8,100,f=>loss(f,port)),i)),[v.f]),
    [metric('Reference',dB(reference)),metric('Meter',dB(measured)),metric('Measured path loss',dB(reference-measured))],{'Coupler':v.kind,'Frequency (GHz)':v.f,'Path':direct?'Reference':v.port,'Reference (dB)':fixed(reference),'Meter (dB)':fixed(measured),'Loss (dB)':fixed(reference-measured)});
}
function ring(v) {
  const k=1/Math.sqrt(1+10*v.h/v.w), eff=(v.er+1+(v.er-1)*k)/2;
  const fr=C/(2*Math.PI*v.r*1e-3*Math.sqrt(eff))/1e9;
  const response=f=>-2-10*log(1+((f-fr)/.014)**2);
  const inferredEff=(C/(2*Math.PI*v.r*1e-3*v.peak*1e9))**2;
  const inferredEr=(2*inferredEff+k-1)/(1+k);
  const direct=v.path==='Direct reference';
  return result(curve('Ring resonator sweep','Frequency (GHz)','S21 (dB)',[line('Ring transmission',seq(Math.min(2.2,fr-.12),Math.max(3,fr+.12),320,response))],[v.f]),
    [metric('Meter',dB(-45+(direct?0:response(v.f)))), metric('Estimated εeff',fixed(inferredEff)),metric('Estimated εr',fixed(inferredEr))],
    {'Frequency (GHz)':v.f,'Path':v.path,'Meter (dB)':fixed(-45+(direct?0:response(v.f))),'Measured resonance (GHz)':v.peak,'Estimated εeff':fixed(inferredEff),'Estimated εr':fixed(inferredEr)});
}
function divider(v) {
  const loss=(f,p)=>p===32 ? 31-11*Math.log1p(((f-v.center)/.23)**2)
    : 3.2+.42*((f-v.center)/.25)**2+(p===31?.13*(f-v.center)/.25:0);
  const p=Number(v.route.slice(0,2)), reference=-45, direct=v.path==='Direct reference';
  const measured=reference-(direct?0:loss(v.f,p));
  return result(curve('Power divider sweep','Frequency (GHz)','Loss (dB)',[21,31,32].map((n,i)=>line(['P1 → P2','P1 → P3','P2 → P3'][i],seq(2.3,2.8,100,f=>loss(f,n)),i)),[v.f]),
    [metric('Reference',dB(reference)),metric('Meter',dB(measured)),metric('Path loss',dB(reference-measured))],
    {'Frequency (GHz)':v.f,'Path':direct?'Reference':v.route,'Reference (dB)':reference,'Meter (dB)':fixed(measured),'Loss (dB)':fixed(reference-measured)});
}
function fiber(v,part) {
  const propagation=v.fibreLoss;
  if(part===2){
    const radius=v.distance*Math.tan(Math.asin(v.na/v.outside));
    const mr=2*radius*1.025, pn=2*radius*.975, r=(v.mr+v.pn)/4;
    return result({name:'Numerical aperture jig',jig:true,distance:v.distance,radius},[metric('Screen diameter MR',mm(mr)),metric('Screen diameter PN',mm(pn)),metric('Calculated NA',fixed(v.outside*r/Math.hypot(v.distance,r),3))],
      {'Distance (mm)':v.distance,'Measured MR (mm)':v.mr,'Measured PN (mm)':v.pn,'Calculated NA':fixed(v.outside*r/Math.hypot(v.distance,r),3)});
  }
  const bend=d=>v.bendLoss*(2/d)**2, length=Number(v.length[0]);
  const loss=propagation*(length-1)+(length===4?v.coupleLoss:0)+(part===1?bend(v.diameter):0);
  const voltage=v.input*10**(-loss/10);
  const plot=curve('Receiver oscilloscope','Time (ms)','Detector signal (V)',[
    line('1 m straight reference',seq(0,3,320,x=>v.input*Math.sin(2*Math.PI*v.f*x/1000)),1),
    line('Receiver',seq(0,3,320,x=>voltage*Math.sin(2*Math.PI*v.f*x/1000)))
  ]);
  return result(plot,[metric('Output amplitude',fixed(voltage,3)+' V'),metric('Optical loss vs reference',dB(loss)),metric(part===1?'Bend loss':'Propagation loss',part===1?dB(bend(v.diameter)):fixed(propagation)+' dB/m')],
    {'Fibre route':v.length,'Diameter (cm)':part===1?v.diameter:'','Signal (Hz)':v.f,'1 m reference (V)':fixed(v.input,3),'Receiver (V)':fixed(voltage,3),'Optical loss (dB)':fixed(loss)});
}
function antenna(v) {
  const yagi=v.kind==='Printed Yagi';
  const makePattern = (n) => powerPattern(x=>.006+(1-.006)*Math.max(0,Math.cos(wrap(x*rad)))**n);
  const e=makePattern(yagi?7:3), h=makePattern(yagi?5:1.6);
  const eBW=beam(e).width, hBW=beam(h).width;
  const directivity=10*log(32400/(eBW*hBW));
  const gain=directivity+10*log(yagi?.82:.75);
  
  const index=Math.round((v.angle+180)*2), sample=e[index][1]*Math.cos(v.rxRoll*rad)**2+h[index][1]*Math.sin(v.rxRoll*rad)**2, fspl=20*log(4*Math.PI*v.distance/(C/(v.f*1e9)));
  const mismatch = db(Math.cos((v.txRoll-v.rxRoll)*rad)**2);
  const mediumLoss = v.medium==='Free space'?0:v.medium==='Absorbing medium'?v.attenuation*v.distance:0;
  // Principal-cut approximation. Pitch samples the orthogonal cut.
  const cut=(degrees,roll)=>{
    const i=Math.round((degrees+180)*2);
    return e[i][1]*Math.cos(roll*rad)**2+h[i][1]*Math.sin(roll*rad)**2;
  };
  const pointing=cut(v.txYaw,v.txRoll)*cut(v.txPitch,v.txRoll+90)*cut(v.rxPitch,v.rxRoll+90);
  const rx=v.tx-3+2*gain-fspl+db(sample)+db(pointing)+mismatch-mediumLoss-v.leadLoss;
  const far=2*(v.aperture/100)**2/(C/(v.f*1e9));
  const traces=[line('E plane',e),line('H plane',h,1)];
  if(Math.abs(v.rxRoll)===90)traces.reverse();
  else if(v.rxRoll%180!==0){
    const weight=Math.sin(v.rxRoll*rad)**2;
    traces.unshift(line(v.plane,e.map(([a,p],i)=>[a,p*(1-weight)+h[i][1]*weight]),2));
  }
  traces[0].name+=' · active';
  const plot={...polar(traces,v.angle),name:'Radiation pattern · '+v.plane,highlight:sample};
  return result(plot,[metric('Received power',fixed(rx)+' dBm'),metric('E-plane HPBW',fixed(eBW,1)+'°'),metric('H-plane HPBW',fixed(hBW,1)+'°'),metric('Approx. directivity',fixed(directivity)+' dBi'),metric('Far-field limit',fixed(far)+' m'),metric('Aligned gain',fixed(gain)+' dBi'),metric('Path loss',dB(fspl+mediumLoss)),metric('Polarization loss',dB(-mismatch)),metric('Pointing loss',dB(-db(pointing*sample)))],
    {'Medium':v.medium,'Loss (dB/m)':v.medium==='Free space'?0:v.attenuation,'RF level (dBm)':v.tx,'TX roll':v.txRoll,'RX roll':v.rxRoll,'Antenna':v.kind,'Plane':v.plane,'Angle (°)':v.angle,'Spacing (m)':v.distance,'Frequency (GHz)':v.f,'Received (dBm)':fixed(rx),'E HPBW (°)':fixed(eBW,1),'H HPBW (°)':fixed(hBW,1),'Gain (dBi)':fixed(gain)});
}
function wave(v) {
  const eta=377/Math.sqrt(v.waveEr),lambda=C/(v.f*1e6*Math.sqrt(v.waveEr)), p=v.direction==='Forward (+z)'?1:-1;
  const field=z=>v.amp*Math.cos(2*Math.PI*(v.f*v.t/1000-p*z/lambda));
  return result(curve('Transverse EM wave','Position z (m)','Transverse field (normalized H scale)',[line('Electric field E (V/m)',seq(0,v.span,280,field)),line('Magnetic field H × '+fixed(eta,1)+' Ω',seq(0,v.span,280,z=>p*field(z)),1)],[v.probe]),
    [metric('Wavelength',fixed(lambda,3)+' m'),metric('E at probe',fixed(field(v.probe),3)+' V/m'),metric('H at probe',fixed(1000*p*field(v.probe)/eta,3)+' mA/m'),metric('Wave impedance',fixed(eta,1)+' Ω')],
    {'Frequency (MHz)':v.f,'Time (ns)':v.t,'Probe z (m)':v.probe,'Propagation':v.direction,'E (V/m)':fixed(field(v.probe),3),'H (mA/m)':fixed(1000*p*field(v.probe)/eta,3)});
}
function dipoleLab(v) {
  const length=Number(v.length.split(' ')[0]);
  const pattern=powerPattern(x=>dipole(x*rad,length));
  const width=beam(pattern).width;
  const peak=Math.max(...seq(0,180,720,x=>dipole(x*rad,length)).map(p=>p[1]));
  let integral=0;const count=1000;
  for(let i=0;i<count;i++){const theta=Math.PI*(i+.5)/count;integral+=dipole(theta,length)*Math.sin(theta)*Math.PI/count;}
  const directivity=10*log(2*peak/integral);
  return result(polar([line('Selected dipole',pattern),line('Short dipole reference',powerPattern(x=>Math.sin(x*rad)**2),1)],v.angle),
    [metric('Main-lobe HPBW',fixed(width,1)+'°'),metric('Directivity',fixed(directivity)+' dBi'),metric('Power at cursor',dB(db(pattern[(v.angle+180)*2][1])))],
    {'Length (λ)':length,'Cursor (°)':v.angle,'Normalized power (dB)':fixed(db(pattern[(v.angle+180)*2][1])),'HPBW (°)':fixed(width,1),'Directivity (dBi)':fixed(directivity)});
}
function arrayLab(v) {
  const pattern=phi=>powerPattern(x=>{
    const psi=2*Math.PI*v.spacing*Math.sin(x*rad)*Math.cos(phi)+v.phase*rad;
    const denominator=v.elements*Math.sin(psi/2);
    const factor=Math.abs(denominator)<1e-8?1:Math.sin(v.elements*psi/2)/denominator;
    return dipole(x*rad,.5)*factor**2;
  });
  const h=pattern(0), e=pattern(Math.PI/2);
  const curves=[line('φ = 0°',h),line('φ = 90°',e,1)];
  const active=v.plane==='φ = 0°'?h:e;
  const cancelled=Math.max(...active.map(p=>p[1]))<1e-6;
  const main=cancelled?null:beam(active);
  return result(polar(curves,v.angle),[metric('Peak angle',main?fixed(main.angle,1)+'°':'Cancelled'),metric('Selected cut HPBW',main?fixed(main.width,1)+'°':'—'),metric('Power at cursor',cancelled?'—':dB(db(active[(v.angle+180)*2][1])))],
    {'Elements':v.elements,'Spacing (λ)':v.spacing,'Phase (°)':v.phase,'Plane':v.plane,'Peak (°)':main?main.angle:'','HPBW (°)':main?fixed(main.width,1):''});
}
function patchLab(v,part) {
  const w=C/(2*v.target*1e6)*Math.sqrt(2/(v.er+1)); const t=w/v.h;
  const eff=(v.er+1)/2+(v.er-1)/2/Math.sqrt(1+12/t);
  const delta=.412*v.h*((eff+.3)*(t+.264))/((eff-.258)*(t+.8));
  const base=C/(2*v.target*1e6*Math.sqrt(eff))-2*delta;
  const length=Math.max(1,base+v.trim);
  const f0=C/(2*(length+2*delta)*1e6*Math.sqrt(eff));
  const rin=Math.max(1,250*Math.cos(Math.PI*Math.min(v.feed,length*.5)/length)**2);
  const open=v.slot==='U-slot', q=32/Math.sqrt(v.h/.7874);
  const s11=f=>{
    // Two illustrative resonant contributions for the slot exercise.
    const reactance=q*(f/f0-f0/f);
    const x=open?reactance*.55-1.3*Math.exp(-((f/f0-1.025-v.gap*.002)**2)/.0003):reactance;
    const r=open?rin*(1+(v.slotWidth-3)*.16):rin;
    return db(((r-50)**2+(50*x)**2)/((r+50)**2+(50*x)**2));
  };
  const span=part===10?.5:.21*v.target, sweep=seq(v.target-span,v.target+span,part===10?100:480,s11);
  const idx=sweep.reduce((a,p,i)=>p[1]<sweep[a][1]?i:a,0), best=sweep[idx];
  let lo=idx,hi=idx,bw=0;
  if(best[1]<=-10){
    while(lo>0&&sweep[lo-1][1]<=-10)lo--;
    while(hi<sweep.length-1&&sweep[hi+1][1]<=-10)hi++;
    bw=(sweep[hi][0]-sweep[lo][0])*1000;
  }
  const plot=v.view==='S11 sweep'
    ? curve('Estimated input match','Frequency (GHz)','S11 (dB)',[line('Estimated S11',sweep),line('−10 dB threshold',[[v.target-span,-10],[v.target+span,-10]],2)],[v.target])
    : polar([line('Approximate E plane',powerPattern(x=>Math.max(0,Math.cos(x*rad))**2)),line('Approximate H plane',powerPattern(x=>Math.max(0,Math.cos(x*rad))**3),1)]);
  return result(plot,[metric('Patch width',mm(w)),metric('Air height λ/2',mm(C/(2*v.target*1e6))),metric('Patch length',mm(length)),metric('Estimated resonance',fGHz(best[0])),metric('Minimum S11',dB(best[1])),metric('−10 dB bandwidth',bw?fixed(bw,0)+' MHz':'—')],
    {'Feed':part===10?'Coaxial probe':'Inset line','Slot':open?'U-slot':'Plain patch','Target (GHz)':v.target,'Width (mm)':fixed(w),'Length (mm)':fixed(length),'Feed from edge (mm)':v.feed,'Resonance (GHz)':fixed(best[0],3),'S11 (dB)':fixed(best[1]),'Bandwidth (MHz)':fixed(bw,0)});
}
const ports=['1 · Collinear','2 · Collinear','3 · H arm','4 · E arm'];
const rf={power:source,mode:pick('Modulation',['CW','AM 1 kHz']),path:calibrated,load:loads};
const optics={power:pick('Trainer kit',['Off','On']),link:pick('Fibre link',['Disconnected','Connected'])};
const rfError=v=>v.power!=='On'?'Switch on the virtual RF source.':v.mode!=='AM 1 kHz'?'Select AM at 1 kHz.':v.path!=='Direct reference'&&v.load!=='Matched 50 Ω'?'Terminate unused device ports with 50 Ω loads.':'';
const opticalError=v=>v.link!=='Connected'?'Connect the fibre to the trainer kit.':v.power!=='On'?'Switch on the virtual trainer kit.':'';
const freq=range('RF frequency',2.3,2.8,.01,2.5,'GHz');
const circuits=[
{id:'1',label:'Microwave test bench',pages:'5–9',aim:'Measure guide wavelength, frequency, VSWR and attenuation with a virtual slotted line and frequency meter.',model:'TE₁₀ bench model',setup:{power:pick('Klystron supply',['Off','On']),mode:pick('Modulation',['CW','AM'])},
controls:{view:pick('Instrument',['Slotted-line scan','Frequency-meter dip']),f:range('Source frequency',8.6,11.9,.01,10,'GHz'),pos:range('Slotted-line probe',0,10,.01,3,'cm'),tune:range('Frequency-meter dial',8.2,12.4,.01,9.8,'GHz'),resistance:range('Equivalent load',10,250,1,100,'Ω'),att:range('Attenuator',0,10,1,0,'mm'),a:range('Enter minimum 1',0,10,.01,.5,'cm'),b:range('Enter minimum 2',0,10,.01,2.42,'cm')},
check:v=>v.power!=='On'?'Switch on the virtual klystron supply.':v.mode!=='AM'?'Select AM modulation.':'',
steps:['Switch on the supply and select AM. Use 50 Ω to check a match, then turn the load away from 50 Ω for a standing wave.','Move the probe to two adjacent minima and enter both positions. Read the calculated guide wavelength and frequency.','Switch to the frequency-meter view and tune for the absorption dip. Compare the dial and calculated frequencies.','With a fixed probe position, advance the attenuator by 1 mm and record each reading.'],note:'Detector voltage is proportional to local RF power in the square-law region. VSWR uses the square root of the detector maximum-to-minimum ratio.',run:microwave},
{id:'2',label:'Magic Tee',pages:'10–12',aim:'Measure insertion loss and coupling between ports. Compare the E-arm and H-arm power splits and isolation.',model:'Four-port model',setup:{power:source,input:pick('Source port',ports,ports[2]),det:pick('Detector port',ports),load:loads},
controls:{pin:range('Direct reference power',-30,0,1,-10,'dBm')},check:v=>v.power!=='On'?'Switch on the virtual RF source.':v.input===v.det?'Choose different source and detector ports.':v.load!=='Matched 50 Ω'?'Terminate unused ports with matched loads.':'',
steps:['Connect the source to the H arm and the detector to one collinear port. Terminate the other two arms.','Record both collinear outputs and isolation at the E arm.','Feed the E arm and repeat. Compare the relative phases of the two collinear outputs.','Feed a collinear port and compare coupling to the E and H arms.'],note:'Port 3 is the sum (H) arm and port 4 is the difference (E) arm. Leakage and insertion loss are illustrative.',run:magic},
{id:'3',label:'Directional coupler',pages:'13–17',aim:'Measure through loss, coupling and isolation for branchline and parallel-coupled microstrip devices.',model:'Illustrative RF response',setup:{...rf,port:pick('Detector port',['2 · Through','3 · Coupled','4 · Isolated'],'3 · Coupled')},controls:{kind:pick('Coupler',['Branchline','Parallel coupled']),f:freq},check:rfError,
steps:['Take direct reference readings between 2.3 and 2.8 GHz using AM at 1 kHz.','Insert the device. With the source at port 1, move the detector to ports 2, 3 and 4 in turn and terminate the unused ports.','Record at each frequency and repeat for the other coupler.'],note:'The sweep illustrates typical behaviour. The meter gives a spot reading at the selected frequency.',run:coupler},
{id:'4a',label:'Ring resonator',pages:'18–20',aim:'Locate the ring resonance and calculate effective permittivity and substrate dielectric constant.',model:'Resonance model',setup:rf,controls:{f:range('RF frequency',2.2,3,.01,2.5,'GHz'),peak:range('Enter measured resonance',1.5,4.5,.001,2.51,'GHz'),r:range('Mean ring radius',10,15,.1,12,'mm'),h:range('Substrate thickness',.5,1.5,.01,.76,'mm'),w:range('Strip width',1,3,.01,1.84,'mm'),er:range('Virtual substrate εr',2,5,.01,3.1)},check:rfError,
steps:['Take the direct reference and insert the ring.','Find the transmission peak in the sweep, then tune the source around the peak and record readings.','Enter the measured resonant frequency to calculate the dielectric constants using the ring dimensions.'],note:'Calculation assumes the lowest-order resonance (n = 1).',run:ring},
{id:'4b',label:'Power divider',pages:'21–23',aim:'Measure power division from port 1 and isolation between the output ports of a microstrip divider.',model:'Illustrative RF response',setup:{...rf,route:pick('Source → detector',['21 · P1 → P2','31 · P1 → P3','32 · P2 → P3'])},controls:{f:freq,center:range('Divider centre frequency',2.35,2.75,.01,2.5,'GHz')},check:rfError,
steps:['Take direct reference readings between 2.3 and 2.8 GHz.','Feed port 1 and measure ports 2 and 3 individually with the unused port terminated.','Feed port 2 and measure port 3 with port 1 terminated. Compare isolation and division readings.'],note:'Loss is the difference between the direct reference and measured meter readings.',run:divider},
{id:'5',label:'Optical fibre',pages:'24–27',aim:'Measure propagation loss, bending loss and coupling loss, and use a screen jig to calculate numerical aperture.',model:'Optical link model',setup:optics,check:opticalError,variants:[
{title:'Propagation & coupling',controls:{length:pick('Fibre route',['1 m','3 m','4 m · 1 m + 3 m with coupler']),input:range('Reference amplitude',.2,3,.05,1.5,'V'),f:pick('Modulation frequency (Hz)',['250','500','1000','2000'],'1000')},
steps:['Connect the 1 m fibre and switch on the kits. Record the receiver amplitude.','Repeat with the 3 m fibre. Compute 10 log₁₀(V₁/V₃) divided by the 2 m length difference.','Measure the 1 m + 3 m route. Subtract the expected propagation loss for the extra 3 m from the relative loss to estimate the coupler contribution.']},
{title:'Bending loss',controls:{length:pick('Fibre length',['1 m','3 m']),diameter:range('Loop diameter',2,6,1,6,'cm'),input:range('Reference amplitude',.2,3,.05,1.5,'V'),f:pick('Modulation frequency (Hz)',['250','500','1000','2000'],'1000')},
steps:['Connect the fibre and obtain a stable signal.','Reduce loop diameter from 6 cm to 2 cm in 1 cm steps and record detector amplitude at each step.','Compare readings for neighbouring diameters.']},
{title:'Numerical aperture',controls:{distance:range('Tip-to-screen distance',5,20,1,10,'mm'),na:range('Virtual fibre NA',.25,.65,.01,.5),mr:range('Enter diameter MR',1,40,.1,11.8,'mm'),pn:range('Enter diameter PN',1,40,.1,11.3,'mm')},
steps:['Connect the virtual 660 nm source and set the jig distance to 10 mm.','Read both diameters and enter MR and PN. Calculate mean radius as (MR + PN) / 4.','Change the distance and compare the calculated numerical aperture.']}
],note:'The loss tests use a 950 nm trainer and model detector voltage as proportional to received optical power.',run:fiber},
{id:'6',label:'Antenna gain & directivity',pages:'28–35',aim:'Rotate a receiving antenna to measure its radiation pattern and estimate beamwidth, directivity and gain.',model:'Far-field model',setup:{power:source,mode:pick('Modulation',['CW','AM 1 kHz'])},check:v=>v.power!=='On'?'Switch on the virtual RF source.':v.mode!=='AM 1 kHz'?'Select AM at 1 kHz.':'',controls:{kind:pick('Antenna pair',['Printed dipole','Printed Yagi']),plane:pick('Plane',['E plane','H plane']),angle:range('Receiver angle',-180,180,5,0,'°'),distance:range('Antenna spacing',.6,3,.1,1,'m'),f:freq,tx:range('Source before 3 dB pad',-25,0,1,-10,'dBm'),aperture:range('Largest dimension',5,35,1,15,'cm')},
steps:['Select identical antennas, set AM at 1 kHz and align at 0°.','Take readings clockwise and anticlockwise in 5° steps. Change from the E plane to the H plane and repeat.','Return to 0°, vary distance and compare received power. Use Friis with equal transmit and receive antenna gains.'],note:'Patterns are illustrative. Friis uses source power minus the 3 dB pad. Keep spacing above 2D²/λ. The absorbing medium adds the specified one-way loss in dB/m.',run:antenna},
{id:'7',label:'Electromagnetic wave',pages:'36–37',aim:'Explore how transverse electric and magnetic fields vary with position and time in free space.',model:'Analytical model',animate:true,controls:{f:range('Frequency',50,300,1,100,'MHz'),amp:range('Electric field peak',1,10,.5,4,'V/m'),t:range('Time',0,40,.1,0,'ns'),span:range('Position range',6,18,1,12,'m'),probe:range('Probe position',0,6,.1,2,'m'),direction:pick('Propagation',['Forward (+z)','Reverse (−z)'])},
steps:['At fixed time, compare the distance between peaks with the calculated wavelength.','Play the wave or change time manually, then reverse the propagation direction and inspect the sign of H.','Change frequency and compare wavelength and the electric-to-magnetic field ratio.'],note:'E and scaled H overlap for +z propagation. The fields act in perpendicular directions.',run:wave},
{id:'8',label:'Dipole radiation pattern',pages:'38–39',aim:'Plot normalized dipole power and compare half-power beamwidth and directivity with varying length.',model:'Analytical model',controls:{length:pick('Dipole length',['0.25 λ','0.50 λ','0.75 λ','1.00 λ','0.05 λ'],'0.50 λ'),angle:range('Pattern cursor',-180,180,1,90,'°')},
steps:['Select λ/4, 3λ/4 and λ and record beamwidth and directivity.','Compare to the short dipole reference. Explore nulls and half-power points with the cursor.'],note:'Thin centre-fed wire with sinusoidal current. Polar radius represents normalized power in dB, clipped at −40 dB.',run:dipoleLab},
{id:'9',label:'Uniform linear array',pages:'40–41',aim:'Combine the half-wave dipole pattern and array factor, and examine both principal cuts.',model:'Analytical model',controls:{elements:range('Dipole count',2,12,1,2),spacing:range('Spacing',.1,1.5,.05,.5,'λ'),phase:range('Progressive phase',-180,180,1,0,'°'),plane:pick('Measurement cut',['φ = 0°','φ = 90°']),angle:range('Pattern cursor',-180,180,1,0,'°')},
steps:['Start with two dipoles and β = 0°. Compare φ = 0° with φ = 90°.','Set β = 180°. Record the peak direction and beamwidth. Use the cursor to explore the sidelobes.','Change element spacing or element count and compare the pattern.'],note:'Each non-cancelled cut is normalized to its own peak. Several directions may have equal peak power.',run:arrayLab}
];
for(const [id,label,pages,target,feed,aim] of [
['10','Probe-fed patch','42–45',3.5,5,'Estimate dimensions and impedance response for a 3.5 GHz rectangular patch with a coaxial probe.'],
['11','Inset-fed patch','46–47',3,8.9,'Estimate dimensions and impedance response for a 3 GHz rectangular patch with a recessed line feed.'],
['12','U-slot patch','48–50',5,4.5,'Compare plain and U-slot rectangular patches for a 5 GHz inset-fed design.']
]){
const controls={view:pick('Instrument',['S11 sweep','Radiation cuts']),target:range('Design frequency',2.5,5.5,.01,target,'GHz'),er:range('Substrate εr',2,6,.01,3.66),h:range('Substrate height',.4,2,.0001,.7874,'mm'),trim:range('Patch length trim',-5,5,.05,0,'mm'),feed:range('Feed distance from edge',0,18,.05,feed,'mm')};
if(id==='12')Object.assign(controls,{slot:pick('Patch geometry',['Plain patch','U-slot'],'U-slot'),gap:range('Slot gap',1,5,.1,3,'mm'),slotWidth:range('Slot width',1,5,.1,3,'mm')});
circuits.push({id,label,pages,aim,model:'Design approximation',controls,run:v=>patchLab(v,Number(id)),steps:['Set target frequency and substrate properties. Check the calculated patch dimensions.',id==='12'?'Compare the plain patch with a U-slot using 3 mm gap and width. Adjust the inset and slot dimensions.':'Adjust feed position and patch length to improve matching near the target frequency.','Record the estimated resonance, S11 and −10 dB bandwidth. Select Radiation cuts to view the indicative E- and H-plane patterns.'],note:'Patch dimensions use analytical equations. S11, bandwidth and radiation cuts are illustrative estimates. Follow the HFSS procedure in the manual for geometry-specific field solutions.'});
}
const canvas=$('chart'), ctx=canvas.getContext('2d');
let current=circuits[0], variant=0, values={}, last=null, timer=null;
const observations=new Map();
const key=()=>current.id+'-'+variant;
const active=()=>current.variants?.[variant] || current;
const element=(tag,content,cls)=>{
  const el=document.createElement(tag);
  if(content!==undefined)el.textContent=content;
  if(cls)el.className=cls;
  return el;
};
function path(points,color,width=2,dash=[]) {
  if(!points.length)return;
  ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();ctx.setLineDash([]);
}
function label(text,x,y,align='left',color='#536d87'){
  ctx.font='11px Consolas, monospace';ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(text,x,y);
}
function draw(plot,error) {
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio||1;
  canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));
  ctx.setTransform(dpr,0,0,dpr,0,0);
  if(error){
    label('Awaiting valid equipment setup',w/2,h/2,'center','#185eae');
    return;
  }
  if(plot.digital){digitalDraw(plot,w,h);return;}
  if(plot.polar){
    const x=w/2,y=h/2,r=Math.min(x-27,y-23);
    const pt=(a,f)=>[x+r*f*Math.sin(a*rad),y-r*f*Math.cos(a*rad)];
    for(let i=1;i<=4;i++){
      ctx.beginPath();ctx.strokeStyle='#cbd9e6';ctx.arc(x,y,r*i/4,0,2*Math.PI);ctx.stroke();
      if(i<4)label((i-4)*10+' dB',x+4,y-r*i/4-2);
    }
    for(let a=0;a<360;a+=45)path([[x,y],pt(a,1)],'#cbd9e6',1);
    label('0°',x,14,'center');label('±180°',x,h-7,'center');
    label('−90°',x-r-5,y+4,'right');label('90°',x+r+5,y+4);
    const active=Number.isFinite(plot.highlight)?plot.series[0]:null;
    [...plot.series].reverse().forEach(s=>path(s.points.map(([a,p])=>pt(a,Math.max(0,(db(p)+40)/40))),colors[s.color],s===active?3:1.9,(active?s!==active:s.color)?[5,4]:[]));
    if(Number.isFinite(plot.angle))path([[x,y],pt(plot.angle,1)],'#f5ad78',1,[4,4]);
    if(active){
      ctx.beginPath();ctx.arc(...pt(plot.angle,Math.max(0,(db(plot.highlight)+40)/40)),4.5,0,TAU);
      ctx.fillStyle=colors[active.color];ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=1.5;ctx.stroke();
    }
    return;
  }
  if(plot.bars){
    const left=51,right=w-17,top=21,bottom=h-45;
    const y=db=>top+(0-db)*(bottom-top)/50;
    for(let i=0;i<=50;i+=10){path([[left,y(-i)],[right,y(-i)]],'#cbd9e6',1);label('-'+i+' dB',left-5,y(-i)+4,'right');}
    const step=(right-left)/4;
    plot.bars.forEach((b,i)=>{const x=left+(i+.5)*step;
      label(plot.labels[i].split(' · ')[0],x,bottom+18,'center');
      if(b===null){label('Source',x,top+20,'center');return;}
      const width=Math.min(step*.52,55);
      ctx.fillStyle=i===plot.selected?colors[0]:'#79a8ce';
      ctx.fillRect(x-width/2,top,width,Math.max(1,y(b)-top));label(fixed(b,1),x,y(b)+14,'center');
    });
    label('Port',w/2,h-7,'center');return;
  }
  if(plot.jig){
    const x1=w*.21,x2=w*.73,y=h*.47,r=Math.min(h*.33,plot.radius*10);
    path([[x1,y],[x2,y-r]],colors[0]);path([[x1,y],[x2,y+r]],colors[0]);path([[x1,y],[x2,y]],'#64859c',1,[4,3]);
    path([[x2,y-r-12],[x2,y+r+12]],colors[1],3);
    label('Fibre tip',x1,y+19,'center');label('Screen',x2,y+r+29,'center');
    label(fixed(plot.distance,1)+' mm',w*.46,y+18,'center');
    return;
  }
  const all=plot.series.flatMap(s=>s.points);
  const xs=all.map(p=>p[0]),ys=all.map(p=>p[1]);
  const xmin=Math.min(...xs),xmax=Math.max(...xs);
  let ymin=Math.min(...ys),ymax=Math.max(...ys);
  const pad=(ymax-ymin)*.08||1;ymin-=pad;ymax+=pad;
  const x0=55,x1=w-14,y0=24,y1=h-42;
  const x=a=>x0+(a-xmin)*(x1-x0)/(xmax-xmin);
  const y=b=>y1-(b-ymin)*(y1-y0)/(ymax-ymin);
  for(let i=0;i<=5;i++){
    const f=i/5,xx=x0+(x1-x0)*f,yy=y1-(y1-y0)*f;
    path([[xx,y0],[xx,y1]],'#cbd9e6',1);path([[x0,yy],[x1,yy]],'#cbd9e6',1);
    label(fixed(xmin+(xmax-xmin)*f,xmax-xmin<12?2:1),xx,y1+15,'center');
    label(fixed(ymin+(ymax-ymin)*f,ymax-ymin<8?2:1),x0-6,yy+4,'right');
  }
  label(plot.ylabel,x0,14);label(plot.xlabel,(x0+x1)/2,h-6,'center');
  for(const marker of plot.markers||[])if(marker>=xmin&&marker<=xmax)path([[x(marker),y0],[x(marker),y1]],colors[2],1,[4,4]);
  [...plot.series].reverse().forEach(s=>path(s.points.map(([a,b])=>[x(a),y(b)]),colors[s.color],2,s.color?[5,4]:[]));
}
function drawLog(){
  const rows=observations.get(key())||[], any=rows.length>0;
  $('empty').hidden=any;$('table').hidden=!any;$('csv').disabled=!any;$('clear').disabled=!any;
  if(!any){$('table').tHead.replaceChildren();$('table').tBodies[0].replaceChildren();return;}
  const columns=[...new Set(rows.flatMap(row=>Object.keys(row)))];
  const header=element('tr');
  for(const title of columns){const th=element('th',title);th.scope='col';header.append(th);}
  $('table').tHead.replaceChildren(header);
  $('table').tBodies[0].replaceChildren(...rows.map(row=>{
    const tr=element('tr');tr.append(...columns.map(column=>element('td',row[column]??'—')));return tr;
  }));
}
function stopAnimation(){
  clearInterval(timer);timer=null;
}
const split = s => s.trim().split(/\s+/);
const connectionNets = s => s.split(';').filter(x=>x.trim()).map(split);
function connectivity(ids,wires){
  const parent=new Map(ids.map(id=>[id,id]));
  const root=id=>{while(parent.get(id)!==id)id=parent.get(id);return id;};
  for(const [a,b] of wires){if(parent.has(a)&&parent.has(b))parent.set(root(a),root(b));}
  return root;
}
const part = (id,label,terminals) => ({id,label,terminals:Object.entries(terminals)});
const terminalPart = (id,label,pins) => part(id,label,Object.fromEntries(split(pins).map(x=>[x,x])));
const endpointId=(card,pin)=>card.id+'.'+pin;
const ttl={
  NAND:['7400',[[1,2,3],[4,5,6],[9,10,8],[12,13,11]],(a,b)=>1-(a&b)],
  NOR:['7402',[[2,3,1],[5,6,4],[8,9,10],[11,12,13]],(a,b)=>1-(a|b)],
  AND:['7408',[[1,2,3],[4,5,6],[9,10,8],[12,13,11]],(a,b)=>a&b],
  OR:['7432',[[1,2,3],[4,5,6],[9,10,8],[12,13,11]],(a,b)=>a|b],
  XOR:['7486',[[1,2,3],[4,5,6],[9,10,8],[12,13,11]],(a,b)=>a^b],
  NOT:['7404',[[1,2],[3,4],[5,6],[9,8],[11,10],[13,12]],a=>1-a]
};
function logicBuilder(inputs,outputs){
  const cards=[terminalPart('TRAINER','5 V logic trainer','5V GND '+inputs.join(' ')),terminalPart('LED','Output indicators',outputs.join(' '))];
  const nets=new Map(), bundles=new Map(), devices=[];
  const join=(signal,terminal)=>{
    if(!nets.has(signal))nets.set(signal,[]);
    nets.get(signal).push(terminal);
  };
  for(const name of ['5V','GND',...inputs])join(name,'TRAINER.'+name);
  for(const out of outputs)join(out,'LED.'+out);
  function gate(kind,out,...signals){
    const [chip,groups,fn]=ttl[kind], count=bundles.get(kind)||0;
    bundles.set(kind,count+1);
    const no=Math.floor(count/groups.length)+1;
    const id=kind+no, pins=groups[count%groups.length].map(String);
    if(count%groups.length===0){
      const map=Object.fromEntries(Array.from({length:14},(_,i)=>[String(i+1),String(i+1)]));
      map[7]='7 GND';map[14]='14 VCC';
      cards.push(part(id,chip+' '+kind+' · '+no,map));
      join('5V',id+'.14');join('GND',id+'.7');
    }
    signals.forEach((signal,i)=>join(signal,id+'.'+pins[i]));
    join(out,id+'.'+pins.at(-1));
    devices.push({ins:pins.slice(0,-1).map(p=>id+'.'+p),outs:[id+'.'+pins.at(-1)],power:[id+'.14',id+'.7'],fn:(...args)=>[fn(...args)]});
    return out;
  }
  function module(label, inMap,outMap,fn,{tick,init,pins={},power=['VCC','GND'],partial=false}={}){
    const id='U'+(cards.length-1);
    const names=[...Object.keys(inMap),...Object.keys(outMap),...power];
    cards.push(part(id,label,Object.fromEntries(names.map(n=>[n,pins[n]?pins[n]+' '+n:n]))));
    for(const [p,n] of Object.entries({...inMap,...outMap,[power[0]]:'5V',[power[1]]:'GND'}))join(n,id+'.'+p);
    devices.push({id,ins:Object.keys(inMap).map(p=>id+'.'+p),outs:Object.keys(outMap).map(p=>id+'.'+p),power:power.map(p=>id+'.'+p),fn,tick,init,partial});
  }
  return {gate,module,finish:()=>({cards,inputs,outputs,devices,nets:[...nets.values()].filter(n=>n.length>1)})};
}
const bits=(n,width)=>Array.from({length:width},(_,i)=>(n>>(width-1-i))&1);
const number=a=>a.reduce((n,b)=>2*n+b,0);
const io=(names,signals=names)=>Object.fromEntries(names.map((n,i)=>[n,signals[i]]));
const digits=(prefix,width)=>Array.from({length:width},(_,i)=>prefix+(width-i-1));
function gatePatch(inputs,outputs,build) {
  const bench=logicBuilder(split(inputs),split(outputs));build(bench.gate,bench.module);return bench.finish();
}
function digitalEvaluate(config,input,state){
  const root=connectivity(config.cards.flatMap(card=>card.terminals.map(([n])=>endpointId(card,n))),state.wires);
  const resolve=(signals,pin)=>signals.get(root(pin));
  const devices=config.devices.filter(d=>root(d.power[0])===root('TRAINER.5V')&&root(d.power[1])===root('TRAINER.GND'));
  const drives=[['TRAINER.5V',1],['TRAINER.GND',0],...config.inputs.map(n=>['TRAINER.'+n,input[n]||0])];
  const aggregate=arr=>{
    const map=new Map();
    for(const [pin,val] of arr){
      if(val!==0&&val!==1)continue;
      const r=root(pin);
      if(map.has(r)&&map.get(r)!==val)map.set(r,'short');else map.set(r,val);
    }
    return map;
  };
  let signals=aggregate(drives);
  for(let pass=0;pass<=devices.length+1;pass++){
    const generated=[];
    for(const d of devices){
      const args=d.ins.map(p=>resolve(signals,p));
      const data=d.tick?d.fn(state.memory[d.id]??d.init,...args)
        :d.partial||args.every(x=>x===0||x===1)?d.fn(...args):[];
      d.outs.forEach((p,i)=>generated.push([p,data[i]]));
    }
    const next=aggregate([...drives,...generated]);
    const stable=next.size===signals.size&&[...next].every(([pin,value])=>signals.get(pin)===value);
    signals=next;
    if(stable)break;
    if(pass===devices.length+1)return {outputs:config.outputs.map(()=>undefined),fault:'Logic did not settle. Check for a combinational feedback loop.',updates:[]};
  }
  const fault=[...signals.values()].includes('short')?'Conflicting logic levels share a net. Check for shorts.':'';
  const updates=devices.filter(d=>d.tick).flatMap(d=>{
    const args=d.ins.map(p=>resolve(signals,p));
    if(args.some(a=>a==='short'))return [];
    const memory=d.tick(state.memory[d.id]??d.init,...args);
    return memory===undefined?[]:[[d.id,memory]];
  });
  return {outputs:config.outputs.map(n=>resolve(signals,'LED.'+n)),fault,updates};
}
function digitalRun(config){
  const bench=activeBench, simulated=digitalEvaluate(config,bench.bits,bench);
  const symbol=x=>x===0||x===1?String(x):x==='short'?'SHORT':'—';
  const row={...Object.fromEntries(config.inputs.map(n=>[n,bench.bits[n]||0]))};
  if(config.devices.some(d=>d.tick))row['Clock pulses']=bench.ticks;
  config.outputs.forEach((n,i)=>row[n]=symbol(simulated.outputs[i]));
  const readings=config.outputs.map((n,i)=>metric(n,symbol(simulated.outputs[i])));
  const wired=checkPatch(config);
  const ready=simulated.outputs.every(x=>x===0||x===1);
  const status=simulated.fault|| (ready?(wired?'Outputs are live. Compare your wiring with the reference.':'Reference connections complete.'):'Some outputs are undriven. Check power and signal connections.');
  readings.push(metric('Logic check',status));
  return result({name:'Output indicators',digital:true,labels:config.outputs,levels:simulated.outputs,activeLow:config.outputs[0]==='a'},readings,row);
}
function digitalControls(d){
  const box=element('div',undefined,'logic-grid');
  const inputs=element('div',undefined,'logic-row');
  const clocked=d.devices.some(device=>device.tick);
  for(const n of d.inputs.filter(n=>n!=='CLK')){
    const drawBit=btn=>{
      const b=activeBench.bits[n]||0;
      btn.textContent=n+' '+b;btn.setAttribute('aria-pressed',String(Boolean(b)));
    };
    const btn=element('button',undefined,'logic-bit');drawBit(btn);
    btn.onclick=()=>{activeBench.bits[n]=1-(activeBench.bits[n]||0);drawBit(btn);rebuild();refresh();};
    inputs.append(btn);
  }
  box.append(inputs);
  if(clocked){
    const row=element('div',undefined,'logic-row');
    const clk=element('button','Pulse clock','primary'), rst=element('button','Reset state');
    clk.onclick=()=>{
      if(conditionFault(values)){$('feedback').textContent=conditionFault(values);return;}
      const clkPin='TRAINER.CLK';
      const root=connectivity(allPins(),activeBench.wires);
      const evaluation=digitalEvaluate(d,{...activeBench.bits,CLK:1},activeBench);
      const clockConnected=d.devices.some(device=>device.tick&&device.ins.some(pin=>pin!==clkPin&&root(pin)===root(clkPin)));
      if(values.power!=='On'){ $('feedback').textContent='Switch on the trainer first.';return; }
      if(!clockConnected||evaluation.fault||!evaluation.updates.length){$('feedback').textContent=evaluation.fault||'Connect the clock and drive the IC inputs before pulsing.';return;}
      for(const [id,state] of evaluation.updates)activeBench.memory[id]=state;
      activeBench.ticks++;
      $('feedback').textContent='Clock pulse '+activeBench.ticks;refresh();
    };
    rst.onclick=()=>{activeBench.memory={};activeBench.ticks=0;$('feedback').textContent='Logic state reset.';refresh();};
    row.append(clk,rst);box.append(row);
  }
  $('controls').append(box);
}
function arithmetic(g,sub,full) {
  g('XOR',full?'X':'S','A','B');
  if(sub)g('NOT','NA','A');
  g('AND',full?'C1':'C',sub?'NA':'A','B');
  if(full){
    g('XOR','S','X','Cin');
    if(sub)g('NOT','NX','X');
    g('AND','C2',sub?'NX':'X','Cin');g('OR','C','C1','C2');
  }
}
function nandXor(g,out='Y'){
  g('NAND','N','A','B');g('NAND','P','A','N');g('NAND','Q','B','N');g('NAND',out,'P','Q');
}
function norXor(g){
  g('NOR','N','A','B');g('NOR','P','A','N');g('NOR','Q','B','N');g('NOR','XN','P','Q');g('NOR','Y','XN','XN');
}
function booleanPatch(which,kind){
  return gatePatch('A B C','Y',g=>{
    if(kind==='Basic gates'){
      if(which===2)g('NOT','NB','B');
      g('AND','T','A',which===1?'B':'C');g('OR','Y','T',which===1?'C':'NB');
    }else if(kind==='NAND only'){
      g('NAND','T','A',which===1?'B':'C');
      if(which===1)g('NAND','NC','C','C');
      g('NAND','Y','T',which===1?'NC':'B');
    }else{
      g('NOR','NA','A','A');
      if(which===1)g('NOR','NB','B','B');else g('NOR','NC','C','C');
      g('NOR','T','NA',which===1?'NB':'NC');
      if(which===2)g('NOR','NB','B','B');
      g('NOR','U','T',which===1?'C':'NB');g('NOR','Y','U','U');
    }
  });
}
const perMode=(title,bench,steps)=>({title,bench,steps});
const normalSteps=['Wire the trainer signals, IC supply pins and output indicators.','Change the logic inputs and record each observed output combination.','Compare the readings with the predicted truth table.'];
const clockSteps=['Wire the logic supply, clock, inputs and all output indicators.','Set the mode or data inputs. Pulse the clock once per observation.','Record the state sequence, then reset to repeat the activity.'];
const dec=[];
function addDec(id,label,pages,aim,variants){
  dec.push({subject:'DEC',id:'D'+id,number:id,label,pages,aim,model:'Digital logic',variants,note:'Outputs are calculated from the actual patch leads. A dash indicates an undriven output. Module terminal labels are functional unless a pin number is shown.'});
}
addDec(1,'K-map and universal gates','6–10','Wire and verify the Boolean functions from the manual. The XOR exercises let you practise NAND-only and NOR-only wiring.',[
  ...[1,2].flatMap(which=>['Basic gates','NAND only','NOR only'].map(kind=>perMode((which===1?'AB + C':'AC + B̅')+' · '+kind,booleanPatch(which,kind),normalSteps))),
  perMode('XOR · four NAND gates',gatePatch('A B','Y',g=>nandXor(g)),normalSteps),
  perMode('XOR · five NOR gates',gatePatch('A B','Y',norXor),normalSteps)
]);
addDec(2,'Adders and subtractors','11–18','Build half and full adders and subtractors using individual logic gates.',[
 ...[false,true].flatMap(sub=>[false,true].map(full=>perMode((full?'Full ':'Half ')+(sub?'subtractor':'adder'),gatePatch(full?'A B Cin':'A B','S C',g=>arithmetic(g,sub,full)),[normalSteps[0],sub?'S is difference, C is borrow out, and Cin is borrow in in the full subtractor.':'S is sum and C is carry out.',normalSteps[2]]))),
 perMode('Half adder · NAND',gatePatch('A B','S C',g=>{nandXor(g,'S');g('NAND','C','N','N');}),normalSteps)
]);
const A4=digits('A',4),B4=digits('B',4),S4=digits('S',4),Y4=digits('Y',4);
const adderPins={A3:1,A2:3,A1:8,A0:10,B3:16,B2:4,B1:7,B0:11,S3:15,S2:2,S1:6,S0:9,Cin:13,Cout:14,VCC:5,GND:12};
function parallelAdder(mode){
  const inputs=mode==='Add/subtract'? [...A4,...B4,'SUB'] : A4;
  return gatePatch(inputs.join(' '),[...S4,'Cout'].join(' '),(g,m)=>{
    let b;
    if(mode==='Add/subtract')b=B4.map(n=>g('XOR','X'+n,n,'SUB'));
    else b=bits(mode==='BCD → Excess-3'?3:13,4).map(n=>n?'5V':'GND');
    m('7483 parallel adder',io([...A4,...B4,'Cin'],[...A4,...b,mode==='Add/subtract'?'SUB':'GND']),io([...S4,'Cout']),(...x)=>{
      const sum=number(x.slice(0,4))+number(x.slice(4,8))+x[8];return [...bits(sum,4),+(sum>=16)];
    },{pins:adderPins});
  });
}
addDec(3,'7483 and code conversion','19–23','Wire a 4-bit adder/subtractor and convert BCD and Excess-3 using fixed binary offsets.',[
  ...['Add/subtract','BCD → Excess-3','Excess-3 → BCD'].map(x=>perMode(x,parallelAdder(x),[normalSteps[0],x==='Add/subtract'?'Use SUB = 0 to add and SUB = 1 to subtract using twos-complement arithmetic.':'Use only valid decade input codes. Read the four S outputs and ignore carry.',normalSteps[2]]))
]);
addDec(4,'Binary and Gray code','24–28','Connect XOR gates and compare both directions of 4-bit code conversion.',[
  perMode('Binary → Gray',gatePatch(A4.join(' '),Y4.join(' '),g=>{g('XOR','Y3','A3','GND');for(let i=2;i>=0;i--)g('XOR','Y'+i,'A'+(i+1),'A'+i);}),normalSteps),
  perMode('Gray → Binary',gatePatch(A4.join(' '),Y4.join(' '),g=>{g('XOR','Y3','A3','GND');for(let i=2;i>=0;i--)g('XOR','Y'+i,'Y'+(i+1),'A'+i);}),normalSteps)
]);
function muxPatch(arithmeticMode){
  return gatePatch(arithmeticMode?'A B':'A B D0 D1 D2 D3',arithmeticMode?'SUM CARRY':'Y',(g,m)=>{
    const map=(prefix,signals)=>io(['A','B',prefix+'0',prefix+'1',prefix+'2',prefix+'3',prefix+'G'],['A','B',...signals,'GND']);
    const fn=(a,b,d0,d1,d2,d3,g)=>g?0:[d0,d1,d2,d3][2*a+b];
    const first=map('C',arithmeticMode?['GND','5V','5V','GND']:['D0','D1','D2','D3']);
    const second=map('D',['GND','GND','GND','5V']);delete second.A;delete second.B;
    m('74153 dual 4:1 MUX',arithmeticMode?{...first,...second}:first,arithmeticMode?{Y1:'SUM',Y2:'CARRY'}:{Y1:'Y'},(...x)=>arithmeticMode?[fn(...x.slice(0,7)),fn(x[0],x[1],...x.slice(7))]:[fn(...x)]);
  });
}
addDec(5,'MUX and DEMUX','29–36','Wire 74153 multiplexer and 74139 active-low decoder/demultiplexer functions.',[
  perMode('74153 select a channel',muxPatch(false),normalSteps),perMode('74153 half adder',muxPatch(true),normalSteps),
  perMode('74139 decode / route data',gatePatch('A B DATA','Y0 Y1 Y2 Y3',(g,m)=>{
    m('74139 one decoder section',{B:'A',A:'B','G̅':'DATA'},{'Y̅0':'Y0','Y̅1':'Y1','Y̅2':'Y2','Y̅3':'Y3'},(a,b,data)=>Array.from({length:4},(_,i)=>data||+(i!==2*a+b)));
  }),[normalSteps[0],'DATA is wired to the active-low enable. The selected output is low when DATA = 0.',normalSteps[2]])
]);
function compareGates(width){
  return gatePatch([...digits('A',width),...digits('B',width)].join(' '),'GT EQ LT',g=>{
    for(let i=0;i<width;i++){
      g('XOR','X'+i,'A'+i,'B'+i);g('NOT',width===1?'EQ':'E'+i,'X'+i);
      g('NOT','NA'+i,'A'+i);g('NOT','NB'+i,'B'+i);
      g('AND',width===1?'GT':'G'+i,'A'+i,'NB'+i);g('AND',width===1?'LT':'L'+i,'B'+i,'NA'+i);
    }
    if(width===2){
      g('AND','EQ','E1','E0');g('AND','GL','E1','G0');g('AND','LL','E1','L0');
      g('OR','GT','G1','GL');g('OR','LT','L1','LL');
    }
  });
}
addDec(6,'Magnitude comparators','37–41','Build one- and two-bit comparators with gates and test a four-bit 7485.',[
  ...[1,2].map(n=>perMode(n+'-bit comparator',compareGates(n),normalSteps)),
  perMode('7485 four-bit',gatePatch([...A4,...B4].join(' '),'GT EQ LT',(g,m)=>{
    m('7485 comparator',{...io([...A4,...B4]),IGT:'GND',IEQ:'5V',ILT:'GND'},{GT:'GT',EQ:'EQ',LT:'LT'},(...x)=>{
      const a=number(x.slice(0,4)),b=number(x.slice(4,8));return a===b?x.slice(8):[+(a>b),0,+(a<b)];
    });
  }),normalSteps)
]);
const segmentCodes=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
addDec(7,'Display decoder and encoder','42–46','Drive the segment indicators with a BCD decoder and test the priority encoder.',[
 perMode('7447 BCD to seven segments',gatePatch(A4.join(' '),'a b c d e f g',(g,m)=>{
  m('7447 BCD decoder',{...io(A4),LT:'5V',RBI:'5V',BI:'5V'},io(split('a b c d e f g')),(...x)=>{
    const n=number(x.slice(0,4));return split('a b c d e f g').map(segment=>x[6]===0?1:x[4]===0?0:+((n===0&&x[5]===0)||!(segmentCodes[n]||'').includes(segment)));
  });
 }),[normalSteps[0],'The 7447 outputs are active-low for a common-anode display. A segment is selected by logic 0.',normalSteps[2]]),
 perMode('74148 priority encoder',gatePatch(digits('I',8).join(' '),'Y2 Y1 Y0 GS EO',(g,m)=>{
   m('74148 priority encoder',{...io(digits('I',8)),EI:'GND'},io(split('Y2 Y1 Y0 GS EO')),(...x)=>{
     const i=x.slice(0,8).indexOf(0);return x[8]? [1,1,1,1,1]:i<0?[1,1,1,1,0]:[...bits(i,3),0,1];
   });
 }),[normalSteps[0],'Set all inputs to 1 first. Pull inputs low to assert them, then test which input wins when several are active.',normalSteps[2]])
]);
const isBit=x=>x===0||x===1;
function flipPatch(mode){
  const names=mode==='JK Master–Slave'?['J','K','CLK']:mode==='T flip-flop'?['T','CLK']:['D','CLK'];
  return gatePatch(names.join(' '),'Q QB',(g,m)=>{
    const jk={J:'J',K:'K'};
    if(mode==='T flip-flop'){jk.J='T';jk.K='T';}
    if(mode==='D flip-flop'){jk.J='D';jk.K=g('NOT','ND','D');}
    m('7476 JK section',{...jk,CLK:'CLK',PRE:'5V',CLR:'5V'},{Q:'Q',QB:'QB'},(q,j,k,c,p,r)=>{
      if(p===0&&r===0)return [undefined,undefined];
      if(r===0)return [0,1];if(p===0)return [1,0];return [q,1-q];
    },{init:0,tick:(q,j,k,clk,p,r)=>clk===1&&isBit(j)&&isBit(k)&&p===1&&r===1?((j&(1-q))|((1-k)&q)):undefined});
  });
}
addDec(8,'JK, T and D flip-flops','47–48','Verify the JK master–slave flip-flop and wire T and D equivalents using the 7476.',[
  ...['JK Master–Slave','T flip-flop','D flip-flop'].map(n=>perMode(n,flipPatch(n),clockSteps))
]);
function registerPatch(mode){
  const ring=mode==='Ring', johnson=mode==='Johnson';
  const left=mode==='Shift left', parallel=mode==='PIPO', selectable=mode==='PISO'||ring;
  const qs=['QA','QB','QC','QD'];
  const inputs=['CLK',...(selectable?['MODE']:[]),...(ring?[]:selectable||parallel?['D3','D2','D1','D0']:[]),...(johnson||ring||parallel?[]:['SER'])];
  return gatePatch(inputs.join(' '),qs.join(' '),(g,m)=>{
    const serial=ring?'QD':johnson?g('NOT','FB','QD'):parallel||left?'GND':'SER';
    const inputs={SER:serial,A:ring?'GND':left?'QB':selectable||parallel?'D3':'GND',B:ring?'GND':left?'QC':selectable||parallel?'D2':'GND',C:ring?'GND':left?'QD':selectable||parallel?'D1':'GND',D:ring?'5V':left?'SER':selectable||parallel?'D0':'GND',
      MODE:selectable?'MODE':left||parallel?'5V':'GND',CLK1:left||parallel?'GND':'CLK',CLK2:selectable||left||parallel?'CLK':'GND'};
    m('7495 shift register',inputs,io(qs),state=>state,{
      pins:{SER:1,A:2,B:3,C:4,D:5,MODE:6,CLK2:8,CLK1:9,QA:13,QB:12,QC:11,QD:10,VCC:14,GND:7},init:[0,0,0,0],
      tick:(q,s,a,b,c,d,mode,c1,c2)=>mode===1&&c2===1&&[a,b,c,d].every(isBit)?[a,b,c,d]:mode===0&&c1===1&&isBit(s)?[s,...q.slice(0,3)]:undefined
    });
  });
}
addDec(9,'7495 shift register','49–52','Wire serial and parallel operations and observe the effect of each clock pulse.',[
  ...['Shift left','Shift right','SISO','SIPO','PISO','PIPO'].map(n=>perMode(n,registerPatch(n),[clockSteps[0],n==='PISO'?'Set MODE to 1 and pulse once to load. Set MODE to 0 and pulse to shift data out at QD.':n==='Shift left'?'Use the parallel-load inputs and feedback leads to shift toward QA.':'Change the input data between pulses and record the outputs.',clockSteps[2]]))
]);
addDec(10,'Ring and Johnson counters','53–55','Wire the shift-register feedback path and observe four-state and eight-state sequences.',[
  perMode('Ring',registerPatch('Ring'),[clockSteps[0],'Set MODE = 1 and pulse once to load 0001. Set MODE = 0 and pulse to circulate the bit.',clockSteps[2]]),
  perMode('Johnson',registerPatch('Johnson'),[clockSteps[0],'Feed the last output back through the inverter and start at 0000.',clockSteps[2]])
]);
function counterPatch(kind){
  const mod=kind.includes('decade')?10:kind.includes('3-bit')?8:16;
  const ud=kind.includes('up/down'), width=mod===8?3:4, qs=digits('Q',width);
  return gatePatch('CLK RESET'+(ud?' DIR':''),qs.join(' '),(g,m)=>{
    m(kind,{CLK:'CLK',CLR:'RESET',...(ud?{DIR:'DIR'}:{})},io(qs),n=>bits(n,width),{init:0,tick:(n,clk,clear,dir)=>clk===1&&isBit(clear)?clear?0:(n+(dir===1?-1:1)+mod)%mod:undefined});
  });
}
addDec(11,'Synchronous and ripple counters','56–61, 65–66','Test representative count sequences and wraparound in the counter modules.',[
  ...['7476 3-bit ripple','7476 3-bit synchronous','7490 decade','74192 decade up/down','74193 binary up/down'].map(n=>perMode(n,counterPatch(n),[clockSteps[0],'RESET = 1 clears on the next training pulse. DIR = 1 selects down where available. The scope samples settled states.',clockSteps[2]]))
]);
function sequencePatch(moore){
  return gatePatch('CLK X RESET','Q1 Q0 Y',(g,m)=>{
    m((moore?'Moore':'Mealy')+' 101 detector',{CLK:'CLK',X:'X',CLR:'RESET'},{Q1:'Q1',Q0:'Q0',Y:'Y'},(n,clk,x)=>[...bits(n,2),moore?+(n===3):isBit(x)?+(n===2&&x===1):undefined],{
      init:0,tick:(n,clk,x,reset)=>{
        if(clk!==1||!isBit(x)||!isBit(reset))return;
        if(reset)return 0;
        if(n===0)return x?1:0;
        if(n===1||n===3)return x?1:2;
        return x?(moore?3:1):0;
      }
    });
  });
}
addDec(12,'Mealy and Moore circuits','62–64','Test overlapping detection of 101 and compare when Mealy and Moore outputs change.',[
  ...[false,true].map(m=>perMode(m?'Moore 101':'Mealy 101',sequencePatch(m),[clockSteps[0],'Apply 1, 0, 1, 0, 1 on X, one bit per clock. Compare the output before and after each pulse.',clockSteps[2]]))
]);
function muxArithmetic(sub,full){
  const names=full?'A B Cin':'A B';
  return gatePatch(names,'S C',(g,m)=>{
    const zero='GND',one='5V',c=full?'Cin':zero,not=full?g('NOT','NCI','Cin'):one;
    const sum=[c,not,not,c];
    const extra=sub?[c,one,zero,c]:[zero,c,c,one];
    const keys=split('A B C0 C1 C2 C3 G1 D0 D1 D2 D3 G2');
    m('74153 dual 4:1 MUX',io(keys,['A','B',...sum,zero,...extra,zero]),{Y1:'S',Y2:'C'},(a,b,c0,c1,c2,c3,g1,d0,d1,d2,d3,g2)=>{
      const n=2*a+b;return [g1?0:[c0,c1,c2,c3][n],g2?0:[d0,d1,d2,d3][n]];
    },{pins:{A:2,B:14,C0:6,C1:5,C2:4,C3:3,G1:1,D0:10,D1:11,D2:12,D3:13,G2:15,Y1:7,Y2:9,VCC:16,GND:8}});
  });
}
function demuxArithmetic(sub){
  return gatePatch('A B Cin','S C',(g,m)=>{
    const nA=g('NOT','NA','A');
    const mins=Array.from({length:8},(_,i)=>'M'+i);
    m('74139 dual decoder',{
      B1:'B',A1:'Cin',G1:'A',B2:'B',A2:'Cin',G2:nA
    },io(split('Y10 Y11 Y12 Y13 Y20 Y21 Y22 Y23'),mins),
    (b,a,enable1,b2,a2,enable2)=>[...Array.from({length:4},(_,i)=>enable1||+(i!==2*b+a)),...Array.from({length:4},(_,i)=>enable2||+(i!==2*b2+a2))],
    {pins:{G1:1,A1:2,B1:3,Y10:4,Y11:5,Y12:6,Y13:7,GND:8,Y23:9,Y22:10,Y21:11,Y20:12,B2:13,A2:14,G2:15,VCC:16}});
    const combine=(out,indices)=>{
      const [a,b,c,d]=indices.map(i=>mins[i]);
      const x=g('NAND',out+'L',a,b),y=g('NAND',out+'H',c,d);
      g('OR',out,x,y);
    };
    combine('S',[1,2,4,7]);
    combine('C',sub?[1,2,3,7]:[3,5,6,7]);
  });
}
const muxActivity=dec.find(item=>item.number===5);
for(const [name,config] of [
  ['74153 full adder',muxArithmetic(false,true)],['74153 half subtractor',muxArithmetic(true,false)],['74153 full subtractor',muxArithmetic(true,true)],
  ['74139 full adder',demuxArithmetic(false)],['74139 full subtractor',demuxArithmetic(true)]
]){
  muxActivity.variants.push(perMode(name,config,[normalSteps[0],'Use S for sum or difference and C for carry or borrow. Step through every input combination.',normalSteps[2]]));
}

const gen=terminalPart('GEN','Function generator','OUT GND');
const scope=terminalPart('CRO','Oscilloscope','CH1 CH2 GND');
const supply=terminalPart('PSU','DC supply','+ GND -');
const grounded=terminalPart('GND','Common ground','0');
const passive=(id,value)=>terminalPart(id,id+' · '+value,'1 2');
const diode=(id,value='1N4007')=>terminalPart(id,id+' · '+value,'A K');
const transistor=(id,value='BC107')=>terminalPart(id,id+' · '+value,'B C E');
const analogBench=(cards,nets)=>({cards,nets:connectionNets(nets)});
const signalControls=(vpp=8,f=1000,shape='Sine')=>({
  amplitude:range('Generator amplitude',.01,24,.01,vpp,'Vpp'),frequency:range('Generator frequency',50,20000,50,f,'Hz'),shape:pick('Generator waveform',['Sine','Square','Triangle'],shape)
});
const display=pick('Scope display',['Time traces','Transfer curve']);
const ampView=pick('Instrument',['Time traces','Gain sweep']);
const scopeSteps=['Use patch leads to connect the components, generator and scope. Tie their ground terminals to the same reference.','Switch on the virtual bench. Change generator or circuit values and inspect the traces.','Record readings at the manual settings, then vary one setting at a time.'];
const powered=pick('Bench power',['Off','On']);
const aec=[];
function addAnalog(id,label,pages,aim,variants,note){
  aec.push({subject:'AEC',id:'A'+id,number:id,label,pages,aim,model:'Circuit model',variants,note});
}
function av(title,bench,controls,calc,steps=scopeSteps){return {title,bench,controls:{power:powered,...controls},calc,steps};}
const sourceWave=(phase,shape)=>{
  if(shape==='Square')return Math.sin(phase)>=0?1:-1;
  if(shape==='Triangle')return 2/Math.PI*Math.asin(Math.sin(phase));
  return Math.sin(phase);
};
function traces(v,fn,extra=[], options={}){
  const amp=v.amplitude/2;
  const span=options.span||2000/v.frequency;
  const signal=(t,offset=0)=>amp*sourceWave(2*Math.PI*v.frequency*t/1000+offset,v.shape);
  const observed=seq(0,span,options.samples||600,t=>fn(signal(t),t,signal));
  const vin=seq(0,span,options.samples||600,t=>signal(t));
  const ys=observed.map(p=>p[1]);const min=Math.min(...ys),max=Math.max(...ys);
  const pp=max-min, gain=pp/v.amplitude;
  const series=options.oscillator?[line('CH2 · Output',observed,1)]:[line('CH1 · Input',vin),line('CH2 · Output',observed,1),...(options.other?[line('Second collector',seq(0,span,600,t=>options.other(signal(t),t,signal)),2)]:[])];
  const chart=v.view==='Transfer curve'&&!options.oscillator
    ?curve('CRO · X–Y display','CH1 (V)','CH2 (V)',[line('Transfer characteristic',observed.map(([t,y])=>[signal(t),y]),1)])
    :curve('Oscilloscope','Time (ms)','Voltage (V)',series);
  const measurements=[metric('Output Vpp',fixed(pp,3)+' V'),metric('Minimum',fixed(min,3)+' V'),metric('Maximum',fixed(max,3)+' V'),...extra];
  const row={'Frequency (Hz)':v.frequency,'Output (Vpp)':fixed(pp,4),'Minimum (V)':fixed(min,4),'Maximum (V)':fixed(max,4)};
  if(!options.oscillator){measurements.push(metric('Vpp gain',fixed(gain,2)+'×'));row['Input (Vpp)']=v.amplitude;}
  for(const m of extra)row[m.label]=m.value;
  return result(chart,measurements,row);
}
function clipBench(mode,biased){
  const both=mode==='Double-ended', neg=mode==='Negative';
  const high=neg?'':' D1.A', low=neg?' D1.K':both?' D2.K':'';
  const hi=neg?'':biased?'PSU.+ D1.K':' D1.K';
  const lo=neg?'D1.A':both?'D2.A':'';
  const ground='GND.0 GEN.GND CRO.GND RL.2'+(biased?' PSU.GND':'')+(!biased?' '+hi:'')+(!biased?' '+lo:'');
  return analogBench([gen,scope,grounded,passive('RS','1 kΩ'),passive('RL','10 kΩ'),diode('D1'),...(both?[diode('D2')]:[]),...(biased?[supply]:[])],
    'GEN.OUT RS.1 CRO.CH1;RS.2 RL.1 CRO.CH2'+high+low+';'+ground+(biased&&hi?';'+hi:'')+(biased&&lo?';PSU.- '+lo:''));
}
function seriesClip(negative,biased){
  const driver=negative?'A':'K', receiver=negative?'K':'A';
  return analogBench([gen,scope,grounded,passive('RL','10 kΩ'),diode('D1'),...(biased?[supply]:[])],
    'GEN.OUT CRO.CH1 D1.'+driver+';D1.'+receiver+' RL.1 CRO.CH2;GND.0 GEN.GND CRO.GND '+(biased?'PSU.GND;PSU.'+(negative?'-':'+')+' RL.2':'RL.2'));
}
addAnalog(1,'Diode clippers','4–9','Wire single- and double-ended diode clippers and compare their waveforms and X–Y transfer curves.',[
 ...['Positive','Negative','Double-ended'].flatMap(mode=>[false,true].map(biased=>av(mode+(mode==='Double-ended'?'':' shunt')+(biased?' · biased':''),clipBench(mode,biased),{...signalControls(),...(biased?{bias:range('Reference magnitude',0,4,.1,2,'V')}:{ }),view:display},v=>{
   const high=mode==='Negative'?Infinity:(v.bias||0)+v.vf;
   const low=mode==='Positive'?-Infinity:-(v.bias||0)-v.vf;
   return traces(v,x=>Math.max(low,Math.min(high,x*10/11)),[metric('Upper knee',isFinite(high)?fixed(high)+' V':'—'),metric('Lower knee',isFinite(low)?fixed(low)+' V':'—')]);
 }))),
 ...[false,true].flatMap(negative=>[false,true].map(biased=>av((negative?'Negative':'Positive')+' series'+(biased?' · biased':''),seriesClip(negative,biased),{
  ...signalControls(),...(biased?{bias:range('Reference magnitude',0,4,.1,2,'V')}:{ }),view:display
 },v=>{
   const ref=(negative?-1:1)*(v.bias||0);
   return traces(v,x=>negative?Math.max(ref,x-v.vf):Math.min(ref,x+v.vf),[metric('Clamp reference',fixed(ref)+' V')]);
 })))
],'Piecewise silicon diode model with a nominal 0.7 V forward drop at 25 °C and a loaded resistor divider. The reference is 0 V in the unbiased configurations.');
function clamperBench(positive,biased){
  const output=positive?'K':'A',ref=positive?'A':'K';
  return analogBench([gen,scope,grounded,passive('C1','1 µF'),passive('RL','10 kΩ'),diode('D1'),...(biased?[supply]:[])],
    'GEN.OUT C1.1 CRO.CH1;C1.2 RL.1 CRO.CH2 D1.'+output+';GND.0 GEN.GND CRO.GND RL.2 '+(biased?'PSU.GND;PSU.'+(positive?'+':'-')+' D1.':'D1.')+ref);
}
addAnalog(2,'Diode clampers','10–12','Wire positive and negative clampers with optional DC bias, then measure the shifted peak.',[
 ...[true,false].flatMap(pos=>[false,true].map(bias=>av((pos?'Positive':'Negative')+(bias?' · biased':''),clamperBench(pos,bias),{...signalControls(),...(bias?{bias:range('Reference magnitude',0,4,.1,2,'V')}:{})},v=>{
   const polarity=pos?1:-1, shift=polarity*Math.max(0,v.amplitude/2-v.vf+(v.bias||0));
   return traces(v,(input,t)=>input+shift*Math.exp(-((t*v.frequency/1000)%1)/(v.frequency*.01)),[metric('Approx. DC shift',fixed(shift)+' V'),metric('RC time constant','10 ms')]);
 })))
],'Steady-state clamping approximation with a silicon diode and RC droop. The model assumes the capacitor has had time to charge.');
function rcBench(integrator){
  const series=integrator?'R1':'C1',load=integrator?'C1':'R1';
  return analogBench([gen,scope,grounded,passive('R1','series/shunt R'),passive('C1','series/shunt C')],
    'GEN.OUT CRO.CH1 '+series+'.1;'+series+'.2 '+load+'.1 CRO.CH2;GND.0 GEN.GND CRO.GND '+load+'.2');
}
addAnalog(3,'RC integrator and differentiator','13–16','Patch a low-pass integrator and high-pass differentiator and inspect their square-wave responses.',[
 ...[true,false].map(integrator=>av(integrator?'Integrator':'Differentiator',rcBench(integrator),{
   ...signalControls(5,1000,'Square'),r:range('Resistance',1,30,.1,5.6,'kΩ'),c:integrator?range('Capacitance',.1,10,.1,2.2,'µF'):range('Capacitance',100,10000,10,220,'pF')
 },v=>{
   const tau=v.r*1000*v.c*(integrator?1e-6:1e-12), a=v.amplitude/2, omega=2*Math.PI*v.frequency;
   const squareDecay=Math.exp(-.5/(v.frequency*tau));
   const squareLow=(t)=>{
     const cycles=t*v.frequency/1000, half=Math.floor(cycles*2), dt=(cycles-half/2)/v.frequency, sign=half%2?-1:1;
     return sign*a*(1-2*Math.exp(-dt/tau)/(1+squareDecay));
   };
   const cutoff=1/(2*Math.PI*tau);
   return traces(v,(input,t)=>{
      if(v.shape==='Square'){const low=squareLow(t);return integrator?low:input-low;}
      const w=omega*tau;
      if(v.shape==='Sine')return a*(integrator?1:w)/Math.hypot(1,w)*Math.sin(omega*t/1000+(integrator?0:Math.PI/2)-Math.atan(w));
      let sum=0;
      for(let n=1;n<=19;n+=2)sum+=(-1)**((n-1)/2)*8*a/(Math.PI*n)**2*(integrator?1:n*w)/Math.hypot(1,n*w)*Math.sin(n*omega*t/1000+(integrator?0:Math.PI/2)-Math.atan(n*w));
      return sum;
   },[metric('Cutoff',fixed(cutoff,1)+' Hz'),metric('Time constant',fixed(tau*1e6,1)+' µs')]);
 }))
],'Ideal passive RC response with a high-impedance scope. The output is measured across C for integration and R for differentiation.');
const clamp=(x,limit)=>Math.max(-limit,Math.min(limit,x));
function ampResult(v,gain,lo,hi,{limit=5,inverting=false,ri,ro,extras=[]}={}){
  limit*=v.rail/settings.rail.value;
  const roll=f=>gain/Math.hypot(1,lo/f)/Math.hypot(1,f/hi);
  const dbv=x=>20*Math.log10(Math.max(1e-9,x));
  const metrics=[metric('Midband gain',fixed(gain,2)+'× / '+fixed(dbv(gain),1)+' dB'),
    metric('Lower cutoff',fixed(lo,1)+' Hz'),metric('Upper cutoff',fixed(hi,0)+' Hz'),metric('Bandwidth',fixed(hi-lo,0)+' Hz'),
    ...(ri===undefined?[]:[metric('Input impedance',fixed(ri,1)+' Ω')]),...(ro===undefined?[]:[metric('Output impedance',fixed(ro,1)+' Ω')]),...extras];
  if(v.view==='Gain sweep')return result(curve('AC gain response','log₁₀ frequency (Hz)','Voltage gain (dB)',[line('Voltage gain',seq(Math.max(0,Math.log10(lo)-1.5),Math.log10(hi)+1.5,420,x=>dbv(roll(10**x))))],[Math.log10(v.frequency)]),[metric('Gain at cursor',fixed(dbv(roll(v.frequency)),2)+' dB'),...metrics],
    {'Frequency (Hz)':v.frequency,'Gain (dB)':fixed(dbv(roll(v.frequency))),...Object.fromEntries(metrics.map(m=>[m.label,m.value]))});
  const phase=(inverting?Math.PI:0)+Math.atan(lo/v.frequency)-Math.atan(v.frequency/hi);
  return traces(v,(x,t,sig)=>clamp(roll(v.frequency)*sig(t,phase),limit),metrics);
}
const commonAmpControls=(vpp=.03)=>({...signalControls(vpp,1000),view:ampView,load:range('Load resistance',.5,100,.5,10,'kΩ')});
const lm386=analogBench([gen,scope,grounded,supply,part('U1','LM386',{1:'1 Gain',2:'2 IN−',3:'3 IN+',4:'4 GND',5:'5 OUT',6:'6 VS',7:'7 Bypass',8:'8 Gain'}),passive('C1','220 µF output'),passive('SPK','speaker load')],
  'GEN.OUT U1.3 CRO.CH1;GND.0 GEN.GND CRO.GND PSU.GND U1.2 U1.4 SPK.2;PSU.+ U1.6;U1.5 C1.1;C1.2 SPK.1 CRO.CH2');
function ceBench(fet=false,feedback=''){
  const dev=fet?terminalPart('Q1','JFET · common source','G D S'):transistor('Q1','SL100 / NPN');
  const input=fet?'G':'B', emitter=fet?'S':'E', collector=fet?'D':'C';
  const bipolarBias=fet?' R2.1':' R1.2 R2.1';
  const gnd='GND.0 GEN.GND CRO.GND PSU.GND R2.2 RE.2 RL.2'+(!feedback?' CE.2':'');
  const rails='PSU.+ RC.1'+(fet?'':' R1.1');
  const cardList=[gen,scope,grounded,supply,dev,passive('RC',fet?'drain resistor':'2.2 kΩ collector'),passive('RE',fet?'source resistor':'470 Ω emitter'),...(fet?[]:[passive('R1','47 kΩ bias')]),passive('R2',fet?'gate leak':'10 kΩ bias'),passive('CIN','input coupling'),passive('COUT','output coupling'),passive('RL','load'),...(feedback?[]:[passive('CE','bypass')]),...(feedback==='shunt'?[passive('RF','feedback resistor')]:[])];
  return analogBench(cardList,
    'GEN.OUT CRO.CH1 CIN.1;CIN.2 Q1.'+input+bipolarBias+(feedback==='shunt'?' RF.1':'')+';Q1.'+collector+' RC.2 COUT.1'+(feedback==='shunt'?' RF.2':'')+';Q1.'+emitter+' RE.1'+(!feedback?' CE.1':'')+';COUT.2 CRO.CH2 RL.1;'+gnd+';'+rails);
}
addAnalog(4,'Audio amplifier','17–20','Patch the audio input, supply, coupling capacitor, scope and load around an LM386.',[
 av('LM386',lm386,{...commonAmpControls(.1),load:range('Speaker load',4,32,1,8,'Ω')},v=>ampResult(v,20*v.load/(v.load+.3),1/(2*Math.PI*v.load*220e-6),20000,{limit:3.3,ri:50000,ro:.3}))
],'Uses a low-order LM386 gain model and an AC-coupled load. Default gain assumes pins 1 and 8 are open.');
addAnalog(5,'RC-coupled BJT amplifier','20–23','Patch the common-emitter circuit and measure midband gain and frequency response.',[
 av('Common emitter',ceBench(),commonAmpControls(),v=>ampResult(v,92*v.load/(v.load+2.2),92,350000,{inverting:true,limit:3.4,ri:1400,ro:2200}))
],'Small-signal approximation with limited output swing. The frequency sweep is plotted against log₁₀(f/Hz).');
function diffBench(mode){
  const two=mode==='Differential';
  const g='GND.0 GEN.GND CRO.GND PSU.GND'+(mode==='Single input'?' Q2.B':'')+' RE.2'+(two?' INV.GND':'');
  return analogBench([gen,scope,grounded,supply,transistor('Q1'),transistor('Q2'),passive('RC1','4.7 kΩ'),passive('RC2','4.7 kΩ'),passive('RE','10 kΩ tail'),...(two?[terminalPart('INV','Inverted generator output','IN OUT GND')]:[])],
   'GEN.OUT CRO.CH1 Q1.B'+(mode==='Common mode'?' Q2.B':'')+(two?' INV.IN;INV.OUT Q2.B':'')+';'+g+';PSU.+ RC1.1 RC2.1;Q1.C RC1.2 CRO.CH2;Q2.C RC2.2;Q1.E Q2.E RE.1');
}
addAnalog(6,'BJT differential amplifier','27–30','Wire single-ended, differential and common-mode inputs, then compare collector waveforms and CMRR.',[
 ...['Single input','Differential','Common mode'].map(mode=>av(mode,diffBench(mode),signalControls(.05),v=>{
   const k=(mode==='Common mode'?.26:mode==='Differential'?36:18)/Math.hypot(1,50/v.frequency)/Math.hypot(1,v.frequency/1e6);
   return traces(v,x=>clamp(-k*x,.4*v.rail),[metric('Estimated CMRR',fixed(20*Math.log10(18/.26),1)+' dB')],{other:x=>clamp((mode==='Common mode'?-k:k)*x,.4*v.rail)});
 }))
],'Matched-transistor approximation with illustrative 50 Hz and 1 MHz poles. The second collector trace is shown for comparison with the probed collector.');
function oscillatorBench(kind){
  const rc=kind==='RC phase shift', hartley=kind==='Hartley';
  const shared=[scope,grounded,supply,transistor('Q1'),passive('RC','collector bias'),passive('RE','emitter bias'),passive('R1','base bias'),passive('R2','base return')];
  const gnd='GND.0 CRO.GND PSU.GND R2.2 RE.2';
  const vcc='PSU.+ RC.1 R1.1';
  if(rc){
    return analogBench([...shared,...[1,2,3].flatMap(i=>[passive('CF'+i,'2.2 nF'),passive('RF'+i,'phase resistor')])],
      gnd+' RF1.2 RF2.2 RF3.2;'+vcc+';RE.1 Q1.E;RC.2 Q1.C CRO.CH2 CF1.1;CF1.2 RF1.1 CF2.1;CF2.2 RF2.1 CF3.1;CF3.2 RF3.1 Q1.B R1.2 R2.1');
  }
  const tank=hartley?[passive('L1','tank inductor 1'),passive('L2','tank inductor 2'),passive('CT','tank capacitor')]:[passive('LT','tank inductor'),passive('C1','tank capacitor 1'),passive('C2','tank capacitor 2')];
  return analogBench([...shared,...tank,passive('CC','tank coupling'),passive('CF','feedback coupling')],
    gnd+(hartley?' L2.2 CT.2':' LT.2 C2.2')+';'+vcc+';RE.1 Q1.E;RC.2 Q1.C CC.1 CRO.CH2;Q1.B R1.2 R2.1 CF.2;'+(hartley?'CC.2 L1.1 CT.1;L1.2 L2.1 CF.1':'CC.2 LT.1 C1.1;C1.2 C2.1 CF.1'));
}
const oscSteps=['Patch the bias network and feedback network. Connect scope ground and CH2.','Switch on bench power. Read the predicted frequency and observe the oscillation.','Vary the tuning components and record the change in frequency.'];
function oscResult(f,output=2){
  return traces({amplitude:output,frequency:f,shape:'Sine'},x=>x,[metric('Oscillation frequency',fixed(f/1000,2)+' kHz'),metric('Period',fixed(1e6/f,2)+' µs')],{oscillator:true});
}
addAnalog(7,'Hartley and Colpitts oscillators','31–34','Patch the LC feedback network and investigate how L and C set the predicted oscillation frequency.',[
 av('Hartley',oscillatorBench('Hartley'),{l1:range('L1',1,6,.1,2.2,'mH'),l2:range('L2',1,6,.1,2.2,'mH'),c:range('Tank capacitor',100,1600,10,470,'pF')},v=>oscResult(1/(2*Math.PI*Math.sqrt((v.l1+v.l2)*1e-3*v.c*1e-12))),oscSteps),
 av('Colpitts',oscillatorBench('Colpitts'),{l:range('Tank inductor',1,6,.1,2.2,'mH'),c1:range('C1',.4,2.8,.1,1,'nF'),c2:range('C2',.4,2.8,.1,1,'nF')},v=>oscResult(1/(2*Math.PI*Math.sqrt(v.l*1e-3*v.c1*v.c2/(v.c1+v.c2)*1e-9))),oscSteps)
],'Uses the ideal LC tank equation. The Hartley model assumes negligible mutual inductance. The wave display assumes sustained oscillation.');
addAnalog(8,'RC phase-shift oscillator','35–37','Wire three RC feedback sections and use the scope to compare predicted oscillation frequency with the component settings.',[
 av('RC phase shift',oscillatorBench('RC phase shift'),{r:range('Each phase resistor',4,15,.1,5.6,'kΩ'),c:range('Each phase capacitor',1,6,.1,2.2,'nF'),k:range('Loading ratio K',0,4,.1,1)},v=>oscResult(1/(2*Math.PI*v.r*1e3*v.c*1e-9*Math.sqrt(6+4*v.k))),oscSteps)
],'Uses the phase-shift frequency equation from the manual. The simplified waveform assumes enough amplifier gain for sustained oscillation.');
addAnalog(9,'Common-source amplifier','38–42','Wire the JFET common-source amplifier and compare its time waveform and AC gain sweep.',[
 av('JFET common source',ceBench(true),commonAmpControls(.1),v=>ampResult(v,9*v.load/(v.load+3.3),45,320000,{inverting:true,limit:4,ri:1000000,ro:3300}))
],'Small-signal JFET model with illustrative poles. The manual uses PSpice for the full device simulation.');
addAnalog(10,'Feedback amplifiers','43–46','Compare voltage gain, cutoff frequencies, bandwidth, and impedances with and without feedback.',[
 ...['Without feedback','Current-series','Voltage-shunt'].map((x,i)=>av(x,ceBench(false,i===1?'series':i===2?'shunt':''),commonAmpControls(.02),v=>{
   const g=[85,15,20][i]*v.load/(v.load+2.2);
   return ampResult(v,g,[105,38,42][i],[130000,645000,540000][i],{inverting:true,limit:4,ri:[1500,7800,440][i],ro:[2200,5600,520][i]});
 }))
],'Uses representative small-signal poles and impedances to demonstrate feedback trends. Values are approximate.');
function darlington(bootstrap){
  return analogBench([gen,scope,grounded,supply,transistor('Q1','2N3904'),transistor('Q2','2N3904'),passive('R1','68 kΩ bias'),passive('R2','180 kΩ bias'),passive('R3','emitter load'),passive('CI','0.47 µF input'),passive('CO','0.47 µF output'),passive('RL','load'),...(bootstrap?[passive('CB','bootstrap capacitor'),passive('RB','bootstrap resistor')]:[])],
    'GEN.OUT CRO.CH1 CI.1;GND.0 GEN.GND CRO.GND PSU.GND RL.2 R3.2 R2.2;PSU.+ Q1.C Q2.C R1.1;CI.2 Q1.B R2.1 '+(bootstrap?'RB.2;R1.2 RB.1 CB.1':'R1.2')+';Q1.E Q2.B;Q2.E R3.1 CO.1'+(bootstrap?' CB.2':'')+';CO.2 RL.1 CRO.CH2');
}
addAnalog(11,'Darlington emitter follower','47–50','Wire a Darlington pair with optional bootstrap and compare gain, bandwidth, and input impedance.',[
 ...[false,true].map(boot=>av(boot?'With bootstrap':'Without bootstrap',darlington(boot),commonAmpControls(1),v=>ampResult(v,.98*v.load/(v.load+.065),boot?30:60,boot?850000:710000,{limit:4,ri:boot?740000:118000,ro:65})))
],'Uses approximate small-signal follower behaviour and representative poles for the two configurations.');
function pushBench(bias){
  return analogBench([gen,scope,grounded,supply,transistor('QN','2N3904 NPN'),transistor('QP','2N3906 PNP'),passive('RL','output load'),...(bias?[terminalPart('BIAS','Class AB bias network','IN BP BN GND')]:[])],
   'GEN.OUT CRO.CH1 '+(bias?'BIAS.IN;BIAS.BP QN.B;BIAS.BN QP.B':'QN.B QP.B')+';PSU.+ QN.C;PSU.- QP.C;QN.E QP.E RL.1 CRO.CH2;GND.0 GEN.GND CRO.GND PSU.GND RL.2'+(bias?' BIAS.GND':''));
}
addAnalog(12,'Push–pull amplifier','51–54','Measure crossover distortion, output current and the idealized Class B efficiency trend.',[
 ...[false,true].map(bias=>av(bias?'With bias · Class AB':'Unbiased · Class B',pushBench(bias),{...signalControls(2,50),load:range('Load resistance',1,30,.5,1,'kΩ'),view:display},v=>{
  const knee=bias?Math.max(0,v.vf-.65):v.vf, output=x=>Math.min(v.rail-.2,Math.max(0,Math.abs(x)-knee)), peak=output(v.amplitude/2), i=peak/(v.load*1000);
  const samples=seq(0,2*Math.PI,720,phase=>output(v.amplitude/2*Math.sin(phase)));
  const sum=samples.slice(0,-1).reduce(([avg,sq],[,y])=>[avg+y/720,sq+y*y/720],[0,0]);
  const pdc=v.rail*sum[0]/(v.load*1000)+(bias?.0012:0), pac=sum[1]/(v.load*1000);
  return traces(v,x=>Math.sign(x)*output(x),[metric('Peak load current',fixed(i*1000,3)+' mA'),metric('Estimated efficiency',pdc?fixed(pac/pdc*100,1)+'%':'—')]);
 }))
],'Uses a complementary transistor dead-zone model. The biased mode represents an approximate bias network. PSpice is required for transistor-level distortion and bias results.');
function analogRun(exercise,v){
  if(v.power!=='On')return 'Switch on the virtual bench after completing the connections.';
  return checkPatch(exercise.bench);
}

const scopeRF=terminalPart('MTR','Detector / meter','IN');
const rfSource=terminalPart('RF','RF source','OUT');
const pad=terminalPart('PAD','3 dB attenuator','IN OUT');
const loadsBox=terminalPart('TERM','50 Ω matched loads','A B');
const coaxBench=(cards,nets)=>({cards,nets:typeof nets==='function'?()=>connectionNets(nets()):connectionNets(nets)});
function commPatch(id,variant){
  switch(id){
    case '1':return coaxBench([
      terminalPart('KLY','Klystron','RF'),terminalPart('ISO','Isolator','IN OUT'),terminalPart('ATT','Variable attenuator','IN OUT'),
      terminalPart('FREQ','Frequency meter','IN OUT'),terminalPart('LINE','Slotted line','IN OUT PROBE'),terminalPart('LOAD','Termination','IN'),scopeRF
    ],'KLY.RF ISO.IN;ISO.OUT ATT.IN;ATT.OUT FREQ.IN;FREQ.OUT LINE.IN;LINE.OUT LOAD.IN;LINE.PROBE MTR.IN');
    case '2':return coaxBench([rfSource,terminalPart('TEE','Magic Tee','1 2 3 4'),scopeRF,
      terminalPart('LA','Matched load A','IN'),terminalPart('LB','Matched load B','IN')],()=>{
      const a=values.input[0],b=values.det[0];
      const unused=['1','2','3','4'].filter(x=>x!==a&&x!==b);
      if(activeBench.positions.get('LA')?.dock==='TEE.'+unused[1]||activeBench.positions.get('LB')?.dock==='TEE.'+unused[0])unused.reverse();
      return 'RF.OUT TEE.'+a+';TEE.'+b+' MTR.IN;TEE.'+unused[0]+' LA.IN;TEE.'+unused[1]+' LB.IN';
    });
    case '3':return coaxBench([rfSource,pad,terminalPart('DEV','Directional coupler','1 2 3 4'),scopeRF,loadsBox],()=>{
      if(values.path==='Direct reference')return 'RF.OUT PAD.IN;PAD.OUT MTR.IN';
      const port=values.port[0],others=['2','3','4'].filter(p=>p!==port);
      return 'RF.OUT PAD.IN;PAD.OUT DEV.1;DEV.'+port+' MTR.IN;DEV.'+others[0]+' TERM.A;DEV.'+others[1]+' TERM.B';
    });
    case '4a':return coaxBench([rfSource,pad,terminalPart('DEV','Ring resonator','IN OUT'),scopeRF],()=>values.path==='Direct reference'?'RF.OUT PAD.IN;PAD.OUT MTR.IN':'RF.OUT PAD.IN;PAD.OUT DEV.IN;DEV.OUT MTR.IN');
    case '4b':return coaxBench([rfSource,pad,terminalPart('DEV','Power divider','1 2 3'),scopeRF,loadsBox],()=>{
      if(values.path==='Direct reference')return 'RF.OUT PAD.IN;PAD.OUT MTR.IN';
      const d=values.route[0], a=values.route[1],unused=['1','2','3'].find(p=>p!==d&&p!==a);
      return 'RF.OUT PAD.IN;PAD.OUT DEV.'+a+';DEV.'+d+' MTR.IN;DEV.'+unused+' TERM.A';
    });
    case '5':return variant===2
      ?coaxBench([terminalPart('LED','660 nm transmitter','OUT'),terminalPart('FIBRE','Optical fibre','A B'),terminalPart('JIG','NA screen jig','IN')],'LED.OUT FIBRE.A;FIBRE.B JIG.IN')
      :coaxBench([terminalPart('GEN','Function generator','OUT GND'),terminalPart('TX','950 nm transmitter','IN GND OPT'),terminalPart('FIBRE','Fibre ends','A B'),
        terminalPart('RX','Optical receiver','OPT OUT GND'),terminalPart('CRO','Oscilloscope','CH1 CH2 GND')],
        'GEN.OUT TX.IN CRO.CH1;TX.OPT FIBRE.A;FIBRE.B RX.OPT;RX.OUT CRO.CH2;GEN.GND TX.GND RX.GND CRO.GND');
    case '6':return coaxBench([rfSource,pad,terminalPart('TX','Transmit antenna','RF'),terminalPart('RX','Receive antenna','RF'),scopeRF],'RF.OUT PAD.IN;PAD.OUT TX.RF;RX.RF MTR.IN');
    default:return null;
  }
}
function digitalDraw(plot,w,h){
  const spacing=Math.min(86,(w-20)/plot.labels.length);
  const mid=w/2-(plot.labels.length-1)*spacing/2;
  plot.labels.forEach((n,i)=>{
    const x=mid+i*spacing, y=h*.43, val=plot.levels[i];
    ctx.beginPath();ctx.arc(x,y,Math.min(15,spacing*.28),0,2*Math.PI);
    const active=plot.activeLow?val===0:val===1;
    ctx.fillStyle=active?'#dcf692':val==='short'?'#f4ab7c':'#24372d';
    ctx.strokeStyle=active?'#ebffb3':'#749286';ctx.lineWidth=2;ctx.fill();ctx.stroke();
    label(n,x,y+37,'center');label(val===0||val===1?String(val):val==='short'?'SHORT':'—',x,y+56,'center');
  });
  label(plot.activeLow?'Active-low segment outputs':'Logic 1 lights the indicator',w/2,h-25,'center');
}

$('reset').onclick=()=>{setActivity(current,variant,true);$('feedback').textContent='Setup reset. Recorded observations are kept.';};
$('record').onclick=()=>{
  if(!last){$('feedback').textContent='Complete the workbench connections and equipment setup before recording.';return;}
  const rows=observations.get(key())||[];
  rows.push({'Reading':rows.length+1,...last.row});observations.set(key(),rows);drawLog();
  $('feedback').textContent='Reading '+rows.length+' recorded.';
};
$('clear').onclick=()=>{observations.delete(key());drawLog();$('feedback').textContent='Observation table cleared.';};
$('csv').onclick=()=>{
  const rows=observations.get(key());if(!rows?.length)return;
  const cols=[...new Set(rows.flatMap(row=>Object.keys(row)))];
  const cell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const table=[cols,...rows.map(row=>cols.map(c=>row[c]))].map(row=>row.map(cell).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF',table],{type:'text/csv;charset=utf-8'}));
  const a=element('a');a.href=url;a.download=subject+'-exp-'+key()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
