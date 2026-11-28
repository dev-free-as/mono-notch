import '@applemusic-like-lyrics/core/style.css';
import {createPlayer,data} from './shared.js';
const target=document.querySelector('#notch-amll');let player,state=null,cfg={translation:true},key='',frame=0,last=0;
try{player=createPlayer(target,{compact:true,onSeek:seconds=>window.monoNotch.seek(seconds)})}catch{}
function visible(){return !document.hidden&&document.body.classList.contains('expanded')&&state?.timeline?.length}
function loop(time){frame=0;if(!visible())return;player?.setCurrentTime(data.position({track:state,sentAt:state.sentAt}));player?.update(last?Math.min(50,time-last):16);last=time;frame=requestAnimationFrame(loop)}
function wake(){if(visible()&&!frame){last=0;frame=requestAnimationFrame(loop)}}
function update(s){state=s;const input=s?{track:s,rows:s.timeline||[],timed:s.lyrics==='timed',settings:{notchTranslation:cfg.translation!==false},sentAt:s.sentAt}:null;const lines=data.toAMLL(input),nextKey=JSON.stringify([s?.trackId,lines]);document.body.classList.toggle('amll-native-active',lines.length>0);if(player&&nextKey!==key){key=nextKey;player.setLyricLines(lines,data.position(input));player.update(16);window.dispatchEvent(new Event('amll-layout'))}if(s?.playing)player?.resume();else player?.pause();wake()}
window.monoNotch.onState(update);window.monoNotch.onConfig(c=>{cfg={...cfg,...c};update(state)});window.monoNotch.onHover(wake);new MutationObserver(wake).observe(document.body,{attributes:true,attributeFilter:['class']});document.addEventListener('visibilitychange',wake);window.addEventListener('pagehide',()=>{cancelAnimationFrame(frame);player?.dispose()},{once:true});window.notchAMLL=Object.freeze({version:'0.7.2',diagnostics:()=>({ready:!!player,lines:player?.getLyricLines().length||0,currentTime:player?.getCurrentTime()||0})});
