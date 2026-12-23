const bcrypt = require('bcryptjs');
const db = require('../config/db');
const {
  sanitizeText,
  isValidCategory,
  isValidEmail,
  isValidCitizenPassword,
  CATEGORY_DEPARTMENT_MAP,
} = require('../utils/validators');
const { generateComplaintCode } = require('../utils/idGenerator');

async function getDashboard(req, res, next) {
  try {
    const userId = req.user.id;
    const [summary] = await db.query(
      `SELECT
        COUNT(*) AS total_complaints,
        SUM(status IN ('Submitted', 'Under Verification', 'Verified')) AS pending_count,
        SUM(status IN ('Worker Assigned', 'In Progress')) AS in_progress_count,
        SUM(status IN ('Resolved', 'Closed')) AS resolved_count
       FROM complaints
       WHERE user_id = ?`,
      [userId]
    );

    const [notifCount] = await db.query(
      `SELECT COUNT(*) AS unread_notifications
       FROM notifications
       WHERE recipient_role = 'citizen' AND recipient_id = ? AND is_read = 0`,
      [userId]
    );

    const recentComplaints = await db.query(
      `SELECT c.id, c.complaint_code, c.title, c.category, c.location_text, c.status, c.priority, c.created_at
       FROM complaints c
       WHERE c.user_id = ?
       ORDER BY c.created_at DESC
       LIMIT 5`,
      [userId]
    );

    return res.json({
      success: true,
      summary: {
        ...summary,
        unread_notifications: notifCount?.unread_notifications || 0,
      },
      recentComplaints,
    });
  } catch (err) {
    next(err);
  }
}

