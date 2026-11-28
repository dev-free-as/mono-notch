'use strict';
// Both lookups may run together. A late line fallback can never replace word lyrics.
async function resolveAuto(track,{wordSearch,lineSearch,signal,onUpdate=()=>{},initial=null}={}){
 const lineController=new AbortController();const lineSignal=signal?AbortSignal.any([signal,lineController.signal]):lineController.signal;
 let selected=initial,wordChosen=false;const active=()=>!signal?.aborted;
 const publish=doc=>{if(!active()||!doc)return;selected=doc;try{onUpdate(doc)}catch{}};
 const lineTask=Promise.resolve().then(()=>lineSearch(track,{signal:lineSignal})).then(doc=>{if(!wordChosen&&doc)publish(doc);return doc}).catch(()=>null);
 const word=await Promise.resolve().then(()=>wordSearch(track,{signal})).catch(()=>null);
 if(!active())return null;
 if(word){wordChosen=true;lineController.abort();publish(word);return word}
 await lineTask;return active()?selected:null;
}
module.exports={resolveAuto};
