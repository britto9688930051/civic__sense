const { describe, it, before, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcryptjs');

const db = require('../src/config/db');
const app = require('../src/app');
const validators = require('../src/utils/validators');
const { signAuthToken } = require('../src/middleware/auth');

function requestJson(baseUrl, path, { method = 'GET', body = null, cookie = '' } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    let payload = null;
    if (body !== null) {
      payload = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request(url, { method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          json = JSON.parse(raw);
        } catch (_e) {
          // non-JSON response
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          raw,
          json,
        });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

describe('CivicSense Core Verification Suite', () => {
  let server;
  let baseUrl;

  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    mock.restoreAll();
    await new Promise((resolve) => server.close(resolve));
  });

  it('validates civic categories and 7 workflow statuses', () => {
    assert.equal(validators.ALLOWED_CATEGORIES.length, 6);
    assert.equal(validators.ALLOWED_STATUSES.length, 7);
    assert.ok(validators.isValidCategory('Damaged Roads / Potholes'));
    assert.ok(validators.isValidStatus('Worker Assigned'));
    assert.equal(validators.isValidMobile('9876543210'), true);
    assert.equal(validators.isValidMobile('123'), false);
    assert.equal(validators.isValidCitizenMobile('9876543210'), true);
    assert.equal(validators.isValidCitizenMobile('987654321'), false);
    assert.equal(validators.isValidCitizenMobile('98765432101'), false);
    assert.equal(validators.isValidCitizenMobile('98765abcde'), false);
    assert.equal(validators.isValidCitizenPassword('12345'), true);
    assert.equal(validators.isValidCitizenPassword('00421'), true);
    assert.equal(validators.isValidCitizenPassword('1234'), false);
    assert.equal(validators.isValidCitizenPassword('123456'), false);
    assert.equal(validators.isValidCitizenPassword('12a45'), false);
    assert.deepEqual(validators.parseWorkerLoginCode('worker101'), { code: 'worker101', number: '101' });
    assert.deepEqual(validators.parseWorkerLoginCode('WORKER200'), { code: 'worker200', number: '200' });
    assert.equal(validators.parseWorkerLoginCode('worker100'), null);
    assert.equal(validators.parseWorkerLoginCode('worker201'), null);
  });

  it('serves health endpoint and public HTML pages', async () => {
    const health = await requestJson(baseUrl, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.success, true);

    for (const page of [
      '/index.html',
      '/about.html',
      '/report.html',
      '/track.html',
      '/awareness.html',
      '/contact.html',
      '/login.html',
      '/register.html',
      '/forgot-password.html',
      '/admin/dashboard.html',
      '/citizen/dashboard.html',
      '/worker/dashboard.html',
    ]) {
      const res = await requestJson(baseUrl, page);
      assert.equal(res.status, 200, `Expected 200 for ${page}`);
      assert.match(res.raw, /CivicSense/);
    }
  });

  it('enforces authentication on protected role endpoints', async () => {
    const adminRes = await requestJson(baseUrl, '/api/admin/dashboard');
    assert.equal(adminRes.status, 401);

    const citizenRes = await requestJson(baseUrl, '/api/citizen/dashboard');
    assert.equal(citizenRes.status, 401);

    const workerRes = await requestJson(baseUrl, '/api/worker/dashboard');
    assert.equal(workerRes.status, 401);
  });

  it('enforces role-based access control across Citizen, Admin, and Worker tokens', async () => {
    const citizenToken = signAuthToken({ id: 1, role: 'citizen' });

    const queryStub = mock.method(db, 'query', async (sql) => {
      if (sql.includes('FROM users WHERE id = ?')) {
        return [{
          id: 1,
          full_name: 'Test Citizen',
          mobile_number: '9876543210',
          email: 'c@example.com',
          ward_number: 'Ward 4',
          address: 'Main Road',
          is_active: 1,
        }];
      }
      return [];
    });

    try {
      const meRes = await requestJson(baseUrl, '/api/auth/me', {
        cookie: `civicsense_token=${citizenToken}`,
      });
      assert.equal(meRes.status, 200);
      assert.equal(meRes.json.user.role, 'citizen');

      const forbiddenAdmin = await requestJson(baseUrl, '/api/admin/dashboard', {
        cookie: `civicsense_token=${citizenToken}`,
      });
      assert.equal(forbiddenAdmin.status, 403);

      const forbiddenWorker = await requestJson(baseUrl, '/api/worker/dashboard', {
        cookie: `civicsense_token=${citizenToken}`,
      });
      assert.equal(forbiddenWorker.status, 403);
    } finally {
      queryStub.mock.restore();
    }
  });

  it('authenticates Admin, Worker, and Citizen logins with updated rules', async () => {
    const adminHash = await bcrypt.hash('admin@123', 10);
    const worker101Hash = await bcrypt.hash('worker@101', 10);
    const worker200Hash = await bcrypt.hash('worker@200', 10);
    const citizenHash = await bcrypt.hash('12345', 10);

    const queryStub = mock.method(db, 'query', async (sql, params) => {
      if (sql.includes('FROM admins WHERE username = ?')) {
        return [{
          id: 1,
          username: 'admin',
          full_name: 'Panchayat Admin',
          email: 'admin@civicsense.gov.in',
          designation: 'Panchayat Administrator',
          password_hash: adminHash,
          is_active: 1,
        }];
      }
      if (sql.includes('FROM workers w')) {
        const code = String(params?.[0] || '').toLowerCase();
        if (code === 'worker101') {
          return [{
            id: 2,
            worker_code: 'worker101',
            full_name: 'Karthik Selvam',
            phone: '9876543211',
            email: 'karthik@civicsense.gov.in',
            department_id: 1,
            department_name: 'Roads & Infrastructure',
            specialization: 'Roads',
            password_hash: worker101Hash,
            is_active: 1,
          }];
        }
        if (code === 'worker200') {
          return [{
            id: 101,
            worker_code: 'worker200',
            full_name: 'Field Worker 200',
            phone: '9876500200',
            email: 'worker200@civicsense.gov.in',
            department_id: 4,
            department_name: 'Water Supply & Pipeline',
            specialization: 'Pipeline',
            password_hash: worker200Hash,
            is_active: 1,
          }];
        }
        return [];
      }
      if (sql.includes('FROM users WHERE mobile_number = ?')) {
        if (params?.[0] === '9876543210') {
          return [{
            id: 3,
            full_name: 'Ananya Krishnan',
            mobile_number: '9876543210',
            email: 'ananya@example.com',
            password_hash: citizenHash,
            ward_number: 'Ward 4',
            is_active: 1,
          }];
        }
        return [];
      }
      if (sql.startsWith('INSERT INTO users')) {
        return { insertId: 99 };
      }
      return [];
    });

    try {
      const adminLogin = await requestJson(baseUrl, '/api/auth/admin/login', {
        method: 'POST',
        body: { username: 'admin', password: 'admin@123' },
      });
      assert.equal(adminLogin.status, 200);
      assert.equal(adminLogin.json.redirectUrl, '/admin/dashboard.html');
      assert.ok(adminLogin.headers['set-cookie']);

      const badAdmin = await requestJson(baseUrl, '/api/auth/admin/login', {
        method: 'POST',
        body: { username: 'admin', password: 'Admin@123' },
      });
      assert.equal(badAdmin.status, 401);

      const workerLogin = await requestJson(baseUrl, '/api/auth/worker/login', {
        method: 'POST',
        body: { worker_code: 'worker101', password: 'worker@101' },
      });
      assert.equal(workerLogin.status, 200);
      assert.equal(workerLogin.json.redirectUrl, '/worker/dashboard.html');

      const worker200Login = await requestJson(baseUrl, '/api/auth/worker/login', {
        method: 'POST',
        body: { worker_code: 'worker200', password: 'worker@200' },
      });
      assert.equal(worker200Login.status, 200);

      const wrongWorkerPass = await requestJson(baseUrl, '/api/auth/worker/login', {
        method: 'POST',
        body: { worker_code: 'worker101', password: 'worker@102' },
      });
      assert.equal(wrongWorkerPass.status, 401);

      const badCitizenMobile = await requestJson(baseUrl, '/api/auth/citizen/login', {
        method: 'POST',
        body: { mobile_number: '987654321', password: '12345' },
      });
      assert.equal(badCitizenMobile.status, 400);

      const badCitizenFormat = await requestJson(baseUrl, '/api/auth/citizen/login', {
        method: 'POST',
        body: { mobile_number: '9876543210', password: 'abc12' },
      });
      assert.equal(badCitizenFormat.status, 400);

      // Existing citizen with any 5-digit password succeeds
      const citizenAnyPass = await requestJson(baseUrl, '/api/auth/citizen/login', {
        method: 'POST',
        body: { mobile_number: '9876543210', password: '54321' },
      });
      assert.equal(citizenAnyPass.status, 200);
      assert.equal(citizenAnyPass.json.redirectUrl, '/citizen/dashboard.html');

      // New unregistered 10-digit mobile + any 5-digit password auto-registers and succeeds
      const newCitizenLogin = await requestJson(baseUrl, '/api/auth/citizen/login', {
        method: 'POST',
        body: { mobile_number: '9988776655', password: '00789' },
      });
      assert.equal(newCitizenLogin.status, 200);
      assert.equal(newCitizenLogin.json.user.id, 99);
      assert.equal(newCitizenLogin.json.redirectUrl, '/citizen/dashboard.html');
    } finally {
      queryStub.mock.restore();
    }
  });

  it('detects issue categories via AI/keyword fallback endpoint', async () => {
    const res = await requestJson(baseUrl, '/api/public/ai/detect-category', {
      method: 'POST',
      body: {
        title: 'Street light pole not glowing',
        description: 'The LED lamp near temple road has been dark for 3 days.',
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.category, 'Broken Street Lights');
  });
});
