import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';

export const matrix = [
  { name: 'stable-h264' },
  { name: 'portrait-vp8', width: 144, height: 256, extension: 'webm', codec: 'libvpx', fps: 15 },
  { name: 'square-vp9', width: 192, height: 192, extension: 'webm', codec: 'libvpx-vp9', fps: 30 },
  { name: 'wide-1080p', scale: '1920:1080', fps: 30 },
  { name: 'vertical-4k', width: 144, height: 256, scale: '2160:3840', fps: 6, duration: 1.5 },
  { name: 'quicktime', extension: 'mov', fps: 25 },
  { name: 'phone-rotation', extension: 'mov', rotation: 90, fps: 25 },
  { name: 'low-fps', fps: 2 },
  { name: 'variable-fps', filter: "select='not(mod(n,2))+not(mod(n,5))'" },
  { name: 'late-anchor', anchor: 2.5 },
  { name: 'color-change', mode: 'color' },
  { name: 'separated-color-flashes', mode: 'flashes' },
  { name: 'shape-change', mode: 'shape' },
  { name: 'stretch', mode: 'stretch' },
  { name: 'brief-occlusion', mode: 'occlusion' },
  { name: 'occlusion-relocation', mode: 'relocation' },
  { name: 'cut-away', mode: 'cut' },
  { name: 'fast-motion', mode: 'fast' },
  { name: 'small-subject', width: 288, height: 192, mode: 'small' },
  { name: 'flat-field', mode: 'flat' },
  { name: 'single-frame', fps: 24, duration: 1 / 24 },
  { name: 'audio-only', extension: 'm4a' },
  { name: 'missing-webm-duration', extension: 'webm', codec: 'libvpx', mux: ['-live', '1'] },
  { name: 'corrupt-video' },
  { name: 'empty-video' },
  { name: 'long-low-fps', duration: 116, fps: 1, width: 144, height: 96, mode: 'stationary' },
];

const background = [39, 43, 49];
const objectColors = {
  normal: [203, 77, 48],
  shifted: [62, 195, 215],
  dark: [21, 24, 32],
  light: [224, 225, 211],
};

function subject(fixture, time) {
  const { width = 256, height = 144, duration = 3.5, mode } = fixture;
  const short = Math.min(width, height);
  const pulse = Math.max(0, Math.min(1, (time - .9) / .45, (2.7 - time) / .45));
  const baseW = (mode === 'small' ? .075 : .40) * short;
  const baseH = (mode === 'small' ? .079 : .37) * short;
  const travel = mode === 'stationary' ? 0 : Math.min(time, duration) * (mode === 'fast' ? .15 : .055);
  const relocated = mode === 'relocation' && time >= 1.9;
  const x = (relocated ? .70 : .28 + travel) * width;
  const y = (relocated ? .66 : .49) * height + Math.sin(time * 2.2) * (mode === 'stationary' ? 0 : short * .019);
  const w = mode === 'stretch' ? baseW * (1 + .40 * pulse) : baseW;
  const h = mode === 'stretch' ? baseH * (1 - .08 * pulse) : baseH;
  const hidden = mode === 'flat' || (mode === 'cut' && time >= .65) ||
    (mode === 'occlusion' && time >= 1.14 && time < 1.69) ||
    (mode === 'relocation' && time >= 1.03 && time < 1.9);
  return { x, y, w, h, hidden, altered: mode === 'shape' && pulse > .5, shifted: (mode === 'color' && pulse > .25) || (mode === 'flashes' && ((time > .65 && time < 1.03) || (time > 1.8 && time < 2.22))) };
}

export function regionAt(fixture, time = 0) {
  const { width = 256, height = 144 } = fixture;
  const { x, y, w, h } = subject(fixture, time);
  const region = { x: (x - w * .56) / width, y: (y - h * .56) / height, w: w * 1.12 / width, h: h * 1.12 / height };
  return fixture.rotation ? { x: region.y, y: 1 - region.x - region.w, w: region.h, h: region.w } : region;
}

function bitmap(fixture, time, output, offset) {
  const { width = 256, height = 144 } = fixture;
  const { x, y, w, h, hidden, altered, shifted } = subject(fixture, time);
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const u = (col - x) / w + .5;
      const v = (row - y) / h + .5;
      let color = background;
      if (fixture.mode !== 'flat' && ((col % 35 === 0) || (row % 33 === 0))) color = [48, 51, 57];
      if (!hidden && u >= 0 && u <= 1 && v >= 0 && v <= 1 && !(altered && u > .57 && v < .47)) {
        color = shifted ? objectColors.shifted : objectColors.normal;
        if (u > .09 && u < .31 && v > .16 && v < .86) color = objectColors.light;
        if ((u - .70) ** 2 + (v - .53) ** 2 < .051) color = objectColors.dark;
        if ((u - .70) ** 2 + (v - .53) ** 2 < .009) color = objectColors.light;
        if (altered && u > .41 && v > .60) color = objectColors.light;
      }
      output[offset++] = color[0];
      output[offset++] = color[1];
      output[offset++] = color[2];
    }
  }
}

function ffmpeg(params, input) {
  const run = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...params], {
    input, maxBuffer: 8 * 1024 * 1024,
  });
  if (run.error) throw run.error;
  if (run.status !== 0) throw new Error(String(run.stderr));
}

export async function createFixture(directory, fixture) {
  const { name, width = 256, height = 144, fps = 24, duration = 3.5, extension = 'mp4', codec = 'libx264', scale, filter, rotation, mux = [] } = fixture;
  const file = join(directory, name + '.' + extension);
  if (name === 'empty-video' || name === 'corrupt-video') {
    await writeFile(file, name === 'empty-video' ? '' : 'invalid container data');
    return file;
  }
  if (name === 'audio-only') {
    ffmpeg(['-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', '1', '-c:a', 'aac', file]);
    return file;
  }
  const length = Math.max(1, Math.round(fps * duration));
  const size = width * height * 3;
  const pixels = Buffer.allocUnsafe(length * size);
  for (let i = 0; i < length; i++) bitmap(fixture, i / fps, pixels, i * size);
  const filters = [scale && 'scale=' + scale, filter].filter(Boolean);
  const encoded = rotation ? join(directory, name + '-unrotated.' + extension) : file;
  ffmpeg([
    '-f', 'rawvideo', '-pixel_format', 'rgb24', '-video_size', width + 'x' + height, '-framerate', String(fps), '-i', 'pipe:0',
    '-filter_threads', '2', ...(filters.length ? ['-vf', filters.join(',')] : []), ...(filter ? ['-fps_mode', 'vfr'] : []),
    '-c:v', codec, '-pix_fmt', 'yuv420p', '-threads', '2',
    ...(codec === 'libx264' ? ['-preset', 'ultrafast', '-crf', '20', '-movflags', '+faststart'] : ['-crf', '16', '-b:v', '0']),
    ...mux, encoded,
  ], pixels);
  if (rotation) ffmpeg(['-display_rotation', String(rotation), '-i', encoded, '-c', 'copy', file]);
  return file;
}
