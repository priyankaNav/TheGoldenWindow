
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
// the article named for the event, else the place by name, else its town
async function eventPhoto(ev,title,state){
  const p=title&&(await wikiPics([title],1280))[title];
  return isJpg(p)?p:await findPlace(ev.name,state)||await findPlace(ev.region,state);
}
async function paint(box,id){
  const ev=feedData&&feedData.events.find(e=>e.id===id),title=(ev&&ev.wiki)||PHOTOS[id];if(!ev)return;
  box.dataset.pic=id;
  const p=await (picCache[id+title]||=eventPhoto(ev,title,feedData.place.state));if(!p){delete picCache[id+title];return}
  if(box.dataset.pic!==id)return;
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
// the + that adds a place to the itinerary, on the cards and on the timeline
function addButton(ev){
  const plus=el('button','+','tladd');plus.type='button';plus.dataset.add=ev.id;
  plus.title='Add to my itinerary';plus.setAttribute('aria-label','Add '+ev.name+' to my itinerary');return plus;
}
// the three most urgent bookings, one per place
function drawNow(list,today){
  const d=feedData,both=[d.current_season,d.next_season].filter((s,i)=>list.some(e=>i?e.seasons[0]===s:e.seasons.includes(s)));
  const month=iso=>day(iso).toLocaleDateString('en-US',{month:'long',year:'numeric'}),ends=list.map(e=>e.end).sort(),first=[...list.map(e=>e.start),today].sort().find(x=>x>=today)||today;
  $('ovtitle').textContent=(both.join(' and ').replace(/ and (\w)/,(m,c)=>' and '+c.toLowerCase())||'Coming up')+' in '+d.place.state;
  $('ovmeta').textContent=month(list.some(e=>e.start<=today)?today:first)+' to '+month(ends[ends.length-1])+' · '+list.length+(list.length===1?' place':' places');
  $('now3').replaceChildren(...list.slice(0,3).map(ev=>{
    const p=[...ev.plan].sort((x,y)=>x.act_on.localeCompare(y.act_on))[0],c=el('article','','todo'),ph=el('div','','todophoto'),b=el('div','','todobody');
    ph.append(el('span',ev.start<=today?'In season now':'From '+nice(ev.start),'tag'),addButton(ev));paint(ph,ev.id);
    const go=el('button',chipFor(p,today).textContent+' →');go.type='button';go.onclick=()=>openPage(ev);
    b.append(el('b',ev.name),el('span',ev.region+' · '+nice(ev.start)+' to '+nice(ev.end)),go);c.append(ph,b);return c}));
}
// bar = best window, dot = first date to book by
// the + beside a place on the timeline: add it to the trip on screen, or say why it cannot be added
async function cannotAdd(ev,plan){
  if(!plan||!document.body.classList.contains('planned')||document.body.classList.contains('failed'))return 'Plan a trip or open a saved one first, then tap + to add '+ev.name+'.';
  const parts=plan.t.dest.split(',').map(x=>x.trim()),state=parts[parts.length-1];
  if(state!==feedData.place.state)return ev.name+' is in '+feedData.place.state+', but your trip is in '+state+'.';
  if(day(ev.end)<day(feedData.today))return 'The season for '+ev.name+' has ended.';
  const t=plan.draftT||plan.t;
  if(t.start&&(day(ev.end)<tripDay(t.start)||day(ev.start)>tripDay(t.start,Number(t.days)-1)))
    return ev.name+' is best from '+nice(ev.start)+' to '+nicey(ev.end)+', but your trip is '+tripDates(t)+'.';
  if(inPlan(ev)||(plan.draft||plan.text).toLowerCase().includes(ev.name.toLowerCase()))return ev.name+' is already in your itinerary.';
  const at=ev.lat!=null?[ev.lat,ev.lon]:SPOTS[ev.id];
  if(parts.length<2||!at)return '';   // no town or position to measure from: the AI judges the fit
  const here=await coordsOf(parts[0],state);
  if(!here)return '';
  const hours=Math.round(milesBetween(here,{lat:at[0],lon:at[1]})*1.2/50);
  return hours>4?ev.name+' does not fit: it is about '+hours+' hours each way from '+parts[0]+'.':'';
}
document.addEventListener('click',async e=>{
  const plus=e.target.closest('[data-add]');
  if(!plus||busy)return;
  const ev=feedData.events.find(x=>x.id===plus.dataset.add);if(!ev)return;
  document.querySelectorAll('.tlmsg').forEach(x=>x.remove());
  const why=await cannotAdd(ev,openPlan).catch(()=>'');
  if(why){const p=document.createElement('p');p.className='tlmsg';p.setAttribute('role','alert');p.textContent='⚠️ '+why;plus.parentNode.after(p);return}
  followUp('Add these to the itinerary, on the days where they fit best: '+ev.name+' ('+ev.region+'). Its best time is '+nice(ev.start)+' to '+nicey(ev.end)+'. If it cannot fit without too much driving or too little time, leave the itinerary unchanged and reply with only one short line starting "Not added:" saying why.',
    'Add '+ev.name+' to my trip');
});
// is this place part of the itinerary on screen? The AI may shorten a name, so most of its telling words in one stop are enough
const COMMON=/^(the|and|for|with|near|from|season|winter|spring|summer|fall|peak|visit|tour|drive|through|walk|sunset|sunrise|light|festival|watching)$/i;
function inPlan(ev){
  if(!lastPlan)return false;
  const flat=x=>String(x||'').toLowerCase().replace(/[’‘]/g,"'"),short=flat(ev.name).split(/[,('"]/)[0].trim();
  const telling=[...new Set(short.split(/[^\p{L}\p{N}]+/u).filter(w=>w.length>2&&!COMMON.test(w)))],need=Math.max(2,Math.ceil(telling.length*2/3));
  return lastPlan.stops.some(s=>{
    const text=flat([s.from,s.to,s.what].join(' '));
    if(text.includes(flat(ev.name))||short.length>5&&text.includes(short))return true;
    const said=new Set(text.split(/[^\p{L}\p{N}]+/u));return telling.filter(w=>said.has(w)).length>=need;
  });
}
// places in the itinerary are green with a tick, on the timeline, the map and the cards
function markPlan(){
  if(!feedData)return;
  let any=false;
  for(const ev of feedData.events){
    const yes=inPlan(ev);
    document.querySelectorAll('#timeline .tline,#map .pin').forEach(x=>{if(x.dataset.id===ev.id){x.classList.toggle('inplan',yes);any||=yes}});
    document.querySelectorAll('#home [data-add]').forEach(b=>{if(b.dataset.add!==ev.id)return;
      b.classList.toggle('inplan',yes);b.textContent=yes?'✓':'+';b.title=yes?'In your itinerary':'Add to my itinerary';b.setAttribute('aria-label',yes?ev.name+' is in your itinerary':'Add '+ev.name+' to my itinerary')});
  }
  document.querySelector('.tkey .kplan').hidden=!any;
}
function drawTimeline(list,today){
  const t=day(today),from=new Date(t.getFullYear(),t.getMonth(),1,12);
  const last=new Date(Math.max(...list.map(e=>day(e.end)))),to=new Date(last.getFullYear(),last.getMonth()+1,1,12);
  const pct=d=>Math.min(100,Math.max(0,(d-from)/(to-from)*100));
  const head=el('div','','months'),row1=el('div'),axis=el('div','','axis'),starts=[];row1.append(el('b','Place'),axis);head.append(row1);
  for(let m=new Date(from);m<to;m.setMonth(m.getMonth()+1)){
    const next=new Date(m.getFullYear(),m.getMonth()+1,1,12),l=el('span',m.toLocaleDateString('en-US',{month:'short'}));
    l.style.left=(pct(m)+pct(next))/2+'%';axis.append(l);if(m>from)starts.push(pct(m))}
  $('timeline').replaceChildren(head,...list.map((ev,i)=>{
    const line=el('button','','tline'),name=el('span',ev.name,'tname'),track=el('span','','track'),bar=el('i','','bar'),dot=el('i','','dot');
    line.type='button';line.dataset.id=ev.id;line.onclick=()=>line.getAttribute('aria-pressed')==='true'?openPage(ev):pick(ev);
    name.append(el('small',nice(ev.start)+' to '+nice(ev.end)));
    bar.style.left=pct(day(ev.start))+'%';bar.style.width=(pct(day(ev.end))-pct(day(ev.start)))+'%';
    dot.style.left=Math.max(2,pct(day(soonest(ev)<today?today:soonest(ev))))+'%';
    line.title='Book by '+nice(soonest(ev));
    track.append(...starts.map(x=>{const g=el('i','','mline');g.style.left=x+'%';return g}),bar,dot);
    line.append(el('span',String(i+1),'tnum'),name,track);
    const row=el('div','','tlrow');row.append(line,addButton(ev));return row}));
  markPlan();
}
// approximate positions [latitude, longitude] and a simplified state outline
const SPOTS={keyhole:[36.24,-121.82],monarchs:[35.13,-120.64],firefall:[37.73,-119.63],waterfalls:[37.73,-119.63],
 yosemite_summer:[37.73,-119.63],wildflowers:[33.26,-116.37],poppies:[34.73,-118.40],whales:[36.62,-121.90],fall_colors:[37.98,-119.12]};
let stateShapes=null;   // simplified outlines from the us-atlas package
const shapes=()=>stateShapes||=api('/api/states').then(r=>r.json());
function projection(rings){
  const pts=rings.flat(),lons=pts.map(p=>p[0]),lats=pts.map(p=>p[1]);
  const w=Math.min(...lons),e=Math.max(...lons),s=Math.min(...lats),n=Math.max(...lats),k=Math.cos((s+n)/2*Math.PI/180);
  const scale=Math.min(230/((e-w)*k),300/(n-s)),x0=(432-(e-w)*k*scale)/2,y0=(350-(n-s)*scale)/2;   // room at the sides for names
  return (lat,lon)=>[x0+(lon-w)*k*scale,y0+(n-lat)*scale];
}
function svg(tag,attrs,text){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const k in attrs)e.setAttribute(k,attrs[k]);if(text)e.textContent=text;return e}
// the chosen place is highlighted on the timeline and the map, with a way into its page under the map
function pick(ev){
  document.querySelectorAll('#timeline .tline').forEach(x=>x.setAttribute('aria-pressed',x.dataset.id===ev.id));
  document.querySelectorAll('#map .pin').forEach(x=>x.classList.toggle('on',x.dataset.id===ev.id));
  const text=el('div'),go=el('button','↗');text.append(el('b',ev.name),el('small',ev.region+' · '+nice(ev.start)+' to '+nice(ev.end)));
  go.type='button';go.setAttribute('aria-label','Open '+ev.name);go.onclick=()=>openPage(ev);$('mappick').replaceChildren(text,go);
}
async function drawMap(list){
  const state=feedData.place.state;$('mapstate').textContent=state+', US';pick(list[0]);
  const rings=(await shapes())[state];if(!rings||feedData.place.state!==state)return;
  const to=projection(rings),root=svg('svg',{viewBox:'0 0 432 350',role:'group','aria-label':'Map of '+state+' with the places to visit'});
  for(const r of rings)root.append(svg('polygon',{points:r.map(([lo,la])=>to(la,lo).join(',')).join(' ')}));
  const pins=list.map((ev,i)=>{const at=ev.lat!=null?[ev.lat,ev.lon]:SPOTS[ev.id];if(!at)return null;const [x,y]=to(...at);return {ev,n:i+1,x,y,side:x<216?-1:1}}).filter(Boolean);
  // numbers stand beside their spot, pushed apart so that close places stay readable
  for(const side of [-1,1]){
    const col=pins.filter(p=>p.side===side).sort((a,b)=>a.y-b.y);let y=-99;
    for(const p of col)y=p.py=Math.max(p.y,y+31,18);
    for(let i=col.length-1,max=332;i>=0;i--){col[i].py=Math.min(col[i].py,max);max=col[i].py-31}
  }
  for(const {ev,n,x,y,py,side} of pins){
    const px=Math.min(410,Math.max(22,x+side*26)),g=svg('g',{class:'pin',tabindex:0,role:'button','aria-label':n+', '+ev.name+', '+ev.region}),room=Math.floor((side<0?px-20:412-px)/6.6);
    g.dataset.id=ev.id;g.onclick=()=>pick(ev);g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(ev)}};
    g.append(svg('title',{},ev.name),svg('line',{x1:x,y1:y,x2:px,y2:py}),svg('circle',{class:'at',cx:x,cy:y,r:3}),svg('circle',{class:'disc',cx:px,cy:py,r:13}),svg('text',{class:'n',x:px,y:py+4},String(n)),
      svg('text',{class:'where',x:px+side*18,y:py+4,'text-anchor':side<0?'end':'start'},ev.region.length>room?ev.region.slice(0,Math.max(3,room-1)).trim()+'…':ev.region));
    root.append(g);
  }
  $('map').replaceChildren(root);
  const on=document.querySelector('#timeline [aria-pressed=true]'),now=on&&list.find(e=>e.id===on.dataset.id);if(now)pick(now);
  markPlan();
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
  $('booking').replaceChildren();
  document.querySelectorAll('.sec').forEach(x=>x.hidden=!soon.length);
  if(soon.length){drawNow(soon,d.today);drawTimeline(soon,d.today);drawMap(soon)}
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
  const q=$('q').value.trim();openAskView();if(q)followUp(q)};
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
  const areas=[...new Set([...(POPULAR_PLACES[state]||[]),...(AREAS[state]||[])])];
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
  const any=el('option','All states');any.value='';
  $('state').replaceChildren(any,...Object.keys(all).map(n=>el('option',n)));$('state').value=now;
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
// a drive that cannot fit in the days is refused before the AI is asked
async function tooFar(t){
  if(t.mode!=='drive')return '';
  const state=t.dest.split(',').pop().trim(),town=t.dest.split(',')[0].trim();
  const a=await coordsOf(t.from.split(',')[0].trim(),''),b=await coordsOf(town,state);
  if(!a||!b)return '';
  const hours=Math.round(milesBetween(a,b)*1.2/60);
  return hours*2>Number(t.days)*8?'Too far to drive: about '+hours+' hours each way. Choose Flight or add more days.':'';
}
// the AI's refusal, wherever it put it in the reply, kept short
function refusal(text){
  const m=text.match(/cannot plan:\s*([^\n]+)/i);
  if(!m)return '';
  let why=m[1].trim();
  if(why.length>160)why=why.split(/;|(?<=[a-z0-9)]{3}[.!?])\s/)[0];
  return 'Cannot plan: '+why.replace(/[;,\s]+$/,'');
}
// back to the Plan a trip form, with the reason highlighted by the button
function refuse(why){
  document.body.classList.remove('planned','editing','failed');
  $('itin').hidden=true;$('pf').hidden=false;$('edit').hidden=true;$('today').classList.remove('waiting');
  status('');
  $('refused').textContent='⚠️ '+why;$('refused').hidden=false;
  setTimeout(()=>$('refused').scrollIntoView({block:'center'}),50);
}
let hawaiiTowns=[];
// the warning goes away as soon as the trip is edited
for(const type of ['input','change'])$('pf').addEventListener(type,()=>{$('refused').hidden=true});
const post=(url,body)=>api(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
function tripLinks(mode,from,dest){
  const e=encodeURIComponent;
  const a=el('a',mode==='drive'?'Route in Google Maps':'Google Flights');a.target='_blank';a.rel='noopener';
  a.href=mode==='drive'?'https://www.google.com/maps/dir/?api=1&travelmode=driving&origin='+e(from)+'&destination='+e(dest)
    :'https://www.google.com/travel/flights?q='+e('Flights from '+from+' to '+dest);
  const pdf=el('button','Download PDF');pdf.type='button';pdf.onclick=()=>downloadPdf(mode,from,dest,pdf);
  $('itinLinks').replaceChildren(a,pdf);
}
// the PDF file, written with jsPDF. Its built-in fonts have no emoji, so text is cleaned first
let lastPlan=null;
function pdfText(x){
  return String(x||'').replace(/→/g,'>').replace(/[‘’ʻ]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/…/g,'...')
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7e\xa0-\xff\n]/g,'').trim();
}
// a web photo cropped to fit and turned into a JPEG for the PDF; null when it cannot be loaded in time
function pdfPhoto(src,w,h,shade){
  return new Promise(done=>{
    const img=new Image(),stop=setTimeout(()=>done(null),8000);img.crossOrigin='anonymous';
    img.onerror=()=>{clearTimeout(stop);done(null)};
    img.onload=()=>{clearTimeout(stop);try{
      const c=document.createElement('canvas'),g=c.getContext('2d'),k=Math.max(w/img.width,h/img.height);c.width=w;c.height=h;
      g.drawImage(img,(w-img.width*k)/2,(h-img.height*k)/2,img.width*k,img.height*k);
      if(shade){const f=g.createLinearGradient(0,0,0,h);f.addColorStop(0,'rgba(15,26,51,.5)');f.addColorStop(.4,'rgba(15,26,51,.2)');f.addColorStop(1,'rgba(15,26,51,.88)');g.fillStyle=f;g.fillRect(0,0,w,h)}
      done(c.toDataURL('image/jpeg',.85));
    }catch(e){done(null)}};
    img.src=src;
  });
}
// the cover photo and one per stop, all of the places themselves
async function pdfPhotos(dest){
  const out={credits:{},stops:new Map()},tripDest=openPlan?openPlan.t.dest:askDest||dest,note=(name,pic)=>{out.credits[pic.file]=name};
  const cover=(async()=>{const pic=await (destPics[tripDest]||=findDest(tripDest)).catch(()=>null);if(!pic)return;
    out.cover=await pdfPhoto(pic.src,1224,440,true);if(out.cover)note(tripDest.split(',')[0].trim(),pic)})();
  await Promise.all([cover,...(lastPlan?lastPlan.stops:[]).filter(s=>s.to||s.from).map(async s=>{
    const place=s.to||s.from;   // the same photo as on the page
    const pic=await (placePics[place+'|'+tripDest]||=findPlace(place,tripDest.split(',').pop().trim())).catch(()=>null);if(!pic)return;
    const data=await pdfPhoto(pic.src,300,240);if(data){out.stops.set(s,data);note(place,pic)}})]);
  return out;
}
function makePdf(mode,from,dest,photos={credits:{},stops:new Map()}){
  const doc=new jspdf.jsPDF({unit:'pt',format:'letter',compress:true}),W=612,H=792,M=40,CW=W-M*2,END=H-46,q=encodeURIComponent;
  const NAVY='#0f1a33',SOFT='#4a5266',GOLD='#d9a21b',BROWN='#7a5200',EDGE='#e7dcc4';
  const p=lastPlan,t=openPlan&&(openPlan.draftT||openPlan.t),trip=t&&t.dest===dest?t:null;
  const paper=()=>{doc.setFillColor('#fcf7ee');doc.rect(0,0,W,H,'F')};
  let y=0;
  const newPage=()=>{doc.addPage();paper();y=M};
  const room=h=>{if(y+h>END)newPage()};
  const font=(size,style,color,face)=>{doc.setFont(face||'helvetica',style||'normal');doc.setFontSize(size);doc.setTextColor(color||NAVY)};
  const lines=(text,width)=>{const s=pdfText(text);return s?doc.splitTextToSize(s,width):[]};
  const put=(all,x,top,size,lead=1.38)=>{all.forEach((l,i)=>doc.text(l,x,top+size+i*size*lead));return top+all.length*size*lead};
  const card=(x,top,w,h,fill='#ffffff',edge=EDGE,r=9)=>{doc.setFillColor(fill);doc.setDrawColor(edge);doc.setLineWidth(.8);doc.roundedRect(x,top,w,h,r,r,'FD')};
  const write=(text,{x=M,width=CW,size=10.5,style,color,gap=5}={})=>{
    font(size,style,color);
    for(const l of lines(text,width)){room(size*1.45);font(size,style,color);doc.text(l,x,y+size);y+=size*1.45}
    y+=gap;
  };
  const heading=(text,keep=90)=>{room(keep);y+=10;font(17,'bold',NAVY,'times');doc.text(pdfText(text),M,y+15);y+=26};
  const pill=(text,right,top,url)=>{font(9,'bold',NAVY);const w=doc.getTextWidth(text)+22;doc.setFillColor('#ffc84a');doc.roundedRect(right-w,top,w,18,9,9,'F');doc.text(text,right-w+11,top+12.2);doc.link(right-w,top,w,18,{url});return w};
  const hotels=town=>'https://www.google.com/travel/search?q='+q('hotels in '+town);

  // cover
  paper();const parts=dest.split(',').map(x=>x.trim()),CH=220;
  if(photos.cover)doc.addImage(photos.cover,'JPEG',0,0,W,CH);else{doc.setFillColor(NAVY);doc.rect(0,0,W,CH,'F')}
  doc.setFillColor(GOLD);doc.rect(0,CH,W,3,'F');
  font(15,'bold','#ffffff','times');doc.text('Golden Window',M,36);
  if(parts.length>1){font(10,'bold','#ffd982');doc.text(pdfText(parts[parts.length-1]).toUpperCase(),M,CH-66,{charSpace:1.2})}
  let big=36;font(big,'bold','#ffffff','times');while(big>18&&doc.getTextWidth(pdfText(parts[0]))>CW)font(--big,'bold','#ffffff','times');
  doc.text(pdfText(parts[0]),M,CH-34);
  y=CH+18;

  // the trip in a few facts
  const days=p?Number(p.stops[p.stops.length-1].day):0,towns=p?[...new Set(Object.values(p.stays))]:[];
  const facts=[[mode==='drive'?'Drive from':'Fly from',from],...(days?[['Length',days+(days===1?' day':' days')]]:[]),...(trip&&trip.start?[['Dates',tripDates(trip)]]:[]),...(towns.length?[['Stay in',towns.join(', ')]]:[])];
  const fw=(CW-(facts.length-1)*10)/facts.length;font(11.5,'bold');
  const cells=facts.map(f=>lines(f[1],fw-22).slice(0,2)),fh=34+Math.max(...cells.map(c=>c.length))*15;
  facts.forEach((f,i)=>{const x=M+i*(fw+10);card(x,y,fw,fh);font(8.5,'normal',SOFT);doc.text(f[0],x+11,y+17);font(11.5,'bold');put(cells[i],x+11,y+21,11.5,1.28)});
  y+=fh+8;

  if(!p)write($('itinText').textContent);
  else{
    const route=[from];
    for(const st of p.stops)for(const town of [st.from,st.to])if(town&&town!==route[route.length-1])route.push(town);
    if(route.length>1){
      heading('Your route');let x=M;
      // Google Maps accepts up to 9 stops between the start and the end
      if(mode==='drive')pill('Open in Google Maps',M+CW,y-23,'https://www.google.com/maps/dir/?api=1&travelmode=driving&origin='+q(route[0])+'&destination='+q(route[route.length-1])+'&waypoints='+q(route.slice(1,-1).slice(0,9).join('|')));
      for(const [i,town] of route.entries()){
        font(9.5,'bold');const name=lines(town,CW-40)[0]||'',w=doc.getTextWidth(name)+18;
        if(x+w>M+CW){x=M;y+=26;room(26);font(9.5,'bold')}
        doc.setFillColor('#fdf0cc');doc.roundedRect(x,y,w,20,10,10,'F');doc.text(name,x+9,y+13.4);x+=w;
        if(i<route.length-1&&x+17+doc.getTextWidth(pdfText(route[i+1]))+18<=M+CW){doc.setDrawColor(GOLD);doc.setLineWidth(1.2);doc.line(x+4,y+10,x+13,y+10);doc.line(x+10,y+7,x+13,y+10);doc.line(x+10,y+13,x+13,y+10);x+=17}else x=W
      }
      y+=30;
    }
    p.intro.forEach(x=>write(x));
    let day=null;
    p.stops.forEach((st,i)=>{
      const pic=photos.stops.get(st),tx=M+(pic?122:16),tw=CW-(pic?122:16)-14;
      font(12,'bold',NAVY,'times');const name=lines(st.from?st.from+'  >  '+st.to:'',tw);
      font(10);let what=lines(st.what,tw);const rest=what.slice(34);what=what.slice(0,34);   // a very long text runs on under its card
      font(9);const park=st.parking?lines('Parking: '+st.parking,tw):[];
      const body=30+name.length*16+what.length*13.8+(park.length?park.length*12.4+4:0)+10,h=Math.max(pic?100:54,body);
      if(st.day!==day){
        day=st.day;room(h+44);y+=12;
        doc.setFillColor(NAVY);doc.roundedRect(M,y,52,22,11,11,'F');font(10.5,'bold','#ffffff');doc.text('Day '+day,M+26,y+14.6,{align:'center'});
        font(17,'bold',NAVY,'times');const title=lines(st.title,CW-64).slice(0,2);title.forEach((l,k)=>doc.text(l,M+62,y+16+k*19));y+=30+Math.max(0,title.length-1)*19;
      }
      room(h+8);card(M,y,CW,h);
      if(pic){doc.addImage(pic,'JPEG',M+8,y+8,102,h>120?82:h-16);}
      font(11,'bold',BROWN);const clock=pdfText(st.time);doc.text(clock,tx,y+20);const cw=doc.getTextWidth(clock);
      font(9,'normal',SOFT);doc.text(st.part[0].toUpperCase()+st.part.slice(1),tx+cw+8,y+20);
      let ty=y+27;font(12,'bold',NAVY,'times');ty=put(name,tx,ty,12,16/12);
      font(10,'normal','#2c3650');ty=put(what,tx,ty+1,10);
      if(park.length){font(9,'normal',SOFT);put(park,tx,ty+4,9)}
      y+=h+8;if(rest.length)write(rest.join(' '),{size:10});
      if(p.stops[i+1]?.day!==day&&p.stays[day]){
        room(38);card(M,y,CW,30,'#fdf0cc','#ecd08a');
        font(10.5,'bold');doc.text(lines('Night '+day+': stay in '+p.stays[day],CW-110)[0],M+14,y+19);
        pill('Find a room',M+CW-8,y+6,hotels(p.stays[day]));y+=38;
      }
    });
    if(p.book.length){
      heading('Book ahead');
      for(const r of p.reserve.filter(r=>!r.option)){
        const name=r.name,more=[r.day?'Day '+r.day:'',r.need==='required'?'reservation required':r.need?'often sells out':'',r.early].filter(Boolean).join(', ');
        font(10.5);const all=lines(name+(more?' ('+more+')':''),CW-150),h=Math.max(30,all.length*14.5+14);room(h+6);card(M,y,CW,h);
        doc.setDrawColor(GOLD);doc.setLineWidth(1.2);doc.roundedRect(M+12,y+h/2-6,12,12,2,2,'S');
        font(10.5);put(all,M+34,y+(h-all.length*14.5)/2,10.5);
        pill('Find booking',M+CW-8,y+h/2-9,'https://www.google.com/search?q='+q(name+' '+dest+' booking'));y+=h+6;
      }
    }
  }
  const tips=[...(p?p.notes:[]),'Download offline maps before you leave, because signal can be weak. In Google Maps, tap your profile picture, then Offline maps, then Select your own map.','Departure times are suggestions, not schedules.'];
  heading('Good to know');
  for(const tip of tips){font(10);const all=lines(tip,CW-18);if(!all.length)continue;room(Math.min(all.length,4)*14);
    doc.setFillColor(GOLD);doc.circle(M+4,y+7,2.4,'F');write(tip,{x:M+16,width:CW-18,size:10,color:'#2c3650',gap:5})}
  const credits=Object.entries(photos.credits);
  if(credits.length){
    room(30);y+=6;let x=M;const say=(text,url)=>{font(8,'normal',url?BROWN:SOFT);const w=doc.getTextWidth(text);if(x+w>M+CW){x=M;y+=11;room(11);font(8,'normal',url?BROWN:SOFT)}
      if(url)doc.textWithLink(text,x,y+8,{url});else doc.text(text,x,y+8);x+=w};
    say('Photos from Wikimedia Commons:  ');credits.forEach(([file,name],i)=>say(pdfText(name)+(i<credits.length-1?',  ':''),'https://commons.wikimedia.org/wiki/File:'+q(file)));
  }
  const pages=doc.getNumberOfPages();
  for(let n=1;n<=pages;n++){
    doc.setPage(n);doc.setDrawColor(EDGE);doc.setLineWidth(.8);doc.line(M,H-34,W-M,H-34);font(8,'normal',SOFT);
    doc.text('AI suggestion: check times, openings and prices before you book.',M,H-21);doc.text('Page '+n+' of '+pages,W-M,H-21,{align:'right'});
  }
  return doc;
}
const pdfName=dest=>pdfText('Golden Window - '+dest).replace(/[^A-Za-z0-9 .,_-]/g,'')+'.pdf';
async function downloadPdf(mode,from,dest,button){
  const label=button&&button.textContent;if(button){button.disabled=true;button.textContent='Preparing PDF…'}
  try{
    // without photos (offline, or slow) the PDF is still made
    const photos=await Promise.race([pdfPhotos(dest).catch(()=>undefined),new Promise(r=>setTimeout(r,12000))]);
    makePdf(mode,from,dest,photos||undefined).save(pdfName(dest));
  }catch(e){console.error(e);status('The PDF could not be made. Refresh the page and try again.')}
  finally{if(button){button.disabled=false;button.textContent=label}}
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
  const check='First check that this trip is possible: the destination must really be in the named state, it must be reachable by this way of travelling, and travel there and back must fit in the days with time left to enjoy it. If any of these fails, do not call any tool and reply with one line only, starting "Cannot plan:", then one sentence of under 20 words saying why and what to change. No verdict, no Note lines, nothing else. ';
  return check+'Make a '+t.days+'-day itinerary for '+t.dest+'. '+way+datesRule(t)+(t.start&&listed?' Prefer places that are at their best on those dates, and leave out any that are not. Also call search_web once for events happening in or near '+t.dest+' between those dates, include the ones that fit, and name their dates in a "Note:" line that says to confirm them on the official page. Never invent an event or a date.':'')+rule+likesRule(t.likes)+' '+data+' Write plain text without markdown. For each day write "Day N: short title", then one line each for Morning, Afternoon and Evening, shaped exactly like this: "Morning: [8:00 AM | Start place > Next place] what we will do. Parking: where to park." The time is a suggested departure time. Write full sentences that start with a capital letter. After the Evening line of every day except the last, add a line "Stay: town name" saying which one town to sleep in.'+reserveRule(t.dest,listed)+' Put every caution on its own line starting "Note:".'+POPULAR;
}
$('pf').onsubmit=async e=>{e.preventDefault();
  if(busy)return;
  const state=$('state').value,city=$('city').value,from=$('from').value.trim();
  if(!from){status('Tell us where you are starting from.');return}
  if(!state){$('refused').textContent='⚠️ Choose a state first, or tap one under Best time to visit.';$('refused').hidden=false;$('refused').scrollIntoView({block:'nearest'});return}
  if($('city').dataset.state!==state){await fillCities(state,'');status('Pick a city or area in '+state+', then plan again.');return}
  const mode=document.querySelector('[name=mode]:checked').value;
  hawaiiTowns=(await cityData).Hawaii||[];
  const refused=impossible(mode,from,state);
  // shown inside the form, by the button that was pressed, not in the status line further down
  $('refused').textContent=refused?'⚠️ '+refused:'';$('refused').hidden=!refused;
  if(refused){status('');$('refused').scrollIntoView({block:'nearest'});return}
  const t={from,days:$('days').value,mode,dest:city?city+', '+state:state,likes:picked($('triplikes')),start:$('start').value};
  busy=true;$('pgo').disabled=$('go').disabled=true;
  const far=await tooFar(t).catch(()=>'');
  if(far){busy=false;$('pgo').disabled=$('go').disabled=false;refuse(far);return}
  document.body.classList.remove('planned');
  status('');planning(true,t);$('today').hidden=false;$('today').dataset.wait='Finding places in '+t.dest+'… this can take a minute.';$('today').classList.add('waiting');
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
// the big loader stays up from "Plan my trip" until the itinerary is ready
function planning(on,t){
  if(on)$('lroute').textContent=t.from+' → '+t.dest.split(',')[0];else $('lstep').textContent='';
  $('loader').hidden=!on;document.body.classList.toggle('planning',on);
}
for(const id of ['today','itinText'])new MutationObserver(()=>{const w=$(id).dataset.wait;if(w&&w!=='Planning your trip…')$('lstep').textContent=w}).observe($(id),{attributeFilter:['data-wait']});
async function writePlan(t,listed,problem){
  planning(true,t);
  try{await planSteps(t,listed,problem)}finally{planning(false)}
}
// the itinerary, with its note and links only once there is something to act on
async function planSteps(t,listed,problem){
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
  let text=tidy($('itinText').textContent);$('itinText').textContent=text;
  // a refusal goes back to the form: nothing is shown as a trip or offered for saving
  if(refusal(text)){$('itinText').textContent='';$('go').disabled=false;refuse(refusal(text));return}
  {text=await addSunTimes(text,t.dest,trip.far,t.start);
    if(trip.far&&earlySunrise(text))text='Note: ⚠️ The Day 1 sunrise cannot be reached after travelling from '+t.from+'. See it on a later morning.\n'+text;
    $('itinText').textContent=text}
  openTrip=tripId(t);
  setOpenPlan({id:openTrip,t,text});
  showPlan(t,problem);
  askToSave(t,text);
}
const tripId=t=>[t.dest,t.from,t.days,t.mode,...(t.start?[t.start]:[])].join('|');
// the plan on screen: what a follow-up is about, and the version to go back to if a change is not kept
let openPlan=null;
// banner and card photos: free Wikipedia pictures of the place, a colour wash when there is none
const destPics={};
const isJpg=x=>x&&/\.jpe?g$/i.test(x.file);
// article titles to try for a place, always tied to its state: "Portland" in Maine must never show Oregon
const placeTitles=(name,state)=>!state?[name]:[...(/national/i.test(name)?[]:[name+' National Park']),name+', '+state,name+' ('+state+')',...(name.includes(' ')?[name]:[])];
// the destination itself, then a well known place in the same state
async function findDest(dest){
  const names=String(dest).split(',').map(x=>x.trim()).filter(Boolean),last=names[names.length-1],state=POPULAR_PLACES[last]?last:'';
  const town=names[0]===state?'':names[0],own=town?placeTitles(town,state):[],known=(POPULAR_PLACES[state]||[]).flatMap(p=>placeTitles(p,state));
  const got=await wikiPics([...own,...known],1600),first=list=>list.map(n=>got[n]).find(isJpg);
  return first(own)||(town&&state&&await findPlace(town,state))||first(known)||null;
}
async function destPhoto(dest,box,credit){
  box.dataset.dest=dest;box.style.backgroundImage='';if(credit){credit.textContent='';credit.removeAttribute('href')}
  const pic=await (destPics[dest]||=findDest(dest));
  if(!pic)delete destPics[dest];
  if(box.dataset.dest!==dest)return;
  if(!pic){
    // offline: the app has its own pictures of three California places, shown only for those or the whole state
    const own=/yosemite/i.test(dest)?2:/napa/i.test(dest)?3:/monterey/i.test(dest)||dest==='California'?1:0;
    if(own)box.style.backgroundImage='url("idea-'+own+'.jpg")';
    return;
  }
  box.style.backgroundImage='url("'+pic.src+'")';
  if(credit){credit.textContent='Photo: Wikimedia';credit.href='https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(pic.file)}
}
// a free picture for each stop; an icon on a colour wash when none is found
const placePics={},GENERIC=/^(state|national|park|beach|lake|road|point|city|county|trail|area|center|drive|view|downtown|historic|the)$/i;
async function findPlace(name,state){
  const clean=name.replace(/\(.*?\)/g,' ').replace(/\b(parking( lot| area)?|trailhead|visitor center)\b/gi,' ').replace(/\s+/g,' ').trim();
  if(!clean||/^(your |the )?(hotel|lodge|lodging|home|room)\b/i.test(clean))return null;
  const jpg=isJpg,titles=placeTitles(clean,state),got=await wikiPics(titles,640),exact=titles.map(n=>got[n]).find(jpg);if(exact)return exact;
  // otherwise search, and only trust a page that shares a telling word with the place
  const words=clean.toLowerCase().split(/\W+/).filter(w=>w.length>3&&!GENERIC.test(w));
  try{
    const url='https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=4&prop=pageimages&piprop=thumbnail|name&pilicense=free&pithumbsize=640&gsrsearch='+encodeURIComponent(clean+' '+state);
    const pages=Object.values((await (await fetch(url)).json()).query.pages).sort((a,b)=>a.index-b.index);
    for(const pg of pages){
      const x=pg.thumbnail&&{src:pg.thumbnail.source,file:pg.pageimage};
      if(jpg(x)&&words.some(w=>pg.title.toLowerCase().includes(w)))return x;
    }
  }catch(e){}
  return null;
}
async function placePhoto(name,dest,box){
  const key=name+'|'+dest,pic=await (placePics[key]||=findPlace(name,String(dest).split(',').pop().trim()));
  if(!pic){delete placePics[key];return}
  box.textContent='';box.style.backgroundImage='url("'+pic.src+'")';
  const a=make('a','pcredit','Wikimedia');a.target='_blank';a.rel='noopener';a.href='https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(pic.file);box.append(a);
}
// travel dates are optional: when given, they are shown, sent to the AI and checked against each season
const tripDay=(start,plus=0)=>{const d=new Date(start+'T12:00');d.setDate(d.getDate()+plus);return d};
const iso=d=>d.toLocaleDateString('en-CA');
const shortDate=d=>d.toLocaleDateString('en-US',{month:'short',day:'numeric'});
const tripDates=t=>t.start?shortDate(tripDay(t.start))+' to '+shortDate(tripDay(t.start,Number(t.days)-1)):'';
const datesRule=t=>t.start?' The trip runs from '+t.start+' to '+iso(tripDay(t.start,Number(t.days)-1))+'. Plan for those dates, pass '+t.start+' as trip_date when you calculate booking dates, and say in a "Note:" line if something is out of season then.':'';
function tripHead(t){
  const town=t.dest.split(',')[0].trim(),state=t.dest.includes(',')?t.dest.split(',').pop().trim():'',n=Number(t.days)-1;
  $('beyebrow').textContent=state;$('btitle').textContent=town;
  $('bsub').textContent=(t.mode==='drive'?'Drive':'Flight')+' from '+t.from+' · '+t.days+(t.days==='1'?' day':' days')+(n>0?', '+n+(n===1?' night':' nights'):'')+(t.start?' · '+tripDates(t):'');
  $('edit').textContent='✎ Edit trip';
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
$('navsaved').onclick=()=>{if(goHome()){showSaved=true;showTrips();$('saved').scrollIntoView({behavior:'smooth',block:'nearest'});$('saved').firstChild.focus({preventScroll:true})}};
$('start').min=new Date().toLocaleDateString('en-CA');
// once dates are chosen, the right side shows when each state is at its best, so the traveller can pick one.
// A general guide from typical weather and seasons, not looked up live: it costs no AI calls
const BEST_MONTHS="Alabama 3-5,10-11|Alaska 6-8|Arizona 1-4,10-12|Arkansas 4-5,9-10|California 3-5,9-11|Colorado 6-9|Connecticut 5-6,9-10|Delaware 5-6,9-10|Florida 1-4,11-12|Georgia 3-5,10-11|Hawaii 1-5,9-11|Idaho 6-9|Illinois 5-6,9-10|Indiana 5-6,9-10|Iowa 5-6,9-10|Kansas 4-6,9-10|Kentucky 4-5,9-10|Louisiana 2-5,10-11|Maine 6-10|Maryland 4-6,9-10|Massachusetts 5-6,9-10|Michigan 6-9|Minnesota 6-9|Mississippi 3-5,10-11|Missouri 4-5,9-10|Montana 6-9|Nebraska 5-6,9-10|Nevada 3-5,9-11|New Hampshire 6-10|New Jersey 5-6,9-10|New Mexico 4-5,9-10|New York 5-6,9-10|North Carolina 4-5,9-10|North Dakota 6-9|Ohio 5-6,9-10|Oklahoma 4-5,9-10|Oregon 6-9|Pennsylvania 5-6,9-10|Rhode Island 6-9|South Carolina 3-5,10-11|South Dakota 6-9|Tennessee 4-5,9-10|Texas 3-4,10-11|Utah 4-5,9-10|Vermont 6-10|Virginia 4-6,9-10|Washington 6-9|West Virginia 5-6,9-10|Wisconsin 6-9|Wyoming 6-9";
const SNOW=['California','Colorado','Idaho','Maine','Michigan','Montana','Nevada','New Hampshire','New York','Utah','Vermont','Wyoming'];
let showSaved=false;
function showSeasons(box){
  const start=$('start').value,n=Math.max(1,Number($('days').value)||1),mine=new Set();
  if(start)for(let i=0;i<n;i++)mine.add(tripDay(start,i).getMonth()+1);else mine.add(new Date().getMonth()+1);
  const states=BEST_MONTHS.split('|').map(x=>{
    const cut=x.lastIndexOf(' '),name=x.slice(0,cut),good=new Set();
    for(const r of x.slice(cut+1).split(',')){const [a,b]=r.split('-').map(Number);for(let m=a;m<=b;m++)good.add(m)}
    const snow=new Set(SNOW.includes(name)?[12,1,2,3]:[]),has=s=>[...mine].some(m=>s.has(m));
    return {name,good,snow,rank:has(good)?0:has(snow)?1:2}}).sort((a,b)=>a.rank-b.rank||a.name.localeCompare(b.name));
  const card=el('section','','sidecard seasons'),head=el('h2','Best time to visit','cardhead'),clear=el('button','Clear date','sclear');
  card.tabIndex=-1;clear.type='button';clear.onclick=()=>{$('start').value='';showTrips()};if(start)head.append(clear);
  const months=el('div','','srow shead');months.append(el('b',''),...[...'JFMAMJJASOND'].map((c,i)=>el('span',c,mine.has(i+1)?'on':'')));
  const list=el('div','','slist'),picked=$('state').value,a=start?tripDay(start):new Date(),b=start?tripDay(start,n-1):a;
  let group=-1;
  for(const s of states){
    if(s.rank!==group){group=s.rank;list.append(el('p',[start?'Great on your dates':'Great this month',start?'Snow sports on your dates':'Snow sports this month','Better at other times'][group],'sgroup'))}
    const row=el('button','','srow'+(s.rank===2?' off':''));row.type='button';row.setAttribute('aria-pressed',s.name===picked);
    const good=[...s.good].map(m=>new Date(2027,m-1,1).toLocaleDateString('en-US',{month:'short'})).join(', ');
    row.setAttribute('aria-label',s.name+', best in '+good);
    row.append(el('b',s.name),...Array.from({length:12},(_,i)=>el('i','',(s.good.has(i+1)?'good':s.snow.has(i+1)?'snow':'')+(mine.has(i+1)?' on':''))));
    row.onclick=()=>{$('state').value=s.name;$('state').dispatchEvent(new Event('change',{bubbles:true}))};
    list.append(row);
    // the chosen state's loaded places that are in season on the trip dates
    if(s.name===picked&&feedData&&feedData.place.state===picked){
      const now=feedData.events.filter(ev=>day(ev.end)>=a&&day(ev.start)<=b).map(ev=>ev.name);
      list.append(el('p',now.length?'In season on your dates: '+now.join(', ')+'.':'No listed place is in season on your dates.','snote'));
    }
  }
  const key=el('div','','snote skey');key.append(el('span','Best months'),el('span','Snow sports','ksnow'),el('span',start?'Your dates':'This month','kmine'));
  card.append(head,el('p','Tap a state to choose it.'+(start?' Your dates: '+tripDates({start,days:n})+'.':' Add a start date to compare your dates.'),'snote'),months,list,
    key,el('p','A general guide, not checked live.','snote'));
  box.append(card);
}
for(const id of ['start','days'])for(const type of ['input','change'])$(id).addEventListener(type,()=>{showSaved=false;showTrips()});
for(const id of ['dminus','dplus'])$(id).addEventListener('click',()=>{showSaved=false;setTimeout(showTrips)});
const stepDays=by=>{$('days').value=Math.max(1,Math.min(60,(Number($('days').value)||1)+by))};
$('dminus').onclick=()=>stepDays(-1);$('dplus').onclick=()=>stepDays(1);
$('triplikes').addEventListener('change',()=>{const n=$('triplikes').querySelectorAll('input:checked').length;$('likecount').textContent=n?'· '+n+' picked':''});
function setOpenPlan(plan){
  $('knowside').replaceChildren();
  openPlan=plan;changedKeys=new Set();activeTab='plan';closeAskView();
  $('q').placeholder='Ask about your trip or request a change…';$('log').replaceChildren();$('asked').textContent='';$('chat').classList.remove('closed');
  $('q').value='';$('answer').textContent='';$('hsources').replaceChildren();
  
}
function renderPlan(t,text,note){
  $('itin').querySelectorAll('.aiwarn').forEach(x=>x.remove());$('itinLinks').replaceChildren();
  $('itinText').textContent=text;
  tripHead(t);
  showPlan(t,note);   // after the header, so its route and overnight photo stay
}
function followPrompt(q,rule=''){
  const t=openPlan.t;
  return 'This is a follow-up about a trip already planned: '+t.days+' days in '+t.dest+', '+(t.mode==='drive'?'driving':'flying')+' from '+t.from+'.'+datesRule(t)+likesRule(t.likes)+' The current itinerary is between the lines.\n-----\n'+(openPlan.draft||openPlan.text)+'\n-----\nThe traveller says: "'+q+'"\n'
    +'Every place you name must be in or near '+t.dest+'. Ignore search results about places elsewhere, even with the same name. If they name a place that is somewhere else, say so in one bullet and offer a popular one near '+t.dest+' instead.\n'
    +(rule?rule.trim()+' If they ask for a Day 1 sunrise, say why it cannot be done and use a later morning.\n':'')
    +'Decide which of these it is, and use tools only if you need new facts.\n'
    +'A) They want the itinerary changed (add, include, remove, swap, extend or shorten). This includes any request to add an activity: if that part of a day is already full, replace the least important activity instead of refusing or asking permission. Make every change that can be made, even if another part of the same request cannot. An activity that depends on weather or season, but that some operator still offers near these dates, goes in, with "check it is running" in its line. Leave something out only if you found it cannot be done on these dates, and then add, after the itinerary, a line "Not added: what, and one short reason" for each. A sunrise visit goes in the Morning line of each day asked for, with the time in brackets moved early enough to arrive before sunrise at that place and season; a sunset visit likewise goes in the line whose time reaches it before sunset, which is early in winter. Put nothing else after the itinerary except "Reserve:" lines, brought up to date in the same shape as the current ones, and "Note:" lines. Reply with the line "UPDATED ITINERARY" and then the whole new itinerary in exactly the same line format as the current one, keeping what they did not ask to change. Every day keeps its Morning, Afternoon and Evening lines, and every day except the last keeps its Stay line.\n'
    +'B) They are asking a question. Do not rewrite the itinerary. Reply in short bullet points, each starting with "- ". If you suggest activities they could add to the trip, put each on its own line starting with "+ " and nothing else starting with "+ ". Every specific place or activity you suggest goes on such a line and not only in a bullet, one line for each, starting with its day when it has one, such as "+ Day 2: Sunset at Commons Beach". Never make such a line out of advice to check or look into something.\n'
    +'Only if no part of a change can be made, treat it as B, say why in one bullet, and offer alternatives as "+ " lines. Write plain text without markdown headings.'+POPULAR;
}
// while a question is being worked on, the same road picture plays inside the chat
new MutationObserver(()=>{
  const wait=$('answer').dataset.wait,box=$('chatload'),was=box.hidden;
  box.hidden=!wait;
  if(!wait)return;
  $('cstep').textContent=wait;
  if(openPlan)$('croute').textContent=openPlan.t.from+' → '+openPlan.t.dest.split(',')[0];
  if(was&&document.body.classList.contains('asking'))$('talk').scrollTop=$('asked').offsetTop-4;
}).observe($('answer'),{attributeFilter:['data-wait']});
// Ask glides down to one screen with the conversation and the plan side by side
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function openAskView(){
  if(!openPlan)return;
  $('chat').classList.remove('closed');$('chattoggle').setAttribute('aria-expanded','true');
  document.body.classList.add('asking');$('planside').hidden=false;drawPlanSide();
  requestAnimationFrame(()=>$('askview').scrollIntoView({behavior:calm()?'auto':'smooth',block:'start'}));
}
function closeAskView(){document.body.classList.remove('asking');$('planside').hidden=true}
function drawPlanSide(){
  if($('planside').hidden||!lastPlan)return;
  const box=$('pplan');box.replaceChildren();let day=null;
  for(const s of lastPlan.stops){
    if(s.day!==day){day=s.day;box.append(make('h4','','Day '+day+(s.title?' · '+s.title:'')))}
    const key=s.day+'|'+s.part,row=make('button',changedKeys.has(key)?'changed':''),text=make('span','ptext');row.type='button';
    text.append(make('b','',s.to||s.part[0].toUpperCase()+s.part.slice(1)),make('span','',s.what));
    row.append(make('span','ptime',s.time),make('span','pline'),text);
    row.onclick=()=>{if($('itinText').jump){$('itinText').jump(key);$('itinText').querySelector('.trip').scrollIntoView({behavior:calm()?'auto':'smooth',block:'center'})}};
    box.append(row);
  }
}
function sideTab(season){
  $('ptplan').setAttribute('aria-pressed',!season);$('ptseason').setAttribute('aria-pressed',season);
  $('pplan').hidden=season;$('pseason').hidden=!season;
  if(!season)return;
  const source=$('timeline').closest('.sec'),ok=!source.hidden&&source.style.display!=='none'&&$('timeline').childNodes.length;
  $('pseason').replaceChildren(...(ok?[...$('timeline').childNodes].map(x=>x.cloneNode(true)):[make('p','','No season dates are loaded for this state.')]));
}
$('ptplan').onclick=()=>sideTab(false);$('ptseason').onclick=()=>sideTab(true);
$('pback').onclick=()=>window.scrollTo({top:0,behavior:calm()?'auto':'smooth'});
// keep the newest question and its answer in view inside the conversation
let settle=0;
new MutationObserver(()=>{
  if(!document.body.classList.contains('asking'))return;
  $('talk').scrollTop=$('asked').offsetTop-4;
  // the plan above can change height while answering, so line the view up again if it is still on screen
  clearTimeout(settle);settle=setTimeout(()=>{const off=$('askview').getBoundingClientRect().top;if(Math.abs(off-12)>2&&Math.abs(off)<160)$('askview').scrollIntoView({behavior:calm()?'auto':'smooth',block:'start'})},250);
}).observe($('answer'),{childList:true,subtree:true,attributes:true});
// the earlier question and answer move up into the conversation
function keepTalk(){
  const asked=$('asked').textContent;if(!asked)return;
  const parts=[...$('answer').querySelectorAll('.bullets li,.addhead')].map(x=>x.textContent.trim()).filter(x=>!/^Tick what/.test(x));
  const said=parts.length?parts.join('\n'):$('answer').textContent.trim();
  $('log').append(make('p','said me',asked));if(said)$('log').append(make('p','said bot',said));
  while($('log').children.length>8)$('log').firstChild.remove();
}
// "add a sunset" with no day named: ask which day, offering only the days that can fit one
const asksSunset=q=>/^\W*(please |can you |could you |i (want|would like|'d like) (to )?)?(add|include|put|see|watch)\b[^?]*\bsunset/i.test(q)&&!/\bdays?\s*\d|\b(all|every|each|first|last)\b|\badd these\b/i.test(q);
function pickSunsetDays(q){
  const flat=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,''),home=flat(String(openPlan.t.from).split(',')[0]);
  const days=[...new Set(lastPlan.stops.map(p=>p.day))],open=[],full=[],back=[];
  for(const d of days){
    const stops=lastPlan.stops.filter(p=>p.day===d),eve=stops.find(p=>p.part==='evening');
    if(stops.some(p=>/sunset/i.test(p.what)))full.push(d);
    // the trip home can be in the afternoon, with no evening line that day
    else if([eve||stops[stops.length-1]].some(e=>(home&&flat(e.to).startsWith(home))||/\b((drive|head|fly|return)\w*( back)? home|arrive (back )?home|return flight)\b/i.test(e.what)))back.push(d);
    else open.push({d,where:(eve&&eve.to)||stops[0].title});
  }
  keepTalk();$('asked').textContent=q;$('q').value='';openAskView();
  const box=$('answer'),picks=make('div','addlist'),nodes=[];
  nodes.push(make('p','addhead',open.length?'Which day would you like to see the sunset?':'There is no free evening for another sunset.'));
  for(const x of open){const row=make('label',''),tick=make('input','');tick.type='checkbox';tick.value=x.d;row.append(tick,make('span','','Day '+x.d+(x.where?' · '+x.where:'')));picks.append(row)}
  if(open.length){
    const go=make('button','','Add sunset');go.type='button';go.disabled=true;
    picks.onchange=()=>{go.disabled=!picks.querySelector(':checked')};
    go.onclick=()=>{if(busy)return;
      const chosen=[...picks.querySelectorAll(':checked')].map(x=>x.value),list=chosen.map(d=>'day '+d).join(' and ');
      followUp('Add a sunset stop on '+list+'. Change the evening of '+list+' to a popular sunset viewpoint near where that day is, and use the word sunset in that line.','Add a sunset on '+chosen.map(d=>'Day '+d).join(' and '))};
    picks.append(go);nodes.push(picks);
  }
  const why=[...full.map(d=>'Day '+d+' already has a sunset.'),...back.map(d=>'Day '+d+' ends with the trip home.')];
  if(why.length)nodes.push(make('p','mute',why.join(' ')));
  box.replaceChildren();
  if(openPlan.draft)showDraft('');
  box.prepend(...nodes);
}
async function followUp(q,label){
  if(busy)return;
  if(asksSunset(q)&&lastPlan)return pickSunsetDays(q);
  keepTalk();$('asked').textContent=label||(q.startsWith('Add these to the itinerary')?'Add the ticked places to my trip':q);
  openAskView();
  askDest=openPlan.t.dest;
  const trip=await travel(openPlan.t);
  const plan=openPlan,ok=await ask(followPrompt(q,travelRule(openPlan.t,trip)),$('answer'),$('trace'));
  if(openPlan!==plan)return;   // they moved to another trip while it was thinking
  if(!ok){if(openPlan.draft){const why=$('answer').textContent;showDraft('');$('answer').prepend(make('p','',why))}return}   // the message stays in the box
  $('q').value='';
  const reply=$('answer').textContent.replace(/\*\*/g,'').trim();
  let updated=reply.replace(/^[\s\S]*?UPDATED ITINERARY\s*:?\s*/i,'');
  const isPlan=/^\s*day\s*\d+/im.test(updated)&&/^\s*morning\s*:/im.test(updated);
  if(isPlan){updated=await addSunTimes(updated,plan.t.dest,trip.far,plan.t.start);if(openPlan!==plan)return}
  if(isPlan)applyChange(updated,label||(q.startsWith('Add these to the itinerary')?'':q),q,trip);else{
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
async function addSunTimes(text,dest,far,startDate){
  const state=dest.split(',').pop().trim(),town=dest.split(',')[0].trim(),out=[];
  let day=0;
  for(const line of text.split('\n')){
    const d=line.match(/^\W*day\s+(\d+)/i);if(d)day=Number(d[1]);
    const m=line.match(/^(\W*(?:morning|afternoon|evening)\W*?:\s*\[\s*)([^|\]]+?)(\s*\|\s*([^\]>→]+?)\s*(?:->|>|→)\s*([^\]]+?)\s*\])(.*)$/i);
    const word=m&&(/sunrise/i.test(m[6])?'sunrise':/sunset/i.test(m[6])?'sunset':'');
    if(!word||(word==='sunrise'&&far&&day===1)){out.push(line);continue}
    const [,head,time,route,from,to,rest]=m;
    const there=await coordsOf(to,state)||await coordsOf(town,state);
    const sun=there&&sunMinutes(there.lat,there.lon,startDate?tripDay(startDate,Math.max(0,day-1)):new Date(),word==='sunrise',zoneOf(state));
    if(sun==null){out.push(line);continue}
    let drive=15;
    if(from.toLowerCase()!==to.toLowerCase()){
      const a=await coordsOf(from,state),b=await coordsOf(to,state);
      drive=a&&b?Math.max(15,Math.round(milesBetween(a,b)*1.35/35*60)):45;
    }
    const latest=Math.floor((sun-20-drive)/5)*5,planned=minutesOf(time);
    const start=planned==null||planned>latest?clock(latest):time;
    const said=(word==='sunrise'?'Sunrise':'Sunset')+' is about '+clock(sun)+'.';
    const clean=rest.replace(/(^|[.!?])\s*(?:The )?(?:Sunrise|Sunset)(?: time)?(?: (?:here|there|today))? (?:is|will be|happens|falls)\b[^.!?]*?\d{1,2}:\d{2}\s*[AP]M[^.!?]*(?:[.!?]|$)/gi,'$1');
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
    return;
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
  renderPlan(openPlan.draftT,openPlan.draft,'');
  const offer=$('itin').querySelector('.saveask');if(offer)offer.remove();
  // the reply and its buttons sit under the question, where the traveller is looking
  const jump=key=>$('itinText').jump&&$('itinText').jump(key);
  const panel=make('div','draft'),list=make('ul','bullets');
  for(const c of changes){
    const li=make('li',''),part=c.text.match(/^(Day \d+[^:]{0,30}):\s*(.*)$/s);
    if(part)li.append(make('b','chgwhen',part[1]));
    li.append(make('span','',part?part[2]:c.text));
    if(c.key){const see=make('button','see','Show in plan →');see.type='button';see.onclick=()=>{jump(c.key);$('itinText').querySelector('.trip').scrollIntoView({behavior:'smooth',block:'center'})};li.append(see)}
    list.append(li);
  }
  for(const x of openPlan.skipped||[])list.append(make('li','skipped','⚠️ '+x));
  if(changedKeys.size)jump([...changedKeys][0]);
  const head=make('p','addhead','✏️ Itinerary updated, not saved yet'+(asked&&asked!==$('asked').textContent?' · you asked: "'+asked+'"':''));
  const row=make('div','saverow'),yes=make('button','','Save changes'),no=make('button','quiet','Discard');
  yes.type=no.type='button';row.append(yes,no);
  const clearMarks=()=>{changedKeys=new Set();$('itinText').querySelectorAll('.updated').forEach(x=>x.remove());drawPlanSide()};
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
  else if(!document.body.classList.contains('asking'))$('chat').scrollIntoView({behavior:'smooth',block:'nearest'});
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
  const towns=lastPlan?[...new Set(Object.values(lastPlan.stays))]:[];
  if(towns.length){
    $('bsub').textContent=[t.from,...towns].join(' → ')+' · '+t.days+' days, '+(t.days-1)+(t.days-1===1?' night':' nights')+(t.start?' · '+tripDates(t):'');
    if(!t.dest.includes(','))destPhoto(towns[0]+', '+t.dest,$('bphoto'),$('bcredit'));
  }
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
const POPULAR_PLACES={"Alabama":["Gulf Shores","Birmingham","Huntsville"],"Alaska":["Denali National Park","Seward","Juneau"],"Arizona":["Grand Canyon South Rim","Sedona","Page"],"Arkansas":["Hot Springs National Park","Bentonville","Buffalo National River"],"California":["Monterey","Yosemite","Napa Valley"],"Colorado":["Rocky Mountain National Park","Aspen","Denver"],"Connecticut":["Mystic","New Haven","Kent Falls"],"Delaware":["Rehoboth Beach","Lewes","Cape Henlopen"],"Florida":["Orlando","Miami Beach","Everglades National Park"],"Georgia":["Savannah","Atlanta","Blue Ridge"],"Hawaii":["Waik\u012bk\u012b","Haleakal\u0101","Hawai\u02bbi Volcanoes National Park"],"Idaho":["Sun Valley","Coeur d\u2019Alene","Shoshone Falls"],"Illinois":["Chicago","Starved Rock State Park","Galena"],"Indiana":["Indiana Dunes","Indianapolis","Brown County State Park"],"Iowa":["Des Moines","Dyersville","Pella"],"Kansas":["Flint Hills","Wichita","Lawrence"],"Kentucky":["Mammoth Cave","Louisville","Lexington"],"Louisiana":["New Orleans","Lafayette","Baton Rouge"],"Maine":["Acadia National Park","Portland","Bar Harbor"],"Maryland":["Baltimore","Annapolis","Ocean City"],"Massachusetts":["Boston","Cape Cod","Salem"],"Michigan":["Mackinac Island","Sleeping Bear Dunes","Detroit"],"Minnesota":["Minneapolis","Duluth","Boundary Waters"],"Mississippi":["Natchez","Biloxi","Oxford"],"Missouri":["St. Louis","Kansas City","Branson"],"Montana":["Glacier National Park","Bozeman","Missoula"],"Nebraska":["Omaha","Scotts Bluff","Kearney"],"Nevada":["Las Vegas","Red Rock Canyon","Valley of Fire"],"New Hampshire":["White Mountains","Portsmouth","Lake Winnipesaukee"],"New Jersey":["Cape May","Atlantic City","Princeton"],"New Mexico":["Santa Fe","Albuquerque","White Sands"],"New York":["New York City","Niagara Falls","Adirondacks"],"North Carolina":["Asheville","Outer Banks","Great Smoky Mountains"],"North Dakota":["Theodore Roosevelt National Park","Fargo","Medora"],"Ohio":["Cleveland","Hocking Hills","Cincinnati"],"Oklahoma":["Oklahoma City","Tulsa","Wichita Mountains"],"Oregon":["Cannon Beach","Columbia River Gorge","Crater Lake"],"Pennsylvania":["Philadelphia","Pittsburgh","Gettysburg"],"Rhode Island":["Newport","Providence","Block Island"],"South Carolina":["Charleston","Hilton Head Island","Myrtle Beach"],"South Dakota":["Mount Rushmore","Badlands National Park","Custer State Park"],"Tennessee":["Nashville","Memphis","Gatlinburg"],"Texas":["San Antonio","Austin","Big Bend National Park"],"Utah":["Zion","Bryce Canyon","Arches"],"Vermont":["Stowe","Burlington","Woodstock"],"Virginia":["Shenandoah National Park","Williamsburg","Virginia Beach"],"Washington":["Seattle","Mount Rainier","Olympic National Park"],"West Virginia":["New River Gorge","Harpers Ferry","Blackwater Falls"],"Wisconsin":["Door County","Madison","Wisconsin Dells"],"Wyoming":["Yellowstone","Grand Teton","Jackson"]};
const WINTER_IDEAS=['Coastal walks and wildlife','Snowy peaks and valley views','Vineyards and cozy tasting rooms'];
function showTrips(){
  const list=readTrips(),box=$('saved');box.replaceChildren();box.hidden=false;$('savedn').textContent=list.length;
  if(!showSaved&&($('start').value||!$('state').value&&!list.length))return showSeasons(box);
  const part=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls||'';if(text)e.textContent=text;return e};
  const button=(text,cls,click)=>{const e=part('button',cls,text);e.type='button';e.onclick=click;return e};
  if(!list.length){const ideas=part('section','sidecard');ideas.tabIndex=-1;box.append(ideas);return showIdeas(ideas,part,button)}
  // the trip for the destination picked in the form is shown in full, any others below it
  const main=list.find(matchesPick)||list[0];
  const card=part('section','savedcard'),head=part('div','savedtop'),days=part('ol','saveddays'),menu=part('details','savedmenu');card.tabIndex=-1;
  const sum=part('summary','','•••');sum.setAttribute('aria-label','More options');
  menu.append(sum,button('Delete trip','',()=>removeTrip(main)));
  const title=part('h2','cardhead');title.append(part('span','ic bookmark'),' Your saved trip');
  head.append(title,part('span','savedleft','Saved '+new Date(main.saved).toLocaleDateString(undefined,{month:'short',day:'numeric'})),menu);
  const lines=tidy(main.text).split('\n').map(x=>x.trim());
  const stays=[...new Set(lines.filter(x=>/^stay\s*:/i.test(x)).map(x=>x.replace(/^stay\s*:\s*/i,'').replace(/\s*\(.*|[.,;\s]+$/g,'')))];
  const titles=lines.map(x=>x.match(/^day\s*(\d+)\s*[:\-–—]?\s*(.*)$/i)).filter(Boolean);
  days.append(...titles.slice(0,4).map(m=>{const li=part('li');li.append(part('b','','Day '+m[1]),part('span','',m[2]));return li}));
  if(titles.length>4)days.append(part('li','more','+ '+(titles.length-4)+' more days'));
  // a whole-state trip is named after the first town you sleep in
  const place=main.t.dest.includes(',')||!stays.length?main.t.dest:stays[0]+', '+main.t.dest;
  const photo=part('div','savedphoto'),n=Number(main.t.days)-1;
  destPhoto(place,photo);
  const trip=part('p','savedsub'),sleep=part('p','savedsub');
  trip.append(part('span','ic '+(main.t.mode==='drive'?'car':'plane')),'From '+main.t.from+'  ·  '+main.t.days+(main.t.days==='1'?' day':' days')+(n>0?', '+n+(n===1?' night':' nights'):'')+(main.t.start?' · '+tripDates(main.t):''));
  sleep.append(part('span','ic bed'),stays.join(' · '));
  card.append(head,photo,part('h3','savedname',place),trip,days);
  if(stays.length)card.append(sleep);
  card.append(button('Open full itinerary →','primary',()=>openSaved(main)));box.append(card);
  const others=list.filter(x=>x!==main);
  if(others.length){
    const row=part('div','savedmore');
    row.append(...others.map(x=>{
      const pair=part('span','savedpair'),drop=button('✕','',()=>removeTrip(x));drop.setAttribute('aria-label','Delete '+tripTitle(x.t));
      pair.append(button(tripTitle(x.t),'',()=>openSaved(x)),drop);return pair}));box.append(row);
  }
}
// photos for the ideas of one state. The state is part of the title, so "Portland" in Maine never shows Oregon
const ideaPics={};
async function findIdeas(places,state){
  const names=p=>placeTitles(p,state);
  const got=await wikiPics(places.flatMap(names),640);
  return Promise.all(places.map(async p=>names(p).map(n=>got[n]).find(isJpg)||findPlace(p,state)));
}
async function paintIdeas(places,state,boxes,credit){
  const pics=await (ideaPics[state]||=findIdeas(places,state));
  if(!pics.some(Boolean)){delete ideaPics[state];return}   // offline: try again next time
  pics.forEach((x,i)=>{if(!x)return;
    boxes[i].style.backgroundImage='url("'+x.src+'")';
    const a=el('a',places[i]);a.href='https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(x.file);a.target='_blank';a.rel='noopener';
    credit.append(credit.childNodes.length?' · ':'Photos from Wikimedia: ',a)});
}
function showIdeas(card,part,button){
  const boxes=[],credit=part('p','ideacredit');
  const state=$('state').value,month=new Date().getMonth(),winter=month===11||month<2,ca=state==='California';
  const head=part('h2','cardhead');head.append(part('span','sun','☼'),' '+(winter&&ca?'Winter trip ideas':'Trip ideas'));
  card.append(head,part('p','ideahelp','Choose a place to fill in your destination.'));
  (POPULAR_PLACES[state]||[]).forEach((place,i)=>{
    const b=button('','idea',async()=>{
      if($('city').dataset.state!==state)await fillCities(state,'');
      $('city').value=place;showTrips();$('city').focus();
    });
    b.setAttribute('aria-pressed',$('city').value===place);
    if(ca){const img=part('img');img.src='idea-'+(i+1)+'.jpg';img.alt='';b.append(img)}
    else{const box=part('span','ideaphoto');boxes.push(box);b.append(box)}
    const text=part('span','ideatext');text.append(part('strong','',place),part('span','',ca?(!winter&&i===1?'Granite cliffs and valley views':WINTER_IDEAS[i]):state));
    b.append(text,part('span','go','›'));card.append(b);
  });
  card.append(credit,part('p','note','Your saved trips will appear here.'));
  if(boxes.length)paintIdeas(POPULAR_PLACES[state],state,boxes,credit);
}
// the season cards, timeline and map belong under a saved trip too, when the places loaded are for its state
async function savedTimeline(x){
  const state=x.t.dest.split(',').pop().trim(),loaded=()=>feedData&&feedData.place&&feedData.place.state===state;
  // California has a hand-checked list, so loading it costs no AI call
  if(!loaded()&&state==='California'){const r=await post('/api/place',{state,city:''});if(r.ok)await loadFeed()}
  if(openTrip!==x.id||!loaded())return;
  document.querySelectorAll('#home .sec:not(#itin)').forEach(y=>y.style.display='');$('itin').hidden=false;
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
  savedTimeline(x);
  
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
// the AI sometimes runs "Day 1:" or "Morning:" on after a sentence: give each its own line, so the cards can be built
function tidy(text){
  return text.replace(/\*\*|^#+\s*/gm,'').replace(/([.!?\]])[ \t]+(?=(?:Day\s+\d+\s*:|(?:Morning|Afternoon|Evening)\s*:\s*\[|Stay\s*:|Note\s*:|Reserve\s*:|Book ahead\s*:))/g,'$1\n');
}
// ---- reservations: tours, permits, park entry, cruises, tables and tickets, apart from rooms ----
const RESERVE_ICONS=[[/helicopter|flight|balloon|air tour|skydiv/i,'🚁','Air tour'],[/cruise|boat|ferry|kayak|raft|sail|whale/i,'🛳️','On the water'],[/restaurant|dinner|lunch|brunch|table|dining/i,'🍽️','Restaurant'],[/park entry|timed entry|entrance|national park/i,'🏞️','Park entry'],[/permit|lottery/i,'📜','Permit'],[/campsite|campground/i,'🏕️','Campsite'],[/parking|shuttle/i,'🅿️','Parking or shuttle'],[/show|concert|theat|festival/i,'🎭','Show or event'],[/train|railway/i,'🚂','Train'],[/ski|lift|tubing|rental|equipment|jeep|bike/i,'🎿','Tickets or rental'],[/tour|guide/i,'🧭','Tour']];
const reserveKind=r=>RESERVE_ICONS.find(k=>k[0].test(r.type))||RESERVE_ICONS.find(k=>k[0].test(r.name))||[0,'🎟️','Ticket'];
// "Reserve: Day 2 | permit | Angels Landing permit | required | apply the day before". Anything else in the line is not trusted
function readReserve(text){
  const [when='',type='',name='',need='',early='']=text.split('|').map(x=>x.trim().replace(/[\s.]+$/,''));
  if(!name||name.length>110||/\b(hotel|motel|lodging|rooms?|airbnb)\b/i.test(type+' '+name))return null;
  const day=(when.match(/\d+/)||[''])[0];
  return {day,option:!day&&/option/i.test(when),type:type.slice(0,30),name,need:/requir/i.test(need)?'required':/fill|sell|sold/i.test(need)?'fills':'',early:early.slice(0,90)};
}
const wordsOf=x=>[...new Set(String(x).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w=>w.length>3&&!/^(tour|tours|ticket|tickets|permit|park|national|state|with|from|winter|summer|entry|reservation|guided)$/.test(w)))];
const sameThing=(a,b)=>{const x=wordsOf(a),y=wordsOf(b),n=x.filter(w=>y.includes(w)).length;return n>0&&n>=Math.min(x.length,y.length,2)};
// tickets and permits already known for the seasonal places in this plan, unless the AI has listed them
function knownReserves(list,dest){
  if(!feedData||!feedData.place||String(dest).split(',').pop().trim()!==feedData.place.state)return [];
  const out=[];
  for(const ev of feedData.events)if(inPlan(ev))for(const b of ev.plan){
    if(/hotel|lodging|room|motel|cabin/i.test(b.what))continue;
    const name=/dinner|restaurant/i.test(b.what)?'Dinner in '+ev.region:b.what+': '+ev.name;
    if([...list,...out].some(r=>sameThing(r.name,name)))continue;
    out.push({day:'',option:false,type:b.what,name,need:'',early:(isNow(b)?'book now':b.status.startsWith('opens')?'booking opens '+nice(b.act_on):'book by '+nice(b.act_on))+' (estimate)'});
  }
  return out;
}
const reserveLink=(r,dest)=>'https://www.google.com/search?q='+encodeURIComponent(r.name+' '+dest+' official reservations');
// asks for one line per reservation, in a shape that code can read
const reserveRule=(dest,search)=>' After the last day, list what needs a reservation apart from rooms: park or timed entry, permits, tours, cruises, helicopter or balloon rides, popular restaurants, shows, trains, campsites, parking or shuttles. '
  +(search?'In the same step as find_upcoming, also call search_web once with "'+dest+' reservations required timed entry permits tours sell out" and rely on it. ':'')
  +'Write one line for each, shaped exactly like this: "Reserve: Day 2 | permit | Name of the thing to reserve | required | how early to book". The first part is the day it is used. The fourth part is "required" if visitors cannot go without a reservation, "fills up" if it is known to sell out early, else "optional". The last part is under 10 words. Then add up to 3 popular bookable activities really offered near '+dest+' in that season that are not in the itinerary, with "Option" instead of the day. Never invent a business, and never say how many places are left, because live availability is unknown. If nothing needs a reservation, write no such line.';
function formatPlan(box,mode){
  const lines=tidy(box.textContent).split('\n').map(x=>x.replace(/^\s*[-*•]\s+/,'').trim()).filter(Boolean);
  const stops=[],intro=[],book=[],reserve=[],notes=[],stays={},planDest=openPlan?openPlan.t.dest:askDest;let day=null,title='',booking=false;
  for(const line of lines){
    let m;
    // the summary header the AI writes above the days; the trip header already shows it
    if(/^\s*(verdict|destination|mode|origin|dates|trip length|recommended overnight bases)\s*:/i.test(line))continue;
    // travel facts the AI repeats under every day: shown once, in Good to know
    if(/^\s*(nearest sensible arrival( airport)?|arrival airport|rental car( needed)?)\s*:/i.test(line)){if(!notes.includes(line))notes.push(line);continue}
    if((m=line.match(/^day\s*(\d+)\s*[:\-–—]?\s*(.*)$/i))){day=m[1];title=m[2];booking=false;continue}
    if((m=line.match(/^reserve\s*:\s*(.*)$/i))){const r=readReserve(m[1]);if(r&&!reserve.some(x=>sameThing(x.name,r.name)&&x.type===r.type))reserve.push(r);continue}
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
  lastPlan=null;markPlan();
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
  for(const name of items)if(!reserve.some(r=>sameThing(r.name,name)))reserve.push({day:'',option:false,type:'',name:cap(name),need:'',early:''});
  notes.forEach((x,i)=>notes[i]=cap(x));
  lastPlan={stops,stays,book,intro,notes,reserve};
  reserve.push(...knownReserves(reserve,planDest));
  book.push(...reserve.filter(r=>!r.option).map(r=>r.name));markPlan();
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
  // what is known to need booking early, in sight above the day. No live availability is claimed
  const early=reserve.filter(r=>r.need||r.option).sort((a,b)=>(a.need==='fills'?0:a.need?1:2)-(b.need==='fills'?0:b.need?1:2)||a.option-b.option).slice(0,4);
  if(early.length){
    const f=make('section','fast'),top=make('div','fasthead'),grid=make('div','fastgrid');
    top.append(make('h3','','🔥 Book these early'),make('p','','Suggested by AI and web search. Live availability is not checked.'));
    for(const r of early){
      const k=reserveKind(r),c=make('article','fastcard'),acts=make('div','fastacts'),link=make('a','','Check dates');
      link.href=reserveLink(r,planDest);link.target='_blank';link.rel='noopener';acts.append(link);
      if(r.option&&openPlan){const add=make('button','linkish','+ Add to trip');add.type='button';add.onclick=()=>followUp('Add these to the itinerary, on the days where they fit best: '+r.name,'Add '+r.name+' to my trip');acts.append(add)}
      const text=make('div','fasttext'),line=make('div','fastline');
      line.append(make('span','ftag'+(r.need==='fills'?' hot':''),r.need==='fills'?'Often sells out':r.need?'Reservation required':'Popular extra'),make('small','',[r.option?'Not in your plan':r.day?'Day '+r.day:'',r.early].filter(Boolean).join(' · ')));
      text.append(make('strong','',r.name),line);c.append(make('span','ficon',k[1]),text,acts);
      grid.append(c);
    }
    f.append(top,grid);planBox.append(f);
  }
  intro.forEach(x=>planBox.append(make('p','',x)));
  const n=stops.length;
  const days=[...new Set(stops.map(p=>p.day))];
  const card=make('section','trip'),heading=make('h3','daytitle'),cards=make('div','parts');
  const firstTab=tabs.firstChild;
  days.forEach(d=>{const b=make('button','day','Day '+d);b.type='button';b.dataset.day=d;b.onclick=()=>{showTab('plan');go(stops.findIndex(p=>p.day===d))};tabs.insertBefore(b,firstTab)});
  function partCard(p){
    const changed=changedKeys.has(p.day+'|'+p.part),c=make('article','part'+(changed?' changedpart':''));
    const icon=mode!=='fly'&&p===stops[0]?'🚗':PARTS[p.part][0],photo=make('div','pphoto',icon),body=make('div','pbody');
    const place=p.to||p.from||'';
    body.append(make('p','when',icon+'  |  '+p.time),make('h4','',place||p.part[0].toUpperCase()+p.part.slice(1)));
    if(changed)body.append(make('span','updated','✏️ Updated'));
    body.append(make('p','psub',p.what));
    const extra=make('div','pextra');
    extra.append(make('p','sug',p.part[0].toUpperCase()+p.part.slice(1)+' · the time is a suggestion'));
    if(p.from)extra.append(make('p','route','📍 '+p.from+' → '+p.to));
    if(WEAK_SIGNAL.test([p.from,p.to,p.what].join(' ')))extra.append(make('div','maptip','📶 Signal may be weak here. Have your offline map ready.'));
    if(p.parking)extra.append(make('p','park','🅿️ '+p.parking));
    const more=make('button','more','Details ▾');more.type='button';more.setAttribute('aria-expanded','false');
    more.onclick=()=>{const open=c.classList.toggle('open');more.textContent=open?'Less ▴':'Details ▾';more.setAttribute('aria-expanded',open)};
    body.append(extra,more);c.append(photo,body);linkify(body);
    if(place)placePhoto(place,openPlan?openPlan.t.dest:askDest,photo);
    return c;
  }
  function go(i){
    const d=stops[Math.max(0,Math.min(n-1,i))].day,first=stops.findIndex(p=>p.day===d);
    shownDay=d;tabs.querySelectorAll('.day').forEach(b=>b.setAttribute('aria-pressed',activeTab==='plan'&&b.dataset.day===d));
    heading.textContent=stops[first].title||'Day '+d;
    cards.replaceChildren(...stops.filter(p=>p.day===d).map(partCard));
  }
  box.jump=key=>{const i=stops.findIndex(p=>p.day+'|'+p.part===key);if(i>=0){showTab('plan');go(i)}};
  card.append(heading);planBox.append(card,cards);go(0);drawPlanSide();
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
  const planned=reserve.filter(r=>!r.option);
  if(planned.length){
    const b=make('section','daycard');
    b.append(make('h3','','🎟️ Activities and visits to reserve'),make('p','fillnote','From web search and AI, not verified. Confirm on the official page.'));
    for(const r of planned.sort((a,b)=>(Number(a.day)||99)-(Number(b.day)||99))){
      const k=reserveKind(r),row=make('div','booktodo resrow'),link=make('a','','Find booking'),text=make('div','restext');
      link.href=reserveLink(r,planDest);link.target='_blank';link.rel='noopener';
      text.append(make('strong','',r.name),make('small','',[r.day?'Day '+r.day:'',k[2],r.early].filter(Boolean).join(' · ')));
      if(r.need)text.append(make('span','ftag'+(r.need==='fills'?' hot':''),r.need==='fills'?'Often sells out':'Required'));
      row.append(make('span','ficon',k[1]),text,link);b.append(row);
    }
    bookBox.append(b);
  }
  if(!toBook)bookBox.append(make('p','empty','Nothing in this plan needs booking.'));
  // Good to know sits on the left, each item with a small icon and a heading
  // one row per subject, each with its own heading and line icon; tips on the same subject share a row
  const svg=d=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>';
  const ICONS={
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    road:'<path d="M8 3 4 21M16 3l4 18M12 4v3M12 11v3M12 18v3"/>',
    park:'<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M10 17V7h3a3 3 0 0 1 0 6h-3"/>',
    camera:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    cloud:'<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7z"/>',
    wave:'<path d="M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0"/>',
    ticket:'<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v10"/>',
    check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    bed:'<path d="M3 6v13M3 16h18v3M3 12h18v4M21 12a3 3 0 0 0-3-3h-7v3"/>',
    map:'<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
    bulb:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.3 1 2.1h5c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'};
  const KINDS=[
    [/provisional|(times?|dates?)\b.*\b(estimated|approximate)|(estimated|approximate)\b.*\b(times?|dates?)/i,'clock','Times are estimates'],
    [/chain control|highway|\broads?\b|traffic|\bclosure on|caltrans/i,'road','Road conditions'],
    [/\bparking\b|\bpark early|arrive early/i,'park','Parking'],
    [/\btides?\b|surf|sneaker wave/i,'wave','Tides and surf'],
    [/sunrise|sunset|photo|\blight\b/i,'camera','Photography'],
    [/snow|weather|\brain|\bwind\b|heat|\bcold\b|\bice\b|\bfog/i,'cloud','Weather'],
    [/permit|reserv|ticket|sold out|\bbook/i,'ticket','Reservations'],
    [/clos|official|\bcheck\b|confirm|verify/i,'check','Check before you go']];
  const know=$('knowside'),items2=[],rows=new Map();
  const knowTitle=make('h3','knowhead',''),bulb=make('span','knowbulb','');bulb.innerHTML=svg(ICONS.bulb);knowTitle.append(bulb,' Good to know');know.replaceChildren(knowTitle);
  const row=(icon,head,text,extra)=>{const r=make('div','knowrow'),body=make('div',''),badge=make('span','knowicon','');badge.innerHTML=svg(ICONS[icon]);body.append(make('strong','',head),make('p','',text));if(extra)body.append(extra);r.append(badge,body);linkify(body);r.onclick=()=>r.classList.toggle('open');know.append(r)};
  for(const x of notes.filter(x=>!/what would you like to (add|remove|change)/i.test(x)).sort((a,b)=>urgent.includes(b)-urgent.includes(a))){
    const k=KINDS.find(k=>k[0].test(x))||[0,'info','Also note'],text=x.replace(/^⚠️\s*/,'');
    if(!rows.has(k[2]))rows.set(k[2],{icon:k[1],texts:[]});
    rows.get(k[2]).texts.push(text);
  }
  for(const [head,v] of rows)row(v.icon,head,v.texts.join(' '));
  if(nights){const see=make('button','linkish','See bookings');see.type='button';see.onclick=()=>showTab('book');row('bed','Where to stay',groups.map(g=>(g.to-g.from+1)+(g.to>g.from?' nights':' night')+' in '+g.town).join(', ')+'. Rooms can fill up.',see)}
  row('map','Offline maps','Signal can drop. In Google Maps, tap your profile picture, then Offline maps, then Select your own map.');
  const extra=[...know.querySelectorAll('.knowrow')].slice(3);
  if(extra.length){
    extra.forEach(r=>r.hidden=true);
    const more=make('button','linkish','+'+extra.length+' more');more.type='button';
    more.onclick=()=>{const show=extra[0].hidden;extra.forEach(r=>r.hidden=!show);more.textContent=show?'Show less':'+'+extra.length+' more'};
    know.append(more);
  }
  if(activeTab==='know')activeTab='plan';
  showTab(changedKeys.size?'plan':activeTab);
}
$('chattoggle').onclick=()=>{const shut=$('chat').classList.toggle('closed');if(shut)closeAskView();$('chattoggle').setAttribute('aria-expanded',!shut)};
$('chips').onclick=e=>{const b=e.target.closest('button');if(!b||busy)return;$('q').value=b.textContent;$('f').requestSubmit()};
$('edit').onclick=()=>{document.body.classList.add('editing');$('pf').hidden=false;$('edit').hidden=true;scrollTo({top:0,behavior:'smooth'})};
loadFeed();
