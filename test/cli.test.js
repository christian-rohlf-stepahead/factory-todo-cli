import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { run } from '../src/cli.js';
import { ApiConnectionError, ApiError } from '../src/apiClient.js';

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

test('add prints the created task in a human-readable form', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const fetchImpl = async () => ({
    ok: true,
    status: 201,
    statusText: 'Created',
    json: async () => ({ id: 1, title: 'Buy milk', done: false, groupName: 'General' }),
  });

  const exitCode = await run(['add', 'Buy', 'milk'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, ['Added task 1  [ ] Buy milk (group: General)']);
  assert.deepEqual(err, []);
});

test('AC1: add --priority sends the priority and shows it on the created task', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedBody;
  const fetchImpl = async (url, options) => {
    capturedBody = JSON.parse(options.body);
    return {
      ok: true,
      status: 201,
      statusText: 'Created',
      json: async () => ({ id: 1, title: 'Ship the release', done: false, priority: 'high', groupName: 'General' }),
    };
  };

  const exitCode = await run(
    ['add', 'Ship', 'the', 'release', '--priority', 'high'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.deepEqual(capturedBody, { title: 'Ship the release', priority: 'high' });
  assert.deepEqual(out, ['Added task 1  [ ] Ship the release (priority: high) (group: General)']);
  assert.deepEqual(err, []);
});

test('AC2: add without --priority sends no priority field', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedBody;
  const fetchImpl = async (url, options) => {
    capturedBody = JSON.parse(options.body);
    return {
      ok: true,
      status: 201,
      statusText: 'Created',
      json: async () => ({ id: 1, title: 'Buy milk', done: false, priority: 'normal', groupName: 'General' }),
    };
  };

  const exitCode = await run(['add', 'Buy', 'milk'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(capturedBody, { title: 'Buy milk' });
  assert.deepEqual(out, ['Added task 1  [ ] Buy milk (group: General)']);
  assert.deepEqual(err, []);
});

test('AC3: add --priority with an invalid value surfaces the API error and creates no todo', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedBody;
  const fetchImpl = async (url, options) => {
    capturedBody = JSON.parse(options.body);
    return {
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      json: async () => ({ error: '"priority" must be one of "low", "normal", or "high".' }),
    };
  };

  const exitCode = await run(
    ['add', 'Buy', 'milk', '--priority', 'urgent'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.deepEqual(capturedBody, { title: 'Buy milk', priority: 'urgent' });
  assert.equal(exitCode, 1);
  assert.deepEqual(out, []);
  assert.deepEqual(err, ['Error: "priority" must be one of "low", "normal", or "high".']);
});

test('AC4: update sends a PATCH with the new priority and shows it on the task', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedUrl;
  let capturedOptions;
  const fetchImpl = async (url, options) => {
    capturedUrl = url;
    capturedOptions = options;
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ id: 1, title: 'Buy milk', done: false, priority: 'high', groupName: 'General' }),
    };
  };

  const exitCode = await run(
    ['update', '1', '--priority', 'high'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.equal(capturedUrl, 'http://localhost:3000/tasks/1');
  assert.equal(capturedOptions.method, 'PATCH');
  assert.deepEqual(JSON.parse(capturedOptions.body), { priority: 'high' });
  assert.deepEqual(out, ['Updated task 1  [ ] Buy milk (priority: high) (group: General)']);
  assert.deepEqual(err, []);
});

test('AC1: update --note sets the note and the CLI confirms the update', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedUrl;
  let capturedOptions;
  const fetchImpl = async (url, options) => {
    capturedUrl = url;
    capturedOptions = options;
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({
        id: 1,
        title: 'Buy milk',
        done: false,
        note: 'Ask Sam about the delivery window.',
        groupName: 'General',
      }),
    };
  };

  const exitCode = await run(
    ['update', '1', '--note', 'Ask Sam about the delivery window.'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.equal(capturedUrl, 'http://localhost:3000/tasks/1');
  assert.equal(capturedOptions.method, 'PATCH');
  assert.deepEqual(JSON.parse(capturedOptions.body), { note: 'Ask Sam about the delivery window.' });
  assert.deepEqual(out, ['Updated task 1  [ ] Buy milk (group: General)\n  note: Ask Sam about the delivery window.']);
  assert.deepEqual(err, []);
});

test('AC2: update --note "" clears the note', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedOptions;
  const fetchImpl = async (url, options) => {
    capturedOptions = options;
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ id: 1, title: 'Buy milk', done: false, note: '', groupName: 'General' }),
    };
  };

  const exitCode = await run(
    ['update', '1', '--note', ''],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.deepEqual(JSON.parse(capturedOptions.body), { note: '' });
  assert.deepEqual(out, ['Updated task 1  [ ] Buy milk (group: General)']);
  assert.deepEqual(err, []);
});

