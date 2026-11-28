const {contextBridge,ipcRenderer}=require('electron');
// Minimal bridge for the local notch page only; no generic IPC.
const on=(channel,cb)=>{if(typeof cb==='function')ipcRenderer.on(channel,(_e,value)=>cb(value))};
contextBridge.exposeInMainWorld('monoNotch',Object.freeze({
 onState:cb=>on('mono-notch-state',cb),
 onConfig:cb=>on('mono-notch-config',cb),
 onHover:cb=>on('mono-notch-hover',cb),
 transport:action=>{if(['toggle','nexttrack','previoustrack'].includes(action))ipcRenderer.send('mono-notch-transport',action)},
 artworkFailed:id=>ipcRenderer.send('mono-notch-artwork-failed',typeof id==='string'?id.slice(0,200):''),
 seek:seconds=>{if(Number.isFinite(seconds)&&seconds>=0)ipcRenderer.send('mono-notch-seek',seconds)},
 openMain:()=>ipcRenderer.send('mono-notch-open'),
 region:r=>ipcRenderer.send('mono-notch-region',{x:+r.x,y:+r.y,width:+r.width,height:+r.height}),
 hover:inside=>ipcRenderer.send('mono-notch-hover',inside===true),
}));
