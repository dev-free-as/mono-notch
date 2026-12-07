const {app,protocol,BrowserWindow,ipcMain,dialog,shell,Menu,Tray,nativeImage,nativeTheme,powerMonitor}=require('electron');
const path=require('node:path'),fs=require('node:fs'),{execFile}=require('node:child_process');
const {promisify}=require('node:util'),exec=promisify(execFile),lyrics=require('./lyrics.cjs'),providers=require('./providers.cjs');
const {resolveAuto}=require('./auto-lyrics.cjs');
const publicProfile=path.join(app.getPath('appData'),'Mono Notch Public');fs.mkdirSync(publicProfile,{recursive:true,mode:0o700});app.setPath('userData',publicProfile);
protocol.registerSchemesAsPrivileged([{scheme:'mono-audio',privileges:{standard:true,secure:true,stream:true,supportFetchAPI:true}}]);
const localAudio=new (require('./local-audio.cjs').LocalAudio)();
const lunori=require('./lunori.cjs');
const translations=require('./translations.cjs');let translationCache={},translationStatus='';
if(process.argv.includes('--verify')||process.argv.includes('--capture')){const profile=path.join(app.getPath('temp'),'mono-notch-ui-verification');fs.mkdirSync(profile,{recursive:true});app.setPath('userData',profile)}
let quitting=false,artworkService,remoteServer,remoteQueue,musicLibrary;
let library,installingTools=false,toolInstallMessage="",win,notch,tray,timer,busy=false,connected=false,track=null,lyricData={timed:false,rows:[]},source='',artwork=null,artworkLink=null,catalogStatus='연결 전',settings={notchLyrics:true,notchTranslation:true,notchHover:true,theme:'system'} ;
let lyricTask=Promise.resolve(),retryTimer;
let sampledAt=Date.now(),boundaryTimer,lyricController,lyricGeneration=0,lyricsStatus='재생 대기',providerCache={};
let lrclibSearchController,manualLrclibMap=new Map(),lrclibTrackKey='';
let lyricsDiagnostics=null,manualSearchController,manualSearchTrack='',manualSongMap=new Map();
const file=name=>path.join(app.getPath('userData'),name);
function save(){fs.writeFileSync(file('settings.json'),JSON.stringify(settings));}
async function jxa(code){const {stdout}=await exec('/usr/bin/osascript',['-l','JavaScript','-e',code],{timeout:4500,maxBuffer:2*1024*1024});return JSON.parse(stdout.trim()||'null')}
const snapshot=`const m=Application('Music');let out=null;if(m.running()){const state=m.playerState();if(state!=='stopped'){const t=m.currentTrack();let l='',filePath='';try{l=t.lyrics()}catch{};try{filePath=String(t.location())}catch{};out={title:t.name(),artist:t.artist(),album:t.album(),duration:t.duration(),volume:m.soundVolume(),position:m.playerPosition(),playing:state==='playing',id:t.persistentID(),trackNumber:t.trackNumber(),filePath,lyrics:l}}}JSON.stringify(out)`;
function trusted(e){return e.sender===win?.webContents&&e.senderFrame===win.webContents.mainFrame&&e.senderFrame.url===require('node:url').pathToFileURL(path.join(__dirname,'index.html')).href}
function position(){return track?Math.min(track.duration||86400,track.position+(track.playing?Math.min(2,Math.max(0,(Date.now()-sampledAt)/1000)):0)):0}
function emit(error=''){
 const pos=position();
 const i=lyricData.timed&&track?lyrics.active(lyricData.rows,pos):-1;
 const state={connected,track:track&&{...track,position:pos,lyrics:undefined,filePath:undefined},artworkTrackId:track&&(track.id||lyrics.key(track)),rows:lyricData.rows,timed:lyricData.timed,index:i,source,artwork,artworkLink,settings,catalogStatus,lyricsStatus,sentAt:Date.now(),remote:remoteServer?.status(),translationStatus,lyricsDiagnostics,error};
 win?.webContents.send('state',state);
 if(notch?.panel&&!track)notch.panel.webContents.send('mono-notch-state',null);
 if(track&&settings.notchLyrics){const s=require('./notch.cjs').sanitize({v:1,trackId:track.id||lyrics.key(track),title:track.title,artist:track.artist,playing:track.playing,position:pos,duration:track.duration,sentAt:Date.now(),artwork,timeline:lyricData.timed?lyricData.rows:[],synced:i>=0,lyrics:lyricData.timed?'timed':lyricData.rows.length?'plain':'none',line:i>=0?lyricData.rows[i].text:null,next:lyricData.rows[i+1]?.text,lineStart:lyricData.rows[i]?.t,lineEnd:lyricData.rows[i+1]?.t,words:lyricData.rows[i]?.words,translation:settings.notchTranslation?lyricData.rows[i]?.tr:null});notch?.setState(s)}
 clearTimeout(boundaryTimer);
 const next=lyricData.timed&&track?.playing?lyricData.rows[i+1]:null;
 if(next&&next.t>pos)boundaryTimer=setTimeout(()=>emit(),Math.max(20,Math.min(2500,(next.t-pos)*1000+5)));
}
function retireImported(id){for(const ext of ['json','txt']){const f=file(id+'.'+ext);if(fs.existsSync(f))fs.renameSync(f,f+'.previous-'+Date.now())}}
function cacheSave(){try{fs.writeFileSync(file('provider-cache.json'),JSON.stringify(providerCache))}catch{}}
function translationSave(){try{fs.writeFileSync(file('translation-cache.json'),JSON.stringify(translationCache))}catch{}}
function translationRows(rows,saved){return rows.map((r,i)=>r.tr||!saved[i]?.tr?r:{...r,tr:saved[i].tr})}
function applyLyrics(doc,label){lyricData=lyrics.mediaTimeline(doc);source=label||doc.source||'';translationStatus='';if(track){const cached=translationCache[lyrics.key(track)];if(cached?.revision===translations.revision(lyricData.rows))lyricData={...lyricData,rows:translationRows(lyricData.rows,cached.rows)};enrichTranslations(track)}emit()}
function enrichTranslations(){translationStatus=lyricData.rows.some(r=>r.tr)?'한국어 번역 연결됨':'번역 파일 가져오기 가능'}
async function resolveLyrics(t,{force=false,retry=1}={}){
 clearTimeout(retryTimer);
 lyricController?.abort();const controller=new AbortController();lyricController=controller;const generation=++lyricGeneration;const id=lyrics.key(t);
 const fresh=()=>generation===lyricGeneration&&track&&lyrics.key(track)===id&&!controller.signal.aborted;
 const jsonFile=file(id+'.json'),textFile=file(id+'.txt');const savedFile=fs.existsSync(jsonFile)?jsonFile:fs.existsSync(textFile)?textFile:null;
 if(savedFile){try{const doc=require('./lyric-import.cjs').parse(fs.readFileSync(savedFile,'utf8'),{json:savedFile.endsWith('.json'),duration:t.duration});lyricsStatus=doc.source||'직접 가져온 가사';applyLyrics(doc,doc.source||'가져온 가사');return}catch(e){emit(e.message)}}
 lyricData=lyrics.parse(t.lyrics||'');source=t.lyrics?'Music에 저장된 가사':'';
 const manual=providerCache[id];if(!force&&manual?.manual&&(!manual.timed||Math.abs((manual.matched?.duration||t.duration)-t.duration)<=3)){lyricsStatus=manual.source||(manual.timed?'직접 선택한 싱크 가사':'직접 선택한 일반 가사');applyLyrics(manual);return}
 if(library?.artworkFor(t)){lyricsStatus=lyricData.rows.length?'Music에 저장된 가사':'가사 파일을 가져오거나 검색에서 직접 선택하세요.';emit();return}
 const cached=providerCache[id];const fits=cached?.matcherVersion===4&&Math.abs((cached.matched?.duration||0)-t.duration)<=3;
 if(!force&&fits&&Date.now()-cached.cachedAt<(cached.provider==='kugou'?7:1)*86400000){lyricsStatus=cached.source;applyLyrics(cached);return}
 lyricsStatus='곡 정보 확인 · 가사 찾는 중';lyricsDiagnostics=null;emit();
 let fallbackShown=false;
 const doc=await resolveAuto(t,{signal:controller.signal,
  wordSearch:async(song,{signal})=>providers.kugou(await require('./artist-discovery.cjs').discover(song,{signal}),{signal,onProgress:progress=>{if(fresh()){lyricsStatus=fallbackShown?'줄 가사 표시 중 · KuGou 단어 가사 확인 중':progress.stage;emit()}},onDiagnostics:report=>{if(fresh()){lyricsDiagnostics=report;try{fs.writeFileSync(file('lyrics-search-report.json'),JSON.stringify(report,null,2))}catch{}}}}),
  lineSearch:async(song,{signal})=>providers.lrclib(await require('./artist-discovery.cjs').discover(song,{signal}),{signal}),
  onUpdate:data=>{if(fresh()){fallbackShown=data.provider!=='kugou';lyricsStatus=data.source;applyLyrics(data)}}});
 if(!fresh())return;
 if(doc){providerCache[id]={...doc,cachedAt:Date.now()};cacheSave();lyricsStatus=doc.provider==='kugou'?'KuGou · 단어 싱크':doc.source+' · KuGou 단어 가사는 찾지 못했어요';applyLyrics(doc)}
 else{lyricsStatus=({network_error:'KuGou 연결 실패 · 자동 재시도 예정',search_incomplete:'일부 검색 미완료 · 다시 확인 중',song_found_no_word_lyrics:'곡 인식됨 · 제공되는 가사를 찾지 못했어요',metadata_mismatch:'곡 후보를 찾았어요 · 직접 검색에서 확인해 주세요',metadata_missing:'곡 정보가 부족해요',not_found:'가사 검색 결과 없음'})[lyricsDiagnostics?.outcome]||'사용 가능한 가사를 찾지 못했어요';emit();if(retry>0&&['network_error','search_incomplete'].includes(lyricsDiagnostics?.outcome))retryTimer=setTimeout(()=>{if(fresh())lyricTask=resolveLyrics(track,{force:true,retry:retry-1})},5000)}

}

