const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const store = require('../storage/jsonStore');
const { AppError } = require('../utils/errors');

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function register({ name, email, password, role }) {
  if (role !== undefined && role !== 'Student') throw new AppError(403, 'Public registration is limited to Student accounts');
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) throw new AppError(400, 'Name must be 2-80 characters');
  if (typeof email !== 'string' || !emailPattern.test(email)) throw new AppError(400, 'A valid email is required');
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) throw new AppError(400, 'Password must be 12-128 characters');
  return store.update('users', async users => {
    if (users.some(user => user.email.toLowerCase() === email.toLowerCase())) throw new AppError(409, 'Email is already registered');
    const user = { id: crypto.randomUUID(), name: name.trim(), email: email.toLowerCase(), passwordHash: await bcrypt.hash(password, 12), role: 'Student', createdAt: new Date().toISOString() };
    users.push(user);
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  });
}

async function login({ email, password }) {
  if (typeof email !== 'string' || typeof password !== 'string') throw new AppError(400, 'Email and password are required');
  const users = await store.read('users');
  const user = users.find(item => item.email === email.toLowerCase());
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new AppError(401, 'Invalid email or password');
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

async function updateProfile(userId, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length === 0 || Object.keys(input).some(key => !['name', 'email'].includes(key))) {
    throw new AppError(400, 'Profile changes must contain a name or email only');
  }
  if ('name' in input && (typeof input.name !== 'string' || input.name.trim().length < 2 || input.name.trim().length > 80)) {
    throw new AppError(400, 'Name must be 2-80 characters');
  }
  const email = input.email?.trim().toLowerCase();
  if ('email' in input && (typeof input.email !== 'string' || !emailPattern.test(email))) throw new AppError(400, 'A valid email is required');
  const updated = await store.update('users', users => {
    const user = users.find(item => item.id === userId);
    if (!user) throw new AppError(404, 'User not found');
    if (email && users.some(item => item.id !== userId && item.email === email)) throw new AppError(409, 'Email is already in use');
    if (input.name !== undefined) user.name = input.name.trim();
    if (email) user.email = email;
    user.updatedAt = new Date().toISOString();
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  });
  const ownedStudent = (await store.read('students')).find(item => item.ownerId === userId);
  if (ownedStudent) {
    await store.update('students', records => {
      const student = records.find(item => item.ownerId === userId);
      if (student) {
        if (input.name !== undefined) student.name = input.name.trim();
        if (email) student.email = email;
        student.updatedAt = new Date().toISOString();
      }
    });
  }
  return updated;
}

async function provisionAdmin() {
  const { ADMIN_NAME: name, ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
  if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) throw new Error('A JWT_SECRET with at least 32 characters is required in production');
  if (!name && !email && !password) {
    if (process.env.NODE_ENV === 'production') throw new Error('ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD are required in production');
    return;
  }
  if (!name || !email || !password || !emailPattern.test(email) || password.length < 16) throw new Error('Admin configuration requires a valid ADMIN_NAME, ADMIN_EMAIL, and 16+ character ADMIN_PASSWORD');
  const users = await store.read('users');
  if (users.some(user => user.email === email.toLowerCase())) return;
  await store.update('users', async records => {
    if (records.some(user => user.email === email.toLowerCase())) return;
    records.push({ id: crypto.randomUUID(), name, email: email.toLowerCase(), passwordHash: await bcrypt.hash(password, 12), role: 'Admin', createdAt: new Date().toISOString() });
  });
}

module.exports = { register, login, updateProfile, provisionAdmin };
