/* Grid-Kelas opening sequence v5 — F1 season-opener style.
   F mark → UNPAM | KOTA SERANG → FORMULA 1 ELSE3 2026 → spinning globe with course
   names (instead of Grand Prix names) → zoom to Kota Serang → "Welcome to the grid!".
   Land dots derived from Natural Earth 1:110m land (public domain). */
(function(){
  'use strict';
  var overlay=document.getElementById('grandPrixIntro');
  var lockup=document.getElementById('grandPrixLockup');
  var headerBrand=document.querySelector('.top .brand');
  var choice=document.getElementById('gpiIdentityChoice');
  var guestBtn=document.getElementById('gpiGuestBtn');
  var studentBtn=document.getElementById('gpiStudentBtn');
  var skipBtn=document.getElementById('gpiSkip');
  var canvas=document.getElementById('gpiGlobe');
  var track=document.getElementById('gpiTrack');
  var car=document.getElementById('gpiCar');
  var labelLayer=document.getElementById('gpiLabels');
  if(!overlay||!lockup||!headerBrand){document.body.classList.remove('gpi-pending');if(overlay)overlay.remove();return;}

  /* ---------- timeline (ms) ---------- */
  var T={partner:1500,title:2700,orbit:4900,orbitLen:11000,zoomLen:1600,hold:2300,diveLen:1100,drawLen:2300};
  T.zoom=T.orbit+T.orbitLen;T.located=T.zoom+T.zoomLen;T.dive=T.located+T.hold;
  T.track=T.dive+900;T.finale=T.track+T.drawLen-500;T.end=T.track+T.drawLen;

  /* ---------- course "calendar" around the globe ---------- */
  var HOME={lat:-6.12,lon:106.15+360,no:'UNPAM',name:'KOTA SERANG',home:true};
  var STOPS=[
    {lat:40,lon:40,name:'KIMIA'},
    {lat:28,lon:85,name:'KEWARGANEGARAAN'},
    {lat:-20,lon:130,name:'BAHASA INDONESIA'},
    {lat:30,lon:180,name:'BAHASA INGGRIS'},
    {lat:-30,lon:225,name:'FISIKA DASAR'},
    {lat:18,lon:270,name:'KALKULUS'},
    {lat:-12,lon:315,name:'DASAR TEKNIK ELEKTRO'},
    {lat:38,lon:360,name:'ALJABAR LINEAR'},
    {lat:-28,lon:405,name:'PEMROGRAMAN'}
  ];
  STOPS.forEach(function(s,i){s.no=(i<9?'0':'')+(i+1);});
  STOPS.push(HOME);
  var LON_START=-40,LON_END=HOME.lon,LAT_START=20,LAT_END=HOME.lat,LEAD=55;

  /* ---------- land dots ---------- */
  var DOTS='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';
  var A='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',land=[];
  for(var k=0;k<DOTS.length;k+=3){
    var v=A.indexOf(DOTS[k])*4096+A.indexOf(DOTS[k+1])*64+A.indexOf(DOTS[k+2]);
    var la=Math.floor(v/361)-90,lo=v%361-180,p=la*Math.PI/180,l=lo*Math.PI/180;
    land.push([Math.cos(p)*Math.sin(l),Math.sin(p),Math.cos(p)*Math.cos(l)]);
  }
  function vec(lat,lon){var p=lat*Math.PI/180,l=lon*Math.PI/180;return [Math.cos(p)*Math.sin(l),Math.sin(p),Math.cos(p)*Math.cos(l)];}
  STOPS.forEach(function(s){s.v=vec(s.lat,s.lon);});
  /* great-circle arcs between consecutive stops, lifted off the surface */
  var arcs=[];
  for(var i=1;i<STOPS.length;i++){
    var a=STOPS[i-1].v,b=STOPS[i].v,dot=a[0]*b[0]+a[1]*b[1]+a[2]*b[2],om=Math.acos(Math.max(-1,Math.min(1,dot))),pts=[];
    for(var j=0;j<=48;j++){
      var t=j/48,s1=Math.sin((1-t)*om)/Math.sin(om),s2=Math.sin(t*om)/Math.sin(om),alt=1+Math.min(.22,om*.16)*Math.sin(Math.PI*t);
      pts.push([(a[0]*s1+b[0]*s2)*alt,(a[1]*s1+b[1]*s2)*alt,(a[2]*s1+b[2]*s2)*alt]);
    }
    arcs.push({pts:pts,from:STOPS[i-1].lon-LEAD,to:STOPS[i].lon-LEAD});
  }

  /* ---------- labels ---------- */
  STOPS.forEach(function(s){
    var el=document.createElement('div');el.className='gpi-label'+(s.home?' is-home':'');
    el.innerHTML='<span class="pin"></span><span class="tag"><span class="no"></span><span class="nm"></span></span>';
    el.querySelector('.no').textContent=s.no;el.querySelector('.nm').textContent=s.name;
    if(s.home){var loc=document.createElement('span');loc.className='loc';loc.innerHTML='<b>Walantaka,</b>Kota Serang, Banten';el.appendChild(loc);}
    el.style.display='none';labelLayer.appendChild(el);s.el=el;s.shown=false;
  });

  /* ---------- globe rendering ---------- */
  var ctx=canvas&&canvas.getContext?canvas.getContext('2d'):null;
  var W=0,H=0,DPR=1;
  function resize(){
    DPR=Math.min(window.devicePixelRatio||1,2);W=overlay.clientWidth;H=overlay.clientHeight;
    if(canvas){canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);}
  }
  function hermite(t,v0){t=Math.max(0,Math.min(1,t));return v0*(t*t*t-2*t*t+t)+(-2*t*t*t+3*t*t);}
  function easeInOut(t){t=Math.max(0,Math.min(1,t));return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;}
  function view(ms){
    var o=hermite((ms-T.orbit)/T.orbitLen,.85),z=easeInOut((ms-T.zoom)/T.zoomLen);
    var d=Math.max(0,Math.min(1,(ms-T.dive)/T.diveLen));d=d*d*d;
    return {lon:LON_START+(LON_END-LON_START)*o,lat:LAT_START+(LAT_END-LAT_START)*o,zoom:(1+1.5*z)*(1+7*d),cyF:.5-.12*z+.12*d,z:z};
  }
  function draw(ms){
    if(!ctx)return;
    var st=view(ms),base=Math.min(W*.4,H*.31),R=base*st.zoom,cx=W/2,cy=H*st.cyF;
    var lam=st.lon*Math.PI/180,tl=st.lat*Math.PI/180,cl=Math.cos(lam),sl=Math.sin(lam),ct=Math.cos(tl),stt=Math.sin(tl);
    function proj(p){
      var x=p[0]*cl-p[2]*sl,z0=p[0]*sl+p[2]*cl,y=p[1];
      return [x,y*ct-z0*stt,y*stt+z0*ct];
    }
    ctx.setTransform(DPR,0,0,DPR,0,0);ctx.clearRect(0,0,W,H);
    /* atmosphere + sphere */
    var g=ctx.createRadialGradient(cx,cy,R*.9,cx,cy,R*1.35);
    g.addColorStop(0,'rgba(225,6,0,.22)');g.addColorStop(.35,'rgba(120,20,30,.08)');g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,R*1.35,0,7);ctx.fill();
    g=ctx.createRadialGradient(cx-R*.35,cy-R*.4,R*.1,cx,cy,R);
    g.addColorStop(0,'#1a2230');g.addColorStop(.6,'#0b1018');g.addColorStop(1,'#05070b');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,R,0,7);ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.14)';ctx.lineWidth=1;ctx.stroke();
    /* land dots, bucketed by depth for cheap shading */
    var ds=Math.max(1.1,R*.012),buckets=[[],[],[],[]];
    for(var i=0;i<land.length;i++){
      var q=proj(land[i]);if(q[2]<=0.02)continue;
      var sx=cx+q[0]*R,sy=cy-q[1]*R;if(sx<-10||sx>W+10||sy<-10||sy>H+10)continue;
      buckets[Math.min(3,Math.floor(q[2]*4))].push(sx,sy,ds*(.55+.45*q[2]));
    }
    var round=ds>2.2;
    for(var b=0;b<4;b++){
      ctx.fillStyle='rgba(230,236,245,'+(.16+b*.2)+')';var arr=buckets[b];
      if(round){ctx.beginPath();for(var n=0;n<arr.length;n+=3){ctx.moveTo(arr[n]+arr[n+2]/2,arr[n+1]);ctx.arc(arr[n],arr[n+1],arr[n+2]/2,0,6.2832);}ctx.fill();}
      else for(var n2=0;n2<arr.length;n2+=3)ctx.fillRect(arr[n2]-arr[n2+2]/2,arr[n2+1]-arr[n2+2]/2,arr[n2+2],arr[n2+2]);
    }
    /* route arcs */
    var routeFade=1-st.z;
    ctx.lineCap='round';
    arcs.forEach(function(a){
      var p=(st.lon-a.from)/(a.to-a.from);if(p<=0)return;p=Math.min(1,p);
      var last=Math.floor(p*(a.pts.length-1)),prev=null,head=null;
      for(var w=0;w<2;w++){head=null;
        ctx.strokeStyle=w?'rgba(255,70,60,'+(.95*routeFade)+')':'rgba(225,6,0,'+(.25*routeFade)+')';
        ctx.lineWidth=w?1.6:5;ctx.beginPath();prev=null;
        for(var j=0;j<=last;j++){
          var q=proj(a.pts[j]),vis=q[2]>0||(q[0]*q[0]+q[1]*q[1])>1;
          var sx=cx+q[0]*R,sy=cy-q[1]*R;
          if(vis){if(prev)ctx.lineTo(sx,sy);else ctx.moveTo(sx,sy);prev=[sx,sy];if(j===last)head=[sx,sy];}else prev=null;
        }
        ctx.stroke();
      }
      if(p<1&&head){ctx.fillStyle='#fff';ctx.shadowColor='#ff3b30';ctx.shadowBlur=14;ctx.beginPath();ctx.arc(head[0],head[1],2.6,0,7);ctx.fill();ctx.shadowBlur=0;}
    });
    /* labels */
    STOPS.forEach(function(s){
      var q=proj(s.v),reveal=st.lon>=s.lon-LEAD,op=reveal?Math.max(0,Math.min(1,(q[2]-.08)*4)):0;
      if(!s.home)op*=routeFade;else s.el.classList.toggle('is-located',ms>=T.located);
      if(op<=0){if(s.shown){s.el.style.display='none';s.shown=false;}return;}
      if(!s.shown){s.el.style.display='flex';s.shown=true;s.w=s.el.offsetWidth;if(!s.heard&&!s.home){s.heard=true;SFX.play('blip',STOPS.indexOf(s));}}
      var sx=cx+q[0]*R,sy=cy-q[1]*R,pin=s.home?10:7,flip=sx+s.w>W-12;
      s.el.style.flexDirection=flip?'row-reverse':'row';
      s.el.style.opacity=op.toFixed(3);
      s.el.style.transform='translate3d('+Math.round(flip?sx-s.w+pin/2:sx-pin/2)+'px,'+Math.round(sy-s.el.offsetHeight/2)+'px,0)';
    });
  }

  /* ---------- sound design (Web Audio, synthesised — no audio files) ---------- */
  var SFX=(function(){
    var AC=window.AudioContext||window.webkitAudioContext,ctx=null,master=null,bus=null,noiseBuf=null,drone=null,enabled=true;
    try{enabled=localStorage.getItem('gk_intro_sound')!=='off';}catch(e){}
    function init(){
      if(ctx||!AC)return ctx;
      try{ctx=new AC();}catch(e){return null;}
      var comp=ctx.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;comp.connect(ctx.destination);
      master=ctx.createGain();master.gain.value=enabled?.7:0;master.connect(comp);
      newBus();
      noiseBuf=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
      var d=noiseBuf.getChannelData(0);for(var i=0;i<d.length;i++)d[i]=Math.random()*2-1;
      return ctx;
    }
    function newBus(){if(bus){try{bus.gain.setTargetAtTime(0,ctx.currentTime,.05);var old=bus;setTimeout(function(){old.disconnect();},400);}catch(e){}}bus=ctx.createGain();bus.connect(master);drone=null;}
    function live(){return ctx&&enabled&&ctx.state==='running';}
    function env(g,t,a,peak,rel){g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(peak,t+a);g.gain.exponentialRampToValueAtTime(0.0001,t+a+rel);}
    function pan(node,v){if(ctx.createStereoPanner){var p=ctx.createStereoPanner();p.pan.value=v;node.connect(p);return p;}return node;}
    function noise(t,dur){var s=ctx.createBufferSource();s.buffer=noiseBuf;s.loop=true;s.start(t);s.stop(t+dur+.05);return s;}
    var fx={
      whoosh:function(t,dur,f0,f1,peak,p){var n=noise(t,dur),f=ctx.createBiquadFilter(),g=ctx.createGain();f.type='bandpass';f.Q.value=1.1;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+dur);n.connect(f);f.connect(g);env(g,t,dur*.55,peak,dur*.45);pan(g,p||0).connect(bus);},
      impact:function(t,peak){var o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.setValueAtTime(120,t);o.frequency.exponentialRampToValueAtTime(34,t+.7);o.connect(g);env(g,t,.008,peak,1.3);g.connect(bus);o.start(t);o.stop(t+1.4);
        var n=noise(t,.25),f=ctx.createBiquadFilter(),g2=ctx.createGain();f.type='lowpass';f.frequency.value=1100;n.connect(f);f.connect(g2);env(g2,t,.004,peak*.5,.22);g2.connect(bus);},
      shimmer:function(t,peak){[1760,2637,3520].forEach(function(fr,i){var o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=fr;o.connect(g);env(g,t+i*.06,.01,peak/(i+1),.9);pan(g,(i-1)*.4).connect(bus);o.start(t+i*.06);o.stop(t+i*.06+1);});},
      blip:function(t,i){var o=ctx.createOscillator(),g=ctx.createGain(),f=660*Math.pow(2,(i%9)/12);o.type='triangle';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*1.5,t+.07);o.connect(g);env(g,t,.005,.14,.22);pan(g,.5).connect(bus);o.start(t);o.stop(t+.3);
        var s=ctx.createOscillator(),g2=ctx.createGain();s.frequency.value=f*2;s.connect(g2);env(g2,t+.05,.005,.05,.4);g2.connect(bus);s.start(t+.05);s.stop(t+.5);},
      riser:function(t,dur){var n=noise(t,dur),f=ctx.createBiquadFilter(),g=ctx.createGain();f.type='highpass';f.frequency.setValueAtTime(300,t);f.frequency.exponentialRampToValueAtTime(5000,t+dur);n.connect(f);f.connect(g);g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(.16,t+dur);g.gain.exponentialRampToValueAtTime(0.0001,t+dur+.12);g.connect(bus);
        var o=ctx.createOscillator(),g2=ctx.createGain(),lp=ctx.createBiquadFilter();o.type='sawtooth';lp.type='lowpass';lp.frequency.value=1400;o.frequency.setValueAtTime(110,t);o.frequency.exponentialRampToValueAtTime(440,t+dur);o.connect(lp);lp.connect(g2);g2.gain.setValueAtTime(0.0001,t);g2.gain.exponentialRampToValueAtTime(.05,t+dur);g2.gain.exponentialRampToValueAtTime(0.0001,t+dur+.1);g2.connect(bus);o.start(t);o.stop(t+dur+.15);},
      sonar:function(t){var o=ctx.createOscillator(),g=ctx.createGain(),dl=ctx.createDelay(),fb=ctx.createGain();o.frequency.setValueAtTime(1250,t);o.frequency.exponentialRampToValueAtTime(1180,t+.8);o.connect(g);env(g,t,.006,.22,1.1);dl.delayTime.value=.26;fb.gain.value=.35;g.connect(bus);g.connect(dl);dl.connect(fb);fb.connect(dl);dl.connect(bus);o.start(t);o.stop(t+1.3);setTimeout(function(){try{dl.disconnect();fb.disconnect();}catch(e){}},3500);},
      engine:function(t,dur,curve,peak,p0,p1){
        var g=ctx.createGain(),lp=ctx.createBiquadFilter(),sh=ctx.createWaveShaper(),k=new Float32Array(256);
        for(var i=0;i<256;i++){var x=i/128-1;k[i]=Math.tanh(x*3);}sh.curve=k;lp.type='lowpass';lp.frequency.value=2200;
        var o1=ctx.createOscillator(),o2=ctx.createOscillator();o1.type='sawtooth';o2.type='square';
        curve.forEach(function(pt,i){var tt=t+pt[0]*dur;if(i===0){o1.frequency.setValueAtTime(pt[1],tt);o2.frequency.setValueAtTime(pt[1]*1.005,tt);}else{o1.frequency.linearRampToValueAtTime(pt[1],tt);o2.frequency.linearRampToValueAtTime(pt[1]*1.005,tt);}});
        var mix=ctx.createGain();mix.gain.value=.5;o1.connect(mix);o2.connect(mix);mix.connect(sh);sh.connect(lp);lp.connect(g);
        g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(peak,t+dur*.45);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
        var out=g;if(ctx.createStereoPanner){var pn=ctx.createStereoPanner();pn.pan.setValueAtTime(p0,t);pn.pan.linearRampToValueAtTime(p1,t+dur);g.connect(pn);out=pn;}out.connect(bus);
        o1.start(t);o2.start(t);o1.stop(t+dur+.05);o2.stop(t+dur+.05);},
      click:function(t){var n=noise(t,.04),f=ctx.createBiquadFilter(),g=ctx.createGain();f.type='highpass';f.frequency.value=2500;n.connect(f);f.connect(g);env(g,t,.002,.2,.04);g.connect(bus);}
    };
    function droneStart(){
      if(!live()||drone)return;var t=ctx.currentTime,g=ctx.createGain(),lp=ctx.createBiquadFilter(),lfo=ctx.createOscillator(),lg=ctx.createGain();
      lp.type='lowpass';lp.frequency.value=380;lfo.frequency.value=.12;lg.gain.value=160;lfo.connect(lg);lg.connect(lp.frequency);
      var os=[55,55.35,110.2].map(function(f,i){var o=ctx.createOscillator();o.type=i<2?'sawtooth':'sine';o.frequency.value=f;o.connect(lp);o.start(t);return o;});
      lp.connect(g);g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(.1,t+2.5);g.connect(bus);lfo.start(t);
      drone={g:g,os:os.concat([lfo])};
    }
    function droneStop(fade){if(!drone)return;var d=drone,t=ctx.currentTime;drone=null;d.g.gain.cancelScheduledValues(t);d.g.gain.setValueAtTime(Math.max(d.g.gain.value,.0001),t);d.g.gain.exponentialRampToValueAtTime(0.0001,t+(fade||1));d.os.forEach(function(o){try{o.stop(t+(fade||1)+.1);}catch(e){}});}
    return {
      ready:function(){return !!init();},
      tryResume:function(){if(!init())return Promise.resolve(false);if(ctx.state==='running')return Promise.resolve(true);return ctx.resume().then(function(){return ctx.state==='running';},function(){return false;});},
      running:function(){return !!ctx&&ctx.state==='running';},
      enabled:function(){return enabled;},
      setEnabled:function(on){enabled=on;try{localStorage.setItem('gk_intro_sound',on?'on':'off');}catch(e){}if(master)master.gain.setTargetAtTime(on?.7:0,ctx.currentTime,.08);if(!on&&drone)droneStop(.3);},
      play:function(name){if(!live())return;var t=ctx.currentTime+.01,a=[].slice.call(arguments,1);fx[name].apply(null,[t].concat(a));},
      at:function(delay,name){if(!live())return;var t=ctx.currentTime+.01+delay,a=[].slice.call(arguments,2);fx[name].apply(null,[t].concat(a));},
      droneStart:droneStart,droneStop:droneStop,
      reset:function(){if(ctx)newBus();},
      fadeOut:function(s){if(!ctx||!master)return;master.gain.setTargetAtTime(0,ctx.currentTime,(s||.6)/3);setTimeout(function(){try{ctx.close();}catch(e){}},(s||.6)*1000+600);}
    };
  })();
  var cues={};
  function cue(ms,stageName){
    if(cues[stageName])return;cues[stageName]=true;
    switch(stageName){
      case 'mark':SFX.at(.05,'whoosh',.35,700,3200,.35,.4);SFX.at(.17,'whoosh',.35,700,3200,.35,0);SFX.at(.29,'whoosh',.35,700,3200,.35,-.4);SFX.at(.85,'shimmer',.07);break;
      case 'partner':SFX.play('whoosh',.6,400,2400,.25,-.3);SFX.at(.1,'impact',.35);break;
      case 'title':SFX.play('impact',.8);SFX.at(.05,'whoosh',.7,300,1800,.3,.3);break;
      case 'orbit':SFX.play('whoosh',1.2,180,1600,.35,0);SFX.droneStart();SFX.at(1.2,'engine',2.4,[[0,95],[.5,310],[1,150]],.09,-1,1);break;
      case 'zoom':SFX.play('riser',T.zoomLen/1000);break;
      case 'located':SFX.play('impact',.4);SFX.at(.05,'sonar');break;
      case 'dive':SFX.play('riser',.5);SFX.at(.35,'engine',1.5,[[0,120],[.45,380],[1,170]],.22,-1,1);SFX.at(.4,'whoosh',.9,250,4000,.5,0);SFX.droneStop(1.2);break;
      case 'track':SFX.play('engine',T.drawLen/1000,[[0,70],[.28,210],[.32,150],[.6,250],[.64,175],[1,290]],.13,-.3,.3);break;
      case 'finale':SFX.play('impact',.5);SFX.at(.06,'shimmer',.06);break;
    }
  }

  /* ---------- sequence control ---------- */
  var subPanel=document.getElementById('gpiStudentSub'),subKnown=document.getElementById('gpiSubKnown'),subNew=document.getElementById('gpiSubNew'),subWait=document.getElementById('gpiSubWait');
  var continueBtn=document.getElementById('gpiContinueBtn'),continueName=document.getElementById('gpiContinueName'),switchBtn=document.getElementById('gpiSwitchBtn'),loginBtn=document.getElementById('gpiLoginBtn');
  var soundBtn=document.getElementById('gpiSound'),soundText=document.getElementById('gpiSoundText');
  var authKnown=false,authenticated=false,maintenanceAdmin=!!window.GRID_KELAS_MAINTENANCE_ADMIN,maintenanceMode=!!window.GRID_KELAS_MAINTENANCE,authName='',exiting=false,sequenceComplete=false,entering=false,switching=false;
  var t0=0,raf=0;
  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function setStage(ms){
    var c=overlay.classList;
    if(ms>=0){c.add('is-mark');cue(ms,'mark');}
    if(ms>=T.partner){c.add('is-partner');cue(ms,'partner');}
    if(ms>=T.title){c.add('is-title');cue(ms,'title');}
    if(ms>=T.orbit){c.add('is-orbit');cue(ms,'orbit');}
    if(ms>=T.zoom){c.add('is-zoom');cue(ms,'zoom');}
    if(ms>=T.located)cue(ms,'located');
    if(ms>=T.dive){c.add('is-dive');cue(ms,'dive');}
    if(ms>=T.track){c.add('is-track');cue(ms,'track');}
    if(ms>=T.finale){cue(ms,'finale');completeSequence();}
  }
  function frame(now){
    if(exiting)return;
    var ms=now-t0;setStage(ms);
    if(ms>=T.orbit-400&&ms<T.track+100)draw(ms);
    if(ms>=T.track)drawTrack(ms);
    raf=requestAnimationFrame(frame);
  }
  var trackLen=0;
  function drawTrack(ms){
    if(!track||!track.getTotalLength)return;
    if(!trackLen){trackLen=track.getTotalLength();track.style.strokeDasharray=trackLen+' '+trackLen;}
    var p=easeInOut((ms-T.track)/T.drawLen);
    track.style.strokeDashoffset=String(trackLen*(1-p));
    if(car&&ms>=T.finale){
      var lap=7000,start=trackLen*.2,pt=track.getPointAtLength((start+((ms-T.finale)%lap)/lap*trackLen)%trackLen);
      car.setAttribute('cx',pt.x.toFixed(1));car.setAttribute('cy',pt.y.toFixed(1));
    }
  }
  function skip(){
    if(sequenceComplete)return;
    ['mark','partner','title','orbit','zoom','located','dive','track'].forEach(function(k){cues[k]=true;});
    SFX.reset();
    t0=performance.now()-T.end;setStage(T.end);drawTrack(T.end);
  }
  function renderSub(){
    if(!subPanel)return;
    if(subWait){subWait.hidden=authKnown&&!switching;subWait.textContent=switching?'Keluar dari akun…':'Memeriksa sesi…';}
    if(subKnown)subKnown.hidden=!(authKnown&&authenticated&&!switching);
    if(subNew)subNew.hidden=!(authKnown&&!authenticated&&!switching);
    if(continueName)continueName.textContent=authName||'Mahasiswa';
  }
  function toggleSub(open){
    if(!subPanel||!studentBtn)return;
    var willOpen=typeof open==='boolean'?open:subPanel.hidden;
    subPanel.hidden=!willOpen;studentBtn.setAttribute('aria-expanded',willOpen?'true':'false');
    renderSub();
    if(willOpen){var vis=[].slice.call(subPanel.querySelectorAll('button')).filter(function(b){return b.offsetParent!==null;});if(vis[0])try{vis[0].focus({preventScroll:true});}catch(e){}}
  }
  function finish(){
    if(exiting)return;exiting=true;
    if(raf)cancelAnimationFrame(raf);window.removeEventListener('resize',onResize);
    SFX.fadeOut(.7);
    document.body.classList.remove('gpi-running','gpi-pending');
    overlay.classList.add('is-leaving');
    window.dispatchEvent(new CustomEvent('gpi-done',{detail:{authenticated:authenticated,admin:maintenanceAdmin}}));
    window.setTimeout(function(){overlay.remove();},650);
    if(maintenanceMode&&!maintenanceAdmin)window.setTimeout(function(){window.location.replace('/maintenance.html');},700);
  }
  function enterAsStudent(){
    if(!sequenceComplete||!authenticated||exiting||entering)return;
    entering=true;
    SFX.play('engine',1,[[0,140],[.5,420],[1,220]],.2,-.6,.8);
    overlay.classList.add('is-racing');
    var from=lockup.getBoundingClientRect(),to=headerBrand.getBoundingClientRect();
    if(from.width&&to.width&&typeof lockup.animate==='function'){
      var dx=(to.left+to.width/2)-(from.left+from.width/2),dy=(to.top+to.height/2)-(from.top+from.height/2);
      var sx=to.width/from.width,sy=to.height/from.height;
      lockup.animate([{transform:'translate3d(0,0,0) scale(1,1)'},{transform:'translate3d('+dx+'px,'+dy+'px,0) scale('+sx+','+sy+')'}],{duration:560,easing:'cubic-bezier(.7,0,.2,1)',fill:'forwards'});
    }
    window.setTimeout(finish,380);
  }
  function enterAsGuest(){
    if(exiting||entering)return;entering=true;
    SFX.play('whoosh',.6,300,2600,.3,0);
    if(!authenticated){finish();return;}
    /* A signed-in visitor who picks Tamu is signed out so the site really shows the guest view. */
    var done=false;function go(){if(done)return;done=true;authenticated=false;finish();}
    window.addEventListener('gpi-guest-ready',go,{once:true});
    window.setTimeout(go,4000);
    window.dispatchEvent(new Event('gpi-guest-enter'));
  }
  function completeSequence(){
    if(sequenceComplete)return;
    sequenceComplete=true;
    overlay.classList.add('is-finale');
    overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Masuk ke Grid Kelas');
    renderSub();
    window.setTimeout(function(){if(!authKnown){authKnown=true;renderSub();}},5000);
  }
  function onResize(){resize();if(!exiting&&!overlay.classList.contains('is-track'))draw(performance.now()-t0);}
  window.addEventListener('gpi-auth-ready',function(event){
    if(authKnown)return;authKnown=true;
    var detail=event&&event.detail||{};
    authenticated=!!detail.no;
    maintenanceAdmin=maintenanceAdmin||!!detail.admin;
    authName=detail.name||'Mahasiswa';
    renderSub();
  });
  window.addEventListener('gpi-student-profile',function(event){
    var detail=event&&event.detail||{};
    if(detail.name){authName=detail.name;renderSub();}
  });
  /* Fired after a successful login from the dialog opened by "Lanjutkan dengan Akun Terdaftar". */
  window.addEventListener('gpi-authenticated',function(event){
    var detail=event&&event.detail||{};
    authKnown=true;authenticated=true;switching=false;authName=detail.name||'Mahasiswa';
    renderSub();
    if(sequenceComplete)enterAsStudent();
  });
  window.addEventListener('gpi-signed-out',function(){authKnown=true;authenticated=false;switching=false;authName='';renderSub();});
  if(studentBtn)studentBtn.addEventListener('click',function(){SFX.play('click');if(maintenanceMode&&!maintenanceAdmin){finish();return;}toggleSub();});
  if(continueBtn)continueBtn.addEventListener('click',function(){SFX.play('click');enterAsStudent();});
  if(loginBtn)loginBtn.addEventListener('click',function(){SFX.play('click');window.dispatchEvent(new Event('gpi-student-login'));});
  if(switchBtn)switchBtn.addEventListener('click',function(){
    if(switching)return;SFX.play('click');switching=true;renderSub();
    window.dispatchEvent(new Event('gpi-switch-account'));
  });
  if(guestBtn)guestBtn.addEventListener('click',function(){if(maintenanceMode&&!maintenanceAdmin){SFX.play('click');finish();return;}enterAsGuest();});
  if(skipBtn)skipBtn.addEventListener('click',function(){SFX.play('click');skip();});

  /* Sound toggle: browsers block audio until the visitor interacts, so the button doubles as "enable sound". */
  function syncSoundBtn(){
    if(!soundBtn)return;
    var on=SFX.enabled(),blocked=on&&!SFX.running();
    soundBtn.setAttribute('aria-pressed',on&&!blocked?'true':'false');
    soundBtn.classList.toggle('is-blocked',blocked);
    if(soundText)soundText.textContent=blocked?'Aktifkan suara':(on?'Suara':'Suara mati');
  }
  function unlock(){if(!SFX.enabled())return;SFX.tryResume().then(function(ok){syncSoundBtn();if(ok&&!exiting){var ms=performance.now()-t0;if(ms>=T.orbit&&ms<T.dive)SFX.droneStart();}});}
  if(soundBtn){
    if(!SFX.ready())soundBtn.hidden=true;
    soundBtn.addEventListener('click',function(e){
      e.stopPropagation();
      if(SFX.enabled()&&!SFX.running()){unlock();return;}
      SFX.setEnabled(!SFX.enabled());
      if(SFX.enabled())unlock();
      syncSoundBtn();
    });
  }
  overlay.addEventListener('pointerdown',function(e){if(soundBtn&&soundBtn.contains(e.target))return;if(!SFX.running())unlock();},true);
  window.addEventListener('keydown',function(){if(!exiting&&!SFX.running())unlock();},{once:true});

  document.body.classList.remove('gpi-pending');document.body.classList.add('gpi-running');
  window.addEventListener('resize',onResize);
  resize();
  t0=performance.now();
  unlock();syncSoundBtn();
  if(reduce){skip();return;}
  raf=requestAnimationFrame(frame);
})();