async function resolveArtwork(t){
 if(t.player==='local')return null;
 if(t.player==='lunori'){const image=lunori.artwork(t);if(image)return image;const previous=artworkService?.cached(t);return previous||require('./artwork.cjs').lookup(t,{covers:coverCatalog})}
 const imported=library?.artworkFor(t);
 if(imported&&['custom','none'].includes(imported.meta.artworkChoice))return {url:library.artworkURL(imported),source:'보관함'};
 const system=await require('./system-artwork.cjs').read(t);if(system)return system;
 const cached=artworkService?.cached(t);if(cached?.url)return {...cached,refreshAfter:20000};
 const fallback=await require('./music-artwork.cjs').read(t)||(imported?{url:library.artworkURL(imported),source:'보관함'}:null)||await require('./artwork.cjs').lookup(t);
 return fallback?{...fallback,refreshAfter:20000}:null;
}
async function catalog(t,{force=false}={}){
 if(!artworkService)return;const id=require('./artwork-cache.cjs').key(t),cached=artworkService.cached(t);
 if(track&&require('./artwork-cache.cjs').key(track)===id&&cached){artwork=cached.url;artworkLink=cached.link||null;catalogStatus=cached.suppressed?'표지 없음':cached.source;emit()}
 const result=await artworkService.lookup(t,{force});
 if(!track||require('./artwork-cache.cjs').key(track)!==id||quitting)return;
 if(result){artwork=result.url;artworkLink=result.link||null;catalogStatus=result.suppressed?'표지 없음':result.source}else catalogStatus='표지 자동 연결 중';emit();
}
function artworkFailed(id){if(!track||id!==(track.id||lyrics.key(track)))return;if(artworkService?.invalidate(track)){artwork=null;artworkLink=null;emit();catalog(track,{force:true})}}
async function poll(){if(busy)return;busy=true;try{
 const readings=localAudio.current?[]:await Promise.allSettled([jxa(snapshot),lunori.read()]);const music=readings[0]?.status==='fulfilled'?readings[0].value:null,local=readings[1]?.status==='fulfilled'?readings[1].value:null;const next=localAudio.current?{...localAudio.current.track}:lunori.choose(music,local);connected=!!localAudio.current||readings.some(r=>r.status==='fulfilled');const changed=JSON.stringify(next&&[next.id,next.title,next.artist,next.album,Math.round(next.duration*1000)])!==JSON.stringify(track&&[track.id,track.title,track.artist,track.album,Math.round(track.duration*1000)]);track=next;sampledAt=Date.now();
 if(changed){lrclibSearchController?.abort();manualLrclibMap.clear();lrclibTrackKey='';manualSearchController?.abort();manualSongMap.clear();manualSearchTrack='';lyricsDiagnostics=null;translationStatus='';artwork=null;artworkLink=null;lyricData={timed:false,rows:[]};source='';if(track){if(track.player!=='local'||track.duration>0)lyricTask=resolveLyrics(track);else lyricsStatus='음원 불러오는 중';catalog(track,{force:true})}else{lyricController?.abort();lyricGeneration++;lyricsStatus='재생 대기';notch?.setState(null)}}emit();if(['local','lunori'].includes(next?.player)&&remoteQueue)remoteQueue.previous=null;if(remoteQueue&&!['local','lunori'].includes(next?.player))remoteQueue.observe(next).then(()=>emit()).catch(()=>emit());
 }catch(e){connected=false;emit()}finally{busy=false;if(track&&artworkService?.due(track))catalog(track)}}
