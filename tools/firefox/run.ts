// Checks the built app in the Firefox of this computer: `npm run check:firefox`. The unit tests run without a browser, and the app is mostly tried in
// Chromium, but Firefox differs, as when it empties the arrays of a sound that plays (decision 133). This serves dist/ with a page that tries the app
// (page.ts), opens it in a Firefox without a window and with an empty profile of its own, so the user's is never touched, and prints what the page reports.
// Set FIREFOX to the path of the program if it is not found. Run by Node itself (22.18 or newer), which reads TypeScript.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { transformWithEsbuild } from 'vite';

/** The built app: dist/, or the folder given, as in `node tools/firefox/run.ts some/other/build`. */
const DIST = resolve(process.argv[2] ?? join(import.meta.dirname, '../../dist'));
/** How long the page may take, in milliseconds. */
const PATIENCE = 110_000;
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
/** Sound may start without a click, and nothing of the browser itself gets in the way or calls home. */
const PREFS = { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0, 'browser.shell.checkDefaultBrowser': false, 'browser.aboutwelcome.enabled': false, 'datareporting.policy.dataSubmissionEnabled': false, 'app.update.enabled': false, 'app.normandy.enabled': false };

/** What the page sends: one check, or that it is through. */
interface Report { name?: string; problem?: string; done?: boolean }

/** Where Firefox is on this computer, or undefined. */
function firefoxPath(): string | undefined {
  if (process.env.FIREFOX) return process.env.FIREFOX;
  const windows = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].flatMap(d => (d ? [join(d, 'Mozilla Firefox', 'firefox.exe')] : []));
  const found = [...windows, '/Applications/Firefox.app/Contents/MacOS/firefox', '/usr/bin/firefox', '/usr/local/bin/firefox', '/snap/bin/firefox'].find(p => existsSync(p));
  return found;
}

/** Serves dist/ and the page of checks, and passes on what the page reports. */
class CheckServer {
  #server = createServer((req, res) => void this.#answer(req, res));
  #script: string;
  #heard: (r: Report) => void;

  constructor(script: string, heard: (r: Report) => void) { this.#script = script; this.#heard = heard; }

  /** Starts on a free port of this computer only, and gives the address of the page. */
  open(): Promise<string> {
    return new Promise(ready => this.#server.listen(0, '127.0.0.1', () => ready(`http://localhost:${(this.#server.address() as AddressInfo).port}/check/`)));
  }

  close() { this.#server.closeAllConnections(); this.#server.close(); }

  async #answer(req: IncomingMessage, res: ServerResponse) {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    const send = (body: string | Buffer, type: string) => res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body);
    if (path === '/check/report') {
      const parts: Buffer[] = [];
      for await (const part of req) parts.push(part as Buffer);
      res.writeHead(204).end();
      this.#heard(JSON.parse(Buffer.concat(parts).toString()) as Report);
    } else if (path === '/check/') send('<!doctype html><meta charset="utf-8"><title>Check</title><iframe id="app" style="border:0;width:1280px;height:900px"></iframe><script type="module" src="/check/page.js"></script>', 'text/html');
    else if (path === '/check/page.js') send(this.#script, 'text/javascript');
    else {
      const file = resolve(DIST, '.' + (path === '/' ? '/index.html' : path));
      if (file.startsWith(DIST + sep) && existsSync(file) && extname(file)) send(readFileSync(file), TYPES[extname(file)] ?? 'application/octet-stream'); else res.writeHead(404).end();
    }
  }
}

/** A Firefox of its own, without a window, whose profile is made for it and deleted after it. */
class LoneFirefox {
  #profile = mkdtempSync(join(tmpdir(), 'noise-kitchen-firefox-'));
  #process: ChildProcess;

  constructor(program: string, url: string, failed: (why: string) => void) {
    writeFileSync(join(this.#profile, 'user.js'), Object.entries(PREFS).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});\n`).join(''));
    this.#process = spawn(program, ['--headless', '--no-remote', '--profile', this.#profile, url], { stdio: 'ignore', detached: process.platform !== 'win32' });
    this.#process.on('error', e => failed(`Firefox did not start: ${e.message}`));
  }

  /** Stops it with the processes it started, and deletes its profile. */
  async close() {
    const { pid } = this.#process;
    if (pid !== undefined) {
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
      else try { process.kill(-pid, 'SIGKILL'); } catch { /* it has ended already */ }
    }
    // Windows keeps its files locked for a moment after it has ended
    for (let i = 0; i < 40; i++) {
      try { await rm(this.#profile, { recursive: true, force: true }); return; } catch { await new Promise(r => setTimeout(r, 250)); }
    }
    console.log(`Could not delete ${this.#profile}`);
  }
}

/** Runs the checks and gives how many failed. */
async function run(): Promise<number> {
  const program = firefoxPath();
  if (!existsSync(join(DIST, 'index.html'))) { console.log(`There is no index.html in ${DIST}: run npm run build first.`); return 1; }
  if (!program || !existsSync(program)) { console.log('Firefox was not found. Set the environment variable FIREFOX to the path of the program.'); return 1; }
  const source = join(import.meta.dirname, 'page.ts'), { code } = await transformWithEsbuild(readFileSync(source, 'utf8'), source, { target: 'es2022' });
  let failed = 0, passed = 0, end = (_why?: string) => {};
  const over = new Promise<string | undefined>(r => { end = r; });
  const server = new CheckServer(code, r => {
    if (r.done) { end(); return; }
    if (r.problem) failed++; else passed++;
    console.log(r.problem ? `  FAILED  ${r.name}: ${r.problem}` : `  ok      ${r.name}`);
  });
  const firefox = new LoneFirefox(program, await server.open(), end), timer = setTimeout(() => end(`The checks did not finish in ${PATIENCE / 1000} seconds.`), PATIENCE);
  const stop = () => end('Stopped.');
  process.once('SIGINT', stop);
  const why = await over;
  clearTimeout(timer);
  await firefox.close();
  server.close();
  if (why) { console.log(why); failed++; }
  console.log(failed ? `Firefox: ${failed} failed, ${passed} passed` : `Firefox: all ${passed} checks passed`);
  return failed;
}

process.exit(await run() ? 1 : 0);
