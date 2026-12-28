export const metrics = [
  { key: 'shape', label: 'Форма', title: 'Деформация объекта', color: '#edb96b', threshold: .33, icon: 'layers' },
  { key: 'proportion', label: 'Пропорции', title: 'Сдвиг пропорций', color: '#b8a1ee', threshold: .14, icon: 'proportions' },
  { key: 'color', label: 'Цвет', title: 'Изменение цвета', color: '#7dcdb0', threshold: .10, icon: 'drop' },
  { key: 'tracking', label: 'Трекинг', title: 'Снижение точности трекинга', color: '#ed847b', threshold: .35, icon: 'target' },
];
const grid = 14;
const area = grid ** 2;
const offsets = Array.from({ length: grid }, (_, i) => (i + .5) / grid);
const adjustments = [[1, 1], [.92, .92], [1.08, 1.08], [.91, 1], [1.09, 1], [1, .91], [1, 1.09]];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const percent = n => Math.round(100 * clamp(n, 0, 1));
const trackingLost = .48;
const minimumSubjectPixels = 12;

export function sampleTimes(duration, fps, anchor) {
  if (![duration, fps, anchor].every(Number.isFinite) || duration <= 0 || fps <= 0) {
    throw new RangeError('Некорректная длительность или частота анализа.');
  }
  const step = Math.max(1 / fps, duration / 900);
  const count = Math.min(900, Math.ceil(duration / step));
  const times = Array.from({ length: count }, (_, index) => index * step)
    .filter(time => time < duration && Math.abs(time - anchor) >= step * .45);
  return { times, step };
}

