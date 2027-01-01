'use strict';
const main=document.querySelector('#main');
// Public beta: Google test audience only; no live community. Newsletter sign-up is separate.
const betaAuthError=new URLSearchParams(location.search).has('error')||new URLSearchParams(location.hash.slice(1)).has('error');
let betaAuthErrorShown=betaAuthError;
const modal=document.querySelector('#modal');
const sermon={id:'13-dec-2026',title:'Christmas: Also A Story of Hope and Devotion',speaker:'Pastor Shade Olatoye',date:'13 December 2026',scripture:'Luke 2:25–38',video:'https://www.youtube.com/watch?v=ZAlHzvj_1u8'};
const events=[
 {id:'sun',route:'sunday',day:'Sunday',time:'10:30am',title:'Sunday worship',setting:'In person and online',detail:'Join Calvary for worship, prayer and the Word.',location:'West Indian Community Centre, 74 Carmoor Road, Manchester, M13 0FB'},
 {id:'wed',route:'prayer',day:'Wednesday',time:'7:30pm',title:'Prayer Meeting',setting:'Online',detail:'Join the church in prayer on Wednesday evening.'},
 {id:'fri',route:'bible-study',day:'Friday',time:'7:30pm',title:'Application of the Word',setting:'Online Bible study',detail:'Study Scripture together and discuss how the Word applies to everyday life.'}
];
const teaching=[
 ['Hope rests on what GOD has said','Simeon’s expectation was grounded in what GOD had revealed, rather than wishful thinking.'],
 ['Keep showing up','Simeon and Anna waited and remained devoted. Their example reminds us to remain faithful as we wait.'],
 ['Follow the HOLY SPIRIT’s leading','Simeon responded to the leading of the HOLY SPIRIT and came to the temple.'],
 ['Pray and remain devoted','Anna’s life shows how prayer and devotion can continue even through difficult circumstances.'],
 ['Anchor your hope in GOD’S Word','Knowing the Scriptures gives us a foundation for hope.'],
 ['Share what you have received','The message invites us to let others see JESUS in us.']
];
const discussion=[
 'What was Simeon waiting for in Luke 2:25–38?',
 'What do Simeon and Anna teach us about waiting and devotion?',
 'How can you put what you heard on Sunday into practice this week?'
];
const makeDefaults=()=>({saved:false,note:'',events:[],interests:[],devotionalNote:'',completed:false,studyCompleted:[],prayerNote:'',studyNote:'',novNote:'',novSaved:false,roundupSaved:[],feedLiked:[],announcements:[],announcementRead:[],chat:[],amenIds:[],broadcasts:[],notificationPrefs:{announcements:true,meetings:true,chat:false}});
let currentStateKey=ConnectAccount.storageKey(null);
function loadDeviceState(key){try{const v={...makeDefaults(),...JSON.parse(localStorage.getItem(key)||'{}')};v.interests=v.interests.map(x=>x==='Equipping and development'?'Spiritual growth and development':x);return v}catch{return makeDefaults()}}
let state=loadDeviceState(currentStateKey);
function persistDevice(){try{localStorage.setItem(currentStateKey,JSON.stringify(state));return true}catch{return false}}
function persist(){const queued=personalSync?personalSync.capture():true;return persistDevice()&&queued}
let personalSync=null,personalStatus={status:'loading',pending:0,conflicts:[]};
function syncText(){
 if(!accountModel.user)return 'Saved on this device. Sign in to choose cloud sync.';
 if(!accountModel.privacy?.sync)return 'Cloud sync is off. These notes stay in this browser.';
 return ({loading:'Connecting to your account…',syncing:'Syncing to your account…',pending:'Saved on this device. Waiting to sync.',synced:'Up to date on your account',offline:'Offline. Changes are saved on this device for sync.',error:'Unable to sync right now. Your changes are kept on this device.',conflict:'Some changes need your review.', 'storage-error':'This device could not save changes reliably. Copy important notes.'})[personalStatus.status]||'Waiting to sync';
}
function syncPanel(){
 if(!accountModel.user)return '<section class="card sync-panel"><div><h2>Your notes, wherever you are</h2><p>Sign in to choose whether to sync notes, saves and progress across devices. Guest notes stay on this device.</p></div>'+go('Sign in','account','secondary')+'</section>';
 if(!accountModel.privacy?.sync)return '<section class="card sync-panel"><div><h2>Cloud sync is off</h2><p>Your notes here stay in this browser and will not be copied into your account.</p></div>'+go('Manage privacy','account','secondary')+'</section>';
 return '<section class="card sync-panel"><div><h2>Account sync</h2><p class="sync-state" role="status">'+esc(syncText())+'</p></div><div class="sync-panel-actions">'+(personalStatus.conflicts.length?button('Review changes','sync-conflicts','primary'):'')+button('Sync now','sync-now','secondary',personalStatus.status==='syncing'?'disabled':'')+'</div></section>';
}
function updateSyncStatus(next){personalStatus=next;const host=document.querySelector('#personal-sync-panel');if(host)host.innerHTML=syncPanel();document.querySelectorAll('[data-note-status]').forEach(el=>{if(el.textContent!==syncText())el.textContent=syncText()});document.querySelectorAll('[data-note-sync-action]').forEach(el=>{el.hidden=!next.conflicts.length});document.querySelectorAll('[data-sync-label]').forEach(el=>{el.textContent=syncText()})}
function loadSyncedContent(){
 const ids=new Set([...state.roundupSaved,...state.studyCompleted,...Object.keys(state).filter(k=>k.startsWith('sermonNote-')&&state[k]).map(k=>k.slice(11)),...state.feedLiked.map(id=>id.match(/^([0-9]{2}-[a-z]{3}-[0-9]{4})-/)?.[1]).filter(Boolean)]);
 if(typeof fetchSavedRoundups==='function')void fetchSavedRoundups([...ids]);
}
function applyPersonalValues(values){
 for(const [key,value] of Object.entries(values))ConnectPersonalSync.setItem(state,key,value);
 persistDevice();
 // Never replace a typing surface, an active player, or a feed swipe.
 document.querySelectorAll('[data-note]').forEach(el=>{const v=state[el.dataset.note]||'';if(el.value!==v)el.value=v});
 document.querySelectorAll('[data-pref]').forEach(el=>{el.checked=!!state.notificationPrefs[el.dataset.pref]});
 if(route==='media'){const i=currentFeed();const el=main.querySelector('[data-action="feed-like"]');if(el&&i){const liked=state.feedLiked.includes(i.id);el.setAttribute('aria-pressed',String(liked));el.setAttribute('aria-label',liked?'Liked':'Like');el.title=liked?'Liked':'Like';if(el.querySelector('span'))el.querySelector('span').textContent=liked?'Liked':'Like'}}
 else if(['me','my-notes','my-saved','my-plan','my-liked','home','notifications','word','connect','devotional','prayer','bible-study'].includes(route)&&!document.activeElement?.matches('input,textarea,select')&&!modal.open){render()}
 loadSyncedContent();
}
function syncConflicts(){
 if(!personalStatus.conflicts.length){closeModal();return}
 const c=personalStatus.conflicts[0],id=c.key.split(':')[1],noteLabels={note:'13 December sermon notes',novNote:'29 November sermon notes',prayerNote:'Wednesday prayer notes',studyNote:'Friday Bible study notes',devotionalNote:'Devotional notes'},label=c.key.startsWith('note:')?(noteLabels[id]||('Sermon notes · '+id.slice(11))):c.key.startsWith('pref:')?('Notification preference · '+id):c.key.startsWith('progress:')?('Study progress · '+id):('Saved item · '+id);
 const v=x=>typeof x==='boolean'?(x?'Selected':'Not selected'):(x||'(Empty)');
 openModal('Review a change','<p>This item was changed on another device. Choose the version you want to keep.</p><div class="sync-conflict"><h3>'+esc(label)+' on this device</h3><pre>'+esc(v(c.local))+'</pre>'+button('Keep this device’s version','sync-keep','primary')+'<h3>Version saved in your account</h3><pre>'+esc(v(c.cloud))+'</pre>'+button('Use account version','sync-use-cloud','secondary')+'</div>');
 pendingSyncConflict={key:c.key,revision:c.revision};
}
let pendingSyncConflict=null;
let messageModule=null,pushModule=null,fastModule=null;
let accountService=null, accountModel={configured:false,phase:'guest',user:null,profile:null,busy:false,message:'',step:'methods'};
function updateAccount(model){
  const nextKey=ConnectAccount.storageKey(model.user&&model.privacy?.sync&&!model.privacy?.deletion?model.user:null),changed=nextKey!==currentStateKey;
  const wasSync=!!accountModel.privacy?.sync, canSync=!!model.user&&!!model.privacy?.sync&&!model.privacy?.deletion;
  accountModel=model;
  messageModule?.accountChanged(model);
  pushModule?.accountChanged(model);
  fastModule?.accountChanged(model);
  if(changed||wasSync!==canSync){
    personalSync?.stop();personalSync=null;pendingSyncConflict=null;personalStatus={status:'loading',pending:0,conflicts:[]};
    currentStateKey=nextKey;state=loadDeviceState(nextKey);replyTo=null;pendingBroadcast=null;closeModal();
    if(canSync&&accountService){
      personalSync=ConnectPersonalSync.create({id:model.user.id,storage:localStorage,transport:accountService.personalTransport,getState:()=>state,apply:applyPersonalValues,onStatus:updateSyncStatus,online:()=>navigator.onLine!==false});
      void personalSync.sync();loadSyncedContent();
    }
  }
  if(changed||['account','signup','me','home'].includes(route))render();
}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
let route='home',tab='watch',search='',wordTheme='all',wordLimit=10,toastTimer,replyTo=null,pendingBroadcast=null,feedIndex=0,slideIndex=0,feedFilter='all',feedMuted=true,sharingItem=null,sharingFiles=null,archiveTab='watch',navDepth=0,previousRoute=null;
const routes={home:'Home',media:'Media feed',social:'Social media',word:'The Word',sermon:'Sermon','sermon-nov':'Sermon',connect:'Meetings',sunday:'Sunday worship',prayer:'Prayer Meeting','bible-study':'Application of the Word',grow:'Study resources',devotional:'Devotional',give:'Give','email-updates':'Email updates',account:'Sign in',signup:'Create account',me:'My Church',community:'Messages',announcements:'Calvary Notice Board',chat:'Calvary Church Chat',notifications:'Message settings',broadcast:'Calvary Notice Board','study-chat':'Application of the Word','message-reports':'Moderation'};
const iconPaths={email:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',media:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m10 8 6 4-6 4z"/>',social:'<path d="M12 21v-5M8 21h8M6 14a8 8 0 0 1 0-10M18 14a8 8 0 0 0 0-10M9 11a4 4 0 0 1 0-4M15 11a4 4 0 0 0 0-4"/><circle cx="12" cy="9" r="1"/>',home:'<path d="M3 11 12 3l9 8v9h-6v-6H9v6H3z"/>',word:'<path d="M12 5c-3-2.5-6-2.5-9-1v15c3-1.5 6-1.5 9 1 3-2.5 6-2.5 9-1V4c-3-1.5-6-1.5-9 1zM12 5v15"/>',connect:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 15h2M14 15h2"/>',give:'<path d="M20.8 5.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 22l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/>',me:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',community:'<path d="M4 3h13a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H9l-5 4v-4a3 3 0 0 1-2-3V6a3 3 0 0 1 2-3zM7 8h8M7 12h5"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M9 21h6"/>',notes:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'};
Object.assign(iconPaths,{
 bookmark:'<path d="M6 4h12v17l-6-4-6 4z"/>',
 bookmarkOn:'<path d="M6 4h12v17l-6-4-6 4z" fill="currentColor"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 progress:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1"/>',
 shield:'<path d="M12 3 4 6v5c0 5 3.2 8 8 10 4.8-2 8-5 8-10V6z"/><path d="m8 12 3 3 5-6"/>',
 cloud:'<path d="M6 18a4 4 0 0 1-1-7.9 7 7 0 0 1 13.4 2.1A3 3 0 0 1 17 18z"/>',
 prayer:'<path d="M12 3v12m0 0-4 5H4l1-6 3-7c.7-1.6 2.4-.8 2 1l-1 5m3 2 4 5h4l-1-6-3-7c-.7-1.6-2.4-.8-2 1l1 5"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
 arrowOut:'<path d="M13 4h7v7m0-7-9 9M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-5 5 6"/>',
 layers:'<rect x="3" y="3" width="14" height="14" rx="3"/><path d="M7 21h11a3 3 0 0 0 3-3V7"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'
});
function icon(name){return '<svg aria-hidden="true" class="line-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(iconPaths[name]||iconPaths.word)+'</svg>'}
const navItems=[['home','Home'],['media','Media'],['word','The Word'],['connect','Meetings'],['community','Messages'],['me','My Church']];
document.querySelectorAll('.main-nav,.mobile-nav').forEach(nav=>{nav.innerHTML=navItems.filter(([r])=>!nav.classList.contains('mobile-nav')||r!=='community').map(([r,label])=>'<a data-go="'+r+'" href="#'+r+'">'+icon(r)+'<span>'+label+'</span></a>').join('')});
function actionGraphic(label){
 if(/^Remove from saved sermons|^Saved$/i.test(label))return 'bookmarkOn';
 if(/^Save sermon$/i.test(label))return 'bookmark';
 if(/^(Watch|Play|Open post|View feed|Open media feed)/i.test(label))return 'play';
 if(/^(Copy sermon link|Share)/i.test(label))return 'share';
 if(/^(Write my notes|Open notes|My notes)/i.test(label))return 'notes';
 if(/^(Read (the )?sermon notes|Find a sermon|Open sermon|Browse sermons|Continue studying)/i.test(label))return 'word';
 if(/^(Wednesday prayer|Prepare for Wednesday prayer)/i.test(label))return 'prayer';
 if(/^(Friday Bible study|Prepare for Friday Bible study|Weekly meetings|See weekly meetings)/i.test(label))return 'connect';
 if(/^My account$/i.test(label))return 'me';
 if(/^(Manage privacy)$/i.test(label))return 'shield';
 if(/^(Sync now)$/i.test(label))return 'cloud';
 if(/^(Give|Give online)$/i.test(label))return 'give';
 return '';
}
function actionContent(label,kind,externalLink=false){
 const graphic=kind==='link'?'':actionGraphic(label);
 return (graphic?icon(graphic):'')+'<span class="action-label">'+label+'</span>'+(kind==='link'?icon('right'):externalLink?icon('arrowOut'):'');
}
const button=(label,action,kind='primary',extra='')=>'<button class="btn '+kind+'" data-action="'+action+'" '+extra+'>'+actionContent(label,kind)+'</button>';
const go=(label,target,kind='primary')=>'<a class="btn '+kind+'" data-go="'+target+'" href="#'+target+'">'+actionContent(label,kind)+'</a>';
const external=(label,url,kind='primary')=>'<a class="btn '+kind+'" href="'+url+'" target="_blank" rel="noopener noreferrer">'+actionContent(label,kind,true)+'</a>';
const heading=(title,desc='')=>'<header class="page-heading"><h1>'+title+'</h1>'+(desc?'<p>'+desc+'</p>':'')+'</header>';
const sectionTitle=(title,action='')=>'<div class="section-head"><h2>'+title+'</h2>'+action+'</div>';
const back=()=>''; // Every detail screen uses the persistent app Back button.
function toast(msg){const t=document.querySelector('#toast');t.textContent=msg;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,3500)}
function openModal(title,html){document.querySelector('#modal-title').textContent=title;document.querySelector('#modal-body').innerHTML=html;if(!modal.open)modal.showModal()}
function closeModal(){if(modal.open)modal.close()}
function saveLabel(){return state.saved?'Remove from saved sermons':'Save sermon'}
function videoLink(label='Watch sermon'){return external(label,sermon.video)}
function task(label,desc,target,graphic){return '<a class="task-row" href="#'+target+'" data-go="'+target+'"><span class="task-icon">'+icon(graphic)+'</span><div><h3>'+label+'</h3><p>'+desc+'</p></div></a>'}
function eventRow(e){return '<a class="meeting-row" href="#'+e.route+'" data-go="'+e.route+'"><div class="meeting-day"><strong>'+e.day.slice(0,3).toUpperCase()+'</strong><span>'+icon(e.id==='wed'?'prayer':e.id==='fri'?'word':'connect')+'</span></div><div class="meeting-info"><h3>'+e.title+'</h3><p>'+e.day+' · '+e.time+'</p><p class="meeting-setting">'+e.setting+'</p></div><span class="meeting-action" aria-hidden="true"></span></a>'}
function meetingsList(){return '<div class="card meeting-list">'+events.map(eventRow).join('')+'</div>'}
function hopeBanner(){return '<section class="hero"><div class="hero-copy"><h2>Hope: the word<br class="hero-break"> for 2027</h2><p>Pastor Shade shared GOD’S word for Calvary on 13 December.</p>'+go('Read the sermon notes','sermon','secondary').replace('data-go="sermon"','data-action="study"')+'</div><div class="hero-theme" aria-label="HOPE 2027"><div class="hope-wordmark" role="img" aria-label="HOPE 2027 anchor wordmark"></div></div></section>'}
function legacyFeatured(){return '<article class="card featured"><a class="poster" href="#sermon" data-go="sermon" aria-label="Watch featured sermon"><img src="assets/sermon.webp" alt="Original sermon thumbnail"><span class="poster-play" aria-hidden="true">▶</span></a><div class="content"><p class="metadata">'+sermon.date+' · '+sermon.scripture+'</p><h3>'+sermon.title+'</h3><p class="speaker">'+sermon.speaker+'</p><div class="actions">'+go('Watch sermon','sermon')+button('Read sermon notes','study','secondary')+'</div></div></article>'}

function latestRecord(){return eligibleCatalog()[0]||null}
function sermonForRoute(r){if(r==='sermon')return sermon;if(r==='sermon-nov')return novSermon;const rec=catalogRecord(r.replace(/^sermon-/,''));return rec?{...rec,video:rec.videoId?'https://www.youtube.com/watch?v='+rec.videoId:''}:sermon}
function latestTarget(){const s=latestRecord();return s?roundupRoute(s.id):'sermon'}
function latestInfo(){return sermonForRoute(latestTarget())}
function sermonMeta(s){return [s.date,s.scripture].filter(Boolean).map(esc).join(' · ')}
function roundupButton(label,action,r,kind='secondary'){return button(label,action,kind,'data-id="'+esc(r)+'"')}
function freshCard(s,featuredMode=false){
 const r=roundupRoute(s.id),poster=esc(sermonPoster(s)),tag=featuredMode?'h3':'h2',saved=state.roundupSaved.includes(s.id);
 return '<article class="card '+(featuredMode?'featured':'sermon-card')+'"><a class="'+(featuredMode?'poster':'')+'" href="#'+r+'" data-go="'+r+'" aria-label="Open sermon"><img loading="lazy" src="'+poster+'" alt="Original sermon thumbnail">'+(featuredMode&&s.videoId?'<span class="poster-play" aria-hidden="true">▶</span>':'')+'</a><div class="content"><p class="metadata">'+sermonMeta(s)+'</p><'+tag+'>'+esc(s.title)+'</'+tag+'><p class="speaker">'+esc(s.speaker)+'</p><div class="actions">'+go(s.videoId?'Watch sermon':'Open sermon',r)+roundupButton('Read sermon notes','roundup-study',r)+(!featuredMode?roundupButton(saved?'Remove from saved sermons':'Save sermon','roundup-save',r):'')+'</div></div></article>';
}
function featured(){const s=latestRecord();return s?freshCard(s,true):legacyFeatured()}
function archiveNotes(s){return '<p class="archive-summary">'+esc(houseText(s.summary))+'</p><ul class="archive-points">'+s.points.map(p=>'<li>'+esc(houseText(p))+'</li>').join('')+'</ul>'+(s.scriptures?.length?'<h3>Scriptures</h3><p>'+s.scriptures.map(esc).join('; ')+'</p>':'')}
function roundupSermonPage(){
 const s=sermonForRoute(route),key='sermonNote-'+s.id,saved=state.roundupSaved.includes(s.id);let content='';
 if(tab==='watch')content=s.videoId?sermonPlayer(s,esc(sermonPoster(s)),s.videoId,esc(houseText(s.summary)||'Watch the full message from this Sunday.')):'<section class="card"><h2>Full sermon</h2><p>Video is not available yet. You can read the sermon notes in the meantime.</p></section>';
 if(tab==='study')content='<section class="card"><h2>Sermon notes</h2><p class="note-help">'+(s.points?'Summary of the sermon, not a transcript.':'Summary from Calvary’s Sunday roundup, not a transcript.')+'</p>'+(s.scripture?'<div class="callout scripture"><strong>Read in your Bible</strong><p>'+esc(s.scripture)+'</p></div>':'')+(s.points?.length?archiveNotes(s):s.teaching?.length?'<div class="study-list">'+s.teaching.map(([h,p])=>'<div class="study-item"><h3>'+esc(houseText(h))+'</h3><p>'+esc(houseText(p))+'</p></div>').join('')+'</div>':s.summary?'<p>'+esc(houseText(s.summary))+'</p>':'<p>Sermon notes are not available yet.</p>')+(s.reflection?'<div class="callout"><strong>Put it into practice</strong><p>'+esc(houseText(s.reflection))+'</p></div>':'')+'<div class="actions">'+roundupButton('Write my notes','roundup-notes',route,'primary')+go('Friday Bible study','bible-study','secondary')+'</div>'+((s.teaching?.length||s.summary)?studyDone(s.id):'')+''+(s.roundup?'<p class="note-help" style="margin-top:14px"><a class="text-link" href="'+esc(s.roundup)+'" target="_blank" rel="noopener noreferrer">View original sermon roundup</a></p>':'')+'</section>';
 if(tab==='notes')content=noteEditor('My sermon notes',key,'What stood out to you?','Write your thoughts or a Scripture to revisit.');
 return '<div class="detail-layout"><div>'+heading(esc(s.title),esc(s.speaker)+' · '+sermonMeta(s))+'<div class="sermon-toolbar" aria-label="Sermon actions">'+roundupButton(saved?'Remove from saved sermons':'Save sermon','roundup-save',route)+(s.video?roundupButton('Copy sermon link','roundup-share',route):'')+'</div>'+'<div class="tabbar" aria-label="Sermon sections">'+['watch','study','notes'].map(t=>'<button class="'+(tab===t?'active':'')+'" aria-pressed="'+(tab===t)+'" data-action="tab" data-id="'+t+'">'+icon({watch:'play',study:'word',notes:'notes'}[t])+'<span>'+({watch:'Watch',study:'Sermon notes',notes:'My notes'}[t])+'</span>'+'</button>').join('')+'</div>'+content+'</div><aside class="card side-card"><h2>Use the sermon during the week</h2>'+go('Prepare for Wednesday prayer','prayer','secondary')+go('Prepare for Friday Bible study','bible-study','secondary')+'</aside></div>';
}
function newNotesList(){const missing=Object.keys(state).filter(k=>k.startsWith('sermonNote-')&&state[k]&&!eligibleCatalog().some(s=>s.id===k.slice(11))).map(k=>'<div class="saved-note"><div class="saved-note-info"><h3>Sermon notes · '+esc(k.slice(11))+'</h3><p class="note-preview">'+esc(state[k])+'</p></div>'+button('Open notes','archived-note','secondary','data-id="'+esc(k)+'"')+'</div>').join('');return missing+eligibleCatalog().filter(s=>state['sermonNote-'+s.id]).map(s=>'<div class="saved-note"><span class="task-icon">'+icon('notes')+'</span><div class="saved-note-info"><h3>'+esc(s.title)+'</h3><p class="note-preview">'+esc(state['sermonNote-'+s.id])+'</p></div>'+roundupButton('Open notes','roundup-notes',roundupRoute(s.id))+'</div>').join('')}
function newSavedList(){const missing=state.roundupSaved.filter(id=>!eligibleCatalog().some(s=>s.id===id)).map(id=>'<div class="saved-row"><span class="task-icon">'+icon('word')+'</span><div class="grow"><strong>Sermon · '+esc(id)+'</strong><p class="metadata">Original content not loaded</p></div>'+(validRoundupId(id)?external('View roundup',churchOrigin+'/roundups/'+id+'/','secondary'):'')+button('Remove','remove-archived-sermon','secondary','data-id="'+esc(id)+'"')+'</div>').join('');return missing+eligibleCatalog().filter(s=>state.roundupSaved.includes(s.id)).map(s=>'<div class="saved-row"><img src="'+esc(sermonPoster(s))+'" alt=""><div class="grow"><strong>'+esc(s.title)+'</strong><p>'+esc(s.speaker)+'</p></div>'+go('Open sermon',roundupRoute(s.id),'secondary')+'</div>').join('')}

function quickAction(label,target,graphic){return '<a class="quick-action" href="#'+target+'" data-go="'+target+'"><span class="quick-icon">'+icon(graphic)+'</span><span>'+label+'</span></a>'}
function recentMedia(){return '<section class="section home-media">'+sectionTitle('Recent media',go('View feed','media','link'))+'<div class="media-shelf">'+feedItems.slice(0,5).map(i=>'<button class="media-tile" data-action="feed-open" data-id="'+esc(i.id)+'"><span class="media-tile-image"><img loading="lazy" src="'+esc(i.poster)+'" alt=""><span class="media-type-icon" aria-hidden="true">'+icon(i.type==='video'?'media':i.type==='carousel'?'notes':'word')+'</span></span><strong>'+esc(i.title)+'</strong><span class="metadata">'+feedKinds[i.type]+'</span></button>').join('')+'</div></section>'}
function home(){return '<div class="home-top account-home-top"><div><h1>Welcome to Calvary</h1><p>Connect with your church throughout the week.</p></div>'+accountAccessActions(!!accountModel.user)+'</div>'+betaNotice()+hopeBanner()+(fastModule?.banner()||'')+'<div class="quick-actions" aria-label="Quick actions">'+quickAction('Give','give','give')+quickAction('21-day fast','devotional','word')+quickAction('My notes','my-notes','notes')+quickAction('Messages','community','community')+'</div><section class="section home-columns"><div class="home-featured">'+sectionTitle('Latest sermon',go('All sermons','word','link'))+featured()+'</div><div class="home-weekly">'+sectionTitle('Weekly meetings',go('All meetings','connect','link'))+'<p class="section-intro">Regular times · UK time</p>'+meetingsList()+'<div class="midweek-prep"><h3>Prepare for the midweek meetings</h3><div class="actions">'+go('Wednesday prayer','prayer','secondary')+go('Friday Bible study','bible-study','secondary')+'</div></div></div></section>'+communityHome()+recentMedia()+emailUpdatesCard()+'<div class="account-legal home-legal"><a href="/privacy/">Privacy notice</a><span aria-hidden="true">·</span><a href="/terms/">Terms of use</a></div>'}
function word(){
 return heading('The Word','Watch sermons, read sermon notes and prepare for Friday’s Application of the Word.')+
 '<div class="word-tools"><label class="word-search-label" for="sermon-search">Search sermons</label><div class="word-search-wrap"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input class="field" id="sermon-search" type="search" aria-label="Search sermons" placeholder="Title, speaker or Scripture" value="'+esc(search)+'"></div>'+
 '<label class="word-theme-label" for="sermon-theme">Browse by theme</label><div class="word-select-wrap"><select class="field" id="sermon-theme"><option value="all">All themes</option>'+sermonCollections.map(c=>'<option value="'+esc(c.id)+'" '+(wordTheme===c.id?'selected':'')+'>'+esc(c.label)+'</option>').join('')+'</select></div></div>'+
 '<div class="content-sync"><span id="content-sync-status" aria-live="polite">'+esc(contentStatus)+'</span><button class="btn link" data-action="refresh-content">'+icon('refresh')+' Refresh</button></div>'+
 '<div id="search-results" class="word-results">'+sermonSearchResults()+'</div><section class="section">'+sectionTitle('Study and prayer')+'<div class="card task-list">'+task('Friday Bible study','Prepare your questions for Application of the Word.','bible-study','word')+task('Wednesday Prayer Meeting','Read the Scripture and prepare for prayer.','prayer','connect')+task('21-day fast','4–24 January. Daily word, study and prayer.','devotional','word')+task('My notes','Read your saved notes.','my-notes','notes')+'</div></section>'
}
function sermonCard(){return '<article class="card sermon-card"><a data-go="sermon" href="#sermon"><img src="assets/sermon.webp" alt="Original sermon thumbnail"></a><div class="content"><p class="metadata">'+sermon.date+' · '+sermon.scripture+'</p><h2>'+sermon.title+'</h2><p>'+sermon.speaker+'</p><div class="actions">'+go('Watch sermon','sermon')+button('Read sermon notes','study','secondary')+button(saveLabel(),'save-sermon','secondary')+'</div></div></article>'}
function sermonPage(){return back('Back to The Word','word')+'<div class="detail-layout"><div>'+heading(sermon.title,sermon.speaker+' · '+sermon.date+' · '+sermon.scripture)+'<div class="sermon-toolbar" aria-label="Sermon actions">'+button(saveLabel(),'save-sermon','secondary')+button('Copy sermon link','share','secondary')+'</div>'+'<div class="tabbar" aria-label="Sermon sections">'+['watch','study','notes'].map(t=>'<button class="'+(tab===t?'active':'')+'" aria-pressed="'+(tab===t)+'" data-action="tab" data-id="'+t+'">'+icon({watch:'play',study:'word',notes:'notes'}[t])+'<span>'+({watch:'Watch',study:'Sermon notes',notes:'My notes'}[t])+'</span>'+'</button>').join('')+'</div>'+sermonTab()+'</div><aside class="card side-card"><h2>Use the sermon during the week</h2>'+go('Prepare for Wednesday prayer','prayer','secondary')+go('Prepare for Friday Bible study','bible-study','secondary')+'</aside></div>'}
function sermonTab(){
 if(tab==='watch')return sermonPlayer(sermon,'assets/sermon.webp','ZAlHzvj_1u8','Pastor Shade explored hope and devotion through the lives of Simeon and Anna.');
 if(tab==='study')return '<section class="card"><h2>Sermon notes</h2><p class="note-help">Summary based on the 13 December sermon roundup. Not a transcript.</p><div class="callout scripture"><strong>Read in your Bible</strong><p>'+sermon.scripture+'</p></div><div class="study-list">'+teaching.map(([h,p])=>'<div class="study-item"><h3>'+h+'</h3><p>'+p+'</p></div>').join('')+'</div><div class="actions">'+button('Write my notes','study-notes')+go('Friday Bible study questions','bible-study','secondary')+'</div>'+studyDone(sermon.id)+'<p class="note-help" style="margin-top:14px"><a class="text-link" href="https://calvaryhephzibah.co.uk/roundups/13-dec-2026/" target="_blank" rel="noopener noreferrer">View the original sermon roundup</a></p></section>';
 return noteEditor('My sermon notes','note','What stood out to you?','Write your thoughts or a Scripture to revisit.');
}
function studyDone(id){return '<div class="study-completion">'+button(state.studyCompleted.includes(id)?'✓ Study completed · Undo':'Mark study as complete','study-complete','secondary','data-id="'+esc(id)+'" aria-pressed="'+state.studyCompleted.includes(id)+'"')+'</div>'}
function studyProgressCard(){return '<section class="card study-progress"><h2>My study progress</h2><p>'+state.studyCompleted.length+' sermon '+(state.studyCompleted.length===1?'study':'studies')+' completed</p>'+go('Continue studying','word','secondary')+'</section>'}
function noteEditor(title,key,label,placeholder,extra=''){const value=state[key]||'';return '<section class="card note-editor"><h2>'+title+'</h2><label for="'+key+'" class="form-label">'+label+'</label><textarea class="field" id="'+key+'" data-note="'+key+'" maxlength="20000" placeholder="'+esc(placeholder)+'">'+esc(value)+'</textarea><div class="status-line" id="'+key+'-status" aria-live="polite" data-note-status>'+esc(accountModel.user?syncText():(value?'Saved on this device.':'Your notes are saved as you type.'))+'</div><div class="actions">'+button('Save notes','save-note','primary','data-id="'+key+'"')+button('Copy notes','copy-note','secondary','data-id="'+key+'"')+(accountModel.user?button('Review changes','sync-conflicts','secondary','data-note-sync-action '+(!personalStatus.conflicts.length?'hidden':'')):'')+'</div><p class="note-help">'+(accountModel.privacy?.sync?'Test notes are saved in your Connect account and cached on this device. Use sample notes only. Do not enter confidential or personal information. Avoid shared devices.':'Test notes are saved in this browser. Guest notes do not transfer when you sign in. Use sample notes only; do not enter confidential or personal information.')+'</p>'+extra+'</section>'}
function connect(){return heading('Our weekly meetings','Join Calvary in Manchester or online. The regular times below are UK time; special dates may differ.')+meetingsList()+'<section class="section">'+sectionTitle('Prepare for our midweek meetings')+'<div class="card task-list">'+task('Wednesday Prayer Meeting','Read the Sunday Scripture and prepare your prayer notes.','prayer','connect')+task('Friday Application of the Word','Read the sermon notes and prepare questions for Bible study.','bible-study','word')+'</div></section><section class="section"><div class="card side-card"><h2>Need prayer?</h2><p>Confidential prayer requests are not available in Connect yet. Contact the church directly for pastoral support.</p>'+external('Visit the Calvary website','https://calvaryhephzibah.co.uk/','secondary')+'</div></section><details class="card grouped-details section"><summary>Ways to get involved</summary><p class="note-help">These preferences are saved on this device only. They do not register you or send a message to the church.</p><div class="interest-grid">'+['Prayer and worship','Bible study','Serving online','Local community','Sharing the Word','Spiritual growth and development'].map(v=>'<button class="interest-option '+(state.interests.includes(v)?'selected':'')+'" aria-pressed="'+state.interests.includes(v)+'" data-action="interest" data-id="'+esc(v)+'"><span class="check">'+(state.interests.includes(v)?'✓':'')+'</span><strong>'+v+'</strong></button>').join('')+'</div></details>'}
function meetingPage(id){const e=events.find(x=>x.id===id);const latest=latestInfo(),latestR=latestTarget();let prep='';if(id==='sun'){prep='<section class="section">'+sectionTitle('Latest Sunday sermon')+featured()+'</section><section class="section">'+sectionTitle('After Sunday')+'<div class="card task-list">'+task('Prepare for Wednesday prayer','Read the Sunday message and prepare for prayer.','prayer','connect')+task('Prepare for Friday Bible study','Read the sermon notes and prepare your questions.','bible-study','word')+'</div></section>'}else if(id==='wed'){prep='<section class="section"><div class="card side-card"><h2>Prepare for Wednesday prayer</h2><p>Suggested preparation based on the latest Sunday sermon, not an announced prayer programme.</p><div class="callout"><strong>'+esc(latest.scripture?'Read '+latest.scripture:latest.title)+'</strong><p>'+esc(houseText(latest.summary)||'Consider how the message applies to your life this week.')+'</p></div>'+roundupButton('Read the sermon notes','roundup-study',latestR)+'<p>What would you like to bring before GOD in prayer?</p></div></section><section class="section">'+'<div class="card side-card"><h2>Prepare for prayer</h2><p>Use the Scripture and message above to prepare. Please keep personal prayer details offline during the beta.</p></div>'+'</section><section class="section"><div class="card side-card"><h2>Friday Bible study</h2><p>Continue studying the Word on Friday.</p>'+go('Prepare for Friday','bible-study','secondary')+'</div></section>'}else{prep='<section class="section"><div class="card side-card"><h2>Prepare for Friday Bible study</h2><p>Application of the Word is a time to study Scripture together and put Sunday’s teaching into practice.</p><div class="callout"><strong>Latest Sunday sermon</strong><p>'+esc(latest.title)+'</p><p>'+sermonMeta(latest)+'</p></div>'+roundupButton('Read the sermon notes','roundup-study',latestR)+go('Watch the sermon',latestR,'secondary')+'<h3>Suggested questions for discussion</h3><p class="note-help">Sample questions based on the featured sermon; not an approved Friday lesson plan.</p><ol class="question-list">'+(latestR==='sermon'?discussion:['What stood out to you from Sunday’s message?','What Scripture or point would you like to discuss?','How could you apply what you heard this week?']).map(q=>'<li>'+q+'</li>').join('')+'</ol></div></section><section class="section">'+noteEditor('My Bible study notes','studyNote','What questions or thoughts would you like to bring?','Write your questions for Friday.','<p class="note-help">Use “Copy notes” if you want to share your own notes during the meeting.</p>')+'</section>'}
return back('Back to Meetings','connect')+heading(e.title,e.detail)+'<section class="card meeting-detail"><div><p class="meeting-detail-time">'+e.day+', '+e.time+'</p><p>'+e.setting+' · UK time</p>'+(e.location?'<p>'+e.location+'</p>':'')+'</div>'+button(state.events.includes(e.id)?'Remove from my plan':'Add to my weekly plan','save-event','secondary','data-id="'+e.id+'"')+'<div class="callout"><strong>Joining online</strong><p>Use the church’s usual invitation or contact the church for the online meeting link. Connect does not send meeting reminders yet.</p></div></section>'+prep}
function grow(){return heading('Study resources','Read and reflect on the Word throughout the week.')+'<div class="card task-list">'+task('Latest Sunday sermon','Watch or read the notes.',latestTarget(),'word')+task('Wednesday Prayer Meeting','Prepare for prayer.','prayer','connect')+task('Friday Application of the Word','Prepare for Bible study.','bible-study','word')+task('21-day devotional','Programme details to be confirmed.','devotional','notes')+'</div>'}
function devotional(){if(fastModule)return fastModule.view(route);return heading('21-day devotional','The dates and content for the 2027 devotional have not yet been confirmed.')+'<section class="card side-card"><h2>Study the Word this week</h2><p>While we wait for confirmed details, revisit the Sunday sermon and prepare for our regular prayer and Bible study meetings.</p>'+go('Read sermon notes','word','primary')+go('View weekly meetings','connect','secondary')+'</section>'}
function emailUpdatesCard(){const target=accountModel.user?'account':'signup';return '<section class="section"><a class="card email-updates-card" href="#'+target+'" data-go="'+target+'"><span class="task-icon">'+icon('email')+'</span><div class="email-updates-copy"><h2>Stay connected</h2><p>Weekly sermon links, devotionals and church news.</p></div><span class="email-chevron" aria-hidden="true">›</span></a></section>'}
function emailUpdates(){return heading('Stay connected','Receive sermon links, devotionals and church news.')+'<section class="card side-card"><p>Manage your email updates in your Connect account.</p>'+go(accountModel.user?'My account':'Create account',accountModel.user?'account':'signup','primary')+'</section>'}
function emailChoiceNotice(){return '<p>Receive sermons, devotionals and church news by email. We’ll use your sign-in email. This may indicate a connection with a Christian church. You can stop emails at any time.</p>'}
function newsletterPanel(a){
 const n=a.newsletter||{state:'unknown',available:false},disabled=a.busy?'disabled':'';
 if(!a.newsletterEnabled)return '';
 if(!n.available)return '<section class="privacy-panel"><h2>Email updates</h2><p role="status">Email preferences are not available right now.</p>'+button('Check again','newsletter-refresh','secondary',disabled)+'<p class="note-help">You can unsubscribe using the link in any email or <a href="mailto:calvaryhfgc@gmail.com">contact Calvary</a>.</p></section>';
 const messages={on:'Email updates are on.',off:'Email updates are off for this account.',not_set:'Choose whether to receive email updates.',suppressed:'Email updates are paused. Contact Calvary if you would like help.',pending:'Your preference is being checked.',failed:'We could not confirm your last preference. Try again or contact Calvary.',unknown:'We cannot confirm your email settings right now.'};
 const pending=n.state==='pending',uncertain=['failed','unknown'].includes(n.state);
 const canStart=!pending&&!['on','suppressed'].includes(n.state);
 const canStop=!pending&&['on','suppressed','failed','unknown','off','not_set'].includes(n.state);
 return '<section class="privacy-panel"><h2>Email updates</h2><p role="status">'+esc(messages[n.state]||messages.unknown)+'</p>'+emailChoiceNotice()+(canStart?button('Receive email updates','newsletter-on','primary',disabled):'')+(canStop?button(n.state==='off'||n.state==='not_set'?'Stop existing email updates':'Stop email updates','newsletter-off','secondary',disabled):'')+(pending||uncertain?button('Check again','newsletter-refresh','secondary',disabled):'')+'<p class="note-help">You can also unsubscribe using the link in any email, or <a href="mailto:calvaryhfgc@gmail.com">contact Calvary</a>.</p></section>';
}
const GIVING_URL='https://calvaryhephzibah.co.uk/give/';
function give(){return heading('Give to Calvary','Support the work of the church through voluntary giving.')+'<section class="card giving-entry"><div class="giving-entry-brand"><img src="assets/calvary-logo.png" alt="Calvary Hephzibah" width="66" height="66"><div><h2>Online giving</h2><p class="metadata">Calvary’s official giving page</p></div></div><div class="giving-feature"><span class="task-icon">'+icon('give')+'</span><div><h3>One-off or monthly gifts</h3><p>Choose the amount and how often you want to give.</p></div></div><div class="giving-feature"><span class="task-icon">'+icon('word')+'</span><div><h3>Choose a fund</h3><p>General Offering, Tithe, Building Fund, Missions &amp; Outreach or where most needed.</p></div></div><div class="giving-feature"><span class="task-icon">'+icon('notes')+'</span><div><h3>Gift Aid</h3><p>Review the Gift Aid option on the giving page if you are eligible.</p></div></div>'+external('Continue to secure giving',GIVING_URL,'primary')+'<p class="note-help giving-safety">Opens Calvary’s existing giving page separately. When you choose to make a gift, payment is handled by Stripe on its secure checkout. This is real giving, not a preview payment.</p><p class="giving-charity metadata">Global Harvest International · Registered charity 1135709</p></section>'}
function savedNote(title,key,target,action){const val=state[key];return '<div class="saved-note"><span class="task-icon">'+icon('notes')+'</span><div class="saved-note-info"><h3>'+title+'</h3>'+(val?'<p class="note-preview">'+esc(val)+'</p>':'<p class="metadata">No notes yet</p>')+'</div>'+(action?button('Open notes',action,'secondary'):go('Open notes',target,'secondary'))+'</div>'}
function accountAccessActions(signed){return signed?go('My account','account','secondary'):'<div class="account-access-actions" aria-label="Account options">'+go('Sign in','account','secondary')+go('Create account','signup','primary')+'</div>'}
function accountEntry(){const signed=!!accountModel.user,name=accountModel.profile?.display_name||'';return '<section class="card account-entry"><span class="account-entry-icon">'+icon('me')+'</span><div class="account-entry-copy"><h2>'+esc(signed?(name||'My account'):'Your Connect account')+'</h2><p>'+esc(signed?'Manage your account and preferences.':'Save notes, sermons and progress on your devices.')+'</p></div>'+(signed?go('Manage','account','secondary'):accountAccessActions(false))+'</section>'}
function accountBrand(){return '<div class="account-brand"><div class="connect-lockup" aria-label="Calvary Connect"><span class="connect-wordmark"><span>C</span><span class="connect-o"><img src="assets/calvary-logo.png" alt=""></span><span>NNECT</span></span><span class="connect-byline">CALVARY HEPHZIBAH</span></div></div>'}
function accountProvider(provider,label,mark){const enabled=!!accountService?.enabled(provider),busy=accountModel.busy;return '<button type="button" class="account-provider '+provider+'" data-action="account-'+provider+'" '+(!enabled||busy?'disabled':'')+'><span class="provider-mark" aria-hidden="true">'+mark+'</span><span>'+label+'</span></button>'}
function privacyLinks(){return '<div class="account-legal"><a href="/privacy/">Privacy notice</a><span aria-hidden="true">·</span><a href="/terms/">Terms of use</a></div>'}
function privacyControls(a){
 const disabled=a.busy?'disabled':'';
 if(a.privacy?.deletion)return '<div class="privacy-panel"><h2>Account deletion requested</h2><p>Your request has been recorded for the church team. Cloud access is disabled. This does not mean that all copies have already been deleted. Please also <a href="mailto:calvaryhfgc@gmail.com?subject=Connect%20account%20deletion%20request">email Calvary</a> from your sign-in email address to alert the church team. No email is sent automatically.</p></div>';
 if(!a.privacy)return '<div class="privacy-panel"><h2>Privacy settings unavailable</h2><p>Your cloud notes are paused. Sign out and back in to check your settings.</p></div>'+button('Request account deletion','privacy-delete','secondary',disabled);
 if(!a.privacy.accepted)return '<form id="account-consent-form" class="privacy-panel"><h2>Finish setting up your account</h2><p>By choosing an option below, you agree to our <a href="/terms/">Terms of use</a>. Read our <a href="/privacy/">Privacy notice</a> to learn how we use your information.</p>'+(a.newsletterEnabled&&a.newsletter?.available?emailChoiceNotice()+'<button class="btn secondary" type="submit" name="choice" value="account_only" '+disabled+'>Create account only</button><button class="btn primary" type="submit" name="choice" value="subscribe" '+disabled+'>Create account &amp; receive updates</button>':a.newsletterEnabled&&a.newsletter?.state==='checking'?'<p role="status">Checking email preferences…</p>':'<button class="btn primary" name="choice" value="account_only" type="submit" '+disabled+'>Continue</button>')+'</form>'+button('Request account deletion','privacy-delete','secondary',disabled);
 const sync=a.privacy.sync;
 return '<section class="privacy-panel"><h2>Save across devices</h2><p>'+ (sync?'Cloud sync is on for your notes, saved sermons, likes, progress and preferences.':'Cloud sync is optional. It is off until you choose to turn it on.')+'</p>'+(sync?button('Turn off cloud sync','privacy-sync-off','secondary',disabled):a.privacy.withdrawn?'<p role="status">Cloud data removal is pending. Please <a href="mailto:calvaryhfgc@gmail.com?subject=Connect%20cloud%20data%20removal">email Calvary</a> from your sign-in email address to alert the team. No email is sent automatically.</p>':'<form id="sync-consent-form" class="privacy-panel-inner"><label class="privacy-choice"><input type="checkbox" name="consent" required> <span>I explicitly consent to Calvary storing and synchronising my notes, saved items and study activity, which may reveal my religious beliefs, in my Connect account.</span></label><p class="note-help">Guest notes remain on this device and are not transferred.</p><button class="btn primary" type="submit" '+disabled+'>Turn on cloud sync</button></form>')+'</section>'+newsletterPanel(a)+'<section class="privacy-panel"><h2>Account and data</h2><p>Request deletion of your account and cloud study data, or <a href="mailto:calvaryhfgc@gmail.com">email Calvary</a> about your information.</p>'+button('Request account deletion','privacy-delete','secondary',disabled)+privacyLinks()+'</section>';
}
function accountPage(){
 const a=accountModel,signup=route==='signup',intent=signup?'signup':'signin',matchingStep=(a.intent||'signin')===intent,notice=a.message?'<p class="account-message" role="status">'+esc(a.message)+'</p>':'';
 const google='<svg width="21" height="21" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285f4" d="M43.6 24.5c0-1.4-.1-2.7-.4-4H24v7.6h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.9-3.6 6.1-8.8 6.1-14.8z"/><path fill="#34a853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.6-5c-1.8 1.2-4.2 2-6.9 2-5.3 0-9.7-3.6-11.3-8.4H5.9v5.1A20.4 20.4 0 0 0 24 44z"/><path fill="#fbbc05" d="M12.7 27.8a12 12 0 0 1 0-7.6v-5.1H5.9a20 20 0 0 0 0 17.8l6.8-5.1z"/><path fill="#ea4335" d="M24 11.8c3 0 5.6 1 7.7 3l5.8-5.8A19.4 19.4 0 0 0 24 4 20.4 20.4 0 0 0 5.9 15.1l6.8 5.1A11.9 11.9 0 0 1 24 11.8z"/></svg>';
 const apple='<svg viewBox="0 0 24 24" width="23" height="23" fill="currentColor" aria-hidden="true"><path d="M17.1 12.5c0-2 1.7-3 1.8-3.1-1-1.4-2.5-1.6-3.1-1.6-1.3-.1-2.5.8-3.2.8s-1.7-.8-2.8-.7C8.4 7.9 7 8.7 6.2 10c-1.6 2.7-.4 6.8 1.1 9 .7 1 1.5 2 2.6 1.9 1.1 0 1.5-.7 2.9-.7 1.3 0 1.7.7 2.8.7 1.2 0 1.8-.9 2.5-1.9.8-1.1 1.1-2.2 1.2-2.3-.1 0-2.2-.8-2.2-4.2ZM15 6.4c.6-.8 1-1.8.9-2.8-.9.1-2 .6-2.7 1.4-.6.7-1.1 1.7-.9 2.7 1 .1 2-.5 2.7-1.3Z"/></svg>';
 let inner='';
 if(a.phase==='checking')inner='<h1>Checking your sign-in</h1><p class="account-description" role="status">One moment…</p>';
 else if(a.user){
   const profile=a.privacy?.accepted&&!a.privacy?.deletion?'<form id="account-name-form" class="account-form"><label for="account-name">Display name</label><input class="field" id="account-name" name="name" maxlength="80" autocomplete="name" value="'+esc(a.profile?.display_name||'')+'" placeholder="Your name"><button class="btn primary" type="submit" '+(a.busy||a.profileError||!a.profile?'disabled':'')+'>Save name</button></form>':'';
   inner='<div class="account-avatar">'+icon('me')+'</div><h1>My account</h1><p class="account-email">'+esc(a.user.email||'Signed in')+'</p>'+notice+profile+privacyControls(a)+button('Sign out','account-signout','secondary',a.busy?'disabled':'')+privacyLinks();
 }else if(matchingStep&&a.step==='email'){
   inner='<h1>'+(signup?'Create an account with email':'Sign in with email')+'</h1><p class="account-description">We’ll email you a six-digit code. No password needed.</p><p class="note-help">For this private test, only authorised church project-team email addresses can receive a code.</p><form id="account-email-form" class="account-form"><label for="account-email">Email address</label><input class="field" id="account-email" name="email" type="email" autocomplete="email" required maxlength="254" value="'+esc(a.email||'')+'" placeholder="you@example.com"><button class="btn primary" type="submit" '+(a.busy?'disabled':'')+'>'+(a.busy?'Sending…':'Send code')+'</button></form>'+notice+button('Other sign-in options','account-methods','secondary',a.busy?'disabled':'');
 }else if(matchingStep&&a.step==='code'){
   inner='<h1>Check your email</h1><p class="account-description">Enter the code sent to <strong>'+esc(a.email)+'</strong>.</p><form id="account-code-form" class="account-form"><label for="account-code">Verification code</label><input class="field code-input" id="account-code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="000000" required><button class="btn primary" type="submit" '+(a.busy?'disabled':'')+'>'+(a.busy?'Checking…':'Verify code')+'</button></form>'+notice+button('Send another code','account-resend','secondary',a.busy?'disabled':'')+button('Use a different email','account-methods','link',a.busy?'disabled':'');
 }else{
   inner='<h1>'+(signup?'Create your Connect account':'Sign in to Calvary Connect')+'</h1><p class="account-description">'+(signup?'Join Calvary Connect to follow the Word throughout the week, save notes and receive church updates if you choose.':'Welcome back. Pick up where you left off.')+'</p><div class="account-providers">'+accountProvider('google','Continue with Google',google)+'</div><p class="note-help">Google shares your name, email and account identity to sign you in.</p>'+privacyLinks()+''+notice+(betaAuthErrorShown?'<p class="account-message" role="status">Sign-in was not completed. Check that your Google account is on the test list and try again.</p>':'')+(!a.configured?'<p class="account-setup" role="status">Account setup is in progress. Sign-in will become available once the church’s new account system is connected.</p>':'<p class="note-help">Google sign-in is available to approved test accounts only. Email and Apple sign-in are not enabled yet.</p>')+'<div class="account-switch"><p>'+(signup?'Already have an account?':'New to Calvary Connect?')+'</p>'+go(signup?'Sign in':'Create account',signup?'account':'signup','secondary')+'</div><div class="account-rule"></div>'+go('Continue as a guest','home','link')+'<p class="note-help">Watch sermons, read notes, see meetings and give without an account.</p>'+go('About this beta','beta-info','link');
 }
 return '<div class="account-screen">'+accountBrand()+'<section class="account-panel card">'+inner+'</section></div>';
}

function myNotes(){const existing=[['Sermon notes','note',null,'study-notes'],['Friday Bible study notes','studyNote','bible-study'],['29 November sermon notes','novNote',null,'nov-notes']].filter(([,key])=>Boolean(state[key]));const list=existing.map(args=>savedNote(...args)).join('')+newNotesList();return heading('My notes','Your personal notes from sermons and Bible study.')+'<section class="card saved-list">'+(list||'<div class="ux-empty">'+icon('notes')+'<h2>No notes yet</h2><p>Open a sermon and choose My notes to start writing.</p>'+go('Find a sermon','word','primary')+'</div>')+'</section><section class="section">'+sectionTitle('Study this week')+'<div class="card task-list">'+task('Latest sermon','Read the message and write your own notes.',latestTarget(),'word')+task('Friday Bible study','Prepare your questions and notes.','bible-study','notes')+'</div></section>'}
function mySaved(){return heading('Saved sermons','Find the messages you want to watch again.')+'<section class="card saved-list">'+(state.saved?'<div class="saved-row"><img src="assets/sermon.webp" alt=""><div class="grow"><strong>'+sermon.title+'</strong><p>'+sermon.speaker+'</p></div>'+go('Open sermon','sermon','secondary')+'</div>':'')+(state.novSaved?'<div class="saved-row"><img src="assets/feed/sermon-nov.webp" alt=""><div class="grow"><strong>'+novSermon.title+'</strong><p>'+novSermon.speaker+'</p></div>'+go('Open sermon','sermon-nov','secondary')+'</div>':'')+newSavedList()+(!state.saved&&!state.novSaved&&!state.roundupSaved.length?'<p class="empty">No saved sermons yet.</p>'+go('Find a sermon','word','secondary'):'')+'</section>'}
function myPlan(){return heading('My weekly plan','Meetings you have added to your plan.')+'<section class="card saved-list">'+(state.events.length?events.filter(e=>state.events.includes(e.id)).map(e=>'<div class="saved-row"><div class="grow"><strong>'+e.title+'</strong><p>'+e.day+' · '+e.time+'</p></div>'+go('Details',e.route,'secondary')+'</div>').join(''):'<p class="empty">No meetings added yet.</p>'+go('See weekly meetings','connect','secondary'))+'</section>'}
function myLiked(){return heading('Liked media','Return to your favourite clips, posts and carousels.')+likedMediaSection()}
function me(){const notesCount=Object.keys(state).filter(k=>(['note','studyNote','novNote'].includes(k)||k.startsWith('sermonNote-'))&&state[k]).length,savedCount=Number(!!state.saved)+Number(!!state.novSaved)+state.roundupSaved.length;return heading('My Church','Your notes, saved sermons and weekly plan.')+accountEntry()+'<section class="section">'+sectionTitle('My library')+'<div class="card task-list personal-library">'+task('My notes',notesCount?notesCount+' saved '+(notesCount===1?'note':'notes'):'Write and revisit your notes','my-notes','notes')+task('Saved sermons',savedCount?savedCount+' saved '+(savedCount===1?'sermon':'sermons'):'Keep messages to watch again','my-saved','bookmark')+task('Liked media',state.feedLiked.length?state.feedLiked.length+' liked posts':'Find posts you have liked','my-liked','give')+task('My weekly plan',state.events.length?state.events.length+' meetings added':'Keep track of your meetings','my-plan','connect')+'</div></section>'+studyProgressCard()+'<div id="personal-sync-panel">'+syncPanel()+'</div>'+'<section class="section">'+sectionTitle('More')+'<div class="card task-list">'+task('Messages','Church notices and conversations.','community','community')+task('Email updates','Manage your Calvary emails.','email-updates','email')+task('About this beta','What is available and how test data is used.','beta-info','info')+'</div></section><details class="card grouped-details section"><summary>My interests and device settings</summary><h3>My interests</h3>'+(state.interests.length?'<ul>'+state.interests.map(i=>'<li>'+esc(i)+'</li>').join('')+'</ul>':'<p>No interests selected.</p>')+go('Manage interests','connect','secondary')+(!accountModel.user?'<div class="thin-rule"></div>'+button('Clear local test data','reset','subtle')+'<p class="note-help">Removes this device’s local guest notes and selections.</p>':'<p class="note-help">Only use sample notes and test data during the beta.</p>')+'</details>'}
const exampleAnnouncements=[
 {id:'example-weekly-meetings',title:'Our regular weekly meetings',body:'Sunday worship is at 10:30am. Our Wednesday Prayer Meeting and Friday Application of the Word are at 7:30pm. All times are UK time.',audience:'Everyone',created:'Example announcement',example:true,link:'connect',linkLabel:'View meeting details'},
 {id:'example-hope',title:'Hope: the word for 2027',body:'On 13 December, Pastor Shade shared the word for Calvary for 2027: hope. You can read the sermon notes and revisit the teaching throughout the week.',audience:'Everyone',created:'Example announcement',example:true,link:'sermon',linkLabel:'Read the sermon notes'}
];
const exampleChat=[
 {id:'example-chat-1',author:'Example member',body:'Looking forward to Friday’s Application of the Word.',time:'Example conversation',amen:0,example:true},
 {id:'example-chat-2',author:'Example member',body:'Thank GOD for HIS Word.',time:'Example conversation',amen:0,example:true}
];
const audiences=['Everyone','Sunday worship community','Wednesday Prayer Meeting','Friday Application of the Word'];
const channels={app:'In-app announcement',push:'Phone notification',email:'Email (GHL)'};
function allAnnouncements(){return [...state.announcements,...exampleAnnouncements]}
function allChat(){return [...exampleChat,...state.chat]}
function unreadCount(){return allAnnouncements().filter(a=>!state.announcementRead.includes(a.id)).length}
function updateUnread(){}
function communityHome(){return '<section class="community-home" aria-label="Stay connected"><a class="home-update" href="#community" data-go="community"><span class="task-icon">'+icon('community')+'</span><div><h2>Messages</h2><p>Church notices and conversations.</p></div></a><a class="home-update" href="#social" data-go="social"><span class="task-icon">'+icon('social')+'</span><div><h2>Follow Calvary</h2><p>Find our official social channels.</p></div></a></section>'}
function community(){if(messageModule)return messageModule.view('community');return heading('Messages','Messages and announcements are not live in this beta.')+'<section class="card task-list">'+task('Church announcements','Not available yet.','announcements','bell')+task('Church chat','Not available yet.','chat','community')+task('Notifications','Not available yet.','notifications','bell')+'</section><section class="section"><div class="card side-card"><h2>Stay connected</h2><p>Join our regular weekly meetings and follow Calvary’s official social media accounts.</p>'+go('Weekly meetings','connect','primary')+go('Calvary on social media','social','secondary')+'</div></section>'}
function announcementCard(a){const unread=!state.announcementRead.includes(a.id);return '<article class="notice-message"><div class="notice-bubble"><div class="announcement-meta"><strong>Calvary Notice Board'+(a.example?' (example)':' · leader preview')+'</strong>'+(unread?'<span class="count-badge">Unread</span>':'')+'</div><h3>'+esc(a.title)+'</h3><p class="preserve">'+esc(a.body)+'</p><p class="message-time">'+esc(a.example?'Example announcement':new Date(a.created).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}))+'</p><div class="actions">'+(a.link?(a.link==='sermon'?button(a.linkLabel,'study','secondary'):go(a.linkLabel,a.link,'secondary')):'')+(unread?button('Mark as read','read-announcement','secondary','data-id="'+esc(a.id)+'"'):'')+'</div></div></article>'}
function announcements(){const count=unreadCount();return '<div class="conversation-page"><div class="conversation-toolbar"><p class="metadata" role="status">'+(count?count+' unread announcement'+(count===1?'':'s'):'All announcements read')+'</p>'+(count?button('Mark all as read','read-all','secondary'):'')+'</div><section class="message-surface notice-thread" id="notice-thread">'+allAnnouncements().slice().reverse().map(announcementCard).join('')+'</section><div class="conversation-bottom"><p class="note-help">Members can read and follow links. The leader composer is separate.</p>'+go('New broadcast (leader preview)','broadcast','secondary')+'</div></div>'}
function chatCard(m){const mine=m.author==='You (preview)',selected=state.amenIds.includes(m.id),n=(m.amen||0)+(selected?1:0);const target=m.reply?allChat().find(x=>x.id===m.reply):null;return '<article class="message-row '+(mine?'mine':'')+'"><div class="message-bubble"><p class="message-author">'+esc(m.author)+'</p>'+(target?'<div class="chat-reply">Reply to '+esc(target.author)+': '+esc(target.body.slice(0,120))+'</div>':'')+'<p class="chat-body">'+esc(m.body)+'</p><p class="message-time">'+esc(m.example?'Example message':new Date(m.time).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}))+(mine?' · Saved locally':'')+'</p><div class="chat-actions"><button data-action="amen" data-id="'+esc(m.id)+'" aria-pressed="'+selected+'">Amen'+(n?' · '+n:'')+'</button><button data-action="reply" data-id="'+esc(m.id)+'">Reply</button>'+'<button type="button" class="chat-more" data-action="chat-options" data-id="'+esc(m.id)+'" aria-label="More message options" title="More message options" aria-haspopup="dialog"><svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg></button>'+'</div></div></article>'}
function chat(){const replying=replyTo?allChat().find(x=>x.id===replyTo):null;return '<div class="conversation-page"><p class="conversation-banner">Private preview · Messages stay on this device</p><section class="message-surface chat-thread" id="chat-thread">'+allChat().map(chatCard).join('')+'</section><form class="chat-compose message-composer" id="chat-form"><div id="reply-preview" class="reply-preview" '+(!replying?'hidden':'')+'><span>'+esc(replying?'Replying to '+replying.author:'')+'</span>'+button('Cancel reply','cancel-reply','subtle','type="button"')+'</div><div class="composer-row"><label class="visually-hidden" for="chat-message">Write a message</label><textarea id="chat-message" class="field" maxlength="1600" required placeholder="Write a message" rows="1"></textarea><button class="btn primary send-btn" type="submit">Send</button></div><p class="note-help">Please do not enter personal or sensitive information.</p></form></div>'}
function notifications(){const options=[['announcements','Church announcements','Important updates from Calvary.'],['meetings','Meeting reminders','Reminders for Sunday, Wednesday and Friday.'],['chat','Church chat messages','New messages from the church community.']];return back('Back to Messages','community')+heading('Notifications','Choose which updates you would like to receive.')+'<section class="card task-list">'+options.map(([key,label,description])=>'<label class="pref-row" for="pref-'+key+'"><div><strong>'+label+'</strong><p>'+description+'</p></div><input class="pref-check" type="checkbox" id="pref-'+key+'" data-pref="'+key+'" '+(state.notificationPrefs[key]?'checked':'')+'></label>').join('')+'</section><p class="note-help section">'+(accountModel.user?'Your preferences sync to your Connect account.':'Preferences are saved on this device.')+' Notifications are not being sent yet.</p>'}
function broadcast(){const histories=state.broadcasts.length?state.broadcasts.map(b=>'<article class="broadcast-history"><div><h3>'+esc(b.title)+'</h3><p class="metadata">'+esc(b.status==='scheduled'?'Scheduled preview · '+formatSchedule(b.schedule):b.channels.includes('app')?'Published to local preview':'Delivery preview saved')+' · '+esc(b.audience)+'</p><p class="metadata">'+esc(b.channels.map(c=>channels[c]).join(', '))+'</p></div>'+(b.status==='scheduled'?button('Remove draft','delete-broadcast','secondary','data-id="'+esc(b.id)+'"'):'')+'</article>').join(''):'<p class="empty">No announcements created yet.</p>';return back('Back to Messages','community')+heading('New broadcast','Send a church announcement.')+'<div class="callout"><strong>Leader preview only</strong><p>No actual message, email or phone notification will be sent.</p></div><form id="broadcast-form" class="card broadcast-form compact section"><section class="form-group"><label class="form-label" for="broadcast-audience">To</label><select id="broadcast-audience" name="audience" class="field">'+audiences.map(a=>'<option>'+a+'</option>').join('')+'</select><p class="note-help">Recipients are examples, not live mailing lists.</p></section><section class="broadcast-message"><label class="form-label" for="broadcast-title">Title</label><input id="broadcast-title" name="title" class="field" maxlength="100" required placeholder="e.g. Friday Bible study reminder"><label class="form-label" for="broadcast-body">Message</label><textarea id="broadcast-body" name="body" class="field" maxlength="2500" required placeholder="Write your message"></textarea></section><details class="broadcast-options"><summary>Delivery options: phone, email or schedule</summary><fieldset class="form-group"><legend>Delivery method</legend>'+Object.entries(channels).map(([key,label])=>'<label class="choice-row"><input type="checkbox" name="channel" value="'+key+'" '+(key==='app'?'checked':'')+'><span>'+label+'</span></label>').join('')+'<p class="note-help">Only an in-app announcement can appear in this local preview. Phone and GHL email delivery are simulated.</p></fieldset><fieldset class="form-group"><legend>Send now or later</legend><label class="choice-row"><input type="radio" name="delivery-timing" value="now" checked> Send now (preview)</label><label class="choice-row"><input type="radio" name="delivery-timing" value="schedule"> Schedule for later (preview)</label><div id="schedule-time" hidden><label class="form-label" for="broadcast-date">Date and time (your device time)</label><input type="datetime-local" class="field" name="schedule" id="broadcast-date" disabled></div><p class="note-help">Scheduled messages remain drafts in this preview.</p></fieldset></details><p class="note-help">Default: send to the selected recipients in the app now.</p><p class="error" id="broadcast-error" hidden></p><button type="submit" class="btn primary">Review announcement</button></form><section class="section card"><h2>My broadcasts</h2><div class="saved-list">'+histories+'</div></section>'}
function formatSchedule(v){const d=new Date(v);return Number.isNaN(d.valueOf())?'Date not set':d.toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})}
function reviewBroadcast(form){const f=new FormData(form),title=String(f.get('title')||'').trim(),body=String(f.get('body')||'').trim(),audience=String(f.get('audience')||''),selected=f.getAll('channel').filter(c=>channels[c]),timing=String(f.get('delivery-timing')||'now'),schedule=String(f.get('schedule')||'');let err='';if(!title||!body)err='Enter a title and message.';else if(!audiences.includes(audience))err='Choose an audience.';else if(!selected.length)err='Choose at least one way to send the announcement.';else if(timing==='schedule'&&(!schedule||!Number.isFinite(new Date(schedule).valueOf())||new Date(schedule)<=new Date()))err='Choose a future date and time.';const error=document.getElementById('broadcast-error');if(err){error.textContent=err;error.hidden=false;const options=form.querySelector('.broadcast-options');if(options)options.open=true;return}error.hidden=true;pendingBroadcast={id:'broadcast-'+Date.now(),title,body,audience,channels:selected,status:timing==='schedule'?'scheduled':'published',schedule,created:new Date().toISOString()};openModal('Review announcement','<h3>'+esc(title)+'</h3><p class="preserve">'+esc(body)+'</p><div class="callout"><p><strong>Send to:</strong> '+esc(audience)+'</p><p><strong>Send by:</strong> '+esc(selected.map(c=>channels[c]).join(', '))+'</p><p><strong>When:</strong> '+esc(timing==='schedule'?formatSchedule(schedule):'Now (preview)')+'</p></div><p class="note-help">No real messages, emails or phone notifications will be sent.</p>'+button(timing==='schedule'?'Save scheduled draft':'Send preview broadcast','confirm-broadcast')+button('Back to editing','cancel-broadcast','secondary'))}
function confirmBroadcast(){if(!pendingBroadcast)return;const b=pendingBroadcast;pendingBroadcast=null;state.broadcasts.unshift(b);if(b.status==='published'&&b.channels.includes('app'))state.announcements.unshift({id:b.id,title:b.title,body:b.body,audience:b.audience,created:b.created,example:false});persist();closeModal();if(b.status==='published'&&b.channels.includes('app')){navigate('announcements');toast('Broadcast added to the Notice Board preview')}else{render();toast(b.status==='scheduled'?'Scheduled preview draft saved':'Delivery preview saved')}}

