/* Connect approved-member messaging pilot. No local demo messages or private-note sync. */
(function(root){
'use strict';
const CHANNELS=[
 {key:'notice',route:'announcements',title:'Calvary Notice Board',desc:'Official updates from church leadership',glyph:'bell',colour:'notice'},
 {key:'church',route:'chat',title:'Calvary Church Chat',desc:'Connect with the church family',glyph:'community',colour:'church'},
 {key:'study',route:'study-chat',title:'Application of the Word',desc:'Discuss the sermon and Bible study',glyph:'word',colour:'study'}
];
const routeChannel=r=>CHANNELS.find(c=>c.route===r||(r==='broadcast'&&c.key==='notice'))||(/^fast-chat-([1-9]|1[0-9]|2[01])$/.test(r)?{key:r.replace('fast-chat-','fast-'),route:r,title:'Day '+r.split('-').at(-1)+' discussion',glyph:'word',colour:'study'}:null);
const isRoute=r=>['community','announcements','chat','study-chat','broadcast','notifications','message-reports'].includes(r)||/^fast-chat-([1-9]|1[0-9]|2[01])$/.test(r);
const reasonLabels={inappropriate:'Inappropriate content',privacy:'Private information shared',safeguarding:'Safeguarding concern',spam:'Spam',other:'Something else'};
function create(api){
 const {esc,icon,go,heading}=api;
 let access={approved:false,joined:false,role:null},status='unknown',accountKey='',serial=0,inFlight=false,rerun=false,working=false,rows=[],reactions=[],inbox=[],reports=[],loadedChannel='',loadedLimit=60,limit=60,reply=null,drafts={},ids={},lastPoll=0,error='',lastMarked={},lastRoute='',routeChanged=false;
 const user=()=>api.account()?.user?.id||null,transport=()=>api.transport(),current=()=>api.route(),leader=()=>access.joined&&access.role==='leader',joined=()=>!!user()&&!!api.account()?.privacy?.accepted&&!api.account()?.privacy?.deletion&&access.approved&&access.joined&&status==='ready',active=()=>isRoute(current());
 const shortTime=d=>{try{return new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit'}).format(new Date(d))}catch{return ''}};
 const dayLabel=d=>{try{return new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric'}).format(new Date(d))}catch{return ''}};
 const btn=(label,act,id='',classes='secondary',glyph='',extra='')=>'<button type="button" class="btn '+classes+'" data-msg-action="'+act+'" data-msg-id="'+esc(id)+'" '+extra+'>'+(glyph?icon(glyph):'')+'<span>'+esc(label)+'</span></button>';
 const notice=()=>'<div class="cm-pilot-note">'+icon('info')+'<div><strong>Private messaging pilot</strong><p>Use sample messages only. Your display name and posts are visible to other approved participants. Do not share confidential information or details about others.</p></div></div>';
 const optIn=()=>heading('Messages','Join the private messaging pilot.')+'<section class="card side-card cm-consent">'+notice()+'<h2>Before you join</h2><p>You can read and post in approved conversations. Church leaders can review reports and hide messages. This is not a confidential pastoral care service or end-to-end encrypted chat.</p><p>Joining is optional. Leave at any time in Message settings. Posts already shared remain visible unless removed. Contact Calvary for removal or account deletion.</p><p><a class="text-link" href="/messages-pilot/" target="_blank" rel="noopener">Read how pilot messages are handled</a></p>'+btn('Join messaging pilot','join','','primary','community')+go('Back to Home','home','secondary')+'</section>';
 function gate(){
  if(!user())return heading('Messages','Sign in to connect with the church family.')+'<section class="card side-card"><h2>Private pilot</h2><p>Messages is available to individually approved test accounts.</p>'+go('Sign in','account','primary')+go('Back to Home','home','secondary')+'</section>';
  if(api.account()?.privacy?.deletion)return heading('Messages','Messaging access has ended.')+'<section class="card"><p>Your account deletion request has been recorded.</p></section>';
  if(!api.account()?.privacy?.accepted){if(!api.account()?.privacy)return heading('Messages','Checking your account…');return heading('Messages','Finish setting up your Connect account.')+go('My account','account','primary')}
  if(status==='unknown'||status==='checking')return heading('Messages','Checking your access…')+'<section class="card"><p role="status">One moment.</p></section>';
  if(status==='error')return heading('Messages','We could not check your messaging access.')+'<section class="card side-card"><p>Try again when you are connected.</p>'+btn('Try again','refresh','','primary','refresh')+'</section>';
  if(!access.approved)return heading('Messages','Messaging is being tested with a small, invited group.')+'<section class="card side-card"><h2>Not available to your account yet</h2><p>We will let you know when it is ready for the wider church.</p>'+go('Weekly meetings','connect','secondary')+'</section>';
  if(!access.joined)return optIn();
  return '';
 }
 function inboxHTML(){return CHANNELS.map(c=>{const i=inbox.find(x=>x.channel===c.key),m=i?.last;
 return '<a class="cm-conversation" data-go="'+c.route+'" href="#'+c.route+'"><span class="cm-avatar '+c.colour+'">'+icon(c.glyph)+'</span><div class="cm-conversation-copy"><h2>'+c.title+'</h2><p>'+esc(m?(m.author_name+': '+m.body):c.desc)+'</p></div><div class="cm-conversation-meta">'+(m?'<time>'+esc(shortTime(m.created_at))+'</time>':'')+(i?.unread?'<span class="cm-count" aria-label="'+i.unread+' unread">'+(i.unread>99?'99+':i.unread)+'</span>':'')+icon('right')+'</div></a>'}).join('')}
 function inboxPage(){return heading('Messages','Stay connected with Calvary.')+'<section class="card cm-inbox" id="cm-inbox">'+inboxHTML()+'</section><section class="card cm-inbox"><a class="cm-conversation" data-go="devotional" href="#devotional"><span class="cm-avatar study">'+icon('word')+'</span><div class="cm-conversation-copy"><h2>21-day fast</h2><p>Daily word and discussions</p></div>'+icon('right')+'</a></section><section class="section card task-list">'+(leader()?'<a class="task-row" href="#message-reports" data-go="message-reports"><span class="task-icon">'+icon('shield')+'</span><div><h3>Moderation</h3><p>Review reported messages</p></div></a>':'')+'<a class="task-row" href="#notifications" data-go="notifications"><span class="task-icon">'+icon('settings')+'</span><div><h3>Message settings</h3><p>Phone notifications and participation</p></div></a></section>'+notice()}
 function rowHTML(m,all){
  const mine=m.author_id===user(),rec=reactions.filter(r=>r.message_id===m.id),liked=rec.some(r=>r.user_id===user()),q=m.reply_to?all.find(x=>x.id===m.reply_to):null;
  if(m.hidden_at)return leader()?'<article class="cm-hidden-row"><span>Message hidden by leadership</span>'+btn('Restore','restore',m.id,'subtle')+'</article>':'';
  const link=m.link_route&&api.validLink(m.link_route)?'<a class="cm-message-link" data-go="'+esc(m.link_route)+'" href="#'+esc(m.link_route)+'">'+icon('word')+'<span>'+esc(api.linkTitle(m.link_route))+'</span>'+icon('right')+'</a>':'';
  return '<article class="message-row '+(mine?'mine':'')+'" data-cm-message="'+esc(m.id)+'"><div class="message-bubble"><div class="cm-author">'+esc(mine?'You':m.author_name||'Connect member')+'</div>'+(m.reply_to?'<div class="chat-reply">'+esc(q&&!q.hidden_at?(q.author_name+': '+q.body.slice(0,100)):'Earlier message')+'</div>':'')+'<p class="chat-body">'+esc(m.body)+'</p>'+link+'<p class="message-time">'+esc(shortTime(m.created_at))+'</p><div class="chat-actions"><button type="button" class="cm-reaction" data-msg-action="react" data-msg-id="'+esc(m.id)+'" aria-pressed="'+liked+'">'+icon('give')+'<span>Amen'+(rec.length?' · '+rec.length:'')+'</span></button>'+(m.channel!=='notice'||leader()?'<button type="button" data-msg-action="reply" data-msg-id="'+esc(m.id)+'">'+icon('reply')+'<span>Reply</span></button>':'')+'<button type="button" class="chat-more" data-msg-action="more" data-msg-id="'+esc(m.id)+'" aria-label="Message options">'+icon('more')+'</button></div></div></article>';
 }
 function threadHTML(c){
  if(loadedChannel!==c.key)return '<div class="cm-empty"><p>Loading conversation…</p></div>';
  if(!rows.length)return '<div class="cm-empty"><span class="cm-avatar '+c.colour+'">'+icon(c.glyph)+'</span><h2>'+esc(c.title)+'</h2><p>'+esc(c.key==='notice'?'Official notices will appear here.':'Start the conversation with a sample message.')+'</p></div>';
  let lastDay='';return (rows.length>=loadedLimit&&loadedLimit<300?'<div class="cm-older">'+btn('Load earlier messages','older','','secondary','up')+'</div>':'')+rows.map(m=>{const day=dayLabel(m.created_at),separator=day!==lastDay?'<div class="cm-day">'+esc(day)+'</div>':'';lastDay=day;return separator+rowHTML(m,rows)}).join('')
 }
 function attachOptions(){return '<option value="">No attachment</option>'+api.links().filter(l=>api.validLink(l.route)).map(l=>'<option value="'+esc(l.route)+'">'+esc(l.label)+'</option>').join('')}
 function compose(c){
  if(c.key.startsWith('fast-')&&!api.fastOpen?.(Number(c.key.slice(5))))return '<div class="conversation-bottom cm-readonly">This daily discussion is not open yet.</div>';
  if(c.key==='notice'&&!leader())return '<div class="conversation-bottom cm-readonly">'+icon('shield')+' Only authorised leaders can publish announcements.</div>';
  const d=drafts[c.key]||{body:'',link:''};
  return '<form id="cm-compose" class="chat-compose message-composer cm-composer" data-channel="'+c.key+'"><div class="cm-reply-preview" id="cm-reply" '+(!reply?'hidden':'')+'>'+replyHTML()+'</div><div class="cm-attachment"><label for="cm-attach">'+icon('link')+' Attach a sermon, meeting or daily word</label><select class="field" id="cm-attach">'+attachOptions()+'</select></div><div class="composer-row"><label class="visually-hidden" for="cm-compose-text">'+(c.key==='notice'?'Write an announcement':'Write a message')+'</label><textarea class="field" id="cm-compose-text" rows="1" maxlength="1600" required placeholder="'+(c.key==='notice'?'Write an announcement…':'Write a message…')+'">'+esc(d.body)+'</textarea><button type="submit" class="cm-send" aria-label="'+(c.key==='notice'?'Publish announcement':'Send message')+'">'+icon('send')+'</button></div><p class="cm-composer-help">'+(c.key==='notice'?'Publish to all joined pilot participants.':'Sample messages only. Visible to pilot members.')+'</p></form>'
 }
 function conversation(c){return '<div class="conversation-page cm-conversation-page"><div class="conversation-toolbar cm-thread-header"><span class="cm-status" id="cm-status">Private pilot · '+esc(c.key==='notice'?'Church announcements':'Group conversation')+'</span>'+btn('Refresh','refresh','','subtle','refresh')+'</div><section class="message-surface chat-thread" id="cm-thread" aria-label="'+esc(c.title)+'">'+threadHTML(c)+'</section>'+compose(c)+'</div>'}
 function replyHTML(){return reply?'<span>'+esc('Replying to '+reply.author_name+': '+reply.body.slice(0,90))+'</span>'+btn('Cancel','cancel-reply','','subtle','close'):''}
 function settingsPage(){return heading('Message settings','Manage your participation.')+notice()+(api.pushPanel?.()||'')+'<section class="card side-card"><h2>Leave the messaging pilot</h2><p>You will stop seeing and sending messages. Previously shared posts may remain visible until removed.</p>'+btn('Leave messaging pilot','leave','','secondary')+'</section>'}
 function reportsHTML(){return reports.length?reports.map(r=>'<article class="cm-report"><h3>'+esc(reasonLabels[r.reason]||r.reason)+'</h3><p>'+esc(r.connect_messages?.author_name||'Message')+' · '+esc(r.connect_messages?.body||'Message unavailable')+'</p><div class="actions">'+(r.connect_messages&&!r.connect_messages.hidden_at?btn('Hide message','hide',r.message_id,'secondary','shield'):'')+btn('Mark reviewed','resolve',r.message_id,'secondary','check','data-reporter="'+esc(r.reporter_id)+'"')+'</div></article>').join(''):'<p class="empty">No reports to review.</p>'}
 function reportPage(){return heading('Moderation','Review messages reported by approved participants.')+'<section class="card" id="cm-reports">'+reportsHTML()+'</section>'}
 function view(r){if(r!==lastRoute){routeChanged=true;reply=null;const c=routeChannel(r);if(c&&loadedChannel!==c.key){limit=60;rows=[];reactions=[];loadedChannel=''}lastRoute=r}const blocked=gate();if(blocked)return blocked;if(r==='community')return inboxPage();if(r==='notifications')return settingsPage();if(r==='message-reports')return leader()?reportPage():heading('Moderation','Only authorised leaders can review reports.');const c=routeChannel(r);return c?conversation(c):inboxPage()}
 function paintBadge(){
  const n=joined()?inbox.reduce((a,i)=>a+i.unread,0):0;
  document.querySelectorAll('.header-my,nav [data-go="community"]').forEach(a=>{let b=a.querySelector('.cm-nav-count');if(!n){b?.remove();return}if(!b){b=document.createElement('span');b.className='cm-nav-count';a.appendChild(b)}b.textContent=n>99?'99+':String(n);b.setAttribute('aria-label',n+' unread messages')});
 }
 function paintThread(c,force=false){
  const el=document.getElementById('cm-thread');if(!el)return;
  const bottom=el.scrollHeight-el.scrollTop-el.clientHeight<100,oldHeight=el.scrollHeight,oldTop=el.scrollTop;
  const html=threadHTML(c);if(force||el._cmHTML!==html){el.innerHTML=html;el._cmHTML=html;if(force||bottom)el.scrollTop=el.scrollHeight;else el.scrollTop=oldTop}
  const last=rows.filter(m=>!m.hidden_at).at(-1)?.created_at;
  if((force||bottom)&&last&&lastMarked[c.key]!==last){lastMarked[c.key]=last;void transport()?.markRead(c.key,last).catch(()=>{delete lastMarked[c.key]});inbox=inbox.map(i=>i.channel===c.key?{...i,unread:0}:i);paintBadge()}
 }
 function paint(){
  if(!joined())return;
  if(current()==='community'){const el=document.getElementById('cm-inbox');if(el)el.innerHTML=inboxHTML()}
  else if(current()==='message-reports'){const el=document.getElementById('cm-reports');if(el)el.innerHTML=reportsHTML()}
  else {const c=routeChannel(current());if(c&&loadedChannel===c.key)paintThread(c)}
  paintBadge();
 }
 function clear(){rows=[];reactions=[];inbox=[];reports=[];loadedChannel='';reply=null;drafts={};ids={};lastMarked={};limit=60;paintBadge()}
 function accountChanged(a){const key=(a.user?.id||'guest')+':'+Boolean(a.privacy?.accepted&&!a.privacy?.deletion);
  if(key===accountKey)return;accountKey=key;serial++;access={approved:false,joined:false,role:null};status='unknown';working=false;clear();
  if(active())api.render();if(a.user&&a.privacy?.accepted&&!a.privacy?.deletion)void refresh(true);
 }
 async function refresh(force=false){
  if(!transport()||!user()||!api.account()?.privacy?.accepted||api.account()?.privacy?.deletion||document.hidden)return;
  if(inFlight){if(force)rerun=true;return}
  const r=current(),c=routeChannel(r),seq=serial,was=JSON.stringify(access),wasStatus=status;
  if(!force&&Date.now()-lastPoll<(active()?3500:25000))return;lastPoll=Date.now();inFlight=true;error='';
  try{
   const a=await transport().access();if(seq!==serial)return;access=a;status='ready';
   const changed=was!==JSON.stringify(a)||wasStatus!=='ready';
   if(!joined()){clear();if(changed&&active())api.render();return}
   if(changed&&active())api.render();
   const [list,t,reportList]=await Promise.all([transport().inbox(),c?transport().thread(c.key,limit):Promise.resolve(null),r==='message-reports'&&leader()?transport().reports():Promise.resolve(null)]);
   if(seq!==serial||!joined())return;inbox=list;
   if(t&&routeChannel(current())?.key===c.key){const first=loadedChannel!==c.key;rows=t.rows;reactions=t.reactions;loadedChannel=c.key;loadedLimit=limit;paintThread(c,first)}
   if(reportList)reports=reportList;
   paint();
  }catch{if(seq===serial){status='error';access={approved:false,joined:false,role:null};clear();if(active())api.render()}}
  finally{inFlight=false;if(rerun){rerun=false;void refresh(true)}}
 }
 async function transact(fn,done){if(working)return;const seq=serial;working=true;try{await fn();if(seq!==serial)return;await done?.();}catch(e){if(seq===serial)api.toast(String(e?.message||'Unable to complete the request').slice(0,110))}finally{if(seq===serial)working=false}}
 function click(e){
  const b=e.target.closest('[data-msg-action]');if(!b)return false;e.preventDefault();const a=b.dataset.msgAction,id=b.dataset.msgId,c=routeChannel(current());
  if(a==='refresh'){void refresh(true);return true}
  if(a==='join'){void transact(()=>transport().join(true),async()=>{await refresh(true);api.toast('Messaging pilot joined')});return true}
  if(!joined())return true;
  if(a==='leave'){api.openModal('Leave messaging pilot?','<p>You will stop seeing and sending messages. Posts already shared may remain visible.</p>'+btn('Leave','confirm-leave','','primary')+btn('Cancel','cancel','','secondary'));return true}
  if(a==='cancel'){api.closeModal();return true}
  if(a==='confirm-leave'){void transact(()=>transport().join(false),async()=>{api.closeModal();void api.revokePush?.();serial++;working=false;access={...access,joined:false};clear();api.render();await refresh(true);api.toast('You left the messaging pilot')});return true}
  if(a==='older'){limit=Math.min(300,limit+60);void refresh(true);return true}
  const m=rows.find(x=>x.id===id);
  if(a==='reply'&&m&&c){reply=m;const el=document.getElementById('cm-reply');if(el){el.hidden=false;el.innerHTML=replyHTML()}document.getElementById('cm-compose-text')?.focus();return true}
  if(a==='cancel-reply'){reply=null;const el=document.getElementById('cm-reply');if(el){el.hidden=true;el.innerHTML=''}return true}
  if(a==='react'&&m){const liked=reactions.some(x=>x.message_id===id&&x.user_id===user());void transact(()=>transport().react(id,!liked),()=>refresh(true));return true}
  if(a==='more'&&m){api.openModal('Message options','<div class="message-options">'+btn('Copy message','copy',id,'secondary','notes')+(m.author_id!==user()?btn('Report message','report',id,'secondary','shield'):'')+(leader()?btn('Hide message','hide',id,'secondary','shield'):'')+'</div>');return true}
  if(a==='copy'&&m){api.closeModal();api.copy(m.body,'Message copied');return true}
  if(a==='report'&&m){api.openModal('Report message','<p>Church leaders will review the report. If there is immediate danger, contact emergency services.</p><label for="cm-reason">Reason</label><select class="field" id="cm-reason">'+Object.entries(reasonLabels).map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join('')+'</select>'+btn('Send report','confirm-report',id,'primary','shield'));return true}
  if(a==='confirm-report'){const reason=document.getElementById('cm-reason')?.value;if(reason)void transact(()=>transport().report(id,reason),async()=>{api.closeModal();api.toast('Report sent for review')});return true}
  if((a==='hide'||a==='restore')&&leader()){void transact(()=>transport().moderate(id,a==='hide'),async()=>{api.closeModal();await refresh(true);api.toast(a==='hide'?'Message hidden':'Message restored')});return true}
  if(a==='resolve'&&leader()){void transact(()=>transport().resolve(id,b.dataset.reporter),()=>refresh(true));return true}
  return true;
 }
 function submit(e){if(e.target.id!=='cm-compose')return false;e.preventDefault();const c=routeChannel(current()),field=document.getElementById('cm-compose-text');if(!joined()||!c||!field||working)return true;
  const body=field.value.trim(),link=document.getElementById('cm-attach')?.value||'';if(!body)return true;if(!ids[c.key])ids[c.key]=crypto.randomUUID();const id=ids[c.key],r=reply?.id||null,btn=e.target.querySelector('.cm-send');if(btn)btn.disabled=true;
  void transact(()=>transport().send(c.key,body,r,link,id),async()=>{delete ids[c.key];drafts[c.key]={body:'',link:''};reply=null;if(routeChannel(current())?.key===c.key){api.render();await refresh(true);const thread=document.getElementById('cm-thread');if(thread)thread.scrollTop=thread.scrollHeight}api.toast(c.key==='notice'?'Announcement published':'Message sent')}).finally(()=>{if(btn?.isConnected)btn.disabled=false});return true
 }
 function input(e){const c=routeChannel(current());if(!c)return;const field=e.target;if(field.id==='cm-compose-text'||field.id==='cm-attach'){const d=drafts[c.key]||{body:'',link:''};const next=field.id==='cm-compose-text'?{...d,body:field.value}:{...d,link:field.value};if(next.body!==d.body||next.link!==d.link)delete ids[c.key];drafts[c.key]=next;if(field.id==='cm-compose-text'){field.style.height='auto';field.style.height=Math.min(field.scrollHeight,135)+'px'}}}
 function rendered(){
  const r=current(),c=routeChannel(r),entering=routeChanged;routeChanged=false;
  if(joined()&&c){const select=document.getElementById('cm-attach');if(select&&drafts[c.key]?.link)select.value=drafts[c.key].link;else if(select&&c.key.startsWith('fast-')&&api.fastOpen?.(Number(c.key.slice(5))))select.value='fast-day-'+c.key.slice(5);const el=document.getElementById('cm-thread');if(el)el.scrollTop=el.scrollHeight}
  paintBadge();if(active())void refresh(entering);
 }
 return{view,click,submit,input,rendered,refresh,accountChanged,joined,isRoute,conversation:r=>joined()&&!!routeChannel(r),badge:paintBadge};
}
root.ConnectMessagesUI={create,isRoute,CHANNELS};
if(typeof module!=='undefined')module.exports=root.ConnectMessagesUI;
})(typeof window!=='undefined'?window:globalThis);
