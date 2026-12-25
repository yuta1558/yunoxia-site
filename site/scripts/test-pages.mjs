// npm run test:pages — the tests of what only Cloudflare Pages does (Functions, _redirects), in one command.
//
// Needs a build (dist/). It makes a throwaway folder that holds links to dist/, functions/, src/ and
// migrations/ and a copy of wrangler.toml.example, creates the local D1 there from the migrations and
// tests/fixtures/posts.json, serves it with `wrangler pages dev` on a free port, runs the Playwright tests
// titled "on a Pages dev server" (PAGES_URL) against it, stops wrangler and removes the folder.
// Nothing is written into site/: your own wrangler.toml, .dev.vars and .wrangler are not read or touched.
// Arguments are passed on to Playwright, e.g. `npm run test:pages -- --workers=1`.

import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedSql } from './lib/pages-fixture.mjs';

const site = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// What wrangler reads, by the names wrangler.toml.example and the Functions use (functions/ imports from src/lib)
const LINKED = ['dist', 'functions', 'src', 'migrations'];
const START_TIMEOUT = 120_000;
// Each `wrangler d1` call: a few seconds in practice
const D1_TIMEOUT = 120_000;
const wranglerBin = join(site, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const playwrightBin = join(site, 'node_modules', '@playwright', 'test', 'cli.js');

const fail = (message) => {
  console.error(`test:pages: ${message}`);
  process.exitCode = 1;
};

const freePort = () =>
  new Promise((done, failed) => {
    const server = createServer();
    server.on('error', failed);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

let work;
let server;
let tests;

/** wrangler, run inside the throwaway folder; its log files go there too */
const wranglerEnv = () => ({ ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_PATH: join(work, 'logs'), FORCE_COLOR: '0' });
function wrangler(args) {
  const run = spawnSync(process.execPath, [wranglerBin, ...args], { cwd: work, env: wranglerEnv(), encoding: 'utf8', timeout: D1_TIMEOUT });
  if (!run.error && run.status === 0) return;
  // The status alone would not do: stopped at the limit, wrangler's launcher exits with 0
  const limit = run.error?.code === 'ETIMEDOUT' && `stopped at the limit of ${D1_TIMEOUT / 1000} s`;
  const why = limit || run.error?.message || `exit ${run.status ?? run.signal}`;
  throw new Error(`wrangler ${args.join(' ')} failed (${why}):\n${run.stdout}\n${run.stderr}`);
}

/** Stop wrangler and what it started (workerd): its process group, by PID */
async function stopServer() {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  const gone = new Promise((done) => server.once('exit', done));
  const signal = (name) => {
    try {
      if (process.platform === 'win32') server.kill(name);
      else process.kill(-server.pid, name);
    } catch {
      // already gone
    }
  };
  signal('SIGTERM');
  if ((await Promise.race([gone, sleep(10_000).then(() => 'late')])) === 'late') {
    signal('SIGKILL');
    await gone;
  }
}

/**
 * Stop the tests: one SIGINT, on which Playwright also stops the preview server it started (a second
 * one, or SIGTERM, would cut that short and leave the preview running).
 */
async function stopTests() {
  if (!tests || tests.exitCode !== null || tests.signalCode !== null) return;
  const gone = new Promise((done) => tests.once('exit', done));
  tests.kill('SIGINT');
  if ((await Promise.race([gone, sleep(15_000).then(() => 'late')])) === 'late') tests.kill('SIGKILL');
}

/** Remove the folder: the links first and by name, so that nothing behind them can be reached */
function removeWork() {
  if (!work) return;
  for (const name of LINKED) {
    try {
      unlinkSync(join(work, name));
    } catch {
      // not made yet
    }
  }
  rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  work = undefined;
}

let cleaning;
const cleanUp = () =>
  (cleaning ??= (async () => {
    await stopTests();
    await stopServer();
    removeWork();
  })());

// Ctrl-C, a kill or a closed terminal: stop what was started, then leave. The children run in their own
// process groups, so a terminal's Ctrl-C reaches them once, from here.
for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(name, () => {
    if (!cleaning) console.error(`test:pages: stopped by ${name}`);
    cleanUp().finally(() => process.exit(1));
  });
}

async function main() {
  if (!existsSync(join(site, 'dist', 'index.html'))) return fail('no dist/: run `npm run build` first');
  if (!existsSync(wranglerBin) || !existsSync(playwrightBin)) return fail('wrangler or Playwright is not installed: run `npm install`');

  const posts = JSON.parse(readFileSync(join(site, 'tests', 'fixtures', 'posts.json'), 'utf8'));
  const config = readFileSync(join(site, 'wrangler.toml.example'), 'utf8');
  const database = /^database_name\s*=\s*"([^"]+)"/m.exec(config)?.[1];
  if (!database) return fail('wrangler.toml.example names no D1 database');

  work = mkdtempSync(join(tmpdir(), 'yunoxia-pages-'));
  for (const name of LINKED) symlinkSync(join(site, name), join(work, name), 'junction');
  copyFileSync(join(site, 'wrangler.toml.example'), join(work, 'wrangler.toml'));
  writeFileSync(join(work, 'seed.sql'), seedSql(posts));
  wrangler(['d1', 'migrations', 'apply', database, '--local']);
  // A Ctrl-C reaches this call too, and its launcher then exits with 0: let the handler run before the next call
  await new Promise(setImmediate);
  wrangler(['d1', 'execute', database, '--local', '--yes', '--file', 'seed.sql']);

  const [port, inspectorPort] = [await freePort(), await freePort()];
  const url = `http://127.0.0.1:${port}`;
  const log = [];
  server = spawn(
    process.execPath,
    [wranglerBin, 'pages', 'dev', '--ip', '127.0.0.1', '--port', String(port), '--inspector-port', String(inspectorPort), '--show-interactive-dev-session=false'],
    { cwd: work, env: wranglerEnv(), stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32' },
  );
  for (const stream of [server.stdout, server.stderr]) stream.on('data', (d) => log.push(String(d)));
  // A whole run logs about 11,000 characters (a line per request): an error in the first test must still be in it
  const failWithLog = (message) => fail(`${message}\n--- the end of wrangler's output ---\n${log.join('').slice(-20_000)}`);
  const notUp = (why) => failWithLog(`wrangler pages dev did not come up on ${url}: ${why}`);

  // Up means: the Functions run and read the seeded database (the sitemap of posts lists every published one)
  const published = posts.filter((p) => p.status === 'published').map((p) => `/log/p/${p.slug}/`);
  const deadline = Date.now() + START_TIMEOUT;
  for (;;) {
    if (server.exitCode !== null || server.signalCode !== null) return notUp(`it exited (${server.exitCode ?? server.signalCode})`);
    if (Date.now() > deadline) return notUp(`no answer with the fixture posts after ${START_TIMEOUT / 1000} s`);
    try {
      const res = await fetch(`${url}/sitemap-posts.xml`, { signal: AbortSignal.timeout(5000) });
      const body = await res.text();
      if (res.ok && published.every((path) => body.includes(path))) break;
    } catch {
      // not listening yet
    }
    await sleep(500);
  }
  // A signal while this loop waited: the handler has stopped wrangler and found no tests to stop
  if (cleaning) return;
  console.log(`test:pages: wrangler pages dev on ${url} (pid ${server.pid}), ${published.length} published posts`);

  tests = spawn(
    process.execPath,
    [playwrightBin, 'test', '--grep', 'on a Pages dev server', ...process.argv.slice(2)],
    { cwd: site, stdio: 'inherit', env: { ...process.env, PAGES_URL: url }, detached: process.platform !== 'win32' },
  );
  const [code, signal] = await new Promise((done) => tests.once('exit', (...result) => done(result)));
  // A Function that threw left its stack in wrangler's output only. After a Ctrl-C nothing failed: the handler has said so.
  if (code !== 0 && !cleaning) failWithLog(`the tests failed (exit ${code ?? signal})`);
}

try {
  await main();
} catch (error) {
  fail(error.stack || String(error));
} finally {
  await cleanUp();
}
// The pipes of a killed wrangler can keep the event loop alive
process.exit(process.exitCode ?? 0);
