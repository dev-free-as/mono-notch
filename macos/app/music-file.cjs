const {promisify}=require('node:util'),exec=promisify(require('node:child_process').execFile);
const script=`on run argv
 set wantedPID to item 1 of argv
 set wantedMarker to item 2 of argv
 set actionName to item 3 of argv
 tell application "Music"
  set matches to every file track of library playlist 1 whose persistent ID is wantedPID
  if (count of matches) is not 1 then error "Music에서 이 곡을 찾지 못했습니다."
  set t to item 1 of matches
  if comment of t is not wantedMarker then error "이 앱에서 추가한 곡만 보정할 수 있습니다."
  if player state is playing then
   set activePID to ""
   try
    set activePID to persistent ID of current track
   on error messageText number errorNumber
    if errorNumber is not -1728 then error messageText number errorNumber
   end try
   if activePID is wantedPID then error "재생 중인 곡은 재생을 멈춘 뒤 다시 보정해 주세요."
  end if
  if actionName is "refresh" then
   refresh t
   set matchingPlaylists to every user playlist whose name is "Mono Notch"
   if (count of matchingPlaylists) is 0 then
    set p to make new user playlist with properties {name:"Mono Notch"}
   else
    set p to item 1 of matchingPlaylists
   end if
   if (count of (every track of p whose persistent ID is wantedPID)) is 0 then duplicate t to p
  end if
  set targetLocation to location of t
 end tell
 return POSIX path of targetLocation
end run`;
async function request(job,action){if(!/^[A-F0-9]{16}$/i.test(job.persistentID||''))throw Error('Music 곡 식별자를 확인하지 못했습니다.');let stdout;try{({stdout}=await exec('/usr/bin/osascript',['-e',script,'--',job.persistentID,require('./media-source.cjs').marker(job.sourceId),action],{timeout:30000,maxBuffer:128000}))}catch(e){throw Error(e.stderr?.trim()||e.message)}return stdout.trim()}
module.exports={locate:job=>request(job,'locate'),refresh:job=>request(job,'refresh')};