test('AC3: update --note over 500 characters shows the API error message instead of crashing', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedBody;
  const longNote = 'a'.repeat(501);
  const fetchImpl = async (url, options) => {
    capturedBody = JSON.parse(options.body);
    return {
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      json: async () => ({ error: '"note" must be a string of at most 500 characters.' }),
    };
  };

  const exitCode = await run(
    ['update', '1', '--note', longNote],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.deepEqual(capturedBody, { note: longNote });
  assert.equal(exitCode, 1);
  assert.deepEqual(out, []);
  assert.deepEqual(err, ['Error: "note" must be a string of at most 500 characters.']);
});

test('add --due sends the due date and shows it on the created task', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedBody;
  const fetchImpl = async (url, options) => {
    capturedBody = JSON.parse(options.body);
    return {
      ok: true,
      status: 201,
      statusText: 'Created',
      json: async () => ({ id: 1, title: 'Renew passport', done: false, due: '2026-11-01', groupName: 'General' }),
    };
  };

  const exitCode = await run(
    ['add', 'Renew', 'passport', '--due', '2026-11-01'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.deepEqual(capturedBody, { title: 'Renew passport', due: '2026-11-01' });
  assert.deepEqual(out, ['Added task 1  [ ] Renew passport (due: 2026-11-01) (group: General)']);
  assert.deepEqual(err, []);
});

test('add --due with an invalid date surfaces the API error and creates no todo', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let called = false;
  const fetchImpl = async () => {
    called = true;
    return {
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      json: async () => ({ error: 'due must be a valid YYYY-MM-DD date' }),
    };
  };

  const exitCode = await run(
    ['add', 'Renew', 'passport', '--due', 'not-a-date'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(called, true);
  assert.equal(exitCode, 1);
  assert.deepEqual(out, []);
  assert.deepEqual(err, ['Error: due must be a valid YYYY-MM-DD date']);
});

test('add --tag sends the tag and shows it on the created task', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedBody;
  const fetchImpl = async (url, options) => {
    capturedBody = JSON.parse(options.body);
    return {
      ok: true,
      status: 201,
      statusText: 'Created',
      json: async () => ({ id: 1, title: 'Buy milk', done: false, tags: ['home'], groupName: 'General' }),
    };
  };

  const exitCode = await run(
    ['add', 'Buy', 'milk', '--tag', 'home'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.deepEqual(capturedBody, { title: 'Buy milk', tags: ['home'] });
  assert.deepEqual(out, ['Added task 1  [ ] Buy milk (tags: home) (group: General)']);
  assert.deepEqual(err, []);
});

test('add --tag given twice sends both tags', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedBody;
  const fetchImpl = async (url, options) => {
    capturedBody = JSON.parse(options.body);
    return {
      ok: true,
      status: 201,
      statusText: 'Created',
      json: async () => ({ id: 1, title: 'Buy milk', done: false, tags: ['home', 'urgent'], groupName: 'General' }),
    };
  };

  const exitCode = await run(
    ['add', 'Buy', 'milk', '--tag', 'home', '--tag', 'urgent'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.deepEqual(capturedBody, { title: 'Buy milk', tags: ['home', 'urgent'] });
  assert.deepEqual(out, ['Added task 1  [ ] Buy milk (tags: home, urgent) (group: General)']);
  assert.deepEqual(err, []);
});

test('add without --tag sends no tags field', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedBody;
  const fetchImpl = async (url, options) => {
    capturedBody = JSON.parse(options.body);
    return {
      ok: true,
      status: 201,
      statusText: 'Created',
      json: async () => ({ id: 1, title: 'Buy milk', done: false, tags: [], groupName: 'General' }),
    };
  };

  const exitCode = await run(['add', 'Buy', 'milk'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(capturedBody, { title: 'Buy milk' });
  assert.deepEqual(out, ['Added task 1  [ ] Buy milk (group: General)']);
  assert.deepEqual(err, []);
});

test('list shows due date when present and nothing extra when absent', async () => {
  const { stdout, stderr, out } = captureOutput();
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ([
      { id: 1, title: 'Buy milk', done: false, groupName: 'General' },
      { id: 2, title: 'Renew passport', done: false, due: '2026-11-01', groupName: 'General' },
    ]),
  });

  const exitCode = await run(['list'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, [
    '1  [ ] Buy milk (group: General)',
    '2  [ ] Renew passport (due: 2026-11-01) (group: General)',
  ]);
});

test('AC5: list shows (priority: high) for high-priority tasks', async () => {
  const { stdout, stderr, out } = captureOutput();
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ([{ id: 1, title: 'Ship the release', done: false, priority: 'high', groupName: 'General' }]),
  });

  const exitCode = await run(['list'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, ['1  [ ] Ship the release (priority: high) (group: General)']);
});

test('AC6: list shows (priority: low) for low-priority tasks', async () => {
  const { stdout, stderr, out } = captureOutput();
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ([{ id: 2, title: 'Water the plants', done: false, priority: 'low', groupName: 'General' }]),
  });

  const exitCode = await run(['list'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, ['2  [ ] Water the plants (priority: low) (group: General)']);
});

test('AC7: list shows no priority annotation for normal-priority tasks', async () => {
  const { stdout, stderr, out } = captureOutput();
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ([{ id: 3, title: 'Buy milk', done: false, priority: 'normal', groupName: 'General' }]),
  });

  const exitCode = await run(['list'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, ['3  [ ] Buy milk (group: General)']);
});

test('AC8: list --sort priority sends sort=priority and prints exactly what the API returns', async () => {
  const { stdout, stderr, out } = captureOutput();
  let capturedUrl;
  const fetchImpl = async (url) => {
    capturedUrl = url;
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ([
        { id: 1, title: 'Ship the release', done: false, priority: 'high', groupName: 'General' },
        { id: 2, title: 'Buy milk', done: false, priority: 'normal', groupName: 'General' },
      ]),
    };
  };

  const exitCode = await run(
    ['list', '--sort', 'priority'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.equal(capturedUrl, 'http://localhost:3000/tasks?sort=priority');
  assert.deepEqual(out, [
    '1  [ ] Ship the release (priority: high) (group: General)',
    '2  [ ] Buy milk (group: General)',
  ]);
});

test('list --overdue calls the overdue filter and prints exactly what the API returns', async () => {
  const { stdout, stderr, out } = captureOutput();
  let capturedUrl;
  const fetchImpl = async (url) => {
    capturedUrl = url;
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ([{ id: 2, title: 'Renew passport', done: false, due: '2026-01-01', groupName: 'General' }]),
    };
  };

  const exitCode = await run(['list', '--overdue'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.equal(capturedUrl, 'http://localhost:3000/tasks?overdue=true');
  assert.deepEqual(out, ['2  [ ] Renew passport (due: 2026-01-01) (group: General)']);
});

test('list prints each task with ID, title, and status', async () => {
  const { stdout, stderr, out } = captureOutput();
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ([
      { id: 1, title: 'Buy milk', done: false, groupName: 'General' },
      { id: 2, title: 'Clean house', done: true, groupName: 'General' },
    ]),
  });

  const exitCode = await run(['list'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, ['1  [ ] Buy milk (group: General)', '2  [x] Clean house (group: General)']);
});

test('list shows tags when present and nothing extra when absent', async () => {
  const { stdout, stderr, out } = captureOutput();
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ([
      { id: 1, title: 'Buy milk', done: false, tags: ['home', 'urgent'], groupName: 'General' },
      { id: 2, title: 'Clean house', done: true, tags: [], groupName: 'General' },
    ]),
  });

  const exitCode = await run(['list'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, [
    '1  [ ] Buy milk (tags: home, urgent) (group: General)',
    '2  [x] Clean house (group: General)',
  ]);
});

test('AC4: list shows a note beneath its title when present and nothing extra when absent', async () => {
  const { stdout, stderr, out } = captureOutput();
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ([
      {
        id: 1,
        title: 'Renew the parking permit',
        done: false,
        due: '2026-10-22',
        note: 'Ask Sam at the front desk, he has the renewal form and the office stamp needed to submit it to the garage downstairs before Friday.',
        groupName: 'General',
      },
      { id: 2, title: 'Water the office plants', done: true, note: '', groupName: 'General' },
    ]),
  });

  const exitCode = await run(['list'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, [
    '1  [ ] Renew the parking permit (due: 2026-10-22) (group: General)\n  note: Ask Sam at the front desk, he has the renewal form and the office stamp needed to submit it to the garage downstairs before Friday.',
    '2  [x] Water the office plants (group: General)',
  ]);
});

