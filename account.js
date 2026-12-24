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
    const model={configured,phase:configured?'checking':'guest',user:null,profile:null,profileError:false,busy:false,message:'',email:'',step:'methods',intent:'signin',resendAt:0};
    let generation=0, listener=null, eventGeneration=0;
    const notify=()=>onChange({...model});
    const patch=v=>{Object.assign(model,v);notify()};
    const signOutState=()=>{generation++;eventGeneration++;patch({user:null,profile:null,profileError:false,phase:'guest',busy:false,step:'methods',email:'',resendAt:0,message:''})};
    const displayName=u=>String(u?.user_metadata?.full_name||u?.user_metadata?.name||'').trim().slice(0,80);
    async function refreshUser(session){
      if(!session){signOutState();return}
      const seq=++generation, expected=session.user?.id;
      if(model.user&&model.user.id!==expected)patch({user:null,profile:null,phase:'checking'});
      try{
        const {data,error}=await client.auth.getUser();
        if(seq!==generation)return;
        if(error||!data?.user||data.user.id!==expected){patch({user:null,profile:null,phase:'guest',busy:false,message:'We could not verify your sign-in. Please try again.'});return}
        const user=data.user;
        // Only the identity verified by Supabase, not editable metadata, is used as the key.
        patch({user:{id:user.id,email:user.email||''},phase:'signed-in',busy:false,message:'',email:'',step:'methods'});
        // Insert on first sign-in only. Existing names are never overwritten by provider metadata.
        const {error:insertError}=await client.from('connect_profiles').upsert(
          {user_id:user.id,display_name:displayName(user)},{onConflict:'user_id',ignoreDuplicates:true});
        if(seq!==generation)return;
        if(insertError)throw insertError;
        const {data:profile,error:readError}=await client.from('connect_profiles').select('display_name').eq('user_id',user.id).single();
        if(seq!==generation)return;
        if(readError)throw readError;
        patch({profile,profileError:false});
      }catch{if(seq===generation)patch(model.user?{profileError:true}:{phase:'guest',user:null,profile:null,busy:false,message:'We could not verify your sign-in. Please try again.'})}
    }
    function start(){
      if(!client){notify();return}
      // Do not await Supabase calls inside an onAuthStateChange callback; avoid lock contention.
      const r=client.auth.onAuthStateChange((event,session)=>{
        if(event==='SIGNED_OUT'||!session){signOutState();return}
        if(model.user&&model.user.id!==session.user?.id)patch({user:null,profile:null,phase:'checking'});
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
      const id=model.user?.id;if(!client||!id||model.busy)return false;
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
        if(!client||model.user?.id!==id)throw Error('Not signed in');
        const rows=[];for(let from=0;;from+=250){
          if(model.user?.id!==id)throw Error('Account changed');
          const {data,error}=await client.from('connect_personal_items').select('item_key,value,revision').eq('user_id',id).order('item_key').range(from,from+249);
          if(error||model.user?.id!==id)throw error||Error('Account changed');
          rows.push(...(data||[]));if(!data||data.length<250)break;
        }return rows;
      },
      async write(id,key,value,revision){
        if(!client||model.user?.id!==id)throw Error('Not signed in');
        const {data,error}=await client.rpc('connect_write_personal_item',{p_user_id:id,p_key:key,p_value:value,p_expected_revision:revision});
        if(error||model.user?.id!==id)throw error||Error('Account changed');return data?.[0]||null;
      }
    };
    return {model,enabled,start,methodChoice,emailChoice,oauth,requestCode,verifyCode,saveName,signOut,personalTransport,dispose:()=>{generation++;eventGeneration++;listener?.unsubscribe()}};
  }
  const guestKey='calvary-hope-prototype-v1';
  function storageKey(user){return user?.id?'calvary-connect-device-v1:'+user.id:guestKey}
  // Shared with tests without starting a client or retrieving credentials.
  root.ConnectAccount=Object.freeze({createAccount,validConfig,storageKey});
})(typeof window==='undefined'?globalThis:window);
