"use strict";
const source=require('./media-source.cjs');
let client=null;
const cache=new Map();
async function read(url,signal,{asset=false,json=false}={}){
 for(let hop=0;hop<6;hop++){
  const u=new URL(url);
  if(asset?!(u.protocol==='https:'&&u.hostname==='a-v2.sndcdn.com'):!source.soundcloudURL(url,{api:true})&&!(u.protocol==='https:'&&u.hostname==='api-v2.soundcloud.com'&&u.pathname==='/tracks'))throw Error('SoundCloud 주소를 확인하지 못했습니다.');
  const r=await fetch(url,{signal,redirect:'manual',headers:{'User-Agent':'Mozilla/5.0','Accept':json?'application/json':'text/html,*/*'}});
  if([301,302,303,307,308].includes(r.status)){url=new URL(r.headers.get('location'),url).href;continue}
  if(!r.ok)throw Error('SoundCloud 응답 오류 ('+r.status+'). 잠시 후 다시 시도하세요.');
  let value='',size=0;const decoder=new TextDecoder();
  for await(const chunk of r.body){size+=chunk.length;if(size>6*1024*1024)throw Error('SoundCloud 응답이 너무 큽니다.');value+=decoder.decode(chunk,{stream:true})}
  value+=decoder.decode();return json?JSON.parse(value):value;
 }
 throw Error('SoundCloud 공유 링크를 열지 못했습니다.');
}
async function clientID(html,signal){
 if(client&&client.until>Date.now())return client.id;
 const scripts=[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m=>m[1]).filter(v=>{try{return new URL(v).hostname==='a-v2.sndcdn.com'}catch{return false}}).reverse();
 for(let i=0;i<Math.min(scripts.length,12);i+=3){
  const found=await Promise.all(scripts.slice(i,i+3).map(async url=>{try{return (await read(url,signal,{asset:true})).match(/client_id\s*:\s*"([a-zA-Z0-9]{32})"/)?.[1]}catch(e){if(signal.aborted)throw e;return null}}));
  const id=found.find(Boolean);if(id){client={id,until:Date.now()+3600000};return id}
 }
 throw Error('SoundCloud 연결 정보를 확인하지 못했습니다. 다시 시도하세요.');
}
function song(t){return source.normalize({id:t.id,title:t.title,artist:t.publisher_metadata?.artist||t.user?.username,duration:Number(t.duration)/1000,thumbnail:t.artwork_url||t.user?.avatar_url,webpage_url:t.permalink_url})}
async function preview(url,{signal}={}){
 const hit=cache.get(url);if(hit&&hit.until>Date.now())return hit.value;
 const timer=AbortSignal.timeout(45000),active=signal?AbortSignal.any([signal,timer]):timer;
 try{
  const html=await read(url,active),match=html.match(/window\.__sc_hydration\s*=\s*(\[.*?\]);/s);
  if(!match)return null;
  const data=JSON.parse(match[1]),item=data.find(x=>x.hydratable==='playlist')||data.find(x=>x.hydratable==='sound');
  if(!item)return null;
  const playlist=item.hydratable==='playlist',info=item.data,tracks=(playlist?info.tracks:[info])||[],limited=tracks.slice(0,500),byId=new Map(limited.filter(t=>t.title&&t.user).map(t=>[String(t.id),t]));
  const missing=limited.filter(t=>!byId.has(String(t.id))&&/^\d{1,20}$/.test(String(t.id)));
  if(missing.length){
   const id=await clientID(html,active),batches=[];for(let i=0;i<missing.length;i+=50)batches.push(missing.slice(i,i+50));
   let next=0;await Promise.all(Array.from({length:Math.min(4,batches.length)},async()=>{while(next<batches.length){const group=batches[next++],endpoint=new URL('https://api-v2.soundcloud.com/tracks');endpoint.searchParams.set('ids',group.map(t=>t.id).join(','));endpoint.searchParams.set('client_id',id);try{const results=await read(endpoint.href,active,{json:true});for(const t of results)byId.set(String(t.id),t)}catch(e){client=null;throw e}}}));
  }
  const seen=new Set(),results=limited.map(t=>byId.get(String(t.id))||t).map(song).filter(t=>t&&!t.needsDetails&&!seen.has(t.id)&&seen.add(t.id));
  if(!results.length)throw Error('공개된 곡 정보를 찾지 못했습니다. SoundCloud에서 접근 가능한 곡인지 확인하세요.');
  const value={results,title:info.title||'',provider:'soundcloud',isPlaylist:playlist,truncated:tracks.length>500||Number(info.track_count)>500,unavailable:limited.length-results.length};
  cache.set(url,{until:Date.now()+300000,value});if(cache.size>15)cache.delete(cache.keys().next().value);return value;
 }catch(e){if(signal?.aborted)throw Error('취소됨');if(timer.aborted)throw Error('SoundCloud 목록 연결이 지연되고 있습니다. 잠시 후 다시 시도하세요.');throw e}
}
module.exports={preview};
