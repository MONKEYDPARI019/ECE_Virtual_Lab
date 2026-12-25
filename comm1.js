// 22ECL52. Pin-level assembly for Part A, signal-flow blocks for Part B.
const com1=[];
const signalPart=(id,label)=>terminalPart(id,label,'OUT GND');
const message=signalPart('MSG','Message generator');
const carrier=signalPart('CAR','Carrier generator');
const five=terminalPart('DC','5 V supply','+ GND');
const dual=terminalPart('DC','±12 V supply','+ GND -');
const opamp=part('U1','μA741',{2:'2 IN−',3:'3 IN+',4:'4 V−',6:'6 OUT',7:'7 V+'});
const timer555=part('IC','NE555',{1:'1 GND',2:'2 TRIG',3:'3 OUT',4:'4 RESET',5:'5 CTRL',6:'6 THR',7:'7 DIS',8:'8 VCC'});
const hz=(label,min,max,start)=>range(label,min,max,1,start,'Hz');
const TAU=Math.PI*2;
const sinAt=(f,t)=>Math.sin(TAU*f*t);
const sampled=(name,fn,color=0)=>({name,fn,color});
function signals(title,duration,traces,readings,extra={},count=1800){
  const ms=duration<1;
  const lines=traces.map(s=>line(s.name,seq(0,duration,count,t=>s.fn(t)).map(([x,y])=>[ms?x*1000:x,y]),s.color));
  return result(curve(title,ms?'Time (ms)':'Time (s)','Amplitude',lines),readings,
    {...extra,...Object.fromEntries(readings.map(m=>[m.label,m.value]))});
}
function addCom1(pages,label,aim,bench,controls,steps,calc,note){
  const number=com1.length+1;
  com1.push({subject:'C1',number,id:'C'+number,pages,label,aim,bench,controls,steps,calc,note,
    model:number<7?'Behavioral circuit model':'Sampled signal model'});
}
const carrierControls=(fm,fc)=>({fm:hz('Message',50,1000,fm),fc:hz('Carrier',1000,20000,fc)});
const tone=(v,t)=>sinAt(v.fm,t);
const bit=(v,t)=>tone(v,t)>=0?1:0;
const commonGround='MSG.GND CAR.GND CRO.GND';
const k10=id=>passive(id,'10 kΩ');
const k1=id=>passive(id,'1 kΩ');
const cap=id=>passive(id,'0.01 μF');
addCom1('1–3','Transistor AM','Measure modulation depth and tune the collector circuit for maximum output.',
  analogBench([message,carrier,five,scope,transistor('Q1','SL100'),passive('R1','100 kΩ'),passive('R2','39 kΩ'),passive('RE','560 Ω'),passive('C1','1 μF'),cap('C2'),passive('C3','1 μF'),passive('L1','Variable inductor')],
  'CAR.OUT C1.1;C1.2 Q1.B R1.2 R2.1;DC.+ R1.1 C2.1 L1.1;L1.2 C2.2 Q1.C C3.1;C3.2 CRO.CH2;Q1.E RE.1;RE.2 MSG.OUT CRO.CH1;DC.GND R2.2 '+commonGround),
  {fm:hz('Message',200,3000,1000),fc:range('Carrier',80000,120000,100,100000,'Hz'),am:range('Message level',0,14,.1,5,'Vpp'),ac:range('Carrier level',2,12,.1,10,'Vpp'),L:range('Collector inductance',150,350,.1,220,'μH')},
  ['Patch the SL100 and LC tank. Start with the 220 μH inductor shown in the diagram.','Apply 100 kHz at 10 Vpp. Tune L for maximum output, then set 1 kHz at 5 Vpp.','Vary the message level. Compare (Vmax − Vmin)/(Vmax + Vmin) with Am/Ac before overmodulation.'],
  v=>{
    const m=v.am/v.ac, f0=1/(TAU*Math.sqrt(v.L*1e-14)), a=v.ac/2/Math.hypot(1,v.tankQ*(v.fc/f0-f0/v.fc));
    return signals('AM envelope',2/v.fm,[sampled('Message',t=>v.am/2*tone(v,t)),sampled('AM',t=>a*(1+m*tone(v,t))*sinAt(v.fc,t),1)],
      [metric('Modulation index',fixed(m,3)),metric('Tank resonance',fixed(f0/1000)+' kHz'),metric('Vmax',fixed(a*(1+m))+' V'),metric('Vmin',m>1?'Overmodulated':fixed(a*(1-m))+' V')],{},Math.max(2000,Math.ceil(20*v.fc/v.fm)));
  },'Tuned response starts at Q = 10. The manual design gives 253.3 μH for a 100 kHz carrier.');
