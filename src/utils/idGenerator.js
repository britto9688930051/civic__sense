const crypto = require('crypto');

async function generateComplaintCode(conn) {
  const year = new Date().getFullYear();
  const [rows] = await conn.execute(
    'SELECT COUNT(*) AS total FROM complaints WHERE YEAR(created_at) = ?',
    [year]
  );
  let seq = Number(rows[0]?.total || 0) + 1;

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = `CS-${year}-${String(seq + attempt).padStart(4, '0')}`;
    const [existing] = await conn.execute(
      'SELECT id FROM complaints WHERE complaint_code = ? LIMIT 1',
      [code]
    );
    if (existing.length === 0) {
      return code;
    }
  }

  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `CS-${year}-${rand}`;
}

async function generateWorkerCode(conn) {
  const [rows] = await conn.execute('SELECT COUNT(*) AS total FROM workers');
  let num = Math.max(201, Number(rows[0]?.total || 0) + 101);
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const code = `worker${num + attempt}`;
    const [existing] = await conn.execute(
      'SELECT id FROM workers WHERE LOWER(worker_code) = LOWER(?) LIMIT 1',
      [code]
    );
    if (existing.length === 0) {
      return code;
    }
  }
  return `worker${Date.now().toString().slice(-5)}`;
}

module.exports = {
  generateComplaintCode,
  generateWorkerCode,
};
