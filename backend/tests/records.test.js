const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

process.env.EDUSUPPORT_DATA_DIR = path.join(os.tmpdir(), `edusupport-records-${process.pid}`);
const store = require('../src/storage/jsonStore');
const students = require('../src/services/studentService');
const records = require('../src/services/recordsService');
const { AppError } = require('../src/utils/errors');

test('assigned support work saves dated progress and counsellor-only intervention records', async () => {
  const student = await students.create({ name: 'Synthetic Learner', synthetic: true });
  const counsellor = { id: 'counsellor-1', role: 'Counsellor', assignedStudents: [student.id] };
  await store.update('users', users => users.push({ ...counsellor, email: 'counsellor@example.test' }));
  const faculty = { id: 'faculty-1', role: 'Faculty', assignedStudents: [student.id] };
  const supportCase = await records.createCase({ id: 'admin', role: 'Admin' }, { studentId: student.id, summary: 'Attendance support', priority: 'normal', counsellorId: counsellor.id });
  assert.equal(supportCase.status, 'open');
  await assert.rejects(records.createCase(faculty, { studentId: student.id, summary: 'Case assignment', counsellorId: counsellor.id }), error => error.status === 403);
  const intervention = await records.addIntervention(counsellor, supportCase.id, { note: 'Discussed study support', followUpAt: '2030-01-15T10:00:00.000Z' });
  assert.equal((await store.read('interventions'))[0].id, intervention.id);
  await assert.rejects(records.addIntervention({ id: 'other', role: 'Counsellor' }, supportCase.id, { note: 'Not assigned' }), error => error.status === 403);
  const progress = await records.addProgress(faculty, student.id, { observation: 'Completed first support check-in', milestone: 'Check-in' });
  assert.equal((await store.read('progress-records'))[0].occurredAt, progress.occurredAt);
  await assert.rejects(records.addIntervention(counsellor, supportCase.id, { note: 'Invalid date', followUpAt: 'not-a-date' }), error => error.status === 400);
  await assert.rejects(records.createCase({ id: 'faculty-1', role: 'Faculty', assignedStudents: [] }, { studentId: student.id, summary: 'Unauthorized referral' }), error => error instanceof AppError && error.status === 403);
});

test('deleting a synthetic profile removes linked records and counselling details', async () => {
  const student = await students.create({ name: 'Record Cascade Learner', synthetic: true });
  const supportCase = await records.createCase({ id: 'admin', role: 'Admin' }, { studentId: student.id, summary: 'Support plan' });
  await records.addIntervention({ id: 'counsellor', role: 'Counsellor' }, supportCase.id, { note: 'Private session' }).catch(error => {
    assert.equal(error.status, 403);
  });
  await records.addIntervention({ id: 'admin', role: 'Admin' }, supportCase.id, { note: 'Administrative support' });
  await records.addProgress({ id: 'admin', role: 'Admin' }, student.id, { observation: 'Progress note' });
  await store.update('predictions', items => items.push({ id: 'prediction-1', studentId: student.id }));
  await students.remove(student.id);
  assert.equal((await store.read('students')).some(item => item.id === student.id), false);
  assert.equal((await store.read('predictions')).some(item => item.studentId === student.id), false);
  assert.equal((await store.read('progress-records')).some(item => item.studentId === student.id), false);
  assert.equal((await store.read('counselling-cases')).some(item => item.id === supportCase.id), false);
  assert.equal((await store.read('interventions')).some(item => item.caseId === supportCase.id), false);
});

after(async () => { await fs.rm(process.env.EDUSUPPORT_DATA_DIR, { recursive: true, force: true }); });
