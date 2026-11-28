'use strict';
// Notch island renderer. Window size is fixed; every size change is CSS.
(()=>{
const api=window.monoNotch;
const $=s=>document.querySelector(s);
const body=document.body,island=$('#island');
let cfg={quiet:true,layout:{notch:true,notchWidth:185,menuBar:33},translation:true,forceExpanded:false,pauseDelay:5000};
let state=null,shown=false,hoverIn=false,expanded=false,minimized=false,pauseTimer=null,leaveTimer=null,lastKey='',lastTrack='',rect=null;

const measure=document.createElement('span');
measure.style.cssText='position:absolute;visibility:hidden;white-space:nowrap;left:-9999px;top:0;font-weight:600;font-size:15px;letter-spacing:-.15px';
document.body.append(measure);
function width(text,size=15,weight=600){measure.style.fontSize=size+'px';measure.style.fontWeight=String(weight);measure.textContent=text;return measure.getBoundingClientRect().width}

function fmt(s){s=Math.max(0,Math.floor(s||0));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=String(s%60).padStart(2,'0');return h?`${h}:${String(m).padStart(2,'0')}:${x}`:`${m}:${x}`}
function notch(){return cfg.layout?.notch!==false}
function nw(){return Math.max(150,Math.min(260,cfg.layout?.notchWidth||185))}
function nh(){return Math.max(24,(cfg.layout?.menuBar||33)-1)}
function translation(){return cfg.translation!==false&&state?.synced&&state.line?state.translation:null}

function setArt(){
 for(const img of document.querySelectorAll('.art img')){
  const src=state?.artwork||'';
  if(img.dataset.src===src)continue;img.dataset.src=src;img.classList.remove('ok');
  if(src){img.onload=()=>img.classList.add('ok');img.onerror=()=>{if(state?.artwork!==src)return;img.dataset.src='';img.removeAttribute('src');window.monoNotch.artworkFailed(state?.trackId)};img.src=src}else img.removeAttribute('src');
 }
}
const STATUS_LABEL={loading:'불러오는 중',paused:'일시정지됨',ended:'재생 완료'};
function status(){return state?.status||(state?.playing?'playing':'paused')}
function statusLabel(){return STATUS_LABEL[status()]||''}
// What the compact island shows: playback status first, then the synced line, then title · artist.
function content(){
 if(!state)return null;
 const s=status();
 if(s!=='playing')return {meta:true,dim:s!=='loading',t:state.title,a:statusLabel(),status:s};
 if(state.synced&&state.line)return {t:state.line,tr:translation(),words:state.words};
 if(state.lyrics==='loading')return {meta:true,t:state.title,a:'가사 불러오는 중',status:'lyrics'};
 return {meta:true,t:state.title,a:state.artist};
}
// Expanded current-line slot: the sung line, or a plain-language reason why there is none.
function currentContent(){
 if(!state)return null;
 if(state.synced&&state.line)return {t:state.line,tr:translation(),words:state.words};
 const s=status();
 if(s==='loading')return {meta:true,t:'곡을 불러오는 중이에요'};
 if(state.lyrics==='loading')return {meta:true,t:'가사를 불러오는 중이에요'};
 if(state.lyrics==='none')return {meta:true,t:'가사가 없는 곡이에요'};
 if(state.lyrics==='plain'||!state.synced)return {meta:true,t:'시간이 맞춰진 가사가 없어요'};
 return {meta:true,t:'♪'};
}
// Word spans keep the exact source text; progress is painted per frame from the extrapolated clock.
function fill(inner,c){
 if(c.words&&c.words.length&&c.words.map(w=>w.w).join('')===c.t){
  for(const w of c.words){const s=document.createElement('span');s.className='w';s.dataset.t=w.t;s.dataset.d=w.d;s.textContent=w.w;inner.append(s)}
  return true;
 }
 inner.textContent=c.t;return false;
}
function lineNode(c,{scrollMax}={}){
 const el=document.createElement('div');el.className='line'+(c.meta?' meta':'')+(c.dim?' dim':'')+(c.status?' st-'+c.status:'');
 const t=document.createElement('span');t.className='t fit';const inner=document.createElement('span');
 if(fill(inner,c))el.classList.add('words');
 if(c.meta&&c.a){const em=document.createElement('em');em.textContent='  ·  '+c.a;inner.append(em)}
 t.append(inner);el.append(t);
 if(c.tr){const tr=document.createElement('span');tr.className='tr';tr.textContent=c.tr;el.append(tr)}
 el._scroll=scrollMax;return el;
}
function swap(box,node,instant){
 const old=[...box.children];
 for(const o of old){if(instant){o.remove();continue}o.classList.add('leave');o.getAnimations?.().forEach(a=>a.cancel?.());setTimeout(()=>o.remove(),520)}
 if(!node)return;
 if(!instant)node.classList.add('enter');
 box.append(node);
 if(!instant)requestAnimationFrame(()=>requestAnimationFrame(()=>node.classList.remove('enter')));
}
// Slow one-shot marquee for lines wider than the island, timed to the sung line when known.
function marquee(node,avail){
 const t=node.querySelector('.t'),inner=t.firstChild;
 const over=width(inner.textContent)-avail;
 if(over<=4)return;
 t.classList.replace('fit','scroll');
 const span=state?.lineStart!=null&&state?.lineEnd!=null?state.lineEnd-state.lineStart:6;
 const travel=over+18;
 const secs=Math.max(travel/42,Math.min(travel/20,span-2.2));
 setTimeout(()=>{
  if(!node.isConnected||node.classList.contains('leave'))return;
  t.classList.add('moved');
  inner.animate([{transform:'translateX(0)'},{transform:`translateX(${-travel}px)`}],{duration:secs*1000,easing:'cubic-bezier(.45,0,.55,1)',fill:'forwards'});
 },1300);
}
function compactContent(){
 if(!cfg.quiet)return content();
 return state?.synced&&state.line?{t:state.line,tr:translation(),words:state.words}:state?{meta:true,t:state.title,a:state.artist}:null;
}
function compactSize(c){
 const NW=nw(),NH=nh();
 if(cfg.quiet){
  if(!c)return {w:NW,h:NH,cw:NW,lh:0,avail:NW-28};
  const w=Math.round(Math.max(notch()?NW+96:260,Math.min(470,Math.max(width(c.t,13,600),c.tr?width(c.tr,12,400):0)+(notch()?44:84))));
  return {w,h:notch()?NH+(c.tr?43:25):(c.tr?56:40),cw:w,lh:c.tr?40:22,avail:w-(notch()?44:84)};
 }
 if(!c)return {w:NW,h:NH,cw:NW};
 if(notch()){
  const txt=c.meta?width(c.t,13,600)+(c.a?width('  ·  '+c.a,13,400):0):width(c.t);
  const trw=c.tr?width(c.tr,12,400):0;
  const w=Math.round(Math.max(NW+96,Math.min(470,Math.max(txt,trw)+48)));
  const lh=c.tr?42:26;
  return {w,h:NH+lh+9,cw:w,lh,avail:w-44};
 }
 const txt=c.meta?width(c.t,13,600)+(c.a?width('  ·  '+c.a,13,400):0):width(c.t);
 const w=Math.round(Math.max(250,Math.min(460,Math.max(txt,c.tr?width(c.tr,12,400):0)+84)));
 const lh=c.tr?42:26;
 return {w,h:Math.max(40,lh+14),cw:w,lh,avail:w-84};
}
function expandedSize(){
 const sec=$('section.expanded');const h=Math.ceil(sec.scrollHeight);
 return {w:500,h:Math.max(notch()?nh()+130:136,h)};
}
function apply(){
 const vis=!!state;
 body.classList.toggle('nonotch',!notch());
 body.style.setProperty('--nh',nh()+'px');body.style.setProperty('--nw',nw()+'px');
 body.classList.toggle('playing',!!state?.playing);
 const exp=vis&&(expanded||cfg.forceExpanded);
 body.classList.toggle('quiet',!!cfg.quiet);body.classList.toggle('has-compact-lyric',!!compactContent());body.classList.toggle('has-compact-translation',!!compactContent()?.tr);body.classList.toggle('quiet-hidden',!!cfg.quiet&&!notch()&&!exp&&!compactContent());
 body.classList.toggle('expanded',exp);
 $('section.expanded').setAttribute('aria-hidden',String(!exp));$('section.compact').setAttribute('aria-hidden',String(exp));
 let w,h,r;
 if(!vis){w=nw();h=nh();r=notch()?10:20}
 else if(exp){({w,h}=expandedSize());r=notch()?26:24}
 else{const s=compactSize(compactContent());w=s.w;h=s.h;r=notch()?(s.h>nh()+10?20:12):20;
  body.style.setProperty('--cw',s.cw+'px');body.style.setProperty('--lh',(s.lh||26)+'px')}
 island.style.setProperty('--w',w+'px');island.style.setProperty('--h',h+'px');island.style.setProperty('--r',r+'px');
 island.classList.toggle('gone',!vis);
 if(vis)island.hidden=false;
 // Report the settled (target) hit area so main can toggle click-through.
 const x=Math.round(window.innerWidth/2-w/2),y=notch()?0:6;
 const next={x:Math.max(0,x),y,width:Math.round(w),height:Math.round(h)};
 if(vis&&JSON.stringify(next)!==JSON.stringify(rect)){rect=next;api.region(rect)}
}
function renderLines(instant){
 const c=compactContent();
 const key=c?JSON.stringify([state.trackId,c.t,c.tr||'',c.a||'',!!c.dim,c.status||'',c.words?c.words.length+':'+c.words[0].t:'',notch(),currentContent()?.t,state.next]):'';
 if(key===lastKey)return;lastKey=key;
 const s=compactSize(c);
 const box=notch()?$('#below-lines'):$('#compact-lines');
 (notch()?$('#compact-lines'):$('#below-lines')).replaceChildren();
 const node=c&&lineNode(c);swap(box,node,instant);
 if(node)marquee(node,s.avail);
 // Expanded current line: wraps to two lines, no marquee.
 const cur=currentContent();
 swap($('#current-lines'),cur&&lineNode(cur),instant);
 paint();
 $('#next-line').textContent=state?.synced&&state.line&&state.next||'';
}
function renderMeta(){
 $('#title').textContent=state?.title||'';$('#artist').textContent=state?.artist||'';
 const label=statusLabel(),chip=$('#status');chip.textContent=label;chip.dataset.status=label?status():'';
 $('.controls .play').setAttribute('aria-label',state?.playing?'일시정지':'재생');
 setArt();
}
function clock(){
 if(!state)return 0;
 let pos=state.position+(state.playing?(Date.now()-state.sentAt)/1000*(state.rate||1):0);
 if(state.duration)pos=Math.min(pos,state.duration);
 return pos;
}
// Word fill: only while the current line has source word timings; idle otherwise (no constant RAF).
let frame=0;
function paint(){
 cancelAnimationFrame(frame);frame=0;
 const list=document.querySelectorAll('.line.words:not(.leave) .w');
 if(!list.length)return;
 const t=clock();
 for(const w of list){
  const s=+w.dataset.t,d=+w.dataset.d,p=Math.max(0,Math.min(1,(t-s)/d));
  w.style.setProperty('--p',(p*100).toFixed(1)+'%');w.classList.toggle('on',p>0&&p<1);
 }
 if(state?.playing)frame=requestAnimationFrame(paint);
}
function tick(){
 if(state){
  const dur=state.duration||0;
  let pos=clock();
  if(dur)pos=Math.min(pos,dur);
  body.classList.toggle('nodur',!dur);
  $('#fill').style.transform=`scaleX(${dur?Math.max(0,Math.min(1,pos/dur)):0})`;
  $('#elapsed').textContent=fmt(pos);$('#remain').textContent='-'+fmt(Math.max(0,dur-pos));
 }
}
setInterval(tick,250);
function schedulePause(){
 clearTimeout(pauseTimer);
 if(state&&!state.playing){pauseTimer=setTimeout(()=>{minimized=true;renderLines(false);apply()},cfg.pauseDelay||5000)}
 else minimized=false;
}
function update(next){
 const was=state;state=next;
 body.classList.toggle('st-loading',!!state&&status()==='loading');body.classList.toggle('st-paused',!!state&&(status()==='paused'||status()==='ended'));
 if(!state){clearTimeout(pauseTimer);minimized=false;expanded=false;lastKey='';
  swap($('#below-lines'),null,false);swap($('#compact-lines'),null,false);apply();
  cancelAnimationFrame(frame);setTimeout(()=>{if(!state)island.hidden=true},650);return}
 const instant=!was||was.trackId!==state.trackId&&!shown;
 if(!was||was.playing!==state.playing)schedulePause();
 if(state.playing)minimized=false;
 renderMeta();renderLines(instant&&!was);tick();
 if(!was){island.hidden=false;
  // Grow out of the notch on first appearance.
  island.style.setProperty('--w',nw()+'px');island.style.setProperty('--h',nh()+'px');
  requestAnimationFrame(()=>requestAnimationFrame(apply))}
 else apply();
 paint();
 shown=true;lastTrack=state.trackId;
}
function hover(inside){
 clearTimeout(leaveTimer);
 if(inside){if(!expanded&&state){expanded=true;apply();requestAnimationFrame(apply)}}
 else leaveTimer=setTimeout(()=>{if(expanded){expanded=false;apply()}},cfg.quiet?0:220);
}
island.addEventListener('mouseenter',()=>api.hover(true));
island.addEventListener('mouseleave',()=>api.hover(false));
for(const b of document.querySelectorAll('[data-action]'))b.addEventListener('click',e=>{e.stopPropagation();api.transport(b.dataset.action)});
$('#open-art').addEventListener('click',()=>api.openMain());
$('#open-meta').addEventListener('click',()=>api.openMain());
$('section.compact').addEventListener('click',()=>{if(!cfg.quiet)api.openMain()});
api.onHover(hover);
api.onConfig(c=>{const old=JSON.stringify([cfg.layout,cfg.translation]);cfg={...cfg,...c};
 if(old!==JSON.stringify([cfg.layout,cfg.translation])){lastKey='';rect=null;if(state)renderLines(true)}
 if(state)schedulePause();apply();if(cfg.forceExpanded)requestAnimationFrame(apply)});
api.onState(update);window.addEventListener('amll-layout',()=>requestAnimationFrame(apply));
if(document.fonts)document.fonts.ready.then(()=>{lastKey='';if(state){renderLines(true);apply()}});
})();
