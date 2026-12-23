const db = require('../config/db');
const env = require('../config/env');
const { ALLOWED_CATEGORIES, sanitizeText } = require('../utils/validators');

async function getPublicStats(_req, res, next) {
  try {
    const [stats] = await db.query(`
      SELECT
        COUNT(*) AS total_complaints,
        SUM(status IN ('Resolved', 'Closed')) AS resolved_complaints,
        SUM(status IN ('Worker Assigned', 'In Progress')) AS active_repairs
      FROM complaints
    `);
    const [workers] = await db.query('SELECT COUNT(*) AS active_workers FROM workers WHERE is_active = 1');
    const departments = await db.query('SELECT name, code, description, contact_phone FROM departments ORDER BY name ASC');

    return res.json({
      success: true,
      stats: {
        ...stats,
        active_workers: workers?.active_workers || 0,
      },
      departments,
    });
  } catch (err) {
    next(err);
  }
}

async function trackComplaintPublic(req, res, next) {
  try {
    const code = sanitizeText(req.params.code).toUpperCase();
    if (!code) {
      return res.status(400).json({ success: false, message: 'Please enter a valid Complaint ID.' });
    }

    const rows = await db.query(
      `SELECT c.id, c.complaint_code, c.title, c.category, c.description,
              c.location_text, c.ward_number, c.priority, c.status,
              c.created_at, c.updated_at, c.resolved_at,
              d.name AS department_name,
              w.full_name AS assigned_worker_name, w.worker_code
       FROM complaints c
       LEFT JOIN departments d ON d.id = c.department_id
       LEFT JOIN assignments a ON a.id = (
         SELECT a2.id FROM assignments a2
         WHERE a2.complaint_id = c.id AND a2.assignment_status != 'Reassigned'
         ORDER BY a2.id DESC LIMIT 1
       )
       LEFT JOIN workers w ON w.id = a.worker_id
       WHERE c.complaint_code = ? LIMIT 1`,
      [code]
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: `No complaint found matching ID "${code}". Please check the code and try again.`,
      });
    }

    const complaint = rows[0];
    const images = await db.query(
      'SELECT image_url, image_type, caption, created_at FROM complaint_images WHERE complaint_id = ? ORDER BY created_at ASC',
      [complaint.id]
    );
    const history = await db.query(
      'SELECT status, remarks, changed_by_role, created_at FROM complaint_status_history WHERE complaint_id = ? ORDER BY created_at ASC, id ASC',
      [complaint.id]
    );

    return res.json({
      success: true,
      complaint,
      images,
      history,
    });
  } catch (err) {
    next(err);
  }
}

function classifyByKeywords(text) {
  const lower = text.toLowerCase();
  const rules = [
    { category: 'Damaged Roads / Potholes', keywords: ['road', 'pothole', 'asphalt', 'crack', 'street damage', 'highway', 'speed breaker', 'tar'] },
    { category: 'Garbage Overflow', keywords: ['garbage', 'trash', 'waste', 'dustbin', 'bin', 'litter', 'smell', 'dump', 'rubbish'] },
    { category: 'Broken Street Lights', keywords: ['light', 'lamp', 'pole', 'dark', 'bulb', 'led', 'streetlight', 'flicker', 'electric'] },
    { category: 'Water Leakage', keywords: ['water', 'pipe', 'leak', 'tap', 'tank', 'burst', 'supply', 'drinking'] },
    { category: 'Drainage Problems', keywords: ['drain', 'sewer', 'gutter', 'clog', 'stagnant', 'waterlogging', 'flood', 'manhole', 'overflow'] },
    { category: 'Public Property Damage', keywords: ['park', 'bench', 'shelter', 'bus stop', 'sign', 'wall', 'gate', 'school', 'toilet', 'property'] },
  ];

  let bestCategory = ALLOWED_CATEGORIES[0];
  let bestScore = 0;

  for (const rule of rules) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (lower.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCategory = rule.category;
    }
  }

  return {
    category: bestCategory,
    confidence: bestScore > 0 ? 'keyword-match' : 'default',
  };
}

async function detectCategory(req, res) {
  const title = sanitizeText(req.body.title || '');
  const description = sanitizeText(req.body.description || '');
  const combined = `${title} ${description}`.trim();

  if (!combined) {
    return res.status(400).json({ success: false, message: 'Provide a title or description to detect category.' });
  }

  if (env.geminiApiKey) {
    try {
      const prompt = `Classify this civic complaint into EXACTLY ONE of these categories:
${ALLOWED_CATEGORIES.map((c) => `- ${c}`).join('\n')}

Complaint Title: ${title}
Complaint Description: ${description}

Reply with ONLY the exact category name from the list above.`;

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        }
      );

      if (response.ok) {
        const data = await response.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
        const matched = ALLOWED_CATEGORIES.find(
          (cat) => cat.toLowerCase() === rawText.toLowerCase() || rawText.toLowerCase().includes(cat.toLowerCase())
        );
        if (matched) {
          return res.json({ success: true, category: matched, source: 'gemini-ai' });
        }
      }
    } catch (err) {
      console.warn('[AI Category Detection] Falling back to keyword classifier:', err.message);
    }
  }

  const fallback = classifyByKeywords(combined);
  return res.json({ success: true, category: fallback.category, source: fallback.confidence });
}

module.exports = {
  getPublicStats,
  trackComplaintPublic,
  detectCategory,
};
