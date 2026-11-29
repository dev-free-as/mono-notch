const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{promisify}=require('node:util'),exec=promisify(require('node:child_process').execFile);
async function read(t,{library=false}={}){
 if(!/^[a-f0-9]{16}$/i.test(t.id||''))return null;
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'mono-art-')),file=path.join(dir,'art');
 const script=`tell application "Music"
 if not running then return
 ${library?`set candidates to (every track of library playlist 1 whose persistent ID is "${t.id}")
 if (count of candidates) is 0 then return
 set targetTrack to item 1 of candidates`:`if persistent ID of current track is not "${t.id}" then return
 set targetTrack to current track`}
 if (count of artworks of targetTrack) is 0 then return
 set picture to raw data of artwork 1 of targetTrack
end tell
set handle to open for access POSIX file "${file}" with write permission
try
 write picture to handle
 close access handle
on error
 try
 close access handle
 end try
end try`;
 try{await exec('/usr/bin/osascript',['-e',script],{timeout:5000});const st=await fs.stat(file);if(st.size>8*1024*1024)return null;const b=await fs.readFile(file);const mime=b[0]===0xff&&b[1]===0xd8?'image/jpeg':b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':null;return mime?{url:`data:${mime};base64,${b.toString('base64')}`,source:'Music'}:null}catch{return null}finally{await fs.rm(dir,{recursive:true,force:true})}
}
module.exports={read};
