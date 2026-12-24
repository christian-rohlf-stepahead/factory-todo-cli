import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { run, formatTask } from '../src/cli.js';

// A fake API that records each request and answers with the todo it holds.
function fakeApi(initial) {
  const todo = { id: 't1', title: 'Pack lunch', completed: false, groupName: 'General', color: null, ...initial };
  const requests = [];
  const fetchImpl = async (url, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : undefined;
    requests.push({ url, method: options.method, body });
    if (options.method === 'POST') Object.assign(todo, body);
    if (options.method === 'PATCH') Object.assign(todo, body);
    const payload = options.method === 'GET' ? [{ ...todo }, { id: 't2', title: 'Water plants', completed: false, groupName: 'Home', color: null }] : { ...todo };
    return { ok: true, status: 200, statusText: 'OK', json: async () => payload };
  };
  return { todo, requests, fetchImpl };
}

function capture() {
  const out = [];
  const err = [];
  return { out, err, stdout: (l) => out.push(l), stderr: (l) => err.push(l) };
}

const baseUrl = 'http://localhost:3000';

test('add --colour blue sends the colour and prints the line ending with (colour: blue)', async () => {
  const api = fakeApi();
  const io = capture();
  const code = await run(['add', 'Pack lunch', '--colour', 'blue'], { baseUrl, fetchImpl: api.fetchImpl, ...io });
  assert.equal(code, 0);
  assert.deepEqual(api.requests[0].body, { title: 'Pack lunch', color: 'blue' });
  assert.deepEqual(io.out, ['Added task t1  [ ] Pack lunch (group: General) (colour: blue)']);
});

test('add without --colour sends no colour', async () => {
  const api = fakeApi();
  const io = capture();
  await run(['add', 'Pack lunch'], { baseUrl, fetchImpl: api.fetchImpl, ...io });
  assert.deepEqual(api.requests[0].body, { title: 'Pack lunch' });
  assert.deepEqual(io.out, ['Added task t1  [ ] Pack lunch (group: General)']);
});

test('list shows (colour: <name>) only on coloured todos', async () => {
  const api = fakeApi({ color: 'purple' });
  const io = capture();
  await run(['list'], { baseUrl, fetchImpl: api.fetchImpl, ...io });
  assert.deepEqual(io.out, [
    't1  [ ] Pack lunch (group: General) (colour: purple)',
    't2  [ ] Water plants (group: Home)',
  ]);
});

test('the colour stays on the title line, above a note', () => {
  assert.equal(
    formatTask({ id: 'a', title: 'Pack lunch', completed: true, groupName: 'Home', color: 'red', note: 'Bread' }),
    'a  [x] Pack lunch (group: Home) (colour: red)\n  note: Bread',
  );
});

test('update --colour green sets it; update --colour none clears it', async () => {
  const api = fakeApi();
  const io = capture();
  assert.equal(await run(['update', 't1', '--colour', 'green'], { baseUrl, fetchImpl: api.fetchImpl, ...io }), 0);
  assert.deepEqual(api.requests[0].body, { color: 'green' });
  assert.equal(io.out[0], 'Updated task t1  [ ] Pack lunch (group: General) (colour: green)');

  assert.equal(await run(['update', 't1', '--colour', 'none'], { baseUrl, fetchImpl: api.fetchImpl, ...io }), 0);
  assert.deepEqual(api.requests[1].body, { color: null });
  assert.equal(io.out[1], 'Updated task t1  [ ] Pack lunch (group: General)');
});

test('an unknown colour is refused with the accepted names, a non-zero exit and no request', async () => {
  for (const argv of [['update', 't1', '--colour', 'pink'], ['add', 'Pack lunch', '--colour', 'pink']]) {
    const api = fakeApi({ color: 'blue' });
    const io = capture();
    const code = await run(argv, { baseUrl, fetchImpl: api.fetchImpl, ...io });
    assert.notEqual(code, 0);
    assert.equal(api.requests.length, 0);
    assert.equal(api.todo.color, 'blue');
    assert.deepEqual(io.err, ['Error: Unknown colour "pink". Accepted colours: red, orange, yellow, green, blue, purple, none.']);
  }
});

test('--colour without a value prints the usage', async () => {
  const api = fakeApi();
  const io = capture();
  assert.equal(await run(['update', 't1', '--colour'], { baseUrl, fetchImpl: api.fetchImpl, ...io }), 1);
  assert.match(io.err[0], /^Error: Usage: todo update/);
});

test('the help shows --colour for add and update', async () => {
  const io = capture();
  assert.equal(await run([], { baseUrl, ...io }), 0);
  const help = io.out.join('\n');
  assert.match(help, /^\s+add <title>.*--colour <name>/m);
  assert.match(help, /^\s+update <id>.*--colour <name>/m);
  assert.match(help, /--colour none/);
});

test('the README describes --colour on add and update, none, and the listing annotation', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /add <title>.*--colour <name>/);
  assert.match(readme, /update <id>.*--colour <name>/);
  assert.match(readme, /--colour none/);
  assert.match(readme, /\(colour: <name>\)/);
});
