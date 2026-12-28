# FrameLens

FrameLens is a browser-based tool for measuring how consistently a selected object appears across an AI-generated video. It tracks the object, flags changes in shape, proportions, and color, and links each finding to the timeline for review. All uploaded video processing and report storage happen in the browser.

[Документация на русском](README.ru.md)

![FrameLens running its built-in demo, with a car selected in the video and the stability score, frame timeline, and anomalies visible](docs/dashboard.png)

## Try it locally

Start the app with Node.js 18 or later. No runtime packages are required.

```sh
npm start
```

Open [localhost:3000](http://localhost:3000). The built-in video uses AI-generated artwork and illustrative results to demonstrate the interface. Select the object again and run the analysis to generate measured results.

1. Upload a video, optionally entering the generating model.
2. Pause on a clear frame and draw a box around the subject.
3. Run the analysis and select a timeline marker or anomaly to inspect the corresponding moment.
4. Download the HTML report or frame-level CSV. Use **Compare models** to view two saved analyses side by side.

The interface is in Russian. **Анализ видео** opens the analysis, **Сравнение моделей** opens the comparison, and **История** opens previously analyzed clips. Videos and results are retained in this browser’s IndexedDB.

## How it works

- A video element decodes the source. The analyzer samples frames around a reference frame and reads pixels through Canvas.
- The tracker matches the luminance template at multiple scales using normalized cross-correlation. The search expands across the frame when it loses the subject, so it can recover after an occlusion or a jump in position.
- Anomaly checks use edge profiles for shape, the tracked region’s aspect ratio for proportions, and luminance and chroma for color. Shape, proportions, color, and tracking contribute 32%, 23%, 20%, and 25% to the stability calculation. Losing track of the object discounts the result in proportion to the affected part of the clip.
- The comparison view includes stability, per-metric scores, and anomalies per ten seconds. The model name comes from the uploader. To compare generators, use comparable scenes and a consistent sampling rate.

FrameLens evaluates the selected object’s visual consistency. Lighting changes, perspective shifts, occlusions, and cuts can affect its measurements. Sampling is capped at 900 frames plus a reference frame, so a brief change can fall between samples. The browser must support the input codec. MP4 with H.264 and WebM are good starting formats.

## Reproduce the checks

Use Node.js 20 or later and FFmpeg 6 or later with H.264, VP8/VP9, and AAC support.

```sh
npm ci
npx playwright install chromium
npm run check
npm test
```

The suite generates 26 test files, including MP4, WebM, and MOV, portrait and rotated footage, 1080p and 4K, variable-frame-rate footage, and invalid inputs. It checks anomaly detection against controlled changes and exercises upload, cancellation, reporting, history, and comparison in Chromium and Firefox. Chromium also tests the mobile touch workflow.

To use a system Chromium, set `CHROMIUM_PATH` to its executable. For the Firefox suite, run `npx playwright install firefox` followed by `TEST_BROWSER=firefox npm test`.
