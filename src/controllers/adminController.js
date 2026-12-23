const bcrypt = require('bcryptjs');
const db = require('../config/db');
const {
  sanitizeText,
  isValidStatus,
  isValidPriority,
  isValidMobile,
  isValidEmail,
  isStrongPassword,
} = require('../utils/validators');
const { generateWorkerCode } = require('../utils/idGenerator');

async function getDashboardStats(_req, res, next) {
  try {
    const [summary] = await db.query(`
      SELECT
        COUNT(*) AS total_complaints,
        SUM(status IN ('Submitted', 'Under Verification')) AS pending_count,
        SUM(status = 'Verified') AS verified_count,
        SUM(status IN ('Worker Assigned', 'In Progress')) AS active_work_count,
        SUM(status = 'Worker Assigned') AS assigned_count,
        SUM(status = 'In Progress') AS in_progress_count,
        SUM(status = 'Resolved') AS resolved_count,
        SUM(status = 'Closed') AS closed_count,
        SUM(status IN ('Resolved', 'Closed')) AS completed_count
      FROM complaints
    `);

    const [workerCounts] = await db.query(`
      SELECT
        COUNT(*) AS total_workers,
        SUM(is_active = 1) AS active_workers,
        SUM(is_active = 1 AND availability_status = 'Available') AS available_workers
      FROM workers
    `);

    const [citizenCounts] = await db.query(`
      SELECT COUNT(*) AS total_citizens, SUM(is_active = 1) AS active_citizens FROM users
    `);

    const byCategory = await db.query(`
      SELECT category, COUNT(*) AS total
      FROM complaints
      GROUP BY category
      ORDER BY total DESC
    `);

    const byStatus = await db.query(`
      SELECT status, COUNT(*) AS total
      FROM complaints
      GROUP BY status
    `);

    const recentComplaints = await db.query(`
      SELECT c.id, c.complaint_code, c.title, c.category, c.location_text, c.priority,
             c.status, c.created_at, u.full_name AS citizen_name, u.mobile_number AS citizen_mobile,
             w.full_name AS worker_name, w.worker_code
      FROM complaints c
      JOIN users u ON u.id = c.user_id
      LEFT JOIN assignments a ON a.complaint_id = c.id AND a.assignment_status IN ('Assigned', 'In Progress', 'Completed')
      LEFT JOIN workers w ON w.id = a.worker_id
      ORDER BY c.created_at DESC
      LIMIT 8
    `);

    return res.json({
      success: true,
      summary: {
        ...summary,
        ...workerCounts,
        ...citizenCounts,
      },
      byCategory,
      byStatus,
      recentComplaints,
    });
  } catch (err) {
    next(err);
  }
}