async function startMusicConnection(){if(!timer)timer=setInterval(poll,1500);await poll()}
async function seekTo(seconds){if(!track||typeof seconds!=='number'||!Number.isFinite(seconds))return;const value=Math.max(0,Math.min(track.duration||86400,seconds));if(track.player==='local'){win.webContents.send('local-audio-command',{token:localAudio.current?.token,action:'seek',value});return}if(track.player==='lunori'){try{await lunori.command('seek',value);await poll()}catch(e){emit(e.message)}return}try{await jxa(`const m=Application('Music');if(m.running())m.playerPosition=${value};JSON.stringify(true)`);await poll()}catch{emit('재생 위치를 변경하지 못했습니다.')}}
async function transport(action){if(track?.player==='local'){if(action==='toggle')win.webContents.send('local-audio-command',{token:localAudio.current?.token,action});else if(action==='previoustrack')await seekTo(0);return}if(track?.player==='lunori'){try{await lunori.command(action);await poll()}catch(e){emit(e.message)}return}if(action==='nexttrack'&&remoteQueue?.items.length){await remoteQueue.next();await poll();return}if(!connected||!['toggle','nexttrack','previoustrack'].includes(action))return;const method={toggle:'playpause',nexttrack:'nextTrack',previoustrack:'previousTrack'}[action];try{await jxa(`const m=Application('Music');if(m.running())m.${method}();JSON.stringify(true)`);await poll()}catch{emit('Music 재생 제어를 실행하지 못했습니다.')}}
app.whenReady().then(()=>{
 protocol.handle('mono-audio',request=>localAudio.response(request));
 try{settings={...settings,...JSON.parse(fs.readFileSync(file('settings.json'),'utf8'))}}catch{}
 try{translationCache=JSON.parse(fs.readFileSync(file('translation-cache.json'),'utf8'))}catch{}
 try{providerCache=JSON.parse(fs.readFileSync(file('provider-cache.json'),'utf8'))}catch{}
 library=new (require('./library.cjs').Library)({dir:app.getPath('userData'),onChange:state=>{if(win&&!win.isDestroyed())win.webContents.send('library-state',{...state,defaults:settings.libraryDefaults||{}})}});
 if(!process.argv.includes('--verify')&&!process.argv.includes('--capture'))library.work();
 artworkService=new (require('./artwork-cache.cjs').ArtworkCache)({dir:path.join(app.getPath('userData'),'artwork-cache'),resolve:resolveArtwork});
 musicLibrary=new (require('./remote-library.cjs').MusicLibrary)({cacheDir:file('library-artwork')});
 const remoteMusic=require('./remote-music.cjs');let savedQueue=[];try{savedQueue=JSON.parse(fs.readFileSync(file('remote-queue.json'),'utf8'))}catch{}
 remoteQueue=new (require('./remote-queue.cjs').RemoteQueue)({initial:savedQueue,persist:items=>fs.writeFileSync(file('remote-queue.json'),JSON.stringify(items)),play:async id=>{await remoteMusic.play(id);await poll()}});
 remoteServer=new (require('./remote-server.cjs').RemoteServer)({dir:file('remote'),library:musicLibrary,imports:library,onChange:()=>emit(),search:remoteMusic.search,snapshot:revision=>{const safe=track&&{id:track.id,title:track.title,artist:track.artist,album:track.album,duration:track.duration,position:position(),playing:track.playing};const lyricRevision=translations.revision(lyricData.rows)+require('node:crypto').createHash('sha256').update(JSON.stringify(lyricData.rows)).digest('hex').slice(0,12);return {connected,macName:require('node:os').hostname(),track:safe,queue:remoteQueue.snapshot(),volume:track?.volume??50,lyricRevision,rows:revision===lyricRevision?undefined:lyricData.rows,index:lyricData.timed?lyrics.active(lyricData.rows,position()):-1,timed:lyricData.timed,artworkRevision:artwork?require('node:crypto').createHash('sha256').update(artwork).digest('hex').slice(0,20):'',sentAt:Date.now()}},artwork:()=>{const match=artwork?.match(/^data:image\/(jpeg|png);base64,(.+)$/);return match?{type:'image/'+match[1],data:Buffer.from(match[2],'base64')}:null},action:async(action,value)=>{if(action==='importTracks')return library.enqueueMany({...settings.libraryDefaults,...value});if(action==='transport'){if(!['toggle','nexttrack','previoustrack'].includes(value))throw Error('잘못된 재생 요청');await transport(value)}else if(action==='seek'){if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>(track?.duration||0))throw Error('재생 위치를 확인하세요.');await seekTo(value)}else if(action==='volume'){if(track?.player==='local'){if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>100)throw Error('음량을 확인하세요.');win.webContents.send('local-audio-command',{token:localAudio.current?.token,action:'volume',value});return true}if(track?.player==='lunori')throw Error('음량은 Lunori에서 조절해 주세요.');await remoteMusic.volume(value);await poll()}else if(action==='playCollection'||action==='queueCollection'){const collection=await musicLibrary.collection(value?.kind,value?.id);const songs=collection.tracks;if(!songs.length)throw Error('재생할 곡이 없어요.');if(songs.length+(action==='queueCollection'?remoteQueue.items.length:0)>200)throw Error('대기열은 200곡까지 추가할 수 있어요.');if(action==='playCollection'){remoteQueue.previous=null;await remoteMusic.play(songs[0].id);remoteQueue.clear();for(const song of songs.slice(1))remoteQueue.add(song)}else for(const song of songs)remoteQueue.add(song);await poll();emit()}else if(action==='queueAdd'){const song=await remoteMusic.get(value?.id);remoteQueue.add(song,{next:value.next===true});emit()}else if(action==='queueRemove'){remoteQueue.remove(value);emit()}else if(action==='queueMove'){remoteQueue.move(value?.id,value?.before);emit()}else if(action==='queueStart'){await remoteQueue.next();await poll()}else if(action==='queueClear'){remoteQueue.clear();emit()}else if(action==='playNow'){remoteQueue.previous=null;await remoteMusic.play(value);await poll()}else throw Error('지원하지 않는 요청입니다.');return true}});
 if(settings.remoteEnabled&&!process.argv.includes('--verify')&&!process.argv.includes('--capture'))remoteServer.start().catch(()=>{emit('아이폰 원격 연결을 열지 못했습니다.')});
 nativeTheme.themeSource=['light','dark'].includes(settings.theme)?settings.theme:'system';
 win=new BrowserWindow({width:1240,height:930,minWidth:1000,minHeight:720,title:'Mono Notch',titleBarStyle:'hidden',trafficLightPosition:{x:20,y:18},backgroundColor:nativeTheme.shouldUseDarkColors?'#111111':'#ffffff',webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
 nativeTheme.on('updated',()=>{if(!win.isDestroyed())win.setBackgroundColor(nativeTheme.shouldUseDarkColors?'#111111':'#ffffff')});
 win.on('close',event=>{if(!quitting){event.preventDefault();win.hide()}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
 notch=require('./notch.cjs').install({win,prefs:settings,transport,artworkFailed,seek:seekTo,show:()=>{win.show();win.focus()},internal:()=>false});
 const trayImage=nativeImage.createFromPath(path.join(__dirname,'trayTemplate.png'));trayImage.setTemplateImage(true);tray=new Tray(trayImage);tray.setToolTip('Mono Notch · 클릭해서 가사 열기');
 tray.on('click',()=>{if(!track||!settings.notchLyrics||!notch.toggleExpanded()){win.show();win.focus()}});
 tray.on('right-click',()=>tray.popUpContextMenu(Menu.buildFromTemplate([{label:'대시보드 열기',click:()=>{win.show();win.focus()}},{label:'노치 자동 펼침',type:'checkbox',checked:settings.notchHover!==false,click:item=>{settings.notchHover=item.checked;save();notch.refresh();emit()}},{type:'separator'},{role:'quit',label:'Mono Notch 종료'}])));
 win.on('enter-full-screen',()=>notch.setSuppressed(true));win.on('leave-full-screen',()=>notch.setSuppressed(false));
 powerMonitor.on('resume',()=>{if(timer){poll();if(track)catalog(track,{force:true})}});
 win.loadFile(path.join(__dirname,'index.html'));win.webContents.on('did-finish-load',()=>{emit();if(process.argv.includes('--verify'))require('./verify.cjs')({win,notch,app,emit,settings,library});if(process.argv.includes('--verify-current'))verifyCurrent();else if(!process.argv.includes('--verify')&&!process.argv.includes('--capture'))startMusicConnection()});
 Menu.setApplicationMenu(Menu.buildFromTemplate([{label:'Mono Notch',submenu:[{role:'about'},{role:'hide'},{role:'quit'}]},{role:'editMenu'},{role:'windowMenu'}]));
 ipcMain.handle('action',async(e,action,value)=>{if(!trusted(e))return;
 if(action==='remoteEnable'){settings.remoteEnabled=value===true;save();try{settings.remoteEnabled?await remoteServer.start():await remoteServer.stop()}catch{emit('원격 연결을 열지 못했습니다. 다른 앱이 연결 포트를 사용 중인지 확인하세요.')}emit();return}
 if(action==='remoteRenew'){remoteServer.renew();emit();return}
 if(action==='remoteRevoke'){remoteServer.revoke();emit();return}
 if(action==='musicLibrary'){try{return {ok:true,...await musicLibrary.overview(value===true)}}catch(e){return {ok:false,error:e.message}}}
 if(action==='musicCollection'){try{return {ok:true,...await musicLibrary.collection(value?.kind,value?.id)}}catch(e){return {ok:false,error:e.message}}}
 if(action==='musicArtwork'){try{const image=await musicLibrary.artwork(value);return image?'data:'+image.type+';base64,'+image.data.toString('base64'):null}catch{return null}}
 if(action==='musicPlay'){await remoteMusic.play(value);await poll();return}
 if(action==='musicQueue'){remoteQueue.add(await remoteMusic.get(value));emit();return}
 if(action==='openLocal'){
 const result=await dialog.showOpenDialog(win,{title:'음원과 JSON 가사 선택',properties:['openFile','multiSelections'],filters:[{name:'음원 · JSON 가사',extensions:['mp3','m4a','wav','json']}]});if(result.canceled)return {ok:false};const previousLocal=localAudio.current;
 try{const files=result.filePaths,media=files.filter(f=>['.mp3','.m4a','.wav'].includes(path.extname(f).toLowerCase())),texts=files.filter(f=>path.extname(f).toLowerCase()==='.json');if(media.length!==1||texts.length>1)throw Error('음원 1개와 JSON 가사 최대 1개를 선택하세요.');let doc;if(texts.length){if(fs.statSync(texts[0]).size>1024*1024)throw Error('1MB 이하 가사 파일을 선택하세요.');doc=require('./lyric-import.cjs').parse(fs.readFileSync(texts[0],'utf8'),{json:true});if(!doc.rows.length)throw Error('가사 본문이 없어요.');}const opened=localAudio.open(media[0]);if(doc){const target=file(lyrics.key(localAudio.current.track)+'.json');if(fs.existsSync(target))fs.copyFileSync(target,target+'.previous');fs.writeFileSync(target,JSON.stringify(doc));}await poll();return {ok:true,...opened}}catch(e){localAudio.current=previousLocal;return {ok:false,error:e.message}}
 }
 if(action==='localState'){if(localAudio.update(value)){await poll()}return}
 if(action==='closeLocal'){localAudio.current=null;await poll();return}
 if(action==='getState'){emit();return}
 if(action==='seek'){await seekTo(value);return}
 if(action==='artworkFailed'){artworkFailed(value);return}
 if(action==='libraryGet')return {...library.snapshot(),defaults:settings.libraryDefaults||{},installingTools,toolInstallMessage};
 if(action==='searchAlbumArtwork'){try{return {ok:true,results:await library.searchCovers(value)}}catch(e){return {ok:false,error:e.message}}}
 if(action==='chooseAlbumArtwork'){try{return {ok:true,...await library.chooseCover(value)}}catch(e){return {ok:false,error:e.message}}}
 if(action==='libraryRepair'){try{return {ok:library.repair(value)}}catch(e){return {ok:false,error:e.message}}}
 if(action==='libraryRepairAll'){const jobs=library.jobs.filter(j=>j.status==='complete'&&(!j.normalized||j.meta.album!=='Mono Notch'||j.meta.albumArtist!=='Mono Notch'));for(const j of jobs)library.repair(j.id);return {ok:true,count:jobs.length}}
 if(action==='youtubeSearch'){try{return {ok:true,results:await library.search(value),preview:library.lastPreview}}catch(e){return {ok:false,error:e.message}}}
 if(action==='youtubeDetails'){try{return {ok:true,song:await library.details(value)}}catch(e){return {ok:false,error:e.message}}}
 if(action==='libraryPlaylists'){try{return {ok:true,names:await require('./library.cjs').playlists()}}catch{return {ok:false,error:'Music 플레이리스트를 읽지 못했습니다.'}}}
 if(action==='libraryChooseArtwork'){const result=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'표지',extensions:['jpg','jpeg','png']}]});if(result.canceled)return {ok:false,cancelled:true};try{return {ok:true,...library.addArtwork(result.filePaths[0])}}catch(e){return {ok:false,error:e.message}}}
 if(action==='libraryEnqueue'){try{const id=library.enqueue(value);if(value.remember){const m=require('./library.cjs').metadata(value);settings.libraryDefaults={playlist:m.playlist,album:m.album,albumArtist:m.albumArtist,genre:m.genre,format:m.format,cover:m.cover};save()}return {ok:true,id}}catch(e){return {ok:false,error:e.message}}}
 if(action==='libraryEnqueueMany'){try{return {ok:true,...library.enqueueMany({...settings.libraryDefaults,...value})}}catch(e){return {ok:false,error:e.message}}}
 if(action==='libraryCancel')return {ok:library.cancel(value)};
 if(action==='libraryRetry'){try{return {ok:library.retry(value)}}catch(e){return {ok:false,error:e.message}}}
 if(action==='libraryOpenVideo'){const song=library.songs.get(value)||library.jobs.find(j=>j.sourceId===value)?.song;if(song)await shell.openExternal(require('./media-source.cjs').url(song.id,song.url));return}
 if(action==='libraryShowFile'){const job=library.jobs.find(j=>j.id===value&&j.status==='complete');if(job)shell.showItemInFolder(path.join(app.getPath('userData'),'music',job.id,'track.'+job.meta.format));return}
 if(action==='libraryPlay'){const job=library.jobs.find(j=>j.id===value&&j.status==='complete');if(job&&/^[A-F0-9]{16}$/i.test(job.persistentID)){try{await jxa(`const m=Application('Music');const tracks=m.libraryPlaylists[0].fileTracks.whose({persistentID:'${job.persistentID}'});if(tracks().length)m.play(tracks[0]);JSON.stringify(true)`);await poll();return {ok:true}}catch{return {ok:false,error:'Music에서 곡을 재생하지 못했습니다.'}}}return {ok:false}}
 if(action==='libraryInstallTools'){if(installingTools)return {ok:false,error:'설치 중입니다.'};const brew=['/opt/homebrew/bin/brew','/usr/local/bin/brew'].find(x=>fs.existsSync(x));if(!brew)return {ok:false,error:'Homebrew를 먼저 설치해 주세요.'};installingTools=true;toolInstallMessage='도구 설치 중';win.webContents.send('library-state',{...library.snapshot(),installingTools,toolInstallMessage});require('./library.cjs').run(brew,['install','yt-dlp','ffmpeg'],{timeout:1200000,maxOutput:4000000}).then(()=>toolInstallMessage='설치 완료',()=>toolInstallMessage='설치 실패 · 다시 시도해 주세요.').finally(()=>{installingTools=false;if(!win.isDestroyed())win.webContents.send('library-state',{...library.snapshot(),installingTools,toolInstallMessage})});return {ok:true}}
 if(action==='searchLrclib'&&track){const query=typeof value==='string'?value.trim():'';if(!query||query.length>200)return {ok:false,error:'검색어는 1~200자로 입력하세요.'};lrclibSearchController?.abort();const c=new AbortController();lrclibSearchController=c;const identity=lyrics.key(track),captured={...track};try{const enriched=await require('./artist-discovery.cjs').discover(captured,{signal:c.signal});const results=await require('./lrclib-search.cjs').search(query,{track:enriched,signal:c.signal});if(c.signal.aborted||!track||lyrics.key(track)!==identity)return {ok:false,error:'재생 곡이 바뀌었습니다. 다시 검색하세요.'};manualLrclibMap=new Map(results.map(x=>[x.id,x]));lrclibTrackKey=identity;return {ok:true,results:results.map(({doc,...song})=>({...song,difference:Math.abs(song.duration-captured.duration),reason:providers.rejection(song.artist,song.title,song.duration,enriched)}))}}catch(e){return {ok:false,error:e.message}}}
 if(action==='chooseLrclib'&&track){const identity=lyrics.key(track),song=manualLrclibMap.get(String(value));if(!song||lrclibTrackKey!==identity)return {ok:false,error:'현재 곡으로 다시 검색하세요.'};if(Math.abs(song.duration-track.duration)>3)return {ok:false,error:'현재 곡과 길이가 달라 싱크 가사를 적용할 수 없어요.'};if(providers.rejection(song.artist,song.title,song.duration,track)==='version')return {ok:false,error:'다른 녹음 버전의 싱크는 적용할 수 없어요.'};lyricController?.abort();lyricGeneration++;clearTimeout(retryTimer);retireImported(identity);providerCache[identity]={...song.doc,cachedAt:Date.now()};cacheSave();lyricsStatus=song.doc.source;applyLyrics(song.doc);return {ok:true,timed:true}}
 if(action==='searchKugou'&&track){
  const query=typeof value==='string'?value.trim():'';if(!query||query.length>200)return {ok:false,error:'검색어는 1~200자로 입력하세요.'};
  manualSearchController?.abort();const controller=new AbortController();manualSearchController=controller;const identity=lyrics.key(track),captured={...track};
  try{const enriched=await require('./artist-discovery.cjs').discover(captured,{signal:controller.signal});const songs=await providers.findKugouSongs(query,{signal:controller.signal,track:enriched});if(controller.signal.aborted||!track||lyrics.key(track)!==identity)return {ok:false,error:'재생 곡이 바뀌었습니다. 다시 검색하세요.'};manualSearchTrack=identity;manualSongMap=new Map(songs.map(x=>[x.hash,x]));return {ok:true,results:songs.map(x=>({...x,difference:Math.abs(x.duration-captured.duration),reason:providers.rejection(x.artist,x.title,x.duration,captured)}))}}
  catch{return {ok:false,error:'KuGou 검색에 연결하지 못했습니다. 다시 시도해 주세요.'}}
 }
 else if(action==='chooseKugou'&&track){
  const identity=lyrics.key(track),song=manualSongMap.get(value);if(!song||manualSearchTrack!==identity)return {ok:false,error:'현재 곡으로 다시 검색해 주세요.'};
  lyricController?.abort();const controller=new AbortController();lyricController=controller;const generation=++lyricGeneration,captured={...track};lyricsStatus='선택한 곡의 단어 가사 확인 중';emit();
  try{const doc=await providers.chooseKugouSong(song,captured,{signal:controller.signal});if(generation!==lyricGeneration||!track||lyrics.key(track)!==identity)return {ok:false,error:'재생 곡이 바뀌어 적용하지 않았습니다.'};if(!doc){lyricsStatus='선택한 곡에 단어 가사가 없어요';emit();return {ok:false,error:'곡은 있지만 내려받을 수 있는 단어 가사가 없습니다.'}}retireImported(identity);providerCache[identity]={...doc,cachedAt:Date.now()};cacheSave();lyricsStatus=doc.timed?'KuGou · 직접 선택한 단어 가사':'길이가 다른 녹음 · 일반 가사로 표시';applyLyrics(doc);return {ok:true}}
  catch{if(generation===lyricGeneration){lyricsStatus='가사 조회 실패 · 다시 시도 가능';emit()}return {ok:false,error:'가사를 가져오지 못했습니다. 다시 시도해 주세요.'}}
 }
 else if(action==='refreshLyrics'&&track){lyricTask=resolveLyrics(track,{force:true});await lyricTask}
 else if(action==='theme'&&['system','light','dark'].includes(value)){settings.theme=value;nativeTheme.themeSource=value;save();emit()}
 else if(action==='openStore'&&artworkLink)await shell.openExternal(artworkLink);
 else if(action==='hover'){settings.notchHover=value===true;save();notch.refresh();emit()}
 else if(action==='importTranslation'){
  if(!track||!lyricData.rows.length){emit('먼저 가사가 있는 곡을 재생하세요.');return}const id=lyrics.key(track),revision=translations.revision(lyricData.rows);const result=await dialog.showOpenDialog(win,{title:'한국어 번역 가져오기',properties:['openFile'],filters:[{name:'번역 가사',extensions:['lrc','txt']}]});if(result.canceled||!track||lyrics.key(track)!==id||translations.revision(lyricData.rows)!==revision)return;try{const f=result.filePaths[0];if(fs.statSync(f).size>1024*1024)throw Error('1MB 이하 번역 파일을 선택하세요.');const rows=translations.imported(lyricData.rows,fs.readFileSync(f,'utf8'));translationCache[id]={revision,rows:rows.map(r=>({text:r.text,tr:r.tr||''})),source:'import',cachedAt:Date.now()};translationSave();lyricData={...lyricData,rows};settings.notchTranslation=true;save();translationStatus='가져온 한국어 번역';emit()}catch(e){emit(e.message)}
 }
 else if(action==='translation'){settings.notchTranslation=value===true;save();notch.refresh();emit()}
 else if(action==='connect'){await startMusicConnection()}
 else if(action==='transport')await transport(value);
 else if(action==='openMusic'){if(track?.player==='local'){shell.showItemInFolder(localAudio.current.file);return}if(track?.player==='lunori')await exec('/usr/bin/open',['-b',lunori.BUNDLE]);else await shell.openExternal('music://')}
 else if(action==='notch'){settings.notchLyrics=value===true;save();notch.refresh();if(!value)notch.setState(null);emit()}
 else if(action==='import'&&track){const identity=lyrics.key(track),duration=track.duration;const result=await dialog.showOpenDialog(win,{title:'가사 가져오기',properties:['openFile'],filters:[{name:'가사 (LRC · TXT · JSON)',extensions:['lrc','txt','json']}]});if(result.canceled)return;if(!track||lyrics.key(track)!==identity)return;try{const f=result.filePaths[0];if(fs.statSync(f).size>1024*1024)throw Error('1MB 이하 가사 파일을 선택하세요.');const text=fs.readFileSync(f,'utf8');const doc=require('./lyric-import.cjs').parse(text,{json:path.extname(f).toLowerCase()==='.json',duration});if(!doc.rows.length)throw Error('가사 본문이 없어요.');const target=file(identity+'.json');if(fs.existsSync(target))fs.copyFileSync(target,target+'.previous');fs.writeFileSync(target,JSON.stringify(doc));lyricController?.abort();lyricGeneration++;clearTimeout(retryTimer);lyricsStatus=doc.source||'직접 가져온 가사';applyLyrics(doc,doc.source||'가져온 가사')}catch(e){emit(e.message)}}
 });
 if(process.argv.includes('--capture')){setTimeout(async()=>{fs.writeFileSync(path.join(__dirname,'..','dashboard.png'),(await win.webContents.capturePage()).toPNG());app.quit()},1800)}
 });
