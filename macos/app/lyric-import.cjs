'use strict';
const lyrics=require('./lyrics.cjs');
function parse(text,{json=false,duration=86400}={}){
 if(typeof text!=='string'||Buffer.byteLength(text)>1024*1024)throw Error('1MB 이하 가사 파일을 선택하세요.');
 text=text.replace(/^\uFEFF/,'');
 if(!json&&!/^\s*(?:\{|\[\s*(?:\{|\]))/.test(text))return {...lyrics.parse(text),offset:0,source:'가져온 가사',provider:'import'};
 let value;try{value=JSON.parse(text)}catch{throw Error('JSON 가사 형식이 올바르지 않아요.');}
 const input=Array.isArray(value)?value:value?.rows;
 if(!Array.isArray(input)||input.length===0||input.length>2000)throw Error('JSON에는 1~2000개의 가사 줄이 필요해요.');
 const timed=Array.isArray(value)||value.timed!==false;
 const offset=Array.isArray(value)?0:(Number.isFinite(value.offset)?value.offset:0);
 let previous=-Infinity;
 const rows=input.map((row,index)=>{
  if(!row||typeof row.text!=='string'||row.text.length>5000)throw Error(`${index+1}번째 가사 본문을 확인하세요.`);
  const tr=row.tr??row.translation??row.translatedLyric;
  if(!timed)return {text:row.text,...(typeof tr==='string'&&tr.length<=5000?{tr}:{})};
  const t=row.time??row.t;
  if(!Number.isFinite(t)||t<0||t<previous||t-offset>duration+.5)throw Error(`${index+1}번째 가사 시간이 곡 길이 또는 순서와 맞지 않아요.`);
  previous=t;const item={t,text:row.text};
  if(typeof tr==='string'&&tr.length<=5000)item.tr=tr;
  if(row.words!==undefined){
   if(!Array.isArray(row.words)||row.words.length>200)throw Error(`${index+1}번째 단어 목록을 확인하세요.`);
   const words=[];let prefix='',last=-Infinity;
   for(const raw of row.words){
    const w=raw?.text??raw?.w,start=raw?.start??raw?.t,end=raw?.end??(Number.isFinite(raw?.t)&&Number.isFinite(raw?.d)?raw.t+raw.d:NaN);
    if(typeof w!=='string'||!Number.isFinite(start)||!Number.isFinite(end)||start<t-1e-6||start<last||end<start||end-offset>duration+.5||end-start>30)throw Error(`${index+1}번째 단어 시간이 올바르지 않아요.`);
    last=start;
    // Zero-duration separators carry no vocal timing. Keep their text with the adjacent timed word.
    if(end===start){if(/[\p{L}\p{N}]/u.test(w))throw Error(`${index+1}번째 글자의 끝 시간이 없어요.`);if(words.length)words[words.length-1].w+=w;else prefix+=w;continue}
    words.push({t:start,d:end-start,w:prefix+w});prefix='';
   }
   if(prefix){if(words.length)words[words.length-1].w+=prefix;else if(prefix.trim())throw Error(`${index+1}번째 단어 시간을 확인하세요.`)}
   if(row.words.length&&row.words.map(w=>w.text??w.w??'').join('').trim()!==row.text.trim())throw Error(`${index+1}번째 본문과 단어가 서로 달라요.`);
   if(words.length)item.words=words;
  }
  return item;
 });
 return {timed,rows,offset,source:!Array.isArray(value)&&value.source==='가져온 가사'?'가져온 가사':'가져온 JSON 가사',provider:'import'};
}
module.exports={parse};
