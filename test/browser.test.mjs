import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { chromium, firefox } from 'playwright';
import { createFixture, matrix, regionAt } from './fixtures.mjs';
import { startServer } from './server-helper.mjs';

const fixtures = new Map();
const browserType = process.env.TEST_BROWSER === 'firefox' ? firefox : chromium;
let browser;
let server;
let directory;

before(async () => {
  const scratch = fileURLToPath(new URL('../.scratch/', import.meta.url));
  await mkdir(scratch, { recursive: true });
  directory = await mkdtemp(join(scratch, 'tests-'));
  for (const fixture of matrix) {
    fixtures.set(fixture.name, { ...fixture, path: await createFixture(directory, fixture) });
  }
  server = await startServer();
  browser = await browserType.launch({ executablePath: browserType === chromium ? process.env.CHROMIUM_PATH || undefined : undefined });
}, { timeout: 120000 });

after(async () => {
  await browser?.close();
  await server?.close();
  if (directory) await rm(directory, { recursive: true, force: true });
});

async function pageFor(t, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 950 }, ...options });
  t.after(() => page.close());
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(server.url);
  return page;
}

async function evaluateFixture(page, fixture, fps = 8) {
  const input = page.locator('#fixture');
  if (!await input.count()) {
    await page.evaluate(() => {
      const element = document.createElement('input');
      element.type = 'file';
      element.id = 'fixture';
      document.body.append(element);
    });
  }
  await input.setInputFiles(fixture.path);
  return page.evaluate(async ({ region, anchorTime, fps }) => {
    const { analyzeVideo } = await import('/analyzer.js');
    const file = document.querySelector('#fixture').files[0];
    const url = URL.createObjectURL(file);
    try {
      const progress = [];
      const result = await analyzeVideo({
        url, region, anchorTime, fps,
        onProgress: (fraction, count, total) => progress.push({ fraction, count, total }),
      });
      return { ...result, progress, thumbs: result.thumbs.map(item => item.time) };
    } catch (error) {
      return { failure: error.message };
    } finally {
      URL.revokeObjectURL(url);
    }
  }, { region: regionAt(fixture, fixture.anchor || 0), anchorTime: fixture.anchor || 0, fps });
}

function verifyResult(result) {
  assert.equal(result.failure, undefined, result.failure);
  assert(Number.isFinite(result.duration) && result.duration > 0);
  assert(Number.isFinite(result.score) && result.score >= 0 && result.score <= 100);
  assert(result.frames.length > 1 && result.frames.length <= 901);
  assert(result.thumbs.length > 0 && result.thumbs.length <= 10);
  assert(result.thumbs.some(time => time < result.duration));
  const keys = ['shape', 'proportion', 'color', 'tracking'];
  for (const [i, frame] of result.frames.entries()) {
    assert(frame.time >= 0 && frame.time < result.duration);
    if (i) assert(frame.time > result.frames[i - 1].time);
    for (const key of keys) assert(frame[key] >= 0 && frame[key] <= 1);
    const { x, y, w, h } = frame.region;
    assert(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1.000001 && y + h <= 1.000001);
  }
  for (const [i, update] of result.progress.entries()) {
    assert.equal(update.count, i + 2);
    assert.equal(update.total, result.frames.length);
    assert.equal(update.fraction, update.count / update.total);
  }
  assert.equal(result.progress.at(-1).fraction, 1);
  for (const event of result.events) {
    assert(keys.includes(event.key));
    assert(event.start <= event.time && event.time <= event.end && event.end < result.duration);
  }
}