function filtered(v,input,rc){
  const duration=3/v.fm,n=Math.max(2400,Math.ceil(36*v.fc/v.fm)),dt=duration/n;
  const y=[],decay=Math.exp(-dt/rc);
  let previous=0;
  for(let i=0;i<=n;i++){
    const x=input(dt*i);
    previous=v.threshold!==undefined?Math.max(0,x-v.drop,previous*decay):decay*previous+(1-decay)*x;
    y.push(previous);
  }
  return t=>y[Math.min(n,Math.round(t/dt))];
}
addCom1('4–6','ASK generation & detection','Key the carrier, detect its envelope and recover the message with a comparator.',
  analogBench([message,carrier,dual,scope,transistor('Q1','SL100'),k10('RB'),k1('RE'),diode('D1','OA79'),k10('R1'),passive('C1','0.1 μF'),terminalPart('POT','10 kΩ potentiometer','1 W 2'),opamp],
  'MSG.OUT RB.1;RB.2 Q1.B;CAR.OUT Q1.C;Q1.E RE.1 D1.A CRO.CH1;D1.K C1.1 R1.1 U1.3;DC.+ POT.1 U1.7;POT.W U1.2;U1.6 CRO.CH2;DC.- U1.4;RE.2 C1.2 R1.2 POT.2 DC.GND '+commonGround),
  {...carrierControls(500,2000),threshold:range('Comparator reference',0,2,.01,.62,'V')},
  ['Feed the transistor with a 500 Hz square message and 2 kHz carrier.','Observe the ASK and envelope signals. Adjust the potentiometer until the comparator recovers the message.'],
  v=>{
    const keyed=t=>1.25*bit(v,t)*sinAt(v.fc,t), env=filtered(v,keyed,.001);
    return signals('ASK detector',3/v.fm,[sampled('ASK',keyed),sampled('Envelope',env,2),sampled('Recovered logic',t=>+(env(t)>v.threshold),1)],
      [metric('Cycles / message',fixed(v.fc/v.fm)),metric('Threshold',v.threshold+' V')]);
  },'The diode envelope model starts with a 0.2 V drop, 1 ms discharge time and normalized comparator output.');
addCom1('7–8','PAM generation & detection','Sample a sine wave with a transistor switch and reconstruct it through an RC network.',
  analogBench([message,carrier,scope,transistor('Q1','SL100'),k10('RB'),k1('RE'),passive('R1','Filter R'),passive('C1','0.1 μF')],
  'CAR.OUT RB.1;RB.2 Q1.B;MSG.OUT Q1.C;Q1.E RE.1 R1.1 CRO.CH1;R1.2 C1.1 CRO.CH2;RE.2 C1.2 '+commonGround),
  {...carrierControls(200,10000),res:range('Filter R',.1,10,.1,1,'kΩ')},
  ['Use a 200 Hz message and a 10 kHz pulse train.','Compare the switched waveform and RC output. Vary R and check the remaining ripple.'],
  v=>{
    const pam=t=>(t*v.fc)%1<v.duty/100?tone(v,t):0,rc=v.res*.0001;
    return signals('PAM and low-pass output',3/v.fm,[sampled('PAM',pam),sampled('RC output',filtered(v,pam,rc),1)],
      [metric('RC cutoff',fixed(1/(TAU*rc))+' Hz'),metric('Samples / period',fixed(v.fc/v.fm))],{},Math.max(2400,Math.ceil(36*v.fc/v.fm)));
  },'Initially 50% duty sampling switch followed by a first-order RC filter.');