export function subjectDimensions(width, height, region) {
  const values = [region?.x, region?.y, region?.w, region?.h];
  if (!values.every(Number.isFinite) || region.x < 0 || region.y < 0 || region.w <= 0 || region.h <= 0 ||
      region.x + region.w > 1.000001 || region.y + region.h > 1.000001) {
    throw new RangeError('Выберите область внутри кадра.');
  }
  const scale = Math.min(1, 960 / Math.max(width, height), Math.max(
    320 / Math.max(width, height),
    18 / Math.min(width * region.w, height * region.h),
  ));
  const size = { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
  if (region.w * size.width < minimumSubjectPixels || region.h * size.height < minimumSubjectPixels) {
    throw new RangeError('Выделите область побольше, чтобы в ней были различимы детали объекта.');
  }
  return size;
}

function videoEvent(video, event, signal) {
  return new Promise((resolve, reject) => {
    const clean = () => {
      clearTimeout(timer);
      video.removeEventListener(event, complete);
      video.removeEventListener('error', fail);
      signal?.removeEventListener('abort', abort);
    };
    const complete = () => { clean(); resolve(); };
    const fail = () => { clean(); reject(new Error('Браузер не смог декодировать видео. Попробуйте MP4 (H.264) или WebM.')); };
    const abort = () => { clean(); reject(new DOMException('Анализ отменён', 'AbortError')); };
    const timer = setTimeout(fail, 12000);
    video.addEventListener(event, complete, { once: true });
    video.addEventListener('error', fail, { once: true });
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
  });
}

export async function loadVideo(video, url, signal) {
  const ready = videoEvent(video, 'loadeddata', signal);
  video.src = url;
  await ready;
  if (video.videoWidth && video.duration === Infinity) {
    // Some valid WebM recordings only reveal their duration after a seek to EOF.
    const atEnd = videoEvent(video, 'seeked', signal);
    video.currentTime = 1e10;
    await atEnd;
    if (Number.isFinite(video.duration)) await seek(video, 0, signal);
  }
  if (!Number.isFinite(video.duration) || video.duration <= 0 || !video.videoWidth) {
    throw new Error('У файла нет доступных видеокадров.');
  }
}

export async function seek(video, time, signal) {
  signal?.throwIfAborted();
  const target = clamp(time, 0, Math.max(0, video.duration - .001));
  if (Math.abs(video.currentTime - target) < .001 && !video.seeking && video.readyState >= 2) return;
  const ready = videoEvent(video, 'seeked', signal);
  video.currentTime = target;
  await ready;
}

function extract(context, video, frame) {
  context.drawImage(video, 0, 0, frame.width, frame.height);
  frame.rgba = context.getImageData(0, 0, frame.width, frame.height).data;
  for (let i = 0; i < frame.luma.length; i++) {
    const at = i * 4;
    frame.luma[i] = .299 * frame.rgba[at] + .587 * frame.rgba[at + 1] + .114 * frame.rgba[at + 2];
  }
}

function sample(frame, rect, output, colorNeed = false) {
  let red = 0, green = 0, blue = 0;
  for (let j = 0; j < grid; j++) {
    const y = clamp(rect.y + offsets[j] * rect.h - .5, 0, frame.height - 1);
    const top = Math.floor(y);
    const row = top * frame.width;
    const lowerRow = Math.min(top + 1, frame.height - 1) * frame.width;
    const dy = y - top;
    for (let i = 0; i < grid; i++) {
      const x = clamp(rect.x + offsets[i] * rect.w - .5, 0, frame.width - 1);
      const left = Math.floor(x);
      const right = Math.min(left + 1, frame.width - 1);
      const dx = x - left;
      const luma = frame.luma;
      const a = luma[row + left] * (1 - dx) + luma[row + right] * dx;
      const b = luma[lowerRow + left] * (1 - dx) + luma[lowerRow + right] * dx;
      output[j * grid + i] = a * (1 - dy) + b * dy;
      if (colorNeed) {
        const pixel = Math.round(y) * frame.width + Math.round(x);
        red += frame.rgba[pixel * 4];
        green += frame.rgba[pixel * 4 + 1];
        blue += frame.rgba[pixel * 4 + 2];
      }
    }
  }
  return [red / area, green / area, blue / area];
}

function similarity(a, b) {
  let sumA = 0, sumB = 0, squaresA = 0, squaresB = 0, cross = 0;
  for (let i = 0; i < a.length; i++) {
    sumA += a[i];
    sumB += b[i];
    squaresA += a[i] * a[i];
    squaresB += b[i] * b[i];
    cross += a[i] * b[i];
  }
  const varianceA = squaresA - sumA * sumA / a.length;
  const varianceB = squaresB - sumB * sumB / b.length;
  return varianceA * varianceB > .01
    ? clamp((cross - sumA * sumB / a.length) / Math.sqrt(varianceA * varianceB), -1, 1)
    : 0;
}

function edgeProfile(values) {
  const edges = new Float32Array((grid - 1) ** 2);
  for (let y = 0; y < grid - 1; y++) {
    for (let x = 0; x < grid - 1; x++) {
      const i = y * grid + x;
      edges[y * (grid - 1) + x] = Math.hypot(values[i] - values[i + 1], values[i] - values[i + grid]);
    }
  }
  return edges;
}

function colorDistance(a, b) {
  const luma = rgb => .299 * rgb[0] + .587 * rgb[1] + .114 * rgb[2];
  const la = luma(a);
  const lb = luma(b);
  const chroma = a.map((value, i) => (value - la) - (b[i] - lb));
  return (.55 * Math.abs(la - lb) + Math.hypot(...chroma)) / 255;
}

function match(frame, last, earlier, reference, previous, misses) {
  const weak = misses > 0;
  const values = new Float32Array(area);
  const dx = clamp(last.x - earlier.x, -last.w * .14, last.w * .14);
  const dy = clamp(last.y - earlier.y, -last.h * .14, last.h * .14);
  const centerX = last.x + last.w / 2 + dx;
  const centerY = last.y + last.h / 2 + dy;
  const radiusX = clamp(last.w * (weak ? .55 : .26), 9, frame.width * .28);
  const radiusY = clamp(last.h * (weak ? .55 : .26), 9, frame.height * .28);
  let best;
  function test(cx, cy, w, h, reacquiring = false) {
    const x = clamp(cx - w / 2, 0, frame.width - w);
    const y = clamp(cy - h / 2, 0, frame.height - h);
    const rect = { x, y, w, h };
    sample(frame, rect, values);
    const base = similarity(reference, values);
    const recent = similarity(previous, values);
    const confidence = .76 * base + .24 * recent;
    const distance = Math.hypot((cx - centerX) / radiusX, (cy - centerY) / radiusY);
    const scaleChange = Math.abs(Math.log(w / last.w)) + Math.abs(Math.log(h / last.h));
    const rank = reacquiring ? confidence : confidence - .018 * distance - .15 * scaleChange;
    if (!best || rank > best.rank) best = { rect, score: confidence, rank };
  }
  let winner;
  // Refine translation for each scale before comparing it with the other scales.
  // A coarse grid alone can favor a resized box just because it is better aligned.
  for (const [sx, sy] of adjustments) {
    best = undefined;
    const w = clamp(last.w * sx, 12, frame.width);
    const h = clamp(last.h * sy, 12, frame.height);
    for (let y = -3; y <= 3; y++) {
      for (let x = -3; x <= 3; x++) {
        test(centerX + x * radiusX / 3, centerY + y * radiusY / 3, w, h);
      }
    }
    for (const refinement of [10, 26]) {
      const { rect } = best;
      const cx = rect.x + w / 2;
      const cy = rect.y + h / 2;
      for (let y = -1; y <= 1; y++) {
        for (let x = -1; x <= 1; x++) {
          test(cx + x * radiusX / refinement, cy + y * radiusY / refinement, w, h);
        }
      }
    }
    if (!winner || best.rank > winner.rank) winner = best;
  }
  if (winner.score >= 1 - trackingLost || misses === 0 || (misses - 1) % 4 !== 0) return winner;

  // Search the full frame periodically after losing the subject. Require a stronger
  // match here because motion no longer gives a reliable cue for its position.
  const { w, h } = last;
  const strideX = Math.max(frame.width / 23, w * .12);
  const strideY = Math.max(frame.height / 23, h * .12);
  const columns = Math.max(1, Math.ceil((frame.width - w) / strideX));
  const rows = Math.max(1, Math.ceil((frame.height - h) / strideY));
  best = undefined;
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      test(w / 2 + col * (frame.width - w) / columns, h / 2 + row * (frame.height - h) / rows, w, h, true);
    }
  }
  for (const divisor of [3, 8]) {
    const { rect } = best;
    for (let row = -2; row <= 2; row++) {
      for (let col = -2; col <= 2; col++) {
        test(rect.x + w / 2 + col * strideX / divisor, rect.y + h / 2 + row * strideY / divisor, w, h, true);
      }
    }
  }
  return best.score >= .8 ? best : winner;
}

