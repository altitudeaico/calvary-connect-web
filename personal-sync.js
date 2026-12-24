/* Account-scoped sync. Independent items, durable pending changes and explicit conflicts. */
(function(root){
  'use strict';
  const noteNames=['note','devotionalNote','prayerNote','studyNote','novNote'];
  const date='[0-9]{2}-[a-z]{3}-[0-9]{4}';
  const notePattern=new RegExp('^note:(?:note|devotionalNote|prayerNote|studyNote|novNote|sermonNote-'+date+')$');
  const boolPattern=new RegExp('^(?:sermon:'+date+'|media:[a-zA-Z0-9_-]{1,128}|progress:(?:sermon-'+date+'|devotional-preview)|meeting:(?:sun|wed|fri)|pref:(?:announcements|meetings|chat))$');
  const valid=(key,v)=>notePattern.test(key)?typeof v==='string'&&v.length<=20000:boolPattern.test(key)&&typeof v==='boolean';
  const fallback=k=>notePattern.test(k)?'':k==='pref:announcements'||k==='pref:meetings';
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const copy=o=>JSON.parse(JSON.stringify(o));
  const uniq=a=>[...new Set(a)];
  function flatten(s){
    const out={};
    function put(k,v){if(valid(k,v))out[k]=v}
    for(const k of noteNames)put('note:'+k,s[k]||'');
    for(const k of Object.keys(s))if(k.startsWith('sermonNote-'))put('note:'+k,s[k]);
    put('sermon:13-dec-2026',!!s.saved);put('sermon:29-nov-2026',!!s.novSaved);
    for(const i of s.roundupSaved||[])put('sermon:'+i,true);
    for(const i of s.feedLiked||[])put('media:'+i,true);
    for(const i of s.events||[])put('meeting:'+i,true);
    put('progress:devotional-preview',!!s.completed);
    for(const i of s.studyCompleted||[])put('progress:sermon-'+i,true);
    for(const k of ['announcements','meetings','chat'])put('pref:'+k,typeof s.notificationPrefs?.[k]==='boolean'?s.notificationPrefs[k]:fallback('pref:'+k));
    return out;
  }
  function setItem(s,key,value){
    if(!valid(key,value))return;
    const [type,id]=key.split(':');
    function member(name,i){const a=Array.isArray(s[name])?s[name]:[];s[name]=value?uniq([...a,i]):a.filter(x=>x!==i)}
    if(type==='note')s[id]=value;
    else if(type==='sermon'){
      if(id==='13-dec-2026')s.saved=value;
      else if(id==='29-nov-2026')s.novSaved=value;
      else member('roundupSaved',id);
    }else if(type==='media')member('feedLiked',id);
    else if(type==='meeting')member('events',id);
    else if(type==='progress')id==='devotional-preview'?s.completed=value:member('studyCompleted',id.slice(7));
    else if(type==='pref')s.notificationPrefs={...s.notificationPrefs,[id]:value};
  }
  const journalKey=id=>'calvary-connect-sync-v1:'+id;
  function create({id,storage,transport,getState,apply,onStatus=()=>{},delay=800,online=()=>true}){
    let stopped=false,running=false,timer=null,status='loading',storageError=false,last=flatten(getState());
    // A signed-in account's own existing local data is eligible. Guest data is never passed in.
    let journal={known:{},pending:{},initialised:false};
    try{const data=JSON.parse(storage.getItem(journalKey(id))||'null');if(data&&data.known&&data.pending)journal=data}catch{storageError=true}
    const notify=()=>{if(!stopped)onStatus({status:storageError?'storage-error':status,pending:Object.keys(journal.pending).length,conflicts:Object.entries(journal.pending).filter(([,p])=>p.conflict).map(([key,p])=>({key,local:p.value,cloud:p.conflict.value,revision:p.conflict.revision}))})};
    function save(){try{storage.setItem(journalKey(id),JSON.stringify(journal));storageError=false;return true}catch{storageError=true;return false}}
    if(!journal.initialised){
      for(const [key,value] of Object.entries(last))if(value!==fallback(key))journal.pending[key]={value,base:0};
      journal.initialised=true;save();
    }
    // Recovery after a browser restart: the persisted journal wins over cache.
    // Restore server-known values then pending drafts, regardless of the local cache's age.
    const recover={};for(const [k,r] of Object.entries(journal.known))if(valid(k,r.value))recover[k]=r.value;
    for(const [k,p] of Object.entries(journal.pending))if(valid(k,p.value))recover[k]=p.value;
    if(Object.keys(recover).length)apply(recover);last=flatten(getState());
    function schedule(ms=delay){if(stopped)return;clearTimeout(timer);timer=setTimeout(()=>{timer=null;void sync()},ms)}
    function capture(){
      if(stopped)return false;
      const next=flatten(getState());let changed=false;
      for(const k of new Set([...Object.keys(last),...Object.keys(next)])){
        const value=own(next,k)?next[k]:fallback(k),before=own(last,k)?last[k]:fallback(k);
        if(value===before)continue;
        const old=journal.pending[k];journal.pending[k]={value,base:old?.base??journal.known[k]?.revision??0,...(old?.conflict?{conflict:old.conflict}:{})};changed=true;
      }
      last=next;if(changed){save();status='pending';notify();schedule()}return !storageError;
    }
    function reconcile(row,updates){
      const k=row.item_key,v=row.value,rev=Number(row.revision);
      if(!valid(k,v)||!Number.isSafeInteger(rev)||rev<1)return;
      journal.known[k]={value:v,revision:rev};
      const p=journal.pending[k];
      if(!p){if((own(last,k)?last[k]:fallback(k))!==v)updates[k]=v;return}
      if(p.value===v){delete journal.pending[k];if((own(last,k)?last[k]:fallback(k))!==v)updates[k]=v}
      else if(p.base!==rev)p.conflict={value:v,revision:rev};
      else delete p.conflict;
    }
    function adopt(updates){
      if(Object.keys(updates).length){apply(updates);last=flatten(getState())}
    }
    async function sync(){
      if(stopped||running)return;
      if(!online()){status='offline';notify();return}
      clearTimeout(timer);timer=null;running=true;status='syncing';notify();
      try{
        const rows=await transport.read(id);if(stopped)return;
        const updates={};for(const row of rows)reconcile(row,updates);
        adopt(updates);save();
        for(const key of Object.keys(journal.pending)){
          if(stopped)return;
          const p=journal.pending[key];if(!p||p.conflict||!valid(key,p.value))continue;
          const sent=copy(p);
          const row=await transport.write(id,key,sent.value,sent.base);
          if(stopped)return;
          if(!row){
            // Pull again to show the conflicting server version, never blindly overwrite.
            const fresh=await transport.read(id);if(stopped)return;
            const u={};for(const r of fresh)reconcile(r,u);adopt(u);save();continue;
          }
          if(row.item_key!==key||!valid(key,row.value)||!Number.isSafeInteger(Number(row.revision)))throw Error('Malformed sync reply');
          const rev=Number(row.revision),current=journal.pending[key];
          journal.known[key]={value:row.value,revision:rev};
          if(current&&current.value===sent.value)delete journal.pending[key];
          else if(current){current.base=rev;delete current.conflict}
          save();
        }
        if(stopped)return;
        status=Object.values(journal.pending).some(p=>p.conflict)?'conflict':Object.keys(journal.pending).length?'pending':'synced';
        if(Object.values(journal.pending).some(p=>!p.conflict))schedule(500);
      }catch{if(!stopped){status=online()?'error':'offline';schedule(15000)}}
      finally{running=false;notify()}
    }
    function resolve(key,choice,expectedRevision){
      const p=journal.pending[key];if(stopped||!p?.conflict||p.conflict.revision!==expectedRevision)return false;
      if(choice==='cloud'){const v=p.conflict.value;delete journal.pending[key];adopt({[key]:v})}
      else if(choice==='device'){p.base=p.conflict.revision;delete p.conflict}
      else return false;
      save();status='pending';notify();schedule(0);return true;
    }
    function stop(){stopped=true;clearTimeout(timer)}
    notify();return {capture,sync,resolve,stop,getStatus:()=>({status:storageError?'storage-error':status,pending:Object.keys(journal.pending).length,conflicts:Object.entries(journal.pending).filter(([,p])=>p.conflict).map(([key,p])=>({key,local:p.value,cloud:p.conflict.value,revision:p.conflict.revision}))})};
  }
  root.ConnectPersonalSync=Object.freeze({create,flatten,setItem,valid,fallback,journalKey});
})(typeof window==='undefined'?globalThis:window);
