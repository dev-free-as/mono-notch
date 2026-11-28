const {identity,norm}=require('./providers.cjs');
function match(results,t){return results.find(x=>identity(x.artistName||'',x.trackName||'',t)&&Number.isFinite(x.trackTimeMillis)&&Math.abs(x.trackTimeMillis/1000-t.duration)<=3&&/^https:\/\//.test(x.artworkUrl100||''))}
function albumMatch(results,t){return results.find(x=>norm(x.collectionName||'')===norm(t.album||'')&&identity(x.artistName||'',t.title,t)&&/^https:\/\//.test(x.artworkUrl100||''))}
async function lookup(t,{fetcher=fetch}={}){
 const terms=[...new Set([`${t.title} ${t.artist}`,`${t.title} ${t.artist.split(/[,;&]/)[0].trim()}`])];
 for(const country of ['kr','us'])for(const term of terms){const u=new URL('https://itunes.apple.com/search');for(const [k,v] of Object.entries({term,entity:'song',country,limit:'25'}))u.searchParams.set(k,v);try{const r=await fetcher(u,{signal:AbortSignal.timeout(7000)});if(!r.ok)continue;const found=match((await r.json()).results||[],t);if(found)return {url:found.artworkUrl100.replace(/100x100[^/]*\.(jpg|png)$/,'600x600bb.$1'),link:/^https:\/\/(music|itunes)\.apple\.com\//.test(found.trackViewUrl||'')?found.trackViewUrl:null,source:'iTunes'}}catch{}}
 if(t.album&&!/^(Mono Notch|가져온 음악|커버곡|unknown|single)$/i.test(t.album.trim()))for(const country of ['kr','us']){const u=new URL('https://itunes.apple.com/search');for(const [k,v] of Object.entries({term:`${t.album} ${t.artist.split(/[,;&]/)[0].trim()}`,entity:'album',country,limit:'25'}))u.searchParams.set(k,v);try{const r=await fetcher(u,{signal:AbortSignal.timeout(7000)});if(!r.ok)continue;const found=albumMatch((await r.json()).results||[],t);if(found)return {url:found.artworkUrl100.replace(/100x100[^/]*\.(jpg|png)$/,'600x600bb.$1'),link:/^https:\/\/(music|itunes)\.apple\.com\//.test(found.collectionViewUrl||'')?found.collectionViewUrl:null,source:'iTunes'}}catch{}}
 return null;
}
module.exports={lookup,match,albumMatch};
