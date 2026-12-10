const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

process.env.EDUSUPPORT_DATA_DIR = path.join(os.tmpdir(), `edusupport-api-${process.pid}`);
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-longer-than-thirty-two-characters';
const store = require('../src/storage/jsonStore');
const app = require('../src/app');
const auth = require('../src/services/authService');
const { assertAuthConfigured } = require('../src/middleware/auth');
let server, base;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  await new Promise(resolve => server.close(resolve));
  await fs.rm(process.env.EDUSUPPORT_DATA_DIR, { recursive: true, force: true });
});

async function call(route, options = {}) {
  const url = new URL(`${base}${route}`);
  return new Promise((resolve, reject) => {
    const request = http.request({
      hostname: url.hostname,
      port: url.port,
      path: `${url.pathname}${url.search}`,
      method: options.method || 'GET',
      headers: { ...(options.body ? { 'content-type': 'application/json' } : {}), ...options.headers }
    }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        resolve({
          status: response.statusCode,
          headers: { get: name => response.headers[name.toLowerCase()] },
          json: async () => JSON.parse(body),
          text: async () => body
        });
      });
    });
    request.on('error', reject);
    request.setTimeout(20000, () => request.destroy(new Error('Test request timed out')));
    if (options.body) request.write(options.body);
    request.end();
  });
}

test('registration permits Student only; passwords are hashed and login works', async () => {
  const blocked = await call('/auth/register', { method: 'POST', body: JSON.stringify({ name: 'Admin Person', email: 'admin@example.test', password: 'long-enough-password', role: 'Admin' }) });
  assert.equal(blocked.status, 403);
  const registered = await call('/auth/register', { method: 'POST', body: JSON.stringify({ name: 'Student One', email: 'student@example.test', password: 'long-enough-password' }) });
  assert.equal(registered.status, 201);
  const user = (await store.read('users'))[0];
  assert.notEqual(user.passwordHash, 'long-enough-password');
  const badLogin = await call('/auth/login', { method: 'POST', body: JSON.stringify({ email: user.email, password: 'wrong-password' }) });
  assert.equal(badLogin.status, 401);
  const login = await call('/auth/login', { method: 'POST', body: JSON.stringify({ email: user.email, password: 'long-enough-password' }) });
  assert.equal(login.status, 200);
  assert.match(login.headers.get('set-cookie').join('; '), /HttpOnly/);
  const loginCookie = login.headers.get('set-cookie')[0].split(';')[0];
  const dashboardHeaders = { cookie: loginCookie };
  const studentResponse = await call('/students', { headers: dashboardHeaders });
  assert.equal(studentResponse.status, 200);
  assert.equal((await studentResponse.json()).students.length, 1);
  const caseResponse = await call('/counselling-cases', { headers: dashboardHeaders });
  assert.equal(caseResponse.status, 200);
  assert.deepEqual((await caseResponse.json()).cases, []);
});

test('public registration refuses to create an account if sessions are not configured', async () => {
  const previous = process.env.JWT_SECRET;
  delete process.env.JWT_SECRET;
  try {
    const response = await call('/auth/register', { method: 'POST', body: JSON.stringify({ name: 'Unconfigured Student', email: 'unconfigured@example.test', password: 'long-enough-password' }) });
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /Set JWT_SECRET/);
    assert.equal((await store.read('users')).some(item => item.email === 'unconfigured@example.test'), false);
  } finally {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  }
  assertAuthConfigured();
});

test('authenticated users can update their profile without changing their role', async () => {
  const user = await auth.register({ name: 'Profile Before', email: 'profile-before@example.test', password: 'long-enough-password' });
  await require('../src/services/studentService').create({ name: user.name, email: user.email, synthetic: true }, user.id);
  const token = require('jsonwebtoken').sign({ sub: user.id }, process.env.JWT_SECRET);
  const response = await call('/auth/profile', {
    method: 'PATCH',
    headers: { cookie: `edusupport_session=${token}` },
    body: JSON.stringify({ name: 'Profile After', email: 'profile-after@example.test' })
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).user, { id: user.id, name: 'Profile After', email: 'profile-after@example.test', role: 'Student' });
  assert.equal((await store.read('students')).find(student => student.ownerId === user.id).name, 'Profile After');
  await assert.rejects(auth.updateProfile(user.id, { role: 'Admin' }), /name or email only/);
});