test(browserType.name() + ' video matrix', { timeout: 150000 }, async t => {
  const page = await pageFor(t);
  for (const fixture of fixtures.values()) {
    if (fixture.name === 'long-low-fps') continue;
    await t.test(fixture.name, { timeout: 25000 }, async () => {
      const result = await evaluateFixture(page, fixture);
      const failures = {
        'empty-video': /декодировать|видеокадров/,
        'corrupt-video': /декодировать/,
        'audio-only': /видеокадров|декодировать/,
        'flat-field': /мало деталей/,
        'single-frame': /слишком короткое/,
      };
      if (failures[fixture.name]) {
        assert.match(result.failure, failures[fixture.name]);
        return;
      }
      verifyResult(result);
      if (fixture.mode === 'cut') {
        assert(result.score < 35);
        assert(result.events.some(e => e.key === 'tracking' && e.end > result.duration - .3));
      } else if (fixture.mode === 'relocation' || fixture.mode === 'occlusion') {
        assert(result.events.some(e => e.key === 'tracking' && e.start > .8 && e.end < 2.4));
        const tail = result.frames.at(-1);
        assert(tail.tracking < .35);
        if (fixture.mode === 'relocation') assert(tail.region.x > .55);
      } else if (fixture.mode === 'flashes') {
        const events = result.events.filter(event => event.key === 'color');
        assert.equal(events.length, 2);
        assert(events[0].end < 1.2 && events[1].start > 1.5);
      } else if (['color', 'shape', 'stretch'].includes(fixture.mode)) {
        const key = fixture.mode === 'stretch' ? 'proportion' : fixture.mode;
        assert(result.events.some(event => event.key === key && event.time >= 1 && event.time < 2.8));
        if (fixture.mode === 'color') assert(result.events.every(event => event.key === 'color'));
      } else {
        assert(result.score >= 85, JSON.stringify(result.scores));
        assert.equal(result.events.length, 0, JSON.stringify(result.events));
      }
      if (fixture.anchor) {
        assert(result.frames.some(frame => frame.time < result.anchor));
        assert(result.frames.some(frame => frame.time > result.anchor));
      }
    });
  }
});

test('116-second video is sampled through the end with bounded work', { timeout: 120000 }, async t => {
  const result = await evaluateFixture(await pageFor(t), fixtures.get('long-low-fps'), 12);
  verifyResult(result);
  assert(result.duration >= 115);
  assert(result.fps < 12 && result.frames.length >= 899);
  assert(result.frames.at(-1).time > 115);
  assert(result.score >= 95);
});

test('the supplied demonstration video also completes measured analysis', { timeout: 30000 }, async t => {
  const page = await pageFor(t);
  const result = await page.evaluate(async () => {
    const { analyzeVideo } = await import('/analyzer.js');
    return analyzeVideo({ url: './media/desert-run.mp4', region: { x: .237, y: .354, w: .522, h: .474 }, anchorTime: 2, fps: 8 });
  });
  assert.equal(result.duration, 8);
  assert(result.frames.some(frame => frame.time < result.anchor));
  assert(result.frames.some(frame => frame.time > result.anchor));
  assert(result.thumbs.length >= 8);
  assert(Number.isFinite(result.score));
});

async function upload(page, fixture, model) {
  await page.getByRole('button', { name: 'Загрузить видео', exact: true }).click();
  assert(fixture?.path);
  await page.locator('#file-input').setInputFiles(fixture.path);
  if (model) await page.locator('input[name=model]').fill(model);
  await page.getByRole('button', { name: 'Открыть видео' }).click();
}

async function selectRegion(page, region) {
  const screen = page.locator('#screen.is-selecting');
  await screen.waitFor();
  await page.waitForFunction(() => {
    const video = document.querySelector('#player');
    return video && video.readyState >= 2 && !video.seeking;
  });
  const { x, y, w, h } = await screen.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const video = element.querySelector('video');
    const aspect = video.videoWidth / video.videoHeight;
    const w = Math.min(rect.width, rect.height * aspect);
    const h = w / aspect;
    return { x: rect.x + (rect.width - w) / 2, y: rect.y + (rect.height - h) / 2, w, h };
  });
  await page.mouse.move(x + w * region.x, y + h * region.y);
  await page.mouse.down();
  await page.mouse.move(x + w * (region.x + region.w), y + h * (region.y + region.h), { steps: 8 });
  await page.mouse.up();
}

