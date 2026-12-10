require('dotenv').config({ path: require('node:path').resolve(__dirname, '../.env') });
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const store = require('../src/storage/jsonStore');
const students = require('../src/services/studentService');
const auth = require('../src/services/authService');
const ml = require('../src/services/mlClient');

const demoRoles = ['Student', 'Faculty', 'Counsellor'];
const rosterSeed = 731;

async function seed() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seeding is disabled in production');
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 12) throw new Error('Set DEMO_PASSWORD to a 12+ character development-only password');

  await auth.provisionAdmin();
  for (const role of demoRoles) {
    const email = `${role.toLowerCase()}.demo@example.test`;
    await store.update('users', async users => {
      let user = users.find(item => item.email === email);
      if (!user) {
        user = { id: crypto.randomUUID(), name: `${role} Demo`, email, role, passwordHash: await bcrypt.hash(password, 12), createdAt: new Date().toISOString() };
        users.push(user);
      } else if (user.role !== role) {
        throw new Error(`Demo account ${email} already exists with a different role; no role was changed`);
      }
      if (role === 'Student') {
        const students = await store.read('students');
        if (!students.some(student => student.ownerId === user.id)) {
          await store.update('students', records => records.push({
            id: crypto.randomUUID(),
            ownerId: user.id,
            name: user.name,
            email,
            synthetic: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }));
        }
      }
    });
  }

  const generated = await students.generate(24, rosterSeed);
  const syntheticRoster = (await students.list()).filter(student => student.email?.startsWith(`synthetic.${rosterSeed}.`));
  const rosterIds = syntheticRoster.map(student => student.id);
  const users = await store.read('users');
  const staff = users.filter(user => ['Faculty', 'Counsellor'].includes(user.role) && user.email.endsWith('.demo@example.test'));
  for (const user of staff) {
    await store.update('users', records => {
      const current = records.find(item => item.id === user.id);
      if (current) current.assignedStudents = rosterIds;
    });
  }

  const saved = new Set((await store.read('predictions')).filter(item => item.syntheticDemo === true).map(item => item.studentId));
  const unsaved = syntheticRoster.filter(student => !saved.has(student.id));
  const admin = users.find(user => user.role === 'Admin');
  const requester = admin || staff.find(user => user.role === 'Faculty');
  let predictionCount = 0;
  for (const student of unsaved) {
    const result = await ml.predict({
      model: 'logistic_regression',
      features: { attendance: student.attendance, grade: student.grade, engagement: student.engagement }
    });
    await store.update('predictions', items => {
      if (items.some(item => item.syntheticDemo === true && item.studentId === student.id)) return;
      items.push({
        id: crypto.randomUUID(),
        studentId: student.id,
        model: result.model,
        probability: result.probability,
        risk: result.risk,
        factors: result.factors,
        limitations: result.limitations,
        createdAt: new Date().toISOString(),
        requestedBy: requester?.id || null,
        syntheticDemo: true
      });
    });
    predictionCount += 1;
  }

  console.log(`Development demo ready: ${generated.length} new synthetic profiles, ${predictionCount} newly computed model predictions, and Student/Faculty/Counsellor demo accounts.`);
  if (!admin) console.log('No Admin account is configured. Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD in backend\\.env, then restart the API to provision one.');
  console.log('Demo accounts share DEMO_PASSWORD; it was not printed. All saved predictions came from the running ML service.');
}

seed().catch(error => {
  console.error(`Demo seeding failed: ${error.message}`);
  process.exitCode = 1;
});