addCom1('9–10','PWM with IC 555','Change the control voltage at pin 5 and measure the high and low times.',
  analogBench([five,scope,signalPart('CTRL','Control voltage'),timer555,passive('RA','47 kΩ'),k10('RB'),cap('C1')],
  'DC.+ IC.4 IC.8 RA.1;RA.2 IC.7 RB.1;RB.2 IC.6 IC.2 C1.1;CTRL.OUT IC.5 CRO.CH1;IC.3 CRO.CH2;DC.GND IC.1 C1.2 CRO.GND CTRL.GND'),
  {cv:range('Pin 5 control',0,5,.01,2.5,'V')},
  ['Fit the NE555, 47 kΩ and 10 kΩ resistors and 0.01 μF capacitor.','Sweep pin 5 from 0 to 5 V. Record Ton and Toff from the output at pin 3.'],
  v=>{
    const scale=1+v.capError/100,edge=v.cv<=0||v.cv>=v.vcc, high=edge?0:.00057*scale*Math.log((v.vcc-v.cv/2)/(v.vcc-v.cv)),low=.0001*scale*Math.LN2,period=high+low;
    return signals('555 pulse width',edge?.002:4*period,[sampled('Control',()=>v.cv),sampled('Pin 3',t=>edge?Math.min(v.vcc,v.cv):(t%period<high?v.vcc:0),1)],
      edge?[metric('Oscillator','At rail · no switching')]:[metric('Ton',fixed(high*1e6)+' μs'),metric('Toff',fixed(low*1e6)+' μs'),metric('Duty cycle',fixed(high*100/period)+'%'),metric('Frequency',fixed(1/period)+' Hz')]);
  },'Ideal astable thresholds are Vctrl and Vctrl/2. Rail settings represent the limiting cases.');
addCom1('11–12','FSK with IC 555','Switch the timing resistance with a BC107 and measure both output frequencies.',
  analogBench([five,scope,message,timer555,transistor('Q1'),k10('RA'),k10('RB'),k10('R3'),cap('C1'),cap('C2')],
  'DC.+ IC.4 IC.8 Q1.C RA.1;MSG.OUT Q1.B CRO.CH1;Q1.E R3.1;R3.2 RA.2 IC.7 RB.1;RB.2 IC.6 IC.2 C1.1;IC.5 C2.1;IC.3 CRO.CH2;DC.GND IC.1 C1.2 C2.2 CRO.GND MSG.GND'),
  {fm:hz('AF square wave',50,500,150),level:range('AF level',0,2,.05,1,'Vpp')},
  ['Set 150 Hz and 1 Vpp on the AF input.','Compare pin 3 periods for high and low bits. Reduce the input until switching stops.'],
  v=>{
    const scale=1+v.capError/100,f0=1/(Math.LN2*.0003*scale),f1=v.level>.65?1/(Math.LN2*.00025*scale):f0;
    return signals('Frequency shift',2/v.fm,[sampled('AF',t=>v.level*bit(v,t)),sampled('Pin 3',t=>{
      const hi=Math.floor(t*v.fm)/(2*v.fm)+Math.min(t%(1/v.fm),.5/v.fm);
      return ((hi*f1+(t-hi)*f0)%1)<(bit(v,t)&&f1!==f0?.6:2/3)?v.vcc:0;
    },1)],[metric('Space',fixed(f0)+' Hz'),metric('Mark',fixed(f1)+' Hz'),metric('Shift',fixed(f1-f0)+' Hz')],{},5000);
  },'Approximation with a unipolar AF drive and a switched parallel 10 kΩ charging path.');
addCom1('13–14','Binary PSK','Observe a 180° carrier reversal at each change of data.',
  analogBench([message,carrier,dual,scope,opamp,transistor('QN','SL100'),transistor('QP','SK100'),passive('RB','47 kΩ'),k10('R1'),k10('R2'),k10('RF')],
  'MSG.OUT RB.1 CRO.CH1;RB.2 QP.B QN.B;CAR.OUT QP.C QN.C;QP.E R1.1;R1.2 RF.1 U1.2;QN.E U1.3 R2.1;RF.2 U1.6 CRO.CH2;DC.+ U1.7;DC.- U1.4;DC.GND R2.2 '+commonGround),
  carrierControls(500,2000),['Set 500 Hz data and a 2 kHz carrier.','Compare zero crossings on either side of a bit transition.'],
  v=>signals('Binary phase shift',3/v.fm,[sampled('Data',t=>bit(v,t)),sampled('Carrier',t=>v.carrierV/2*sinAt(v.fc,t),2),sampled('BPSK',t=>v.carrierV/2*sinAt(v.fc,t)*(1-2*bit(v,t)),1)],
    [metric('Phase change','180°'),metric('Cycles / bit',fixed(v.fc/(2*v.fm)))],{},Math.max(1800,Math.ceil(30*v.fc/v.fm))),
  'Ideal complementary switches and a unity-gain amplifier. The diagram omits the op-amp supply pins.');
