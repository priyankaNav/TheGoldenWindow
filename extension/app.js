
const $=id=>document.getElementById(id);
function el(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e}
// Wikipedia article whose free lead photo illustrates each trip
const PHOTOS={keyhole:'Pfeiffer Beach',monarchs:'Pismo State Beach',firefall:'Horsetail Fall (Yosemite)',
 wildflowers:'Anza-Borrego Desert State Park',poppies:'Antelope Valley California Poppy Reserve',waterfalls:'Yosemite Falls',
 yosemite_summer:'Yosemite Valley',whales:'Monterey, California',fall_colors:'Mono Lake'};
// free lead photos from Wikipedia, remembered per article title
const picCache={};
async function wikiPics(titles,width){
  const url='https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=thumbnail|name&pilicense=free&pithumbsize='+width+'&titles='+encodeURIComponent(titles.join('|'));
  try{
    const q=(await (await fetch(url)).json()).query,found={},alias={},out={};
    for(const x of [...(q.normalized||[]),...(q.redirects||[])])alias[x.from]=x.to;
    for(const pg of Object.values(q.pages))if(pg.thumbnail)found[pg.title]={src:pg.thumbnail.source,file:pg.pageimage};
    for(const t of titles){let n=t;while(alias[n])n=alias[n];if(found[n])out[t]=found[n]}
    return out;
  }catch(e){return {}}   // offline: colour gradients are shown instead
}
async function paint(box,id){
  const ev=feedData&&feedData.events.find(e=>e.id===id),title=(ev&&ev.wiki)||PHOTOS[id];if(!title)return;
  const p=(await (picCache[title]||=wikiPics([title],1280)))[title];if(!p)return;
  box.style.backgroundImage='url("'+p.src+'")';
  if(box.querySelector('.credit'))box.querySelector('.credit').remove();
  const a=el('a','Photo: Wikimedia','credit');a.target='_blank';a.rel='noopener';
  a.href='https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(p.file);box.append(a);
}
const day=iso=>new Date(iso+'T12:00:00');
const nice=iso=>day(iso).toLocaleDateString('en-US',{month:'short',day:'numeric'});
const nicey=iso=>day(iso).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
const isNow=p=>p.status==='book immediately';
// nudge only when something is actually due: rooms within 45 days, or a lot that is known to fill
function nudge(ev,today){
  const rooms=ev.plan.find(p=>/hotel|lodging|campsite/i.test(p.what)),out=[];
  if(rooms&&(day(rooms.act_on)-day(today))/864e5<=45){
    if(isNow(rooms))out.push('Busy time: rooms can fill up, so book soon if you plan to go.');
    else if(rooms.status.startsWith('opens'))out.push('Sites go fast: be ready on '+nice(rooms.act_on)+'.');
    else out.push('Worth booking a room by '+nice(rooms.act_on)+'.');
  }
  if(ev.id==='keyhole')out.push("Parking can't be reserved and the lot is small, so arrive early.");
  if(ev.id==='firefall')out.push('Expect crowded parking. No reservation is announced yet, so re-check.');
  return out.join(' ');
}
function questions(ev){
  const has=re=>ev.plan.some(p=>re.test(p.what)),q=[];
  if(has(/campsite/i))q.push('When do campsites open?');else if(has(/hotel|lodging/i))q.push('When should I book a room?');
  if(has(/dinner/i))q.push('When should I reserve dinner?');
  if(['keyhole','firefall','yosemite_summer','waterfalls'].includes(ev.id))q.push('Do I need a parking reservation?');
  if(!ev.wiki)q.push('Is the road open?');
  q.push('What else is there to do nearby?','What should I know before going?');
  return q;
}
let chatEvent=null,feedData=null,shownId=null;
function chipFor(p,today){
  const left=Math.round((day(p.act_on)-day(today))/864e5);
  const when=isNow(p)?'book now':(p.status.startsWith('opens')?'opens ':'by ')+nice(p.act_on)+' · '+left+(left===1?' day':' days');
  return el('span',p.what+': '+when,'chip'+(isNow(p)?' now':''));
}
const openPage=ev=>{location.hash='#/trip/'+ev.id};
// one page per location, chosen by the address (#/trip/<id>)
function route(){
  if(!feedData)return;
  const id=(location.hash.match(/^#\/trip\/(\w+)/)||[])[1],ev=feedData.events.find(e=>e.id===id);
  $('detail').hidden=!ev;$('home').hidden=!!ev;$('hero').hidden=!!ev;
  if(!ev){shownId=null;return}
  if(shownId===ev.id)return;   // keep the conversation when the list refreshes
  shownId=ev.id;chatEvent=ev;
  api('/api/reset',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  $('dphoto').replaceChildren();$('dphoto').style.backgroundImage='';paint($('dphoto'),ev.id);
  $('chatTitle').textContent=ev.name;
  $('dmeta').textContent=ev.region+', '+feedData.place.state+' · '+nice(ev.start)+' to '+nicey(ev.end);
  $('chatBest').textContent='Best time: '+ev.best;
  $('dchips').replaceChildren(...ev.plan.map(p=>chipFor(p,feedData.today)));
  $('chatNudge').textContent=nudge(ev,feedData.today);
  $('dparking').textContent='Parking: '+ev.parking;$('dnote').textContent=ev.note;$('dmaps').textContent=MAP_TIP;$('dlink').href=ev.url;$('dlink').textContent=feedData.place.live?'Search for the official page':'Official page';
  $('askTitle').textContent='Ask about '+ev.region+' or '+feedData.place.state;
  $('cq').placeholder='Ask anything about '+ev.region;$('cq').value='';
  $('canswer').textContent='';$('csources').replaceChildren();$('ctrace').replaceChildren();
  $('suggest').replaceChildren(...questions(ev).map(q=>{
    const b=el('button',q);b.type='button';b.onclick=()=>{$('cq').value=q;$('cf').requestSubmit()};return b}));
  scrollTo(0,0);
}
addEventListener('hashchange',route);
function spot(ev,today){
  const r=el('article','','spot'),b=el('div','','info'),chips=el('div','','chips');
  paint(r,ev.id);
  b.append(el('strong',(ev.saved?'★ ':'')+ev.name),el('div',(ev.in_season?'In season now · ':'')+ev.region+' · '+nice(ev.start)+' to '+nicey(ev.end),'mute'),el('div',ev.best,'best'));
  chips.append(...ev.plan.map(p=>chipFor(p,today)));
  const ask=el('button','Open and ask','ask');ask.type='button';ask.onclick=()=>openPage(ev);
  r.onclick=e=>{if(!e.target.closest('a,button,details'))openPage(ev)};
  const d=el('details'),a=el('a',feedData.place.live?'Search for the official page':'Official page');a.href=ev.url;a.target='_blank';a.rel='noopener';
  d.append(el('summary','Parking and notes'),el('div','Parking: '+ev.parking),el('div',ev.note,'mute'));
  b.append(chips,el('div',nudge(ev,today),'nudge'),d,ask,a);r.append(b);return r;
}
// the three most urgent bookings, one per place
function drawNow(list,today){
  $('now3').replaceChildren(...list.slice(0,3).map(ev=>{
    const p=[...ev.plan].sort((x,y)=>x.act_on.localeCompare(y.act_on))[0],c=el('button','','todo');
    c.type='button';c.onclick=()=>openPage(ev);
    c.append(el('b',ev.name),el('div',ev.region),el('span',chipFor(p,today).textContent));return c}));
}
const COLORS={Winter:'#7cc4ff',Spring:'#8fe08a',Summer:'#ffd45c',Fall:'#ff9a62'};
let current='';   // colour by this season if the place is good now, else by its own first season
const seasonName=ev=>ev.seasons.includes(current)?current:ev.seasons[0];
const seasonColor=ev=>COLORS[seasonName(ev)]||'#ddd';
// bar = best window, dot = first date to book by
function drawTimeline(list,today){
  const t=day(today),from=new Date(t.getFullYear(),t.getMonth(),1,12);
  const last=new Date(Math.max(...list.map(e=>day(e.end)))),to=new Date(last.getFullYear(),last.getMonth()+1,1,12);
  const pct=d=>Math.min(100,Math.max(0,(d-from)/(to-from)*100));
  const head=el('div','','months'),axis=el('div','','axis');head.append(el('b',''),axis);
  for(let m=new Date(from);m<to;m.setMonth(m.getMonth()+1)){
    const l=el('span',m.toLocaleDateString('en-US',{month:'short'}));l.style.left=pct(m)+'%';axis.append(l)}
  const lines=[...list].sort((x,y)=>x.start.localeCompare(y.start)).map(ev=>{
    const line=el('button','','tline'),track=el('span','','track'),bar=el('i'),dot=el('i','','dot');
    line.type='button';line.onclick=()=>openPage(ev);
    bar.style.left=pct(day(ev.start))+'%';bar.style.width=(pct(day(ev.end))-pct(day(ev.start)))+'%';bar.style.background=seasonColor(ev);
    dot.style.left=Math.max(1,pct(day(soonest(ev)<today?today:soonest(ev))))+'%';
    line.title=ev.name+': '+nice(ev.start)+' to '+nicey(ev.end)+'. Book by '+nice(soonest(ev));
    track.append(bar,dot);line.append(el('span',ev.name),track);return line});
  const key=el('div','Bar: best time to visit. Yellow dot: when to book.','key');
  $('timeline').replaceChildren(head,...lines,key);
}
// approximate positions [latitude, longitude] and a simplified state outline
const SPOTS={keyhole:[36.24,-121.82],monarchs:[35.13,-120.64],firefall:[37.73,-119.63],waterfalls:[37.73,-119.63],
 yosemite_summer:[37.73,-119.63],wildflowers:[33.26,-116.37],poppies:[34.73,-118.40],whales:[36.62,-121.90],fall_colors:[37.98,-119.12]};
let stateShapes=null;   // simplified outlines from the us-atlas package
const shapes=()=>stateShapes||=api('/api/states').then(r=>r.json());
function projection(rings){
  const pts=rings.flat(),lons=pts.map(p=>p[0]),lats=pts.map(p=>p[1]);
  const w=Math.min(...lons),e=Math.max(...lons),s=Math.min(...lats),n=Math.max(...lats),k=Math.cos((s+n)/2*Math.PI/180);
  const scale=Math.min(360/((e-w)*k),470/(n-s));
  return (lat,lon)=>[10+(lon-w)*k*scale,10+(n-lat)*scale];
}
function svg(tag,attrs,text){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const k in attrs)e.setAttribute(k,attrs[k]);if(text)e.textContent=text;return e}
function choose(list){
  $('mappick').replaceChildren(...list.map(ev=>{const b=el('button',ev.name+' · '+nice(ev.start)+' to '+nice(ev.end));b.type='button';b.onclick=()=>openPage(ev);return b}));
}
async function drawMap(list){
  const rings=(await shapes())[feedData.place.state],to=projection(rings);
  const root=svg('svg',{viewBox:'0 0 420 490',role:'img','aria-label':'Map of '+feedData.place.state+' with the places to visit'});
  for(const r of rings)root.append(svg('polygon',{points:r.map(([lo,la])=>to(la,lo).join(',')).join(' '),fill:'rgba(255,255,255,.14)',stroke:'#fff','stroke-width':1.5}));
  const where=ev=>ev.lat!=null?[ev.lat,ev.lon]:SPOTS[ev.id];
  const places={};for(const ev of list)if(where(ev))(places[where(ev)]||=[]).push(ev);
  for(const evs of Object.values(places)){
    const [x,y]=to(...where(evs[0])),g=svg('g',{class:'pin',tabindex:0});
    const go=()=>{if(evs.length===1)return openPage(evs[0]);
      choose(evs);const all=el('button','Show all places');all.type='button';all.onclick=()=>choose(list);$('mappick').append(all)};
    g.onclick=go;g.onkeydown=e=>{if(e.key==='Enter')go()};
    g.append(svg('circle',{cx:x,cy:y,r:9,fill:seasonColor(evs[0]),stroke:'#fff','stroke-width':2}),
      svg('text',{x:x+13,y:y+4},evs[0].region+(evs.length>1?' ('+evs.length+')':'')));
    root.append(g);
  }
  $('map').replaceChildren(root);
  document.querySelectorAll('#map .key').forEach(x=>x.remove());
  choose(list);
  const key=el('div','Pin colour:','key');$('map').append(key);
  for(const name of new Set(list.map(seasonName))){const i=el('i');i.style.background=COLORS[name];key.append(i,name)}
}
const soonest=ev=>ev.plan.map(p=>p.act_on).sort()[0];
const bySoonest=(a,b)=>soonest(a).localeCompare(soonest(b));
async function loadFeed(){
  const d=await (await api('/api/feed')).json();
  if(d.error){status(d.error);return}
  feedData=d;
  status(soonCount(d)?'':'No places for this season or next. Try another city.');
  showPlaceSources(d.place);
  const soon=d.events.filter(e=>e.booking_group==='now_and_next').sort(bySoonest);
  const inNext=e=>e.seasons[0]===d.next_season;
  $('booking').replaceChildren();
  current=d.current_season;
  document.querySelectorAll('.sec').forEach(x=>x.hidden=!soon.length);
  if(soon.length){drawNow(soon,d.today);drawTimeline(soon,d.today);drawMap(soon)}
  for(const [title,cls,list] of [['This season: '+d.current_season,'',soon.filter(e=>!inNext(e))],['Next season: '+d.next_season,'soon',soon.filter(inNext)]]){
    if(!list.length)continue;
    const box=el('div');box.append(...list.map(e=>spot(e,d.today)));
    $('booking').append(el('h3',title,cls),box);
  }
  const camp=d.events.filter(e=>e.booking_group==='later_but_act_soon').flatMap(e=>e.plan.filter(p=>p.status.startsWith('opens')).map(p=>e.name+': booking opens '+nice(p.act_on)));
  $('headsup').textContent=camp.length?'Heads-up · '+camp.join(' · '):'';$('headsup').hidden=!camp.length;
  route();
}
function showSources(res,box){
  for(const src of res.sources||[]){
    if(!/^https?:/.test(src.url))continue;
    const a=el('a',src.title);a.href=src.url;a.target='_blank';a.rel='noopener';box.append(a);
  }
  if(res.search_suggestions){   // Google's search chips, isolated in a sandboxed frame
    const f=el('iframe');f.sandbox='allow-popups allow-popups-to-escape-sandbox';
    f.srcdoc='<base target="_blank">'+res.search_suggestions;box.append(f);
  }
}
// makes web addresses in AI text clickable, without ever treating the text as HTML
const URL_RE=/((?:https?:\/\/|www\.)[^\s<>()\[\]"']+|\b(?:[a-z0-9-]+\.)+(?:com|org|gov|net|edu)\b(?:\/[^\s<>()\[\]"']*)?)/gi;
function linkify(root){
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[];
  while(walk.nextNode())if(!walk.currentNode.parentElement.closest('a,button'))nodes.push(walk.currentNode);
  for(const node of nodes){
    const parts=node.textContent.split(URL_RE);if(parts.length<2)continue;
    node.replaceWith(...parts.map((part,i)=>{
      if(!(i%2)||(parts[i-1]||'').endsWith('@'))return part;   // plain text, or part of an email address
      const url=part.replace(/[.,;:!?]+$/,''),a=document.createElement('a');
      a.textContent=url;a.href=/^https?:/i.test(url)?url:'https://'+url;a.target='_blank';a.rel='noopener';
      const rest=document.createDocumentFragment();rest.append(a,part.slice(url.length));return rest;
    }));
  }
}
function show(ev,answer,trace){
  if(ev.type==='final'||ev.type==='error'){answer.textContent=ev.text;linkify(answer);return}
  if(ev.type==='llm_reply')return;
  if(ev.type==='llm'){trace.append(el('div','LLM call '+ev.call+' · carries '+ev.history_steps+' history steps','mute'));return}
  const d=el('details');d.open=true;
  const call=ev.type==='tool_call';
  d.append(el('summary',(call?'🔧 Call: ':'📥 Result: ')+ev.name),el('pre',JSON.stringify(call?ev.args:ev.result,null,1)));
  trace.append(d);
}
let busy=false,askDest='';   // the destination the current question is about
// what the loader says while each tool runs, in everyday words
const DOING={find_upcoming:'Finding places in season…',check_official_page:'Checking the official page…',calculate_book_by:'Working out booking dates…',save_and_remind:'Saving your reminder…',check_road_conditions:'Checking road conditions…',search_web:'Searching the web…'};
async function ask(question,answer,trace){
  if(busy||!question.trim())return false;
  let ok=false;
  busy=true;$('go').disabled=$('cgo').disabled=true;trace.replaceChildren();answer.textContent='';answer.dataset.wait=answer===$('itinText')?'Planning your trip…':'Thinking about your question…';
  try{
    const r=await api('/api/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question,dest:askDest})});
    if(!r.ok)throw new Error((await r.json()).error);
    const reader=r.body.getReader(),dec=new TextDecoder();let buf='';
    for(;;){const{value,done}=await reader.read();if(done)break;
      buf+=dec.decode(value,{stream:true});const lines=buf.split('\n');buf=lines.pop();
      lines.filter(Boolean).forEach(l=>{const ev=JSON.parse(l);
        if(ev.type==='tool_result'&&ev.name==='search_web')showSources(ev.result,$(answer===$('canswer')?'csources':'hsources'));
        if(ev.result)delete ev.result.search_suggestions;
        if(ev.type==='final')ok=true;
        if(ev.type==='tool_call')answer.dataset.wait=DOING[ev.name]||'Working…';
        else if(ev.type==='llm'&&ev.call>1)answer.dataset.wait='Putting it together…';
        if(ev.type==='final'||ev.type==='error')delete answer.dataset.wait;
        show(ev,answer,trace);});}
  }catch(err){answer.textContent='Could not complete: '+err.message}
  delete answer.dataset.wait;
  busy=false;$('go').disabled=$('cgo').disabled=false;loadFeed();
  return ok;
}
$('f').onsubmit=e=>{e.preventDefault();if(busy)return;
  $('hsources').replaceChildren();
  if(!openPlan){askDest='';}
  if(!openPlan)return ask($('q').value||$('q').placeholder,$('answer'),$('trace'));
  const q=$('q').value.trim();if(q)followUp(q)};
$('cf').onsubmit=e=>{e.preventDefault();
  const q=$('cq').value.trim();if(!q||busy)return;
  askDest='';
  $('csources').replaceChildren();
  ask('About "'+chatEvent.name+'" in '+chatEvent.region+', '+feedData.place.state+' (event id '+chatEvent.id+'): '+q,$('canswer'),$('ctrace'))};
api('/api/reset',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});   // each page load starts a new chat
// background slideshow: free lead photos of well-known California places
function status(text){$('today').classList.remove('waiting');$('today').textContent=text;$('today').hidden=!text}
const soonCount=d=>d.events.filter(e=>e.booking_group==='now_and_next').length;
function showPlaceSources(place){
  const box=$('sources');box.replaceChildren();if(!place.live)return;
  box.append(el('div','These places come from a web search and are not verified. Sources:'));
  for(const src of place.sources){
    if(!/^https?:/.test(src.url))continue;
    const a=el('a',src.title);a.href=src.url;a.target='_blank';a.rel='noopener';box.append(a);
  }
  if(place.search_suggestions){
    const f=el('iframe');f.sandbox='allow-popups allow-popups-to-escape-sandbox';
    f.srcdoc='<base target="_blank">'+place.search_suggestions;box.append(f);
  }
}
// islands and regions people search for that are not towns
const AREAS={"Alabama":["Gulf Coast","North Alabama mountains"],"Alaska":["Denali","Inside Passage","Kenai Peninsula"],"Arizona":["Grand Canyon","Sedona Red Rocks","Monument Valley"],"Arkansas":["Ozark Mountains","Ouachita Mountains"],"California":["Big Sur","Lake Tahoe","Napa Valley","Yosemite","Death Valley","Joshua Tree"],"Colorado":["Rocky Mountain National Park","San Juan Mountains"],"Connecticut":["Litchfield Hills","Connecticut shoreline"],"Delaware":["Delaware beaches","Brandywine Valley"],"Florida":["Florida Keys","Everglades","Emerald Coast"],"Georgia":["North Georgia mountains","Golden Isles"],"Hawaii":["Big Island","Maui","Kauai","Oahu","Molokai","Lanai"],"Idaho":["Sawtooth Mountains","Coeur d'Alene Lake"],"Illinois":["Shawnee National Forest","Starved Rock"],"Indiana":["Indiana Dunes","Brown County"],"Iowa":["Loess Hills","Amana Colonies"],"Kansas":["Flint Hills"],"Kentucky":["Bluegrass Region","Mammoth Cave","Bourbon Trail"],"Louisiana":["Cajun Country"],"Maine":["Acadia","Maine Coast"],"Maryland":["Eastern Shore","Deep Creek Lake"],"Massachusetts":["Cape Cod","Berkshires","Martha's Vineyard","Nantucket"],"Michigan":["Upper Peninsula","Sleeping Bear Dunes","Mackinac Island"],"Minnesota":["North Shore","Boundary Waters"],"Mississippi":["Mississippi Gulf Coast","Natchez Trace"],"Missouri":["Ozarks","Lake of the Ozarks"],"Montana":["Glacier National Park","Yellowstone area"],"Nebraska":["Sandhills","Scotts Bluff"],"Nevada":["Lake Tahoe","Red Rock Canyon","Great Basin"],"New Hampshire":["White Mountains","Lakes Region"],"New Jersey":["Jersey Shore","Pine Barrens"],"New Mexico":["White Sands","Carlsbad Caverns"],"New York":["Adirondacks","Finger Lakes","Catskills","Hudson Valley","Long Island"],"North Carolina":["Outer Banks","Blue Ridge Mountains"],"North Dakota":["North Dakota Badlands"],"Ohio":["Hocking Hills","Lake Erie Islands"],"Oklahoma":["Wichita Mountains"],"Oregon":["Oregon Coast","Columbia River Gorge","Crater Lake"],"Pennsylvania":["Poconos","Lancaster County","Laurel Highlands"],"Rhode Island":["Block Island"],"South Carolina":["Lowcountry","Grand Strand"],"South Dakota":["Black Hills","Badlands"],"Tennessee":["Great Smoky Mountains"],"Texas":["Texas Hill Country","Big Bend","Gulf Coast"],"Utah":["Zion","Bryce Canyon","Moab"],"Vermont":["Green Mountains","Lake Champlain","Northeast Kingdom"],"Virginia":["Shenandoah","Blue Ridge Parkway"],"Washington":["San Juan Islands","Olympic Peninsula","Mount Rainier"],"West Virginia":["New River Gorge","Allegheny Highlands"],"Wisconsin":["Door County","Wisconsin Dells","Apostle Islands"],"Wyoming":["Yellowstone","Grand Teton"]};
let cityData=null;   // larger towns per state (GeoNames data)
async function fillCities(state,picked){
  cityData||=api('/api/cities').then(r=>r.ok?r.json():{}).catch(()=>({}));
  const names=[...((await cityData)[state]||[])];
  if($('state').value!==state)return;   // the state changed while the towns were loading
  const areas=AREAS[state]||[];
  if(picked&&!names.includes(picked)&&!areas.includes(picked))names.unshift(picked);
  const group=(label,list)=>{const g=el('optgroup');g.label=label;g.append(...list.map(n=>el('option',n)));return g};
  const all=el('option','All areas');all.value='';
  $('city').replaceChildren(all,...(areas.length?[group('Popular areas',areas)]:[]),group('Cities and towns',names.filter(n=>!areas.includes(n))));$('city').value=picked||'';
  $('city').dataset.state=state;
}
$('state').onchange=async()=>{await fillCities($('state').value,'');showTrips()};
$('city').addEventListener('change',()=>showTrips());
fillCities($('state').value,'');
shapes().then(async all=>{const now=$('state').value;
  $('state').replaceChildren(...Object.keys(all).map(n=>el('option',n)));$('state').value=feedData?feedData.place.state:now;
  if($('city').dataset.state!==$('state').value)await fillCities($('state').value,'');showTrips()});
// trips that cannot happen are refused here, before the AI is asked to plan them
function impossible(mode,from,state){
  if(mode!=='drive')return '';
  const town=from.split(',')[0].trim().toLowerCase();
  const inHawaii=/\bhawaii\b|,\s*hi\b|^honolulu$/i.test(from)||[...AREAS.Hawaii,...hawaiiTowns].some(n=>n.toLowerCase()===town);
  if(state==='Hawaii'&&!inHawaii)return 'You cannot drive to Hawaii from '+from+'. Choose Flight.';
  if(state!=='Hawaii'&&/\bhawaii\b|,\s*hi\b|^honolulu$/i.test(from))return 'You cannot drive from Hawaii to '+state+'. Choose Flight.';
  return '';
}
let hawaiiTowns=[];
const post=(url,body)=>api(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
function tripLinks(mode,from,dest){
  const e=encodeURIComponent;
  const a=el('a',mode==='drive'?'Route in Google Maps':'Google Flights');a.target='_blank';a.rel='noopener';
  a.href=mode==='drive'?'https://www.google.com/maps/dir/?api=1&travelmode=driving&origin='+e(from)+'&destination='+e(dest)
    :'https://www.google.com/travel/flights?q='+e('Flights from '+from+' to '+dest);
  const pdf=el('button','Download PDF');pdf.type='button';pdf.onclick=()=>downloadPdf(mode,from,dest);
  $('itinLinks').replaceChildren(a,pdf);
}
// the PDF file, written with jsPDF. Its built-in fonts have no emoji, so text is cleaned first
let lastPlan=null;
function pdfText(x){
  return String(x||'').replace(/→/g,'>').replace(/[‘’ʻ]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/…/g,'...')
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7e\xa0-\xff\n]/g,'').trim();
}
function makePdf(mode,from,dest){
  const doc=new jspdf.jsPDF({unit:'pt',format:'letter'}),W=612,H=792,M=42,CW=W-M*2,q=encodeURIComponent;
  let y=M;
  const room=h=>{if(y+h>H-M){doc.addPage();y=M}};
  const font=(size,style,color)=>{doc.setFont('helvetica',style||'normal');doc.setFontSize(size);doc.setTextColor(color||'#2a2118')};
  const lines=(text,width)=>doc.splitTextToSize(pdfText(text),width);
  const write=(text,{x=M,width=CW,size=10.5,style,color,gap=4}={})=>{
    font(size,style,color);
    for(const line of lines(text,width)){room(size*1.4);font(size,style,color);doc.text(line,x,y+size);y+=size*1.4}
    y+=gap;
  };
  const box=(text,fill,color,size=10)=>{
    font(size);const all=lines(text,CW-24),h=all.length*size*1.4+12;room(h);
    doc.setFillColor(fill);doc.roundedRect(M,y,CW,h,6,6,'F');font(size,'normal',color);
    all.forEach((l,i)=>doc.text(l,M+12,y+8+size+i*size*1.4-2));y+=h+8;
  };
  const link=(text,url,x=M,size=10.5)=>{
    room(size*1.6);font(size,'bold','#855800');const t=pdfText(text);
    doc.textWithLink(t,x,y+size,{url});doc.setDrawColor('#855800');doc.line(x,y+size+2,x+doc.getTextWidth(t),y+size+2);y+=size*1.8;
  };
  const heading=text=>{room(60);y+=6;doc.setFillColor('#f2a900');doc.rect(M,y,CW,2.5,'F');y+=8;write(text,{size:13,style:'bold',color:'#855800',gap:4})};
  const hotels=town=>'https://www.google.com/travel/search?q='+q('hotels in '+town);

  doc.setFillColor('#f7bd2a');doc.roundedRect(M,y,CW,66,10,10,'F');
  doc.setFont('times','bolditalic');doc.setFontSize(27);doc.setTextColor('#1f1600');doc.text('Golden Window',M+16,y+32);
  font(11.5,'bold','#1f1600');doc.text(pdfText(dest+'  |  '+(mode==='drive'?'Drive':'Flight')+' from '+from+(lastPlan?'  |  '+lastPlan.stops[lastPlan.stops.length-1].day+' days':'')),M+16,y+52);y+=76;
  box('AI suggestion: check times, openings and prices before you book.','#fff7e0','#6b4a00');
  box('Download offline maps before you leave: signal can be weak on the way. In the Google Maps app, tap your profile picture, then Offline maps, then Select your own map. Keep this PDF on your phone too.','#fbf3e2','#6b5b45');

  const p=lastPlan;
  if(!p)write($('itinText').textContent);
  else{
    const route=[from];
    for(const st of p.stops)for(const town of [st.from,st.to])if(town&&town!==route[route.length-1])route.push(town);
    if(route.length>1){
      heading('Your route');write(route.join('  >  '));
      // Google Maps accepts up to 9 stops between the start and the end
      if(mode==='drive')link('Open this route in Google Maps','https://www.google.com/maps/dir/?api=1&travelmode=driving&origin='+q(route[0])+'&destination='+q(route[route.length-1])+'&waypoints='+q(route.slice(1,-1).slice(0,9).join('|')));
    }
    p.intro.forEach(x=>write(x));
    let day=null;
    p.stops.forEach((st,i)=>{
      if(st.day!==day){day=st.day;heading('Day '+day+(st.title?': '+st.title:''))}
      room(56);const top=y,page=doc.getNumberOfPages();
      font(10.5,'bold');doc.text(pdfText(st.time),M,y+11);font(9,'normal','#6b5b45');doc.text(st.part[0].toUpperCase()+st.part.slice(1),M,y+24);
      const x=M+82,width=CW-82;
      if(st.from)write(st.from+'  >  '+st.to,{x,width,style:'bold',gap:1});
      write(st.what,{x,width,gap:2});
      if(st.parking)write('Parking: '+st.parking,{x,width,size:9.5,color:'#6b5b45',gap:2});
      if(doc.getNumberOfPages()===page){y=Math.max(y,top+30);doc.setFillColor('#f2a900');doc.rect(M+68,top+2,2,y-top-4,'F')}
      y+=4;
      if(p.stops[i+1]?.day!==day&&p.stays[day]){
        room(30);doc.setFillColor('#fdecc8');doc.roundedRect(M,y,CW,26,6,6,'F');
        font(10.5,'bold');doc.text(pdfText('Night '+day+': stay in '+p.stays[day]),M+12,y+17);
        doc.setFillColor('#f2a900');doc.roundedRect(M+CW-88,y+4,78,18,9,9,'F');
        font(10,'bold','#1f1600');doc.text('Book now',M+CW-72,y+16.5);doc.link(M+CW-88,y+4,78,18,{url:hotels(p.stays[day])});y+=34;
      }
    });
    if(p.book.length){heading('Local activities: book ahead');for(const name of p.book){link(name,'https://www.google.com/search?q='+q(name+' '+dest+' booking'))}}
    if(p.notes.length){heading('Good to know');p.notes.forEach(x=>write('- '+x))}
  }
  y+=8;write('Departure times are suggestions, not schedules.',{size:8.5,color:'#6b5b45'});
  return doc;
}
const pdfName=dest=>pdfText('Golden Window - '+dest).replace(/[^A-Za-z0-9 .,_-]/g,'')+'.pdf';
function downloadPdf(mode,from,dest){
  try{makePdf(mode,from,dest).save(pdfName(dest));return true}
  catch(e){console.error(e);status('The PDF could not be made. Refresh the page and try again.');return false}
}
// what the traveller enjoys: the usual picks are kept in the browser, and each trip can differ
const LIKES=['🥾 Trails','🌲 Forests and big trees','⛰️ Mountains','🏞️ Lakes','⚽ Sports activities','🏄 Water sports','🛳️ Cruises','⛸️ Snow and skating','🛋️ Sit back and relax','🎟️ Special events','🎭 Shows','📸 Touristy must-sees'];
const likeName=x=>x.slice(x.indexOf(' ')+1);
function usualLikes(){try{const v=JSON.parse(localStorage.getItem('gw_likes'));return Array.isArray(v)?v:null}catch{return null}}
function likeChips(box,chosen){
  box.replaceChildren(...LIKES.map(x=>{const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=likeName(x);input.checked=chosen.includes(input.value);label.append(input,x);return label}));
}
const picked=box=>[...box.querySelectorAll('input:checked')].map(x=>x.value);
function likesRule(likes){
  if(!likes||!likes.length)return '';
  return ' The traveller is interested in: '+likes.join(', ')+'. Build the days around these, using the best known places for each at this destination and season (use search_web if tools are allowed and you are unsure). If one cannot be done there or at this time of year, say so in a "Note:" line and do not force it.'
    +(likes.includes('Sit back and relax')?' Keep the pace easy, with unhurried time.':'')
    +(likes.some(x=>x==='Shows'||x==='Special events')?' Never invent a show, event or date: name only ones you found, and say to check the dates.':'');
}
function startLikes(){
  const usual=usualLikes();likeChips($('triplikes'),usual||[]);
  if(usual===null){likeChips($('onlikes'),[]);$('onboard').hidden=false}
}
function finishLikes(list){
  try{localStorage.setItem('gw_likes',JSON.stringify(list))}catch{}
  likeChips($('triplikes'),list);$('onboard').hidden=true;
}
$('onsave').onclick=()=>finishLikes(picked($('onlikes')));
$('onskip').onclick=()=>finishLikes(usualLikes()||[]);
$('mylikes').onclick=()=>{likeChips($('onlikes'),usualLikes()||[]);$('onboard').hidden=false;scrollTo({top:0,behavior:'smooth'})};
startLikes();
function tripQuestion(t,listed,rule=''){
  const way=t.mode==='drive'
    ?'We are DRIVING from '+t.from+'. Order stops to cut driving, give rough drive times marked as estimates, and mention parking.'
    :'We are FLYING from '+t.from+'. Name the nearest sensible arrival airport, allow for travel on the first and last day, and say whether a rental car is needed. Do not invent flight numbers, times or fares.';
  const data=listed
    ?'Call find_upcoming once (months_ahead 6) and build around the places it returns that are near '+t.dest+' and fit the season.'
    :'Live place search is unavailable, so do not call any tool. Suggest well known places near '+t.dest+' from general knowledge and say clearly that they are unverified.';
  const check='First check that this trip is possible: the destination must really be in the named state, it must be reachable by this way of travelling, and travel there and back must fit in the days with time left to enjoy it. If any of these fails, do not call any tool and reply with one line only: "Cannot plan: the reason, and what to change." ';
  return check+'Make a '+t.days+'-day itinerary for '+t.dest+'. '+way+rule+likesRule(t.likes)+' '+data+' Write plain text without markdown. For each day write "Day N: short title", then one line each for Morning, Afternoon and Evening, shaped exactly like this: "Morning: [8:00 AM | Start place > Next place] what we will do. Parking: where to park." The time is a suggested departure time. Write full sentences that start with a capital letter. After the Evening line of every day except the last, add a line "Stay: town name" saying which one town to sleep in. Only if something other than a room needs booking (a tour, permit, campsite or parking), end with one "Book ahead:" line naming just those things, separated by semicolons. Do not mention rooms or nights there. Put every caution on its own line starting "Note:".'+POPULAR;
}
$('pf').onsubmit=async e=>{e.preventDefault();
  if(busy)return;
  const state=$('state').value,city=$('city').value,from=$('from').value.trim();
  if(!from){status('Tell us where you are starting from.');return}
  if($('city').dataset.state!==state){await fillCities(state,'');status('Pick a city or area in '+state+', then plan again.');return}
  const mode=document.querySelector('[name=mode]:checked').value;
  hawaiiTowns=(await cityData).Hawaii||[];
  const refused=impossible(mode,from,state);
  if(refused){status(refused);return}
  const t={from,days:$('days').value,mode,dest:city?city+', '+state:state,likes:picked($('triplikes'))};
  busy=true;$('pgo').disabled=$('go').disabled=true;
  document.body.classList.remove('planned');
  status('');$('today').hidden=false;$('today').dataset.wait='Finding places in '+t.dest+'… this can take a minute.';$('today').classList.add('waiting');
  let listed=true,problem='';
  try{
    let r=await post('/api/place',{state,city});
    if(!r.ok&&state==='California')r=await post('/api/place',{state,city:''});   // the hand-checked list
    if(!r.ok)throw new Error((await r.json()).error);
  }catch(err){listed=false;problem=err.message}
  await post('/api/reset',{});
  setOpenPlan(null);$('trace').replaceChildren();
  await loadFeed();
  status('');
  document.body.classList.add('planned');document.body.classList.remove('editing');
  // without a list for this state, hide the cards so another state's places are not shown
  for(const x of [$('booking'),$('headsup'),$('sources'),...document.querySelectorAll('#home .sec:not(#itin)')])x.style.display=listed?'':'none';
  $('itin').hidden=false;$('itin').querySelectorAll('.saveask').forEach(x=>x.remove());$('itinText').textContent='';$('itinNote').textContent='';$('retry').hidden=true;$('itinLinks').replaceChildren();
  tripHead(t);
  $('edit').hidden=false;$('pf').hidden=true;
  busy=false;$('pgo').disabled=false;
  await writePlan(t,listed,problem);
};
// the itinerary, with its note and links only once there is something to act on
async function writePlan(t,listed,problem){
  $('retry').hidden=true;$('itinNote').textContent='';$('itinLinks').replaceChildren();
  $('itin').querySelectorAll('.aiwarn,.saveask').forEach(x=>x.remove());
  askDest=t.dest;
  const trip=await travel(t);
  let ok=await ask(tripQuestion(t,listed,travelRule(t,trip)),$('itinText'),$('itintrace'));
  // code checks the plan and sends it back once if the AI still put sunrise on the travel day
  if(ok&&trip.far&&earlySunrise($('itinText').textContent)){
    const before=$('itinText').textContent,steps=[...$('itintrace').childNodes];
    const fixed=await ask('Check failed: the plan has a sunrise on Day 1, which cannot be reached after travelling from '+t.from+'.'+travelRule(t,trip)+' Reply with the whole corrected itinerary only, in exactly the same line format.',$('itinText'),$('itintrace'));
    $('itintrace').prepend(...steps);
    if(!fixed||!/day\s*1/i.test($('itinText').textContent))$('itinText').textContent=before;
  }
  document.body.classList.toggle('failed',!ok);
  if(!ok){$('retry').hidden=false;$('retry').onclick=()=>writePlan(t,listed,problem);return}
  let text=$('itinText').textContent;
  if(!/^\W*cannot plan:/i.test(text.trim())){text=await addSunTimes(text,t.dest,trip.far);
    if(trip.far&&earlySunrise(text))text='Note: ⚠️ The Day 1 sunrise cannot be reached after travelling from '+t.from+'. See it on a later morning.\n'+text;
    $('itinText').textContent=text}
  // a refusal is shown as it is: no timeline, links or save offer
  if(/^\W*cannot plan:/i.test(text.trim())){$('itinNote').textContent='';return}
  openTrip=tripId(t);
  setOpenPlan({id:openTrip,t,text});
  showPlan(t,problem);foldPlan(false);
  askToSave(t,text);
}
const tripId=t=>[t.dest,t.from,t.days,t.mode].join('|');
// the plan on screen: what a follow-up is about, and the version to go back to if a change is not kept
let openPlan=null;
// banner and card photos: free Wikipedia pictures of the place, a colour wash when there is none
const destPics={};
async function destPhoto(dest,box,credit){
  const names=String(dest).split(',').map(x=>x.trim()).filter(Boolean);
  box.dataset.dest=dest;box.style.backgroundImage='';if(credit){credit.textContent='';credit.removeAttribute('href')}
  const got=await (destPics[dest]||=wikiPics(names,1600));
  if(!Object.keys(got).length)delete destPics[dest];
  const pic=names.map(n=>got[n]).find(x=>x&&/\.jpe?g$/i.test(x.file));
  if(!pic||box.dataset.dest!==dest)return;
  box.style.backgroundImage='url("'+pic.src+'")';
  if(credit){credit.textContent='Photo: Wikimedia';credit.href='https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(pic.file)}
}
function tripHead(t){
  const town=t.dest.split(',')[0].trim(),state=t.dest.includes(',')?t.dest.split(',').pop().trim():'',n=Number(t.days)-1;
  $('beyebrow').textContent=state;$('btitle').textContent=town;
  $('bsub').textContent=(t.mode==='drive'?'Drive':'Flight')+' from '+t.from+' · '+t.days+(t.days==='1'?' day':' days')+(n>0?', '+n+(n===1?' night':' nights'):'');
  $('edit').textContent='✎ Change';
  destPhoto(t.dest,$('bphoto'),$('bcredit'));
}
function homeHead(){
  $('beyebrow').textContent='';$('btitle').textContent='Where to next?';$('bsub').textContent='Find the best time to go and the places worth the trip.';
  destPhoto('Golden Gate Bridge',$('bphoto'),$('bcredit'));
}
function goHome(){
  if(busy)return false;
  const unsaved=openPlan&&(openPlan.draft||!readTrips().some(x=>x.id===openTrip&&x.text===openPlan.text));
  if(document.body.classList.contains('planned')&&unsaved&&!confirm('This trip is not saved. Leave it anyway?'))return false;
  if(location.hash)location.hash='';
  document.body.classList.remove('planned','editing','failed');$('pf').hidden=false;$('edit').hidden=true;status('');homeHead();showTrips();scrollTo(0,0);
  return true;
}
$('brand').onclick=$('navplan').onclick=goHome;
$('navsaved').onclick=()=>{if(!readTrips().length){status('No saved trips yet.');return}if(goHome())$('saved').scrollIntoView({behavior:'smooth'})};
const stepDays=by=>{$('days').value=Math.max(1,Math.min(60,(Number($('days').value)||1)+by))};
$('dminus').onclick=()=>stepDays(-1);$('dplus').onclick=()=>stepDays(1);
$('triplikes').addEventListener('change',()=>{const n=$('triplikes').querySelectorAll('input:checked').length;$('likecount').textContent=n?'· '+n+' picked':''});
function setOpenPlan(plan){
  $('knowside').replaceChildren();
  openPlan=plan;changedKeys=new Set();activeTab='plan';
  $('q').placeholder=plan?'Ask or change something':'Ask a follow-up question';
  $('q').value='';$('answer').textContent='';$('hsources').replaceChildren();
  foldPlan(false);$('foldbtn').hidden=true;
}
function foldPlan(folded){
  $('itin').classList.toggle('folded',folded);
  $('foldbtn').hidden=false;$('foldbtn').textContent=folded?'▸ Show itinerary':'▾ Hide itinerary';
}
$('foldbtn').onclick=()=>foldPlan(!$('itin').classList.contains('folded'));
function renderPlan(t,text,note){
  $('itin').querySelectorAll('.aiwarn').forEach(x=>x.remove());$('itinLinks').replaceChildren();
  $('itinText').textContent=text;
  showPlan(t,note);
  tripHead(t);
}
function followPrompt(q,rule=''){
  const t=openPlan.t;
  return 'This is a follow-up about a trip already planned: '+t.days+' days in '+t.dest+', '+(t.mode==='drive'?'driving':'flying')+' from '+t.from+'.'+likesRule(t.likes)+' The current itinerary is between the lines.\n-----\n'+(openPlan.draft||openPlan.text)+'\n-----\nThe traveller says: "'+q+'"\n'
    +'Every place you name must be in or near '+t.dest+'. Ignore search results about places elsewhere, even with the same name. If they name a place that is somewhere else, say so in one bullet and offer a popular one near '+t.dest+' instead.\n'
    +(rule?rule.trim()+' If they ask for a Day 1 sunrise, say why it cannot be done and use a later morning.\n':'')
    +'Decide which of these it is, and use tools only if you need new facts.\n'
    +'A) They want the itinerary changed (add, include, remove, swap, extend or shorten). This includes any request to add an activity: if that part of a day is already full, replace the least important activity instead of refusing or asking permission. Make every change that can be made, even if another part of the same request cannot. An activity that depends on weather or season, but that some operator still offers near these dates, goes in, with "check it is running" in its line. Leave something out only if you found it cannot be done on these dates, and then add, after the itinerary, a line "Not added: what, and one short reason" for each. A sunrise visit goes in the Morning line of each day asked for, with the time in brackets moved early enough to arrive before sunrise at that place and season; a sunset visit likewise goes in the line whose time reaches it before sunset, which is early in winter. Put nothing else after the itinerary except "Note:" lines. Reply with the line "UPDATED ITINERARY" and then the whole new itinerary in exactly the same line format as the current one, keeping what they did not ask to change. Every day keeps its Morning, Afternoon and Evening lines, and every day except the last keeps its Stay line.\n'
    +'B) They are asking a question. Do not rewrite the itinerary. Reply in short bullet points, each starting with "- ". If you suggest activities they could add to the trip, put each on its own line starting with "+ " and nothing else starting with "+ ". Every specific place or activity you suggest goes on such a line and not only in a bullet, one line for each, starting with its day when it has one, such as "+ Day 2: Sunset at Commons Beach". Never make such a line out of advice to check or look into something.\n'
    +'Only if no part of a change can be made, treat it as B, say why in one bullet, and offer alternatives as "+ " lines. Write plain text without markdown headings.'+POPULAR;
}
async function followUp(q){
  askDest=openPlan.t.dest;
  const trip=await travel(openPlan.t);
  const plan=openPlan,ok=await ask(followPrompt(q,travelRule(openPlan.t,trip)),$('answer'),$('trace'));
  if(openPlan!==plan)return;   // they moved to another trip while it was thinking
  if(!ok){if(openPlan.draft){const why=$('answer').textContent;showDraft('');$('answer').prepend(make('p','',why))}return}   // the message stays in the box
  $('q').value='';
  const reply=$('answer').textContent.replace(/\*\*/g,'').trim();
  let updated=reply.replace(/^[\s\S]*?UPDATED ITINERARY\s*:?\s*/i,'');
  const isPlan=/^\s*day\s*\d+/im.test(updated)&&/^\s*morning\s*:/im.test(updated);
  if(isPlan){updated=await addSunTimes(updated,plan.t.dest,trip.far);if(openPlan!==plan)return}
  if(isPlan)applyChange(updated,q.startsWith('Add these to the itinerary')?'':q,q,trip);else{
    const guide=await sunGuide(plan.t.dest,sunWords(q));
    if(openPlan===plan)showAnswer([reply.replace(/^\s*UPDATED ITINERARY\s*:?\s*/i,''),...guide.map(x=>'- '+x)].join('\n'));
  }
}
// compared here in code, so the list of changes does not depend on what the AI claims
function planChanges(before,after){
  const key=p=>p.day+'|'+p.part,old=new Map(before.stops.map(p=>[key(p),p])),out=[];
  const same=(a,b)=>String(a||'').toLowerCase().replace(/[^a-z0-9]/g,'')===String(b||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const name=p=>'Day '+p.day+' '+p.part;
  after.stops.forEach(p=>{const o=old.get(key(p));old.delete(key(p));
    if(!o||!same(o.what,p.what)||!same(o.to,p.to))out.push({key:key(p),text:name(p)+': '+p.what})});
  for(const p of old.values())out.push({text:'Removed '+name(p)+': '+p.what});
  for(const d in after.stays)if(!same(after.stays[d],before.stays[d]))out.push({text:'Night '+d+': stay in '+after.stays[d]});
  for(const x of after.book)if(!before.book.some(y=>same(x,y)))out.push({text:'Book ahead: '+x});
  return out;
}
// openPlan.text is the kept version; openPlan.draft is a change that is on screen but not saved
// ---- sunrise and sunset are calculated here; the AI only guesses at them
const ZONES={'America/Chicago':['Alabama','Arkansas','Illinois','Iowa','Kansas','Louisiana','Minnesota','Mississippi','Missouri','Nebraska','North Dakota','Oklahoma','South Dakota','Tennessee','Texas','Wisconsin'],
  'America/Denver':['Colorado','Idaho','Montana','New Mexico','Utah','Wyoming'],'America/Phoenix':['Arizona'],'America/Los_Angeles':['California','Nevada','Oregon','Washington'],'America/Anchorage':['Alaska'],'Pacific/Honolulu':['Hawaii']};
const zoneOf=state=>Object.keys(ZONES).find(z=>ZONES[z].includes(state))||'America/New_York';
// minutes after local midnight (NOAA's solar equations); null where the sun does not rise or set that day
function sunMinutes(lat,lon,date,rise,zone){
  const rad=Math.PI/180,day=Date.UTC(date.getFullYear(),date.getMonth(),date.getDate(),12);
  const T=(day/864e5+2440587.5-2451545)/36525;
  const L=(280.46646+T*36000.76983)%360,M=357.52911+T*35999.05029,e=0.016708634-T*0.000042037;
  const C=Math.sin(M*rad)*(1.914602-T*0.004817)+Math.sin(2*M*rad)*0.019993+Math.sin(3*M*rad)*0.000289;
  const omega=(125.04-1934.136*T)*rad,lambda=(L+C-0.00569-0.00478*Math.sin(omega))*rad;
  const eps=(23.439291-T*0.0130042+0.00256*Math.cos(omega))*rad,decl=Math.asin(Math.sin(eps)*Math.sin(lambda));
  const y=Math.tan(eps/2)**2,l=L*rad,m=M*rad;
  const eqTime=4/rad*(y*Math.sin(2*l)-2*e*Math.sin(m)+4*e*y*Math.sin(m)*Math.cos(2*l)-0.5*y*y*Math.sin(4*l)-1.25*e*e*Math.sin(2*m));
  const cosH=Math.cos(90.833*rad)/(Math.cos(lat*rad)*Math.cos(decl))-Math.tan(lat*rad)*Math.tan(decl);
  if(Math.abs(cosH)>1)return null;
  const utc=720-4*(lon+(rise?1:-1)*Math.acos(cosH)/rad)-eqTime;
  const local=new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(day-12*36e5+utc*6e4));
  const [h,min]=local.split(':').map(Number);
  return h*60+min;
}
const clock=n=>((Math.floor(n/60)+11)%12+1)+':'+String(n%60).padStart(2,'0')+(n<720?' AM':' PM');
const minutesOf=text=>{const m=String(text).match(/(\d{1,2}):(\d{2})\s*([AP])M/i);return m?(Number(m[1])%12+(m[3].toUpperCase()==='P'?12:0))*60+Number(m[2]):null};
const placeCoords={};
async function coordsOf(town,state){
  const key=town+'|'+state;
  if(key in placeCoords)return placeCoords[key];
  const rings=(await shapes())[state]||[],pts=rings.flat(),lons=pts.map(p=>p[0]),lats=pts.map(p=>p[1]);
  const inside=c=>!pts.length||(c.lat>Math.min(...lats)-1&&c.lat<Math.max(...lats)+1&&c.lon>Math.min(...lons)-1&&c.lon<Math.max(...lons)+1);
  for(const title of [town+', '+state,town]){
    try{
      const r=await fetch('https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&prop=coordinates&redirects=1&titles='+encodeURIComponent(title),{signal:AbortSignal.timeout(5000)});
      for(const page of Object.values((await r.json()).query.pages)){const c=page.coordinates&&page.coordinates[0];if(c&&inside(c))return placeCoords[key]={lat:c.lat,lon:c.lon}}
    }catch(e){break}
  }
  return placeCoords[key]=null;
}
const milesBetween=(a,b)=>Math.hypot(a.lat-b.lat,(a.lon-b.lon)*Math.cos(a.lat*Math.PI/180))*69;
// writes the sun time onto each sunrise or sunset line and moves its start early enough
// Day 1 is the travel day: after a long drive or a flight, its sunrise is already over
async function travel(t){
  const state=t.dest.split(',').pop().trim(),town=t.dest.split(',')[0].trim(),from=String(t.from).split(',')[0].trim();
  if(t.mode!=='drive')return {far:true,minutes:null};
  if(from.toLowerCase()===town.toLowerCase())return {far:false,minutes:null};
  const a=await coordsOf(from,state),b=await coordsOf(town,state);
  const minutes=a&&b?Math.round(milesBetween(a,b)*1.35/45*60):null;
  return {far:minutes==null||minutes>60,minutes};
}
function travelRule(t,trip){
  if(!trip.far)return '';
  const long=trip.minutes?' The drive from '+t.from+' takes about '+Math.round(trip.minutes/30)/2+' hours, so leaving in the morning arrives late in the morning.':'';
  return ' Day 1 is the travel day.'+long+' Never plan or mention a sunrise on Day 1: Day 1 is the trip there, then sights in the order they can be reached, ending with sunset if one fits. '
    +(Number(t.days)>1?'Put sunrise on Day 2 or later, starting from the town slept in the night before.':'This is a one day trip, so leave sunrise out and say in a "Note:" line that it needs a night there.');
}
function earlySunrise(text){
  let day=0;
  return text.split('\n').some(line=>{const d=line.match(/^\W*day\s+(\d+)/i);if(d)day=Number(d[1]);
    return day===1&&/^\W*(morning|afternoon|evening)/i.test(line)&&/sunrise/i.test(line)});
}
async function addSunTimes(text,dest,far){
  const state=dest.split(',').pop().trim(),town=dest.split(',')[0].trim(),out=[];
  let day=0;
  for(const line of text.split('\n')){
    const d=line.match(/^\W*day\s+(\d+)/i);if(d)day=Number(d[1]);
    const m=line.match(/^(\W*(?:morning|afternoon|evening)\W*?:\s*\[\s*)([^|\]]+?)(\s*\|\s*([^\]>→]+?)\s*(?:->|>|→)\s*([^\]]+?)\s*\])(.*)$/i);
    const word=m&&(/sunrise/i.test(m[6])?'sunrise':/sunset/i.test(m[6])?'sunset':'');
    if(!word||(word==='sunrise'&&far&&day===1)){out.push(line);continue}
    const [,head,time,route,from,to,rest]=m;
    const there=await coordsOf(to,state)||await coordsOf(town,state);
    const sun=there&&sunMinutes(there.lat,there.lon,new Date(),word==='sunrise',zoneOf(state));
    if(sun==null){out.push(line);continue}
    let drive=15;
    if(from.toLowerCase()!==to.toLowerCase()){
      const a=await coordsOf(from,state),b=await coordsOf(to,state);
      drive=a&&b?Math.max(15,Math.round(milesBetween(a,b)*1.35/35*60)):45;
    }
    const latest=Math.floor((sun-20-drive)/5)*5,planned=minutesOf(time);
    const start=planned==null||planned>latest?clock(latest):time;
    const said=(word==='sunrise'?'Sunrise':'Sunset')+' is about '+clock(sun)+'.';
    const clean=rest.replace(/\s*(Sunrise|Sunset) is about \d{1,2}:\d{2} [AP]M\./g,'');
    const at=clean.search(/\s*Parking\s*:/i),what=at<0?clean:clean.slice(0,at),parking=at<0?'':clean.slice(at);
    out.push(head+start+route+what.trimEnd().replace(/([^.!?])$/,'$1.')+' '+said+(parking||''));
  }
  const kept=out.filter(l=>!/^Note: \S+ (Sunrise|Sunset) near /.test(l));
  for(const line of await sunGuide(dest,sunWords(kept.join('\n'))))kept.push('Note: '+line);
  return kept.join('\n');
}
const POPULAR=' When choosing trails, sunrise or sunset spots, or any activity, look for the famous and popular spots near that day\'s stops first (use search_web if unsure) and prefer them, best known first in any list. Keep each day in time order: a sunrise visit is the first thing that morning, a sunset visit is in the evening, and no line starts earlier than the one before it.';
// plain guidance for both ends of the year, calculated for the destination
async function sunGuide(dest,words){
  const state=dest.split(',').pop().trim(),town=dest.split(',')[0].trim();
  let there=await coordsOf(town,state);
  if(!there){const pts=((await shapes())[state]||[]).flat();if(!pts.length)return [];
    there={lat:pts.reduce((a,p)=>a+p[1],0)/pts.length,lon:pts.reduce((a,p)=>a+p[0],0)/pts.length}}
  const year=new Date().getFullYear(),out=[];
  for(const [word,rise,margin] of [['sunrise',true,20],['sunset',false,30]]){
    if(!words.includes(word))continue;
    const times=[5,11].map(month=>sunMinutes(there.lat,there.lon,new Date(year,month,21),rise,zoneOf(state)));
    if(times.some(x=>x==null))continue;
    const by=times.map(x=>clock(Math.floor((x-margin)/5)*5));
    out.push((rise?'🌅 Sunrise':'🌇 Sunset')+' near '+town+': in summer (June) about '+clock(times[0])+', so be there by '+by[0]+'. In winter (December) about '+clock(times[1])+', so be there by '+by[1]+'. Spring and fall are in between.');
  }
  return out;
}
const sunWords=text=>['sunrise','sunset'].filter(w=>new RegExp(w,'i').test(text));
// the AI can say it did something and not do it, so the days asked for are checked in code
function missedSun(q,stops){
  const days=[...new Set(stops.map(p=>Number(p.day)))];
  const named=[...q.matchAll(/\bdays?\s*(\d+(?:\s*(?:,|and|&)\s*(?:day\s*)?\d+)*)/gi)].flatMap(m=>m[1].match(/\d+/g).map(Number));
  const wanted=named.length?named:/\b(all|every|each)\b[^.]*days?/i.test(q)?days:[];
  const out=[],has=(list,word)=>list.filter(p=>new RegExp(word,'i').test(p.what));
  for(const word of ['sunrise','sunset']){
    if(!new RegExp(word,'i').test(q))continue;
    if(!wanted.length&&!has(stops,word).length)out.push('No '+word+' was added.');
    for(const d of wanted){
      const found=has(stops.filter(p=>Number(p.day)===d),word);
      if(!found.length){out.push('Day '+d+' has no '+word+'.');continue}
    }
  }
  return out;
}
function outOfOrder(stops){
  const out=[];let before=null;
  for(const p of stops){const t=minutesOf(p.time);if(before&&before.day===p.day&&t!=null&&before.t!=null&&t<=before.t)out.push('Day '+p.day+' times are out of order: check '+p.part+'.');before={day:p.day,t}}
  return out;
}
function applyChange(reply,asked,request,trip){
  const draft=openPlan.draft,draftT=openPlan.draftT;
  const skipped=[],text=reply.split('\n').filter(line=>{const m=line.match(/^\s*(?:[-*•]\s*)?not added\s*:\s*(.*)$/i);if(m&&m[1])skipped.push('Not added: '+m[1]);return !m}).join('\n');
  changedKeys=new Set();
  renderPlan(openPlan.t,openPlan.text,'');const before=lastPlan;
  renderPlan(openPlan.t,text,'');const after=lastPlan;
  const changes=before&&after?planChanges(before,after):[];
  if(!changes.length){
    openPlan.draft=draft;openPlan.draftT=draftT;
    showAnswer(skipped.length?skipped.map(x=>'- '+x).join('\n'):after?'- Nothing in your itinerary changed. Try naming the day and the activity, for example "add kayaking on day 2".':'- That change could not be read, so your itinerary is as it was. Please ask again.');
    foldPlan(false);return;
  }
  skipped.push(...missedSun(request,after.stops),...outOfOrder(after.stops));
  if(trip.far&&earlySunrise(text))skipped.push('The Day 1 sunrise cannot be reached after travelling from '+openPlan.t.from+'. See it on a later morning.');
  openPlan.draft=text;openPlan.skipped=skipped;
  openPlan.draftT={...openPlan.t,days:String(Math.max(...after.stops.map(p=>Number(p.day))))};
  $('answer').replaceChildren();
  showDraft(asked);
}
// shows the unsaved version, what differs, and the buttons to keep or drop it
function showDraft(asked){
  changedKeys=new Set();
  renderPlan(openPlan.t,openPlan.text,'');const before=lastPlan;
  renderPlan(openPlan.draftT,openPlan.draft,'');
  const changes=planChanges(before,lastPlan);
  changedKeys=new Set(changes.map(c=>c.key).filter(Boolean));
  renderPlan(openPlan.draftT,openPlan.draft,'');foldPlan(false);
  const offer=$('itin').querySelector('.saveask');if(offer)offer.remove();
  // the reply and its buttons sit under the question, where the traveller is looking
  const jump=key=>{const i=lastPlan.stops.findIndex(p=>p.day+'|'+p.part===key);if(i>=0)$('itinText').querySelectorAll('.waypoint')[i].click()};
  const panel=make('div','draft'),list=make('ul','bullets');
  for(const c of changes){
    const li=make('li','',c.text+' ');
    if(c.key){const see=make('button','see','Show');see.type='button';see.onclick=()=>{jump(c.key);$('itinText').querySelector('.trip').scrollIntoView({behavior:'smooth',block:'center'})};li.append(see)}
    list.append(li);
  }
  for(const x of openPlan.skipped||[])list.append(make('li','skipped','⚠️ '+x));
  if(changedKeys.size)jump([...changedKeys][0]);
  const head=make('p','addhead','✏️ Itinerary updated, not saved yet'+(asked?' · you asked: "'+asked+'"':''));
  const row=make('div','saverow'),yes=make('button','','Save changes'),no=make('button','quiet','Discard');
  yes.type=no.type='button';row.append(yes,no);
  const clearMarks=()=>{changedKeys=new Set();$('itinText').querySelectorAll('.waypoint.changed').forEach(d=>d.classList.remove('changed'));$('itinText').querySelectorAll('.updated').forEach(x=>x.remove())};
  yes.onclick=()=>{
    const {id,draft:text,draftT:t}=openPlan;
    writeTrips([{id,t,text,saved:Date.now()},...readTrips().filter(x=>x.id!==id)]);
    if(!readTrips().some(x=>x.id===id&&x.text===text)){head.textContent='⚠️ Chrome would not save the change.';return}
    openPlan={id,t,text};showTrips();clearMarks();
    head.textContent='✅ Saved';row.remove();setTimeout(()=>panel.remove(),3000);
  };
  no.onclick=()=>{
    delete openPlan.draft;delete openPlan.draftT;delete openPlan.skipped;changedKeys=new Set();renderPlan(openPlan.t,openPlan.text,'');
    head.textContent='Change discarded. Your itinerary is as it was.';list.remove();row.remove();
    if(!readTrips().some(x=>x.id===openPlan.id))askToSave(openPlan.t,openPlan.text);
  };
  panel.append(head,list,row);
  $('answer').append(panel);
}
// answers are bullet points; suggested activities get a tick box so they can be added to the plan
function showAnswer(reply){
  const box=$('answer'),list=make('ul','bullets'),picks=make('div','addlist');
  for(const line of reply.split('\n').map(x=>x.trim()).filter(Boolean)){
    const add=line.match(/^(?:[-*•]\s*)?\+\s+(.*)$/);
    if(add){const row=make('label',''),tick=make('input','');tick.type='checkbox';tick.value=add[1];row.append(tick,make('span','',add[1]));picks.append(row);continue}
    list.append(make('li','',line.replace(/^([-*•]|#+)\s*/,'')));
  }
  box.replaceChildren(list);
  if(picks.children.length){
    const go=make('button','','Add selected to itinerary');go.type='button';go.disabled=true;
    picks.onchange=()=>{go.disabled=!picks.querySelector(':checked')};
    go.onclick=()=>{if(!busy)followUp('Add these to the itinerary, on the days where they fit best: '+[...picks.querySelectorAll(':checked')].map(x=>x.value).join('; '))};
    picks.append(go);box.append(make('p','addhead','Tick what you want to add:'),picks);
  }
  linkify(list);
  if(openPlan.draft){const reply=[...box.childNodes];box.replaceChildren();showDraft('');box.prepend(...reply)}
  else foldPlan(true);
}
function askToSave(t,text){
  const bar=document.createElement('div'),words=document.createElement('div'),yes=document.createElement('button'),no=document.createElement('button');
  bar.className='saveask';yes.type=no.type='button';
  words.textContent='🔖 Save this itinerary? It stays in Chrome until you delete it.';
  yes.textContent='Save';no.textContent='Not now';no.className='quiet';
  yes.onclick=()=>{
    // save what is on screen now, including any change made before saving
    if(openPlan&&openPlan.id===tripId(t))({t,text}=openPlan);
    if(!saveTrip(t,text))return;
    const stored=readTrips().some(x=>x.id===tripId(t));
    words.textContent=stored?'✅ Saved':'⚠️ Chrome would not save the trip.';
    yes.remove();no.remove();
    if(stored)setTimeout(()=>bar.remove(),3000);   // a failure stays on screen
  };
  no.onclick=()=>bar.remove();
  bar.append(words,yes,no);$('itinText').before(bar);
}
function showPlan(t,problem){
  formatPlan($('itinText'),t.mode);
  // the warning sits with the Book now buttons; without that box it goes right under the plan
  const warn=document.createElement('div');warn.className='aiwarn';warn.setAttribute('role','note');
  warn.textContent='⚠️ AI suggestion: check times and prices before you book.';
  $('itinText').after(warn);
  $('itinNote').textContent=problem||'';
  tripLinks(t.mode,t.from,t.dest);
}
// trips stay in this browser until you delete them
let openTrip='';
const tripTitle=t=>t.dest+' · '+t.days+(t.days==='1'?' day':' days');
function readTrips(){
  try{return JSON.parse(localStorage.getItem('gw_trips'))||[]}catch(e){return []}
}
function writeTrips(list){try{localStorage.setItem('gw_trips',JSON.stringify(list))}catch(e){}}
function saveTrip(t,text){
  openTrip=tripId(t);
  const list=readTrips();
  if(list.some(x=>x.id===openTrip)&&!confirm('You already saved this trip. Replace it with this new plan?'))return false;
  writeTrips([{id:openTrip,t,text,saved:Date.now()},...list.filter(x=>x.id!==openTrip)]);
  showTrips();
  return true;
}
function removeTrip(x){
  if(!confirm('Delete your saved trip to '+x.t.dest+' ('+tripTitle(x.t).split(' · ').pop()+')? This cannot be undone.'))return;
  writeTrips(readTrips().filter(y=>y.id!==x.id));showTrips();
}
// does a saved trip match the state or area picked in the search box?
const matchesPick=x=>x.t.dest.toLowerCase().includes(($('city').value||$('state').value||'').toLowerCase());
function showTrips(){
  const list=readTrips(),box=$('saved');box.replaceChildren();box.hidden=!list.length;$('savedn').textContent=list.length;
  if(!list.length)return;
  const part=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls||'';if(text)e.textContent=text;return e};
  const button=(text,cls,click)=>{const e=part('button',cls,text);e.type='button';e.onclick=click;return e};
  const main=list.find(matchesPick)||list[0];
  // the trip for this destination, shown in full view
  const card=part('section','savedcard'),head=part('div','savedtop'),days=part('ol','saveddays'),menu=part('details','savedmenu');
  const sum=part('summary','','•••');sum.setAttribute('aria-label','More options');
  menu.append(sum,button('Delete trip','',()=>removeTrip(main)));
  head.append(part('h2','cardhead','🔖 Your saved trip'),part('span','savedleft','Saved '+new Date(main.saved).toLocaleDateString(undefined,{month:'short',day:'numeric'})),menu);
  const lines=main.text.replace(/\*\*|^#+\s*/gm,'').split('\n').map(x=>x.trim());
  const stays=[...new Set(lines.filter(x=>/^stay\s*:/i.test(x)).map(x=>x.replace(/^stay\s*:\s*/i,'').replace(/\s*\(.*|[.,;\s]+$/g,'')))];
  const titles=lines.map(x=>x.match(/^day\s*(\d+)\s*[:\-–—]?\s*(.*)$/i)).filter(Boolean);
  days.append(...titles.slice(0,4).map(m=>{const li=part('li');li.append(part('b','','Day '+m[1]),part('span','',m[2]));return li}));
  if(titles.length>4)days.append(part('li','more','+ '+(titles.length-4)+' more days'));
  const photo=part('div','savedphoto'),n=Number(main.t.days)-1;
  destPhoto(main.t.dest,photo);
  card.append(head,photo,part('h3','savedname',main.t.dest),part('p','savedsub',(main.t.mode==='drive'?'🚗':'✈️')+' From '+main.t.from+' · '+main.t.days+(main.t.days==='1'?' day':' days')+(n>0?', '+n+(n===1?' night':' nights'):'')),days);
  if(stays.length)card.append(part('p','savedsub','🛏️ '+stays.join(' · ')));
  card.append(button('Open full itinerary →','primary',()=>openSaved(main)));box.append(card);
  const others=list.filter(x=>x!==main);
  if(others.length){
    const row=part('div','savedmore');
    row.append(...others.map(x=>{
      const pair=part('span','savedpair'),drop=button('✕','',()=>removeTrip(x));drop.setAttribute('aria-label','Delete '+tripTitle(x.t));
      pair.append(button('🧳 '+tripTitle(x.t),'',()=>openSaved(x)),drop);return pair}));box.append(row);
  }
}
function openSaved(x){
  if(busy)return;
  const t=x.t;openTrip=x.id;
  setOpenPlan({id:x.id,t,text:x.text});post('/api/reset',{});
  document.body.classList.add('planned');document.body.classList.remove('failed','editing');
  // the other cards describe whatever place was searched last, so leave them out
  for(const y of [$('booking'),$('headsup'),$('sources'),...document.querySelectorAll('#home .sec:not(#itin)')])y.style.display='none';
  $('itin').hidden=false;$('retry').hidden=true;$('itinLinks').replaceChildren();
  $('itin').querySelectorAll('.aiwarn,.saveask').forEach(y=>y.remove());
  tripHead(t);
  $('edit').hidden=false;$('pf').hidden=true;
  $('itinText').textContent=x.text;
  showPlan(t,'Saved on '+new Date(x.saved).toLocaleDateString(undefined,{month:'short',day:'numeric'})+'.');
  foldPlan(false);
}
showTrips();homeHead();$('triplikes').dispatchEvent(new Event('change'));
// turns the plain-text plan into a timeline; text is only ever set as text, never as HTML
const MAP_TIP='📶 Download offline maps before you leave: phone signal can be weak or missing on the way. In the Google Maps app, tap your profile picture, then Offline maps, then Select your own map.';
// places well known for weak signal; their cards get an extra reminder
const WEAK_SIGNAL=/big sur|pfeiffer|highway 1\b|yosemite|death valley|sequoia|kings canyon|joshua tree|anza|lassen|mojave|national (park|forest)|canyon|desert|mountain/i;
const PARTS={morning:['🌅','9:00 AM'],afternoon:['☀️','1:00 PM'],evening:['🌙','6:00 PM']};
// every sentence starts with a capital; web addresses and "e.g." are left alone
const cap=x=>x&&x.replace(/(^\s*|(?<!e\.g|i\.e)[.!?]\s+)([a-z])(?![a-z0-9-]*\.[a-z])/g,(m,a,c)=>a+c.toUpperCase());
const make=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls;if(text)e.textContent=text;return e};
let activeTab='plan';
let changedKeys=new Set();   // "day|part" of cards altered by a change that is not saved yet
function formatPlan(box,mode){
  const lines=box.textContent.replace(/\*\*|^#+\s*/gm,'').split('\n').map(x=>x.replace(/^\s*[-*•]\s+/,'').trim()).filter(Boolean);
  const stops=[],intro=[],book=[],notes=[],stays={};let day=null,title='',booking=false;
  for(const line of lines){
    let m;
    if((m=line.match(/^day\s*(\d+)\s*[:\-–—]?\s*(.*)$/i))){day=m[1];title=m[2];booking=false;continue}
    if((m=line.match(/^book(?:ing)? ahead\s*:?\s*(.*)$/i))){booking=true;if(m[1])book.push(m[1]);continue}
    if((m=line.match(/^note\s*:\s*(.*)$/i))){notes.push(m[1]);continue}
    if(booking){book.push(line);continue}
    if(!day){intro.push(line);continue}
    if(/^\(?(please book|you might want|consider booking|details (come|from)|these details|sources?\b)/i.test(line)){notes.push(line);continue}
    if((m=line.match(/^stay\s*:\s*(.*)$/i))){stays[day]=m[1].replace(/\s*\(.*|[.,;]\s*$/g,'').trim();continue}
    if((m=line.match(/^(morning|afternoon|evening)\s*:\s*(?:\[\s*([^|\]]+?)\s*\|\s*([^\]]+?)\s*(?:->|>|→)\s*([^\]]+?)\s*\])?\s*(.*)$/i))){
      const [what,parking]=m[5].split(/\s*Parking\s*:\s*/i),part=m[1].toLowerCase();
      stops.push({day,title,part,time:m[2]||PARTS[part][1],from:m[3],to:m[4],what,parking});continue}
    const last=stops[stops.length-1];
    if(!last||last.day!==day)continue;
    if((m=line.match(/^parking\s*:\s*(.*)$/i)))last.parking=m[1];else last.what+=' '+line;
  }
  lastPlan=null;
  if(!stops.length)return;   // not an itinerary: leave the text as it is
  for(const p of stops){p.title=cap(p.title);p.what=cap(p.what);p.parking=cap(p.parking);p.from=cap(p.from);p.to=cap(p.to)}
  intro.forEach((x,i)=>intro[i]=cap(x));
  for(const d in stays)stays[d]=cap(stays[d]);
  // every night needs a bed: if the plan names no town, use where the evening ends
  const last=stops[stops.length-1].day;
  for(const p of stops)if(p.day!==last&&p.part==='evening'&&!stays[p.day]&&p.to)stays[p.day]=p.to;
  const alertFor=d=>{
    const a=make('div','stayalert'),link=make('a','','Book now');
    a.append(make('span','','🛏️ Night '+d+': stay in '+stays[d]+'. Rooms can fill up.'),link);
    link.href='https://www.google.com/travel/search?q='+encodeURIComponent('hotels in '+stays[d]);link.target='_blank';link.rel='noopener';
    return a;
  };
  // one tidy item per thing to book; cautions move to "Good to know"; rooms have their own box
  const items=[];
  for(const x of book.splice(0).flatMap(l=>l.split(/(?<!e\.g|i\.e)(?<=[.!?])\s+/))){
    if(/\b(unverified|unconfirmed|estimates?d?|arrive|please|road|web search|suggest\w*|busy periods)\b/i.test(x)){notes.push(x);continue}
    for(const item of x.split(x.includes(';')?';':/,(?![^()]*\))/)){
      const name=item.replace(/^\s*(and\s+)?|[\s.]+$/g,'');
      if(name&&!(Object.keys(stays).length&&/\b(night \d|rooms?|hotels?|lodging|accommodations?|stay)\b/i.test(name)))items.push(name);
    }
  }
  book.push(...items);
  book.forEach((x,i)=>book[i]=cap(x));notes.forEach((x,i)=>notes[i]=cap(x));
  lastPlan={stops,stays,book,intro,notes};
  box.textContent='';
  // three tabs keep the page to one screen: the day plan, things to book, and cautions
  const tabs=make('nav','tabs'),panels={},buttons={};
  const showTab=k=>{activeTab=k;for(const x in panels)panels[x].hidden=x!==k;for(const x in buttons)buttons[x].setAttribute('aria-pressed',x===k);tabs.querySelectorAll('.day').forEach(b=>b.setAttribute('aria-pressed',k==='plan'&&b.dataset.day===shownDay))};
  let shownDay='';
  const addTab=(k,label)=>{const b=make('button','tab',label);b.type='button';b.onclick=()=>showTab(k);buttons[k]=b;tabs.append(b);panels[k]=make('div','panel-'+k);return panels[k]};
  const planBox=panels.plan=make('div','panel-plan');
  const groups=[];
  for(const d of Object.keys(stays).map(Number).sort((a,b)=>a-b)){
    const g=groups[groups.length-1];
    if(g&&g.town===stays[d]&&g.to===d-1)g.to=d;else groups.push({town:stays[d],from:d,to:d});
  }
  const nights=Object.keys(stays).length,toBook=book.length+nights;
  const bookBox=addTab('book','Bookings'+(toBook?' · '+toBook:''));
  box.append(tabs,planBox,bookBox);
  // what cannot wait stays in sight above the day: closures, access problems and rooms
  const urgent=notes.filter(x=>/\b(clos(ed|es|ure|ures)|chain control|cannot be|not reachable|sold out|permit required|⚠️)|^⚠️/i.test(x));
  if(urgent.length){
    const w=make('div','urgent','⚠️ '+urgent[0].replace(/^⚠️\s*/,''));linkify(w);
    planBox.append(w);
  }
  intro.forEach(x=>planBox.append(make('p','',x)));
  const n=stops.length,at=i=>n>1?i/(n-1)*100:50;
  const days=[...new Set(stops.map(p=>p.day))];
  const card=make('section','trip'),road=make('div','road'),car=make('span','car'),heading=make('h3','daytitle'),cards=make('div','parts');
  const firstTab=tabs.firstChild;
  days.forEach(d=>{const b=make('button','day','Day '+d);b.type='button';b.dataset.day=d;b.onclick=()=>{showTab('plan');go(stops.findIndex(p=>p.day===d))};tabs.insertBefore(b,firstTab)});
  stops.forEach((p,i)=>{
    const dot=make('button',changedKeys.has(p.day+'|'+p.part)?'waypoint changed':'waypoint');dot.type='button';dot.style.left=at(i)+'%';dot.setAttribute('aria-label','Day '+p.day+' '+p.part);dot.onclick=()=>{showTab('plan');go(i)};road.append(dot);
  });
  road.append(car);
  function partCard(p){
    const c=make('article','part'+(changedKeys.has(p.day+'|'+p.part)?' changedpart':''));
    c.append(make('h4','',PARTS[p.part][0]+' '+p.part[0].toUpperCase()+p.part.slice(1)),make('p','when','Leave '+p.time),make('p','sug','suggested time'));
    if(changedKeys.has(p.day+'|'+p.part))c.append(make('span','updated','✏️ Updated'));
    if(p.from)c.append(make('p','route','📍 '+p.from+' → '+p.to));
    c.append(make('p','',p.what));
    if(WEAK_SIGNAL.test([p.from,p.to,p.what].join(' ')))c.append(make('div','maptip','📶 Signal may be weak here. Have your offline map ready.'));
    if(p.parking)c.append(make('p','park','🅿️ '+p.parking));
    linkify(c);return c;
  }
  function go(i){
    const now=Math.max(0,Math.min(n-1,i)),d=stops[now].day,first=stops.findIndex(p=>p.day===d);
    car.style.left=at(now)+'%';
    car.textContent=mode==='fly'&&!now?'✈️':'🚗';
    road.querySelectorAll('.waypoint').forEach((dot,k)=>dot.classList.toggle('done',k<=now));
    shownDay=d;tabs.querySelectorAll('.day').forEach(b=>b.setAttribute('aria-pressed',activeTab==='plan'&&b.dataset.day===d));
    const name=stops[first].title;heading.textContent='Day '+d+(name?' · '+name:'');
    cards.replaceChildren(...stops.filter(p=>p.day===d).map(partCard));
  }
  card.append(heading,road);planBox.append(card,cards);go(0);
  if(nights){
    const h=make('section','daycard staybox');h.append(make('h3','','⏰ Book your stay now'),make('p','fillnote','Rooms can fill up, so book early.'));
    const grid=make('div','nightgrid');
    for(const g of groups){
      const tile=make('div','nighttile'),link=make('a','','Book now'),many=g.to-g.from+1;
      tile.append(make('span','when',many>1?'🌙 Nights '+g.from+'–'+g.to:'🌙 Night '+g.from),make('strong','',g.town),make('span','len',many+(many>1?' nights':' night')),link);
      link.href='https://www.google.com/travel/search?q='+encodeURIComponent('hotels in '+g.town);link.target='_blank';link.rel='noopener';
      grid.append(tile);
    }
    h.append(grid);bookBox.append(h);
  }
  if(book.length){
    const b=make('section','daycard');
    b.append(make('h3','','🎟️ Local activities: book ahead'));
    for(const name of book){
      const row=make('div','booktodo'),link=make('a','','Find booking');
      link.href='https://www.google.com/search?q='+encodeURIComponent(name+' '+(openPlan?openPlan.t.dest:askDest)+' booking');link.target='_blank';link.rel='noopener';
      row.append(make('span','',name),link);linkify(row);b.append(row);
    }
    bookBox.append(b);
  }
  if(!toBook)bookBox.append(make('p','empty','Nothing in this plan needs booking.'));
  // Good to know sits on the left, each item with a small icon and a heading
  const KINDS=[[/chain control|highway|road|traffic|driv/i,'🛣️','Road conditions'],[/park/i,'🅿️','Parking'],[/sunrise|sunset|photo/i,'📷','Sun and photos'],[/snow|weather|rain|wind|heat|cold|ice\b/i,'🌦️','Weather'],[/clos|permit|reserv|ticket|sold out/i,'🎟️','Before you go']];
  const know=$('knowside'),items2=[];
  const top=make('div','knowtop'),count=make('span','knowcount'),prev=make('button','','‹'),next=make('button','','›'),track=make('div','knowtrack');
  prev.type=next.type='button';prev.setAttribute('aria-label','Previous tip');next.setAttribute('aria-label','Next tip');
  top.append(make('h3','knowhead','💡 Good to know'),count,prev,next);know.replaceChildren(top,track);
  // one tip at a time: arrows or a swipe move along; it never moves by itself
  const slide=()=>Math.round(track.scrollLeft/(track.clientWidth||1));
  const mark=()=>{const n=track.children.length,i=Math.min(n-1,slide());count.textContent=(i+1)+' of '+n;prev.disabled=i<=0;next.disabled=i>=n-1;prev.hidden=next.hidden=count.hidden=n<2};
  const step=by=>track.scrollTo({left:(slide()+by)*track.clientWidth,behavior:'smooth'});
  prev.onclick=()=>step(-1);next.onclick=()=>step(1);track.addEventListener('scroll',mark);
  const row=(icon,head,text,extra)=>{const r=make('div','knowrow'),body=make('div','');body.append(make('strong','',head),make('p','',text));if(extra)body.append(extra);r.append(make('span','knowicon',icon),body);linkify(body);track.append(r)};
  for(const x of notes.filter(x=>!/what would you like to (add|remove|change)/i.test(x)).sort((a,b)=>urgent.includes(b)-urgent.includes(a))){const k=KINDS.find(k=>k[0].test(x));row(k?k[1]:'ℹ️',k?k[2]:'Tip',x.replace(/^⚠️\s*/,''))}
  if(nights){const see=make('button','linkish','See bookings');see.type='button';see.onclick=()=>showTab('book');row('🛏️','Where to stay',groups.map(g=>(g.to-g.from+1)+(g.to>g.from?' nights':' night')+' in '+g.town).join(', ')+'. Rooms can fill up.',see)}
  row('📶','Offline maps','Signal can drop. In Google Maps, tap your profile picture, then Offline maps, then Select your own map.');
  mark();
  if(activeTab==='know')activeTab='plan';
  showTab(changedKeys.size?'plan':activeTab);
}
$('edit').onclick=()=>{document.body.classList.add('editing');$('pf').hidden=false;$('edit').hidden=true;scrollTo({top:0,behavior:'smooth'})};
loadFeed();