async function listComplaints(req, res, next) {
  try {
    const statusParam = sanitizeText(req.query.status || '');
    const category = sanitizeText(req.query.category || '');
    const priority = sanitizeText(req.query.priority || '');
    const search = sanitizeText(req.query.search || '');

    const conditions = [];
    const params = [];

    if (statusParam) {
      const statuses = statusParam.split(',').map((s) => s.trim()).filter(Boolean);
      if (statuses.length > 0) {
        conditions.push(`c.status IN (${statuses.map(() => '?').join(',')})`);
        params.push(...statuses);
      }
    }
    if (category) {
      conditions.push('c.category = ?');
      params.push(category);
    }
    if (priority) {
      conditions.push('c.priority = ?');
      params.push(priority);
    }
    if (search) {
      conditions.push('(c.complaint_code LIKE ? OR c.title LIKE ? OR c.location_text LIKE ? OR u.full_name LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const complaints = await db.query(
      `SELECT c.id, c.complaint_code, c.title, c.category, c.description, c.location_text,
              c.ward_number, c.latitude, c.longitude, c.priority, c.status,
              c.created_at, c.updated_at, c.resolved_at,
              u.id AS citizen_id, u.full_name AS citizen_name, u.mobile_number AS citizen_mobile,
              d.name AS department_name,
              a.worker_id, w.worker_code, w.full_name AS worker_name,
              (SELECT ci.image_url FROM complaint_images ci WHERE ci.complaint_id = c.id AND ci.image_type = 'before' ORDER BY ci.id ASC LIMIT 1) AS before_photo,
              (SELECT ci.image_url FROM complaint_images ci WHERE ci.complaint_id = c.id AND ci.image_type = 'after' ORDER BY ci.id DESC LIMIT 1) AS after_photo
       FROM complaints c
       JOIN users u ON u.id = c.user_id
       LEFT JOIN departments d ON d.id = c.department_id
       LEFT JOIN assignments a ON a.id = (
         SELECT a2.id FROM assignments a2
         WHERE a2.complaint_id = c.id AND a2.assignment_status != 'Reassigned'
         ORDER BY a2.id DESC LIMIT 1
       )
       LEFT JOIN workers w ON w.id = a.worker_id
       ${whereClause}
       ORDER BY c.created_at DESC`,
      params
    );

    return res.json({ success: true, complaints });
  } catch (err) {
    next(err);
  }
}

async function getComplaintDetail(req, res, next) {
  try {
    const complaintId = Number(req.params.id);
    if (!complaintId) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID.' });
    }

    const rows = await db.query(
      `SELECT c.*, u.full_name AS citizen_name, u.mobile_number AS citizen_mobile, u.email AS citizen_email,
              u.address AS citizen_address, d.name AS department_name,
              adm.full_name AS verified_by_name
       FROM complaints c
       JOIN users u ON u.id = c.user_id
       LEFT JOIN departments d ON d.id = c.department_id
       LEFT JOIN admins adm ON adm.id = c.verified_by
       WHERE c.id = ? LIMIT 1`,
      [complaintId]
    );

    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }

    const images = await db.query(
      'SELECT id, image_url, image_type, uploaded_by_role, caption, created_at FROM complaint_images WHERE complaint_id = ? ORDER BY created_at ASC',
      [complaintId]
    );

    const assignments = await db.query(
      `SELECT a.*, w.worker_code, w.full_name AS worker_name, w.phone AS worker_phone, adm.full_name AS assigned_by_name
       FROM assignments a
       JOIN workers w ON w.id = a.worker_id
       JOIN admins adm ON adm.id = a.assigned_by
       WHERE a.complaint_id = ?
       ORDER BY a.assigned_at DESC`,
      [complaintId]
    );

    const history = await db.query(
      'SELECT * FROM complaint_status_history WHERE complaint_id = ? ORDER BY created_at ASC, id ASC',
      [complaintId]
    );

    const feedbackRows = await db.query(
      'SELECT rating, comments, created_at FROM feedback WHERE complaint_id = ? LIMIT 1',
      [complaintId]
    );

    return res.json({
      success: true,
      complaint: rows[0],
      images,
      assignments,
      history,
      feedback: feedbackRows[0] || null,
    });
  } catch (err) {
    next(err);
  }
}