test('list --tag calls the tag filter and prints exactly what the API returns', async () => {
  const { stdout, stderr, out } = captureOutput();
  let capturedUrl;
  const fetchImpl = async (url) => {
    capturedUrl = url;
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ([{ id: 1, title: 'Buy milk', done: false, tags: ['home'], groupName: 'General' }]),
    };
  };

  const exitCode = await run(['list', '--tag', 'home'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.equal(capturedUrl, 'http://localhost:3000/tasks?tag=home');
  assert.deepEqual(out, ['1  [ ] Buy milk (tags: home) (group: General)']);
});

test('list --overdue --tag combines both filters', async () => {
  const { stdout, stderr, out } = captureOutput();
  let capturedUrl;
  const fetchImpl = async (url) => {
    capturedUrl = url;
    return { ok: true, status: 200, statusText: 'OK', json: async () => [] };
  };

  const exitCode = await run(
    ['list', '--overdue', '--tag', 'home'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.equal(capturedUrl, 'http://localhost:3000/tasks?overdue=true&tag=home');
  assert.deepEqual(out, ['No tasks.']);
});

test('list reports when there are no tasks', async () => {
  const { stdout, stderr, out } = captureOutput();
  const fetchImpl = async () => ({ ok: true, status: 200, statusText: 'OK', json: async () => [] });

  const exitCode = await run(['list'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, ['No tasks.']);
});

test('complete sends and reads the completed field the API uses, not done', async () => {
  const { stdout, stderr, out } = captureOutput();
  let capturedBody;
  const fetchImpl = async (url, options) => {
    capturedBody = JSON.parse(options.body);
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ id: 1, title: 'Buy milk', completed: true, groupName: 'General' }),
    };
  };

  const exitCode = await run(['complete', '1'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(capturedBody, { completed: true });
  assert.deepEqual(out, ['Completed task 1  [x] Buy milk (group: General)']);
});

test('complete shows the task\'s tags when it has any', async () => {
  const { stdout, stderr, out } = captureOutput();
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ({ id: 1, title: 'Buy milk', completed: true, tags: ['home'], groupName: 'General' }),
  });

  const exitCode = await run(['complete', '1'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, ['Completed task 1  [x] Buy milk (tags: home) (group: General)']);
});

test('reopen sends and reads the completed field the API uses, not done', async () => {
  const { stdout, stderr, out } = captureOutput();
  let capturedBody;
  const fetchImpl = async (url, options) => {
    capturedBody = JSON.parse(options.body);
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ id: 1, title: 'Buy milk', completed: false, groupName: 'General' }),
    };
  };

  const exitCode = await run(['reopen', '1'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(capturedBody, { completed: false });
  assert.deepEqual(out, ['Reopened task 1  [ ] Buy milk (group: General)']);
});

test('reopen shows the task\'s tags when it has any', async () => {
  const { stdout, stderr, out } = captureOutput();
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ({ id: 1, title: 'Buy milk', completed: false, tags: ['home', 'urgent'], groupName: 'General' }),
  });

  const exitCode = await run(['reopen', '1'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, ['Reopened task 1  [ ] Buy milk (tags: home, urgent) (group: General)']);
});

