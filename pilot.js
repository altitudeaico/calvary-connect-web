/* Pilot uses exactly the production Connect account module. No CRM or extra personal data. */
(function(){
  'use strict';
  const status=document.getElementById('status'),google=document.getElementById('google'),result=document.getElementById('result'),identity=document.getElementById('identity'),profile=document.getElementById('profile'),signout=document.getElementById('signout');
  const returnedError=new URLSearchParams(location.search).has('error')||new URLSearchParams(location.hash.slice(1)).has('error');
  if(returnedError){history.replaceState(null,'',location.pathname)}
  if(location.protocol!=='https:'||location.hostname!=='connect.calvaryhephzibah.co.uk'){
    status.textContent='Open the secure Calvary Connect address to run this test.';return;
  }
  if(!window.ConnectAccount||!window.supabase){
    status.textContent='Sign-in is unavailable. Please refresh the page.';return;
  }
  let firstError=returnedError;
  const render=m=>{
    const signed=m.phase==='signed-in'&&!!m.user,checking=m.phase==='checking';
    google.hidden=signed||checking||!account.enabled('google');
    google.disabled=m.busy;google.textContent=m.busy?'Opening Google…':'Continue with Google';
    result.hidden=!signed;signout.disabled=m.busy;
    if(signed){firstError=false;status.textContent='You’re signed in.';identity.textContent='✓ Google identity verified';identity.className='ok';profile.textContent=m.profileError?'Profile could not be saved. Please report this.':m.profile?'✓ Connect profile ready':'Checking your Connect profile…';profile.className=m.profileError?'problem':m.profile?'ok':''}
    else status.textContent=checking?'Checking sign-in…':m.message||(firstError?'Sign-in was not completed. Check that your Google account is on the test list.':m.configured?'':'Sign-in is unavailable.');
  };
  const account=ConnectAccount.createAccount(window.CONNECT_AUTH_CONFIG,window.supabase,location,render);
  google.addEventListener('click',()=>{firstError=false;account.oauth('google')});
  signout.addEventListener('click',()=>account.signOut());
  render(account.model);account.start();
})();