async function startUiAnalysis(page, fixture) {
  await selectRegion(page, regionAt(fixture));
  await page.locator('input[name=object]').fill('Проверяемый объект');
  await page.getByRole('button', { name: 'Запустить анализ' }).click();
}

async function awaitAnalysis(page) {
  await page.locator('.score-ring strong').waitFor({ timeout: 30000 });
}

test('upload, timeline navigation, exports, history, reopening, and comparison', { timeout: 45000 }, async t => {
  const page = await pageFor(t, { acceptDownloads: true });
  const left = fixtures.get('color-change');
  const right = fixtures.get('portrait-vp8');
  await upload(page, left, 'Модель <A>');
  await startUiAnalysis(page, left);
  await awaitAnalysis(page);

  const anomaly = page.locator('.event-row').filter({ hasText: 'Изменение цвета' }).first();
  await anomaly.click();
  const anomalyTime = await page.locator('#player').evaluate(video => video.currentTime);
  assert(anomalyTime > 1 && anomalyTime < 2.8);
  await page.getByRole('button', { name: 'Следующий кадр' }).click();
  const next = await page.locator('#player').evaluate(video => video.currentTime);
  assert(next > anomalyTime && next - anomalyTime <= .126);
  await page.getByRole('button', { name: 'Предыдущий кадр' }).click();
  assert(Math.abs(await page.locator('#player').evaluate(video => video.currentTime) - anomalyTime) < .001);

  await page.getByRole('button', { name: 'Отчёт', exact: true }).click();
  for (const [button, extension] of [['Кадры CSV', '.csv'], ['Скачать отчёт', '.html']]) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()]);
    assert(download.suggestedFilename().endsWith(extension));
    const content = await readFile(await download.path(), 'utf8');
    if (extension === '.csv') {
      const rows = content.trim().split('\n');
      assert(rows[0].startsWith('frame,time_s,shape_delta'));
      assert(rows.length >= 25 && rows.length <= 30);
      assert(rows.slice(1).every(row => row.split(',').length === 10));
    } else {
      assert.match(content, /Модель &lt;A&gt;/);
      assert.match(content, /Изменение цвета/);
    }
  }
  await page.keyboard.press('Escape');

  await upload(page, right, 'Модель B');
  await startUiAnalysis(page, right);
  await awaitAnalysis(page);
  await page.getByRole('link', { name: 'Сравнение моделей' }).click();
  await page.locator('#compare-0').selectOption({ label: 'Модель <A> · color-change.mp4' });
  await page.locator('#compare-1').selectOption({ label: 'Модель B · portrait-vp8.webm' });
  assert.equal(await page.locator('table tbody tr').count(), 9);
  assert.equal(await page.locator('td.better').count() > 0, true);

  await page.getByRole('link', { name: 'История' }).click();
  await page.reload();
  await page.locator('tbody tr').nth(1).waitFor();
  assert.equal(await page.locator('tbody tr').count(), 2);
  await page.getByRole('row').filter({ hasText: 'color-change.mp4' }).getByRole('button', { name: 'Открыть' }).click();
  await page.waitForFunction(() => document.querySelector('#player')?.readyState >= 2);
  assert.equal(await page.locator('.file-info h2').textContent(), 'color-change.mp4');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
});

