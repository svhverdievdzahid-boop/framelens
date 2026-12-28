import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export async function startServer() {
  const child = spawn(process.execPath, [fileURLToPath(new URL('../server.mjs', import.meta.url))], {
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const lines = createInterface({ input: child.stdout });
  const exited = once(child, 'exit');
  let timeout;
  async function close() {
    lines.close();
    if (child.exitCode === null && !child.killed) child.kill();
    await exited;
  }
  try {
    const line = await Promise.race([
      once(lines, 'line').then(([line]) => line),
      exited.then(([code]) => { throw new Error('FrameLens server exited with code ' + code); }),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('FrameLens did not start.')), 10000); }),
    ]);
    const port = /port (\d+)$/.exec(line)?.[1];
    if (!port || port === '0') throw new Error(line);
    return { url: 'http://127.0.0.1:' + port, close };
  } catch (error) {
    await close();
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
