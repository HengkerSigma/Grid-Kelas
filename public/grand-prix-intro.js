(function(){
  'use strict';
  var overlay=document.getElementById('grandPrixIntro');
  var lockup=document.getElementById('grandPrixLockup');
  var headerBrand=document.querySelector('.top .brand');
  if(!overlay||!lockup||!headerBrand){
    document.body.classList.remove('gpi-pending');
    if(overlay)overlay.remove();
    return;
  }

  var seen=false;
  try{seen=sessionStorage.getItem('gpi-seen-v2')==='1';}catch(e){}
  var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(seen||reduced){
    document.body.classList.remove('gpi-pending');
    overlay.remove();
    return;
  }

  document.body.classList.remove('gpi-pending');
  document.body.classList.add('gpi-running');
  overlay.style.display='grid';
  try{sessionStorage.setItem('gpi-seen-v2','1');}catch(e){}

  function wait(ms){return new Promise(function(resolve){window.setTimeout(resolve,ms);});}
  function finish(){
    document.body.classList.remove('gpi-running','gpi-pending');
    overlay.classList.add('is-leaving');
    window.setTimeout(function(){overlay.remove();},520);
  }

  async function play(){
    await wait(180);
    overlay.classList.add('is-formed');
    await wait(2200);
    overlay.classList.add('is-racing');
    await wait(520);

    var from=lockup.getBoundingClientRect();
    var to=headerBrand.getBoundingClientRect();
    if(!from.width||!to.width){finish();return;}

    var dx=(to.left+to.width/2)-(from.left+from.width/2);
    var dy=(to.top+to.height/2)-(from.top+from.height/2);
    var sx=to.width/from.width;
    var sy=to.height/from.height;
    if(typeof lockup.animate!=='function'||typeof overlay.animate!=='function'){finish();return;}
    var animation=lockup.animate([
      {transform:'translate3d(0,0,0) scale(1,1)'},
      {transform:'translate3d('+dx+'px,'+dy+'px,0) scale('+sx+','+sy+')'}
    ],{duration:850,easing:'cubic-bezier(.7,0,.2,1)',fill:'forwards'});
    overlay.animate([{backgroundColor:'#08080b'},{backgroundColor:'rgba(8,8,11,0)'}],
      {duration:850,easing:'ease-in',fill:'forwards'});
    try{await animation.finished;}catch(e){}
    finish();
  }

  if(document.readyState==='complete')play();
  else window.addEventListener('load',play,{once:true});
})();