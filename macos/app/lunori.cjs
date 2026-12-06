const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{promisify}=require('node:util');
const exec=promisify(require('node:child_process').execFile),{mime}=require('./artwork-cache.cjs');
const BUNDLE='dev.lunori.player';let last=null;
const clean=v=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,500):'';
function normalize(s,now=Date.now()){
 if(!s||s.bundleId!==BUNDLE||s.stable!==true||!clean(s.title))return null;
 const title=clean(s.title),artist=clean(s.artist),album=clean(s.album),duration=Math.max(0,Math.min(86400,Number(s.duration)||0)),rate=s.rate===null||s.rate===undefined?0:Math.max(0,Math.min(4,Number(s.rate)||0)),playing=rate>0;
 const delta=playing&&Number(s.timestamp)>0?Math.max(0,Math.min(86400,(now-Number(s.timestamp))/1000))*rate:0;
 const position=Math.max(0,Math.min(duration||86400,(Number(s.elapsed)||0)+delta));
 const id='lunori:'+crypto.createHash('sha256').update(JSON.stringify([clean(String(s.identifier||'')),title,artist,album,duration])).digest('hex').slice(0,24);
 return {id,player:'lunori',playerName:'Lunori',bundleId:BUNDLE,title,artist,album,duration,position,playing,volume:null,lyrics:'',filePath:'',trackNumber:0};
}
async function read({execute=exec}={}){const {stdout}=await execute('/usr/bin/osascript',['-l','JavaScript','-e',fs.readFileSync(path.join(__dirname,'lunori.jxa'),'utf8')],{timeout:3500,maxBuffer:12*1024*1024});const s=JSON.parse(stdout.trim()||'null');const track=normalize(s);last=track?{track,s}:null;return track}
function artwork(t){if(!last||last.track.id!==t?.id||typeof last.s.artworkBase64!=='string'||last.s.artworkBase64.length>12*1024*1024||!/^[A-Za-z0-9+/]+=*$/.test(last.s.artworkBase64))return null;const b=Buffer.from(last.s.artworkBase64,'base64'),type=mime(b);return type&&b.length<=8*1024*1024?{url:`data:image/${type};base64,${b.toString('base64')}`,source:'Lunori · 재생 센터',refreshAfter:5000}:null}
function choose(music,lunori){return lunori?.playing?lunori:music?.playing?music:lunori||music||null}
async function command(action,value,{execute=exec}={}){if(!['toggle','nexttrack','previoustrack','seek'].includes(action)||action==='seek'&&(!Number.isFinite(value)||value<0||value>86400))throw Error('재생 요청을 확인하세요.');const {stdout}=await execute('/usr/bin/osascript',['-l','JavaScript','-e',fs.readFileSync(path.join(__dirname,'lunori.jxa'),'utf8'),'--','command',action,String(value??'')],{timeout:3500,maxBuffer:4096});if(JSON.parse(stdout.trim()||'false')!==true)throw Error('Lunori를 재생 센터에서 찾지 못했습니다. Lunori에서 곡을 재생해 주세요.');return true}
module.exports={BUNDLE,normalize,read,artwork,choose,command};
