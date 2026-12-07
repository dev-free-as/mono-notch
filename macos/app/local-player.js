(()=>{
const audio=new Audio();audio.preload='metadata';let token=null,reported=0;
function report(force=false){if(!token||!force&&Date.now()-reported<250)return;reported=Date.now();window.mono.action('localState',{token,duration:Number.isFinite(audio.duration)?audio.duration:0,position:audio.currentTime||0,playing:!audio.paused&&!audio.ended,volume:audio.volume*100}).catch(()=>{})}
for(const e of ['loadedmetadata','durationchange','play','pause','seeked','ended','volumechange'])audio.addEventListener(e,()=>report(true));audio.addEventListener('timeupdate',()=>report());audio.addEventListener('error',()=>{report(true);toast('음원을 재생하지 못했습니다. 파일이 이동했거나 지원되지 않는 형식일 수 있습니다.')});
async function play(){try{await audio.play()}catch{report(true);toast('재생 버튼을 눌러 음원을 시작해 주세요.')}}
$('#open-local-audio').onclick=async()=>{const r=await window.mono.action('openLocal');if(!r?.ok){if(r?.error)toast(r.error);return}audio.pause();token=r.token;audio.src=r.url;audio.load();page('dashboard');await play()};
$('#close-local-audio').onclick=async()=>{audio.pause();token=null;audio.removeAttribute('src');audio.load();await window.mono.action('closeLocal')};
window.mono.onLocalCommand(c=>{if(!token||c.token!==token)return;if(c.action==='toggle'){if(audio.paused||audio.ended){if(audio.ended)audio.currentTime=0;void play()}else audio.pause()}else if(c.action==='seek')audio.currentTime=Math.max(0,Math.min(audio.duration||86400,c.value));else if(c.action==='volume')audio.volume=c.value/100;report(true)});
window.mono.onState(s=>{$('#close-local-audio').classList.toggle('hidden',s.track?.player!=='local');if(s.track?.player==='local'){const next=$('[data-transport="nexttrack"]');if(next)next.disabled=true;$('#open-music').textContent='음원 파일';$('#connection').textContent='로컬 재생'}});
})();