test('students can download only their own CSV report with saved progress data', async () => {
  const user = await auth.register({ name: 'Report Student', email: 'report-student@example.test', password: 'long-enough-password' });
  const student = await require('../src/services/studentService').create({ name: user.name, email: user.email, synthetic: true }, user.id);
  await store.update('progress-records', items => {
    items.push({ id: 'saved-progress', studentId: student.id, occurredAt: '2025-01-02T10:00:00.000Z', observation: 'Recorded milestone, with details', milestone: 'Completed term', actorId: 'staff-id' });
  });
  const headers = { cookie: `edusupport_session=${require('jsonwebtoken').sign({ sub: user.id }, process.env.JWT_SECRET)}` };
  const report = await call(`/students/${student.id}/report.csv`, { headers });
  assert.equal(report.status, 200);
  assert.match(report.headers.get('content-type'), /text\/csv/);
  const csv = await report.text();
  assert.match(csv, /student_profile/);
  assert.match(csv, /"Recorded milestone, with details"/);
  assert.match(csv, /true/);
  await store.update('students', items => items.push({ id: 'other-report-student', ownerId: 'other-user', name: 'Other Student', synthetic: true }));
  assert.equal((await call('/students/other-report-student/report.csv', { headers })).status, 403);
});

test('direct API calls enforce authentication, roles, ownership and protected fields', async () => {
  assert.equal((await call('/students')).status, 401);
  const user = await auth.register({ name: 'Student Two', email: 'student2@example.test', password: 'long-enough-password' });
  const token = require('jsonwebtoken').sign({ sub: user.id }, process.env.JWT_SECRET);
  const headers = { cookie: `edusupport_session=${token}` };
  assert.equal((await call('/students', { headers })).status, 200);
  const create = await call('/students', { method: 'POST', headers, body: JSON.stringify({ name: 'Unauthorized', synthetic: true }) });
  assert.equal(create.status, 403);
  await require('../src/services/studentService').create({ name: 'Student Two', synthetic: true }, user.id);
  const own = (await store.read('students')).find(item => item.ownerId === user.id);
  const protectedUpdate = await call(`/students/${own.id}`, { method: 'PATCH', headers, body: JSON.stringify({ attendance: 2 }) });
  assert.equal(protectedUpdate.status, 403);
  const other = await store.update('students', records => { const item = { id: 'other-student', name: 'Other', synthetic: true }; records.push(item); return item; });
  const accessOther = await call(`/students/${other.id}`, { headers });
  assert.equal(accessOther.status, 403);
  assert.equal((await call('/admin/users', { headers })).status, 403);
  assert.equal((await call('/reports/summary', { headers })).status, 403);
  const faculty = await store.update('users', users => {
    const item = { id: 'faculty-user', name: 'Assigned Faculty', email: 'faculty@example.test', role: 'Faculty', assignedStudents: [own.id] };
    users.push(item);
    return item;
  });
  const facultyHeaders = { cookie: `edusupport_session=${require('jsonwebtoken').sign({ sub: faculty.id }, process.env.JWT_SECRET)}` };
  const facultyStudents = await call('/students', { headers: facultyHeaders });
  const visible = (await facultyStudents.json()).students;
  assert.equal(visible.length, 1);
  assert.equal(visible[0].email, undefined);
  assert.equal((await call(`/students/${other.id}`, { headers: facultyHeaders })).status, 403);
  assert.equal((await call('/model-evaluation', { headers: facultyHeaders })).status, 403);
});

test('configured Admin provisioning is idempotent and does not reset a password', async () => {
  process.env.ADMIN_NAME = 'Provisioned Admin'; process.env.ADMIN_EMAIL = 'provisioned@example.test'; process.env.ADMIN_PASSWORD = 'very-long-admin-password';
  await auth.provisionAdmin();
  const before = (await store.read('users')).find(item => item.email === process.env.ADMIN_EMAIL);
  process.env.ADMIN_PASSWORD = 'another-long-admin-password';
  await auth.provisionAdmin();
  const afterProvision = (await store.read('users')).find(item => item.email === process.env.ADMIN_EMAIL);
  assert.equal(afterProvision.passwordHash, before.passwordHash);
});

