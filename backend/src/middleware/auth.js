const jwt = require('jsonwebtoken');
const { AppError } = require('../utils/errors');

const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 8 * 60 * 60 * 1000
};

function assertAuthConfigured() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new AppError(503, 'Authentication is not configured securely. Set JWT_SECRET to at least 32 characters and restart the API.');
}

function signInToken(user) {
  assertAuthConfigured();
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '8h' });
}

function authenticate(req, res, next) {
  const token = req.cookies?.edusupport_session;
  if (!token) return next(new AppError(401, 'Authentication required'));
  try {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET is not configured');
    req.auth = jwt.verify(token, process.env.JWT_SECRET);
    return next();
  } catch {
    return next(new AppError(401, 'Session is invalid or expired'));
  }
}

function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return next(new AppError(403, 'Insufficient permissions'));
    return next();
  };
}

module.exports = { authenticate, allowRoles, signInToken, cookieOptions, assertAuthConfigured };
