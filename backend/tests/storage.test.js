const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
process.env.EDUSUPPORT_DATA_DIR = path.join(os.tmpdir(), `edusupport-data-${process.pid}`);
const store = require('../src/storage/jsonStore');
const students = require('../src/services/studentService');

test('JSON store serializes concurrent read-modify-write operations', async () => {
  await Promise.all(Array.from({ length: 80 }, (_, index) => store.update('concurrent-test', records => records.push(index))));
  const records = await store.read('concurrent-test');
  assert.equal(records.length, 80);
  assert.deepEqual(new Set(records), new Set(Array.from({ length: 80 }, (_, index) => index)));
});

test('synthetic student schema rejects unsupported and non-synthetic records', async () => {
  await assert.rejects(students.create({ name: 'Demo Student' }), /explicitly synthetic/);
  await assert.rejects(students.create({ name: 'Demo Student', synthetic: true, role: 'Admin' }), /unsupported fields/);
  const student = await students.create({ name: 'Demo Student', attendance: 80, synthetic: true });
  assert.equal(student.synthetic, true);
  assert.ok(student.id);
});

test('synthetic roster generation is seeded, bounded, and idempotent', async () => {
  const generated = await students.generate(5, 731);
  const repeated = await students.generate(5, 731);
  assert.equal(generated.length, 5);
  assert.equal(repeated.length, 0);
  const expectedFirstId = crypto.createHash('sha256').update('synthetic-student-v1:731:0').digest('hex');
  assert.equal(generated[0].id, `${expectedFirstId.slice(0, 8)}-${expectedFirstId.slice(8, 12)}-4${expectedFirstId.slice(13, 16)}-a${expectedFirstId.slice(17, 20)}-${expectedFirstId.slice(20, 32)}`);
  assert.ok(generated.every(item => item.synthetic && item.attendance >= 40 && item.attendance <= 100));
  assert.throws(() => students.generate(101, 731), /count must be/);
});

test('malformed JSON is quarantined and surfaced instead of silently reset', async () => {
  const file = path.join(process.env.EDUSUPPORT_DATA_DIR, 'broken-test.json');
  await fs.mkdir(process.env.EDUSUPPORT_DATA_DIR, { recursive: true });
  await fs.writeFile(file, '{invalid', 'utf8');
  await assert.rejects(store.read('broken-test'), /Invalid broken-test JSON moved/);
  const files = await fs.readdir(process.env.EDUSUPPORT_DATA_DIR);
  assert.ok(files.some(name => name.startsWith('broken-test.json.corrupt-')));
  assert.deepEqual(await store.read('broken-test'), []);
});

after(async () => { await fs.rm(process.env.EDUSUPPORT_DATA_DIR, { recursive: true, force: true }); });
