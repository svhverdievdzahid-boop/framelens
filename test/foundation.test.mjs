import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleTimes, subjectDimensions } from '../public/analyzer.js';
import { startServer } from './server-helper.mjs';

test('sampling keeps the requested rate, includes both sides of an off-grid anchor, and avoids duplicate times', () => {
  const { times, step } = sampleTimes(1.13, 8, .371);
  assert.equal(step, .125);
  assert(times.includes(0) && times.includes(1.125));
  assert(times.some(time => time < .371) && times.some(time => time > .371));
  assert(times.every(time => Math.abs(time - .371) >= .45 * step));
  assert.equal(times.length, new Set(times).size);
});

test('long video sampling is bounded and spans the clip', () => {
  const { times, step } = sampleTimes(116, 12, 30.113);
  assert(times.length <= 900);
  assert(times.at(-1) > 116 - 2 * step);
  assert(times.every(time => time < 116));
  assert.throws(() => sampleTimes(Infinity, 8, 0), RangeError);
  assert.throws(() => sampleTimes(4, 0, 0), RangeError);
});

test('small details in portrait resolutions keep enough pixels without enlarging low-resolution video', () => {
  const region = { x: .3, y: .3, w: .035, h: .035 };
  const large = subjectDimensions(2160, 3840, region);
  assert(large.width * region.w >= 12);
  assert(large.height <= 960);
  assert.throws(() => subjectDimensions(144, 256, region), /область побольше/);
  assert.throws(() => subjectDimensions(144, 256, { ...region, x: .99 }), /внутри кадра/);
});

test('HTTP serves the app and complete, partial, suffix, and HEAD media responses', async t => {
  const server = await startServer();
  t.after(server.close);
  const html = await fetch(server.url + '/');
  assert.equal(html.status, 200);
  assert.match(await html.text(), /FrameLens/);
  const url = server.url + '/media/desert-run.mp4';
  const full = await fetch(url);
  const bytes = Buffer.from(await full.arrayBuffer());
  assert.equal(full.status, 200);
  assert.equal(full.headers.get('content-type'), 'video/mp4');
  assert.equal(bytes.length, +full.headers.get('content-length'));
  for (const [range, from, to] of [
    ['bytes=3-21', 3, 22],
    ['bytes=-12', bytes.length - 12, bytes.length],
    ['bytes=' + (bytes.length - 6) + '-', bytes.length - 6, bytes.length],
  ]) {
    const response = await fetch(url, { headers: { range } });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-range'), 'bytes ' + from + '-' + (to - 1) + '/' + bytes.length);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes.subarray(from, to));
  }
  const head = await fetch(url, { method: 'HEAD', headers: { range: 'bytes=0-7' } });
  assert.equal(head.status, 206);
  assert.equal(head.headers.get('content-length'), '8');
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  const invalid = await fetch(url, { headers: { range: 'bytes=' + bytes.length + '-' } });
  assert.equal(invalid.status, 416);
  assert.equal(invalid.headers.get('content-range'), 'bytes */' + bytes.length);
  assert.equal((await fetch(server.url + '/missing')).status, 404);
  assert.equal((await fetch(server.url + '/', { method: 'POST' })).status, 405);
});
