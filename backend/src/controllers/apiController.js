const crypto = require('node:crypto');
const store = require('../storage/jsonStore');
const authService = require('../services/authService');
const students = require('../services/studentService');
const records = require('../services/recordsService');
const ml = require('../services/mlClient');
const audit = require('../services/auditService');
const { AppError } = require('../utils/errors');
const { signInToken, cookieOptions, assertAuthConfigured } = require('../middleware/auth');

const safeUser = user => ({ id: user.id, name: user.name, email: user.email, role: user.role });

async function register(req, res) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw new AppError(400, 'Registration details must be a JSON object');
  assertAuthConfigured();
  const user = await authService.register(req.body);
  await students.create({ name: user.name, email: user.email, synthetic: true }, user.id);
  res.status(201).json({ user });
}

async function login(req, res) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw new AppError(400, 'Login details must be a JSON object');
  const user = await authService.login(req.body);
  res.cookie('edusupport_session', signInToken(user), cookieOptions);
  res.json({ user });
}

async function updateProfile(req, res) {
  const user = await authService.updateProfile(req.user.id, req.body);
  await audit.record(req.user, 'profile.update', user.id);
  res.json({ user });
}

async function me(req, res) { res.json({ user: safeUser(req.user) }); }

async function listStudents(req, res) {
  const filters = { search: typeof req.query.search === 'string' ? req.query.search.slice(0, 100) : '' };
  if (req.user.role === 'Student') filters.ownerId = req.user.id;
  let result = await students.list(filters);
  if (req.user.role === 'Faculty') result = result.filter(item => req.user.assignedStudents?.includes(item.id));
  if (req.user.role === 'Counsellor') {
    const cases = await store.read('counselling-cases');
    const ids = new Set([...(req.user.assignedStudents || []), ...cases.filter(item => item.counsellorId === req.user.id).map(item => item.studentId)]);
    result = result.filter(item => ids.has(item.id));
  }
  if (['Faculty', 'Counsellor'].includes(req.user.role)) {
    result = result.map(({ id, name, grade, attendance, engagement, synthetic, createdAt, updatedAt }) => ({
      id, name, grade, attendance, engagement, synthetic, createdAt, updatedAt
    }));
  }
  res.json({ students: result });
}

async function getStudent(req, res) {
  const record = await records.assignedStudent(req.user, req.params.id);
  const student = ['Admin', 'Student'].includes(req.user.role) ? record : {
    id: record.id, name: record.name, grade: record.grade, attendance: record.attendance,
    engagement: record.engagement, synthetic: record.synthetic, createdAt: record.createdAt, updatedAt: record.updatedAt
  };
  res.json({ student });
}

async function createStudent(req, res) {
  const student = await students.create(req.body);
  await audit.record(req.user, 'student.create', student.id);
  res.status(201).json({ student });
}

async function generateStudents(req, res) {
  const { count, seed } = req.body || {};
  const generated = await students.generate(count, seed);
  if (generated.length) await audit.record(req.user, 'student.generate', `${seed}:${generated.length}`);
  res.status(201).json({ generated: generated.length, students: generated });
}

async function updateStudent(req, res) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw new AppError(400, 'Student changes must be a JSON object');
  const existing = await records.assignedStudent(req.user, req.params.id);
  if (req.user.role === 'Student' && Object.keys(req.body).some(key => !['name', 'email'].includes(key))) throw new AppError(403, 'Students may update only their name and email');
  if (!['Admin', 'Student'].includes(req.user.role)) throw new AppError(403, 'Only Admin or the student can edit this profile');
  const student = await students.update(existing.id, req.body);
  await audit.record(req.user, 'student.update', student.id);
  res.json({ student });
}

async function deleteStudent(req, res) {
  const student = await students.remove(req.params.id);
  await audit.record(req.user, 'student.delete', student.id);
  res.json({ student });
}

async function prediction(req, res) {
  if (!req.body || !['studentId', 'features'].every(key => key in req.body)) throw new AppError(400, 'studentId and features are required');
  await records.assignedStudent(req.user, req.body.studentId);
  const result = await ml.predict({ features: req.body.features, model: req.body.model });
  const entry = { id: crypto.randomUUID(), studentId: req.body.studentId, model: result.model, probability: result.probability, risk: result.risk, factors: result.factors, limitations: result.limitations, createdAt: new Date().toISOString(), requestedBy: req.user.id };
  await store.update('predictions', items => items.push(entry));
  await audit.record(req.user, 'prediction.create', entry.id);
  res.status(201).json({ prediction: entry, evaluationLabel: result.evaluationLabel });
}

async function listPredictions(req, res) { res.json({ predictions: await records.predictionsFor(req.user) }); }