async function updateComplaintStatus(req, res, next) {
  const conn = await db.getConnection();
  try {
    const complaintId = Number(req.params.id);
    const status = sanitizeText(req.body.status);
    const priority = req.body.priority ? sanitizeText(req.body.priority) : null;
    const remarks = sanitizeText(req.body.remarks || '') || `Status updated to ${status} by Administrator`;

    if (!complaintId || !isValidStatus(status)) {
      return res.status(400).json({ success: false, message: 'Valid complaint ID and status are required.' });
    }
    if (priority && !isValidPriority(priority)) {
      return res.status(400).json({ success: false, message: 'Invalid priority level.' });
    }

    await conn.beginTransaction();

    const [existingRows] = await conn.execute(
      'SELECT id, complaint_code, user_id, title, status, priority FROM complaints WHERE id = ? LIMIT 1',
      [complaintId]
    );
    if (!existingRows.length) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }

    const complaint = existingRows[0];
    const nextPriority = priority || complaint.priority;

    const updates = ['status = ?', 'priority = ?'];
    const params = [status, nextPriority];

    if (status === 'Verified') {
      updates.push('verified_by = ?', 'verified_at = COALESCE(verified_at, NOW())');
      params.push(req.user.id);
    }
    if (status === 'Resolved') {
      updates.push('resolved_at = COALESCE(resolved_at, NOW())');
    }
    if (status === 'Closed') {
      updates.push('closed_at = COALESCE(closed_at, NOW())');
    }

    params.push(complaintId);
    await conn.execute(`UPDATE complaints SET ${updates.join(', ')} WHERE id = ?`, params);

    if (status === 'Closed' || status === 'Resolved') {
      await conn.execute(
        `UPDATE assignments
         SET assignment_status = 'Completed', completed_at = COALESCE(completed_at, NOW())
         WHERE complaint_id = ? AND assignment_status IN ('Assigned', 'In Progress')`,
        [complaintId]
      );
    }

    await conn.execute(
      `INSERT INTO complaint_status_history (complaint_id, status, remarks, changed_by_role, changed_by_id, changed_by_name)
       VALUES (?, ?, ?, 'admin', ?, ?)`,
      [complaintId, status, remarks, req.user.id, req.user.full_name]
    );

    await conn.execute(
      `INSERT INTO notifications (recipient_role, recipient_id, complaint_id, title, message)
       VALUES ('citizen', ?, ?, ?, ?)`,
      [
        complaint.user_id,
        complaintId,
        `Complaint ${complaint.complaint_code}: ${status}`,
        `Your complaint "${complaint.title}" status is now "${status}". ${remarks}`,
      ]
    );

    await conn.commit();
    return res.json({ success: true, message: `Complaint updated to "${status}".` });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

async function assignWorker(req, res, next) {
  const conn = await db.getConnection();
  try {
    const complaintId = Number(req.params.id);
    const workerId = Number(req.body.worker_id);
    const departmentId = req.body.department_id ? Number(req.body.department_id) : null;
    const priority = req.body.priority ? sanitizeText(req.body.priority) : null;
    const dueDate = req.body.due_date ? sanitizeText(req.body.due_date) : null;
    const instructions = sanitizeText(req.body.instructions || '');

    if (!complaintId || !workerId) {
      return res.status(400).json({ success: false, message: 'Complaint ID and Worker are required.' });
    }
    if (priority && !isValidPriority(priority)) {
      return res.status(400).json({ success: false, message: 'Invalid priority.' });
    }

    await conn.beginTransaction();

    const [complaints] = await conn.execute(
      'SELECT id, complaint_code, user_id, title, department_id, priority FROM complaints WHERE id = ? LIMIT 1',
      [complaintId]
    );
    if (!complaints.length) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }
    const complaint = complaints[0];

    const [workers] = await conn.execute(
      'SELECT id, worker_code, full_name, department_id, is_active FROM workers WHERE id = ? LIMIT 1',
      [workerId]
    );
    if (!workers.length || !workers[0].is_active) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Selected worker not found or inactive.' });
    }
    const worker = workers[0];

    await conn.execute(
      `UPDATE assignments SET assignment_status = 'Reassigned'
       WHERE complaint_id = ? AND assignment_status IN ('Assigned', 'In Progress')`,
      [complaintId]
    );

    await conn.execute(
      `INSERT INTO assignments (complaint_id, worker_id, assigned_by, instructions, due_date, assignment_status)
       VALUES (?, ?, ?, ?, ?, 'Assigned')`,
      [complaintId, workerId, req.user.id, instructions || null, dueDate || null]
    );

    const nextDept = departmentId || worker.department_id || complaint.department_id;
    const nextPriority = priority || complaint.priority;

    await conn.execute(
      `UPDATE complaints
       SET status = 'Worker Assigned',
           department_id = ?,
           priority = ?,
           verified_by = COALESCE(verified_by, ?),
           verified_at = COALESCE(verified_at, NOW())
       WHERE id = ?`,
      [nextDept, nextPriority, req.user.id, complaintId]
    );

    await conn.execute(
      `UPDATE workers SET availability_status = 'Busy' WHERE id = ?`,
      [workerId]
    );

    const remarks = `Assigned to ${worker.full_name} (${worker.worker_code})${instructions ? ` — ${instructions}` : ''}`;
    await conn.execute(
      `INSERT INTO complaint_status_history (complaint_id, status, remarks, changed_by_role, changed_by_id, changed_by_name)
       VALUES (?, 'Worker Assigned', ?, 'admin', ?, ?)`,
      [complaintId, remarks, req.user.id, req.user.full_name]
    );

    await conn.execute(
      `INSERT INTO notifications (recipient_role, recipient_id, complaint_id, title, message)
       VALUES ('citizen', ?, ?, ?, ?)`,
      [
        complaint.user_id,
        complaintId,
        `Worker Assigned (${complaint.complaint_code})`,
        `Field worker ${worker.full_name} (${worker.worker_code}) has been assigned to resolve "${complaint.title}".`,
      ]
    );

    await conn.execute(
      `INSERT INTO notifications (recipient_role, recipient_id, complaint_id, title, message)
       VALUES ('worker', ?, ?, ?, ?)`,
      [
        workerId,
        complaintId,
        `New Task Assigned: ${complaint.complaint_code}`,
        `You have been assigned "${complaint.title}".${dueDate ? ` Target date: ${dueDate}.` : ''}`,
      ]
    );

    await conn.commit();
    return res.json({
      success: true,
      message: `Complaint ${complaint.complaint_code} assigned to ${worker.full_name} (${worker.worker_code}).`,
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

async function listDepartments(_req, res, next) {
  try {
    const departments = await db.query('SELECT * FROM departments ORDER BY name ASC');
    return res.json({ success: true, departments });
  } catch (err) {
    next(err);
  }
}

async function listWorkers(_req, res, next) {
  try {
    const workers = await db.query(`
      SELECT w.id, w.worker_code, w.full_name, w.phone, w.email, w.department_id,
             w.specialization, w.availability_status, w.is_active, w.created_at,
             d.name AS department_name,
             (SELECT COUNT(*) FROM assignments a WHERE a.worker_id = w.id AND a.assignment_status IN ('Assigned', 'In Progress')) AS active_tasks,
             (SELECT COUNT(*) FROM assignments a WHERE a.worker_id = w.id AND a.assignment_status = 'Completed') AS completed_tasks
      FROM workers w
      LEFT JOIN departments d ON d.id = w.department_id
      ORDER BY w.created_at DESC
    `);
    return res.json({ success: true, workers });
  } catch (err) {
    next(err);
  }
}

async function createWorker(req, res, next) {
  const conn = await db.getConnection();
  try {
    const fullName = sanitizeText(req.body.full_name);
    const phone = sanitizeText(req.body.phone);
    const email = sanitizeText(req.body.email || '') || null;
    const departmentId = req.body.department_id ? Number(req.body.department_id) : null;
    const specialization = sanitizeText(req.body.specialization || '');
    const password = String(req.body.password || '');
    let workerCode = sanitizeText(req.body.worker_code || '');

    if (!fullName || fullName.length < 2) {
      return res.status(400).json({ success: false, message: 'Worker full name is required.' });
    }
    if (!isValidMobile(phone)) {
      return res.status(400).json({ success: false, message: 'Valid 10-15 digit phone number is required.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
    }
    if (!isStrongPassword(password)) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
    }

    if (!workerCode) {
      workerCode = await generateWorkerCode(conn);
    } else {
      const [exists] = await conn.execute('SELECT id FROM workers WHERE LOWER(worker_code) = LOWER(?) LIMIT 1', [workerCode]);
      if (exists.length > 0) {
        return res.status(409).json({ success: false, message: `Worker ID ${workerCode} already exists.` });
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await conn.execute(
      `INSERT INTO workers (worker_code, full_name, phone, email, department_id, specialization, password_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [workerCode, fullName, phone, email, departmentId, specialization || null, passwordHash]
    );

    return res.status(201).json({
      success: true,
      message: `Worker ${fullName} (${workerCode}) created successfully.`,
      worker: {
        id: result.insertId,
        worker_code: workerCode,
        full_name: fullName,
      },
    });
  } catch (err) {
    next(err);
  } finally {
    conn.release();
  }
}

async function updateWorker(req, res, next) {
  try {
    const workerId = Number(req.params.id);
    const fullName = sanitizeText(req.body.full_name);
    const phone = sanitizeText(req.body.phone);
    const email = sanitizeText(req.body.email || '') || null;
    const departmentId = req.body.department_id ? Number(req.body.department_id) : null;
    const specialization = sanitizeText(req.body.specialization || '');
    const availabilityStatus = sanitizeText(req.body.availability_status || 'Available');
    const newPassword = req.body.password ? String(req.body.password) : '';

    if (!workerId || !fullName || !isValidMobile(phone)) {
      return res.status(400).json({ success: false, message: 'Valid worker name and phone are required.' });
    }
    if (!['Available', 'Busy', 'On Leave'].includes(availabilityStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid availability status.' });
    }

    if (newPassword) {
      if (!isStrongPassword(newPassword)) {
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
      }
      const hash = await bcrypt.hash(newPassword, 10);
      await db.query(
        `UPDATE workers
         SET full_name = ?, phone = ?, email = ?, department_id = ?, specialization = ?, availability_status = ?, password_hash = ?
         WHERE id = ?`,
        [fullName, phone, email, departmentId, specialization || null, availabilityStatus, hash, workerId]
      );
    } else {
      await db.query(
        `UPDATE workers
         SET full_name = ?, phone = ?, email = ?, department_id = ?, specialization = ?, availability_status = ?
         WHERE id = ?`,
        [fullName, phone, email, departmentId, specialization || null, availabilityStatus, workerId]
      );
    }

    return res.json({ success: true, message: 'Worker updated successfully.' });
  } catch (err) {
    next(err);
  }
}

async function toggleWorkerStatus(req, res, next) {
  try {
    const workerId = Number(req.params.id);
    const rows = await db.query('SELECT id, is_active FROM workers WHERE id = ? LIMIT 1', [workerId]);
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Worker not found.' });
    }
    const nextState = rows[0].is_active ? 0 : 1;
    await db.query('UPDATE workers SET is_active = ? WHERE id = ?', [nextState, workerId]);
    return res.json({
      success: true,
      message: nextState ? 'Worker activated.' : 'Worker deactivated.',
      is_active: nextState,
    });
  } catch (err) {
    next(err);
  }
}

async function listCitizens(_req, res, next) {
  try {
    const citizens = await db.query(`
      SELECT u.id, u.full_name, u.mobile_number, u.email, u.address, u.ward_number,
             u.is_active, u.created_at,
             COUNT(c.id) AS total_complaints,
             SUM(c.status IN ('Resolved', 'Closed')) AS resolved_complaints
      FROM users u
      LEFT JOIN complaints c ON c.user_id = u.id
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `);
    return res.json({ success: true, citizens });
  } catch (err) {
    next(err);
  }
}

async function toggleCitizenStatus(req, res, next) {
  try {
    const citizenId = Number(req.params.id);
    const rows = await db.query('SELECT id, is_active FROM users WHERE id = ? LIMIT 1', [citizenId]);
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Citizen not found.' });
    }
    const nextState = rows[0].is_active ? 0 : 1;
    await db.query('UPDATE users SET is_active = ? WHERE id = ?', [nextState, citizenId]);
    return res.json({
      success: true,
      message: nextState ? 'Citizen account activated.' : 'Citizen account deactivated.',
      is_active: nextState,
    });
  } catch (err) {
    next(err);
  }
}

async function getReports(_req, res, next) {
  try {
    const byCategory = await db.query(`
      SELECT category,
             COUNT(*) AS total,
             SUM(status IN ('Resolved', 'Closed')) AS resolved_count
      FROM complaints
      GROUP BY category
      ORDER BY total DESC
    `);

    const byStatus = await db.query(`
      SELECT status, COUNT(*) AS total
      FROM complaints
      GROUP BY status
    `);

    const monthlyTrend = await db.query(`
      SELECT DATE_FORMAT(created_at, '%Y-%m') AS month_key,
             DATE_FORMAT(created_at, '%b %Y') AS month_label,
             COUNT(*) AS submitted,
             SUM(status IN ('Resolved', 'Closed')) AS completed
      FROM complaints
      GROUP BY month_key, month_label
      ORDER BY month_key ASC
      LIMIT 12
    `);

    const workerPerformance = await db.query(`
      SELECT w.worker_code, w.full_name, d.name AS department_name,
             COUNT(a.id) AS total_assigned,
             SUM(a.assignment_status = 'Completed') AS completed_count,
             SUM(a.assignment_status IN ('Assigned', 'In Progress')) AS pending_count
      FROM workers w
      LEFT JOIN departments d ON d.id = w.department_id
      LEFT JOIN assignments a ON a.worker_id = w.id AND a.assignment_status != 'Reassigned'
      GROUP BY w.id
      ORDER BY completed_count DESC, total_assigned DESC
    `);

    const [avgResolution] = await db.query(`
      SELECT ROUND(AVG(TIMESTAMPDIFF(HOUR, created_at, resolved_at)), 1) AS avg_hours,
             COUNT(resolved_at) AS resolved_total
      FROM complaints
      WHERE resolved_at IS NOT NULL
    `);

    const [avgRating] = await db.query(`
      SELECT ROUND(AVG(rating), 2) AS avg_rating, COUNT(*) AS feedback_count
      FROM feedback
    `);

    return res.json({
      success: true,
      byCategory,
      byStatus,
      monthlyTrend,
      workerPerformance,
      metrics: {
        avgResolutionHours: avgResolution?.avg_hours || 0,
        resolvedTotal: avgResolution?.resolved_total || 0,
        avgRating: avgRating?.avg_rating || 0,
        feedbackCount: avgRating?.feedback_count || 0,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboardStats,
  listComplaints,
  getComplaintDetail,
  updateComplaintStatus,
  assignWorker,
  listDepartments,
  listWorkers,
  createWorker,
  updateWorker,
  toggleWorkerStatus,
  listCitizens,
  toggleCitizenStatus,
  getReports,
};
