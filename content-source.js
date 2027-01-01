/* Read-only bridge to Calvary's existing, published Sunday roundup pages.
   Only the congregation-facing fields are retained; no CRM IDs, captions, or
   credentials are imported. Only items marked published become eligible at their UK release time. */
const churchOrigin='https://calvaryhephzibah.co.uk';
const legacyFeedItems=feedItems.slice();
const roundupCatalog=new Map([[roundupSnapshot.id,roundupSnapshot],...(typeof hopeRoundupSnapshot==="undefined"?[]:[[hopeRoundupSnapshot.id,hopeRoundupSnapshot]])]);
// Archive sermons are a separate, bundled catalogue. A live Sunday roundup always wins,
// and archive records never enter the roundup cache.
const archiveCatalog=new Map((typeof sermonArchive==='undefined'?[]:sermonArchive).map(s=>[s.id,s]));
function catalogRecord(id){
 const live=roundupCatalog.get(id),archived=archiveCatalog.get(id);
 if(!live||!archived)return live||archived;
 // Prefer the live roundup; use only missing public information from the archive.
 const videoId=live.videoId||archived.videoId;
 return {...live,poster:live.poster||archived.poster,videoId,scripture:live.scripture||archived.scripture,
  theme:archived.theme,collections:archived.collections,scriptures:archived.scriptures,
  moments:videoId===archived.videoId?archived.moments:[],
  ...(!live.teaching?.length?{points:archived.points,summary:live.summary||archived.summary}:{}),
 };
}
function browseCatalog(){
 return [...new Set([...archiveCatalog.keys(),...roundupCatalog.keys()])].map(catalogRecord)
  .filter(s=>s.poster).sort((a,b)=>b.dateIso.localeCompare(a.dateIso));
}
function searchText(value){return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[–—]/g,'-').replace(/[’‘]/g,"'");}
function browseSermons(query='',collection='all'){
 const terms=searchText(query).trim().split(/\s+/).filter(Boolean);
 return browseCatalog().filter(s=>{
  if(collection!=='all'&&!s.collections?.includes(collection))return false;
  const archived=archiveCatalog.get(s.id);
  const fields=[s.title,s.speaker,s.date,s.dateIso,s.scripture,s.summary,s.theme,...(s.points||[]),...(s.scriptures||[]),...(s.teaching||[]).flat(),...((typeof sermonCollections==='undefined'?[]:sermonCollections).filter(x=>s.collections?.includes(x.id)).map(x=>x.label)),archived?.title,archived?.speaker,archived?.summary,...(archived?.points||[])];
  const haystack=searchText(fields.filter(Boolean).join(' '));
  return terms.every(term=>haystack.includes(term));
 });
}
const roundupCacheKey='calvary-connect-roundups-beta-v1';
const dateFormat=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const ukClock=new Intl.DateTimeFormat('en-GB',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Europe/London'});
function ukParts(now=new Date()){return Object.fromEntries(ukClock.formatToParts(now).map(p=>[p.type,p.value]))}
function ukTimestamp(now=new Date()){const p=ukParts(now);return p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute}
function roundupDate(daysBack=0,now=new Date()){const p=ukParts(now),d=new Date(Date.UTC(+p.year,+p.month-1,+p.day));d.setUTCDate(d.getUTCDate()-d.getUTCDay()-daysBack*7);const id=String(d.getUTCDate()).padStart(2,'0')+'-'+['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'][d.getUTCMonth()]+'-'+d.getUTCFullYear();return {id,date:dateFormat.format(d),dateIso:d.toISOString().slice(0,10)}}
function validRoundupId(id){return /^\d{1,2}-(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)-20\d{2}$/.test(id)}
function roundupRoute(id){return id==='13-dec-2026'?'sermon':id==='29-nov-2026'?'sermon-nov':'sermon-'+id}
function knownPublicAsset(value,base){try{const u=new URL(value,base);if(u.protocol!=='https:'||u.username||u.password)return '';return (u.origin===churchOrigin&&u.pathname.startsWith('/roundups/'))||u.origin==='https://files.leadconnectorhq.com'?u.href:''}catch{return ''}}
function textOnly(s,limit=1500){return typeof s==='string'?s.replace(/\s+/g,' ').trim().slice(0,limit):''}
function houseText(s){return textOnly(s).replace(/\bGod\b/gi,'GOD').replace(/\bJesus\b/gi,'JESUS').replace(/\bLord\b/gi,'LORD').replace(/\bHoly Spirit\b/gi,'HOLY SPIRIT')}
function validRelease(entry){return entry?.status==='published'&&/^20\d\d-\d\d-\d\d \d\d:\d\d$/.test(entry?.when||'')}
function loadRoundupHtml(html,info){
 const doc=new DOMParser().parseFromString(html,'text/html'),base=churchOrigin+'/roundups/'+info.id+'/';
 const label=doc.querySelector('.sermon-label'),title=textOnly(label?.querySelector('strong')?.textContent,220),speaker=textOnly(label?.querySelector('span')?.textContent,100);
 const data=JSON.parse(doc.querySelector('script#data[type="application/json"]')?.textContent||'null');
 if(!title||!speaker||!data||!Array.isArray(data.items))throw Error('Roundup format not recognised');
 const thumb=knownPublicAsset(doc.querySelector('.slide.cover .hero img')?.getAttribute('src'),base);
 const message=[...doc.querySelectorAll('.slide')].find(el=>el.querySelector('.points')&&(/what did we hear on sunday|the message|sunday.s message/i.test(el.querySelector('h2')?.textContent||'')||/^the message$/i.test(el.querySelector('.kicker')?.textContent.trim()||'')));
 const saved=roundupCatalog.get(info.id);
 const teaching=message?[...message.querySelectorAll('.point')].map(el=>[houseText(el.querySelector('strong')?.textContent),houseText(el.querySelector('p')?.textContent)]).filter(([h,p])=>h&&p).slice(0,20):saved?.teaching||[];
 const reading=[...message?.querySelectorAll('.muted')||[]].map(e=>e.textContent).find(x=>/^Bible (reading:|passages read during the message:)/i.test(x.trim()));
 const readingRef=reading?.replace(/^Bible (?:reading|passages read during the message):\s*/i,'').trim();
 const scripture=info.id==='20-dec-2026'?'Matthew 25:14–30':saved?.scripture||textOnly(readingRef,100);
 const summary=houseText(message?.querySelector('.lede')?.textContent)||saved?.summary||'';
 const reflection=houseText(message?.querySelector('details p')?.textContent)||saved?.reflection||'';
 const items=data.items.slice(0,180).flatMap(i=>{
  if(!['short_video','picture_post'].includes(i.type)||!/^\w[\w-]{0,31}$/.test(i.id||''))return [];
  const title=textOnly(i.title,220),poster=knownPublicAsset(i.visual||i.cover_url,base),source=knownPublicAsset(i.media_url,base);
  const release=(Array.isArray(i.placements)?i.placements:[]).map(p=>({status:p.status,when:p.scheduled_uk})).filter(validRelease);
  // A carousel cover is not a full carousel. Only import when the complete slide list is provided.
  const slides=Array.isArray(i.slides)?i.slides.map(x=>knownPublicAsset(typeof x==='string'?x:x?.src||x?.media_url,base)).filter(Boolean):[];
  const multi=/\(\d+ pictures?\)|carousel/i.test(title);
  if(!title||!poster||!source||!release.length||(multi&&slides.length<2))return [];
  return [{id:info.id+'-'+i.id,type:slides.length>1?'carousel':i.type==='short_video'?'video':'image',title,poster,source,date:info.date,sermon:roundupRoute(info.id),release,...(slides.length>1?{slides:slides.map(src=>({src}))}:{})}];
 });
 return {...info,title,speaker,scripture,videoId:/^[\w-]{11}$/.test(data.full_sermon_id||'')?data.full_sermon_id:'',poster:thumb||saved?.poster||'',roundup:base,summary,teaching,reflection,items};
}
function visibleRoundupFeed(now=new Date()){
 const cutoff=ukTimestamp(now),seen=new Set();
 return [...roundupCatalog.values()].flatMap(s=>s.items.map(i=>{
  const due=i.release.filter(p=>validRelease(p)&&p.when<=cutoff);
  if(!due.length)return null;
  const releaseAt=due.map(p=>p.when).sort()[0];
  return {...i,releaseAt,poster:localRoundupPoster(i)};
 }).filter(Boolean)).sort((a,b)=>b.releaseAt.localeCompare(a.releaseAt)||a.id.localeCompare(b.id)).filter(i=>!seen.has(i.source)&&(seen.add(i.source),true));
}
const localMedia20=new Set(['V01','V02']);
function localRoundupPoster(i){return i.id.startsWith('20-dec-2026-')&&localMedia20.has(i.id.slice('20-dec-2026-'.length))?'assets/feed/'+i.id+'.webp':i.poster}
function sermonPoster(s){return s.id==='20-dec-2026'?'assets/sermon-20.webp':s.poster}
function eligibleCatalog(){return browseCatalog().filter(s=>s.id!=='13-dec-2026'&&s.id!=='29-nov-2026')}
function updateFeed(){const current=visibleRoundupFeed().map(i=>{const old=legacyFeedItems.find(x=>x.source===i.source);return old?{...i,id:old.id,poster:old.poster}:i}),urls=new Set(current.map(i=>i.source));const legacy=legacyFeedItems.filter(i=>!urls.has(i.source));feedItems.splice(0,feedItems.length,...current,...legacy)}
async function fetchRoundup(info){const signal=AbortSignal.timeout(6500);const response=await fetch(churchOrigin+'/roundups/'+info.id+'/',{cache:'no-store',credentials:'omit',signal});if(!response.ok)throw Error('Not available');return loadRoundupHtml(await response.text(),info)}
let contentRefreshBusy=false,contentLastChecked=0,contentLive=false,contentStatus='Checking for new content…';
async function refreshRoundups(force=false){
 if(contentRefreshBusy||(!force&&Date.now()-contentLastChecked<240000))return;
 contentRefreshBusy=true;
 const results=await Promise.allSettled(Array.from({length:5},(_,n)=>fetchRoundup(roundupDate(n))));
 let count=0;
 results.forEach(r=>{if(r.status==='fulfilled'){count++;const record=r.value;roundupCatalog.set(record.id,record)}});
 contentLastChecked=Date.now();contentRefreshBusy=false;contentLive=count>0;
 contentStatus=contentLive?'Showing the latest available Sunday roundups':'Showing the last available content';
 if(count){try{localStorage.setItem(roundupCacheKey,JSON.stringify([...roundupCatalog.values()].slice(-24)))}catch{}}
 // Update after a successful scan, and only show media marked published.
 window.dispatchEvent(new Event('calvary-content-updated'));
}
function restoreRoundups(){try{const records=JSON.parse(localStorage.getItem(roundupCacheKey)||'[]');if(Array.isArray(records))for(const r of records){if(!validRoundupId(r.id)||!/^20\d\d-\d\d-\d\d$/.test(r.dateIso)||!Array.isArray(r.items)||!r.title||!r.speaker||!r.roundup||r.roundup!==churchOrigin+'/roundups/'+r.id+'/')continue;
 // Cache is only used as a convenience, never as a source of unsanitised HTML or URLs.
 const items=r.items.filter(i=>validRoundupId(r.id)&&i.id.startsWith(r.id+'-')&&knownPublicAsset(i.poster,r.roundup)&&knownPublicAsset(i.source,r.roundup)&&Array.isArray(i.release)&&['video','image','carousel'].includes(i.type)&&i.sermon===roundupRoute(r.id)&&(!i.slides||i.slides.every(x=>knownPublicAsset(x.src,r.roundup))));
 if(!/^[\w-]{11}$/.test(r.videoId||'')&&r.videoId!=='')continue;
 if(r.poster&&!knownPublicAsset(r.poster,r.roundup))continue;
 if(typeof hopeRoundupSnapshot==='undefined'||r.id!==hopeRoundupSnapshot.id||!roundupCatalog.has(r.id))roundupCatalog.set(r.id,{...r,items});
 }}catch{}}
restoreRoundups();
updateFeed();

// Restore older public source content referenced by the signed-in account. No notes,
// identity or preference values are sent to the source. Keep the scan bounded.
const savedArchiveAttempts=new Map();
let savedArchiveBusy=false;
async function fetchSavedRoundups(ids){
 if(savedArchiveBusy)return;
 const targets=[...new Set(ids)].filter(id=>validRoundupId(id)&&!catalogRecord(id)&&!['13-dec-2026','29-nov-2026'].includes(id)&&Date.now()-(savedArchiveAttempts.get(id)||0)>300000).slice(0,12);
 if(!targets.length)return;
 savedArchiveBusy=true;
 const results=await Promise.allSettled(targets.map(id=>{
  savedArchiveAttempts.set(id,Date.now());
  const [day,mon,year]=id.split('-'),m=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(mon),d=new Date(Date.UTC(+year,m,+day));
  return fetchRoundup({id,date:dateFormat.format(d),dateIso:d.toISOString().slice(0,10)});
 }));
 let changed=false;for(const r of results)if(r.status==='fulfilled'){roundupCatalog.set(r.value.id,r.value);changed=true}
 savedArchiveBusy=false;
 if(changed)window.dispatchEvent(new Event('calvary-content-updated'));
}