test('delete removes a task by id', async () => {
  const { stdout, stderr, out } = captureOutput();
  let capturedUrl;
  let capturedMethod;
  const fetchImpl = async (url, options) => {
    capturedUrl = url;
    capturedMethod = options.method;
    return { ok: true, status: 204, statusText: 'No Content', json: async () => { throw new Error('no body'); } };
  };

  const exitCode = await run(['delete', '1'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.equal(capturedUrl, 'http://localhost:3000/tasks/1');
  assert.equal(capturedMethod, 'DELETE');
  assert.deepEqual(out, ['Deleted task 1']);
});

test('reports a clear error when the API is unreachable', async () => {
  const { stdout, stderr, err } = captureOutput();
  const fetchImpl = async () => { throw new Error('connect ECONNREFUSED'); };

  const exitCode = await run(['list'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 1);
  assert.equal(err.length, 1);
  assert.match(err[0], /^Error: /);
  assert.match(err[0], /http:\/\/localhost:3000/);
});

test('reports a clear error when the API returns an error', async () => {
  const { stdout, stderr, err } = captureOutput();
  const fetchImpl = async () => ({
    ok: false,
    status: 404,
    statusText: 'Not Found',
    json: async () => ({ error: 'task 99 not found' }),
  });

  const exitCode = await run(['complete', '99'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 1);
  assert.deepEqual(err, ['Error: task 99 not found']);
});

test('AC9: usage text documents the new --priority flag, update command, and --sort flag', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const fetchImpl = async () => { throw new Error('should not be called'); };

  const exitCode = await run([], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  const usage = out.join('\n');
  assert.match(usage, /--priority/);
  assert.match(usage, /update <id>/);
  assert.match(usage, /--sort/);
  assert.deepEqual(err, []);
});

test('AC9: README documents the new --priority flag, update command, and --sort flag', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');

  assert.match(readme, /--priority/);
  assert.match(readme, /\bupdate <id>/);
  assert.match(readme, /--sort/);
  assert.match(readme, /priority: (high|low)/);
});

test('a missing argument is reported as a clear error instead of throwing', async () => {
  const { stdout, stderr, err } = captureOutput();
  const fetchImpl = async () => { throw new Error('should not be called'); };

  const exitCode = await run(['complete'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 1);
  assert.deepEqual(err, ['Error: Usage: todo complete <id>']);
});

test('AC1: group add <name> creates a group and prints its id and name', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedUrl;
  let capturedOptions;
  const fetchImpl = async (url, options) => {
    capturedUrl = url;
    capturedOptions = options;
    return {
      ok: true,
      status: 201,
      statusText: 'Created',
      json: async () => ({ id: 'g2', name: 'Work', isDefault: false }),
    };
  };

  const exitCode = await run(
    ['group', 'add', 'Work'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.equal(capturedUrl, 'http://localhost:3000/groups');
  assert.equal(capturedOptions.method, 'POST');
  assert.deepEqual(JSON.parse(capturedOptions.body), { name: 'Work' });
  assert.deepEqual(out, ['Added group g2 Work']);
  assert.deepEqual(err, []);
});

test('AC2: group list prints every group, marking the default one', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ([
      { id: 'g1', name: 'General', isDefault: true },
      { id: 'g2', name: 'Work', isDefault: false },
    ]),
  });

  const exitCode = await run(['group', 'list'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, ['g1  General (default)', 'g2  Work']);
  assert.deepEqual(err, []);
});

test('AC3: group default <id> sets that group as default', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedUrl;
  let capturedOptions;
  const fetchImpl = async (url, options) => {
    capturedUrl = url;
    capturedOptions = options;
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ id: 'g2', name: 'Work', isDefault: true }),
    };
  };

  const exitCode = await run(
    ['group', 'default', 'g2'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.equal(capturedUrl, 'http://localhost:3000/groups/g2');
  assert.equal(capturedOptions.method, 'PATCH');
  assert.deepEqual(JSON.parse(capturedOptions.body), { isDefault: true });
  assert.deepEqual(out, ['Default group is now Work']);
  assert.deepEqual(err, []);
});

test('AC4: group delete <id> deletes a group', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedUrl;
  let capturedMethod;
  const fetchImpl = async (url, options) => {
    capturedUrl = url;
    capturedMethod = options.method;
    return { ok: true, status: 204, statusText: 'No Content', json: async () => { throw new Error('no body'); } };
  };

  const exitCode = await run(
    ['group', 'delete', 'g2'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.equal(capturedUrl, 'http://localhost:3000/groups/g2');
  assert.equal(capturedMethod, 'DELETE');
  assert.deepEqual(out, ['Deleted group g2']);
  assert.deepEqual(err, []);
});

test('AC4: group delete <id> prints the API refusal to stderr when the group still holds todos', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const fetchImpl = async () => ({
    ok: false,
    status: 409,
    statusText: 'Conflict',
    json: async () => ({ error: 'Group g2 still has todos assigned to it; move them out before deleting it.' }),
  });

  const exitCode = await run(
    ['group', 'delete', 'g2'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 1);
  assert.deepEqual(out, []);
  assert.deepEqual(err, ['Error: Group g2 still has todos assigned to it; move them out before deleting it.']);
});

test('AC4: group delete <id> prints the API refusal to stderr when it is the default group', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const fetchImpl = async () => ({
    ok: false,
    status: 409,
    statusText: 'Conflict',
    json: async () => ({
      error: 'Group g1 is the current default group and cannot be deleted; make another group default first.',
    }),
  });

  const exitCode = await run(
    ['group', 'delete', 'g1'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 1);
  assert.deepEqual(out, []);
  assert.deepEqual(err, [
    'Error: Group g1 is the current default group and cannot be deleted; make another group default first.',
  ]);
});

test('AC5: update --group moves a task to another group and shows the new group', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedUrl;
  let capturedOptions;
  const fetchImpl = async (url, options) => {
    capturedUrl = url;
    capturedOptions = options;
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ id: 1, title: 'Buy milk', completed: false, groupId: 'g2', groupName: 'Work' }),
    };
  };

  const exitCode = await run(
    ['update', '1', '--group', 'g2'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.equal(capturedUrl, 'http://localhost:3000/tasks/1');
  assert.equal(capturedOptions.method, 'PATCH');
  assert.deepEqual(JSON.parse(capturedOptions.body), { groupId: 'g2' });
  assert.deepEqual(out, ['Updated task 1  [ ] Buy milk (group: Work)']);
  assert.deepEqual(err, []);
});