async function riskSummary(req, res) {
  const visible = await records.predictionsFor(req.user);
  const latest = new Map();
  for (const item of visible) {
    const previous = latest.get(item.studentId);
    if (!previous || new Date(item.createdAt) > new Date(previous.createdAt)) latest.set(item.studentId, item);
  }
  const results = [...latest.values()].map(item => ({ studentId: item.studentId, risk: item.risk, probability: item.probability, createdAt: item.createdAt }));
  res.json({ studentsWithPredictions: results.length, byRisk: { high: results.filter(item => item.risk === 'high').length, medium: results.filter(item => item.risk === 'medium').length, low: results.filter(item => item.risk === 'low').length }, results });
}

async function listCases(req, res) {
  let cases = await store.read('counselling-cases');
  if (req.user.role === 'Counsellor') cases = cases.filter(item => item.counsellorId === req.user.id);
  if (req.user.role === 'Student') cases = cases.filter(item => item.studentId === req.user.studentId);
  if (req.user.role === 'Faculty') cases = cases.filter(item => req.user.assignedStudents?.includes(item.studentId));
  if (req.user.role === 'Faculty') cases = cases.map(({ notes, ...item }) => item);
  res.json({ cases });
}

async function createCase(req, res) {
  const result = await records.createCase(req.user, req.body);
  await audit.record(req.user, 'counselling.create', result.id);
  res.status(201).json({ case: result });
}

async function updateCase(req, res) {
  const input = req.body || {};
  if (typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length === 0 || Object.keys(input).some(key => !['status', 'priority'].includes(key))) throw new AppError(400, 'Case update must contain status or priority only');
  const cases = await store.read('counselling-cases');
  const current = cases.find(item => item.id === req.params.id);
  if (!current) throw new AppError(404, 'Counselling case not found');
  if (!['Admin', 'Counsellor'].includes(req.user.role) || (req.user.role === 'Counsellor' && current.counsellorId !== req.user.id)) throw new AppError(403, 'Only the assigned counsellor or Admin can update this case');
  if (input.status && !['open', 'in-progress', 'closed'].includes(input.status)) throw new AppError(400, 'Invalid case status');
  if (input.priority !== undefined && !['low', 'normal', 'high'].includes(input.priority)) throw new AppError(400, 'Invalid case priority');
  const updated = await store.update('counselling-cases', items => {
    const item = items.find(record => record.id === req.params.id);
    if (input.status) item.status = input.status;
    if (input.priority && ['low', 'normal', 'high'].includes(input.priority)) item.priority = input.priority;
    item.updatedAt = new Date().toISOString();
    return item;
  });
  await audit.record(req.user, 'counselling.update', updated.id);
  res.json({ case: updated });
}

async function addIntervention(req, res) {
  const result = await records.addIntervention(req.user, req.params.id, req.body);
  await audit.record(req.user, 'intervention.create', result.id);
  res.status(201).json({ intervention: result });
}

async function getInterventions(req, res) {
  const cases = await store.read('counselling-cases');
  const target = cases.find(item => item.id === req.params.id);
  if (!target) throw new AppError(404, 'Counselling case not found');
  if (req.user.role === 'Counsellor' && target.counsellorId !== req.user.id) throw new AppError(403, 'Not assigned to this case');
  if (req.user.role === 'Faculty' && !req.user.assignedStudents?.includes(target.studentId)) throw new AppError(403, 'Not assigned to this student');
  if (!['Admin', 'Counsellor'].includes(req.user.role)) throw new AppError(403, 'Counselling notes are restricted');
  const interventions = (await store.read('interventions')).filter(item => item.caseId === target.id);
  res.json({ interventions });
}

async function listProgress(req, res) {
  await records.assignedStudent(req.user, req.params.id);
  const progress = (await store.read('progress-records')).filter(item => item.studentId === req.params.id).sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  res.json({ progress });
}

async function createProgress(req, res) {
  const result = await records.addProgress(req.user, req.params.id, req.body);
  await audit.record(req.user, 'progress.create', result.id);
  res.status(201).json({ progress: result });
}

async function report(req, res) {
  if (req.user.role === 'Student') throw new AppError(403, 'Reports are staff-only');
  const visibleStudents = await students.list();
  const permitted = req.user.role === 'Admin' ? visibleStudents : visibleStudents.filter(item => req.user.assignedStudents?.includes(item.id));
  const predictionHistory = await records.predictionsFor(req.user);
  const progress = (await store.read('progress-records')).filter(item => permitted.some(student => student.id === item.studentId));
  res.json({ studentCount: permitted.length, predictionCount: predictionHistory.length, progressCount: progress.length, generatedAt: new Date().toISOString() });
}

async function exportStudentReport(req, res) {
  const student = await records.assignedStudent(req.user, req.params.id);
  const progress = (await store.read('progress-records'))
    .filter(item => item.studentId === student.id)
    .sort((left, right) => left.occurredAt.localeCompare(right.occurredAt));
  const rows = [
    ['record_type', 'recorded_at', 'detail', 'synthetic'],
    ['student_profile', student.updatedAt || student.createdAt || '', `name=${student.name}; grade=${student.grade ?? ''}; attendance=${student.attendance ?? ''}; engagement=${student.engagement ?? ''}`, 'true'],
    ...progress.map(item => [
      item.milestone ? `progress_milestone:${item.milestone}` : 'progress_observation',
      item.occurredAt,
      item.observation,
      'true'
    ])
  ];
  const csv = rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  res.type('text/csv').attachment('synthetic-student-progress-report.csv').send(csv);
}

