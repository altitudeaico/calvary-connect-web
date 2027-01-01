/* Device-local, opt-in Web Push controls. Never request permission on page load. */
(function(root){
'use strict';
const kinds=['notice','church','study'];
const labels={notice:'Church announcements',church:'Church chat',study:'Application of the Word'};
const defaults={notice:true,church:false,study:false};
function decodeKey(key){const s=key.replace(/-/g,'+').replace(/_/g,'/');return Uint8Array.from(atob(s+'='.repeat((4-s.length%4)%4)),x=>x.charCodeAt(0))}
function create(api){
 const {esc,icon}=api;
 const supported=()=>!!(navigator.serviceWorker&&root.PushManager&&root.Notification);
 const applePhone=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const installed=()=>navigator.standalone===true||root.matchMedia?.('(display-mode: standalone)').matches===true;
 let reg=null,registration=null,publicKey='',device=null,prefs={...defaults},status='idle',message='',busy=false,accountId=null,preparedFor=null,generation=0,entered=false;
 const user=()=>api.account()?.user?.id||null;
 const eligible=()=>!!user()&&!!api.account()?.privacy?.accepted&&!api.account()?.privacy?.deletion&&api.joined();
 const active=()=>api.route()==='notifications';
 const call=async(body)=>{const id=user();if(!id||!api.transport())throw Error('Sign in first.');const r=await api.transport()(body);if(user()!==id)throw Error('Account changed.');return r};
 function register(){
  if(!('serviceWorker' in navigator))return Promise.resolve(null);
  if(!registration)registration=navigator.serviceWorker.register('/connect-sw.js',{scope:'/'}).then(()=>navigator.serviceWorker.ready).then(r=>{reg=r;return r}).catch(()=>{registration=null;return null});
  return registration;
 }
 function btn(text,action,klass='secondary',disabled=false){return '<button type="button" class="btn '+klass+'" data-push-action="'+action+'" '+(disabled?'disabled':'')+'>'+esc(text)+'</button>'}
 function content(){
  if(applePhone()&&!installed())return '<div class="cp-intro"><h2>Get phone notifications</h2><p>On iPhone or iPad, first add Connect to your Home Screen.</p><ol class="cp-steps"><li>Open Connect in Safari.</li><li>Tap Share, then Add to Home Screen.</li><li>Open Connect from its icon and return here.</li></ol><p class="cp-small">Use iOS or iPadOS 16.4 or later.</p></div>';
  if(!supported())return '<h2>Phone notifications</h2><p>This browser does not support push notifications. Try Chrome on Android, or add Connect to your Home Screen on iPhone.</p>';
  if(status==='checking'||status==='idle')return '<h2>Phone notifications</h2><p role="status">Checking this device…</p>';
  if(status==='error')return '<h2>Phone notifications</h2><p role="status">'+esc(message||'We could not check this device.')+'</p>'+btn('Try again','retry');
  const enabled=!!device,denied=Notification.permission==='denied';
  const options=kinds.map(k=>'<label class="cp-option"><span>'+esc(labels[k])+'</span><input type="checkbox" role="switch" data-push-pref="'+k+'" '+(prefs[k]?'checked':'')+(busy?' disabled':'')+' aria-label="'+esc(labels[k])+'"></label>').join('');
  return '<div class="cp-title"><span class="cp-icon">'+icon('bell')+'</span><div><h2>Phone notifications</h2><p>'+ (enabled?'Enabled on this device':denied?'Blocked in this device’s settings':'Choose the updates you want')+'</p></div></div><p>Alerts can arrive when Connect is closed. Message text and names are not shown on your lock screen.</p><div class="cp-options">'+options+'</div>'+
   (denied?'<p>Allow notifications for Connect in your browser or phone settings, then try again.</p>'+btn('Check again','retry'):btn(enabled?'Save preferences':'Enable notifications','enable','primary',busy||!kinds.some(k=>prefs[k])))+
   (enabled?'<div class="cp-actions">'+btn('Send test notification','test','secondary',busy)+btn('Check phone notification display','local-test','secondary',busy)+btn('Turn off on this device','disable','secondary',busy)+'</div>':'')+
   (message?'<p role="status" class="cp-status">'+esc(message)+'</p>':'')+'<p class="cp-small">You can change your choice at any time. Separate from Calvary email updates.</p>';
 }
 function panel(){return '<section class="card side-card cp-card" id="cp-settings">'+content()+'</section>'}
 function paint(){if(active()){const el=document.getElementById('cp-settings');if(el)el.innerHTML=content()}}
 async function prepare(force=false){
  if(!active()||!eligible()||!supported()||applePhone()&&!installed())return;
  const id=user();if(!force&&preparedFor===id&&['ready','checking'].includes(status))return;
  preparedFor=id;const seq=++generation;status='checking';message='';paint();
  try{
   const r=await register();if(!r)throw Error('Notifications are not available in this browser.');
   const sub=await r.pushManager.getSubscription();const remote=await call({action:'status',endpoint:sub?.endpoint||null});
   if(seq!==generation||!eligible())return;
   publicKey=remote.publicKey;device=remote.device||null;prefs=device?{...device}:{...defaults};
   if(!publicKey)throw Error('Notifications are not ready yet.');
   status='ready';paint();
  }catch(e){if(seq===generation){status='error';message=e?.message||'We could not check this device.';paint()}}
 }
 function rendered(){
  if(!active()){entered=false;return}
  if(!document.getElementById('cp-settings'))return;
  if(!entered){entered=true;void prepare(true)}else if(status==='idle')void prepare();
 }
 async function revoke(){
  // Stop delivery on this browser even if the server cannot be reached.
  try{
   const r=reg||await navigator.serviceWorker?.getRegistration('/');const sub=await r?.pushManager?.getSubscription();
   if(sub){
    const endpoint=sub.endpoint;
    try{await sub.unsubscribe()}catch{}
    try{if(user())await call({action:'disable',endpoint})}catch{}
   }
   if(r&&r.getNotifications){const notes=await r.getNotifications();notes.forEach(n=>n.close())}
  }catch{}
  device=null;publicKey='';status='idle';preparedFor=null;message='';generation++;busy=false;paint();
 }
 function accountChanged(a){
  const id=a.user?.id||null,valid=id&&a.privacy?.accepted&&!a.privacy?.deletion;
  if(accountId&&(!id||id!==accountId||a.privacy?.deletion))void revoke();
  if(id!==accountId){generation++;preparedFor=null;publicKey='';device=null;status='idle';busy=false;message=''}
  accountId=id;
  if(valid&&active())void prepare();
 }
 function click(e){
  const b=e.target.closest('[data-push-action]');if(!b)return false;e.preventDefault();const action=b.dataset.pushAction;
  if(action==='retry'){void prepare(true);return true}if(!eligible()||busy)return true;
  if(action==='enable'){
   if(!reg||!publicKey||!kinds.some(k=>prefs[k]))return true;
   busy=true;message='';paint();const seq=generation,id=user(),chosen={...prefs};
   // Invoke browser permission from the user's click, not from a delayed task.
   let p;try{p=reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeKey(publicKey)})}catch(err){p=Promise.reject(err)}
   void (async()=>{try{
    const sub=await p;if(seq!==generation||user()!==id||!eligible()){await sub.unsubscribe();return}
    const result=await call({action:'enable',subscription:sub.toJSON(),preferences:chosen});
    if(seq!==generation)return;device=result.device;prefs={...device};message='Notifications are enabled. Try sending a test.';
   }catch(e){if(seq===generation)message=Notification.permission==='denied'?'Notifications are blocked in your phone or browser settings.':e?.message||'Could not enable notifications. Try again.'}
   finally{if(seq===generation){busy=false;paint()}}})();return true
  }
  if(action==='disable'){
   busy=true;paint();void revoke().then(()=>prepare(true)).then(()=>{message='Notifications are off on this device.';paint()});return true
  }
  if(action==='local-test'){
   busy=true;message='Checking notification display…';paint();
   void (async()=>{try{if(!reg||Notification.permission!=='granted')throw Error('Allow notifications in this browser first.');await reg.showNotification('Calvary Connect',{body:'This is a phone notification display test.',icon:'/assets/push/connect-192.png',tag:'connect-local-test',data:{route:'notifications'}});message='Your browser accepted the display test. Check your notification shade. If nothing appears, check your phone’s app notification settings and Do Not Disturb.'}catch(e){message=e?.message||'Unable to display a notification.'}finally{busy=false;paint()}})();return true;
  }
  if(action==='test'){
   busy=true;message='Sending test…';paint();const seq=generation;
   void (async()=>{try{
    const sub=await reg?.pushManager.getSubscription();if(!sub)throw Error('Enable notifications first.');
    await call({action:'test',endpoint:sub.endpoint});if(seq===generation)message='Test accepted by your notification service. Check your device.';
   }catch(e){if(seq===generation)message=e?.message||'Test did not complete. Try again in a minute.'}
   finally{if(seq===generation){busy=false;paint()}}})();return true
  }
  return true;
 }
 function input(e){const k=e.target.dataset?.pushPref;if(kinds.includes(k)&&!busy){prefs[k]=!!e.target.checked;const b=document.querySelector('[data-push-action="enable"]');if(b)b.disabled=!kinds.some(x=>prefs[x]);return true}return false}
 return{panel,rendered,click,input,register,accountChanged,revoke,prepare};
}
root.ConnectPushUI={create,decodeKey};
if(typeof module!=='undefined')module.exports=root.ConnectPushUI;
})(typeof window!=='undefined'?window:globalThis);
