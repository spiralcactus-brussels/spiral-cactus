/* SpiralCactus Radio — continuous curated journey + artist-first SoundCloud library. */
(()=>{
'use strict';
if(document.body.dataset.page!=='radio')return;

const el=id=>document.getElementById(id);
const frame=el('radio-soundcloud'),queue=el('radio-queue'),status=el('radio-status');
const start=el('radio-start'),continuousStart=el('radio-continuous-start'),next=el('radio-next');
const title=el('radio-current-title'),artist=el('radio-current-artist'),count=el('radio-count');
const container=el('radio-embed-wrap'),artistGrid=el('radio-artists');
const selectedArtistEl=el('radio-selected-artist'),selectedCountEl=el('radio-selected-count');
const modeLabel=el('radio-mode-label'),programCount=el('radio-program-count'),programStatus=el('radio-program-status');

const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const lang=()=>{let l='en';try{l=localStorage.getItem('sc-lang')||'en'}catch(_){}return ['en','fr','nl'].includes(l)?l:'en'};
const tr=k=>window.SC_TRANSLATIONS?.[lang()]?.[k]||window.SC_TRANSLATIONS?.en?.[k]||k;
const copy={
 en:{all:'ALL ARTISTS',sources:'SOURCES',source:'SOURCE',browse:'BROWSE FREQUENCY',profile:'FULL SOUNDCLOUD',playlist:'PLAYLIST / SERIES',set:'DJ SET / MIX',track:'TRACK / PRODUCTION',choose:'Choose an artist above',selected:'PLAY SELECTED ▶',listening:'PLAYER ACTIVE ↓',continuous:'CONTINUOUS RADIO',continuousActive:'CONTINUOUS RADIO ACTIVE ↓',program:'PROGRAM',stage:'STAGE'},
 fr:{all:'TOUS LES ARTISTES',sources:'SOURCES',source:'SOURCE',browse:'OUVRIR LA FRÉQUENCE',profile:'SOUNDCLOUD COMPLET',playlist:'PLAYLIST / SÉRIE',set:'DJ SET / MIX',track:'MORCEAU / PRODUCTION',choose:'Choisissez un artiste ci-dessus',selected:'LIRE LA SÉLECTION ▶',listening:'LECTEUR ACTIF ↓',continuous:'RADIO CONTINUE',continuousActive:'RADIO CONTINUE ACTIVE ↓',program:'PROGRAMME',stage:'ÉTAPE'},
 nl:{all:'ALLE ARTIESTEN',sources:'BRONNEN',source:'BRON',browse:'OPEN FREQUENTIE',profile:'VOLLEDIGE SOUNDCLOUD',playlist:'PLAYLIST / REEKS',set:'DJ SET / MIX',track:'TRACK / PRODUCTIE',choose:'Kies hierboven een artiest',selected:'SPEEL SELECTIE ▶',listening:'SPELER ACTIEF ↓',continuous:'DOORLOPENDE RADIO',continuousActive:'DOORLOPENDE RADIO ACTIEF ↓',program:'PROGRAMMA',stage:'FASE'}
};
const ui=()=>copy[lang()]||copy.en;
const validUrl=link=>{try{const u=new URL(link);return u.protocol==='https:'&&['soundcloud.com','www.soundcloud.com','m.soundcloud.com','on.soundcloud.com'].includes(u.hostname)&&!u.username&&!u.password}catch(_){return false}};
const makeSrc=(url,autoplay=false)=>'https://w.soundcloud.com/player/?'+new URLSearchParams({
 url,color:'#b7ff22',auto_play:String(autoplay),hide_related:'true',show_comments:'false',
 show_user:'true',show_reposts:'false',show_artwork:'true',visual:'false'
}).toString();
const playbackCache=new Map();

async function resolvePlaybackUrl(item){
 const raw=String(item?.url||'');
 if(playbackCache.has(raw))return playbackCache.get(raw);
 let resolved=raw;
 try{
  const u=new URL(raw);
  if(u.hostname==='on.soundcloud.com'||item?.format==='profile'){
   const endpoint='https://soundcloud.com/oembed?'+new URLSearchParams({format:'json',url:raw}).toString();
   const response=await fetch(endpoint,{cache:'no-store'});
   if(!response.ok)throw Error('SoundCloud oEmbed '+response.status);
   const data=await response.json();
   const html=String(data?.html||'');
   const match=html.match(/src=["']([^"']+)["']/i);
   if(match){
    const src=match[1].replace(/&amp;/g,'&');
    const widgetUrl=new URL(src);
    const target=widgetUrl.searchParams.get('url');
    if(target)resolved=target;
   }
  }
 }catch(err){console.warn('SoundCloud URL resolution failed',err)}
 playbackCache.set(raw,resolved);
 return resolved;
}

let items=[],selected=0,activeArtist='all',playMode='browse',started=false,widget=null;
let soundCount=0,soundIndex=0,finishBusy=false,firstReady=true,hardFrequencies=null;

const mark=key=>{status.dataset.messageKey=key;status.textContent=tr(key)};
const current=()=>items[selected];
const artistKey=s=>String(s||'').trim().toLowerCase().replace(/[^a-z0-9]/g,'');
const names=()=>[...new Set(items.map(t=>t.artist))].sort((a,b)=>a.localeCompare(b));
const allIndexes=()=>items.map((_,i)=>i);
const continuousIndexes=()=>items.map((t,i)=>({t,i}))
 .filter(x=>x.t.format!=='profile'&&x.t.continuous!==false)
 .sort((a,b)=>(Number(a.t.radioOrder)||9999)-(Number(b.t.radioOrder)||9999)||a.i-b.i)
 .map(x=>x.i);
const artistIndexes=name=>items.map((t,i)=>({t,i})).filter(x=>x.t.artist===name).map(x=>x.i);
const visibleIndexes=()=>{
 if(playMode==='continuous')return continuousIndexes();
 if(activeArtist==='all')return allIndexes();
 return artistIndexes(activeArtist);
};
const firstForArtist=name=>{
 const candidates=items.map((t,i)=>({t,i})).filter(x=>x.t.artist===name);
 return (candidates.find(x=>x.t.format==='profile')||candidates[0])?.i??0;
};
const kind=item=>{
 const c=ui(),d=String(item.description||'').toLowerCase();
 if(item.format==='profile')return c.profile;
 if(item.format==='playlist')return c.playlist;
 if(/set|mix|recorded|recording|session/.test(d))return c.set;
 return c.track;
};
const stage=item=>{
 const o=Number(item?.radioOrder)||9999;
 if(o<=20)return 'WARM UP';
 if(o<=50)return 'TECHNO → HARD';
 if(o<=80)return 'HARD → ACID';
 if(o<=120)return 'ACID / TEKNO';
 if(o<=150)return 'HARDCORE';
 return 'PEAK / BREAKCORE';
};

function renderContinuous(){
 const program=continuousIndexes(),c=ui();
 if(programCount)programCount.textContent=program.length+' '+c.program+' '+c.sources;
 if(programStatus){
  if(playMode==='continuous'&&current())programStatus.textContent=c.stage+': '+stage(current())+' · '+current().artist+' — '+current().title;
  else programStatus.textContent='Every curated set and track, ordered to get progressively harder. Full artist SoundCloud profiles remain available below.';
 }
 if(continuousStart)continuousStart.textContent=playMode==='continuous'&&started?c.continuousActive:'START '+c.continuous+' ▶';
}

function renderArtistLibrary(){
 if(!artistGrid)return;
 const c=ui();
 const buttons=[{name:'all',label:c.all,count:items.length},...names().map(name=>({name,label:name,count:items.filter(t=>t.artist===name).length}))];
 artistGrid.innerHTML=buttons.map(entry=>{
  const active=playMode!=='continuous'&&entry.name===activeArtist;
  const n=entry.count+' '+(entry.count===1?c.source:c.sources);
  return '<button type="button" class="radio-artist-card'+(active?' active':'')+'" data-artist="'+escapeHtml(entry.name)+'" aria-pressed="'+active+'">'
   +'<span class="radio-artist-index">'+escapeHtml(n)+'</span>'
   +'<strong>'+escapeHtml(entry.label)+'</strong>'
   +'<span>'+escapeHtml(c.browse)+' →</span></button>';
 }).join('');
}

function renderQueue(){
 const c=ui(),visible=visibleIndexes();
 if(selectedArtistEl)selectedArtistEl.textContent=playMode==='continuous'?c.continuous:(activeArtist==='all'?c.all:activeArtist.toUpperCase());
 if(selectedCountEl)selectedCountEl.textContent=visible.length+' '+(visible.length===1?c.source:c.sources);
 count.textContent=String(visible.length).padStart(2,'0')+' / '+(playMode==='continuous'?c.program:c.sources);
 queue.innerHTML=visible.map((idx,pos)=>{
  const t=items[idx],active=idx===selected;
  const label=playMode==='continuous'?stage(t)+' · '+kind(t):kind(t);
  return '<button class="radio-queue-item radio-choose'+(active?' active':'')+'" type="button" data-index="'+idx+'" aria-pressed="'+active+'">'
   +'<span class="radio-queue-num">'+String(pos+1).padStart(2,'0')+'</span>'
   +'<span class="radio-queue-copy"><span class="radio-queue-kind">'+escapeHtml(label)+'</span>'
   +'<strong>'+escapeHtml(t.title)+'</strong>'
   +'<small>'+escapeHtml(t.artist)+' · '+escapeHtml(t.description||t.genre)+'</small></span>'
   +'<span class="radio-queue-play">▶</span></button>';
 }).join('');
}

function paint(){
 const item=current();if(!item)return;
 title.textContent=item.title;
 artist.textContent=item.artist.toUpperCase()+' · '+item.genre;
 if(modeLabel)modeLabel.textContent=playMode==='continuous'?'CONTINUOUS RADIO · '+stage(item):activeArtist==='all'?'SELECTED FREQUENCY':'ARTIST FREQUENCY';
 renderContinuous();renderArtistLibrary();renderQueue();
 start.textContent=started?ui().listening:ui().selected;
}

async function load(index,autoplay=false){
 if(!items.length||!Number.isInteger(index)||index<0||index>=items.length)return;
 selected=index;soundCount=0;soundIndex=0;finishBusy=false;paint();
 if(!started)return;
 const sound=current(),playbackUrl=await resolvePlaybackUrl(sound);
 try{
  if(widget&&window.SC?.Widget){
   widget.load(playbackUrl,{
    auto_play:autoplay,color:'#b7ff22',visual:false,show_artwork:true,
    callback:()=>{syncPlaylistInfo();if(autoplay)widget.play();}
   });
  }else frame.src=makeSrc(playbackUrl,autoplay);
  mark('radioReady');
 }catch(_){frame.src=makeSrc(playbackUrl,autoplay);mark('radioReady')}
}

async function startPlayerAt(index,mode){
 playMode=mode||playMode;
 selected=index;soundCount=0;soundIndex=0;finishBusy=false;paint();
 const playbackUrl=await resolvePlaybackUrl(current());
 if(!started){
  started=true;container.hidden=false;frame.src=makeSrc(playbackUrl,true);next.disabled=false;mark('radioReady');paint();
  if(window.SC?.Widget){
   widget=window.SC.Widget(frame);
   widget.bind(window.SC.Widget.Events.READY,()=>{
    syncPlaylistInfo();
    if(firstReady){firstReady=false;try{widget.play()}catch(_){}}
   });
   widget.bind(window.SC.Widget.Events.PLAY,()=>{
    widget.getCurrentSoundIndex(index=>{if(Number.isInteger(index)&&index>=0)soundIndex=index});
   });
   widget.bind(window.SC.Widget.Events.FINISH,()=>{
    if(finishBusy||!current())return;
    const atEnd=current().format==='track'||(soundCount>0&&soundIndex>=soundCount-1);
    if(!atEnd)return;
    finishBusy=true;advance(true);
   });
   widget.bind(window.SC.Widget.Events.ERROR,()=>mark('radioPlaybackError'));
  }
 }else{
  await load(index,true);
 }
}

function setArtist(name,preferredIndex){
 playMode=name==='all'?'browse':'artist';activeArtist=name;
 const visible=visibleIndexes();
 selected=Number.isInteger(preferredIndex)&&visible.includes(preferredIndex)?preferredIndex:
  (name==='all'?(visible.includes(selected)?selected:(visible[0]??0)):firstForArtist(name));
 paint();
 if(started)load(selected,true);
}

function advance(autoplay){
 const visible=visibleIndexes();if(!visible.length)return;
 const p=visible.indexOf(selected);
 const nxt=visible[(p+1+visible.length)%visible.length];
 if(nxt!==undefined)load(nxt,autoplay);
}

function syncPlaylistInfo(){
 if(!widget)return;
 const currentId=current()?.id;
 widget.getSounds(sounds=>{if(current()?.id===currentId)soundCount=Array.isArray(sounds)?sounds.length:0});
}

const hfCopy={
 en:{kicker:'BEFORE THE RAVE / 11 DEC 2026',heading:'DISCOVER THE DJS',intro:"Get to know the artists playing Hard Frequencies on 11 December. Explore their existing tracks, previous mixes and SoundCloud profiles — these are examples of their sound, not the sets they will play at the event.",event:'VIEW THE EVENT ↗',tickets:'GET TICKETS ↗',list:'EXPLORE THE ARTISTS',listen:'OPEN ARTIST RADIO ▶',pending:'ARTIST MUSIC UNAVAILABLE',explainer:"Artist discovery only — previous recordings and releases, not a recording or playlist of the upcoming party."},
 fr:{kicker:'AVANT LA SOIRÉE / 11 DÉC 2026',heading:'DÉCOUVREZ LES DJS',intro:"Faites connaissance avec les artistes de Hard Frequencies du 11 décembre. Découvrez leurs morceaux, anciens mixes et profils SoundCloud : ce sont des exemples de leur univers musical, pas les sets qu'ils joueront pendant la soirée.",event:"VOIR L'ÉVÉNEMENT ↗",tickets:'BILLETTERIE ↗',list:'DÉCOUVREZ LES ARTISTES',listen:"OUVRIR LA RADIO DE L'ARTISTE ▶",pending:'AUCUN EXTRAIT DISPONIBLE',explainer:"Découverte des artistes uniquement : anciens enregistrements et productions, pas les sets de la soirée à venir."},
 nl:{kicker:'VOOR DE RAVE / 11 DEC 2026',heading:'ONTDEK DE DJS',intro:'Maak kennis met de artiesten van Hard Frequencies op 11 december. Ontdek eerder uitgebrachte tracks, oude mixes en SoundCloud-profielen — dit zijn voorbeelden van hun muziek, niet de sets die ze op het feest zullen draaien.',event:'BEKIJK HET EVENT ↗',tickets:'TICKETS ↗',list:'ONTDEK DE ARTIESTEN',listen:'OPEN ARTIESTRADIO ▶',pending:'GEEN MUZIEK BESCHIKBAAR',explainer:'Enkel om de artiesten te ontdekken: oudere opnames en releases, niet de sets van het komende feest.'}
};

function renderHardFrequencies(){
 const feature=el('hf-radio'),list=el('hf-radio-list');if(!feature||!list||!hardFrequencies)return;
 const showEnd=Date.parse(hardFrequencies.date+'T00:00:00+01:00')+36*3600000;
 if(!Number.isFinite(showEnd)||Date.now()>showEnd){feature.hidden=true;return}
 const c=hfCopy[lang()]||hfCopy.en;feature.hidden=false;
 el('hf-radio-kicker').textContent=c.kicker;
 el('hf-radio-heading').innerHTML='HARD FREQUENCIES <span>'+escapeHtml(c.heading)+'</span>';
 el('hf-radio-intro').textContent=c.intro;el('hf-radio-event').textContent=c.event;el('hf-radio-tickets').textContent=c.tickets;
 el('hf-radio-list-label').textContent=c.list;el('hf-radio-explainer').textContent=c.explainer;
 const lineup=[...new Map(hardFrequencies.artists.flatMap(slot=>String(slot.name).split(/\s*×\s*/).filter(Boolean).map(name=>[artistKey(name),name.trim()]))).values()];
 el('hf-radio-count-label').textContent=lineup.length+' DJS · '+(lang()==='fr'?'RADIOS ARTISTES':lang()==='nl'?'ARTIESTRADIO’S':'ARTIST RADIOS');
 list.innerHTML=lineup.map((name,i)=>{
  const actual=names().find(n=>artistKey(n)===artistKey(name));
  const has=Boolean(actual),total=has?items.filter(item=>item.artist===actual).length:0;
  const action=has?'<button type="button" class="hf-radio-play" data-hf-artist="'+escapeHtml(actual)+'"><span>'+escapeHtml(c.listen)+'</span><strong>▶</strong></button>'
   :'<div class="hf-radio-pending"><span>'+escapeHtml(c.pending)+'</span></div>';
  return '<article class="hf-radio-slot"><div class="hf-radio-meta"><span>DJ '+String(i+1).padStart(2,'0')+'</span><span>'+total+' '+(total===1?ui().source:ui().sources)+'</span></div>'
   +'<h3>'+escapeHtml(name)+'</h3><div class="hf-radio-artists">'+action+'</div></article>';
 }).join('');
}

continuousStart?.addEventListener('click',async()=>{
 const program=continuousIndexes();if(!program.length)return;
 activeArtist='all';
 await startPlayerAt(program[0],'continuous');
 document.querySelector('.radio-station')?.scrollIntoView({block:'start',behavior:'smooth'});
});
artistGrid?.addEventListener('click',e=>{
 const button=e.target.closest('button[data-artist]');if(!button)return;
 setArtist(button.dataset.artist);
 document.querySelector('.radio-station')?.scrollIntoView({block:'start',behavior:'smooth'});
});
queue.addEventListener('click',e=>{
 const btn=e.target.closest('button[data-index]');if(!btn)return;
 const idx=Number(btn.dataset.index);
 if(!Number.isInteger(idx))return;
 if(playMode==='continuous'){
  selected=idx;paint();
  if(started)load(idx,true);
 }else{
  selected=idx;paint();
  if(started)load(idx,true);
 }
});
el('hf-radio-list')?.addEventListener('click',e=>{
 const button=e.target.closest('button[data-hf-artist]');if(!button)return;
 const actual=button.dataset.hfArtist;if(!actual)return;
 setArtist(actual,firstForArtist(actual));
 if(!started)startPlayerAt(selected,'artist');
 document.querySelector('.radio-station')?.scrollIntoView({block:'start',behavior:'smooth'});
});

async function init(){
 try{
  const [response,eventsResponse]=await Promise.all([fetch('content/radio.json',{cache:'no-cache'}),fetch('content/events.json',{cache:'no-cache'})]);
  if(!response.ok||!eventsResponse.ok)throw Error('HTTP error while loading radio');
  const [raw,events]=await Promise.all([response.json(),eventsResponse.json()]);
  if(!Array.isArray(raw)||!Array.isArray(events))throw Error('Invalid radio or event data');
  const guestArtists=new Set(events.flatMap(e=>Array.isArray(e.artists)?e.artists.flatMap(a=>String(a.name||'').split(/\s*[×&]\s*/)):[]).filter(Boolean).map(a=>a.trim().toLowerCase()));
  items=raw.filter(t=>t&&typeof t.title==='string'&&typeof t.artist==='string'&&guestArtists.has(t.artist.toLowerCase())&&validUrl(t.url)&&['track','playlist','profile'].includes(t.format));
  if(!items.length)throw Error('Empty guest playlist');
  hardFrequencies=events.find(event=>event.id==='hard-frequencies'&&Array.isArray(event.artists))||null;
  const program=continuousIndexes();
  selected=program[0]??0;activeArtist='all';playMode='browse';
  renderHardFrequencies();paint();start.disabled=false;continuousStart.disabled=!program.length;mark('radioBeforePlay');
 }catch(err){
  console.warn('Radio playlist unavailable',err);
  start.disabled=true;if(continuousStart)continuousStart.disabled=true;mark('radioUnavailable');
 }
}

start.disabled=true;if(continuousStart)continuousStart.disabled=true;
start.addEventListener('click',async()=>{
 if(!items.length)return;
 if(started){container.scrollIntoView({block:'nearest',behavior:'smooth'});return}
 await startPlayerAt(selected,playMode);
});
next.addEventListener('click',()=>advance(true));
el('langselect')?.addEventListener('change',()=>{
 renderHardFrequencies();paint();
 if(status.dataset.messageKey)status.textContent=tr(status.dataset.messageKey);
});
init();
})();