async function createComplaint(req, res, next) {
  const conn = await db.getConnection();
  try {
    const title = sanitizeText(req.body.title);
    const category = sanitizeText(req.body.category);
    const description = sanitizeText(req.body.description);
    const locationText = sanitizeText(req.body.location_text);
    const wardNumber = sanitizeText(req.body.ward_number || req.user.ward_number || '');
    const latitude = req.body.latitude !== undefined && req.body.latitude !== '' ? Number(req.body.latitude) : null;
    const longitude = req.body.longitude !== undefined && req.body.longitude !== '' ? Number(req.body.longitude) : null;

    if (!title || title.length < 4) {
      return res.status(400).json({ success: false, message: 'Complaint title must be at least 4 characters.' });
    }
    if (!isValidCategory(category)) {
      return res.status(400).json({ success: false, message: 'Please select a valid issue category.' });
    }
    if (!description || description.length < 10) {
      return res.status(400).json({ success: false, message: 'Description must be at least 10 characters.' });
    }
    if (!locationText || locationText.length < 3) {
      return res.status(400).json({ success: false, message: 'Issue location is required.' });
    }
    if ((latitude !== null && Number.isNaN(latitude)) || (longitude !== null && Number.isNaN(longitude))) {
      return res.status(400).json({ success: false, message: 'Invalid GPS coordinates.' });
    }

    await conn.beginTransaction();

    const deptCode = CATEGORY_DEPARTMENT_MAP[category];
    const [deptRows] = await conn.execute('SELECT id FROM departments WHERE code = ? LIMIT 1', [deptCode]);
    const departmentId = deptRows[0]?.id || null;

    const complaintCode = await generateComplaintCode(conn);

    const [insertRes] = await conn.execute(
      `INSERT INTO complaints (
        complaint_code, user_id, department_id, title, category, description,
        location_text, ward_number, latitude, longitude, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted')`,
      [
        complaintCode,
        req.user.id,
        departmentId,
        title,
        category,
        description,
        locationText,
        wardNumber || null,
        latitude,
        longitude,
      ]
    );

    const complaintId = insertRes.insertId;

    if (req.file) {
      const imageUrl = `/uploads/${req.file.filename}`;
      await conn.execute(
        `INSERT INTO complaint_images (complaint_id, image_url, image_type, uploaded_by_role, uploaded_by_id, caption)
         VALUES (?, ?, 'before', 'citizen', ?, ?)`,
        [complaintId, imageUrl, req.user.id, 'Issue photo uploaded by citizen']
      );
    }

    await conn.execute(
      `INSERT INTO complaint_status_history (complaint_id, status, remarks, changed_by_role, changed_by_id, changed_by_name)
       VALUES (?, 'Submitted', 'Complaint registered by citizen', 'citizen', ?, ?)`,
      [complaintId, req.user.id, req.user.full_name]
    );

    await conn.execute(
      `INSERT INTO notifications (recipient_role, recipient_id, complaint_id, title, message)
       VALUES ('citizen', ?, ?, ?, ?)`,
      [
        req.user.id,
        complaintId,
        `Complaint Registered: ${complaintCode}`,
        `Your complaint "${title}" has been submitted and awaits Panchayat verification.`,
      ]
    );

    const [admins] = await conn.execute('SELECT id FROM admins WHERE is_active = 1');
    for (const adm of admins) {
      await conn.execute(
        `INSERT INTO notifications (recipient_role, recipient_id, complaint_id, title, message)
         VALUES ('admin', ?, ?, ?, ?)`,
        [
          adm.id,
          complaintId,
          `New Complaint ${complaintCode}`,
          `${req.user.full_name} reported "${title}" under ${category}.`,
        ]
      );
    }

    await conn.commit();

    return res.status(201).json({
      success: true,
      message: `Complaint submitted successfully! Your Complaint ID is ${complaintCode}.`,
      complaint: {
        id: complaintId,
        complaint_code: complaintCode,
        title,
        category,
        status: 'Submitted',
      },
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

async function listMyComplaints(req, res, next) {
  try {
    const status = sanitizeText(req.query.status || '');
    const params = [req.user.id];
    let statusClause = '';
    if (status) {
      statusClause = 'AND c.status = ?';
      params.push(status);
    }

    const complaints = await db.query(
      `SELECT c.id, c.complaint_code, c.title, c.category, c.location_text, c.ward_number,
              c.priority, c.status, c.created_at, c.updated_at, c.resolved_at,
              w.full_name AS worker_name, w.worker_code,
              (SELECT ci.image_url FROM complaint_images ci WHERE ci.complaint_id = c.id AND ci.image_type = 'before' LIMIT 1) AS before_photo,
              (SELECT ci.image_url FROM complaint_images ci WHERE ci.complaint_id = c.id AND ci.image_type = 'after' LIMIT 1) AS after_photo,
              (SELECT f.rating FROM feedback f WHERE f.complaint_id = c.id LIMIT 1) AS feedback_rating
       FROM complaints c
       LEFT JOIN assignments a ON a.id = (
         SELECT a2.id FROM assignments a2
         WHERE a2.complaint_id = c.id AND a2.assignment_status != 'Reassigned'
         ORDER BY a2.id DESC LIMIT 1
       )
       LEFT JOIN workers w ON w.id = a.worker_id
       WHERE c.user_id = ? ${statusClause}
       ORDER BY c.created_at DESC`,
      params
    );

    return res.json({ success: true, complaints });
  } catch (err) {
    next(err);
  }
}

async function getMyComplaintDetail(req, res, next) {
  try {
    const complaintId = Number(req.params.id);
    if (!complaintId) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID.' });
    }

    const rows = await db.query(
      `SELECT c.*, d.name AS department_name
       FROM complaints c
       LEFT JOIN departments d ON d.id = c.department_id
       WHERE c.id = ? AND c.user_id = ? LIMIT 1`,
      [complaintId, req.user.id]
    );

    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }

    const images = await db.query(
      'SELECT id, image_url, image_type, caption, created_at FROM complaint_images WHERE complaint_id = ? ORDER BY created_at ASC',
      [complaintId]
    );

    const assignments = await db.query(
      `SELECT a.assignment_status, a.assigned_at, a.due_date, a.completed_at,
              w.worker_code, w.full_name AS worker_name, w.phone AS worker_phone
       FROM assignments a
       JOIN workers w ON w.id = a.worker_id
       WHERE a.complaint_id = ? AND a.assignment_status != 'Reassigned'
       ORDER BY a.id DESC LIMIT 1`,
      [complaintId]
    );

    const history = await db.query(
      'SELECT status, remarks, changed_by_role, changed_by_name, created_at FROM complaint_status_history WHERE complaint_id = ? ORDER BY created_at ASC, id ASC',
      [complaintId]
    );

    const feedback = await db.query(
      'SELECT rating, comments, created_at FROM feedback WHERE complaint_id = ? LIMIT 1',
      [complaintId]
    );

    return res.json({
      success: true,
      complaint: rows[0],
      images,
      assignment: assignments[0] || null,
      history,
      feedback: feedback[0] || null,
    });
  } catch (err) {
    next(err);
  }
}

async function trackMyComplaint(req, res, next) {
  try {
    const code = sanitizeText(req.params.code).toUpperCase();
    const rows = await db.query(
      `SELECT c.*, d.name AS department_name
       FROM complaints c
       LEFT JOIN departments d ON d.id = c.department_id
       WHERE c.complaint_code = ? AND c.user_id = ? LIMIT 1`,
      [code, req.user.id]
    );

    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'No complaint found with that ID under your account.' });
    }

    const complaint = rows[0];
    const images = await db.query(
      'SELECT image_url, image_type, caption, created_at FROM complaint_images WHERE complaint_id = ? ORDER BY created_at ASC',
      [complaint.id]
    );
    const history = await db.query(
      'SELECT status, remarks, changed_by_role, changed_by_name, created_at FROM complaint_status_history WHERE complaint_id = ? ORDER BY created_at ASC, id ASC',
      [complaint.id]
    );

    return res.json({ success: true, complaint, images, history });
  } catch (err) {
    next(err);
  }
}

