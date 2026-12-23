const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { sanitizeText, isStrongPassword, isValidEmail } = require('../utils/validators');

async function getDashboard(req, res, next) {
  try {
    const workerId = req.user.id;
    const [summary] = await db.query(
      `SELECT
        COUNT(*) AS total_assigned,
        SUM(a.assignment_status = 'Assigned') AS newly_assigned,
        SUM(a.assignment_status = 'In Progress') AS in_progress_count,
        SUM(a.assignment_status = 'Completed') AS completed_count
       FROM assignments a
       WHERE a.worker_id = ? AND a.assignment_status != 'Reassigned'`,
      [workerId]
    );

    const activeWorks = await db.query(
      `SELECT c.id, c.complaint_code, c.title, c.category, c.location_text, c.ward_number,
              c.priority, c.status, c.latitude, c.longitude,
              a.assignment_status, a.due_date, a.assigned_at, a.instructions
       FROM assignments a
       JOIN complaints c ON c.id = a.complaint_id
       WHERE a.worker_id = ? AND a.assignment_status IN ('Assigned', 'In Progress')
       ORDER BY FIELD(c.priority, 'Urgent', 'High', 'Medium', 'Low'), a.assigned_at DESC
       LIMIT 6`,
      [workerId]
    );

    const [notif] = await db.query(
      `SELECT COUNT(*) AS unread_notifications
       FROM notifications
       WHERE recipient_role = 'worker' AND recipient_id = ? AND is_read = 0`,
      [workerId]
    );

    return res.json({
      success: true,
      summary: {
        ...summary,
        unread_notifications: notif?.unread_notifications || 0,
      },
      activeWorks,
    });
  } catch (err) {
    next(err);
  }
}

async function listAssignedComplaints(req, res, next) {
  try {
    const filter = sanitizeText(req.query.filter || '');
    let filterClause = "AND a.assignment_status != 'Reassigned'";
    if (filter === 'active') {
      filterClause = "AND a.assignment_status IN ('Assigned', 'In Progress')";
    } else if (filter === 'completed') {
      filterClause = "AND a.assignment_status = 'Completed'";
    }

    const complaints = await db.query(
      `SELECT c.id, c.complaint_code, c.title, c.category, c.description, c.location_text,
              c.ward_number, c.latitude, c.longitude, c.priority, c.status, c.created_at, c.resolved_at,
              u.full_name AS citizen_name, u.mobile_number AS citizen_mobile,
              a.id AS assignment_id, a.assignment_status, a.instructions, a.due_date, a.assigned_at, a.completed_at,
              (SELECT ci.image_url FROM complaint_images ci WHERE ci.complaint_id = c.id AND ci.image_type = 'before' LIMIT 1) AS before_photo,
              (SELECT ci.image_url FROM complaint_images ci WHERE ci.complaint_id = c.id AND ci.image_type = 'after' ORDER BY ci.id DESC LIMIT 1) AS after_photo
       FROM assignments a
       JOIN complaints c ON c.id = a.complaint_id
       JOIN users u ON u.id = c.user_id
       WHERE a.worker_id = ? ${filterClause}
       ORDER BY a.assigned_at DESC`,
      [req.user.id]
    );

    return res.json({ success: true, complaints });
  } catch (err) {
    next(err);
  }
}

async function getWorkDetail(req, res, next) {
  try {
    const complaintId = Number(req.params.id);
    if (!complaintId) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID.' });
    }

    const rows = await db.query(
      `SELECT c.*, u.full_name AS citizen_name, u.mobile_number AS citizen_mobile,
              d.name AS department_name,
              a.id AS assignment_id, a.assignment_status, a.instructions, a.due_date, a.assigned_at, a.completed_at
       FROM assignments a
       JOIN complaints c ON c.id = a.complaint_id
       JOIN users u ON u.id = c.user_id
       LEFT JOIN departments d ON d.id = c.department_id
       WHERE a.complaint_id = ? AND a.worker_id = ? AND a.assignment_status != 'Reassigned'
       ORDER BY a.id DESC LIMIT 1`,
      [complaintId, req.user.id]
    );

    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Assigned complaint not found.' });
    }

    const images = await db.query(
      'SELECT id, image_url, image_type, caption, created_at FROM complaint_images WHERE complaint_id = ? ORDER BY created_at ASC',
      [complaintId]
    );

    const history = await db.query(
      'SELECT status, remarks, changed_by_role, changed_by_name, created_at FROM complaint_status_history WHERE complaint_id = ? ORDER BY created_at ASC, id ASC',
      [complaintId]
    );

    return res.json({
      success: true,
      work: rows[0],
      images,
      history,
    });
  } catch (err) {
    next(err);
  }
}

