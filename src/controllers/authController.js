const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../config/db');
const {
  signAuthToken,
  setAuthCookie,
  clearAuthCookie,
} = require('../middleware/auth');
const {
  sanitizeText,
  isValidCitizenMobile,
  isValidEmail,
  isValidCitizenPassword,
} = require('../utils/validators');

const ROLE_REDIRECTS = {
  citizen: '/citizen/dashboard.html',
  admin: '/admin/dashboard.html',
  worker: '/worker/dashboard.html',
};

async function registerCitizen(req, res, next) {
  try {
    const fullName = sanitizeText(req.body.full_name);
    const mobileNumber = sanitizeText(req.body.mobile_number);
    const email = sanitizeText(req.body.email || '') || null;
    const password = String(req.body.password || '');
    const address = sanitizeText(req.body.address || '');
    const wardNumber = sanitizeText(req.body.ward_number || '');

    if (!fullName || fullName.length < 2) {
      return res.status(400).json({ success: false, message: 'Full name is required (min 2 characters).' });
    }
    if (!isValidCitizenMobile(mobileNumber)) {
      return res.status(400).json({ success: false, message: 'Enter a valid 10-digit mobile number.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
    }
    if (!isValidCitizenPassword(password)) {
      return res.status(400).json({ success: false, message: 'Citizen password must consist of exactly 5 numeric digits (0-9).' });
    }

    const existingMobile = await db.query(
      'SELECT id FROM users WHERE mobile_number = ? LIMIT 1',
      [mobileNumber]
    );
    if (existingMobile.length > 0) {
      return res.status(409).json({ success: false, message: 'Mobile number is already registered.' });
    }

    if (email) {
      const existingEmail = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
      if (existingEmail.length > 0) {
        return res.status(409).json({ success: false, message: 'Email address is already registered.' });
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await db.query(
      `INSERT INTO users (full_name, mobile_number, email, password_hash, address, ward_number)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [fullName, mobileNumber, email, passwordHash, address || null, wardNumber || null]
    );

    const userId = result.insertId;
    const token = signAuthToken({ id: userId, role: 'citizen' });
    setAuthCookie(res, token);

    return res.status(201).json({
      success: true,
      message: 'Citizen account registered successfully.',
      redirectUrl: ROLE_REDIRECTS.citizen,
      user: {
        id: userId,
        role: 'citizen',
        full_name: fullName,
        identifier: mobileNumber,
        email,
        ward_number: wardNumber || null,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function loginCitizen(req, res, next) {
  try {
    const mobileNumber = sanitizeText(req.body.mobile_number);
    const password = String(req.body.password || '');

    if (!isValidCitizenMobile(mobileNumber) || !isValidCitizenPassword(password)) {
      return res.status(400).json({ success: false, message: 'Enter a valid 10-digit mobile number and 5-digit numeric password.' });
    }

    const rows = await db.query(
      'SELECT id, full_name, mobile_number, email, ward_number, is_active FROM users WHERE mobile_number = ? LIMIT 1',
      [mobileNumber]
    );

    let user = rows[0] || null;

    if (user && !user.is_active) {
      return res.status(403).json({ success: false, message: 'Your citizen account has been deactivated. Contact Panchayat office.' });
    }

    if (!user) {
      const passwordHash = await bcrypt.hash(password, 10);
      const defaultName = `Citizen ${mobileNumber.slice(-4)}`;
      const result = await db.query(
        `INSERT INTO users (full_name, mobile_number, email, password_hash, address, ward_number)
         VALUES (?, ?, NULL, ?, NULL, NULL)`,
        [defaultName, mobileNumber, passwordHash]
      );
      user = {
        id: result.insertId,
        full_name: defaultName,
        mobile_number: mobileNumber,
        email: null,
        ward_number: null,
      };
    }

    const token = signAuthToken({ id: user.id, role: 'citizen' });
    setAuthCookie(res, token);

    return res.json({
      success: true,
      message: 'Citizen login successful.',
      redirectUrl: ROLE_REDIRECTS.citizen,
      user: {
        id: user.id,
        role: 'citizen',
        full_name: user.full_name,
        identifier: user.mobile_number,
        email: user.email,
        ward_number: user.ward_number,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function forgotPasswordCitizen(req, res, next) {
  try {
    const mobileNumber = sanitizeText(req.body.mobile_number);
    if (!isValidCitizenMobile(mobileNumber)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit registered mobile number.' });
    }

    const rows = await db.query(
      'SELECT id, full_name, is_active FROM users WHERE mobile_number = ? LIMIT 1',
      [mobileNumber]
    );
    if (!rows.length || !rows[0].is_active) {
      return res.status(404).json({ success: false, message: 'No active citizen account found for that mobile number.' });
    }

    const resetCode = String(crypto.randomInt(100000, 999999));
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await db.query(
      'UPDATE users SET reset_token = ?, reset_token_expires = ? WHERE id = ?',
      [resetCode, expiresAt, rows[0].id]
    );

    const payload = {
      success: true,
      message: 'A 6-digit password reset verification code has been generated (valid for 15 minutes).',
    };
    if (process.env.NODE_ENV !== 'production') {
      payload.demoResetCode = resetCode;
    }
    return res.json(payload);
  } catch (err) {
    next(err);
  }
}

async function resetPasswordCitizen(req, res, next) {
  try {
    const mobileNumber = sanitizeText(req.body.mobile_number);
    const resetCode = sanitizeText(req.body.reset_code);
    const newPassword = String(req.body.new_password || '');

    if (!isValidCitizenMobile(mobileNumber) || !resetCode) {
      return res.status(400).json({ success: false, message: '10-digit mobile number and verification code are required.' });
    }
    if (!isValidCitizenPassword(newPassword)) {
      return res.status(400).json({ success: false, message: 'New password must consist of exactly 5 numeric digits (0-9).' });
    }

    const rows = await db.query(
      'SELECT id, reset_token, reset_token_expires FROM users WHERE mobile_number = ? LIMIT 1',
      [mobileNumber]
    );
    if (!rows.length || !rows[0].reset_token || rows[0].reset_token !== resetCode) {
      return res.status(400).json({ success: false, message: 'Invalid verification code.' });
    }

    if (!rows[0].reset_token_expires || new Date(rows[0].reset_token_expires) < new Date()) {
      return res.status(400).json({ success: false, message: 'Verification code has expired. Please request a new one.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db.query(
      'UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires = NULL WHERE id = ?',
      [passwordHash, rows[0].id]
    );

    return res.json({
      success: true,
      message: 'Password reset successful. You can now sign in with your new password.',
    });
  } catch (err) {
    next(err);
  }
}

async function loginAdmin(req, res, next) {
  try {
    const username = sanitizeText(req.body.username);
    const password = String(req.body.password || '');

    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Admin username and password are required.' });
    }

    const rows = await db.query(
      'SELECT id, username, full_name, email, designation, password_hash, is_active FROM admins WHERE username = ? LIMIT 1',
      [username]
    );

    if (!rows.length) {
      return res.status(401).json({ success: false, message: 'Invalid admin username or password.' });
    }

    const admin = rows[0];
    if (!admin.is_active) {
      return res.status(403).json({ success: false, message: 'Admin account is inactive.' });
    }

    const isMatch = await bcrypt.compare(password, admin.password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid admin username or password.' });
    }

    const token = signAuthToken({ id: admin.id, role: 'admin' });
    setAuthCookie(res, token);

    return res.json({
      success: true,
      message: 'Admin login successful.',
      redirectUrl: ROLE_REDIRECTS.admin,
      user: {
        id: admin.id,
        role: 'admin',
        full_name: admin.full_name,
        identifier: admin.username,
        email: admin.email,
        designation: admin.designation,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function loginWorker(req, res, next) {
  try {
    const workerCode = sanitizeText(req.body.worker_code);
    const password = String(req.body.password || '');

    if (!workerCode || !password) {
      return res.status(400).json({ success: false, message: 'Worker ID and password are required.' });
    }

    const rows = await db.query(
      `SELECT w.id, w.worker_code, w.full_name, w.phone, w.email, w.department_id,
              w.specialization, w.password_hash, w.is_active, d.name AS department_name
       FROM workers w
       LEFT JOIN departments d ON d.id = w.department_id
       WHERE LOWER(w.worker_code) = LOWER(?) LIMIT 1`,
      [workerCode]
    );

    if (!rows.length) {
      return res.status(401).json({ success: false, message: 'Invalid Worker ID or password.' });
    }

    const worker = rows[0];
    if (!worker.is_active) {
      return res.status(403).json({ success: false, message: 'Worker account is inactive. Contact Administrator.' });
    }

    const isMatch = await bcrypt.compare(password, worker.password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid Worker ID or password.' });
    }

    const token = signAuthToken({ id: worker.id, role: 'worker' });
    setAuthCookie(res, token);

    return res.json({
      success: true,
      message: 'Worker login successful.',
      redirectUrl: ROLE_REDIRECTS.worker,
      user: {
        id: worker.id,
        role: 'worker',
        full_name: worker.full_name,
        identifier: worker.worker_code,
        email: worker.email,
        department_name: worker.department_name,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getCurrentUser(req, res) {
  return res.json({
    success: true,
    user: req.user,
  });
}

async function logout(_req, res) {
  clearAuthCookie(res);
  return res.json({
    success: true,
    message: 'Logged out successfully.',
  });
}

module.exports = {
  registerCitizen,
  loginCitizen,
  forgotPasswordCitizen,
  resetPasswordCitizen,
  loginAdmin,
  loginWorker,
  getCurrentUser,
  logout,
};