test('AC5: update --group with an unknown group id prints the API refusal to stderr and updates nothing', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedBody;
  const fetchImpl = async (url, options) => {
    capturedBody = JSON.parse(options.body);
    return {
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      json: async () => ({ error: '"groupId" does not match an existing group: does-not-exist' }),
    };
  };

  const exitCode = await run(
    ['update', '1', '--group', 'does-not-exist'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.deepEqual(capturedBody, { groupId: 'does-not-exist' });
  assert.equal(exitCode, 1);
  assert.deepEqual(out, []);
  assert.deepEqual(err, ['Error: "groupId" does not match an existing group: does-not-exist']);
});

test('AC6: add --group creates the task in that group', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedBody;
  const fetchImpl = async (url, options) => {
    capturedBody = JSON.parse(options.body);
    return {
      ok: true,
      status: 201,
      statusText: 'Created',
      json: async () => ({ id: 1, title: 'Write report', completed: false, groupId: 'g2', groupName: 'Work' }),
    };
  };

  const exitCode = await run(
    ['add', 'Write', 'report', '--group', 'g2'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.deepEqual(capturedBody, { title: 'Write report', groupId: 'g2' });
  assert.deepEqual(out, ['Added task 1  [ ] Write report (group: Work)']);
  assert.deepEqual(err, []);
});

test('AC6: add without --group sends no groupId field and shows the API\'s current default group', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedBody;
  const fetchImpl = async (url, options) => {
    capturedBody = JSON.parse(options.body);
    return {
      ok: true,
      status: 201,
      statusText: 'Created',
      json: async () => ({ id: 2, title: 'Buy milk', completed: false, groupId: 'g1', groupName: 'General' }),
    };
  };

  const exitCode = await run(['add', 'Buy', 'milk'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(capturedBody, { title: 'Buy milk' });
  assert.deepEqual(out, ['Added task 2  [ ] Buy milk (group: General)']);
  assert.deepEqual(err, []);
});

test('AC7: list --group filters to that group and prints exactly what the API returns', async () => {
  const { stdout, stderr, out } = captureOutput();
  let capturedUrl;
  const fetchImpl = async (url) => {
    capturedUrl = url;
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ([{ id: 1, title: 'Write report', completed: false, groupId: 'g2', groupName: 'Work' }]),
    };
  };

  const exitCode = await run(
    ['list', '--group', 'g2'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.equal(capturedUrl, 'http://localhost:3000/tasks?group=g2');
  assert.deepEqual(out, ['1  [ ] Write report (group: Work)']);
});

test('AC7: list --group combines with --overdue and --tag', async () => {
  const { stdout, stderr, out } = captureOutput();
  let capturedUrl;
  const fetchImpl = async (url) => {
    capturedUrl = url;
    return { ok: true, status: 200, statusText: 'OK', json: async () => [] };
  };

  const exitCode = await run(
    ['list', '--group', 'g2', '--overdue', '--tag', 'home'],
    { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr },
  );

  assert.equal(exitCode, 0);
  assert.equal(capturedUrl, 'http://localhost:3000/tasks?overdue=true&tag=home&group=g2');
  assert.deepEqual(out, ['No tasks.']);
});

test('AC8: every printed task line shows (group: <name>), even for the default group', async () => {
  const { stdout, stderr, out } = captureOutput();
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ([
      { id: 1, title: 'Buy milk', completed: false, priority: 'normal', groupId: 'g1', groupName: 'General' },
    ]),
  });

  const exitCode = await run(['list'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, ['1  [ ] Buy milk (group: General)']);
});

test('AC8: the group annotation is shown alongside a non-default priority, unlike the conditional priority annotation', async () => {
  const { stdout, stderr, out } = captureOutput();
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ([
      { id: 1, title: 'Ship the release', completed: false, priority: 'high', groupId: 'g2', groupName: 'Work' },
    ]),
  });

  const exitCode = await run(['list'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.deepEqual(out, ['1  [ ] Ship the release (priority: high) (group: Work)']);
});

test('AC1/AC2/AC3/AC4: usage text documents the group add/list/default/delete commands', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const fetchImpl = async () => { throw new Error('should not be called'); };

  const exitCode = await run([], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  const usage = out.join('\n');
  assert.match(usage, /group add <name>/);
  assert.match(usage, /group list/);
  assert.match(usage, /group default <id>/);
  assert.match(usage, /group delete <id>/);
  assert.deepEqual(err, []);
});

test('AC5/AC6/AC7: usage text documents the --group flag on update, add, and list', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const fetchImpl = async () => { throw new Error('should not be called'); };

  const exitCode = await run([], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  const usage = out.join('\n');
  const groupFlagMentions = (usage.match(/--group <id>/g) || []).length;
  assert.ok(groupFlagMentions >= 3, 'expected --group <id> to be documented on add, list, and update');
  assert.deepEqual(err, []);
});

test('AC1/AC2/AC3/AC4/AC5/AC6/AC7: README documents the group commands and the --group flag', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');

  assert.match(readme, /group add <name>/);
  assert.match(readme, /group list/);
  assert.match(readme, /group default <id>/);
  assert.match(readme, /group delete <id>/);
  assert.match(readme, /--group <id>/);
});

test('AC8: README documents that every task line shows its group', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');

  assert.match(readme, /\(group: /);
});

test('AC1: summary prints exactly one line, "{total} todos: {open} open, {done} done, {overdue} overdue"', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  let capturedUrl;
  let capturedOptions;
  const fetchImpl = async (url, options) => {
    capturedUrl = url;
    capturedOptions = options;
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ total: 5, open: 3, done: 2, overdue: 1 }),
    };
  };

  const exitCode = await run(['summary'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  assert.equal(capturedUrl, 'http://localhost:3000/tasks/summary');
  assert.equal(capturedOptions.method, 'GET');
  assert.deepEqual(out, ['5 todos: 3 open, 2 done, 1 overdue']);
  assert.deepEqual(err, []);
});