const novSermon={id:'29-nov-2026',title:'Go Ye Therefore (with the Full Gospel)',speaker:'Dr Robert Johnson',date:'29 November 2026',scripture:'Mark 16:15–18',video:'https://youtu.be/EHmJaRg7D5I'};
const novTeaching=[
 ['Grace and how we live','The sermon explained that grace covers sin but that the way we live still matters.'],
 ['Salvation and the power of the HOLY SPIRIT','The full gospel includes salvation and the power of the HOLY SPIRIT to live it out.'],
 ['Keep Scripture close and pray','The teaching encouraged believers to keep the Word in their hearts and to pray.'],
 ['Your life is the message','The message encouraged believers to let the way they live show the gospel to others.']
];
const socials=[
 {name:'YouTube',handle:'@calvaryhephzibah',description:'Full sermons and Shorts',url:'https://www.youtube.com/@calvaryhephzibah'},
 {name:'Instagram',handle:'@calvaryhephzibahfgc',description:'Reels, posts and carousels',url:'https://www.instagram.com/calvaryhephzibahfgc/'},
 {name:'TikTok',handle:'@calvaryhephzibah',description:'Short videos',url:'https://www.tiktok.com/@calvaryhephzibah'},
 {name:'Facebook',handle:'Calvary Hephzibah',description:'Church posts and videos',url:'https://www.facebook.com/106334222216310'}
];
function momentList(s,id){
 const record=archiveCatalog.get(s.id),moments=s.moments||(record?.videoId===id?record.moments:[]);
 if(!moments?.length)return '';
 const duration=record?.length?.split(':').reduce((total,x)=>total*60+Number(x),0)||Infinity;
 return '<section class="card word-moments"><h2>Jump to a moment</h2><p class="note-help">Times are approximate.</p><div class="word-moment-list">'+moments.filter(m=>Number.isInteger(m.at)&&m.at>=0&&m.at<duration).map(m=>'<button type="button" class="word-moment" data-action="sermon-moment" data-id="'+esc(id)+'" data-at="'+m.at+'"><span class="word-moment-time">'+Math.floor(m.at/60)+':'+String(m.at%60).padStart(2,'0')+'</span><span>'+esc(m.label)+'</span><span aria-hidden="true">▶</span></button>').join('')+'</div></section>'
}
function sermonPlayer(s,poster,id,description){return '<section class="card video-section"><div class="video-card" id="sermon-player"><button type="button" class="sermon-play" data-action="play-sermon" data-id="'+id+'" aria-label="Play full sermon in the app"><img src="'+poster+'" alt="Original sermon thumbnail"><span class="video-call"><span class="play-icon">▶</span></span></button></div><div class="content"><h2>Watch the full sermon</h2><p>'+description+'</p>'+button('Play here in the app','play-sermon','primary','data-id="'+id+'"')+'<p class="note-help">Plays using the embedded YouTube player. <a class="text-link" href="'+s.video+'" target="_blank" rel="noopener noreferrer">Open on YouTube if playback is unavailable.</a></p></div></section>'+momentList(s,id)}
function playSermon(id,at=null){
 if(!['ZAlHzvj_1u8','EHmJaRg7D5I',...eligibleCatalog().map(s=>s.videoId)].includes(id)||!/^[-_\w]{11}$/.test(id))return;
 const host=document.getElementById('sermon-player');if(!host||(at===null&&host.querySelector('iframe')))return;
 if(at!==null&&(!Number.isInteger(at)||at<0||at>86400))return;
 const f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&playsinline=1&rel=0'+(at!==null?'&start='+at:'');f.title='Full Calvary sermon';f.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';f.allowFullscreen=true;f.referrerPolicy='strict-origin-when-cross-origin';host.replaceChildren(f);
 const b=main.querySelector('button[data-action="play-sermon"]');if(b){b.textContent='Player opened above';b.disabled=true}host.scrollIntoView({block:'nearest',behavior:'smooth'})
}
function novSermonPage(){let content=archiveTab==='watch'?sermonPlayer(novSermon,'assets/feed/sermon-nov.webp','EHmJaRg7D5I','Dr Robert Johnson taught about the full gospel, the power of the HOLY SPIRIT and how believers live out their faith.'):archiveTab==='study'?'<section class="card"><h2>Sermon notes</h2><p class="note-help">Summary based on the 29 November sermon roundup, not a transcript.</p><div class="callout scripture"><strong>Read in your Bible</strong><p>'+novSermon.scripture+'</p></div><div class="study-list">'+novTeaching.map(([h,p])=>'<div class="study-item"><h3>'+h+'</h3><p>'+p+'</p></div>').join('')+'</div>'+button('Write my notes','nov-notes')+studyDone(novSermon.id)+'<p class="note-help" style="margin-top:14px"><a class="text-link" href="https://calvaryhephzibah.co.uk/roundups/29-nov-2026/" target="_blank" rel="noopener noreferrer">View original sermon roundup</a></p></section>':noteEditor('My sermon notes','novNote','What stood out to you?','Write your thoughts or a Scripture to revisit.');
return back('Back to The Word','word')+'<div class="detail-layout"><div>'+heading(novSermon.title,novSermon.speaker+' · '+novSermon.date+' · '+novSermon.scripture)+'<div class="sermon-toolbar" aria-label="Sermon actions">'+button(state.novSaved?'Remove from saved sermons':'Save sermon','nov-save','secondary')+button('Copy sermon link','nov-share','secondary')+'</div>'+'<div class="tabbar" aria-label="Sermon sections">'+['watch','study','notes'].map(t=>'<button class="'+(archiveTab===t?'active':'')+'" aria-pressed="'+(archiveTab===t)+'" data-action="nov-tab" data-id="'+t+'">'+icon({watch:'play',study:'word',notes:'notes'}[t])+'<span>'+({watch:'Watch',study:'Sermon notes',notes:'My notes'}[t])+'</span>'+'</button>').join('')+'</div>'+content+'</div><aside class="card side-card"><h2>Use the sermon during the week</h2>'+go('Wednesday prayer','prayer','secondary')+go('Friday Bible study','bible-study','secondary')+'</aside></div>'}
function novCard(){return '<article class="card sermon-card"><a data-go="sermon-nov" href="#sermon-nov"><img src="assets/feed/sermon-nov.webp" alt="Original 29 November sermon thumbnail"></a><div class="content"><p class="metadata">'+novSermon.date+' · '+novSermon.scripture+'</p><h2>'+novSermon.title+'</h2><p>'+novSermon.speaker+'</p><div class="actions">'+go('Watch sermon','sermon-nov')+button('Read sermon notes','nov-study','secondary')+button(state.novSaved?'Remove from saved sermons':'Save sermon','nov-save','secondary')+'</div></div></article>'}
function sermonRow(s){
 const r=roundupRoute(s.id),saved=r==='sermon'?state.saved:r==='sermon-nov'?state.novSaved:state.roundupSaved.includes(s.id);
 return '<a class="word-sermon-row" href="#'+esc(r)+'" data-go="'+esc(r)+'"><div class="word-sermon-cover"><img loading="lazy" src="'+esc(sermonPoster(s))+'" alt=""><span class="word-video-duration">'+esc(s.length||archiveCatalog.get(s.id)?.length||'')+'</span></div><div class="word-sermon-detail"><h3>'+esc(s.title)+'</h3><p>'+esc(s.speaker)+'</p><span>'+esc(s.date)+'</span>'+(saved?'<span class="word-saved-mark">Saved</span>':'')+'</div><span class="word-chevron" aria-hidden="true">›</span></a>'
}
function sermonSearchResults(){
 const found=browseSermons(search,wordTheme),visible=found.slice(0,wordLimit),months=new Map();
 for(const s of visible){const key=s.dateIso.slice(0,7);if(!months.has(key))months.set(key,[]);months.get(key).push(s)}
 const headingText=found.length+' '+(found.length===1?'sermon':'sermons');
 const clear=(search||wordTheme!=='all')?'<button class="btn link" data-action="word-clear">Clear filters</button>':'';
 return '<div class="word-result-heading"><h2 aria-live="polite">'+headingText+'</h2>'+clear+'</div>'+
 (found.length?[...months].map(([key,rows])=>'<section class="word-month"><h3>'+esc(new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(key+'-01T00:00:00Z')))+'</h3><div class="word-sermon-list">'+rows.map(sermonRow).join('')+'</div></section>').join(''):'<div class="word-empty"><h3>No sermons found</h3><p>Try a different word, Scripture or theme.</p></div>')+
 (found.length>visible.length?'<div class="word-more"><p>Showing '+visible.length+' of '+found.length+' sermons</p><button class="btn secondary" data-action="word-more">Show more sermons</button></div>':'')
}
function updateWordResults(){const el=document.getElementById('search-results');if(el)el.innerHTML=sermonSearchResults()}
function filteredFeed(){return feedItems.filter(i=>feedFilter==='all'||i.type===feedFilter)}
function currentFeed(){const arr=filteredFeed();feedIndex=Math.min(Math.max(0,feedIndex),arr.length-1);return arr[feedIndex]}
const feedKinds={video:'Short video',image:'Picture post',carousel:'Carousel'};
// Familiar social actions with Calvary's own dark presentation and accessible labels.
Object.assign(iconPaths,{
 play:'<path d="M8 5.5 19 12 8 18.5z" fill="currentColor" stroke-linejoin="round"/>',
 pause:'<path d="M9 5v14M15 5v14" stroke-width="3" stroke-linecap="round"/>',
 sound:'<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>',
 mute:'<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 6 6m0-6-6 6"/>',
 share:'<path d="M12 16V3m-5 5 5-5 5 5M6 12H4v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8h-2"/>',
 up:'<path d="m6 15 6-6 6 6"/>',down:'<path d="m6 9 6 6 6-6"/>',
 left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
 personal:'<path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M8 9h5M8 13h3M15 14l6-6-3-3-6 6-1 4z"/>',
 reel:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M8 4l3 5m3-5 3 5m-7 3 5 3-5 3z"/>'
});
function feedControl(id,action,symbol,label,extra=''){return '<button type="button" class="video-icon-control" id="'+id+'" data-action="'+action+'" aria-label="'+label+'" title="'+label+'" '+extra+'>'+icon(symbol)+'</button>'}
function railButton(label,aria,action,id,symbol,extra=''){return '<button type="button" class="rail-action" data-action="'+action+'" data-id="'+esc(id)+'" aria-label="'+aria+'" title="'+aria+'" '+extra+'>'+icon(symbol)+'<span>'+label+'</span></button>'}
function arrowButton(label,action,delta,symbol,disabled=false){return '<button type="button" class="feed-arrow" data-action="'+action+'" data-id="'+delta+'" aria-label="'+label+'" title="'+label+'" '+(disabled?'disabled':'')+'>'+icon(symbol)+'</button>'}
function adjacentPreview(item,direction,src){return item?'<div class="feed-motion-neighbour neighbour-'+direction+'" aria-hidden="true"><img src="'+esc(src||item.poster)+'" alt="" draggable="false" decoding="async"></div>':''}
function media(){
 const arr=filteredFeed(),i=currentFeed(),s=sermonForRoute(i.sermon),liked=state.feedLiked.includes(i.id),slide=i.type==='carousel'?i.slides[slideIndex]:null,video=i.type==='video';
 const visual=video?'<video id="feed-video" playsinline loop preload="metadata" muted autoplay poster="'+esc(i.poster)+'" src="'+esc(i.source)+'" aria-label="'+esc(i.title)+'"></video><div class="video-overlay-controls">'+feedControl('feed-play-btn','feed-play','pause','Pause')+feedControl('feed-sound-btn','feed-sound',feedMuted?'mute':'sound',feedMuted?'Sound off':'Sound on','aria-pressed="'+(!feedMuted)+'"')+'</div><span class="paused-play-indicator" aria-hidden="true">'+icon('play')+'</span><div class="video-progress" aria-hidden="true"><span id="video-progress-value"></span></div><div id="feed-video-error" class="feed-video-error" hidden><p>Video could not load in this browser.</p>'+external('Open original clip',i.source,'secondary')+'</div>':'<img id="feed-image" alt="'+esc(i.title+(slide?' – picture '+(slideIndex+1):''))+'" src="'+esc(slide?.src||i.poster)+'">';
 const pictures=slide?'<div class="carousel-control-strip">'+arrowButton('Previous picture','feed-slide',-1,'left',slideIndex===0)+'<div class="carousel-dots" aria-hidden="true">'+i.slides.map((_,n)=>'<span class="'+(n===slideIndex?'current':'')+'"></span>').join('')+'</div><span class="slide-counter">'+(slideIndex+1)+' / '+i.slides.length+'</span>'+arrowButton('Next picture','feed-slide',1,'right',slideIndex===i.slides.length-1)+'</div>':'';
 const neighbours=adjacentPreview(arr[feedIndex-1],'above')+adjacentPreview(arr[feedIndex+1],'below')+(slide?adjacentPreview(i.slides[slideIndex-1]&&i,'left',i.slides[slideIndex-1]?.src)+adjacentPreview(i.slides[slideIndex+1]&&i,'right',i.slides[slideIndex+1]?.src):'');
 const caption='<div class="social-caption"><div class="social-caption-copy"><div class="media-byline"><img src="assets/calvary-logo.png" alt=""><strong>Calvary Hephzibah</strong><span class="media-caption-type">'+feedKinds[i.type]+'</span></div><h2>'+esc(i.title)+'</h2><a href="#'+i.sermon+'" data-go="'+i.sermon+'" class="caption-sermon"><span>'+icon('media')+'</span><span>'+esc(s.title)+'</span></a></div></div>';
 const rail='<aside class="social-rail" aria-label="Media actions"><div class="post-navigation">'+arrowButton('Previous post','feed-move',-1,'up',feedIndex===0)+'<span id="feed-position" aria-live="polite">'+(feedIndex+1)+' / '+arr.length+'</span>'+arrowButton('Next post','feed-move',1,'down',feedIndex===arr.length-1)+'</div><div class="social-rail-actions">'+railButton(liked?'Liked':'Like',liked?'Liked':'Like','feed-like',i.id,'give','aria-pressed="'+liked+'"')+railButton('Share','Share','feed-share',i.id,'share')+'<a class="rail-action" href="#'+i.sermon+'" data-go="'+i.sermon+'" aria-label="Watch full sermon" title="Watch full sermon">'+icon('media')+'<span>Sermon</span></a>'+railButton('Notes','Read sermon notes','feed-notes',i.id,'word')+railButton('My notes','Add my notes','feed-personal',i.id,'personal')+'</div></aside>';
 return '<div class="feed-page social-feed"><div class="feed-filters" role="group" aria-label="Choose media type">'+[['all','All'],['video','Clips'],['image','Posts'],['carousel','Carousels']].map(([k,t])=>'<button type="button" class="'+(feedFilter===k?'active':'')+'" aria-pressed="'+(feedFilter===k)+'" data-action="feed-filter" data-id="'+k+'">'+icon({all:'grid',video:'media',image:'image',carousel:'layers'}[k])+'<span>'+t+'</span></button>').join('')+'</div><section class="social-media-frame '+(video?'clip-frame':slide?'picture-frame carousel-frame':'picture-frame')+'" aria-label="Media viewer"><div class="feed-content-column"><div class="feed-stage '+(video?'portrait':'picture')+'" id="feed-stage" tabindex="0" aria-label="Swipe up for next post, down for previous post'+(slide?', swipe left or right for pictures':'')+(video?', tap to play or pause':'')+'"><div class="feed-motion-track"><div class="feed-motion-current">'+visual+pictures+'</div>'+neighbours+'</div></div>'+caption+'</div>'+rail+'</section><p class="social-swipe-hint">'+icon('up')+'<span>Swipe up for next post'+(slide?' · Swipe sideways for pictures':'')+'</span></p></div>'
}
let activeFeedMotion=null;
function moveFeed(delta){activeFeedMotion?.step('y',delta)}
function moveSlide(delta){activeFeedMotion?.step('x',delta)}
function bindFeed(){
 const stage=document.getElementById('feed-stage'),track=stage?.querySelector('.feed-motion-track');if(!stage||!track)return;
 let gesture=null,settling=false,wheelTotal=0,lastWheel=0;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const maxDistance=axis=>axis==='x'?stage.clientWidth:stage.clientHeight;
 const canMove=(axis,delta)=>{if(axis==='y')return feedIndex+delta>=0&&feedIndex+delta<filteredFeed().length;const item=currentFeed();return item.type==='carousel'&&slideIndex+delta>=0&&slideIndex+delta<item.slides.length};
 const position=(axis,distance)=>{track.style.transform=axis==='x'?'translate3d('+distance+'px,0,0)':'translate3d(0,'+distance+'px,0)'};
 function moveTo(axis,distance,delta=0){
  if(settling)return;
  settling=true;stage.classList.add('feed-settling');
  const focusStage=document.activeElement===stage;
  let finished=false,timer;
  const finish=()=>{
   if(finished)return;finished=true;clearTimeout(timer);track.removeEventListener('transitionend',onEnd);
   if(!stage.isConnected||route!=='media')return;
   settling=false;stage.classList.remove('feed-settling');track.classList.remove('feed-track-settle');
   if(delta){
    if(axis==='y'){feedIndex+=delta;slideIndex=0}else slideIndex+=delta;
    render();
    if(focusStage)document.getElementById('feed-stage')?.focus({preventScroll:true});
   }else position(axis,0);
  };
  const onEnd=e=>{if(e.target===track&&e.propertyName==='transform')finish()};
  if(reduced.matches){position(axis,distance);finish();return}
  const current=track.getBoundingClientRect(); // flush the last drag position before releasing
  track.classList.add('feed-track-settle');
  track.addEventListener('transitionend',onEnd);
  position(axis,distance);
  timer=setTimeout(finish,340);
 }
 function step(axis,delta){
  if(settling||gesture||!stage.isConnected||!canMove(axis,delta))return;
  moveTo(axis,-delta*maxDistance(axis),delta);
 }
 activeFeedMotion={step};
 function displacement(e){
  if(!gesture)return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  if(!gesture.axis&&Math.max(Math.abs(dx),Math.abs(dy))>=9){
   if(Math.abs(dy)>=Math.abs(dx))gesture.axis='y';
   else if(currentFeed().type==='carousel')gesture.axis='x';
   else gesture.axis='ignored';
  }
  if(gesture.axis==='x'||gesture.axis==='y'){
   const raw=gesture.axis==='x'?dx:dy,limit=maxDistance(gesture.axis);
   const delta=raw<0?1:-1;
   const distance=canMove(gesture.axis,delta)?Math.max(-limit,Math.min(limit,raw)):Math.max(-limit*.18,Math.min(limit*.18,raw*.23));
   position(gesture.axis,distance);stage.classList.add('feed-dragging');
  }
  return {dx,dy};
 }
 stage.addEventListener('pointerdown',e=>{
  if(settling||gesture||e.target.closest('a,button')||!(e.pointerType==='touch'||e.pointerType==='pen'||e.button===0))return;
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,started:performance.now(),axis:null};
  track.classList.remove('feed-track-settle');
  try{stage.setPointerCapture(e.pointerId)}catch{}
 });
 stage.addEventListener('pointermove',e=>{if(gesture?.id!==e.pointerId)return;displacement(e);if(gesture.axis==='x'||gesture.axis==='y')e.preventDefault()});
 stage.addEventListener('pointerup',e=>{
  if(gesture?.id!==e.pointerId)return;
  const result=displacement(e),g=gesture;gesture=null;stage.classList.remove('feed-dragging');
  if(g.axis==='x'||g.axis==='y'){
   const travel=g.axis==='x'?result.dx:result.dy;
   const delta=travel<0?1:-1;
   const threshold=Math.min(100,maxDistance(g.axis)*.16);
   const quick=performance.now()-g.started<240&&Math.abs(travel)>35;
   if((Math.abs(travel)>=threshold||quick)&&canMove(g.axis,delta))moveTo(g.axis,-delta*maxDistance(g.axis),delta);
   else moveTo(g.axis,0);
  }else if(Math.abs(result.dx)<12&&Math.abs(result.dy)<12&&currentFeed().type==='video')toggleFeedPlayback();
 });
 function cancelGesture(e){if(!gesture||gesture.id!==e.pointerId)return;const axis=gesture.axis;gesture=null;stage.classList.remove('feed-dragging');if(axis==='x'||axis==='y')moveTo(axis,0)}
 stage.addEventListener('pointercancel',cancelGesture);
 stage.addEventListener('lostpointercapture',cancelGesture);
 stage.addEventListener('wheel',e=>{
  e.preventDefault();const now=Date.now();if(settling||gesture||now-lastFeedWheel<450)return;
  if(now-lastWheel>200)wheelTotal=0;lastWheel=now;wheelTotal+=e.deltaY;
  if(Math.abs(wheelTotal)>35){lastFeedWheel=now;moveFeed(wheelTotal>0?1:-1);wheelTotal=0}
 },{passive:false});
 stage.addEventListener('keydown',e=>{
  if(e.target!==stage)return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();if(e.key==='ArrowUp'||e.key==='ArrowDown')moveFeed(e.key==='ArrowDown'?1:-1);else moveSlide(e.key==='ArrowRight'?1:-1);
  }else if((e.key===' '||e.key==='Enter')&&currentFeed().type==='video'){e.preventDefault();toggleFeedPlayback()}
 });
 const v=document.getElementById('feed-video');if(v){v.muted=feedMuted;v.addEventListener('error',()=>{document.getElementById('feed-video-error')?.removeAttribute('hidden');updatePlaybackControl()});v.addEventListener('play',updatePlaybackControl);v.addEventListener('pause',updatePlaybackControl);v.addEventListener('timeupdate',()=>{const progress=document.getElementById('video-progress-value');if(progress&&Number.isFinite(v.duration)&&v.duration>0)progress.style.width=(v.currentTime/v.duration*100)+'%'});v.play().catch(updatePlaybackControl);updatePlaybackControl()}
}
let lastFeedWheel=0;
function setIconControl(b,symbol,label){if(!b)return;b.innerHTML=icon(symbol);b.setAttribute('aria-label',label);b.title=label}
function updatePlaybackControl(){const v=document.getElementById('feed-video'),b=document.getElementById('feed-play-btn'),stage=document.getElementById('feed-stage');if(v&&b){setIconControl(b,v.paused?'play':'pause',v.paused?'Play':'Pause');stage?.classList.toggle('video-paused',v.paused)}}
function toggleFeedPlayback(){const v=document.getElementById('feed-video');if(!v)return;if(v.paused)v.play().catch(()=>toast('Video playback is unavailable'));else v.pause();updatePlaybackControl()}
function toggleFeedSound(){const v=document.getElementById('feed-video'),b=document.getElementById('feed-sound-btn');if(!v||!b)return;feedMuted=!feedMuted;v.muted=feedMuted;setIconControl(b,feedMuted?'mute':'sound',feedMuted?'Sound off':'Sound on');b.setAttribute('aria-pressed',String(!feedMuted))}
function toggleFeedLike(id,b){const selected=state.feedLiked.includes(id);state.feedLiked=selected?state.feedLiked.filter(x=>x!==id):[...state.feedLiked,id];persist();const label=selected?'Like':'Liked';b.setAttribute('aria-pressed',String(!selected));b.setAttribute('aria-label',label);b.title=label;b.querySelector('span').textContent=label}
function openRelated(id,section){const i=feedItems.find(x=>x.id===id);if(!i)return;if(i.sermon==='sermon-nov'){navigate('sermon-nov');archiveTab=section;render({scroll:true})}else navigate(i.sermon,section)}
function mediaShareUrl(i){return i.type==='carousel'?sermonForRoute(i.sermon).video:i.source}
function shareMedia(id){const i=feedItems.find(x=>x.id===id);if(!i)return;sharingItem=i;sharingFiles=null;const url=mediaShareUrl(i),shareText=i.title+' — Calvary Hephzibah';const pictureLinks=i.type==='carousel'?i.slides.map((x,n)=>({src:x.src,label:'Download picture '+(n+1)})):i.type==='image'?[{src:i.poster,label:'Download picture'}]:[];const carouselExtra=i.type==='carousel'?'<p class="note-help">Share the pictures using your phone’s share menu, or share the full sermon link. The original social post permalink is not recorded.</p>':'<p class="note-help">Share Calvary’s original content.</p>';openModal('Share '+(i.type==='carousel'?'carousel':i.type==='video'?'clip':'post'),'<h3>'+esc(i.title)+'</h3>'+carouselExtra+(pictureLinks.length?'<button class="btn primary" id="share-pictures-btn" data-action="share-pictures" disabled>Preparing pictures…</button><div class="carousel-share-links">'+pictureLinks.map(x=>'<a class="text-link" href="'+esc(x.src)+'" download>'+x.label+'</a>').join('')+'</div>':'')+button(i.type==='carousel'?'Share sermon link':'Share media link using my device','native-share',pictureLinks.length?'secondary':'primary')+button(i.type==='carousel'?'Copy sermon link':'Copy media link','copy-media','secondary')+external('Share link to WhatsApp','https://wa.me/?text='+encodeURIComponent(shareText+' '+url),'secondary')+external('Share link to Facebook','https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(url),'secondary')+'<p class="note-help">Use your device’s share menu or copy the link to share it in other apps, including Instagram where supported.</p>');if(pictureLinks.length)prepareSharePictures(i,pictureLinks)}
async function prepareSharePictures(item,links){const b=document.getElementById('share-pictures-btn');try{const files=await Promise.all(links.map(async(x,n)=>{const r=await fetch(x.src);if(!r.ok)throw Error('Image unavailable');return new File([await r.blob()],'calvary-'+item.id+'-'+(n+1)+'.webp',{type:'image/webp'})}));if(sharingItem?.id!==item.id||!b?.isConnected)return;sharingFiles=files;if(navigator.canShare?.({files})){b.textContent='Share '+(files.length>1?'pictures':'picture')+' using my device';b.disabled=false}else{b.textContent='Picture sharing not supported on this device';b.disabled=true}}catch{if(b?.isConnected)b.textContent='Use the picture download links'}}
async function sharePictures(){if(!sharingFiles||!navigator.canShare?.({files:sharingFiles}))return;try{await navigator.share({files:sharingFiles,title:sharingItem.title});closeModal()}catch(e){if(e.name!=='AbortError')toast('Picture sharing unavailable. Use the download links.')}}
async function nativeShare(){if(!sharingItem)return;const item=sharingItem,url=mediaShareUrl(item);if(navigator.share){try{await navigator.share({title:item.title,text:item.title+' — Calvary Hephzibah',url});closeModal()}catch(e){if(e.name!=='AbortError')toast('Sharing is unavailable. Use Copy link instead.')}}else copy(url,'Link copied. Paste it into a message or social app.')}
function likedMediaSection(){const missing=state.feedLiked.filter(id=>!feedItems.some(i=>i.id===id)).map(id=>'<div class="saved-row"><div class="grow"><strong>Saved media · '+esc(id)+'</strong><p class="metadata">Original post not loaded</p></div>'+button('Remove','remove-archived-media','secondary','data-id="'+esc(id)+'"')+'</div>').join('');return '<section class="section card"><h2>Liked media</h2><div class="saved-list">'+(state.feedLiked.length?feedItems.filter(i=>state.feedLiked.includes(i.id)).map(i=>'<div class="saved-row"><img src="'+i.poster+'" alt=""><div class="grow"><strong>'+esc(i.title)+'</strong><p>'+feedKinds[i.type]+'</p></div>'+button('Open post','feed-open','secondary','data-id="'+i.id+'"')+'</div>').join('')+missing:'<p class="empty">No liked posts yet.</p>'+go('Open media feed','media','secondary'))+'</div></section>'}
function social(){return back('Back to Media','media')+heading('Calvary on social media','Follow Calvary and share our content through the platforms you use.')+'<div class="card task-list">'+socials.map(s=>'<a class="task-row social-row" href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer"><span class="task-icon">'+icon(s.name==='YouTube'?'media':'social')+'</span><div><h3>'+s.name+'</h3><p>'+esc(s.handle)+' · '+esc(s.description)+'</p></div><span class="social-open">Open</span></a>').join('')+'</div><section class="section"><div class="card side-card"><h2>Watch Calvary’s sermons in the app</h2><p>You do not need to leave the app to open a sermon player.</p>'+go('Browse sermons','word','secondary')+'</div></section>'}

function betaNotice(){return '<aside class="beta-notice"><strong>'+icon('info')+'Early access</strong><p>Explore Connect. Google sign-in is for approved testers only. Use sample notes only.</p>'+go('About this beta','beta-info','link')+'</aside>'}
function betaInfo(){return heading('About this beta','We are testing Calvary Connect before opening registration to the wider church.')+'<section class="card side-card"><h2>What you can use</h2><p>Watch sermons, read study notes, explore media and weekly meetings, and visit Calvary’s official giving page. Approved testers can sign in with Google and try saved sermons and sample study notes.</p><h2>Test accounts and data</h2><p>Google and Supabase verify your name and email. Connect saves your profile only after your account confirmation. Cloud study storage is optional and requires a separate choice. Guest selections stay in this browser. Signed-in notes are also cached on the device. Do not use shared devices or enter confidential information. Your email choice is part of setting up your Connect account.</p><h2>Not available yet</h2><p>Messages is an invitation-only pilot for individually approved accounts. Opt-in phone notifications are part of the messaging pilot. Scheduled broadcasts and private prayer requests are not available. Manage email updates in My account. You can request account removal in My account or contact Calvary for support.</p>'+external('Visit Calvary','https://calvaryhephzibah.co.uk/','secondary')+'</section>'}
function betaUnavailable(){const title=routes[route]||'Messages';return heading(title,'This feature is not live in the beta.')+'<section class="card side-card"><h2>Stay connected</h2><p>Follow Calvary’s social channels or see the regular weekly gatherings. No message or notification can be sent from this screen.</p>'+go('Weekly meetings','connect','primary')+go('Calvary on social media','social','secondary')+'</section>'}
routes['beta-info']='About this beta';
Object.assign(routes,{'my-notes':'My notes','my-saved':'Saved sermons','my-plan':'My weekly plan','my-liked':'Liked media'});
function messageView(){return messageModule?messageModule.view(route):betaUnavailable()}
const views={'my-notes':myNotes,'my-saved':mySaved,'my-plan':myPlan,'my-liked':myLiked,home,media,social,word,sermon:sermonPage,'sermon-nov':novSermonPage,connect,sunday:()=>meetingPage('sun'),prayer:()=>meetingPage('wed'),'bible-study':()=>meetingPage('fri'),grow,devotional,give,'email-updates':emailUpdates,account:accountPage,signup:accountPage,me,community,announcements:messageView,chat:messageView,notifications:messageView,broadcast:messageView,'study-chat':messageView,'message-reports':messageView,'beta-info':betaInfo};
const detailRoutes=new Set(['my-notes','my-saved','my-plan','my-liked','beta-info','media','social','sermon','sermon-nov','sunday','prayer','bible-study','grow','devotional','give','email-updates','account','signup','announcements','chat','notifications','broadcast','study-chat','message-reports']);
const defaultParents={'my-notes':'me','my-saved':'me','my-plan':'me','my-liked':'me','beta-info':'home',media:'home',social:'media',sermon:'word','sermon-nov':'word',sunday:'connect',prayer:'connect','bible-study':'connect',grow:'word',devotional:'word',give:'home','email-updates':'home',account:'me',signup:'me',announcements:'community',chat:'community',notifications:'community',broadcast:'community','study-chat':'community','message-reports':'community'};
function registerRoundupRoutes(){for(const s of eligibleCatalog()){const r=roundupRoute(s.id);views[r]=roundupSermonPage;routes[r]='Sermon';detailRoutes.add(r);defaultParents[r]='word'}}
registerRoundupRoutes();
routes.devotional='21-day fast';
views['fast-manage']=devotional;routes['fast-manage']='Publish daily words';detailRoutes.add('fast-manage');defaultParents['fast-manage']='devotional';
for(let d=1;d<=21;d++){for(const [prefix,label,parent,view] of [['fast-day-','Day '+d,'devotional',devotional],['fast-edit-','Edit Day '+d,'fast-manage',devotional],['fast-chat-','Day '+d+' discussion','fast-day-'+d,messageView]]){const r=prefix+d;views[r]=view;routes[r]=label;detailRoutes.add(r);defaultParents[r]=parent}}
const isDetail=()=>detailRoutes.has(route);
function isSermonRoute(r){return r==='sermon'||r==='sermon-nov'||r.startsWith('sermon-')&&!!views[r]}
function capturePosition(){return isDetail()?main.scrollTop:(window.scrollY||0)}
function navSnapshot(position=capturePosition()){return {calvaryNav:true,route,navDepth,previousRoute,tab,archiveTab,search,wordTheme,wordLimit,feedIndex,slideIndex,feedFilter,feedItemId:route==='media'?currentFeed()?.id:null,scroll:position}}
function saveCurrentNav(){try{history.replaceState(navSnapshot(),'','#'+route)}catch{}}
function updateScreenHeader(){
 document.body.dataset.route=route;
 const detail=isDetail(),conversation=!!messageModule?.conversation(route),bar=document.getElementById('screen-header'),ttl=document.getElementById('screen-title'),sub=document.getElementById('screen-subtitle'),backBtn=document.getElementById('screen-back'),socialBtn=document.getElementById('screen-social');
 bar.hidden=!detail;const avatar=document.getElementById('screen-avatar');avatar.hidden=true;avatar.innerHTML='';
 document.body.classList.toggle('detail-open',detail);
 document.body.classList.toggle('conversation-open',conversation);
 document.body.classList.toggle('feed-open',route==='media');
 if(detail){ttl.textContent=accountModel.user&&['account','signup'].includes(route)?'My account':routes[route]||'Calvary';if(conversation||route==='media'){ttl.setAttribute('role','heading');ttl.setAttribute('aria-level','1')}else{ttl.removeAttribute('role');ttl.removeAttribute('aria-level')}
 sub.textContent='';
 sub.hidden=!sub.textContent;
 const backLabel=routes[previousRoute||defaultParents[route]]||'Home';backBtn.setAttribute('aria-label','Back to '+backLabel);backBtn.innerHTML=icon('left')+'<span>'+esc(['Home','The Word','Meetings','My Church','Messages'].includes(backLabel)?backLabel:'Back')+'</span>';
 socialBtn.hidden=route!=='media';}
}
function render(opts={}){
 const active=(route.startsWith('fast-chat-'))?'community':(route.startsWith('fast-')||isSermonRoute(route)||['devotional','grow'].includes(route))?'word':['sunday','prayer','bible-study'].includes(route)?'connect':['announcements','chat','notifications','broadcast','study-chat','message-reports'].includes(route)?'community':route==='social'?'media':['email-updates','account','signup','my-notes','my-saved','my-plan','my-liked'].includes(route)?'me':route;
 document.querySelectorAll('nav [data-go]').forEach(a=>{const yes=a.dataset.go===active;a.classList.toggle('active',yes);yes?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')});
 const messageEntry=document.querySelector('.header-my');if(messageEntry){messageEntry.classList.toggle('active',active==='community');if(active==='community')messageEntry.setAttribute('aria-current','page');else messageEntry.removeAttribute('aria-current')}
 updateUnread();updateScreenHeader();activeFeedMotion=null;main.innerHTML=(views[route]||home)();if(route==='media')bindFeed();
 if(opts.scroll){main.classList.remove('screen-enter','screen-back-enter');void main.offsetWidth;main.classList.add(opts.direction==='back'?'screen-back-enter':'screen-enter')}
 
 document.title=(accountModel.user&&['account','signup'].includes(route)?'My account':routes[route])+' | Calvary Connect';
 if(opts.scroll){const pos=Math.max(0,opts.position||0);if(isDetail()){main.scrollTop=pos;window.scrollTo({top:0,behavior:'instant'})}else{main.scrollTop=0;window.scrollTo({top:pos,behavior:'instant'})}main.focus({preventScroll:true})}
 saveCurrentNav();
 messageModule?.rendered();
 pushModule?.rendered();
 if(fastModule?.active())void fastModule.refresh();
}
function navigate(to,newTab=null,replace=false){
 if(!views[to])to='home';
 if(to===route){if(newTab)tab=newTab;render();closeModal();return}
 saveCurrentNav();const old=route;
 if(newTab)tab=newTab;else if(isSermonRoute(to))tab='watch';
 if(to==='sermon-nov')archiveTab='watch';
 route=to;if(pendingContentRefresh&&to!=='media'){updateFeed();pendingContentRefresh=false}previousRoute=replace?null:old;navDepth=replace?0:navDepth+1;
 try{history[replace?'replaceState':'pushState'](navSnapshot(0),'','#'+to)}catch{}
 render({scroll:true});closeModal()
}
function syncLocation(){
 const hash=location.hash.slice(1),next=hash==='equip'?'grow':views[hash]?hash:'home';const entry=history.state;
 const oldDepth=navDepth;route=next;let pos=0;
 if(entry?.calvaryNav&&entry.route===route){
  navDepth=Number.isFinite(entry.navDepth)?entry.navDepth:0;previousRoute=views[entry.previousRoute]?entry.previousRoute:null;
  tab=entry.tab||'watch';archiveTab=entry.archiveTab||'watch';if(route==='word'){search=entry.search||'';wordTheme=entry.wordTheme||'all';wordLimit=entry.wordLimit||10}feedIndex=Number.isInteger(entry.feedIndex)?entry.feedIndex:0;slideIndex=Number.isInteger(entry.slideIndex)?entry.slideIndex:0;feedFilter=['all','video','image','carousel'].includes(entry.feedFilter)?entry.feedFilter:'all';const restoredIndex=entry.feedItemId?filteredFeed().findIndex(x=>x.id===entry.feedItemId):-1;if(restoredIndex>=0)feedIndex=restoredIndex;pos=entry.scroll||0
 }else{navDepth=0;previousRoute=null}
 closeModal();render({scroll:true,position:pos,direction:navDepth<oldDepth?'back':'forward'})
}
function goBack(){if(navDepth>0&&history.state?.calvaryNav){history.back()}else navigate(defaultParents[route]||'home',null,true)}

function toggleEvent(id){if(state.events.includes(id)){state.events=state.events.filter(x=>x!==id);toast('Removed from your weekly plan')}else{state.events=[...state.events,id];toast('Added to your weekly plan')}persist();render()}
function copy(s,success){if(navigator.clipboard?.writeText){navigator.clipboard.writeText(s).then(()=>toast(success)).catch(()=>openModal('Copy text','<textarea class="field" readonly>'+esc(s)+'</textarea>'))}else openModal('Copy text','<textarea class="field" readonly>'+esc(s)+'</textarea>')}
function saveNote(key,value){if(!ConnectPersonalSync.valid('note:'+key,value))return false;state[key]=value;const ok=persist();const st=document.getElementById(key+'-status');if(st)st.textContent=ok?(accountModel.user?syncText():'Saved on this device.'):'Unable to save on this device. Copy your notes to keep them.';return ok}
document.addEventListener('click',e=>{
 if(fastModule?.click(e)||pushModule?.click(e)||messageModule?.click(e))return;
 const nav=e.target.closest('[data-go]');if(nav){e.preventDefault();navigate(nav.dataset.go);return}
 const b=e.target.closest('[data-action]');if(!b)return;e.preventDefault();const {action,id}=b.dataset;
 if(['account-email','account-apple','account-resend','account-copy-email','prayer-support','devotional-complete','read-announcement','read-all','amen','reply','cancel-reply','chat-options','copy-chat','report-chat','confirm-broadcast','cancel-broadcast','delete-broadcast'].includes(action)){return}
 if(action==='account-google')betaAuthErrorShown=false;
 switch(action){
 case 'back':goBack();break;
 case 'account-google':accountService?.oauth('google');break;
 case 'account-apple':accountService?.oauth('apple');break;
 case 'account-email':accountService?.emailChoice(route==='signup'?'signup':'signin');break;
 case 'account-methods':accountService?.methodChoice();break;
 case 'account-resend':accountService?.requestCode(accountModel.email);break;
 case 'account-signout':void (async()=>{if(pushModule)await Promise.race([pushModule.revoke(),new Promise(r=>setTimeout(r,4000))]);await accountService?.signOut()})();break;
 case 'newsletter-on':void accountService?.newsletterAction('subscribe');break;
 case 'newsletter-off':void accountService?.newsletterAction('unsubscribe');break;
 case 'newsletter-refresh':void accountService?.newsletterAction('status');break;
 case 'privacy-sync-off':openModal('Turn off cloud sync','<p>Your cloud notes will no longer be accessible or synchronise. Copy anything you want to keep first. Turning sync off requests removal of the cloud study data by the church team. Your account remains open. Cached account notes on this device will be cleared. Guest notes are kept separately.</p>'+button('Turn off and request removal','privacy-sync-off-confirm','primary'));break;
 case 'privacy-sync-off-confirm':{const user=accountModel.user;closeModal();if(user)void accountService?.recordPrivacy('sync','withdrawn',true).then(ok=>{if(ok){try{localStorage.removeItem(ConnectAccount.storageKey(user));localStorage.removeItem(ConnectPersonalSync.journalKey(user.id))}catch{toast('Request recorded. Clear browser site data to remove local copies.')}}});break}
 case 'privacy-delete':openModal('Request account deletion','<p>We will record a request for the Calvary team to remove your account and cloud study data. Cloud access will stop and your account notes cached on this device will be cleared. This may take time. Copy any notes you wish to keep before confirming. Other devices may still hold local copies.</p>'+button('Confirm deletion request','privacy-delete-confirm','primary'));break;
 case 'privacy-delete-confirm':{const user=accountModel.user;closeModal();if(user)void accountService?.recordPrivacy('deletion','requested',true).then(ok=>{if(ok){try{localStorage.removeItem(ConnectAccount.storageKey(user));localStorage.removeItem(ConnectPersonalSync.journalKey(user.id))}catch{toast('Request recorded. Clear browser site data to remove local copies.')}}});break}
 case 'sync-now':void personalSync?.sync();break;
 case 'sync-conflicts':syncConflicts();break;
 case 'sync-keep':case 'sync-use-cloud':{const c=pendingSyncConflict;if(c&&personalSync?.resolve(c.key,action==='sync-keep'?'device':'cloud',c.revision)){pendingSyncConflict=null;closeModal();render();if(personalStatus.conflicts.length)syncConflicts()}else{closeModal();toast('This item changed again. Please review the latest version.')}break}
 case 'study-complete':{if(!ConnectPersonalSync.valid('progress:sermon-'+id,true))break;state.studyCompleted=state.studyCompleted.includes(id)?state.studyCompleted.filter(x=>x!==id):[...state.studyCompleted,id];persist();render();break}
 case 'devotional-complete':state.completed=!state.completed;persist();render();break;
 case 'remove-archived-media':state.feedLiked=state.feedLiked.filter(x=>x!==id);persist();render();break;
 case 'remove-archived-sermon':state.roundupSaved=state.roundupSaved.filter(x=>x!==id);persist();render();break;
 case 'archived-note':{if(ConnectPersonalSync.valid('note:'+id,state[id]||''))openModal('My sermon notes',noteEditor('My notes',id,'Your saved notes','Write your thoughts.'));break}
 case 'account-copy-email':if(accountModel.user?.email)copy(accountModel.user.email,'Email address copied');break;
 case 'feed-filter':feedFilter=id;feedIndex=0;slideIndex=0;render();break;
 case 'feed-move':moveFeed(Number(id));break;
 case 'feed-slide':moveSlide(Number(id));break;
 case 'feed-open':navigate('media');feedFilter='all';feedIndex=Math.max(0,feedItems.findIndex(x=>x.id===id));slideIndex=0;render({scroll:true});break;
 case 'feed-like':toggleFeedLike(id,b);break;
 case 'feed-sound':toggleFeedSound();break;
 case 'feed-play':toggleFeedPlayback();break;
 case 'feed-share':shareMedia(id);break;
 case 'native-share':nativeShare();break;
 case 'share-pictures':sharePictures();break;
 case 'copy-media':if(sharingItem)copy(mediaShareUrl(sharingItem),'Link copied');break;
 case 'feed-notes':openRelated(id,'study');break;
 case 'feed-personal':openRelated(id,'notes');break;
 case 'play-sermon':playSermon(id);break;
 case 'sermon-moment':playSermon(id,Number(b.dataset.at));break;
 case 'nov-tab':archiveTab=id;render();break;
 case 'nov-notes':if(route!=='sermon-nov')navigate('sermon-nov');archiveTab='notes';render({scroll:true});break;
 case 'nov-study':if(route!=='sermon-nov')navigate('sermon-nov');archiveTab='study';render({scroll:true});break;
 case 'nov-save':state.novSaved=!state.novSaved;persist();render();toast(state.novSaved?'Saved to My Church':'Removed from saved sermons');break;
 case 'nov-share':copy(novSermon.video,'Sermon link copied');break;
 case 'read-announcement':{if(!state.announcementRead.includes(id)){state.announcementRead.push(id);persist()}render();break}
 case 'read-all':state.announcementRead=allAnnouncements().map(a=>a.id);persist();render();toast('All announcements marked as read');break;
 case 'amen':{const selected=state.amenIds.includes(id);state.amenIds=selected?state.amenIds.filter(x=>x!==id):[...state.amenIds,id];persist();const message=allChat().find(m=>m.id===id);b.setAttribute('aria-pressed',String(!selected));b.textContent='Amen'+((message?.amen||0)+(!selected?1:0)>0?' · '+((message?.amen||0)+(!selected?1:0)):'');break}
 case 'reply':{replyTo=id;const el=document.getElementById('reply-preview');if(el){el.hidden=false;const m=allChat().find(m=>m.id===id);el.querySelector('span').textContent='Replying to '+(m?.author||'a message');document.getElementById('chat-message').focus()}break}
 case 'cancel-reply':replyTo=null;document.getElementById('reply-preview').hidden=true;break;
 case 'chat-options':{const message=allChat().find(m=>m.id===id);if(!message)break;const own=message.author==='You (preview)';openModal('Message options','<div class="message-options">'+button('Copy message','copy-chat','secondary','data-id="'+esc(id)+'"')+(!own?button('Report message','report-chat','secondary','data-id="'+esc(id)+'"'):'')+'</div>');break}
 case 'copy-chat':{const message=allChat().find(m=>m.id===id);if(message){closeModal();copy(message.body,'Message copied')}break}
 case 'report-chat':{const message=allChat().find(m=>m.id===id);if(!message||message.author==='You (preview)')break;openModal('Report a message (preview)','<p>In the live church chat, a report would be sent privately to an authorised moderator. No report is sent in this preview.</p>'+button('Close','close','secondary'));document.querySelector('#modal-body [data-action="close"]')?.focus();break}
 case 'confirm-broadcast':confirmBroadcast();break;
 case 'cancel-broadcast':pendingBroadcast=null;closeModal();break;
 case 'delete-broadcast':state.broadcasts=state.broadcasts.filter(x=>x.id!==id);persist();render();toast('Scheduled preview removed');break;
 case 'refresh-content':{const status=document.getElementById('content-sync-status');if(status)status.textContent='Checking for new content…';refreshRoundups(true);break}
 case 'roundup-study':if(id==='sermon-nov'){navigate(id);archiveTab='study';render()}else navigate(id,'study');break;
 case 'roundup-notes':if(id==='sermon-nov'){navigate(id);archiveTab='notes';render()}else navigate(id,'notes');break;
 case 'roundup-save':{const s=sermonForRoute(id);if(!catalogRecord(s.id))break;const saved=state.roundupSaved.includes(s.id);state.roundupSaved=saved?state.roundupSaved.filter(x=>x!==s.id):[...state.roundupSaved,s.id];persist();render();toast(saved?'Removed from saved sermons':'Saved to My Church');break}
 case 'roundup-share':{const s=sermonForRoute(id);if(s.video)copy(s.video,'Sermon link copied');break}
 case 'study':navigate('sermon','study');break;
 case 'study-notes':navigate('sermon','notes');break;
 case 'tab':tab=id;render();break;
 case 'word-clear':search='';wordTheme='all';wordLimit=10;render();document.getElementById('sermon-search')?.focus();break;
 case 'word-more':{const old=wordLimit;wordLimit+=10;updateWordResults();const next=document.querySelectorAll('.word-sermon-row')[old];next?.focus({preventScroll:true});break}
 case 'save-sermon':state.saved=!state.saved;persist();render();toast(state.saved?'Saved to My Church':'Removed from saved sermons');break;
 case 'save-note':{const el=document.getElementById(id);if(el)toast(saveNote(id,el.value)?(accountModel.privacy?.sync?'Notes saved. Sync will run automatically.':'Notes saved on this device'):'Unable to save notes');break}
 case 'copy-note':{const el=document.getElementById(id);if(el)copy(el.value,'Notes copied');break}
 case 'share':copy(sermon.video,'Sermon link copied');break;
 case 'save-event':toggleEvent(id);break;
 case 'interest':state.interests=state.interests.includes(id)?state.interests.filter(x=>x!==id):[...state.interests,id];persist();b.classList.toggle('selected',state.interests.includes(id));b.setAttribute('aria-pressed',state.interests.includes(id));b.querySelector('.check').textContent=state.interests.includes(id)?'✓':'';toast('Preferences updated');break;
 case 'prayer-support':openModal('Request prayer','<p>In the live app, a confidential request would be sent to the appropriate church team. This preview does not collect prayer requests or personal information.</p>'+button('Close','close','secondary'));break;
 case 'close':closeModal();break;
 case 'reset':openModal('Clear local test data?','<p>This removes saved sermons, plans, interests and notes from this browser only.</p><div class="actions">'+button('Clear local data','confirm-reset','primary')+button('Cancel','close','secondary')+'</div>');break;
 case 'confirm-reset':if(accountModel.user)break;state=makeDefaults();persist();closeModal();render();toast('Local preview data cleared');break;
 }
});
document.addEventListener('submit',e=>{
 if(fastModule?.submit(e)||messageModule?.submit(e))return;
 if(['chat-form','broadcast-form','account-email-form','account-code-form'].includes(e.target.id)){e.preventDefault();return}
 if(e.target.id==='account-email-form'){e.preventDefault();accountService?.requestCode(new FormData(e.target).get('email'));return}
 if(e.target.id==='account-code-form'){e.preventDefault();accountService?.verifyCode(new FormData(e.target).get('code'));return}
 if(e.target.id==='account-consent-form'){e.preventDefault();void accountService?.finishSignup(e.submitter?.value||'account_only');return}
 if(e.target.id==='sync-consent-form'){e.preventDefault();if(new FormData(e.target).has('consent'))void accountService?.recordPrivacy('sync','enabled',true);return}
 if(e.target.id==='account-name-form'){e.preventDefault();accountService?.saveName(new FormData(e.target).get('name'));return}

 if(e.target.id==='chat-form'){e.preventDefault();const field=document.getElementById('chat-message'),body=field.value.trim();if(!body){toast('Write a message first');return}const now=new Date();state.chat.push({id:'chat-'+Date.now(),author:'You (preview)',body:body.slice(0,1600),time:now.toISOString(),reply:replyTo||null,amen:0});replyTo=null;persist();render();toast('Message added to the local preview');document.getElementById('chat-message').focus();return}
 if(e.target.id==='broadcast-form'){e.preventDefault();reviewBroadcast(e.target);return}
});
document.addEventListener('change',e=>{
 if(pushModule?.input(e))return;
 messageModule?.input(e);
 if(e.target.id==='sermon-theme'){wordTheme=sermonCollections.some(c=>c.id===e.target.value)?e.target.value:'all';wordLimit=10;updateWordResults()}
 if(e.target.dataset.pref)return;
 if(e.target.name==='delivery-timing'){const isScheduled=e.target.value==='schedule';const field=document.getElementById('schedule-time');if(field){field.hidden=!isScheduled;const dt=document.getElementById('broadcast-date');dt.required=isScheduled;dt.disabled=!isScheduled}}
});
document.addEventListener('input',e=>{
 if(pushModule?.input(e))return;
 messageModule?.input(e);
 if(e.target.dataset.note)saveNote(e.target.dataset.note,e.target.value);
 if(e.target.id==='chat-message'){e.target.style.height='auto';e.target.style.height=Math.min(e.target.scrollHeight,135)+'px';}
 if(e.target.id==='sermon-search'){search=e.target.value;wordLimit=10;updateWordResults()}
});
document.addEventListener('keydown',e=>{if(e.target.id==='chat-message'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&matchMedia('(pointer:fine)').matches){e.preventDefault();e.target.form.requestSubmit()}});
document.querySelector('.close-modal').addEventListener('click',closeModal);
modal.addEventListener('click',e=>{if(e.target===modal)closeModal()});
if('scrollRestoration' in history)history.scrollRestoration='manual';
window.addEventListener('popstate',syncLocation);
Object.assign(iconPaths,{refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.3 8a8 8 0 0 1 13.4-2L20 8M4 16l1.3 2A8 8 0 0 0 18.7 16"/>'});
// Don't interrupt an active video, swipe, chat, or note editor.
let pendingContentRefresh=false;
function applyContentUpdate(){registerRoundupRoutes();if(route==='media'){pendingContentRefresh=true;return}updateFeed();pendingContentRefresh=false;if(['home','word','sunday','prayer','bible-study','me','my-notes','my-saved','my-liked'].includes(route)&&!document.activeElement?.matches('input,textarea,select')&&!modal.open)render();}
window.addEventListener('calvary-content-updated',applyContentUpdate);
window.addEventListener('hashchange',()=>{if(pendingContentRefresh&&route!=='media'){updateFeed();pendingContentRefresh=false}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshRoundups();void fastModule?.refresh();void personalSync?.sync();void messageModule?.refresh(true)}});
window.addEventListener('online',()=>void personalSync?.sync());
window.addEventListener('focus',()=>void personalSync?.sync());
setInterval(()=>{if(!document.hidden)void personalSync?.sync()},45000);
if(betaAuthError)history.replaceState(null,'',location.pathname+'#account');else if(new URLSearchParams(location.search).has('code'))history.replaceState(null,'',location.pathname+location.search+'#account');
Object.assign(iconPaths,{reply:'<path d="m9 10-5 5 5 5M4 15h10a6 6 0 0 0 6-6V5"/>',more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',send:'<path d="m5 12 15-8-6 16-3-7-6-1zm6 1 9-9"/>',link:'<path d="M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2"/>'});
pushModule=typeof ConnectPushUI!=='undefined'?ConnectPushUI.create({esc,icon,account:()=>accountModel,transport:()=>accountService?.pushTransport,route:()=>route,joined:()=>!!messageModule?.joined()}):null;
messageModule=typeof ConnectMessagesUI!=='undefined'?ConnectMessagesUI.create({esc,icon,go,heading,account:()=>accountModel,transport:()=>accountService?.messagingTransport,route:()=>route,render:()=>render(),toast,openModal,closeModal,copy,pushPanel:()=>pushModule?.panel()||'',revokePush:()=>pushModule?.revoke(),validLink:r=>!!views[r]&&(isSermonRoute(r)||['sunday','prayer','bible-study'].includes(r)||(/^fast-day-/.test(r)&&fastModule?.open(Number(r.slice(9))))),fastOpen:n=>fastModule?.open(n),linkTitle:r=>isSermonRoute(r)?sermonForRoute(r).title:routes[r],links:()=>[...eligibleCatalog().slice(0,12).map(s=>({route:roundupRoute(s.id),label:s.title})),{route:'sermon',label:sermon.title},{route:'sermon-nov',label:novSermon.title},...events.map(e=>({route:e.route,label:e.title})),...(fastModule?.dayLinks()||[])]}):null;
fastModule=typeof ConnectFastUI!=='undefined'?ConnectFastUI.create({esc,icon,go,heading,route:()=>route,transport:()=>accountService?.fastTransport,refreshView:()=>{if(!document.activeElement?.matches('input,textarea,select')&&!modal.open)render()},toast,navigate,copy}):null;
syncLocation();
accountService=ConnectAccount.createAccount(window.CONNECT_AUTH_CONFIG,window.supabase,location,updateAccount);
accountService.start();
void fastModule?.refresh(true);
void pushModule?.register();
refreshRoundups(true);
setInterval(()=>{if(!document.hidden)refreshRoundups()},300000);

setInterval(()=>{if(!document.hidden)void messageModule?.refresh()},3500);
