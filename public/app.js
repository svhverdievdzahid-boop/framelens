import { analyzeVideo, loadVideo, metrics, subjectDimensions } from './analyzer.js';

const paths = {
  aperture: '<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3"/><circle cx="12" cy="12" r="4"/><path d="M12 8v8m-4-4h8"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  compare: '<path d="M4 20V9m5 11V4m6 16v-7m5 7V7"/>',
  history: '<path d="M3 11a9 9 0 1 1 2.6 7M3 5v6h6m3-4v5l3 2"/>',
  shield: '<path d="M12 22s7-3.5 7-10V5l-7-3-7 3v7c0 6.5 7 10 7 10Z"/><path d="m9 12 2 2 4-4"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  upload: '<path d="M12 16V4m-4 4 4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  download: '<path d="M12 4v12m4-4-4 4-4-4M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2"/>',
  file: '<path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zm0 0v6h7M8 13h8m-8 4h6"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4m-4 6h4M17 9h4m-4 6h4"/>',
  target: '<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3"/><circle cx="12" cy="12" r="3"/>',
  play: '<path class="filled" d="M8 5v14l11-7z"/>',
  pause: '<path d="M9 5v14m6-14v14" stroke-width="3"/>',
  previous: '<path d="M6 5v14m12-13-9 6 9 6z" />',
  next: '<path d="M18 5v14M6 6l9 6-9 6z" />',
  volume: '<path d="M4 10v4h4l4 4V6l-4 4zm12-1a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"/>',
  mute: '<path d="M4 10v4h4l4 4V6l-4 4zm12 0 4 4m0-4-4 4"/>',
  maximize: '<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  proportions: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 19V5m4 8h4"/>',
  drop: '<path d="M12 3c3.8 4.7 6 7.1 6 10.5a6 6 0 0 1-12 0C6 10.1 8.2 7.7 12 3Z"/><path d="M9 14a3 3 0 0 0 3 3"/>',
  alert: '<path d="M10.4 4.6 3 18a1.4 1.4 0 0 0 1.3 2h15.4a1.4 1.4 0 0 0 1.3-2L13.6 4.6a1.8 1.8 0 0 0-3.2 0ZM12 9v4m0 3v.1"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9a2.7 2.7 0 0 1 5.2.8c0 1.8-2.6 2-2.6 3.7m0 3v.1"/>',
  chart: '<path d="M4 19V5m0 14h16M7 14l4-4 4 2 5-6"/>',
  eye: '<path d="M2 12s3.4-6 10-6 10 6 10 6-3.4 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  pointer: '<path d="m5 3 14 9-7 1-3 6Z"/>',
};
const icon = (name, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ''}</svg>`;
const $ = selector => document.querySelector(selector);
const esc = (value = '') => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const fmt = value => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value);
const pair = value => String(value).padStart(2, '0');
const timecode = (time, detailed = false) => {
  const cent = Math.floor((Math.max(0, time) + .00001) * 100);
  const seconds = Math.floor(cent / 100);
  const hours = Math.floor(seconds / 3600);
  return `${hours ? pair(hours) + ':' : ''}${pair(Math.floor(seconds / 60) % 60)}:${pair(seconds % 60)}${detailed ? '.' + pair(cent % 100) : ''}`;
};
const clipRegion = { x: .237, y: .354, w: .522, h: .474 };
const demoEvents = [
  { key: 'shape', time: 2.67, start: 2.35, end: 2.97, value: .57, severity: 'high' },
  { key: 'proportion', time: 4.21, start: 3.9, end: 4.6, value: .19, severity: 'medium' },
  { key: 'color', time: 6.33, start: 6.04, end: 6.63, value: .13, severity: 'medium' },
];
const demo = {
  id: 'demo', name: 'desert_run_v03.mp4', model: 'FrameLens Demo', object: 'Автомобиль', url: './media/desert-run.mp4',
  width: 1280, height: 720, duration: 8, time: 2.67, region: clipRegion, anchor: 2.67, sampleRate: 24,
  result: {
    duration: 8, fps: 24, anchor: 2.67, score: 86,
    scores: { shape: 82, proportion: 84, color: 93, tracking: 90 },
    events: demoEvents,
    frames: Array.from({ length: 192 }, (_, index) => {
      const t = index / 24;
      const pulse = demoEvents.map(event => event.value * Math.exp(-(((t - event.time) / .36) ** 2)));
      const factor = .012 * Math.sin(t * 1.3);
      return { time: t, shape: .045 + pulse[0] + .018 * Math.sin(t * 7), proportion: .025 + pulse[1] + .016 * Math.cos(t * 6), color: .023 + pulse[2] + .009 * Math.sin(t * 8), tracking: .09 + .056 * Math.cos(t * 2.7), region: { x: clipRegion.x - factor / 2, y: clipRegion.y - factor / 2, w: clipRegion.w + factor, h: clipRegion.h + factor } };
    }),
    thumbs: [],
  },
};

const state = { page: 'analyze', clip: { ...demo }, clips: [], selectedEvent: 0, selecting: false, selectionFrom: null, drag: null, filter: 'all', overlay: true, muted: true, playing: false, pending: null, progress: null, chartHidden: new Set(), compare: ['', ''] };
const app = $('#app');
const dialog = $('#dialog');
let toastTimer;
let dbPromise;
let uploadOperation;

function database() {
  if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open('framelens', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('clips', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Хранилище занято в другой вкладке.'));
  }).catch(error => {
    dbPromise = undefined;
    throw error;
  });
  return dbPromise;
}

async function savedClips() {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction('clips').objectStore('clips').getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveClip(clip) {
  const stored = { ...clip };
  delete stored.url;
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('clips', 'readwrite');
    transaction.objectStore('clips').put(stored);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

function toast(message) {
  const target = $('#toast');
  target.textContent = message;
  target.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { target.hidden = true; }, 4700);
}

function control(name, label, action, extra = '') {
  return `<button type="button" class="icon-btn ${extra}" data-action="${action}" title="${label}" aria-label="${label}">${icon(name, 17)}</button>`;
}
function button(name, label, action, extra = '', attributes = '') {
  return `<button type="button" class="btn ${extra}" data-action="${action}" ${attributes}>${icon(name, 16)}<span>${label}</span></button>`;
}

const pages = {
  analyze: { label: 'Анализ видео', sub: 'Покадровая проверка стабильности объектов в AI-видео', icon: 'video' },
  compare: { label: 'Сравнение моделей', sub: 'Сопоставьте результаты анализа роликов разных генеративных моделей', icon: 'compare' },
  history: { label: 'История', sub: 'Сохранённые ролики и результаты анализа', icon: 'history' },
};

function shell() {
  const page = pages[state.page];
  return `<aside class="sidebar">
    <a class="brand" href="#analyze" aria-label="FrameLens, анализ видео">
      <span class="brand-mark">${icon('aperture', 23)}</span>
      <span><strong>Frame<span>Lens</span></strong><small>AI VIDEO ANALYZER</small></span>
    </a>
    <div class="nav-heading">РАБОЧАЯ ОБЛАСТЬ</div>
    <nav aria-label="Основная навигация">${Object.entries(pages).map(([key, item]) =>
      `<a href="#${key}" aria-label="${item.label}" class="nav-item ${state.page === key ? 'active' : ''}" ${state.page === key ? 'aria-current="page"' : ''}>${icon(item.icon, 18)}<span>${item.label}</span></a>`).join('')}
    </nav>
    <div class="side-footer">
      <div class="local-icon">${icon('shield', 17)}</div>
      <div><strong>Локальная обработка</strong><small>Видео остаётся в браузере</small></div>
    </div>
  </aside>
  <div class="workspace">
    <header class="topbar">
      <div class="crumb"><span>Рабочая область</span>${icon('chevron', 13)}<strong>${page.label}</strong></div>
      <button class="help-button" data-action="help" type="button">${icon('help', 16)}<span>Как это работает</span></button>
    </header>
    <main>
      <div class="page-intro">
        <div><h1>${page.label}</h1><p>${page.sub}</p></div>
        <div class="page-actions">
          ${state.page === 'analyze' ? button('file', 'Отчёт', 'report', 'secondary', state.clip.result ? '' : 'disabled') : ''}
          ${button('upload', 'Загрузить видео', 'upload', 'primary')}
        </div>
      </div>
      <div id="page-content">${state.page === 'analyze' ? analysisPage() : state.page === 'compare' ? comparisonPage() : historyPage()}</div>
    </main>
  </div>`;
}

function analysisPage() {
  const clip = state.clip;
  return `<div class="dashboard">
    <div class="main-column">
      <section class="card player-card" aria-label="Видеоплеер">
        <div class="video-header">
          <div class="file-info"><span class="file-icon">${icon('film', 20)}</span><div><h2 title="${esc(clip.name)}">${esc(clip.name)}</h2>
          <p>${clip.id === 'demo' ? 'Демо-ролик' : esc(clip.model || 'Модель не указана')}<span class="dot-separator"></span><span class="technical">${clip.width} × ${clip.height}</span><span class="dot-separator"></span><span class="technical">${clip.id === 'demo' ? '24 FPS' : timecode(clip.duration)}</span></p></div></div>
          ${button('target', state.selecting ? 'Отменить выбор' : 'Выбрать объект', 'select-object', state.selecting ? 'secondary selecting' : 'secondary')}
        </div>
        <div class="screen ${state.selecting ? 'is-selecting' : ''}" id="screen" style="--ratio:${clip.width}/${clip.height}">
          <video id="player" src="${esc(clip.url)}" ${clip.id === 'demo' ? 'poster="./media/desert-run.jpg"' : ''} preload="metadata" playsinline ${state.muted ? 'muted' : ''} aria-label="${esc(clip.name)}"></video>
          <div id="frame-overlay" class="frame-overlay">
            <div id="tracking-box" class="tracking-box" hidden><span class="tracker-label"><i></i><span id="object-label">${esc(clip.object || 'Объект 1')}</span></span><i class="corner nw"></i><i class="corner ne"></i><i class="corner sw"></i><i class="corner se"></i></div>
            <div id="draw-box" class="draw-box" hidden></div>
          </div>
          <span class="screen-badge"><i></i><span id="screen-status">${clip.result ? 'ТРЕКИНГ АКТИВЕН' : 'ВЫБОР ОБЪЕКТА'}</span></span>
          ${state.selecting ? `<div class="screen-tip">${icon('pointer', 15)} Перетащите курсор вокруг объекта</div>` : ''}
          ${state.progress ? progressView() : ''}
        </div>
        <div class="player-bar">
          <div class="transport">
            ${control('previous', 'Предыдущий кадр', 'previous')}
            <button class="play-button" type="button" data-action="play" aria-label="Воспроизвести" title="Воспроизвести">${icon('play', 19)}</button>
            ${control('next', 'Следующий кадр', 'next')}
            <span class="player-divider"></span>
            <div class="time-display"><span id="position">${timecode(clip.time, true)}</span><span>/</span><span>${timecode(clip.duration, true)}</span></div>
          </div>
          <div class="player-tools">
            <button class="icon-btn toggle-overlay ${state.overlay ? 'on' : ''}" data-action="overlay" type="button" aria-label="Показывать рамку трекинга" title="Рамка трекинга" aria-pressed="${state.overlay}">${icon('target', 17)}</button>
            ${control(state.muted ? 'mute' : 'volume', state.muted ? 'Включить звук' : 'Выключить звук', 'mute')}
            ${control('maximize', 'Полноэкранный режим', 'fullscreen')}
          </div>
        </div>
      </section>
      ${timeline()}
      ${chartCard()}
    </div>
    <div class="side-column">
      ${scoreCard()}
      ${eventCard()}
    </div>
  </div>`;
}

function progressView() {
  return `<div class="progress-overlay" role="status"><div class="progress-card"><span class="spinner"></span><strong>Анализ кадров</strong><p id="progress-text">Подготовка видео…</p><progress id="progress-bar" max="100" value="0"></progress>${button('close', 'Отменить', 'cancel-analysis', 'secondary')}</div></div>`;
}

function timeline() {
  const { clip } = state;
  const events = clip.result?.events || [];
  const fraction = 100 * clip.time / clip.duration;
  const thumbs = clip.result?.thumbs || clip.thumbs || [];
  return `<section class="card timeline-card" aria-label="Шкала кадров">
    <div class="card-header"><h2>${icon('film', 17)} Шкала кадров</h2><span class="count-label">${clip.result ? fmt(clip.result.frames.length) + ' кадров' : timecode(clip.duration)}</span></div>
    <div class="timeline-body">
      <div class="ticks">${Array.from({ length: 5 }, (_, i) => `<span>${timecode(clip.duration * i / 4)}</span>`).join('')}</div>
      <div class="timeline-track ${clip.id === 'demo' ? 'demo-track' : ''}" id="timeline-track">
        <input id="scrubber" type="range" aria-label="Позиция в видео" min="0" max="${clip.duration}" step=".01" value="${clip.time}">
        ${clip.id === 'demo' ? '' : `<div class="thumbnail-grid">${thumbs.length ? thumbs.map(thumb => `<img src="${thumb.url}" alt="">`).join('') : '<span>Кадры появятся после анализа</span>'}</div>`}
        <div class="event-rail">${events.map((event, index) => `<button class="event-marker ${event.severity} ${index === state.selectedEvent ? 'current' : ''}" data-action="event" data-index="${index}" style="--at:${100 * event.time / clip.duration}%" title="${timecode(event.time,true)} · ${metrics.find(metric => metric.key === event.key).title}" aria-label="Перейти к аномалии ${timecode(event.time,true)}"></button>`).join('')}</div>
        <div class="playhead" id="playhead" style="--at:${fraction}%"><span></span></div>
      </div>
      <div class="timeline-legend"><span><i class="legend-point high"></i>Сильная аномалия</span><span><i class="legend-point medium"></i>Умеренная аномалия</span></div>
    </div>
  </section>`;
}

function ring(result) {
  const score = result.score;
  const label = score >= 80 ? 'Высокая' : score >= 55 ? 'Средняя' : 'Низкая';
  return `<div class="score-hero"><div class="score-ring" style="--score:${score}%"><div><strong>${score}</strong><small>/ 100</small></div></div>
    <div class="score-copy"><span class="score-rating ${score < 55 ? 'low' : score < 80 ? 'mid' : ''}"><i></i>${label} стабильность</span><p>Сводная оценка по четырём метрикам</p></div></div>`;
}

function scoreCard() {
  const result = state.clip.result;
  return `<section class="card score-card"><div class="card-header"><h2>${icon('chart', 18)} Индекс стабильности</h2>${control('help', 'Как рассчитывается индекс', 'help', 'subtle')}</div>
    ${result ? `${ring(result)}<div class="metric-list">${metrics.map(metric => `<div class="metric-row">
      <span>${icon(metric.icon, 16)}${metric.label}</span><div class="metric-bar" style="--value:${result.scores[metric.key]}%;--metric:${metric.color}"><i></i></div><strong>${result.scores[metric.key]}<small>%</small></strong>
    </div>`).join('')}</div>` : `<div class="empty-state">${icon('target', 28)}<strong>Оценка появится после анализа</strong><p>Выделите объект на видео.</p>${button('target', 'Выбрать объект', 'select-object', 'secondary')}</div>`}
  </section>`;
}

function eventCard() {
  const result = state.clip.result;
  const events = result?.events || [];
  const filtered = events.map((event, index) => ({ ...event, index })).filter(event => state.filter === 'all' || event.severity === state.filter);
  return `<section class="card anomalies-card"><div class="card-header"><h2>${icon('alert', 18)} Аномалии <span class="pill-count">${events.length}</span></h2></div>
    ${events.length ? `<div class="filters" aria-label="Фильтр аномалий">${[['all','Все'],['high','Сильные'],['medium','Умеренные']].map(([id, label]) => `<button type="button" data-action="filter" data-filter="${id}" class="${state.filter === id ? 'active' : ''}" aria-pressed="${state.filter === id}">${label}</button>`).join('')}</div>` : ''}
    ${filtered.length ? `<div class="event-list">${filtered.map(event => {
      const metric = metrics.find(item => item.key === event.key);
      return `<button class="event-row ${event.severity} ${event.index === state.selectedEvent ? 'current' : ''}" data-action="event" data-index="${event.index}" type="button" aria-pressed="${event.index === state.selectedEvent}">
        <span class="event-icon">${icon(metric.icon, 16)}</span>
        <span class="event-name"><strong>${metric.title}</strong><small>${event.severity === 'high' ? 'Сильная' : 'Умеренная'}</small></span>
        <span class="event-time">${timecode(event.time, true)}</span>${icon('chevron', 14)}
      </button>`;
    }).join('')}</div>` : `<div class="empty-state compact">${icon(result ? 'check' : 'alert', 25)}<p>${!result ? 'Результаты появятся после анализа.' : events.length ? 'Нет аномалий этой степени.' : 'Подозрительные изменения не обнаружены.'}</p></div>`}
    ${result ? `<div class="event-footer"><button class="text-button" type="button" data-action="report">Открыть полный отчёт ${icon('arrow', 15)}</button></div>` : ''}
  </section>`;
}

function chartCard() {
  const result = state.clip.result;
  if (!result) return '';
  const series = metrics.slice(0, 3);
  const max = Math.min(1, Math.max(.4, Math.ceil(Math.max(...result.frames.map(f => Math.max(f.shape, f.proportion, f.color))) * 5) / 5));
  const x = time => (48 + time / result.duration * 650).toFixed(1);
  const y = value => (131 - value / max * 105).toFixed(1);
  const labels = [0, .25, .5, .75, 1];
  return `<section class="card chart-card"><div class="card-header"><h2>${icon('chart', 17)} Динамика объекта</h2><div class="chart-legend">${series.map(metric => `<button type="button" data-action="chart-toggle" data-key="${metric.key}" aria-pressed="${!state.chartHidden.has(metric.key)}" style="--metric:${metric.color}"><i></i>${metric.label}</button>`).join('')}</div></div>
    <div class="chart-wrap"><svg id="graph" viewBox="0 0 720 160" role="img" aria-label="График отклонений формы, пропорций и цвета">
      ${labels.map(n => `<path class="grid-line" d="M48 ${y(n * max)}H698"/><text x="37" y="${Number(y(n * max)) + 4}" text-anchor="end">${Math.round(n * max * 100)}%</text>`).join('')}
      ${labels.map(n => `<text x="${x(n * result.duration)}" y="150" text-anchor="middle">${timecode(n * result.duration)}</text>`).join('')}
      ${series.filter(m => !state.chartHidden.has(m.key)).map(metric => `<polyline class="graph-line" stroke="${metric.color}" points="${result.frames.map(f => `${x(f.time)},${y(f[metric.key])}`).join(' ')}"/>`).join('')}
      <path id="graph-cursor" class="graph-cursor" d="M${x(state.clip.time)} 22V132"/>
    </svg></div>
  </section>`;
}

function resultsList() {
  return [demo, ...state.clips.filter(clip => clip.result)];
}

function comparisonPage() {
  const results = resultsList();
  const [left, right] = state.compare.map(id => results.find(clip => clip.id === id));
  return `<section class="card comparison-card"><div class="card-header"><h2>${icon('compare', 19)} Ролики для сравнения</h2></div>
    <div class="compare-inputs">${[0, 1].map(index => `<label>Видео ${index + 1}
      <select id="compare-${index}" data-index="${index}"><option value="">Выберите проанализированный ролик</option>
      ${results.map(clip => `<option value="${esc(clip.id)}" ${state.compare[index] === clip.id ? 'selected' : ''} ${state.compare[1 - index] === clip.id ? 'disabled' : ''}>${esc(clip.model || 'Модель не указана')} · ${esc(clip.name)}</option>`).join('')}</select></label>`).join('')}</div>
    ${left && right ? `<div class="compare-results">
      ${left.id === 'demo' || right.id === 'demo' ? '<p class="compare-note">FrameLens Demo содержит иллюстративные оценки. Для сравнения моделей выберите два своих ролика.</p>' : ''}
      ${Math.abs(left.result.fps - right.result.fps) > .5 ? '<p class="compare-note">У роликов разная частота анализа. Для сопоставимых оценок используйте одинаковую частоту выборки кадров.</p>' : ''}
      <div class="table-scroll"><table><thead><tr><th scope="col">Метрика</th>${[left, right].map(clip => `<th scope="col"><strong>${esc(clip.model || 'Модель не указана')}</strong><small>${esc(clip.name)}</small></th>`).join('')}</tr></thead>
      <tbody>${[
        ['Индекс стабильности', clip => clip.result.score, n => n + ' / 100', true],
        ...metrics.map(metric => [metric.label, clip => clip.result.scores[metric.key], n => n + '%', true]),
        ['Аномалий на 10 секунд', clip => clip.result.events.length / clip.duration * 10, fmt, false],
        ['Всего аномалий', clip => clip.result.events.length, fmt],
        ['Частота анализа, кадр/с', clip => clip.result.fps, fmt],
        ['Длительность', clip => clip.duration, timecode],
      ].map(([label, get, format, high]) => {
        const values = [get(left), get(right)];
        return `<tr><th scope="row">${label}</th>${values.map((value, i) => `<td class="${high === undefined ? '' : (high ? value > values[1 - i] : value < values[1 - i]) ? 'better' : ''}">${format(value)}</td>`).join('')}</tr>`;
      }).join('')}</tbody></table></div>
      <div class="compare-links">${[left, right].map(clip => button('video', 'Открыть ролик', 'open-clip', 'secondary', `data-id="${esc(clip.id)}"`)).join('')}</div>
    </div>` : `<div class="empty-state compare-empty">${icon('compare', 30)}<strong>Выберите два ролика</strong><p>Сравнение использует оценки формы, пропорций, цвета и трекинга.</p></div>`}
  </section>`;
}

function historyPage() {
  return `<section class="card history-card"><div class="card-header"><h2>${icon('history', 19)} Сохранённые анализы</h2><span class="count-label">${state.clips.length}</span></div>
    ${state.clips.length ? `<div class="table-scroll"><table><thead><tr><th scope="col">Видео</th><th scope="col">Модель</th><th scope="col">Стабильность</th><th scope="col">Аномалии</th><th scope="col">Дата</th><th scope="col"><span class="sr-only">Открыть</span></th></tr></thead>
    <tbody>${state.clips.map(clip => `<tr><th scope="row"><span class="history-name">${icon('film', 17)} ${esc(clip.name)}</span></th><td>${esc(clip.model || '—')}</td><td class="better">${clip.result.score} / 100</td><td>${clip.result.events.length}</td><td>${new Intl.DateTimeFormat('ru-RU').format(clip.savedAt)}</td><td>${button('arrow', 'Открыть', 'open-clip', 'secondary', `data-id="${esc(clip.id)}"`)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty-state compare-empty">${icon('history', 30)}<strong>История пока пуста</strong><p>Загрузите видео и запустите первый анализ.</p>${button('upload', 'Загрузить видео', 'upload', 'secondary')}</div>`}
    <div class="history-footer">${button('video', 'Открыть демо-ролик', 'open-clip', 'secondary', 'data-id="demo"')}</div>
  </section>`;
}

function render() {
  const player = $('#player');
  if (player && Number.isFinite(player.duration)) player.pause();
  state.playing = false;
  app.innerHTML = shell();
  if (state.page === 'analyze') connectPlayer();
}

function renderSection(selector, html) {
  const node = $(selector);
  if (node) node.outerHTML = html;
}

function videoRect() {
  const screen = $('#screen');
  const video = $('#player');
  if (!screen || !video) return null;
  const parent = screen.getBoundingClientRect();
  const clip = state.clip;
  const ratio = (video.videoWidth || clip.width) / (video.videoHeight || clip.height);
  const w = Math.min(parent.width, parent.height * ratio);
  const h = w / ratio;
  return { x: (parent.width - w) / 2, y: (parent.height - h) / 2, w, h, parent };
}

function nearestFrameIndex(time) {
  const frames = state.clip.result?.frames;
  if (!frames?.length) return -1;
  let low = 0;
  let high = frames.length - 1;
  while (high - low > 1) {
    const middle = (high + low) >> 1;
    if (frames[middle].time < time) low = middle;
    else high = middle;
  }
  return time - frames[low].time < frames[high].time - time ? low : high;
}

function positionBox(element, region) {
  const area = videoRect();
  if (!element || !region || !area) return;
  Object.assign(element.style, { left: area.x + region.x * area.w + 'px', top: area.y + region.y * area.h + 'px', width: region.w * area.w + 'px', height: region.h * area.h + 'px' });
}

function updateFrame() {
  const { clip } = state;
  const position = $('#position');
  if (!position) return;
  position.textContent = timecode(clip.time, true);
  const ratio = Math.max(0, Math.min(1, clip.time / clip.duration));
  $('#playhead').style.setProperty('--at', 100 * ratio + '%');
  $('#scrubber').value = clip.time;
  const cursor = $('#graph-cursor');
  if (cursor) cursor.setAttribute('d', `M${48 + ratio * 650} 22V132`);
  const box = $('#tracking-box');
  const frame = clip.result?.frames[nearestFrameIndex(clip.time)];
  const region = frame?.region || clip.region;
  box.hidden = !region || !state.overlay || state.selecting || Boolean(state.progress);
  if (!box.hidden) {
    positionBox(box, region);
    box.classList.toggle('weak', (frame?.tracking ?? 0) > .48);
  }
  const status = $('#screen-status');
  if (status) {
    const weak = (frame?.tracking ?? 0) > .48;
    status.textContent = state.selecting ? 'ВЫБОР ОБЪЕКТА' : weak ? 'СЛАБЫЙ ТРЕКИНГ' : clip.result ? 'ТРЕКИНГ АКТИВЕН' : 'ВЫБОР ОБЪЕКТА';
    status.parentElement.classList.toggle('weak', weak);
  }
}

function connectPlayer() {
  const player = $('#player');
  const clip = state.clip;
  player.muted = state.muted;
  player.addEventListener('loadedmetadata', () => {
    if (!player.isConnected) return;
    if (clip.time) player.currentTime = Math.min(clip.time, player.duration);
    updateFrame();
  });
  for (const event of ['timeupdate', 'seeked', 'ended']) {
    player.addEventListener(event, () => {
      if (!player.isConnected || player.seeking) return;
      clip.time = player.currentTime;
      updateFrame();
    });
  }
  const controller = $('.play-button');
  for (const [event, playing, name, label] of [['play', true, 'pause', 'Пауза'], ['pause', false, 'play', 'Воспроизвести']]) {
    player.addEventListener(event, () => {
      if (!player.isConnected) return;
      state.playing = playing;
      controller.innerHTML = icon(name, 19);
      controller.title = label;
      controller.setAttribute('aria-label', label);
    });
  }
  player.addEventListener('error', () => { if (player.isConnected) toast('Не удалось воспроизвести видео.'); });
  const screen = $('#screen');
  const observer = new ResizeObserver(() => {
    if (screen.isConnected) updateFrame();
    else observer.disconnect();
  });
  observer.observe(screen);
  screen.addEventListener('pointerdown', selectStart);
  screen.addEventListener('pointermove', selectMove);
  screen.addEventListener('pointerup', selectEnd);
  screen.addEventListener('lostpointercapture', event => {
    if (state.drag?.id !== event.pointerId) return;
    state.drag = null;
    $('#draw-box').hidden = true;
  });
  updateFrame();
}

function jump(value, pause = false) {
  const player = $('#player');
  const clip = state.clip;
  clip.time = Math.min(clip.duration, Math.max(0, value));
  if (player && player.readyState >= 1) {
    if (pause) player.pause();
    player.currentTime = clip.time;
  }
  updateFrame();
}

function stepFrame(direction) {
  if (state.progress) return;
  const { time, sampleRate, result } = state.clip;
  if (!result) { jump(time + direction / sampleRate, true); return; }
  const current = nearestFrameIndex(time);
  const sample = result.frames[current];
  const ahead = direction * (sample.time - time) > .001;
  const index = Math.min(result.frames.length - 1, Math.max(0, current + (ahead ? 0 : direction)));
  jump(result.frames[index].time, true);
}

function eventJump(index) {
  const event = state.clip.result?.events[index];
  if (!event) return;
  state.selectedEvent = index;
  jump(event.time, true);
  renderSection('.anomalies-card', eventCard());
  document.querySelectorAll('.event-marker').forEach((marker, i) => marker.classList.toggle('current', i === index));
}

function chooseRegion() {
  if (state.progress) return;
  if (state.selecting) {
    state.selecting = false;
    state.selectionFrom = null;
  } else {
    state.selecting = true;
    state.selectionFrom = state.clip.time;
  }
  render();
}

function point(event) {
  const { parent, x, y, w, h } = videoRect();
  const clamp = value => Math.min(1, Math.max(0, value));
  const clientX = event.clientX - parent.left - x;
  const clientY = event.clientY - parent.top - y;
  return { x: clamp(clientX / w), y: clamp(clientY / h), inside: clientX >= 0 && clientY >= 0 && clientX <= w && clientY <= h };
}

function selectStart(event) {
  if (!state.selecting || state.drag || event.button !== 0 || state.progress) return;
  const player = $('#player');
  if (player.readyState < 2 || player.seeking) {
    toast('Подождите, пока кадр загрузится.');
    return;
  }
  const start = point(event);
  if (!start.inside) return;
  event.preventDefault();
  state.drag = { ...start, id: event.pointerId };
  event.currentTarget.setPointerCapture(event.pointerId);
  $('#player').pause();
}

function selection(event) {
  const end = point(event);
  const start = state.drag;
  return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: Math.abs(start.x - end.x), h: Math.abs(start.y - end.y) };
}

function selectMove(event) {
  if (state.drag?.id !== event.pointerId) return;
  const box = $('#draw-box');
  box.hidden = false;
  positionBox(box, selection(event));
}

function selectEnd(event) {
  if (state.drag?.id !== event.pointerId) return;
  const region = selection(event);
  state.drag = null;
  try {
    subjectDimensions(state.clip.width, state.clip.height, region);
  } catch (error) {
    $('#draw-box').hidden = true;
    toast(error.message);
    return;
  }
  state.selectionFrom = state.clip.time;
  selectDialog(region);
}

function openDialog(content, title, iconName) {
  dialog.innerHTML = `<div class="dialog-header"><div><span class="dialog-icon">${icon(iconName, 21)}</span><h2 id="dialog-title">${title}</h2></div>${control('close', 'Закрыть', 'close-dialog')}</div>${content}`;
  if (!dialog.open) dialog.showModal();
}

function uploadDialog(file) {
  state.pending = null;
  openDialog(`<form id="upload-form">
    <label class="dropzone" id="dropzone">${icon('upload', 27)}<strong id="file-name">Выбрать видеофайл</strong><span id="file-hint">Перетащите сюда MP4, WebM или MOV</span>
      <input id="file-input" type="file" accept="video/*,.mp4,.webm,.mov,.m4v,.ogv" aria-label="Выбрать видеофайл">
    </label>
    <label class="field">Генеративная модель <small>необязательно</small><input name="model" type="text" maxlength="80" placeholder="Например, Veo 3"></label>
    <p class="form-error" id="upload-error" role="alert" hidden></p>
    <div class="dialog-actions">${button('close', 'Отмена', 'close-dialog', 'secondary')}<button id="upload-submit" class="btn primary" type="submit" disabled>${icon('arrow', 16)}<span>Открыть видео</span></button></div>
  </form>`, 'Загрузить видео', 'upload');
  if (file) setFile(file);
}

function setFile(file) {
  if (!file) return;
  uploadOperation?.abort();
  const error = $('#upload-error');
  const submit = $('#upload-submit');
  submit.querySelector('span').textContent = 'Открыть видео';
  const validType = file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv|mkv|avi)$/i.test(file.name);
  if (!validType || file.size === 0) {
    state.pending = null;
    $('#file-name').textContent = 'Выбрать видеофайл';
    $('#file-hint').textContent = 'Перетащите сюда MP4, WebM или MOV';
    submit.disabled = true;
    error.hidden = false;
    error.textContent = validType ? 'Видеофайл пуст.' : 'Выберите видеофайл, например MP4 или WebM.';
    return;
  }
  state.pending = file;
  $('#file-name').textContent = file.name;
  $('#file-hint').textContent = fmt(file.size / (1024 * 1024)) + ' МБ · нажмите, чтобы заменить';
  error.hidden = true;
  submit.disabled = false;
}

async function upload(form) {
  const file = state.pending;
  if (!file || (uploadOperation && !uploadOperation.signal.aborted)) return;
  const controller = new AbortController();
  uploadOperation = controller;
  const model = new FormData(form).get('model').trim();
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  const submit = $('#upload-submit');
  submit.disabled = true;
  submit.querySelector('span').textContent = 'Читаем видео…';
  $('#upload-error').hidden = true;
  let opened = false;
  try {
    await loadVideo(video, url, controller.signal);
    if (!form.isConnected || !dialog.open || controller.signal.aborted) return;
    const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('');
    dialog.close();
    showClip({ id, name: file.name, model, object: '', file, url, width: video.videoWidth, height: video.videoHeight, duration: video.duration, time: 0, sampleRate: 8 }, true);
    opened = true;
  } catch (error) {
    if (!form.isConnected || !dialog.open || controller.signal.aborted) return;
    $('#upload-error').textContent = error.message;
    $('#upload-error').hidden = false;
    submit.disabled = false;
    submit.querySelector('span').textContent = 'Открыть видео';
  } finally {
    if (uploadOperation === controller) uploadOperation = undefined;
    if (!opened) URL.revokeObjectURL(url);
    video.removeAttribute('src');
    video.load();
  }
}

function selectDialog(region) {
  const clip = state.clip;
  openDialog(`<form id="select-form">
    <p class="dialog-description">Кадр <strong>${timecode(state.selectionFrom, true)}</strong> станет опорным для анализа.</p>
    <label class="field">Название объекта<input name="object" type="text" maxlength="60" value="${esc(clip.object)}" placeholder="Объект 1"></label>
    <label class="field">Частота анализа<select name="rate">${[4, 8, 12].map(rate => `<option value="${rate}" ${rate === (clip.sampleRate === 24 ? 8 : clip.sampleRate) ? 'selected' : ''}>${rate} кадр/с${rate === 8 ? ' · стандартная' : ''}</option>`).join('')}</select></label>
    <p class="field-note">Длинные ролики анализируются по выборке до 900 кадров плюс опорный кадр.</p>
    <div class="dialog-actions">${button('close', 'Отмена', 'close-dialog', 'secondary')}<button class="btn primary" type="submit">${icon('play', 16)}<span>Запустить анализ</span></button></div>
  </form>`, 'Настроить анализ', 'target');
  const form = $('#select-form');
  const submit = form.querySelector('button[type="submit"]');
  // Some touch browsers suppress the synthesized click after a drag opens a modal.
  submit.addEventListener('touchend', event => {
    if (!event.cancelable || event.touches.length || event.changedTouches.length !== 1) return;
    const touch = event.changedTouches[0];
    if (!submit.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
    event.preventDefault();
    form.requestSubmit(submit);
  }, { passive: false });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const anchor = state.selectionFrom;
    dialog.close();
    runAnalysis(region, anchor, fields.get('object').trim() || 'Объект 1', Number(fields.get('rate')));
  });
}

async function runAnalysis(region, anchor, object, sampleRate) {
  const clip = state.clip;
  const controller = new AbortController();
  state.progress = controller;
  state.selecting = false;
  render();
  try {
    const result = await analyzeVideo({
      url: clip.url, region, anchorTime: anchor, fps: sampleRate, signal: controller.signal,
      onProgress(fraction, count, total) {
        const bar = $('#progress-bar');
        if (!bar || state.progress !== controller) return;
        bar.value = Math.round(fraction * 100);
        $('#progress-text').textContent = `${count} из ${total} кадров · ${bar.value}%`;
      },
    });
    controller.signal.throwIfAborted();
    const cancel = $('.progress-card [data-action="cancel-analysis"]');
    if (cancel) cancel.disabled = true;
    const status = $('#progress-text');
    if (status) status.textContent = 'Сохраняем отчёт…';
    const updated = { ...clip, region, anchor: result.anchor, object, sampleRate, result, time: result.anchor, savedAt: Date.now() };
    if (clip.id === 'demo') {
      updated.id = 'demo-custom';
      updated.model = 'FrameLens Demo';
    }
    state.clip = updated;
    state.selectedEvent = -1;
    state.filter = 'all';
    state.clips = [updated, ...state.clips.filter(item => item.id !== updated.id)];
    try {
      await saveClip(updated);
      toast('Анализ завершён. Отчёт готов.');
    } catch {
      toast('Отчёт готов, но браузер не смог сохранить его в истории.');
    }
  } catch (error) {
    if (error.name !== 'AbortError') toast(error.message || 'Не удалось завершить анализ.');
  } finally {
    if (state.progress === controller) {
      state.progress = null;
      render();
    }
  }
}

function showClip(clip, selecting = false) {
  if (state.progress) {
    toast('Дождитесь завершения анализа или отмените его.');
    return;
  }
  const lastUrl = state.clip.url;
  if (lastUrl !== clip.url && lastUrl?.startsWith('blob:')) URL.revokeObjectURL(lastUrl);
  state.clip = { ...clip, url: clip.url || URL.createObjectURL(clip.file) };
  state.page = 'analyze';
  state.filter = 'all';
  state.selectedEvent = clip.id === 'demo' ? 0 : -1;
  state.selecting = selecting;
  state.selectionFrom = selecting ? clip.time : null;
  if (location.hash !== '#analyze') location.hash = '#analyze';
  render();
}

function reportDialog() {
  const clip = state.clip;
  if (!clip.result) return;
  const result = clip.result;
  openDialog(`<div class="report-preview">
    <h3>${esc(clip.name)}</h3><p>${esc(clip.model || 'Модель не указана')} · ${esc(clip.object)} · ${result.frames.length} кадров · ${fmt(result.fps)} кадр/с</p>
    ${clip.id === 'demo' ? '<p class="report-note">Отчёт демонстрирует формат результатов. Оценки и события в нём иллюстративные.</p>' : ''}
    <div class="report-summary"><div><strong>${result.score}</strong><span>Индекс стабильности</span></div><div><strong>${result.events.length}</strong><span>Аномалии</span></div></div>
    <ul class="report-events">${result.events.length ? result.events.map(event => `<li><span>${timecode(event.time, true)}</span> ${metrics.find(metric => metric.key === event.key).title} <small>${event.severity === 'high' ? 'Сильная' : 'Умеренная'}</small></li>`).join('') : '<li>Подозрительных изменений не обнаружено.</li>'}</ul>
    </div><div class="dialog-actions">${button('download', 'Кадры CSV', 'csv', 'secondary')}${button('download', 'Скачать отчёт', 'html', 'primary')}</div>`, 'Отчёт об анализе', 'file');
}

function download(content, type, extension) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = state.clip.name.replace(/\.[^.]+$/, '') + '-framelens.' + extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Файл отчёта готов.');
}

function exportCsv() {
  const { result } = state.clip;
  if (!result) return;
  const header = 'frame,time_s,shape_delta,proportion_delta,color_delta,tracking_loss,region_x,region_y,region_width,region_height';
  const rows = result.frames.map((frame, i) => [i + 1, frame.time, frame.shape, frame.proportion, frame.color, frame.tracking, frame.region.x, frame.region.y, frame.region.w, frame.region.h].map((n, j) => j ? n.toFixed(4) : n).join(','));
  download([header, ...rows].join('\n'), 'text/csv;charset=utf-8', 'csv');
}

function exportHtml() {
  const clip = state.clip;
  const result = clip.result;
  if (!result) return;
  const events = result.events.map(event => `<tr><td>${timecode(event.time, true)}</td><td>${timecode(event.start, true)}–${timecode(event.end, true)}</td><td>${metrics.find(metric => metric.key === event.key).title}</td><td>${event.severity === 'high' ? 'Сильная' : 'Умеренная'}</td><td>${fmt(event.value * 100)}%</td></tr>`).join('');
  download(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Отчёт FrameLens</title>
  <style>body{max-width:900px;margin:40px auto;padding:0 24px;font:16px/1.6 system-ui;color:#231e18}h1,h2{line-height:1.2}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:10px;border-bottom:1px solid #e2ddd4}strong{color:#865300}</style>
  <h1>FrameLens — отчёт об анализе</h1><p><strong>${esc(clip.name)}</strong></p><p>Модель: ${esc(clip.model || 'не указана')}<br>Объект: ${esc(clip.object)}<br>Разрешение: ${clip.width} × ${clip.height}<br>Длительность: ${timecode(clip.duration,true)}<br>Разобрано кадров: ${result.frames.length} (${fmt(result.fps)} кадр/с)<br>Опорный момент: ${timecode(result.anchor,true)}</p>
  ${clip.id === 'demo' ? '<p>Демонстрационные оценки и события иллюстративны.</p>' : ''}
  <h2>Индекс стабильности — ${result.score} / 100</h2><ul>${metrics.map(metric => `<li>${metric.label}: ${result.scores[metric.key]}%</li>`).join('')}</ul>
  <h2>Аномалии — ${result.events.length}</h2>${events ? `<table><thead><tr><th>Пик</th><th>Интервал</th><th>Тип</th><th>Степень</th><th>Отклонение</th></tr></thead><tbody>${events}</tbody></table>` : '<p>Подозрительные изменения не обнаружены.</p>'}
  <h2>Метод</h2><p>Трекинг по визуальному сходству выбранной области. Метрики оценивают края, соотношение сторон рамки и средний цвет. Индекс взвешивает форму (32%), пропорции (23%), цвет (20%) и трекинг (25%). Форма, пропорции и цвет оцениваются по кадрам с надёжным трекингом. Потеря объекта снижает общий индекс. Ракурс, освещение, перекрытия и монтажные склейки могут влиять на результат.</p></html>`, 'text/html;charset=utf-8', 'html');
}

