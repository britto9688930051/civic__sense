const jwt = require('jsonwebtoken');
const env = require('../config/env');
const db = require('../config/db');

const COOKIE_NAME = 'civicsense_token';

function extractToken(req) {
  if (req.cookies && req.cookies[COOKIE_NAME]) {
    return req.cookies[COOKIE_NAME];
  }
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

async function fetchActivePrincipal(role, id) {
  if (role === 'citizen') {
    const rows = await db.query(
      'SELECT id, full_name, mobile_number, email, ward_number, address, is_active FROM users WHERE id = ? LIMIT 1',
      [id]
    );
    if (!rows.length || !rows[0].is_active) return null;
    return {
      id: rows[0].id,
      role: 'citizen',
      identifier: rows[0].mobile_number,
      full_name: rows[0].full_name,
      email: rows[0].email,
      ward_number: rows[0].ward_number,
      address: rows[0].address,
    };
  }

  if (role === 'admin') {
    const rows = await db.query(
      'SELECT id, username, full_name, email, phone, designation, is_active FROM admins WHERE id = ? LIMIT 1',
      [id]
    );
    if (!rows.length || !rows[0].is_active) return null;
    return {
      id: rows[0].id,
      role: 'admin',
      identifier: rows[0].username,
      full_name: rows[0].full_name,
      email: rows[0].email,
      phone: rows[0].phone,
      designation: rows[0].designation,
    };
  }

  if (role === 'worker') {
    const rows = await db.query(
      `SELECT w.id, w.worker_code, w.full_name, w.phone, w.email, w.department_id,
              w.specialization, w.availability_status, w.is_active, d.name AS department_name
       FROM workers w
       LEFT JOIN departments d ON d.id = w.department_id
       WHERE w.id = ? LIMIT 1`,
      [id]
    );
    if (!rows.length || !rows[0].is_active) return null;
    return {
      id: rows[0].id,
      role: 'worker',
      identifier: rows[0].worker_code,
      full_name: rows[0].full_name,
      phone: rows[0].phone,
      email: rows[0].email,
      department_id: rows[0].department_id,
      department_name: rows[0].department_name,
      specialization: rows[0].specialization,
      availability_status: rows[0].availability_status,
    };
  }

  return null;
}

async function authenticate(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const principal = await fetchActivePrincipal(decoded.role, decoded.id);
    if (!principal) {
      return res.status(401).json({ success: false, message: 'Account not found or inactive.' });
    }

    req.user = principal;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired session.' });
  }
}

function authorizeRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Access denied for your role.' });
    }
    next();
  };
}

function signAuthToken(payload) {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
  });
}

module.exports = {
  COOKIE_NAME,
  authenticate,
  authorizeRoles,
  signAuthToken,
  setAuthCookie,
  clearAuthCookie,
  fetchActivePrincipal,
};