async function verifyCurrent(){
 const target=process.argv.find(x=>x.startsWith('--report='))?.slice(9);
 try{const snapshotFile=process.argv.find(x=>x.startsWith('--snapshot='))?.slice(11);connected=true;if(snapshotFile&&path.isAbsolute(snapshotFile)){track={...JSON.parse(fs.readFileSync(snapshotFile,'utf8')),playing:false,position:10};sampledAt=Date.now();lyricTask=resolveLyrics(track,{force:true})}else await poll();const first=track&&{title:track.title,artist:track.artist,album:track.album,duration:track.duration};await lyricTask;if(!snapshotFile)await poll();if(notch.panel?.webContents.isLoading())await new Promise(r=>notch.panel.webContents.once('did-finish-load',r));await new Promise(r=>setTimeout(r,150));const ui=await win.webContents.executeJavaScript(`({title:document.querySelector('#track-title').textContent,lines:document.querySelectorAll('[data-line]').length,activeLines:document.querySelectorAll('.lyric-line.active').length,mode:document.querySelector('#lyric-mode').textContent,source:document.querySelector('#lyric-source').textContent})`);const captionShown=notch.panel?await notch.panel.webContents.executeJavaScript(`document.body.classList.contains('has-compact-lyric')`):false;const report={captionShown,appVersion:app.getVersion(),track:first,currentTrack:track&&{title:track.title,artist:track.artist},source,timed:lyricData.timed,lines:lyricData.rows.length,words:lyricData.rows.reduce((n,x)=>n+(x.words?.length||0),0),status:lyricsStatus,diagnostics:lyricsDiagnostics,ui,scope:snapshotFile?'Recorded Music metadata replay → live provider queries → cache → native dashboard and caption. Replay position is synthetic; real playback was not changed.':'Real Music snapshot → provider queries → cache → native dashboard; playback was not changed and listening/sync was not verified.'};if(target&&path.isAbsolute(target))fs.writeFileSync(target,JSON.stringify(report,null,2));console.log(JSON.stringify(report));app.quit()}catch(e){console.error(e.message);app.exit(1)}
}
app.on('activate',()=>{if(win&&!win.isDestroyed()){win.show();win.focus()}});
app.on('window-all-closed',()=>app.quit());app.on('before-quit',()=>{quitting=true;remoteServer?.stop();library?.stop();clearInterval(timer);clearTimeout(retryTimer);clearTimeout(boundaryTimer);lyricController?.abort();manualSearchController?.abort();lrclibSearchController?.abort();tray?.destroy();notch?.destroy()});