test('invalid or empty replacements clear the pending file; a stalled upload can be cancelled and retried', async t => {
  const page = await pageFor(t);
  const good = fixtures.get('quicktime');
  await page.getByRole('button', { name: 'Загрузить видео', exact: true }).click();
  await page.locator('#file-input').setInputFiles(good.path);
  const submit = page.getByRole('button', { name: 'Открыть видео' });
  assert(await submit.isEnabled());
  await page.locator('#file-input').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('notes') });
  assert(await submit.isDisabled());
  assert.match(await page.locator('#upload-error').textContent(), /Выберите видеофайл/);
  await page.locator('#file-input').setInputFiles(fixtures.get('empty-video').path);
  assert(await submit.isDisabled());
  assert.match(await page.locator('#upload-error').textContent(), /пуст/);
  await page.locator('#file-input').setInputFiles(fixtures.get('corrupt-video').path);
  await submit.click();
  await page.locator('#upload-error').waitFor();
  assert.match(await page.locator('#upload-error').textContent(), /декодировать/);

  await page.evaluate(() => {
    const prototype = HTMLMediaElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'src');
    window.restoreMedia = () => Object.defineProperty(prototype, 'src', descriptor);
    Object.defineProperty(prototype, 'src', { ...descriptor, set() {} });
  });
  await page.locator('#file-input').setInputFiles(good.path);
  await submit.click();
  await page.getByText('Читаем видео…').waitFor();
  await page.getByRole('button', { name: 'Отмена', exact: true }).click();
  await page.evaluate(() => window.restoreMedia());
  await upload(page, good);
  await page.waitForFunction(() => document.querySelector('#player')?.readyState >= 2);
  assert.equal(await page.locator('.file-info h2').textContent(), 'quicktime.mov');
});

test('cancelling analysis keeps the clip available for retry and does not create a report', async t => {
  const page = await pageFor(t);
  const clip = fixtures.get('long-low-fps');
  await upload(page, clip);
  await startUiAnalysis(page, clip);
  await page.locator('.progress-card').waitFor();
  await page.locator('.progress-card').getByRole('button', { name: 'Отменить' }).click();
  await page.locator('.progress-card').waitFor({ state: 'detached' });
  assert.equal(await page.locator('.file-info h2').textContent(), 'long-low-fps.mp4');
  assert(await page.getByRole('button', { name: 'Отчёт', exact: true }).isDisabled());
  await page.getByRole('link', { name: 'История' }).click();
  assert.equal(await page.getByText('История пока пуста').count(), 1);
});

test('static assets and demo playback resolve from a repository subdirectory', async t => {
  const page = await browser.newPage();
  t.after(() => page.close());
  const prefix = '/projects/framelens/';
  await page.route(server.url + '/**', async route => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith(prefix)) { await route.fulfill({ status: 404 }); return; }
    url.pathname = '/' + url.pathname.slice(prefix.length);
    const response = await route.fetch({ url: url.href });
    await route.fulfill({ response });
  });
  await page.goto(server.url + prefix);
  await page.waitForFunction(() => {
    const video = document.querySelector('#player');
    return video && video.readyState >= 2 && Math.abs(video.currentTime - 2.67) < .05;
  });
  await page.evaluate(() => document.fonts.ready);
  assert(await page.evaluate(() => document.fonts.check('14px Manrope')));
  const poster = await page.locator('#player').evaluate(video => video.poster);
  assert.equal(poster, server.url + prefix + 'media/desert-run.jpg');
  assert.match(await page.locator('.demo-track').evaluate(node => getComputedStyle(node).backgroundImage), /\/projects\/framelens\/media\/desert-strip.jpg/);
});

if (browserType === chromium) {
  test('mobile touch can select an object and start analysis with the first tap', async t => {
    const page = await pageFor(t, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const cdp = await page.context().newCDPSession(page);
    const fixture = fixtures.get('stable-h264');
    await upload(page, fixture);
    const screen = page.locator('#screen.is-selecting');
    await screen.waitFor();
    await page.waitForFunction(() => document.querySelector('#player')?.readyState >= 2);
    const box = await screen.boundingBox();
    const region = regionAt(fixture);
    const start = { x: box.x + box.width * region.x, y: box.y + box.height * region.y };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: start.x + box.width * region.w, y: start.y + box.height * region.h }],
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.getByRole('button', { name: 'Запустить анализ' }).tap();
    await page.locator('dialog').waitFor({ state: 'hidden', timeout: 3000 });
    await awaitAnalysis(page);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  });
}
