'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const notch = require('./notch.cjs');

test('sanitize validates and cleans lyric payload', () => {
 const now = 1700000000000;
 assert.equal(notch.sanitize(null), null);
 assert.equal(notch.sanitize({}), null);
 assert.equal(notch.sanitize({ v: 2, trackId: 'a', title: 't' }), null);

 const clean = notch.sanitize({
  v: 1,
  trackId: 'track123',
  title: '  Youth (DAY)  ',
  artist: 'OOHYO',
  artwork: 'https://music.freeas.dev/art.jpg',
  playing: true,
  synced: true,
  line: 'Now playing youth',
  next: 'Next line',
  translation: '청춘',
  lineStart: 10.5,
  lineEnd: 15.2,
  position: 12.0,
  duration: 184.0,
  sentAt: now,
 }, now);

 assert.deepEqual(clean, {
  status: 'playing',
  lyrics: 'timed',
  words: null,
  rate: 1,
  v: 1,
  trackId: 'track123',
  title: 'Youth (DAY)',
  artist: 'OOHYO',
  artwork: 'https://music.freeas.dev/art.jpg',
  playing: true,
  synced: true,
  line: 'Now playing youth',
  next: 'Next line',
  translation: '청춘',
  lineStart: 10.5,
  lineEnd: 15.2,
  position: 12.0,
  duration: 184.0,
  sentAt: now,
 });
});

test('sanitize rejects unsafe artwork and clamps text', () => {
 const clean = notch.sanitize({
  v: 1,
  trackId: 't1',
  title: 'T',
  artwork: 'javascript:alert(1)',
  lineStart: 20,
  lineEnd: 10,
  position: -5,
  duration: -10,
 });
 assert.equal(clean.artwork, null);
 assert.equal(clean.lineEnd, null);
 assert.equal(clean.position, 0);
 assert.equal(clean.duration, 0);
});

test('layout computes notch dimensions on macOS', () => {
 const display = {
  internal: true,
  bounds: { x: 0, y: 0, width: 1512, height: 982 },
  workArea: { x: 0, y: 32, width: 1512, height: 950 },
 };
 const res = notch.layout(display, 'darwin');
 assert.ok(res);
 assert.equal(res.notch, true);
 assert.equal(res.menuBar, 32);
 assert.equal(res.notchHeight, 31);
 assert.equal(Math.round(res.notchWidth), Math.round(31 * notch.NOTCH_RATIO));
});

test('layout returns null on non-darwin platforms', () => {
 const display = {
  internal: true,
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  workArea: { x: 0, y: 40, width: 1920, height: 1040 },
 };
 assert.equal(notch.layout(display, 'win32'), null);
 assert.equal(notch.layout(display, 'linux'), null);
});

test('hit testing works correctly', () => {
 const winBounds = { x: 100, y: 0, width: 560, height: 300 };
 const area = { x: 180, y: 0, width: 200, height: 32 };
 // point inside: screen x=300 (win relative 200), screen y=10 (win relative 10)
 assert.equal(notch.hit(area, winBounds, { x: 300, y: 10 }), true);
 // point outside
 assert.equal(notch.hit(area, winBounds, { x: 150, y: 10 }), false);
 assert.equal(notch.hit(area, winBounds, { x: 300, y: 50 }), false);
});

test('status, words and rate are validated in main', () => {
 const base = { v: 1, trackId: 't', title: 'T', synced: true, line: 'ab', lineStart: 5, playing: true };
 assert.equal(notch.sanitize({ ...base, status: 'loading' }).playing, false);
 assert.equal(notch.sanitize({ ...base, status: 'loading' }).status, 'loading');
 assert.equal(notch.sanitize({ ...base, status: 'weird' }).status, 'playing');
 assert.equal(notch.sanitize({ ...base, playing: false }).status, 'paused');
 assert.deepEqual(notch.sanitize({ ...base, words: [{ t: 5, d: .5, w: 'a' }, { t: 5.5, d: .5, w: 'b' }] }).words, [{ t: 5, d: .5, w: 'a' }, { t: 5.5, d: .5, w: 'b' }]);
 assert.equal(notch.sanitize({ ...base, words: [{ t: 5, d: .5, w: 'x' }] }).words, null, 'must rebuild line');
 assert.equal(notch.sanitize({ ...base, words: [{ t: 6, d: .5, w: 'a' }, { t: 5, d: .5, w: 'b' }] }).words, null, 'ordered');
 assert.equal(notch.sanitize({ ...base, words: [{ t: 5, d: 0, w: 'ab' }] }).words, null, 'positive d');
 assert.equal(notch.sanitize({ ...base, synced: false, words: [{ t: 5, d: .5, w: 'ab' }] }).words, null);
 assert.equal(notch.sanitize({ ...base, rate: 9 }).rate, 1);
 assert.equal(notch.sanitize({ ...base, rate: 1.25 }).rate, 1.25);
});