async function submitFeedback(req, res, next) {
  try {
    const complaintId = Number(req.params.id);
    const rating = Number(req.body.rating);
    const comments = sanitizeText(req.body.comments || '');

    if (!complaintId || Number.isNaN(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Rating between 1 and 5 is required.' });
    }

    const rows = await db.query(
      'SELECT id, status FROM complaints WHERE id = ? AND user_id = ? LIMIT 1',
      [complaintId, req.user.id]
    );
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }
    if (!['Resolved', 'Closed'].includes(rows[0].status)) {
      return res.status(400).json({ success: false, message: 'Feedback can only be submitted after complaint is Resolved or Closed.' });
    }

    const existing = await db.query('SELECT id FROM feedback WHERE complaint_id = ? LIMIT 1', [complaintId]);
    if (existing.length > 0) {
      return res.status(409).json({ success: false, message: 'Feedback already submitted for this complaint.' });
    }

    await db.query(
      'INSERT INTO feedback (complaint_id, user_id, rating, comments) VALUES (?, ?, ?, ?)',
      [complaintId, req.user.id, rating, comments || null]
    );

    return res.status(201).json({ success: true, message: 'Thank you for your feedback!' });
  } catch (err) {
    next(err);
  }
}

async function getNotifications(req, res, next) {
  try {
    const notifications = await db.query(
      `SELECT n.*, c.complaint_code
       FROM notifications n
       LEFT JOIN complaints c ON c.id = n.complaint_id
       WHERE n.recipient_role = 'citizen' AND n.recipient_id = ?
       ORDER BY n.created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    return res.json({ success: true, notifications });
  } catch (err) {
    next(err);
  }
}

async function markNotificationRead(req, res, next) {
  try {
    const id = Number(req.params.id);
    await db.query(
      `UPDATE notifications SET is_read = 1
       WHERE id = ? AND recipient_role = 'citizen' AND recipient_id = ?`,
      [id, req.user.id]
    );
    return res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

async function markAllNotificationsRead(req, res, next) {
  try {
    await db.query(
      `UPDATE notifications SET is_read = 1
       WHERE recipient_role = 'citizen' AND recipient_id = ?`,
      [req.user.id]
    );
    return res.json({ success: true, message: 'All notifications marked as read.' });
  } catch (err) {
    next(err);
  }
}

async function getProfile(req, res, next) {
  try {
    const rows = await db.query(
      'SELECT id, full_name, mobile_number, email, address, ward_number, created_at FROM users WHERE id = ? LIMIT 1',
      [req.user.id]
    );
    return res.json({ success: true, profile: rows[0] });
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const fullName = sanitizeText(req.body.full_name);
    const email = sanitizeText(req.body.email || '') || null;
    const address = sanitizeText(req.body.address || '');
    const wardNumber = sanitizeText(req.body.ward_number || '');

    if (!fullName || fullName.length < 2) {
      return res.status(400).json({ success: false, message: 'Full name is required.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Invalid email address.' });
    }
    if (email) {
      const dup = await db.query('SELECT id FROM users WHERE email = ? AND id != ? LIMIT 1', [email, req.user.id]);
      if (dup.length > 0) {
        return res.status(409).json({ success: false, message: 'Email is already used by another account.' });
      }
    }

    await db.query(
      'UPDATE users SET full_name = ?, email = ?, address = ?, ward_number = ? WHERE id = ?',
      [fullName, email, address || null, wardNumber || null, req.user.id]
    );

    return res.json({ success: true, message: 'Profile updated successfully.' });
  } catch (err) {
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const currentPassword = String(req.body.current_password || '');
    const newPassword = String(req.body.new_password || '');

    if (!currentPassword || !isValidCitizenPassword(newPassword)) {
      return res.status(400).json({ success: false, message: 'Current password and a 5-digit numeric new password are required.' });
    }

    const rows = await db.query('SELECT password_hash FROM users WHERE id = ? LIMIT 1', [req.user.id]);
    const match = await bcrypt.compare(currentPassword, rows[0].password_hash);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
    }

    const hash = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.user.id]);
    return res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboard,
  createComplaint,
  listMyComplaints,
  getMyComplaintDetail,
  trackMyComplaint,
  submitFeedback,
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getProfile,
  updateProfile,
  changePassword,
};