// Software exercises use the same routing engine as the physical labs.
function dsp(pages,label,aim,names,controls,steps,calc,note){
  const cards=names.map((name,i)=>terminalPart('B'+(i+1),name,i===0?'OUT':i===names.length-1?'IN':'IN OUT'));
  const nets=cards.slice(1).map((c,i)=>[cards[i].id+'.OUT',c.id+'.IN']);
  addCom1(pages,label,aim,{cards,nets,blocks:true},controls,['Connect the signal blocks from source to display.',...steps],calc,note);
}
dsp('15–16','FM modulation & detection','Modulate a 10 Hz tone and recover it using phase differences.',
  ['Sine wave','FM modulator','FM detector','Scope'],{fm:hz('Message',1,20,10),fc:hz('Carrier',60,300,100),dev:hz('Deviation',1,80,50)},
  ['Set the carrier to 100 Hz and deviation to 50 Hz. Compare the original and recovered tones.'],v=>{
    const phase=t=>TAU*v.fc*t-v.dev/v.fm*Math.cos(TAU*v.fm*t);
    return signals('Frequency modulation',.25,[sampled('Message',t=>tone(v,t)),sampled('FM',t=>Math.cos(phase(t)),2),sampled('Recovered',t=>((phase(t)-phase(t-1/v.sampleHz))*v.sampleHz/TAU-v.fc)/v.dev,1)],
      [metric('Deviation ratio',fixed(v.dev/v.fm)),metric('Sampling rate',v.sampleHz+' Hz')],{},v.sampleHz/4);
  },'The detector estimates instantaneous frequency from the unwrapped phase at the selected sampling rate.');
dsp('17–19','QPSK modulation & detection','Split eight bits into I and Q pairs and recover them with two correlators.',
  ['Bit source','QPSK modulator','I/Q correlator','Bit display'],{word:range('Input byte',0,255,1,177),offset:range('Receiver phase',-180,180,1,0,'°')},
  ['Try several input bytes. Rotate the receiver phase and watch the decoded bits.'],v=>{
    const data=bits(v.word,8),detected=[],phase=v.offset*rad;
    const at=t=>Math.min(6,Math.floor(t)*2);
    let seed=12345;
    const random=()=>((seed=seed*16807%2147483647)/2147483647);
    const noise=Array.from({length:400},()=>v.noiseRms*Math.sqrt(-2*Math.log(random()))*Math.cos(TAU*random()));
    function q(t){const i=at(t);return noise[Math.min(399,Math.round(100*t))]+Math.SQRT2*((2*data[i]-1)*Math.cos(TAU*t)+(2*data[i+1]-1)*Math.sin(TAU*t));}
    for(let k=0;k<4;k++){
      let x=0,y=0;
      for(let i=0;i<100;i++){const t=k+i/100;x+=q(t)*Math.cos(TAU*t+phase);y+=q(t)*Math.sin(TAU*t+phase);}
      detected.push(+(x>0),+(y>0));
    }
    return signals('QPSK waveform',4,[sampled('QPSK',q),sampled('Decoded bits',t=>detected[Math.min(7,Math.floor(2*t))],1)],
      [metric('Input',data.join('')),metric('Decoded',detected.join('')),metric('Bit errors',detected.filter((x,i)=>x!==data[i]).length)]);
  },'Two bits per symbol. One carrier cycle per symbol with coherent detection.');
dsp('20–22','Pulse code modulation','Sample, quantize, encode and decode an 8 V peak sine wave.',
  ['Sine wave','Sampler','PCM encoder','Decoder','Scope'],{n:range('Bit depth',1,10,1,3,'bits'),samples:range('Samples / cycle',4,100,1,16),display:pick('Trace',['Reconstruction','Binary stream'])},
  ['Increase the bit depth and inspect the code words and quantization step.'],v=>{
    const L=2**v.n,delta=16/L;
    const words=Array.from({length:2*v.samples},(_,i)=>Math.max(0,Math.min(L-1,Math.floor((8*sinAt(1,i/v.samples)+8+v.offsetV)/delta))));
    const stream=words.flatMap(w=>bits(w,v.n));
    const decoded=words.map((_,i)=>-8+delta*(.5+number(stream.slice(i*v.n,(i+1)*v.n))));
    return signals('PCM stream',2,v.display==='Binary stream'?[sampled('MSB first',t=>stream[Math.min(stream.length-1,Math.floor(t*v.samples*v.n))])]:
      [sampled('Analog',t=>8*sinAt(1,t)+v.offsetV),sampled('Decoded',t=>decoded[Math.min(words.length-1,Math.floor(t*v.samples))],1)],
      [metric('Levels',L),metric('Step',fixed(delta,4)+' V'),metric('First word',stream.slice(0,v.n).join('')),metric('Total bits',stream.length)],{},stream.length*4);
  },'Uniform mid-rise quantizer over ±8 V. The decoded trace uses a zero-order hold.');
