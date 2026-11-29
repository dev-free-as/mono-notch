'use strict';
const {execFile}=require('node:child_process'),{promisify}=require('node:util');const exec=promisify(execFile);
const pid=id=>{if(typeof id!=='string'||!/^[A-F0-9]{16}$/i.test(id))throw Error('올바르지 않은 곡입니다.');return id};
async function jxa(code){const {stdout}=await exec('/usr/bin/osascript',['-l','JavaScript','-e',code],{timeout:20000,maxBuffer:20000000});return JSON.parse(stdout.trim()||'null')}
const serialize=`function row(t){return {id:t.persistentID(),title:t.name(),artist:t.artist(),album:t.album(),duration:t.duration()}}`;
async function search(query){if(typeof query!=='string'||query.length>150)throw Error('검색어를 확인하세요.');const q=query.trim();return jxa(`const m=Application('Music');${serialize};let out=[];if(m.running()){const found=${q?`m.search(m.libraryPlaylists[0],{for:${JSON.stringify(q)},only:'all'})`:`m.libraryPlaylists[0].tracks()`};out=found.slice(0,80).map(row)}JSON.stringify(out)`)}
async function get(id){return jxa(`const m=Application('Music');${serialize};const t=m.libraryPlaylists[0].tracks.whose({persistentID:${JSON.stringify(pid(id))}})();if(!t.length)throw Error('Music 보관함에서 곡을 찾지 못했어요.');JSON.stringify(row(t[0]))`)}
async function play(id){return jxa(`const m=Application('Music');const t=m.libraryPlaylists[0].tracks.whose({persistentID:${JSON.stringify(pid(id))}})();if(!t.length)throw Error('보관함에서 곡을 찾지 못했어요.');m.play(t[0],{once:true});JSON.stringify(true)`)}
async function volume(value){if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>100)throw Error('음량은 0~100으로 설정하세요.');await jxa(`const m=Application('Music');m.soundVolume=${Math.round(value)};JSON.stringify(true)`)}
module.exports={search,get,play,volume,pid,jxa};
