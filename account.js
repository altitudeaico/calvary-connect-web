/* Independent, passwordless Connect identity. No CRM access or credentials. */
(function(root){
  'use strict';
  function validConfig(c){
    if (!c || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(c.publishableKey||'')) return false;
    try { const u=new URL(c.url);return u.protocol==='https:'&&/^[a-z0-9]+\.supabase\.co$/.test(u.hostname)&&u.pathname==='/'&&!u.search&&!u.hash&&!u.username&&!u.password; } catch { return false; }
  }
  function createAccount(config,sdk,location,onChange=()=>{}){
    const configured=validConfig(config)&&!!sdk?.createClient;
    const enabled=provider=>configured&&(provider==='email'?config.emailCodeEnabled===true:['google','apple'].includes(provider)&&Array.isArray(config.providers)&&config.providers.includes(provider));
    const client=configured?sdk.createClient(config.url,config.publishableKey,{auth:{
      flowType:'pkce',detectSessionInUrl:true,persistSession:true,autoRefreshToken:true,storageKey:'calvary-connect-auth-v1'
    }}):null;
    const ACCOUNT_VERSION='2027-beta-2', SYNC_VERSION='2027-beta-1';
    const newsletterEnabled=configured&&config.newsletterEnabled===true;
    const model={newsletterEnabled,newsletter:{available:false,state:'unknown'},privacy:null,configured,phase:configured?'checking':'guest',user:null,profile:null,profileError:false,busy:false,message:'',email:'',step:'methods',intent:'signin',resendAt:0};
    let generation=0, listener=null, eventGeneration=0, newsletterSeq=0;
    const notify=()=>onChange({...model});
    const patch=v=>{Object.assign(model,v);notify()};
    const signOutState=()=>{generation++;eventGeneration++;newsletterSeq++;patch({newsletter:{available:false,state:'unknown'},user:null,profile:null,privacy:null,profileError:false,phase:'guest',busy:false,step:'methods',email:'',resendAt:0,message:''})};
    const displayName=u=>String(u?.user_metadata?.full_name||u?.user_metadata?.name||'').trim().slice(0,80);
    async function refreshUser(session){
      if(!session){signOutState();return}
      const seq=++generation, expected=session.user?.id;
      if(model.user&&model.user.id!==expected)patch({newsletter:{available:false,state:'unknown'},user:null,profile:null,privacy:null,phase:'checking'});
      try{
        const {data,error}=await client.auth.getUser();
        if(seq!==generation)return;
        if(error||!data?.user||data.user.id!==expected){patch({user:null,profile:null,privacy:null,phase:'guest',busy:false,message:'We could not verify your sign-in. Please try again.'});return}
        const user=data.user;
        // The identity is verified by Supabase. No profile or personal storage is
        // activated until the person records their own account decision.
        const id=user.id, same=model.user?.id===id;
        patch({user:{id,email:user.email||''},phase:'signed-in',busy:false,message:'',email:'',step:'methods',...(same?{}:{privacy:null,profile:null,newsletter:{available:false,state:'unknown'}})});
        const privacy=await readPrivacy(id);
        if(seq!==generation||model.user?.id!==id)return;
        patch({privacy,profileError:false});
        if(privacy.accepted&&!privacy.deletion){await loadProfile(id,displayName(user),seq);if(seq===generation&&!model.busy)void newsletterAction('status');}
        else if(!privacy.deletion&&seq===generation&&!model.busy)void newsletterAction('availability');
      }catch{if(seq===generation)patch(model.user?{privacy:null,profileError:true,busy:false,message:'Your privacy settings could not load. Cloud notes are paused.'}:{phase:'guest',user:null,profile:null,privacy:null,busy:false,message:'We could not verify your sign-in. Please try again.'})}
    }
    async function readPrivacy(id){
      const decisions=await Promise.all(['account','sync','deletion','sync_withdrawal','sync_reset'].map(async kind=>{
        const {data,error}=await client.from('connect_privacy_events').select('event_id,decision,policy_version').eq('user_id',id).eq('kind',kind).order('event_id',{ascending:false}).limit(1).maybeSingle();
        if(error)throw error;return data;
      }));
      const [account,sync,deletion,withdrawal,reset]=decisions;
      const withdrawn=!!withdrawal&&Number(withdrawal.event_id)>Number(reset?.event_id||0);
      const accepted=account?.decision==='accepted'&&[ACCOUNT_VERSION,SYNC_VERSION].includes(account.policy_version);
      return {accepted,sync:accepted&&sync?.decision==='enabled'&&sync.policy_version===SYNC_VERSION&&Number(sync.event_id)>Number(reset?.event_id||0)&&!withdrawn&&!deletion,withdrawn,deletion:deletion?.decision==='requested'};
    }
    async function loadProfile(id,name,seq){
      const {error:insertError}=await client.from('connect_profiles').upsert({user_id:id,display_name:name},{onConflict:'user_id',ignoreDuplicates:true});
      if(seq!==generation||model.user?.id!==id)return;
      if(insertError)throw insertError;
      const {data:profile,error}=await client.from('connect_profiles').select('display_name').eq('user_id',id).single();
      if(seq!==generation||model.user?.id!==id)return;
      if(error)throw error;
      patch({profile,profileError:false});
    }
    async function recordPrivacy(kind,decision,confirmed=false){
      const id=model.user?.id, seq=generation;
      if(!client||!id||model.busy||confirmed!==true)return false;
      if(![['account','accepted'],['sync','enabled'],['sync','withdrawn'],['deletion','requested']].some(x=>x[0]===kind&&x[1]===decision))return false;
      if(kind==='sync'&&(!model.privacy?.accepted||model.privacy?.deletion||model.privacy?.withdrawn))return false;
      if(kind==='account'&&model.privacy?.deletion)return false;
      patch({busy:true,message:''});
      try{
        const {error}=await client.from('connect_privacy_events').insert({user_id:id,kind:kind==='sync'&&decision==='withdrawn'?'sync_withdrawal':kind,decision,policy_version:kind==='account'?ACCOUNT_VERSION:SYNC_VERSION});
        if(error)throw error;
        const privacy=await readPrivacy(id);
        if(model.user?.id!==id||seq!==generation)return false;
        patch({privacy,busy:false,message:kind==='deletion'?'Your account deletion request has been recorded.':kind==='sync'?(privacy.sync?'Cloud sync is on.':'Cloud sync is off.'): 'Your account preferences are saved.'});
        if(kind==='account'&&privacy.accepted&&!privacy.deletion){
          const {data,error}=await client.auth.getUser();
          if(error||data?.user?.id!==id)throw Error('Account changed');
          await loadProfile(id,displayName(data.user),seq);
        }
        return true;
      }catch{if(model.user?.id===id&&seq===generation)patch({busy:false,privacy:null,profileError:true,message:'We could not confirm your privacy choice. Cloud sync is paused. Sign out and back in to check.'});return false}
    }
    async function newsletterAction(action){
      const id=model.user?.id;
      if(!newsletterEnabled||!client?.functions||!id||!model.privacy||model.privacy.deletion||!['availability','status','subscribe','account_only','unsubscribe'].includes(action))return false;
      if(action!=='availability'&&!model.privacy.accepted)return false;
      const changing=['subscribe','account_only','unsubscribe'].includes(action);
      if(changing&&!model.newsletter.available)return false;
      if(model.busy)return false;
      const seq=++newsletterSeq;
      if(changing)patch({busy:true,message:'',newsletter:{available:true,state:'pending'}});
      else if(action==='availability')patch({newsletter:{available:false,state:'checking'}});
      try{
        const {data,error}=await client.functions.invoke('connect-newsletter',{body:{action,version:'2027-newsletter-1'}});
        if(seq!==newsletterSeq||model.user?.id!==id||model.privacy?.deletion)return false;
        if(error||!data||!['unknown','not_set','pending','failed','on','off','suppressed'].includes(data.state))throw Error('Email status not confirmed');
        patch({newsletter:{available:data.available===true,state:data.state},...(changing?{busy:false,message:!data.available?'Email updates are not ready yet. Your account is saved.':data.state==='on'?'Email updates are on.':data.state==='off'?'Your email preference is saved.':data.state==='suppressed'?'Email updates remain paused because of a previous opt-out.':data.state==='pending'?'Your email preference is being checked.':'We could not confirm your email preference. Please try again.'}:{})});
        return data.available===true&&(action==='availability'||['on','off','suppressed'].includes(data.state));
      }catch{if(seq===newsletterSeq&&model.user?.id===id)patch({newsletter:{available:false,state:'unknown'},...(changing?{busy:false,message:'We could not confirm your email preference. Please try again.'}:{})});return false}
    }
    async function finishSignup(choice){
      const id=model.user?.id, ready=newsletterEnabled&&model.newsletter.available;
      if(!id||model.privacy?.accepted||!['subscribe','account_only'].includes(choice)||(choice==='subscribe'&&!ready))return false;
      if(!await recordPrivacy('account','accepted',true)||model.user?.id!==id)return false;
      if(ready)return newsletterAction(choice);
      if(newsletterEnabled)void newsletterAction('status');
      return true;
    }
    function start(){
      if(!client){notify();return}
      // Do not await Supabase calls inside an onAuthStateChange callback; avoid lock contention.
      const r=client.auth.onAuthStateChange((event,session)=>{
        if(event==='SIGNED_OUT'||!session){signOutState();return}
        if(model.user&&model.user.id!==session.user?.id)patch({newsletter:{available:false,state:'unknown'},user:null,profile:null,privacy:null,phase:'checking'});
        const eventSeq=++eventGeneration;setTimeout(()=>{if(eventSeq===eventGeneration)refreshUser(session)},0);
      });
      listener=r.data.subscription;
    }
    function methodChoice(){if(model.busy)return;patch({step:'methods',email:'',message:'',resendAt:0})}
    function emailChoice(intent='signin'){if(!enabled('email')||model.busy||model.user)return;patch({step:'email',intent:intent==='signup'?'signup':'signin',email:'',resendAt:0,message:''})}
    async function oauth(provider){
      if(!enabled(provider)||model.busy||model.user)return false;
      patch({busy:true,message:''});
      try{
        // The PKCE callback uses this exact site origin, never an attacker-controlled return URL.
        const redirectTo=new URL('/',location.origin).href;
        const {error}=await client.auth.signInWithOAuth({provider,options:{redirectTo}});
        if(error)throw error;
        return true;
      }catch{patch({busy:false,message:'Sign-in could not be opened. Try again or choose another option.'});return false}
    }
    async function requestCode(raw){
      if(!enabled('email')||model.busy||model.user)return false;
      const email=String(raw||'').trim();
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254){patch({message:'Enter a valid email address.'});return false}
      if(model.step==='code'&&Date.now()<model.resendAt){patch({message:'Please wait a minute before requesting another code.'});return false}
      patch({busy:true,message:'',email});
      try{
        const {error}=await client.auth.signInWithOtp({email,options:{shouldCreateUser:model.intent==='signup'}});
        if(error)throw error;
        patch({step:'code',busy:false,resendAt:Date.now()+60000,message:'Check your inbox for your sign-in code.'});return true;
      }catch{patch({busy:false,message:'We could not send a code. Check your email address and try again shortly.'});return false}
    }
    async function verifyCode(raw){
      if(!enabled('email')||model.busy||model.user||model.step!=='code'||!model.email)return false;
      const token=String(raw||'').trim();
      if(!/^\d{6}$/.test(token)){patch({message:'Enter the six-digit code from your email.'});return false}
      patch({busy:true,message:''});
      try{
        const {data,error}=await client.auth.verifyOtp({email:model.email,token,type:'email'});
        if(error||!data?.session)throw error||new Error('Missing session');
        await refreshUser(data.session);
        return !!model.user;
      }catch{patch({busy:false,message:'That code did not work. Check it or request another one.'});return false}
    }
    async function saveName(raw){
      const id=model.user?.id;if(!client||!id||model.busy||!model.privacy?.accepted||model.privacy?.deletion)return false;
      const name=String(raw||'').trim().slice(0,80);patch({busy:true,message:''});
      try{
        const {data,error}=await client.from('connect_profiles').update({display_name:name}).eq('user_id',id).select('display_name').single();
        if(model.user?.id!==id)return false;
        if(error)throw error;
        patch({profile:data,profileError:false,busy:false,message:'Name saved.'});return true;
      }catch{if(model.user?.id===id)patch({busy:false,message:'We could not save your name. Try again.'});return false}
    }
    async function signOut(){
      if(!client||!model.user||model.busy)return false;patch({busy:true,message:''});
      try{const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;signOutState();return true}
      catch{patch({busy:false,message:'Sign-out did not complete. Please try again.'});return false}
    }
    // The sync transport never exposes the client or accepts a caller-selected account.
    const personalTransport={
      async read(id){
        if(!client||model.user?.id!==id||!model.privacy?.sync)throw Error('Cloud sync not enabled');
        const privacy=await readPrivacy(id);
        if(model.user?.id!==id)throw Error('Account changed');
        if(!privacy.sync){patch({privacy});throw Error('Cloud sync not enabled')}
        const rows=[];for(let from=0;;from+=250){
          if(model.user?.id!==id)throw Error('Account changed');
          const {data,error}=await client.from('connect_personal_items').select('item_key,value,revision').eq('user_id',id).order('item_key').range(from,from+249);
          if(error||model.user?.id!==id)throw error||Error('Account changed');
          rows.push(...(data||[]));if(!data||data.length<250)break;
        }return rows;
      },
      async write(id,key,value,revision){
        if(!client||model.user?.id!==id||!model.privacy?.sync)throw Error('Cloud sync not enabled');
        const {data,error}=await client.rpc('connect_write_personal_item',{p_user_id:id,p_key:key,p_value:value,p_expected_revision:revision});
        if(error||model.user?.id!==id)throw error||Error('Account changed');return data?.[0]||null;
      }
    };
    const pushTransport=client?async body=>{
      const id=model.user?.id;if(!id||!client.functions)throw Error('Sign in first.');
      if(body.action!=='disable'&&(!model.privacy?.accepted||model.privacy?.deletion))throw Error('Confirm your account first.');
      const {data,error}=await client.functions.invoke('connect-push',{body});
      if(model.user?.id!==id)throw Error('Account changed.');
      if(error||!data){let m='Notification service unavailable. Try again.';try{const v=await error?.context?.json();if(typeof v?.error==='string')m=v.error}catch{}throw Error(m)}
      return data;
    }:null;
    const fastTransport=client?{
      async list(){const {data,error}=await client.from('connect_fast_days').select('day,title,scripture,message,video_id,study_guide,prayer_points,published').order('day');if(error)throw error;return data||[]},
      async leader(){if(!model.user?.id||!model.privacy?.accepted||model.privacy?.deletion)return false;const {data,error}=await client.rpc('connect_message_role');return !error&&data==='leader'},
      async save(row){const id=model.user?.id;if(!id||!model.privacy?.accepted||model.privacy?.deletion)throw Error('Sign in with an approved leader account.');const {data,error}=await client.from('connect_fast_days').upsert(row,{onConflict:'day'}).select('day').single();if(error||model.user?.id!==id||!data)throw Error('Could not save. Check your access and required fields.');return data}
    }:null;
    const messagingTransport=typeof ConnectMessagesData!=="undefined"&&client?ConnectMessagesData.create(client,()=>model):null;
    return {model,enabled,start,methodChoice,emailChoice,oauth,requestCode,verifyCode,saveName,signOut,recordPrivacy,finishSignup,newsletterAction,personalTransport,messagingTransport,pushTransport,fastTransport,dispose:()=>{generation++;eventGeneration++;listener?.unsubscribe()}};
  }
  const guestKey='calvary-hope-prototype-v1';
  function storageKey(user){return user?.id?'calvary-connect-device-v1:'+user.id:guestKey}
  // Shared with tests without starting a client or retrieving credentials.
  root.ConnectAccount=Object.freeze({createAccount,validConfig,storageKey,VERSION:'2027-beta-2',SYNC_VERSION:'2027-beta-1'});
})(typeof window==='undefined'?globalThis:window);
