const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const client = require('../src/services/mlClient');

afterEach(() => mock.restoreAll());

test('ML client reports unavailable service explicitly', async t => {
  t.mock.method(global, 'fetch', async () => { throw new Error('connection refused'); });
  await assert.rejects(client.predict({ features: {} }), error => error.status === 503 && /unavailable/.test(error.message));
});

test('ML client enforces its configured timeout', async t => {
  process.env.ML_SERVICE_TIMEOUT_MS = '10';
  t.mock.method(global, 'fetch', async (url, options) => new Promise((resolve, reject) => {
    options.signal.addEventListener('abort', () => {
      const error = new Error('aborted');
      error.name = 'AbortError';
      reject(error);
    }, { once: true });
  }));
  await assert.rejects(client.evaluate(), error => error.status === 503 && /timed out/.test(error.message));
  delete process.env.ML_SERVICE_TIMEOUT_MS;
});

test('ML client surfaces service validation failures', async t => {
  t.mock.method(global, 'fetch', async () => ({ ok: false, status: 400, json: async () => ({ error: 'invalid features' }) }));
  await assert.rejects(client.predict({ features: {} }), error => error.status === 400 && error.message === 'invalid features');
});
