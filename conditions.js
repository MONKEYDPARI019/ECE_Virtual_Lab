// A baseline is a starting point for the procedure. Sensitivity controls are
// intentionally separated from nominal values specified by the manuals.
let profile;
function conditionsFor(fields){
  const id=current.id,n=current.number;
  const setup=(reference,model,controls={},move=[])=>({reference,model,controls:{...controls,...Object.fromEntries(move.filter(k=>fields[k]).map(k=>[k,fields[k]]))}});
  const percent=range('Capacitance deviation',-20,20,1,0,'%');
  const temp=range('Junction temperature',0,85,1,25,'°C');
  const lead=range('Total test lead loss',0,6,.1,0,'dB');
  const supply=range('Supply voltage',4.5,5.5,.05,5,'V');
  if(subject==='DEC')return setup('Use the +5 V trainer with a shared ground. Set inputs before each clock pulse.','A representative 74xx TTL input accepts ≤0.8 V as low and ≥2 V as high. Outside 4.75–5.25 V, results are withheld. Timing and fan-out are idealized.',{
    vcc:supply,logicLow:range('Switch LOW',0,1.5,.05,0,'V'),logicHigh:range('Switch HIGH',1,5,.05,4,'V')});
  if(subject==='AEC'){
    if(n<3)return setup('Start at 8 Vpp and 1 kHz with a sine wave. Use the DC reference for biased circuits.','Approximate silicon knee of 0.70 V at 25 °C. The fixed-current estimate falls by 2 mV per °C.',{junction:temp});
    if(n===3)return setup('The procedure specifies a 5 Vpp square wave at 1 kHz. The design example also shows 20 Vpp.','Change the actual capacitance relative to the marked value. Watch the time constant and cutoff frequency.',{capError:percent});
    if(n===7||n===8)return setup(n===7?'Hartley and Colpitts design targets are 100 and 150 kHz. Use the fitted component values to predict the actual frequency.':'The design example targets 5 kHz. Compare the fitted RC network with the design value.','A common percentage change applies to each timing capacitor. Sustained oscillation is assumed.',{capError:percent});
    if(n===12)return setup('Compare Class B and biased operation with the same load and drive.','The symmetric rail limits output swing and sets DC power. Bias current is estimated.',{rail:range('Supply per rail',5,30,.5,30,'V'),junction:temp});
    const note={4:'LM386 with open gain pins and AC-coupled speaker.',5:'Use 10 V supply and 30 mVpp input. Sweep from 100 Hz to 3 MHz.',6:'Compare common and differential drive from 50 Hz to 1 MHz.',9:'Use the JFET small-signal model and compare AC and transient response.',10:'Start with a 10 V bias supply. Compare the three feedback circuits.',11:'Compare the emitter follower with and without bootstrap.'};
    return setup(note[n],'Supply changes scale the available output swing. Small-signal poles stay fixed. Reduce the drive to avoid clipping.',{rail:range('DC rail',5,12,.1,n===4?9:n===11?12:10,'V')});
  }
  if(subject==='C1'){
    const hardware={
      1:['100 kHz carrier at 10 Vpp. Start with a 1 kHz, 5 Vpp message.','Loaded Q controls selectivity around the LC resonance.',{tankQ:range('Loaded tank Q',2,60,1,10)}],
      2:['Apply a 500 Hz message and a 2 kHz carrier. Adjust the comparator after detection.','The detector drop reduces the envelope available to the comparator.',{drop:range('Detector drop',.1,.8,.01,.2,'V')}],
      3:['Sample a 200 Hz wave with a 10 kHz pulse train.','Pulse duration controls the energy passed by the switch.',{duty:range('Sampling duty',5,95,1,50,'%')}],
      4:['Use a 5 V supply and sweep control pin 5 from 0 to 5 V.','Timing follows the capacitor and supply. Control voltages at either rail stop oscillation.',{vcc:supply,capError:percent}],
      5:['Apply a 150 Hz, 1 Vpp square wave to the switching transistor.','The timing capacitor shifts both mark and space frequencies.',{vcc:supply,capError:percent}],
      6:['Apply 500 Hz data and a 2 kHz carrier with the dual supply.','Carrier level sets the amplitude of both opposite phases.',{carrierV:range('Carrier level',.2,10,.1,2,'Vpp')}],
      7:['Use a 10 Hz tone, 100 Hz carrier and 50 Hz deviation.','Sampling uses the 8 kHz rate passed to the manual’s FM functions. The time axis uses the same rate.',{sampleHz:range('Sampling rate',1000,16000,100,8000,'Hz')}],
      8:['Eight bits form four I/Q symbol pairs. Start with coherent detection.','Repeatable Gaussian channel noise is added before both correlators. Select a new input to compare decisions.',{noiseRms:range('Noise RMS per sample',0,16,.1,0)}],
      9:['Use two cycles of a sine wave with an 8 V peak.','The quantizer has a fixed ±8 V range. A DC offset can drive it into saturation.',{offsetV:range('Input DC offset',-5,5,.1,0,'V')}],
      10:['Interleave sine and triangular samples in alternate slots.','Link attenuation applies to both recovered channels. Slot offset swaps their order.',{linkLoss:range('Channel loss',0,40,.5,0,'dB')}],
      11:['Compare mean squared signal and noise samples.','Use positive uniform noise for the manual. Centered noise has zero expected mean.',{distribution:pick('Noise distribution',['Positive uniform','Centered uniform'])}],
      12:['Use 1 Hz and 2 Hz tones with a 10 Hz carrier.','Vary the quadrature gain to observe imbalance after coherent detection.',{qGain:range('Q path gain',.2,2,.05,1,'×')}]
    };
    return setup(...hardware[n]);
  }
  if(id==='1')return setup('Use AM and the 24 mm broad wall from the manual. Find adjacent minima with a mismatched termination.','The air-filled TE₁₀ guide has a cutoff wavelength of twice its broad wall. Equal minima positions cannot determine wavelength.',{wall:range('Broad wall',20,26,.01,24,'mm'),detectorPeak:range('Detector peak before loss',5,10,.1,8,'mV')});
  if(id==='2')return setup('Attach matched loads to both unused flanges. Compare the H and E arms using one source and one detector.','The hybrid has a fixed illustrative scattering matrix. Lead loss reduces the measured output, leaving intrinsic device loss unchanged.',{leadLoss:lead});
  if(['3','4a','4b'].includes(id))return setup(id==='4a'?'Use a 12 mm mean radius, 0.76 mm substrate and 1.84 mm track. Start the reference at 2.2 GHz.':'Use AM at 1 kHz with the 3 dB pad. Start the direct reference at 2.3 GHz. Sweep through 2.8 GHz in 0.1 GHz steps.', 'Set the VSWR reference to '+(id==='3'?'−30':'−45')+' dB using gain and range. The same lead loss applies to the reference and device paths.',{leadLoss:lead},id==='4a'?['er','h']:[]);
  if(id==='5'){
    if(variant===2)return setup('Use the 660 nm LED, 1 m plastic fibre and a screen 10 mm from the tip.','Set the external refractive index to 1 for air. In another medium use NA = n sin θ. Enter new spot diameters after each change.',{outside:range('External index',1,1.5,.01,1)});
    return setup('950 nm source and 1 mm core plastic fibre. '+(variant?'Reduce loop diameter from 6 to 2 cm.':'Compare 1 m, 3 m and the coupled route.'),'The 1 m straight run is the reference. Detector voltage follows optical power. The losses are adjustable estimates.',{fibreLoss:range('Fibre attenuation',.01,2,.01,.18,'dB/m'),...(variant?{bendLoss:range('Bend loss at 2 cm',.1,10,.1,2.9,'dB')}:{coupleLoss:range('Coupler loss',0,6,.05,.55,'dB')})});
  }
  if(id==='6')return setup('Use matching antennas with a 3 dB pad and 1 kHz AM. Sweep in 5° steps, then roll both antennas by 90°.','Friis applies beyond 2D²/λ. The absorbing option adds uniform path loss. Head angles change directional gain and polarization coupling. The plot shows the normalized receiver cut.',{leadLoss:lead},['medium','attenuation','aperture']);
  if(id==='7')return setup('In free space the E and H fields are perpendicular, with impedance near 377 Ω.','For a uniform lossless nonmagnetic dielectric, both wave speed and impedance decrease as 1/√εr.',{waveEr:range('Relative permittivity',1,12,.01,1)});
  if(id==='8'||id==='9')return setup(id==='8'?'Compare the thin-wire patterns at different lengths in wavelengths.':'Compare two half-wave dipoles at 0° and 180° progressive phase in both cuts.','In free space, frequency sets the physical dimensions. Normalized angles remain the same at fixed dimensions in wavelengths.',{carrierMHz:range('Reference frequency',50,3000,1,300,'MHz')});
  return setup('Start at '+fields.target.value+' GHz. The reference stack uses εr 3.66 and 31 mil (0.7874 mm) dielectric over a ground plane.','The feed reference is 50 Ω. The air region height is λ/2. Resonance and S11 are analytical estimates. Use HFSS for a full field solution.',{},['er','h']);
}
function conditionFault(v){
  if(subject==='DEC'){
    if(v.vcc<4.75||v.vcc>5.25)return 'Trainer supply outside the 4.75–5.25 V TTL range.';
    if(v.logicLow>.8||v.logicHigh<2||v.logicHigh>v.vcc)return 'Check switch levels. LOW ≤ 0.8 V and HIGH between 2 V and VCC.';
  }
  return '';
}
function recordConditions(data){
  for(const [k,s] of Object.entries(profile.controls)){
    if(k==='attenuation'&&values.medium==='Free space')continue;
    data.row[s.label+(s.unit?' ('+s.unit+')':'')]=values[k];
  }
  if(current.id==='6')Object.assign(data.row,{'TX yaw (°)':values.txYaw,'TX pitch (°)':values.txPitch,'RX pitch (°)':values.rxPitch});
  for(const [k,s] of Object.entries(settings)){
    if(!(k in profile.controls)&&!['gain','spanDB'].includes(k))data.row[s.label+(s.unit?' ('+s.unit+')':'')]??=values[k];
  }
}
function buildConditions(){
  const panel=$('conditions');panel.replaceChildren();
  const reset=element('button','Restore starting values');
  reset.title='Reset settings while keeping your wiring and observations';
  reset.onclick=()=>{
    for(const [k,s] of Object.entries(settings))if(values[k]!==s.value)changeField(k,s.value);
    notify('Settings restored · wiring kept');
  };
  panel.append(element('h3','Manual · pp. '+current.pages),element('p',profile.reference),element('h3','Simulation settings'),element('p',profile.model));
  for(const [k,s] of Object.entries(profile.controls))renderField(k,s,panel);
  panel.append(element('div','','conditionStatus'),reset);
}
