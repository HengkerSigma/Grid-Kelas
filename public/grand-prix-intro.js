/* Grid-Kelas opening sequence v3 — F1 season-opener style.
   F mark → UNPAM | KOTA SERANG → FORMULA 1 ELSE3 2026 → spinning globe with course
   names (instead of Grand Prix names) → zoom to Kota Serang → "Welcome to the grid!".
   Land dots derived from Natural Earth 1:110m land (public domain). */
(function(){
  'use strict';
  var overlay=document.getElementById('grandPrixIntro');
  var lockup=document.getElementById('grandPrixLockup');
  var headerBrand=document.querySelector('.top .brand');
  var studentName=document.getElementById('gpiStudentName');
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
      if(!s.shown){s.el.style.display='flex';s.shown=true;s.w=s.el.offsetWidth;}
      var sx=cx+q[0]*R,sy=cy-q[1]*R,pin=s.home?10:7,flip=sx+s.w>W-12;
      s.el.style.flexDirection=flip?'row-reverse':'row';
      s.el.style.opacity=op.toFixed(3);
      s.el.style.transform='translate3d('+Math.round(flip?sx-s.w+pin/2:sx-pin/2)+'px,'+Math.round(sy-s.el.offsetHeight/2)+'px,0)';
    });
  }

  /* ---------- sequence control ---------- */
  var authKnown=false,authenticated=false,authName='',exiting=false,sequenceComplete=false,entering=false;
  var t0=0,raf=0,stage='';
  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function setStage(ms){
    var c=overlay.classList;
    if(ms>=0)c.add('is-mark');
    if(ms>=T.partner)c.add('is-partner');
    if(ms>=T.title)c.add('is-title');
    if(ms>=T.orbit)c.add('is-orbit');
    if(ms>=T.zoom)c.add('is-zoom');
    if(ms>=T.dive)c.add('is-dive');
    if(ms>=T.track)c.add('is-track');
    if(ms>=T.finale)completeSequence();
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
  function skip(){if(sequenceComplete)return;t0=performance.now()-T.end;setStage(T.end);drawTrack(T.end);}
  function wait(ms){return new Promise(function(resolve){window.setTimeout(resolve,ms);});}
  function showStudent(name){if(studentName){studentName.textContent=name||'1ELSE3 Student';studentName.hidden=false;}if(choice)choice.hidden=true;}
  function showChoice(){if(studentName)studentName.hidden=true;if(choice)choice.hidden=false;}
  function finish(){
    if(exiting)return;exiting=true;
    if(raf)cancelAnimationFrame(raf);window.removeEventListener('resize',onResize);
    document.body.classList.remove('gpi-running','gpi-pending');
    overlay.classList.add('is-leaving');
    window.setTimeout(function(){overlay.remove();},650);
  }
  async function enterAfterDelay(){
    if(!sequenceComplete||!authenticated||exiting||entering)return;
    entering=true;
    showStudent(authName);
    await wait(2200);
    if(exiting)return;
    overlay.classList.add('is-racing');
    var from=lockup.getBoundingClientRect(),to=headerBrand.getBoundingClientRect();
    if(from.width&&to.width&&typeof lockup.animate==='function'){
      var dx=(to.left+to.width/2)-(from.left+from.width/2),dy=(to.top+to.height/2)-(from.top+from.height/2);
      var sx=to.width/from.width,sy=to.height/from.height;
      lockup.animate([{transform:'translate3d(0,0,0) scale(1,1)'},{transform:'translate3d('+dx+'px,'+dy+'px,0) scale('+sx+','+sy+')'}],{duration:560,easing:'cubic-bezier(.7,0,.2,1)',fill:'forwards'});
    }
    finish();
  }
  function completeSequence(){
    if(sequenceComplete)return;
    sequenceComplete=true;
    overlay.classList.add('is-finale');
    if(authenticated)enterAfterDelay();
    else showChoice();
  }
  function onResize(){resize();if(!exiting)draw(performance.now()-t0);}
  window.addEventListener('gpi-auth-ready',function(event){
    if(authKnown)return;authKnown=true;
    var detail=event&&event.detail||{};
    authenticated=!!detail.no;
    authName=detail.name||'1ELSE3 Student';
    if(sequenceComplete){if(authenticated)enterAfterDelay();else showChoice();}
  });
  window.addEventListener('gpi-student-profile',function(event){
    var detail=event&&event.detail||{};
    if(detail.name){authName=detail.name;if(authenticated&&studentName&&!studentName.hidden)studentName.textContent=detail.name;}
  });
  window.addEventListener('gpi-authenticated',function(event){
    var detail=event&&event.detail||{};
    authenticated=true;authName=detail.name||'1ELSE3 Student';
    if(sequenceComplete)enterAfterDelay();
  });
  if(guestBtn)guestBtn.addEventListener('click',finish);
  if(studentBtn)studentBtn.addEventListener('click',function(){window.dispatchEvent(new Event('gpi-student-login'));});
  if(skipBtn)skipBtn.addEventListener('click',skip);
  document.body.classList.remove('gpi-pending');document.body.classList.add('gpi-running');
  window.addEventListener('resize',onResize);
  resize();
  t0=performance.now();
  if(reduce){skip();return;}
  raf=requestAnimationFrame(frame);
})();
