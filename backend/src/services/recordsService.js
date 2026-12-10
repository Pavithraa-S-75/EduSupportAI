const crypto = require('node:crypto');
const store = require('../storage/jsonStore');
const { AppError } = require('../utils/errors');

async function assignedStudent(user, studentId) {
  const student = (await store.read('students')).find(item => item.id === studentId);
  if (!student) throw new AppError(404, 'Student not found');
  if (user.role === 'Admin') return student;
  if (user.role === 'Student' && student.ownerId === user.id) return student;
  if (user.role === 'Faculty' && user.assignedStudents?.includes(studentId)) return student;
  if (user.role === 'Counsellor') {
    const cases = await store.read('counselling-cases');
    if (user.assignedStudents?.includes(studentId) || cases.some(item => item.studentId === studentId && item.counsellorId === user.id)) return student;
  }
  throw new AppError(403, 'You are not assigned to this student');
}

async function predictionsFor(user) {
  const records = await store.read('predictions');
  if (user.role === 'Admin') return records;
  const visible = [];
  for (const item of records) {
    try { await assignedStudent(user, item.studentId); visible.push(item); } catch (error) { if (!(error instanceof AppError) || error.status !== 403) throw error; }
  }
  return visible;
}

async function createCase(user, input) {
  if (!input || typeof input.studentId !== 'string' || typeof input.summary !== 'string' || input.summary.trim().length < 4 || input.summary.length > 500) throw new AppError(400, 'Student and a 4-500 character case summary are required');
  if (!['Admin', 'Faculty', 'Counsellor'].includes(user.role)) throw new AppError(403, 'Insufficient permissions');
  if (input.priority !== undefined && !['low', 'normal', 'high'].includes(input.priority)) throw new AppError(400, 'Case priority must be low, normal, or high');
  await assignedStudent(user, input.studentId);
  if (user.role === 'Faculty' && input.counsellorId) throw new AppError(403, 'Faculty cannot assign counsellors');
  const counsellorId = user.role === 'Counsellor' ? user.id : input.counsellorId || null;
  if (counsellorId) {
    const counsellor = (await store.read('users')).find(item => item.id === counsellorId && item.role === 'Counsellor');
    if (!counsellor) throw new AppError(400, 'Assigned counsellor was not found');
  }
  return store.update('counselling-cases', cases => {
    const record = { id: crypto.randomUUID(), studentId: input.studentId, counsellorId, summary: input.summary.trim(), status: 'open', priority: ['low', 'normal', 'high'].includes(input.priority) ? input.priority : 'normal', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    cases.push(record);
    return record;
  });
}

async function addIntervention(user, caseId, input) {
  const cases = await store.read('counselling-cases');
  const record = cases.find(item => item.id === caseId);
  if (!record) throw new AppError(404, 'Counselling case not found');
  if (!['Admin', 'Counsellor'].includes(user.role) || (user.role === 'Counsellor' && record.counsellorId !== user.id)) throw new AppError(403, 'Only the assigned counsellor or Admin can update interventions');
  if (!input || typeof input.note !== 'string' || input.note.trim().length < 2) throw new AppError(400, 'Intervention note is required');
  if (input.note.length > 5000) throw new AppError(400, 'Intervention note must be 5000 characters or fewer');
  if (input.type !== undefined && (typeof input.type !== 'string' || input.type.length > 60)) throw new AppError(400, 'Intervention type must be 60 characters or fewer');
  if (input.followUpAt !== undefined && input.followUpAt !== null && (typeof input.followUpAt !== 'string' || Number.isNaN(Date.parse(input.followUpAt)))) throw new AppError(400, 'Follow-up date must be a valid date');
  if (input.outcome !== undefined && input.outcome !== null && (typeof input.outcome !== 'string' || input.outcome.length > 500)) throw new AppError(400, 'Intervention outcome must be under 500 characters');
  const intervention = { id: crypto.randomUUID(), caseId, type: String(input.type || 'support').slice(0, 60), note: input.note.trim(), followUpAt: input.followUpAt || null, outcome: input.outcome || null, createdAt: new Date().toISOString(), actorId: user.id };
  await store.update('interventions', items => items.push(intervention));
  return intervention;
}

async function addProgress(user, studentId, input) {
  await assignedStudent(user, studentId);
  if (!['Admin', 'Faculty', 'Counsellor'].includes(user.role)) throw new AppError(403, 'Students cannot create staff progress notes');
  if (!input || typeof input.observation !== 'string' || input.observation.trim().length < 2) throw new AppError(400, 'Progress observation is required');
  const occurredAt = input.occurredAt || new Date().toISOString();
  if (Number.isNaN(Date.parse(occurredAt))) throw new AppError(400, 'Progress date is invalid');
  return store.update('progress-records', items => {
    const progress = { id: crypto.randomUUID(), studentId, observation: input.observation.trim(), milestone: typeof input.milestone === 'string' ? input.milestone.slice(0, 120) : null, occurredAt: new Date(occurredAt).toISOString(), actorId: user.id };
    items.push(progress);
    return progress;
  });
}

module.exports = { assignedStudent, predictionsFor, createCase, addIntervention, addProgress };
