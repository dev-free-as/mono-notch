on run argv
 set audioPath to item 1 of argv
 set audioFile to (POSIX file audioPath) as alias
 set marker to item 2 of argv
 set listName to item 3 of argv
 set titleText to item 4 of argv
 set artistText to item 5 of argv
 set albumText to item 6 of argv
 set albumArtistText to item 7 of argv
 set genreText to item 8 of argv
 set yearValue to (item 9 of argv) as integer
 set trackValue to (item 10 of argv) as integer
 tell application "Music"
  set existingTracks to (every file track of library playlist 1 whose comment is marker)
  if (count of existingTracks) > 0 then
   set targetTrack to item 1 of existingTracks
  else
   set addedTracks to add audioFile to library playlist 1
   if class of addedTracks is list then
    set targetTrack to item 1 of addedTracks
   else
    set targetTrack to addedTracks
   end if
  end if
  if comment of targetTrack is not marker then error "곡 원본 정보를 확인하지 못했습니다."
  if name of targetTrack is not titleText then error "곡명을 확인하지 못했습니다."
  if artist of targetTrack is not artistText then error "가수를 확인하지 못했습니다."
  if listName is not "" then
   set matchingPlaylists to (every user playlist whose name is listName)
   if (count of matchingPlaylists) is 0 then
    set dest to make new user playlist with properties {name:listName}
   else
    set dest to item 1 of matchingPlaylists
   end if
   set trackPID to persistent ID of targetTrack
   if (count of (every track of dest whose persistent ID is trackPID)) is 0 then duplicate targetTrack to dest
  end if
  return persistent ID of targetTrack
 end tell
end run
