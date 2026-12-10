const express = require('express');
const controller = require('../controllers/apiController');
const { authenticate, allowRoles } = require('../middleware/auth');
const { asyncRoute } = require('../utils/errors');
const store = require('../storage/jsonStore');
const { AppError } = require('../utils/errors');

const router = express.Router();
const route = handler => asyncRoute(handler);

router.post('/auth/register', route(controller.register));
router.post('/auth/login', route(controller.login));
router.patch('/auth/profile', authenticate, asyncRoute(async (req, res, next) => {
  const user = (await store.read('users')).find(item => item.id === req.auth.sub);
  if (!user) return next(new AppError(401, 'Session user no longer exists'));
  req.user = { id: user.id, name: user.name, email: user.email, role: user.role };
  return controller.updateProfile(req, res);
}));
router.post('/auth/logout', (req, res) => {
  res.clearCookie('edusupport_session', { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/' });
  res.status(204).end();
});
router.get('/health', (req, res) => res.json({ status: 'ok' }));
router.get('/auth/me', authenticate, route(async (req, res) => {
  const user = (await store.read('users')).find(item => item.id === req.auth.sub);
  if (!user) throw new AppError(401, 'Session user no longer exists');
  req.user = { ...user };
  delete req.user.passwordHash;
  const owned = (await store.read('students')).find(item => item.ownerId === user.id);
  if (owned) req.user.studentId = owned.id;
  controller.me(req, res);
}));
router.use(authenticate);
router.use(asyncRoute(async (req, res, next) => {
  const user = (await store.read('users')).find(item => item.id === req.auth.sub);
  if (!user) throw new AppError(401, 'Session user no longer exists');
  req.user = { ...user };
  delete req.user.passwordHash;
  const owned = (await store.read('students')).find(item => item.ownerId === user.id);
  if (owned) req.user.studentId = owned.id;
  next();
}));

router.get('/students', route(controller.listStudents));
router.get('/students/export.csv', route(controller.exportStudents));
router.post('/students/import.csv', allowRoles('Admin'), route(controller.importStudents));
router.post('/students/generate', allowRoles('Admin'), route(controller.generateStudents));
router.post('/students', allowRoles('Admin'), route(controller.createStudent));
router.get('/students/:id/report.csv', route(controller.exportStudentReport));
router.get('/students/:id', route(controller.getStudent));
router.patch('/students/:id', route(controller.updateStudent));
router.delete('/students/:id', allowRoles('Admin'), route(controller.deleteStudent));

router.post('/predictions', allowRoles('Admin', 'Faculty'), route(controller.prediction));
router.get('/predictions', allowRoles('Admin', 'Faculty', 'Counsellor'), route(controller.listPredictions));
router.get('/risk-summary', allowRoles('Admin', 'Faculty', 'Counsellor'), route(controller.riskSummary));
router.get('/model-evaluation', allowRoles('Admin'), route(controller.evaluation));

router.get('/counselling-cases', route(controller.listCases));
router.post('/counselling-cases', allowRoles('Admin', 'Faculty', 'Counsellor'), route(controller.createCase));
router.patch('/counselling-cases/:id', route(controller.updateCase));
router.get('/counselling-cases/:id/interventions', route(controller.getInterventions));
router.post('/counselling-cases/:id/interventions', route(controller.addIntervention));

router.get('/students/:id/progress', route(controller.listProgress));
router.post('/students/:id/progress', allowRoles('Admin', 'Faculty', 'Counsellor'), route(controller.createProgress));
router.get('/reports/summary', allowRoles('Admin', 'Faculty'), route(controller.report));

router.get('/admin/users', allowRoles('Admin'), route(controller.users));
router.patch('/admin/users/:id/role', allowRoles('Admin'), route(controller.changeRole));
router.patch('/admin/users/:id/assignments', allowRoles('Admin'), route(async (req, res) => {
  const { studentIds } = req.body || {};
  if (!Array.isArray(studentIds) || studentIds.some(id => typeof id !== 'string')) throw new AppError(400, 'studentIds must be an array of identifiers');
  const validIds = new Set((await store.read('students')).map(student => student.id));
  if (studentIds.some(id => !validIds.has(id))) throw new AppError(400, 'Assignments include an unknown student');
  const user = await store.update('users', users => {
    const item = users.find(candidate => candidate.id === req.params.id);
    if (!item || !['Faculty', 'Counsellor'].includes(item.role)) throw new AppError(404, 'Faculty or Counsellor account not found');
    item.assignedStudents = [...new Set(studentIds)];
    return { id: item.id, name: item.name, email: item.email, role: item.role, assignedStudents: item.assignedStudents };
  });
  res.json({ user });
}));
module.exports = router;
