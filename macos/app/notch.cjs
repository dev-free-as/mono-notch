'use strict';
// macOS notch live lyrics: a click-through, always-on-top black island that
// grows out of the notch. Electron is required lazily so pure helpers stay
// testable with plain node (see notch.test.cjs).
const {controller,hitRounded}=require('./notch-interaction.cjs');
const path=require('node:path');const {pathToFileURL}=require('node:url');

const MAX_TEXT=300,MAX_SECONDS=86400;
// Built-in MacBook notch measured via NSScreen.auxiliaryTop*Area on a 14" M3 Pro:
// 185pt wide x 32pt tall at the default scale. The menu bar height tracks the
// notch height in every scaled mode, so width = height * ratio.
const NOTCH_RATIO=185/32;
// Fixed window = largest expanded island + spring overshoot. Never resized for animation.
const WINDOW={width:560,height:300};
const ACTIONS=new Set(['toggle','nexttrack','previoustrack']);
const HTML=path.join(__dirname,'notch.html');
const HTML_URL=pathToFileURL(HTML).href;

function text(value){
 if(typeof value!=='string')return null;
 const t=value.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g,' ').replace(/\s+/g,' ').trim();
 if(!t)return null;
 let out='';for(const ch of t){if(out.length+ch.length>MAX_TEXT)break;out+=ch}
 return out;
}
function seconds(v){return typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=MAX_SECONDS?v:null}
function artwork(v){
 if(typeof v!=='string')return null;
 if(v.length<=12*1024*1024&&/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(v))return v;
 if(v.length>2048)return null;
 try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&u.hostname?u.href:null}catch{return null}
}
const STATUS=new Set(['playing','paused','loading','ended']),LYRICS=new Set(['loading','timed','plain','none']);
// Source word timings (media seconds) for the current line only. They must rebuild the line text,
// stay ordered and lie near the line; anything else falls back to the plain line (no invented timing).
function words(list,line,lineStart){
 if(!line||!Array.isArray(list)||!list.length||list.length>80)return null;
 const out=[];let prev=-1;
 for(const w of list){
  if(!w||typeof w.w!=='string'||w.w.length>100)return null;
  const t=seconds(w.t),d=typeof w.d==='number'&&Number.isFinite(w.d)&&w.d>0&&w.d<=30?w.d:null;
  if(t==null||d==null||t<prev-0.05)return null;
  if(lineStart!=null&&Math.abs(t-lineStart)>120)return null;
  prev=t;out.push({t,d,w:w.w});
 }
 return text(out.map(w=>w.w).join(''))===line?out:null;
}
// Main-process validation of the web contract; the preload already whitelisted fields.
function lyricTimeline(rows,duration){return rows.slice(0,2000).filter(r=>r&&Number.isFinite(r.t)&&r.t>=-MAX_SECONDS&&r.t<=(duration||MAX_SECONDS)&&typeof r.text==='string').map(r=>({t:r.t,text:r.text.slice(0,5000),tr:typeof r.tr==='string'?r.tr.slice(0,5000):'',...(Array.isArray(r.words)?{words:r.words.slice(0,200).filter(w=>w&&Number.isFinite(w.t)&&Number.isFinite(w.d)&&w.d>0&&w.d<=30&&typeof w.w==='string').map(w=>({t:w.t,d:w.d,w:w.w.slice(0,5000)}))}:{})}))}
function sanitize(d,now=Date.now()){
 if(d==null||typeof d!=='object'||Array.isArray(d)||d.v!==1)return null;
 const trackId=text(d.trackId),title=text(d.title);
 if(!trackId||!title)return null;
 const synced=d.synced===true;
 const duration=seconds(d.duration)??0;
 const position=Math.min(seconds(d.position)??0,duration||MAX_SECONDS);
 let sentAt=typeof d.sentAt==='number'&&Number.isFinite(d.sentAt)?d.sentAt:now;
 if(Math.abs(now-sentAt)>60000)sentAt=now;
 const lineStart=synced?seconds(d.lineStart):null;
 let lineEnd=synced?seconds(d.lineEnd):null;
 if(lineStart!=null&&lineEnd!=null&&lineEnd<lineStart)lineEnd=null;
 const playing=d.playing===true;
 const status=STATUS.has(d.status)?d.status:(playing?'playing':'paused');
 const line=synced?text(d.line):null;
 const rate=typeof d.rate==='number'&&Number.isFinite(d.rate)&&d.rate>0&&d.rate<=4?d.rate:1;
 return {v:1,trackId,title,artist:text(d.artist)||'',artwork:artwork(d.artwork),playing:playing&&status==='playing',status,
  lyrics:LYRICS.has(d.lyrics)?d.lyrics:(synced?'timed':null),synced,
  line,next:synced?text(d.next):null,translation:synced?text(d.translation):null,words:synced?words(d.words,line,lineStart):null,
  lineStart,lineEnd,position,duration,rate,sentAt,...(Array.isArray(d.timeline)?{timeline:lyricTimeline(d.timeline,duration)}:{})};
}
// Notch detection from Electron's display: only built-in panels can have a notch,
// and a notched Mac's menu bar is as tall as the notch (≈27–38pt) while classic
// menu bars are 24pt (+1 separator in workArea). Auto-hidden menu bar => treat as no notch.
function layout(display,platform=process.platform){
 if(platform!=='darwin'||!display||!display.bounds||!display.workArea)return null;
 const b=display.bounds,wa=display.workArea;
 const menuBar=Math.max(0,Math.round(wa.y-b.y));
 const notch=display.internal===true&&menuBar>=27&&menuBar<=60;
 const notchHeight=notch?menuBar-1:0;
 const notchWidth=notch?Math.max(150,Math.min(260,Math.round(notchHeight*NOTCH_RATIO))):0;
 return {notch,notchWidth,notchHeight,menuBar,scale:display.scaleFactor||1,
  x:Math.round(b.x+b.width/2-WINDOW.width/2),y:notch?b.y:b.y+menuBar,width:WINDOW.width,height:WINDOW.height};
}
function hit(region,bounds,point){
 if(!region||!bounds||!point)return false;
 const x=point.x-bounds.x,y=point.y-bounds.y;
 return x>=region.x&&x<=region.x+region.width&&y>=region.y&&y<=region.y+region.height;
}
function region(v){
 if(!v||typeof v!=='object')return null;
 const n=k=>typeof v[k]==='number'&&Number.isFinite(v[k])?Math.max(0,Math.min(k==='x'||k==='width'?WINDOW.width:WINDOW.height,v[k])):null;
 const r={x:n('x'),y:n('y'),width:n('width'),height:n('height')};
 return Object.values(r).some(x=>x==null)?null:r;
}
function fromWeb(event,win,internal){
 if(!win||win.isDestroyed()||!event||event.sender!==win.webContents||!event.senderFrame||event.senderFrame!==win.webContents.mainFrame)return false;
 try{const u=new URL(event.senderFrame.url);return internal(u.href)&&u.pathname.startsWith('/web/')}catch{return false}
}
function fromNotch(event,panel){
 return !!panel&&!panel.isDestroyed()&&!!event&&event.sender===panel.webContents&&!!event.senderFrame&&event.senderFrame===panel.webContents.mainFrame&&event.senderFrame.url===HTML_URL;
}
function menuItems(prefs,onChange,platform=process.platform){
 if(platform!=='darwin')return [];
 return [
  {id:'notch-lyrics',label:'노치에 실시간 가사 표시',type:'checkbox',checked:prefs.notchLyrics!==false,click:item=>onChange('notchLyrics',item.checked)},
  {id:'notch-translation',label:'노치 가사에 번역 함께 표시',type:'checkbox',checked:prefs.notchTranslation!==false,enabled:prefs.notchLyrics!==false,click:item=>onChange('notchTranslation',item.checked)},
 ];
}
function syncMenu(menu,prefs){
 const a=menu?.getMenuItemById('notch-lyrics'),b=menu?.getMenuItemById('notch-translation');
 if(a)a.checked=prefs.notchLyrics!==false;
 if(b){b.checked=prefs.notchTranslation!==false;b.enabled=prefs.notchLyrics!==false}
}