function helpDialog() {
  openDialog(`<div class="help-content"><ol>
    <li><strong>Загрузите видео.</strong> Укажите генеративную модель, чтобы её название было видно при сравнении.</li>
    <li><strong>Выберите объект.</strong> Остановитесь на кадре, где объект хорошо виден, и обведите его прямоугольником.</li>
    <li><strong>Запустите анализ.</strong> Плеер покажет положение объекта. Нажмите на событие, чтобы увидеть кадр с изменением.</li>
    <li><strong>Откройте отчёт или сравнение.</strong> Для сравнения выберите два сохранённых анализа.</li>
  </ol><p>Индекс учитывает форму, пропорции, цвет и долю кадров с надёжным трекингом. Изменения ракурса и света также могут вызвать срабатывания.</p></div><div class="dialog-actions">${button('check', 'Понятно', 'close-dialog', 'primary')}</div>`, 'Как это работает', 'help');
}

const actions = {
  upload: () => state.progress ? toast('Дождитесь завершения анализа или отмените его.') : uploadDialog(),
  'close-dialog': () => { uploadOperation?.abort(); dialog.close(); },
  help: helpDialog,
  report: reportDialog,
  csv: exportCsv,
  html: exportHtml,
  'select-object': chooseRegion,
  'cancel-analysis': () => state.progress?.abort(),
  event: node => eventJump(Number(node.dataset.index)),
  filter: node => {
    state.filter = node.dataset.filter;
    renderSection('.anomalies-card', eventCard());
    document.querySelector(`.filters [data-filter="${state.filter}"]`)?.focus();
  },
  'chart-toggle': node => {
    const key = node.dataset.key;
    if (state.chartHidden.has(key)) state.chartHidden.delete(key);
    else state.chartHidden.add(key);
    renderSection('.chart-card', chartCard());
    document.querySelector(`.chart-legend [data-key="${key}"]`)?.focus();
  },
  'open-clip': node => {
    const clip = resultsList().find(item => item.id === node.dataset.id);
    if (clip) showClip({ ...clip, url: clip.file ? undefined : clip.url || demo.url });
  },
  play: () => {
    const player = $('#player');
    if (!player || state.selecting || state.progress) return;
    if (player.paused) player.play().catch(() => toast('Не удалось воспроизвести видео.'));
    else player.pause();
  },
  previous: () => stepFrame(-1),
  next: () => stepFrame(1),
  mute: node => {
    const player = $('#player');
    state.muted = !state.muted;
    player.muted = state.muted;
    const label = state.muted ? 'Включить звук' : 'Выключить звук';
    node.innerHTML = icon(state.muted ? 'mute' : 'volume', 17);
    node.title = label;
    node.setAttribute('aria-label', label);
  },
  overlay: node => {
    state.overlay = !state.overlay;
    node.classList.toggle('on', state.overlay);
    node.setAttribute('aria-pressed', String(state.overlay));
    updateFrame();
  },
  fullscreen: () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else {
      const screen = $('#screen');
      if (!screen.requestFullscreen) { toast('Браузер не поддерживает полноэкранный режим.'); return; }
      screen.requestFullscreen().catch(() => toast('Не удалось открыть полноэкранный режим.'));
    }
  },
};

