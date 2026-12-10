const crypto = require('node:crypto');
const store = require('../storage/jsonStore');
const { AppError } = require('../utils/errors');

const allowedFields = ['name', 'email', 'grade', 'attendance', 'engagement', 'synthetic'];
function validateStudent(input, partial = false) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError(400, 'Student object is required');
  const keys = Object.keys(input);
  if (keys.some(key => !allowedFields.includes(key))) throw new AppError(400, 'Student contains unsupported fields');
  if (!partial && input.synthetic !== true) throw new AppError(400, 'Only explicitly synthetic student records may be created');
  if ('synthetic' in input && input.synthetic !== true) throw new AppError(400, 'Student records must remain explicitly synthetic');
  if (!partial || 'name' in input) if (typeof input.name !== 'string' || input.name.trim().length < 2 || input.name.length > 100) throw new AppError(400, 'Name must be 2-100 characters');
  if ('email' in input && input.email !== '' && (typeof input.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email))) throw new AppError(400, 'Email is invalid');
  if ('grade' in input && (typeof input.grade !== 'number' || input.grade < 0 || input.grade > 100)) throw new AppError(400, 'Grade must be between 0 and 100');
  if ('attendance' in input && (typeof input.attendance !== 'number' || input.attendance < 0 || input.attendance > 100)) throw new AppError(400, 'Attendance must be between 0 and 100');
  if ('engagement' in input && (typeof input.engagement !== 'number' || input.engagement < 0 || input.engagement > 10)) throw new AppError(400, 'Engagement must be between 0 and 10');
}

async function list(filters = {}) {
  let students = await store.read('students');
  if (filters.search) {
    const query = filters.search.toLowerCase();
    students = students.filter(student => `${student.name} ${student.email || ''} ${student.id}`.toLowerCase().includes(query));
  }
  if (filters.ownerId) students = students.filter(student => student.ownerId === filters.ownerId);
  return students;
}

async function get(id) {
  const student = (await store.read('students')).find(record => record.id === id);
  if (!student) throw new AppError(404, 'Student not found');
  return student;
}

async function create(input, ownerId = null) {
  validateStudent(input);
  return store.update('students', records => {
    const email = input.email?.trim().toLowerCase() || '';
    if (email && records.some(record => record.email?.toLowerCase() === email)) throw new AppError(409, 'Student email is already in use');
    const student = { id: crypto.randomUUID(), ...input, name: input.name.trim(), email, ownerId, synthetic: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    records.push(student);
    return student;
  });
}

async function update(id, input) {
  validateStudent(input, true);
  return store.update('students', records => {
    const student = records.find(record => record.id === id);
    if (!student) throw new AppError(404, 'Student not found');
    const email = input.email?.trim().toLowerCase();
    if (email && records.some(record => record.id !== id && record.email?.toLowerCase() === email)) throw new AppError(409, 'Student email is already in use');
    Object.assign(student, input, { ...(email ? { email } : {}), updatedAt: new Date().toISOString() });
    return student;
  });
}

async function remove(id) {
  const student = await store.update('students', records => {
    const index = records.findIndex(student => student.id === id);
    if (index < 0) throw new AppError(404, 'Student not found');
    return records.splice(index, 1)[0];
  });
  const removedCases = await store.update('counselling-cases', cases => {
    const removed = cases.filter(record => record.studentId === id).map(record => record.id);
    const removedIds = new Set(removed);
    for (let index = cases.length - 1; index >= 0; index -= 1) if (removedIds.has(cases[index].id)) cases.splice(index, 1);
    return removedIds;
  });
  await Promise.all([
    store.update('predictions', items => { for (let index = items.length - 1; index >= 0; index -= 1) if (items[index].studentId === id) items.splice(index, 1); }),
    store.update('progress-records', items => { for (let index = items.length - 1; index >= 0; index -= 1) if (items[index].studentId === id) items.splice(index, 1); }),
    store.update('interventions', items => { for (let index = items.length - 1; index >= 0; index -= 1) if (removedCases.has(items[index].caseId)) items.splice(index, 1); })
  ]);
  return student;
}

function generate(count, seed) {
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new AppError(400, 'count must be an integer from 1 to 100');
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647) throw new AppError(400, 'seed must be an integer from 0 to 2147483647');
  let state = seed || 1;
  const random = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const names = ['Avery Morgan', 'Jordan Ellis', 'Riley Parker', 'Casey Bennett', 'Taylor Quinn', 'Morgan Reed', 'Jamie Brooks', 'Cameron Hayes'];
  return store.update('students', records => {
    const generated = [];
    for (let index = 0; index < count; index += 1) {
      const key = `synthetic-student-v1:${seed}:${index}`;
      const digest = crypto.createHash('sha256').update(key).digest('hex');
      const id = `${digest.slice(0, 8)}-${digest.slice(8, 12)}-4${digest.slice(13, 16)}-a${digest.slice(17, 20)}-${digest.slice(20, 32)}`;
      if (records.some(record => record.id === id)) continue;
      const student = {
        id,
        name: `${names[Math.floor(random() * names.length)]} ${index + 1}`,
        email: `synthetic.${seed}.${index}@example.test`,
        grade: Math.round(45 + random() * 54),
        attendance: Math.round(40 + random() * 60),
        engagement: Math.round(random() * 100) / 10,
        synthetic: true,
        ownerId: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      records.push(student);
      generated.push(student);
    }
    return generated;
  });
}

module.exports = { list, get, create, update, remove, generate, validateStudent };