test('production startup refuses to run without a signing secret', async () => {
  const previousMode = process.env.NODE_ENV;
  const previousSecret = process.env.JWT_SECRET;
  process.env.NODE_ENV = 'production';
  delete process.env.JWT_SECRET;
  try {
    await assert.rejects(auth.provisionAdmin(), /JWT_SECRET with at least 32 characters/);
  } finally {
    process.env.NODE_ENV = previousMode;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test('Admin can generate reproducible synthetic profiles; CSV rejects unmarked data', async () => {
  process.env.ADMIN_NAME = 'API Test Admin';
  process.env.ADMIN_EMAIL = 'api-admin@example.test';
  process.env.ADMIN_PASSWORD = 'long-enough-admin-password';
  await auth.provisionAdmin();
  const admin = (await store.read('users')).find(item => item.email === process.env.ADMIN_EMAIL);
  const token = require('jsonwebtoken').sign({ sub: admin.id }, process.env.JWT_SECRET);
  const headers = { cookie: `edusupport_session=${token}` };
  assert.equal((await call('/health')).status, 200);
  const generated = await call('/students/generate', { method: 'POST', headers, body: JSON.stringify({ count: 3, seed: 987 }) });
  assert.equal(generated.status, 201);
  const roster = await generated.json();
  assert.equal(roster.generated, 3);
  const repeat = await call('/students/generate', { method: 'POST', headers, body: JSON.stringify({ count: 3, seed: 987 }) });
  assert.equal((await repeat.json()).generated, 0);
  const unmarked = await call('/students/import.csv', { method: 'POST', headers, body: JSON.stringify({ csv: 'name,email,grade,attendance,engagement,synthetic\nExample,example@example.test,80,90,8,false' }) });
  assert.equal(unmarked.status, 400);
  const invalidStudent = await call('/students/import.csv', { method: 'POST', headers, body: JSON.stringify({ csv: 'name,email,grade,attendance,engagement,synthetic\nExample,example@example.test,80,90,8,true' }) });
  assert.equal(invalidStudent.status, 201);
  assert.equal((await invalidStudent.json()).imported, 1);
  const counsellor = await store.update('users', users => {
    const item = { id: 'api-counsellor', name: 'API Counsellor', email: 'api-counsellor@example.test', role: 'Counsellor', passwordHash: 'not-used' };
    users.push(item);
    return item;
  });
  const assignment = await call(`/admin/users/${counsellor.id}/assignments`, { method: 'PATCH', headers, body: JSON.stringify({ studentIds: [roster.students[0].id] }) });
  assert.equal((await assignment.json()).user.assignedStudents.length, 1);
  const supportCase = await call('/counselling-cases', { method: 'POST', headers, body: JSON.stringify({ studentId: roster.students[0].id, counsellorId: counsellor.id, summary: 'Assigned API support case' }) });
  assert.equal(supportCase.status, 201);
  const caseId = (await supportCase.json()).case.id;
  const intervention = await call(`/counselling-cases/${caseId}/interventions`, { method: 'POST', headers, body: JSON.stringify({ note: 'Private API intervention' }) });
  assert.equal(intervention.status, 201);
  const counsellorHeaders = { cookie: `edusupport_session=${require('jsonwebtoken').sign({ sub: counsellor.id }, process.env.JWT_SECRET)}` };
  const visibleCases = await call('/counselling-cases', { headers: counsellorHeaders });
  assert.equal((await visibleCases.json()).cases.length, 1);
  assert.equal((await call(`/counselling-cases/${caseId}/interventions`, { headers: counsellorHeaders })).status, 200);
  const faculty = (await store.read('users')).find(user => user.id === 'faculty-user');
  await call(`/admin/users/${faculty.id}/assignments`, { method: 'PATCH', headers, body: JSON.stringify({ studentIds: [roster.students[0].id] }) });
  const facultyHeaders = { cookie: `edusupport_session=${require('jsonwebtoken').sign({ sub: faculty.id }, process.env.JWT_SECRET)}` };
  assert.equal((await call('/counselling-cases', { headers: facultyHeaders })).status, 200);
  assert.equal((await call(`/counselling-cases/${caseId}/interventions`, { headers: facultyHeaders })).status, 403);
});