document.addEventListener('click', event => {
  const action = event.target.closest('[data-action]');
  if (action) {
    actions[action.dataset.action]?.(action);
    return;
  }
  const graph = event.target.closest('#graph');
  if (!graph || state.progress) return;
  const rect = graph.getBoundingClientRect();
  jump((720 * (event.clientX - rect.left) / rect.width - 48) / 650 * state.clip.duration, true);
});

document.addEventListener('submit', event => {
  if (event.target.id !== 'upload-form') return;
  event.preventDefault();
  upload(event.target);
});

document.addEventListener('change', event => {
  if (event.target.id === 'file-input') setFile(event.target.files[0]);
  if (event.target.id.startsWith('compare-')) {
    const index = Number(event.target.dataset.index);
    state.compare[index] = event.target.value;
    $('#page-content').innerHTML = comparisonPage();
    $('#compare-' + index)?.focus();
  }
});

document.addEventListener('input', event => {
  if (event.target.id === 'scrubber' && !state.progress) jump(Number(event.target.value), true);
});

for (const eventName of ['dragover', 'dragleave', 'drop']) {
  document.addEventListener(eventName, event => {
    if (!Array.from(event.dataTransfer?.types || []).includes('Files')) return;
    event.preventDefault();
    const dropzone = event.target.closest('#dropzone');
    if (dropzone) dropzone.classList.toggle('dragging', eventName === 'dragover');
    if (eventName !== 'drop') return;
    if (state.progress) { toast('Дождитесь завершения анализа или отмените его.'); return; }
    if (!event.dataTransfer.files.length) return;
    if (dropzone) setFile(event.dataTransfer.files[0]);
    else if (!dialog.open) uploadDialog(event.dataTransfer.files[0]);
  });
}

