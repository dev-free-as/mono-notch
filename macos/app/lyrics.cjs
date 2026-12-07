const crypto=require('node:crypto');
function key(t){if(t.player==='local')return crypto.createHash('sha256').update(t.id).digest('hex');return crypto.createHash('sha256').update(JSON.stringify([t.title,t.artist,t.album])).digest('hex')}
function parse(text){
 const rows=[];let offset=0;
 for(const line of text.split(/\r?\n/)){
  const o=line.match(/^\[offset:([+-]?\d+)\]/i);if(o){offset=Number(o[1])/1000;continue}
  const stamps=[...line.matchAll(/\[(\d+):([0-5]\d(?:\.\d+)?)\]/g)];
  const words=line.replace(/\[[^\]]*\]/g,'').trim();
  for(const m of stamps)rows.push({t:Number(m[1])*60+Number(m[2]),text:words});
 }
 if(rows.length)return {timed:true,rows:rows.map(r=>({...r,t:Math.max(0,r.t+offset)})).sort((a,b)=>a.t-b.t)};
 return {timed:false,rows:text.split(/\r?\n/).filter(x=>x.trim()&&!/^\[[\w]+:/.test(x)).map(text=>({text}))};
}
function active(rows,position){let index=-1;for(let i=0;i<rows.length;i++){if(rows[i].t<=position)index=i;else break}return index}
module.exports={key,parse,active};
// Validate source-provided words without interpolating or repairing timestamps.
function validateRows(input,duration=86400){if(!Array.isArray(input))return [];let previous=-Infinity;const rows=[];for(const row of input.slice(0,2000)){if(!Number.isFinite(row?.t)||row.t<0||row.t>duration+.5||row.t<previous||typeof row.text!=='string'||row.text.length>5000)continue;previous=row.t;const item={t:row.t,text:row.text};if(typeof row.tr==='string')item.tr=row.tr;const words=row.words;if(Array.isArray(words)&&words.length&&words.length<=200&&words.every((w,i)=>Number.isFinite(w?.t)&&Number.isFinite(w?.d)&&w.t>=row.t&&w.d>0&&w.d<=30&&w.t+w.d<=duration+.5&&typeof w.w==='string'&&(!i||w.t>=words[i-1].t))&&words.map(w=>w.w).join('').trim()===row.text.trim()){item.words=words.map(w=>({t:w.t,d:w.d,w:w.w}));item.text=words.map(w=>w.w).join('')}rows.push(item)}return rows}
function mediaTimeline(doc){const offset=Number.isFinite(doc.offset)?doc.offset:0;return {...doc,offset:0,rows:doc.rows.map(r=>({...r,...(Number.isFinite(r.t)?{t:r.t-offset}:{}),...(r.words?{words:r.words.map(w=>({...w,t:w.t-offset}))}:{})}))}}
module.exports.validateRows=validateRows;module.exports.mediaTimeline=mediaTimeline;