const DEMO={trackId:'demo',title:'새벽의 끝에서',artist:'Mono Notch',duration:214,
 artwork:'https://i.ytimg.com/vi/aqz-KE-bpKQ/maxresdefault.jpg',
 lines:[['창문 너머로 번지는 첫 빛',null],['夜明けの色に染まる街を歩いて','새벽빛으로 물든 거리를 걸으며'],
  ['말하지 못한 마음들이 아직도 이 복도 끝에서 조용히 울리고 있어',null],['우리 다시 만나는 날까지',null]]};
// Even split of a line into source-like word timings, for the dev demo only.
function demoWords(line,start,end){
 const parts=line.match(/\S+\s*/g)||[line],span=(end-start)/parts.length;
 return parts.map((w,j)=>({t:start+j*span,d:span*0.9,w}));
}
function demoState(i,extra={}){
 const n=DEMO.lines.length,[line,translation]=DEMO.lines[i%n],[next]=DEMO.lines[(i+1)%n];
 const s=12+i*4,{withWords,...rest}=extra;
 return sanitize({v:1,trackId:DEMO.trackId,title:DEMO.title,artist:DEMO.artist,artwork:DEMO.artwork,playing:true,status:'playing',lyrics:'timed',synced:true,
  line,next,translation,words:withWords?demoWords(line,s,s+4):null,lineStart:s,lineEnd:s+4,position:s+(withWords?1.6:0),duration:DEMO.duration,sentAt:Date.now(),...rest});
}