document.addEventListener('keydown', event => {
  if (dialog.open || state.page !== 'analyze' || state.progress || event.target.closest('button,input,select,a,textarea')) return;
  if (event.code === 'Space') { event.preventDefault(); actions.play(); }
  if (event.key === 'ArrowLeft') { event.preventDefault(); actions.previous(); }
  if (event.key === 'ArrowRight') { event.preventDefault(); actions.next(); }
  if (event.key === 'Escape' && state.selecting) chooseRegion();
});

dialog.addEventListener('cancel', () => uploadOperation?.abort());
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  const drawBox = $('#draw-box');
  if (drawBox) drawBox.hidden = true;
});

function route() {
  const hash = location.hash.slice(1);
  const page = Object.hasOwn(pages, hash) ? hash : 'analyze';
  if (state.progress && page !== 'analyze') {
    location.hash = '#analyze';
    toast('Дождитесь завершения анализа или отмените его.');
    return;
  }
  if (state.page === page && app.innerHTML) return;
  state.page = page;
  render();
}

window.addEventListener('hashchange', route);
route();

savedClips().then(clips => {
  const merged = new Map([...clips, ...state.clips].map(clip => [clip.id, clip]));
  state.clips = [...merged.values()].sort((a, b) => b.savedAt - a.savedAt);
  if (state.page === 'history') $('#page-content').innerHTML = historyPage();
  if (state.page === 'compare') $('#page-content').innerHTML = comparisonPage();
}).catch(() => {});
