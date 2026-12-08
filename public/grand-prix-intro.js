(function(){
  'use strict';
  var overlay=document.getElementById('grandPrixIntro');
  var lockup=document.getElementById('grandPrixLockup');
  var headerBrand=document.querySelector('.top .brand');
  var studentName=document.getElementById('gpiStudentName');
  var choice=document.getElementById('gpiIdentityChoice');
  var guestBtn=document.getElementById('gpiGuestBtn');
  var studentBtn=document.getElementById('gpiStudentBtn');
  if(!overlay||!lockup||!headerBrand){document.body.classList.remove('gpi-pending');if(overlay)overlay.remove();return;}
  var authKnown=false,authenticated=false,authName='',exiting=false,sequenceComplete=false,entering=false;
  var timers=[];
  function later(fn,ms){timers.push(window.setTimeout(fn,ms));}
  function wait(ms){return new Promise(function(resolve){window.setTimeout(resolve,ms);});}
  function showStudent(name){if(studentName){studentName.textContent=name||'1ELSE3 Student';studentName.hidden=false;}if(choice)choice.hidden=true;}
  function showChoice(){if(studentName)studentName.hidden=true;if(choice)choice.hidden=false;}
  function finish(){
    if(exiting)return;exiting=true;
    timers.forEach(window.clearTimeout);timers=[];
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
    overlay.classList.remove('is-orbit');
    overlay.classList.add('is-finale');
    if(authenticated)enterAfterDelay();
    else showChoice();
  }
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
  document.body.classList.remove('gpi-pending');document.body.classList.add('gpi-running');
  overlay.style.display='grid';
  requestAnimationFrame(function(){overlay.classList.add('is-formed');});
  later(function(){overlay.classList.add('is-event');},1650);
  later(function(){overlay.classList.add('is-orbit');},3300);
  later(completeSequence,8500);
})();