async function updateWorkStatus(req, res, next) {
  const conn = await db.getConnection();
  try {
    const complaintId = Number(req.params.id);
    const status = sanitizeText(req.body.status);
    const remarks = sanitizeText(req.body.remarks || '');

    if (!complaintId || !['In Progress', 'Resolved'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Workers can update status to "In Progress" or "Resolved".',
      });
    }

    await conn.beginTransaction();

    const [assignments] = await conn.execute(
      `SELECT a.id, c.complaint_code, c.user_id, c.title
       FROM assignments a
       JOIN complaints c ON c.id = a.complaint_id
       WHERE a.complaint_id = ? AND a.worker_id = ? AND a.assignment_status != 'Reassigned'
       ORDER BY a.id DESC LIMIT 1`,
      [complaintId, req.user.id]
    );

    if (!assignments.length) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Assigned complaint not found.' });
    }

    const task = assignments[0];
    const assignmentStatus = status === 'Resolved' ? 'Completed' : 'In Progress';

    await conn.execute(
      `UPDATE assignments
       SET assignment_status = ?,
           completed_at = CASE WHEN ? = 'Completed' THEN COALESCE(completed_at, NOW()) ELSE completed_at END
       WHERE id = ?`,
      [assignmentStatus, assignmentStatus, task.id]
    );

    await conn.execute(
      `UPDATE complaints
       SET status = ?,
           resolved_at = CASE WHEN ? = 'Resolved' THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END
       WHERE id = ?`,
      [status, status, complaintId]
    );

    if (status === 'Resolved') {
      const [otherActive] = await conn.execute(
        `SELECT COUNT(*) AS cnt FROM assignments
         WHERE worker_id = ? AND assignment_status IN ('Assigned', 'In Progress')`,
        [req.user.id]
      );
      if (Number(otherActive[0]?.cnt || 0) === 0) {
        await conn.execute("UPDATE workers SET availability_status = 'Available' WHERE id = ?", [req.user.id]);
      }
    }

    const logRemarks = remarks || `Work marked as ${status} by ${req.user.full_name} (${req.user.identifier})`;
    await conn.execute(
      `INSERT INTO complaint_status_history (complaint_id, status, remarks, changed_by_role, changed_by_id, changed_by_name)
       VALUES (?, ?, ?, 'worker', ?, ?)`,
      [complaintId, status, logRemarks, req.user.id, req.user.full_name]
    );

    await conn.execute(
      `INSERT INTO notifications (recipient_role, recipient_id, complaint_id, title, message)
       VALUES ('citizen', ?, ?, ?, ?)`,
      [
        task.user_id,
        complaintId,
        `Work Update (${task.complaint_code}): ${status}`,
        `Field worker ${req.user.full_name} updated "${task.title}" to "${status}".`,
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
          `Worker Update: ${task.complaint_code}`,
          `${req.user.full_name} (${req.user.identifier}) updated status to "${status}".`,
        ]
      );
    }

    await conn.commit();
    return res.json({ success: true, message: `Work status updated to "${status}".` });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

async function uploadAfterPhoto(req, res, next) {
  try {
    const complaintId = Number(req.params.id);
    const caption = sanitizeText(req.body.caption || 'After completion photo uploaded by worker');

    if (!complaintId) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID.' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please select an after-completion photo.' });
    }

    const assigned = await db.query(
      `SELECT id FROM assignments
       WHERE complaint_id = ? AND worker_id = ? AND assignment_status != 'Reassigned'
       LIMIT 1`,
      [complaintId, req.user.id]
    );
    if (!assigned.length) {
      return res.status(404).json({ success: false, message: 'Assigned complaint not found.' });
    }

    const imageUrl = `/uploads/${req.file.filename}`;
    await db.query(
      `INSERT INTO complaint_images (complaint_id, image_url, image_type, uploaded_by_role, uploaded_by_id, caption)
       VALUES (?, ?, 'after', 'worker', ?, ?)`,
      [complaintId, imageUrl, req.user.id, caption]
    );

    return res.status(201).json({
      success: true,
      message: 'After-completion photo uploaded successfully.',
      image_url: imageUrl,
    });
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
       WHERE n.recipient_role = 'worker' AND n.recipient_id = ?
       ORDER BY n.created_at DESC
       LIMIT 40`,
      [req.user.id]
    );
    return res.json({ success: true, notifications });
  } catch (err) {
    next(err);
  }
}

async function markAllNotificationsRead(req, res, next) {
  try {
    await db.query(
      `UPDATE notifications SET is_read = 1 WHERE recipient_role = 'worker' AND recipient_id = ?`,
      [req.user.id]
    );
    return res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

async function getProfile(req, res, next) {
  try {
    const rows = await db.query(
      `SELECT w.id, w.worker_code, w.full_name, w.phone, w.email, w.specialization,
              w.availability_status, w.created_at, d.name AS department_name
       FROM workers w
       LEFT JOIN departments d ON d.id = w.department_id
       WHERE w.id = ? LIMIT 1`,
      [req.user.id]
    );
    return res.json({ success: true, profile: rows[0] });
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const phone = sanitizeText(req.body.phone);
    const email = sanitizeText(req.body.email || '') || null;
    const availabilityStatus = sanitizeText(req.body.availability_status || 'Available');

    if (!phone || !/^[0-9]{10,15}$/.test(phone)) {
      return res.status(400).json({ success: false, message: 'Valid phone number is required.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Invalid email address.' });
    }
    if (!['Available', 'Busy', 'On Leave'].includes(availabilityStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid availability status.' });
    }

    await db.query(
      'UPDATE workers SET phone = ?, email = ?, availability_status = ? WHERE id = ?',
      [phone, email, availabilityStatus, req.user.id]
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

    if (!currentPassword || !isStrongPassword(newPassword)) {
      return res.status(400).json({ success: false, message: 'Current password and valid new password (min 6 chars) are required.' });
    }

    const rows = await db.query('SELECT password_hash FROM workers WHERE id = ? LIMIT 1', [req.user.id]);
    const match = await bcrypt.compare(currentPassword, rows[0].password_hash);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
    }

    const hash = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE workers SET password_hash = ? WHERE id = ?', [hash, req.user.id]);
    return res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboard,
  listAssignedComplaints,
  getWorkDetail,
  updateWorkStatus,
  uploadAfterPhoto,
  getNotifications,
  markAllNotificationsRead,
  getProfile,
  updateProfile,
  changePassword,
};
