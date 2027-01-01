/* Account-scoped transport. The existing Supabase client is used; RLS is authoritative. */
(function(root){
 'use strict';
 const CHANNELS=['notice','church','study'];
 const reasons=['inappropriate','privacy','safeguarding','spam','other'];
 const validChannel=c=>{if(!CHANNELS.includes(c)&&!/^fast-([1-9]|1[0-9]|2[01])$/.test(c))throw Error('Invalid conversation');};
 function create(client,getAccount){
  function identity(){const a=getAccount();if(!client||!a?.user?.id||!a.privacy?.accepted||a.privacy?.deletion)throw Error('Sign in and confirm your account first');return a.user.id}
  async function query(builder,id){
   const result=await builder;if(identity()!==id)throw Error('Account changed');
   if(result.error)throw Error(result.error.message||'Request failed');return result;
  }
  async function access(){
   const id=identity();
   const {data:m}=await query(client.from('connect_message_members').select('role').eq('user_id',id).maybeSingle(),id);
   if(!m)return {approved:false,joined:false,role:null};
   const {data:p}=await query(client.from('connect_message_participation').select('active').eq('user_id',id).maybeSingle(),id);
   return {approved:true,joined:p?.active===true,role:m.role};
  }
  async function join(active){
   const id=identity();if(active!==true&&active!==false)throw Error('Choose whether to join');
   if(active){
    const {data}=await query(client.from('connect_message_participation').select('user_id').eq('user_id',id).maybeSingle(),id);
    if(data)await query(client.from('connect_message_participation').update({active:true}).eq('user_id',id),id);
    else await query(client.from('connect_message_participation').insert({user_id:id,active:true}),id);
   }else await query(client.from('connect_message_participation').update({active:false}).eq('user_id',id),id);
   return access();
  }
  const pick='id,channel,author_id,author_name,body,reply_to,link_route,created_at,hidden_at';
  async function inbox(){
   const id=identity();const {data:reads}=await query(client.from('connect_message_reads').select('channel,last_seen_at').eq('user_id',id),id);
   return Promise.all(CHANNELS.map(async channel=>{
    const lastRead=reads?.find(r=>r.channel===channel)?.last_seen_at||'1970-01-01T00:00:00Z';
    const [latest,count]=await Promise.all([query(client.from('connect_messages').select(pick).eq('channel',channel).is('hidden_at',null).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(1).maybeSingle(),id),
      query(client.from('connect_messages').select('id',{count:'exact',head:true}).eq('channel',channel).is('hidden_at',null).gt('created_at',lastRead).neq('author_id',id),id)]);
    return{channel,last:latest.data||null,unread:count.count||0};
   }));
  }
  async function thread(channel,limit=60){
   validChannel(channel);const id=identity();
   const {data}=await query(client.from('connect_messages').select(pick).eq('channel',channel).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(Math.min(300,Math.max(60,limit))),id);
   const rows=(data||[]).reverse(),ids=rows.filter(m=>!m.hidden_at).map(m=>m.id);
   const reactions=ids.length?(await query(client.from('connect_message_reactions').select('message_id,user_id').in('message_id',ids).limit(1000),id)).data||[]:[];
   return{rows,reactions};
  }
  async function send(channel,body,reply,link,messageId){
   validChannel(channel);const id=identity();body=String(body||'').trim();if(!body||body.length>1600)throw Error('Write a message of 1 to 1,600 characters');
   if(!/^[0-9a-f-]{36}$/i.test(messageId))throw Error('Invalid message ID');
   try{await query(client.from('connect_messages').insert({id:messageId,channel,body,reply_to:reply||null,link_route:link||null}),id)}
   catch(err){const {data}=await query(client.from('connect_messages').select('id,author_id,channel,body,reply_to,link_route').eq('id',messageId).maybeSingle(),id);
    if(!data||data.author_id!==id||data.channel!==channel||data.body!==body||data.reply_to!==(reply||null)||data.link_route!==(link||null))throw err;}
   return messageId;
  }
  async function markRead(channel,last){validChannel(channel);const id=identity();if(!last)return;const {data}=await query(client.from('connect_message_reads').select('last_seen_at').eq('user_id',id).eq('channel',channel).maybeSingle(),id);
   if(data){if(new Date(data.last_seen_at)<new Date(last))await query(client.from('connect_message_reads').update({last_seen_at:last}).eq('user_id',id).eq('channel',channel).lt('last_seen_at',last),id)}
   else{try{await query(client.from('connect_message_reads').insert({user_id:id,channel,last_seen_at:last}),id)}catch{await query(client.from('connect_message_reads').update({last_seen_at:last}).eq('user_id',id).eq('channel',channel).lt('last_seen_at',last),id)}}}
  async function react(messageId,active){
   const id=identity();if(active){await query(client.from('connect_message_reactions').insert({message_id:messageId}),id)}
   else await query(client.from('connect_message_reactions').delete().eq('message_id',messageId).eq('user_id',id),id);
  }
  async function report(messageId,reason){if(!reasons.includes(reason))throw Error('Choose a reason');const id=identity();await query(client.from('connect_message_reports').insert({message_id:messageId,reason}),id)}
  async function reports(){const id=identity();const {data}=await query(client.from('connect_message_reports').select('message_id,reporter_id,reason,created_at,resolved_at,connect_messages(body,author_name,channel,hidden_at)').is('resolved_at',null).order('created_at',{ascending:false}).limit(100),id);return data||[]}
  async function moderate(messageId,hide){const id=identity();const {data}=await query(client.from('connect_messages').update({hidden_at:hide?new Date().toISOString():null}).eq('id',messageId).select('id').maybeSingle(),id);if(!data)throw Error('Not authorised to moderate')}
  async function resolve(messageId,reporterId){const id=identity();const {data}=await query(client.from('connect_message_reports').update({resolved_at:new Date().toISOString()}).eq('message_id',messageId).eq('reporter_id',reporterId).select('message_id').maybeSingle(),id);if(!data)throw Error('Not authorised to resolve')}
  return {access,join,inbox,thread,send,markRead,react,report,reports,moderate,resolve};
 }
 root.ConnectMessagesData={create,CHANNELS};
 if(typeof module!=='undefined')module.exports=root.ConnectMessagesData;
})(typeof window!=='undefined'?window:globalThis);