test('AC2: usage text documents the summary command', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const fetchImpl = async () => { throw new Error('should not be called'); };

  const exitCode = await run([], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 0);
  const usage = out.join('\n');
  assert.match(usage, /^\s*summary\s+/m);
  assert.deepEqual(err, []);
});

test('AC3: summary reports a clear error when the API is unreachable', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const fetchImpl = async () => { throw new Error('connect ECONNREFUSED'); };

  const exitCode = await run(['summary'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 1);
  assert.deepEqual(out, []);
  assert.equal(err.length, 1);
  assert.match(err[0], /^Error: /);
  assert.match(err[0], /http:\/\/localhost:3000/);
});

test('AC3: summary reports the API\'s error message when it returns an error', async () => {
  const { stdout, stderr, out, err } = captureOutput();
  const fetchImpl = async () => ({
    ok: false,
    status: 500,
    statusText: 'Internal Server Error',
    json: async () => ({ error: 'summary unavailable' }),
  });

  const exitCode = await run(['summary'], { baseUrl: 'http://localhost:3000', fetchImpl, stdout, stderr });

  assert.equal(exitCode, 1);
  assert.deepEqual(out, []);
  assert.deepEqual(err, ['Error: summary unavailable']);
});

test('AC5: README documents the summary command in the commands table, the example list, and its output format', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');

  assert.match(readme, /\| `summary`/);
  assert.match(readme, /node bin\/todo\.js summary/);
  assert.match(readme, /\d+ todos: \d+ open, \d+ done, \d+ overdue/);
});