function findEvents(frames, step) {
  const events = [];
  for (const metric of metrics) {
    let active;
    for (const frame of frames) {
      if (frame[metric.key] < metric.threshold || (metric.key !== 'tracking' && frame.tracking >= trackingLost)) continue;
      if (!active || frame.time - active.end > step * 2.05) {
        active = { key: metric.key, time: frame.time, start: frame.time, end: frame.time, value: frame[metric.key] };
        events.push(active);
      }
      active.end = frame.time;
      if (frame[metric.key] > active.value) {
        active.value = frame[metric.key];
        active.time = frame.time;
      }
    }
  }
  return events.map(event => {
    const threshold = metrics.find(metric => metric.key === event.key).threshold;
    return { ...event, severity: event.value >= threshold * 1.6 ? 'high' : 'medium' };
  }).sort((a, b) => a.time - b.time);
}

export async function analyzeVideo({ url, region, anchorTime, fps = 8, signal, onProgress }) {
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  try {
    await loadVideo(video, url, signal);
    const { width, height } = subjectDimensions(video.videoWidth, video.videoHeight, region);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const frame = { width, height, luma: new Float32Array(width * height) };
    const rect = { x: region.x * width, y: region.y * height, w: region.w * width, h: region.h * height };
    await seek(video, anchorTime, signal);
    const anchor = video.currentTime;
    const { times, step } = sampleTimes(video.duration, fps, anchor);
    if (!times.length || video.duration <= step) {
      throw new Error('Видео слишком короткое для сравнения кадров. Выберите более длинный ролик или повысьте частоту анализа.');
    }
    extract(context, video, frame);
    const reference = new Float32Array(area);
    const color = sample(frame, rect, reference, true);
    const edges = edgeProfile(reference);
    const average = reference.reduce((sum, value) => sum + value, 0) / area;
    const deviation = Math.sqrt(reference.reduce((sum, value) => sum + (value - average) ** 2, 0) / area);
    if (deviation < 4) throw new Error('В выделенной области мало деталей. Выберите контрастный объект или другой кадр.');
    const ordered = [times.filter(t => t < anchor).reverse(), times.filter(t => t > anchor)];
    const normalized = box => ({ x: box.x / frame.width, y: box.y / frame.height, w: box.w / frame.width, h: box.h / frame.height });
    const frames = [{ time: anchor, region, shape: 0, proportion: 0, color: 0, tracking: 0 }];
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 144;
    thumbCanvas.height = 81;
    const thumbContext = thumbCanvas.getContext('2d');
    const thumbScale = Math.min(thumbCanvas.width / video.videoWidth, thumbCanvas.height / video.videoHeight);
    const thumbWidth = video.videoWidth * thumbScale;
    const thumbHeight = video.videoHeight * thumbScale;
    const thumbs = new Map();
    function thumbnail(time) {
      const index = Math.min(9, Math.floor(time / video.duration * 10));
      if (thumbs.has(index)) return;
      thumbContext.fillStyle = '#151410';
      thumbContext.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);
      thumbContext.drawImage(video, (thumbCanvas.width - thumbWidth) / 2, (thumbCanvas.height - thumbHeight) / 2, thumbWidth, thumbHeight);
      thumbs.set(index, { time, url: thumbCanvas.toDataURL('image/jpeg', .76) });
    }
    thumbnail(anchor);
    for (const direction of ordered) {
      let last = rect;
      let earlier = rect;
      let misses = 0;
      const previous = new Float32Array(reference);
      for (const time of direction) {
        await seek(video, time, signal);
        extract(context, video, frame);
        const result = match(frame, last, earlier, reference, previous, misses);
        const found = result.rect;
        const current = new Float32Array(area);
        const rgb = sample(frame, found, current, true);
        const tracking = 1 - clamp(result.score, 0, 1);
        const shape = 1 - clamp(similarity(edges, edgeProfile(current)), 0, 1);
        const proportion = Math.min(1, Math.abs(Math.log((found.w / found.h) / (rect.w / rect.h))));
        frames.push({ time, region: normalized(found), shape, proportion, color: Math.min(1, colorDistance(color, rgb)), tracking });
        if (tracking < trackingLost) {
          earlier = misses ? found : last;
          last = found;
          misses = 0;
          for (let i = 0; i < area; i++) previous[i] = .68 * previous[i] + .32 * current[i];
        } else {
          earlier = last;
          misses += 1;
        }
        thumbnail(time);
        onProgress?.(frames.length / (times.length + 1), frames.length, times.length + 1);
      }
    }
    frames.sort((a, b) => a.time - b.time);
    const detected = frames.filter(f => f.tracking < trackingLost);
    function metricScore(key) {
      if (!detected.length) return 0;
      const sorted = detected.map(frame => frame[key]).sort((a, b) => a - b);
      const total = detected.reduce((sum, f) => sum + f[key], 0) / detected.length;
      const p90 = sorted[Math.floor((sorted.length - 1) * .9)];
      const weight = { shape: 1.2, proportion: 2, color: 3 }[key];
      return percent(1 - weight * (.55 * total + .45 * p90));
    }
    const scores = { shape: metricScore('shape'), proportion: metricScore('proportion'), color: metricScore('color'), tracking: percent(detected.length / frames.length) };
    const coverage = detected.length / frames.length;
    const score = Math.round(coverage * (.32 * scores.shape + .23 * scores.proportion + .2 * scores.color + 25));
    return { frames, events: findEvents(frames, step), scores, score, thumbs: [...thumbs.values()].sort((a, b) => a.time - b.time), fps: 1 / step, anchor, duration: video.duration };
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}