async function evaluation(req, res) { res.json(await ml.evaluate()); }

async function users(req, res) {
  const result = (await store.read('users')).map(user => ({ ...safeUser(user), ...(user.assignedStudents ? { assignedStudents: user.assignedStudents } : {}) }));
  res.json({ users: result });
}

async function changeRole(req, res) {
  const { role } = req.body || {};
  if (!['Faculty', 'Counsellor', 'Student'].includes(role)) throw new AppError(400, 'Only Faculty, Counsellor, and Student roles may be assigned');
  if (req.params.id === req.user.id) throw new AppError(400, 'You cannot change your own role');
  const updated = await store.update('users', async items => {
    const user = items.find(item => item.id === req.params.id);
    if (!user) throw new AppError(404, 'User not found');
    user.role = role;
    return safeUser(user);
  });
  await audit.record(req.user, 'user.role-change', updated.id);
  res.json({ user: updated });
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\u0000-\u0020]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
function parseCsvLine(line) {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && quoted && line[index + 1] === '"') { cell += '"'; index += 1; }
    else if (character === '"') quoted = !quoted;
    else if (character === ',' && !quoted) { cells.push(cell); cell = ''; }
    else cell += character;
  }
  if (quoted) throw new AppError(400, 'CSV contains an unclosed quoted field');
  cells.push(cell);
  return cells;
}
async function exportStudents(req, res) {
  if (!['Admin', 'Faculty'].includes(req.user.role)) throw new AppError(403, 'Student export is restricted to Admin and Faculty');
  const items = await students.list();
  const visible = req.user.role === 'Admin' ? items : items.filter(item => req.user.assignedStudents?.includes(item.id));
  const rows = ['id,name,email,grade,attendance,engagement,synthetic', ...visible.map(item => [item.id, item.name, item.email, item.grade, item.attendance, item.engagement, item.synthetic].map(csvCell).join(','))];
  res.type('text/csv').attachment('synthetic-students.csv').send(rows.join('\r\n'));
}

async function importStudents(req, res) {
  if (req.user.role !== 'Admin') throw new AppError(403, 'Only Admin can import students');
  if (typeof req.body.csv !== 'string' || req.body.csv.length > 1000000) throw new AppError(400, 'CSV content is required and must be under 1MB');
  const lines = req.body.csv.trim().split(/\r?\n/);
  if (lines.length < 2 || lines.length > 1001 || parseCsvLine(lines[0]).join(',').toLowerCase() !== 'name,email,grade,attendance,engagement,synthetic') throw new AppError(400, 'Expected header: name,email,grade,attendance,engagement,synthetic');
  const rows = lines.slice(1).map(parseCsvLine);
  if (rows.some(row => row.length !== 6 || row[5].toLowerCase() !== 'true')) throw new AppError(400, 'Only explicitly synthetic CSV records are accepted');
  const validatedRows = rows.map(row => {
    const [name, email, grade, attendance, engagement] = row;
    if (!/^\d+(\.\d+)?$/.test(grade) || !/^\d+(\.\d+)?$/.test(attendance) || !/^\d+(\.\d+)?$/.test(engagement)) throw new AppError(400, 'CSV numeric fields must contain valid numbers');
    const input = { name, email: email.trim().toLowerCase(), grade: Number(grade), attendance: Number(attendance), engagement: Number(engagement), synthetic: true };
    students.validateStudent(input);
    return input;
  });
  const emails = validatedRows.map(row => row.email).filter(Boolean);
  const existingEmails = new Set((await students.list()).map(student => student.email?.toLowerCase()).filter(Boolean));
  if (emails.some(email => existingEmails.has(email)) || new Set(emails).size !== emails.length) throw new AppError(409, 'CSV contains a student email that is already in use');
  const created = await store.update('students', items => {
    const now = new Date().toISOString();
    const added = validatedRows.map(input => ({ id: crypto.randomUUID(), ...input, createdAt: now, updatedAt: now, ownerId: null }));
    items.push(...added);
    return added;
  });
  if (created.length) await audit.record(req.user, 'student.import', `count:${created.length}`);
  res.status(201).json({ imported: created.length });
}

module.exports = { register, login, updateProfile, me, listStudents, getStudent, createStudent, generateStudents, updateStudent, deleteStudent, prediction, listPredictions, riskSummary, listCases, createCase, updateCase, addIntervention, getInterventions, listProgress, createProgress, report, exportStudentReport, evaluation, users, changeRole, exportStudents, importStudents };