dsp('23–24','Time division multiplexing','Interleave sine and triangle samples and recover each time slot.',
  ['Sine + triangle','Multiplexer','Demultiplexer','Scope'],{samples:range('Samples per input',8,80,1,32),delay:range('Slot offset',0,1,1,0)},
  ['Observe alternate time slots. Shift the receiver by one slot and compare channel assignments.'],v=>{
    const slots=Array.from({length:v.samples},(_,i)=>[sinAt(1,i/v.samples),1-Math.abs(2*i/(v.samples-1)-1)]).flat();
    const idx=t=>Math.min(v.samples-1,Math.floor(t*v.samples));
    return signals('Two-channel TDM',1,[sampled('Interleaved',t=>slots[Math.min(slots.length-1,Math.floor(t*slots.length))]),sampled('Output A',t=>10**(-v.linkLoss/20)*slots[2*idx(t)+v.delay],1),sampled('Output B',t=>10**(-v.linkLoss/20)*slots[2*idx(t)+1-v.delay],2)],
      [metric('Slots',slots.length),metric('First channel',v.delay?'Triangle':'Sine')]);
  },'Two slots per frame. The horizontal axis spans one normalized second.');
dsp('25–26','Signal-to-noise ratio','Compare signal and noise powers using the ratio of their squared samples.',
  ['Message','Noise mixer','SNR analyzer','Scope'],{noise:range('Noise peak',.01,2,.01,.5),seed:range('Noise seed',1,999,1,42)},
  ['Set the noise peak to 0.5. Repeat with a new seed, then double the peak with the seed held fixed.'],v=>{
    let seed=v.seed;
    const noise=Array.from({length:100},()=>{const u=(seed=seed*16807%2147483647)/2147483647;return v.noise*(v.distribution==='Centered uniform'?2*u-1:u);});
    const at=t=>noise[Math.round(99*t/2)],p=noise.reduce((s,x)=>s+x*x,0)/100;
    return signals('Signal and noise',2,[sampled('Signal',t=>sinAt(1,t)),sampled('Noise',at,2),sampled('Sum',t=>sinAt(1,t)+at(t),1)],
      [metric('Signal power','0.495'),metric('Noise power',fixed(p,5)),metric('SNR',dB(10*log(.495/p)))],{},99);
  },'Uses the manual’s positive uniform noise with a repeatable seed. SNR varies with the sample set.');
dsp('27–28','Quadrature amplitude modulation','Combine two message tones on quadrature carriers and recover both channels.',
  ['Two tones','I/Q mixer','Coherent detector','Low-pass filter','Scope'],{fm:hz('I tone',1,4,1),fq:hz('Q tone',1,4,2),fc:hz('Carrier',7,20,10),phase:range('Local phase',-90,90,1,0,'°')},
  ['Set 1 Hz and 2 Hz tones on a 10 Hz carrier. Adjust local phase and inspect crosstalk.'],v=>{
    const q=t=>sinAt(v.fm,t)*Math.cos(TAU*v.fc*t)+v.qGain*sinAt(v.fq,t)*sinAt(v.fc,t);
    // butter(5, .18) at Fs = 100 Hz, zero initial state.
    const b=[.0008162875430703544,.004081437715351772,.008162875430703544,.008162875430703544,.004081437715351772,.0008162875430703544];
    const a=[1,-3.1765246716974063,4.261808315444194,-2.9649164267659684,1.0612866529207103,-.15553266852327774];
    const recover=fn=>{
      const x=[],y=[];
      for(let i=0;i<=500;i++){
        const t=i/100;
        x[i]=q(t)*fn(TAU*v.fc*t+v.phase*rad);
        let out=0;
        for(let k=0;k<=Math.min(5,i);k++){
          out+=b[k]*x[i-k];
          if(k)out-=a[k]*y[i-k];
        }
        y[i]=out;
      }
      return t=>y[Math.round(t*100)];
    };
    return signals('Analog QAM',5,[sampled('QAM',q),sampled('I recovered',recover(Math.cos),1),sampled('Q recovered',recover(Math.sin),2)],
      [metric('I message',v.fm+' Hz'),metric('Q message',v.fq+' Hz'),metric('Carrier',v.fc+' Hz')],{},500);
  },'Coherent mixing at 100 samples/s followed by a fifth-order 9 Hz Butterworth low-pass filter. Expect filter delay and half-amplitude recovery.');