function install(deps){
 const {win,prefs,transport,show,internal,dev=false,argv=process.argv,platform=process.platform}=deps;
 const noop={refresh(){},destroy(){},get panel(){return null}};
 if(platform!=='darwin'||!win)return noop;
 const {BrowserWindow,ipcMain,screen,app}=deps.electron||require('electron');
 let panel=null,ready=false,state=null,current=null,hideTimer=null,poll=null,hovering=false,area=null,destroyed=false,suppressed=false;
 const demo=dev&&argv.includes('--notch-demo');
 const captureDir=dev&&(argv.find(a=>a.startsWith('--notch-capture='))||'').slice('--notch-capture='.length);
 const interaction=controller();let interactive=false;
 const extra={quiet:true,forceExpanded:dev&&argv.includes('--notch-expanded'),pauseDelay:5000};
 const enabled=()=>prefs.notchLyrics!==false;
 const alive=()=>panel&&!panel.isDestroyed();
 const send=(channel,value)=>{if(alive()&&ready)panel.webContents.send(channel,value)};
 const config=()=>({layout:current&&{notch:current.notch,notchWidth:current.notchWidth,menuBar:current.menuBar},translation:prefs.notchTranslation!==false,hoverEnabled:prefs.notchHover!==false,...extra});

 function place(){
  interaction.reset();setHover(false);
  current=layout(screen.getPrimaryDisplay(),platform);
  if(alive()&&current){panel.setBounds({x:current.x,y:current.y,width:current.width,height:current.height});send('mono-notch-config',config())}
 }
 function setHover(v){
  if(v!==hovering){hovering=v;send('mono-notch-hover',v)}
 }
 function pointer(){
  if(!alive()||!state||suppressed)return;
  const point=screen.getCursorScreenPoint(),bounds=panel.getBounds();
  const camera=current?.notch&&point.y>=bounds.y&&point.y<bounds.y+current.notchHeight&&Math.abs(point.x-(bounds.x+WINDOW.width/2))<current.notchWidth/2;
  const caption=state&&hitRounded(area,bounds,point,26,!current?.notch);
  const trigger=!!(camera||(!interaction.expanded&&caption));
  const inside=hitRounded(area,bounds,point,26,!current?.notch);
  const next=interaction.step({now:Date.now(),trigger,inside,point,hover:prefs.notchHover!==false});
  setHover(next.expanded);
  if(interactive!==next.interactive){interactive=next.interactive;panel.setIgnoreMouseEvents(!interactive,{forward:true})}
 }
 function startPoll(){if(!poll){poll=setInterval(pointer,33);poll.unref?.()}}
 function stopPoll(){clearInterval(poll);poll=null;interaction.reset();interactive=false;if(alive())panel.setIgnoreMouseEvents(true,{forward:true});setHover(false)}
 function create(){
  if(alive())return;
  place();if(!current)return;
  ready=false;area=null;hovering=false;interactive=false;
  panel=new BrowserWindow({x:current.x,y:current.y,width:current.width,height:current.height,show:false,frame:false,transparent:true,
   backgroundColor:'#00000000',hasShadow:false,resizable:false,movable:false,minimizable:false,maximizable:false,fullscreenable:false,
   focusable:false,skipTaskbar:true,alwaysOnTop:true,type:'panel',acceptFirstMouse:true,enableLargerThanScreen:true,roundedCorners:false,
   title:'Mono Notch 가사',webPreferences:{preload:path.join(__dirname,'notch-preload.cjs'),partition:'mono-notch',contextIsolation:true,
    nodeIntegration:false,sandbox:true,spellcheck:false,backgroundThrottling:false,devTools:dev,navigateOnDragDrop:false}});
  // 'status' sits above the menu bar (24) but below pull-down menus (101).
  panel.setAlwaysOnTop(true,'status');
  panel.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:false,skipTransformProcessType:true});
  panel.setIgnoreMouseEvents(true,{forward:true});
  panel.setBounds({x:current.x,y:current.y,width:current.width,height:current.height});
  const wc=panel.webContents;
  wc.setWindowOpenHandler(()=>({action:'deny'}));
  wc.on('will-navigate',e=>e.preventDefault());wc.on('will-redirect',e=>e.preventDefault());
  wc.session.setPermissionRequestHandler((_w,_p,cb)=>cb(false));wc.session.setPermissionCheckHandler(()=>false);
  wc.on('did-finish-load',()=>{ready=true;send('mono-notch-config',config());render()});
  wc.on('render-process-gone',()=>{ready=false;if(alive())panel.destroy();panel=null;if(state)setTimeout(render,1000)});
  panel.on('closed',()=>{panel=null;ready=false;stopPoll()});
  panel.loadFile(HTML).catch(()=>{});
 }
 function close(){clearTimeout(hideTimer);stopPoll();if(alive())panel.destroy();panel=null;ready=false}
 function render(){
  if(destroyed)return;
  if(suppressed){stopPoll();if(alive())panel.hide();return}
  if(!enabled()){close();return}
  if(!state){
   stopPoll();send('mono-notch-state',null);clearTimeout(hideTimer);
   hideTimer=setTimeout(()=>{if(!state&&alive()){stopPoll();panel.hide()}},700);
   return;
  }
  clearTimeout(hideTimer);
  if(!alive()){create();return}
  if(!ready)return;
  if(!panel.isVisible())panel.showInactive();
  startPoll();send('mono-notch-state',state);
 }
 function reset(){if(!demo){state=null;render()}}

 const handlers={
  'mono-notch-lyric':(event,detail)=>{if(demo||!fromWeb(event,win,internal))return;state=sanitize(detail);render()},
  'mono-notch-region':(event,value)=>{if(fromNotch(event,panel)){area=region(value);pointer()}},
  // Renderer events only re-check the real pointer. They cannot bypass the dwell gate.
  'mono-notch-hover':(event,inside)=>{if(fromNotch(event,panel)&&alive())pointer()},
  'mono-notch-transport':(event,action)=>{if(fromNotch(event,panel)&&ACTIONS.has(action))transport(action)},
  'mono-notch-artwork-failed':(event,id)=>{if(fromNotch(event,panel)&&typeof id==='string')deps.artworkFailed?.(id)},
  'mono-notch-seek':(event,seconds)=>{if(fromNotch(event,panel)&&Number.isFinite(seconds))deps.seek?.(seconds)},
  'mono-notch-open':event=>{if(fromNotch(event,panel))show()},
 };
 for(const [channel,fn] of Object.entries(handlers))ipcMain.on(channel,fn);
 const displayEvents=['display-metrics-changed','display-added','display-removed'];
 for(const e of displayEvents)screen.on(e,place);
 const wc=win.webContents;
 wc.on('did-navigate',reset);wc.on('render-process-gone',reset);
 win.once('closed',()=>destroy());
 function destroy(){
  destroyed=true;close();
  for(const [channel,fn] of Object.entries(handlers))ipcMain.removeListener(channel,fn);
  for(const e of displayEvents)screen.removeListener(e,place);
 }

 if(demo){
  let i=0;state=demoState(i);
  if(!captureDir){const t=setInterval(()=>{i++;state=demoState(i,{playing:i%9!==8});render()},3600);t.unref?.()}
  app.whenReady().then(()=>render());
 }
 if(captureDir)capture(captureDir);
 async function capture(dir){
  const fs=require('node:fs');fs.mkdirSync(dir,{recursive:true});
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const shot=async name=>{await wait(80);fs.writeFileSync(path.join(dir,name+'.png'),(await panel.webContents.capturePage()).toPNG());
   console.log('NOTCH_CAPTURE',name,JSON.stringify({bounds:panel.getBounds(),area,visible:panel.isVisible(),level:'status',layout:current}))};
  const set=(s,cfg)=>{if(s!==undefined)state=s;if(cfg){Object.assign(extra,cfg);send('mono-notch-config',config())}render()};
  try{
   while(!ready)await wait(100);
   console.log('NOTCH_WINDOW',JSON.stringify({bounds:panel.getBounds(),display:screen.getPrimaryDisplay().workArea,mediaSourceId:panel.getMediaSourceId()}));
   await wait(1500);
   set(demoState(1));await wait(1300);await shot('1-line-translation');
   set(demoState(2));await wait(3200);await shot('2-line-long-marquee');
   set(demoState(3));await wait(1200);await shot('3-line-short');
   set(demoState(1),{forceExpanded:true});await wait(1400);await shot('4-expanded');
   set(demoState(2,{playing:false,status:'paused'}),{forceExpanded:false});await wait(1300);await shot('5-paused');
   set(demoState(0,{synced:false,lyrics:'plain'}));await wait(1300);await shot('6-unsynced');
   set(demoState(0,{synced:false,lyrics:'plain'}),{forceExpanded:true});await wait(1400);await shot('7-unsynced-expanded');
   set(demoState(3,{playing:false,status:'loading',synced:false,lyrics:'loading',position:0}),{forceExpanded:false});await wait(1300);await shot('10-loading');
   set(undefined,{forceExpanded:true});await wait(1400);await shot('11-loading-expanded');
   set(demoState(2,{playing:false,status:'paused'}));await wait(1400);await shot('12-paused-expanded');
   set(demoState(1,{withWords:true}),{forceExpanded:false});await wait(1300);await shot('13-words');
   set(undefined,{forceExpanded:true});await wait(1400);await shot('14-words-expanded');
   set(undefined,{forceExpanded:false});
   const saved=current;current={...current,notch:false,menuBar:24};
   set(demoState(1),{forceExpanded:false});await wait(1300);await shot('8-nonotch-line');
   set(undefined,{forceExpanded:true});await wait(1400);await shot('9-nonotch-expanded');
   current=saved;set(null,{forceExpanded:false});await wait(1000);
   console.log('NOTCH_HIDDEN',panel.isVisible());
  }catch(e){console.error('NOTCH_CAPTURE_FAIL',e)}
  app.exit(0);
 }
 return {setSuppressed(value){suppressed=value===true;render()},setState(next){state=next;render()},toggleExpanded(){if(suppressed||!state||!enabled())return false;if(interaction.expanded){interaction.reset();setHover(false)}else{interaction.open(Date.now());setHover(true)}pointer();return true},collapse(){interaction.reset();setHover(false);pointer()},refresh(){if(prefs.notchHover===false&&!interaction.expanded)interaction.reset();send('mono-notch-config',config());render()},destroy,get panel(){return panel},get interactive(){return interactive}};
}

module.exports={sanitize,layout,hit,region,fromWeb,fromNotch,menuItems,syncMenu,install,demoState,WINDOW,HTML_URL,NOTCH_RATIO};
