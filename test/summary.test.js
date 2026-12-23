import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { run, formatSummary } from '../src/cli.js';

function captureOutput() {
  const out = [];
  const err = [];
  return { stdout: (line) => out.push(line), stderr: (line) => err.push(line), out, err };
}

function summaryFetch(body, calls = []) {
  return async (url, options) => {
    calls.push({ url, method: options?.method });
    return { ok: true, status: 200, statusText: 'OK', json: async () => body };
  };
}

test('summary asks GET /tasks/summary and prints the counts on one line', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const calls = [];
  const fetchImpl = summaryFetch({ total: 5, open: 3, done: 2, overdue: 1 }, calls);
  const exitCode = await run(['summary'], { baseUrl: 'http://api:3000', fetchImpl, stdout, stderr });
  assert.equal(exitCode, 0);
  assert.deepEqual(out, ['5 todos: 3 open, 2 done, 1 overdue']);
  assert.deepEqual(err, []);
  assert.deepEqual(calls, [{ url: 'http://api:3000/tasks/summary', method: 'GET' }]);
});

test('summary uses the singular for exactly one todo and the plural for none', () => {
  assert.equal(formatSummary({ total: 1, open: 1, done: 0, overdue: 0 }), '1 todo: 1 open, 0 done, 0 overdue');
  assert.equal(formatSummary({ total: 0, open: 0, done: 0, overdue: 0 }), '0 todos: 0 open, 0 done, 0 overdue');
});

test('summary prints an Error: line and exits non-zero when the API answers an error', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const fetchImpl = async () => ({
    ok: false, status: 500, statusText: 'Internal Server Error', json: async () => ({ error: 'Internal server error.' }),
  });
  const exitCode = await run(['summary'], { baseUrl: 'http://api:3000', fetchImpl, stdout, stderr });
  assert.equal(exitCode, 1);
  assert.deepEqual(out, []);
  assert.match(err[0], /^Error:/);
});

test('todo summary against an address where nothing listens prints Error: and exits non-zero', async () => {
  const bin = fileURLToPath(new URL('../bin/todo.js', import.meta.url));
  const result = await new Promise((resolve) => {
    execFile(process.execPath, [bin, 'summary'], { env: { ...process.env, TODO_API_URL: 'http://127.0.0.1:1' }, timeout: 20000 },
      (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr }));
  });
  assert.notEqual(result.code, 0);
  assert.match(result.stderr, /^Error:/);
  assert.equal(result.stdout, '');
});

test('usage text lists the summary command', async () => {
  const { stdout, stderr, out } = captureOutput();
  await run([], { baseUrl: 'http://api:3000', fetchImpl: summaryFetch({}), stdout, stderr });
  assert.match(out.join('\n'), /^\s+summary\s/m);
});
