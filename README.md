# FrameLens

If a car in a generated video changes shape halfway through a shot, FrameLens helps you find the frames where it happened. Draw a box around the car, run the analysis, and click a flag on the timeline to inspect the change. The same workflow works for any object with enough visible detail to track.

FrameLens runs in the browser. You can download an HTML report or the frame-by-frame measurements as a CSV. Videos and saved analyses stay in your browser’s IndexedDB.

[Документация на русском](README.ru.md)

![A car selected in FrameLens, with flagged moments on the timeline and a stability score beside the video](docs/dashboard.png)

## Run it

Open a terminal in the project folder with Node.js 18 or later and run `npm start`. The app uses no runtime dependencies. Open [localhost:3000](http://localhost:3000).

The app opens with a demo made from AI-generated artwork. The demo scores are illustrative. To produce measured results, select the car and run the analysis.

- **Анализ видео** is the analysis view. Upload a clip, pause on a clear frame, and draw a box around the object.
- **История** contains saved analyses for this browser.
- **Сравнение моделей** compares two saved analyses, including the stability scores and anomalies per ten seconds. Enter the model names when uploading the clips. Comparable scenes and sampling rates make the results easier to interpret.

## What gets measured

The browser decodes the video and the analyzer samples up to 900 frames plus the reference frame. It tracks the box by matching its brightness pattern at several scales with normalized cross-correlation. If a match is lost, it searches a wider area to try to find the object again.

The analyzer measures edges for shape, box aspect ratio for proportions, and brightness and chroma for color. Shape, proportions, color, and tracking account for 32%, 23%, 20%, and 25% of the stability calculation. The overall score drops when the tracker loses the object.

A lighting change, a new camera angle, or a cut can also produce a flag. Brief changes can fall between sampled frames. Use the timeline to judge what caused each flag. The browser must support the video’s codec. H.264 MP4 and WebM are good starting points.

## Run the tests

Use Node.js 20 or later and FFmpeg 6 or later with H.264, VP8/VP9, and AAC support.

```sh
npm ci
npx playwright install chromium
npm run check
npm test
```

The suite generates 26 test files. Some contain known changes in color, shape, or aspect ratio. Others exercise rotated and 4K footage, variable frame rates, missing WebM duration metadata, and invalid input. The browser tests also cover upload, cancellation, report exports, history, and comparison. Chromium includes a mobile touch test.

To use an installed Chromium, point `CHROMIUM_PATH` at its executable. To test Firefox, run `npx playwright install firefox` and then `TEST_BROWSER=firefox npm test`.
