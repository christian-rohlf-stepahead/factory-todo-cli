import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { run } from '../src/cli.js';

function captureOutput() {
  const out = [];
  const err = [];
  return {
    stdout: (line) => out.push(line),
    stderr: (line) => err.push(line),
    out,
    err,
  };
}

function summaryApi(counts) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, method: options.method });
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => counts,
    };
  };
  return { fetchImpl, calls };
}

test('AC1: summary calls GET /tasks/summary and prints one line with the API\'s counts', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const { fetchImpl, calls } = summaryApi({ total: 5, open: 3, done: 2, overdue: 1 });

  const exitCode = await run(['summary'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(calls, [{ url: 'http://localhost:3000/tasks/summary', method: 'GET' }]);
  assert.deepEqual(out, ['5 todos: 3 open, 2 done, 1 overdue']);
  assert.deepEqual(err, []);
});

test('AC1: summary prints the API\'s numbers unchanged rather than counting todos itself', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const { fetchImpl, calls } = summaryApi({ total: 12, open: 7, done: 5, overdue: 4 });

  const exitCode = await run(['summary'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.equal(calls.length, 1);
  assert.deepEqual(out, ['12 todos: 7 open, 5 done, 4 overdue']);
  assert.deepEqual(err, []);
});

test('AC2: summary uses the singular "1 todo:" when the API reports a total of 1', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const { fetchImpl } = summaryApi({ total: 1, open: 1, done: 0, overdue: 0 });

  const exitCode = await run(['summary'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, ['1 todo: 1 open, 0 done, 0 overdue']);
  assert.deepEqual(err, []);
});

test('AC3: summary prints the zero line when the API reports no todos', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const { fetchImpl } = summaryApi({ total: 0, open: 0, done: 0, overdue: 0 });

  const exitCode = await run(['summary'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, ['0 todos: 0 open, 0 done, 0 overdue']);
  assert.deepEqual(err, []);
});

test('AC4: summary reports an unreachable API on stderr, prints nothing on stdout, and exits 1', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(url);
    throw new Error('connect ECONNREFUSED');
  };

  const exitCode = await run(['summary'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 1);
  assert.deepEqual(urls, ['http://localhost:3000/tasks/summary']);
  assert.deepEqual(out, []);
  assert.deepEqual(err, ['Error: Could not reach the API at http://localhost:3000: connect ECONNREFUSED']);
});

test('AC5: summary prints the API\'s error message on stderr and exits 1 when the API answers an error status', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(url);
    return {
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
      json: async () => ({ error: 'Database is unavailable.' }),
    };
  };

  const exitCode = await run(['summary'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 1);
  assert.deepEqual(urls, ['http://localhost:3000/tasks/summary']);
  assert.deepEqual(out, []);
  assert.deepEqual(err, ['Error: Database is unavailable.']);
});

test('AC6: summary followed by extra arguments prints the same line as summary alone', async () => {
  const counts = { total: 5, open: 3, done: 2, overdue: 1 };

  const alone = captureOutput();
  const aloneApi = summaryApi(counts);
  const aloneExit = await run(['summary'], {
    baseUrl: 'http://localhost:3000', fetchImpl: aloneApi.fetchImpl, stdout: alone.stdout, stderr: alone.stderr,
  });

  const extra = captureOutput();
  const extraApi = summaryApi(counts);
  const extraExit = await run(['summary', '--group', 'g2', 'extra'], {
    baseUrl: 'http://localhost:3000', fetchImpl: extraApi.fetchImpl, stdout: extra.stdout, stderr: extra.stderr,
  });

  assert.equal(aloneExit, 0);
  assert.equal(extraExit, 0);
  assert.deepEqual(alone.out, ['5 todos: 3 open, 2 done, 1 overdue']);
  assert.deepEqual(extra.out, alone.out);
  assert.deepEqual(extra.err, []);
  assert.deepEqual(extraApi.calls, [{ url: 'http://localhost:3000/tasks/summary', method: 'GET' }]);
});

test('AC7: usage text lists the summary command with an example of its output', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const fetchImpl = async () => { throw new Error('should not be called'); };

  const exitCode = await run([], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  const usage = out.join('\n');
  assert.match(usage, /^\s+summary\b/m);
  assert.match(usage, /\d+ todos?: \d+ open, \d+ done, \d+ overdue/);
  assert.deepEqual(err, []);
});

test('AC7: README lists the summary command with an example of its output', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');

  assert.match(readme, /`summary`/);
  assert.match(readme, /todo\.js summary/);
  assert.match(readme, /\d+ todos?: \d+ open, \d+ done, \d+ overdue/);
});
