const {test}=require('node:test'),assert=require('node:assert/strict');const {parse,active,key}=require('../app/lyrics.cjs');
test('LRC multi stamps, decimal seconds and global offset',()=>{assert.deepEqual(parse('[offset:-500]\n[00:01.50][01:02.300]안녕\n[00:00.10]시작').rows,[{t:0,text:'시작'},{t:1,text:'안녕'},{t:61.8,text:'안녕'}])});
test('Plain lyrics never get invented timestamps',()=>{const p=parse('첫 번째 줄\n두 번째 줄');assert.equal(p.timed,false);assert.ok(p.rows.every(x=>!('t'in x)))});
test('No lyric before first timestamp; seeking selects proper line',()=>{const r=parse('[00:02]a\n[00:05]b').rows;assert.equal(active(r,0),-1);assert.equal(active(r,5),1);assert.equal(active(r,3),0)});
test('Different artists or albums have distinct file identities',()=>{assert.notEqual(key({title:'a',artist:'b',album:'c'}),key({title:'a',artist:'d',album:'c'}));assert.notEqual(key({title:'a',artist:'b',album:'c'}),key({title:'a',artist:'b',album:'d'}))});
