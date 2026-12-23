const bcrypt = require('bcryptjs');
const db = require('../src/config/db');

async function seed() {
  const conn = await db.getConnection();
  try {
    console.log('[Seed] Initializing CivicSense sample accounts and data...');

    const adminPass = await bcrypt.hash('admin@123', 10);
    await conn.execute(
      `INSERT INTO admins (username, full_name, email, phone, designation, password_hash)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), password_hash = VALUES(password_hash)`,
      ['admin', 'Raghavendra Rao', 'admin@civicsense.gov.in', '9876500001', 'Panchayat Administrator', adminPass]
    );

    const departments = [
      ['Roads & Infrastructure', 'DEPT-ROADS', 'Road repairs, pothole filling, and public pathways', '044-2550101'],
      ['Sanitation & Waste Management', 'DEPT-SAN', 'Garbage collection, bin clearance, and public cleanliness', '044-2550102'],
      ['Street Lighting & Electrical', 'DEPT-ELEC', 'Street light maintenance, pole wiring, and LED replacements', '044-2550103'],
      ['Water Supply & Pipeline', 'DEPT-WATER', 'Potable water pipeline leaks, valve repairs, and supply issues', '044-2550104'],
      ['Drainage & Stormwater', 'DEPT-DRAIN', 'Drainage blockages, canal cleaning, and waterlogging mitigation', '044-2550105'],
      ['Public Works & Civic Assets', 'DEPT-CIVIC', 'Parks, bus shelters, signboards, and public property upkeep', '044-2550106'],
    ];
    for (const d of departments) {
      await conn.execute(
        `INSERT IGNORE INTO departments (name, code, description, contact_phone) VALUES (?, ?, ?, ?)`,
        d
      );
    }

    const [deptRows] = await conn.execute('SELECT id, code FROM departments');
    const deptByCode = Object.fromEntries(deptRows.map((d) => [d.code, d.id]));

    // Migrate legacy WRK-101..WRK-200 codes in place to preserve existing assignments
    for (let num = 101; num <= 200; num += 1) {
      const legacyCode = `WRK-${num}`;
      const newCode = `worker${num}`;
      const [legacy] = await conn.execute('SELECT id FROM workers WHERE worker_code = ? LIMIT 1', [legacyCode]);
      if (legacy.length > 0) {
        const [existsNew] = await conn.execute('SELECT id FROM workers WHERE LOWER(worker_code) = LOWER(?) LIMIT 1', [newCode]);
        if (existsNew.length === 0) {
          await conn.execute('UPDATE workers SET worker_code = ? WHERE id = ?', [newCode, legacy[0].id]);
        }
      }
    }

    const namedWorkers = {
      101: ['Karthik Selvam', '9876543211', 'karthik@civicsense.gov.in', deptByCode['DEPT-ROADS'], 'Road & Asphalt Repair', 'Available'],
      102: ['Meenakshi Sundaram', '9876543212', 'meenakshi@civicsense.gov.in', deptByCode['DEPT-ELEC'], 'LED & Street Lighting', 'Available'],
      103: ['Arjun Prasad', '9876543213', 'arjun@civicsense.gov.in', deptByCode['DEPT-WATER'], 'Pipeline & Plumbing', 'Busy'],
      104: ['Suresh Kumar', '9876543214', 'suresh@civicsense.gov.in', deptByCode['DEPT-SAN'], 'Waste & Sanitation', 'Available'],
    };

    const deptCycle = [
      { id: deptByCode['DEPT-ROADS'], spec: 'Road & Asphalt Repair' },
      { id: deptByCode['DEPT-SAN'], spec: 'Waste & Sanitation' },
      { id: deptByCode['DEPT-ELEC'], spec: 'LED & Street Lighting' },
      { id: deptByCode['DEPT-WATER'], spec: 'Pipeline & Plumbing' },
      { id: deptByCode['DEPT-DRAIN'], spec: 'Drainage & Stormwater' },
      { id: deptByCode['DEPT-CIVIC'], spec: 'Civic Assets Maintenance' },
    ];

    const workerNumbers = Array.from({ length: 100 }, (_, i) => 101 + i);
    for (let i = 0; i < workerNumbers.length; i += 10) {
      const batch = workerNumbers.slice(i, i + 10);
      const hashes = await Promise.all(batch.map((num) => bcrypt.hash(`worker@${num}`, 10)));
      for (let j = 0; j < batch.length; j += 1) {
        const num = batch[j];
        const workerCode = `worker${num}`;
        const workerPass = hashes[j];
        const custom = namedWorkers[num];
        const deptInfo = deptCycle[(num - 101) % deptCycle.length];
        const fullName = custom ? custom[0] : `Field Worker ${num}`;
        const phone = custom ? custom[1] : `9876500${num}`;
        const email = custom ? custom[2] : `worker${num}@civicsense.gov.in`;
        const deptId = custom ? custom[3] : deptInfo.id;
        const spec = custom ? custom[4] : deptInfo.spec;
        const availability = custom ? custom[5] : 'Available';

        await conn.execute(
          `INSERT INTO workers (worker_code, full_name, phone, email, department_id, specialization, password_hash, availability_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), password_hash = VALUES(password_hash)`,
          [workerCode, fullName, phone, email, deptId, spec, workerPass, availability]
        );
      }
    }

    const citizenPass = await bcrypt.hash('12345', 10);
    await conn.execute(
      `INSERT INTO users (full_name, mobile_number, email, password_hash, address, ward_number)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), password_hash = VALUES(password_hash)`,
      ['Ananya Krishnan', '9876543210', 'ananya@example.com', citizenPass, '14 Gandhi Nagar Main Road', 'Ward 4']
    );

    const [citizenRows] = await conn.execute('SELECT id FROM users WHERE mobile_number = ? LIMIT 1', ['9876543210']);
    const [adminRows] = await conn.execute('SELECT id FROM admins WHERE username = ? LIMIT 1', ['admin']);
    const [workerRows] = await conn.execute('SELECT id, worker_code, full_name FROM workers WHERE LOWER(worker_code) = LOWER(?) LIMIT 1', ['worker103']);

    const citizenId = citizenRows[0].id;
    const adminId = adminRows[0].id;
    const worker3 = workerRows[0];

    const [existingComplaints] = await conn.execute('SELECT COUNT(*) AS cnt FROM complaints');
    if (Number(existingComplaints[0].cnt) === 0) {
      const sampleComplaints = [
        {
          code: 'CS-2026-0001',
          dept: deptByCode['DEPT-ROADS'],
          title: 'Deep Pothole near Panchayat School Junction',
          category: 'Damaged Roads / Potholes',
          desc: 'Large pothole causing two-wheeler skids near the government primary school entrance.',
          loc: 'School Junction, Gandhi Nagar',
          ward: 'Ward 4',
          lat: 12.9715987,
          lng: 77.5945627,
          priority: 'High',
          status: 'Submitted',
        },
        {
          code: 'CS-2026-0002',
          dept: deptByCode['DEPT-ELEC'],
          title: 'Three Street Lights Not Working on Temple Street',
          category: 'Broken Street Lights',
          desc: 'Consecutive LED poles have been dark for 4 nights creating safety concerns.',
          loc: 'Temple Street, East Colony',
          ward: 'Ward 2',
          lat: 12.9721100,
          lng: 77.5960100,
          priority: 'Medium',
          status: 'Verified',
        },
        {
          code: 'CS-2026-0003',
          dept: deptByCode['DEPT-WATER'],
          title: 'Main Drinking Water Pipeline Leakage',
          category: 'Water Leakage',
          desc: 'Continuous water wastage from underground joint near community borewell.',
          loc: 'Borewell Cross, Market Road',
          ward: 'Ward 4',
          lat: 12.9708000,
          lng: 77.5932000,
          priority: 'Urgent',
          status: 'In Progress',
        },
        {
          code: 'CS-2026-0004',
          dept: deptByCode['DEPT-SAN'],
          title: 'Garbage Bin Overflow Near Bus Stand',
          category: 'Garbage Overflow',
          desc: 'Community waste container has overflowed onto the footpath.',
          loc: 'Panchayat Bus Stand',
          ward: 'Ward 1',
          lat: 12.9735000,
          lng: 77.5951000,
          priority: 'High',
          status: 'Resolved',
        },
      ];

      for (const item of sampleComplaints) {
        const [ins] = await conn.execute(
          `INSERT INTO complaints (
            complaint_code, user_id, department_id, title, category, description,
            location_text, ward_number, latitude, longitude, priority, status,
            verified_by, verified_at, resolved_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            item.code,
            citizenId,
            item.dept,
            item.title,
            item.category,
            item.desc,
            item.loc,
            item.ward,
            item.lat,
            item.lng,
            item.priority,
            item.status,
            item.status !== 'Submitted' ? adminId : null,
            item.status !== 'Submitted' ? new Date() : null,
            item.status === 'Resolved' ? new Date() : null,
          ]
        );

        const cId = ins.insertId;
        await conn.execute(
          `INSERT INTO complaint_status_history (complaint_id, status, remarks, changed_by_role, changed_by_id, changed_by_name)
           VALUES (?, 'Submitted', 'Complaint registered by citizen', 'citizen', ?, 'Ananya Krishnan')`,
          [cId, citizenId]
        );

        if (item.status === 'Verified') {
          await conn.execute(
            `INSERT INTO complaint_status_history (complaint_id, status, remarks, changed_by_role, changed_by_id, changed_by_name)
             VALUES (?, 'Verified', 'Verified by Panchayat Administrator', 'admin', ?, 'Raghavendra Rao')`,
            [cId, adminId]
          );
        }

        if (item.status === 'In Progress') {
          await conn.execute(
            `INSERT INTO assignments (complaint_id, worker_id, assigned_by, instructions, assignment_status)
             VALUES (?, ?, ?, 'Inspect pipeline joint and replace damaged clamp.', 'In Progress')`,
            [cId, worker3.id, adminId]
          );
          await conn.execute(
            `INSERT INTO complaint_status_history (complaint_id, status, remarks, changed_by_role, changed_by_id, changed_by_name)
             VALUES (?, 'Verified', 'Verified by Panchayat Administrator', 'admin', ?, 'Raghavendra Rao'),
                    (?, 'Worker Assigned', 'Assigned to Arjun Prasad (worker103)', 'admin', ?, 'Raghavendra Rao'),
                    (?, 'In Progress', 'Excavation and valve isolation started', 'worker', ?, 'Arjun Prasad')`,
            [cId, adminId, cId, adminId, cId, worker3.id]
          );
        }

        if (item.status === 'Resolved') {
          await conn.execute(
            `INSERT INTO assignments (complaint_id, worker_id, assigned_by, instructions, assignment_status, completed_at)
             VALUES (?, ?, ?, 'Clear overflowing waste and sanitize area.', 'Completed', NOW())`,
            [cId, worker3.id, adminId]
          );
          await conn.execute(
            `INSERT INTO complaint_status_history (complaint_id, status, remarks, changed_by_role, changed_by_id, changed_by_name)
             VALUES (?, 'Verified', 'Verified by Panchayat Administrator', 'admin', ?, 'Raghavendra Rao'),
                    (?, 'Worker Assigned', 'Assigned sanitation crew', 'admin', ?, 'Raghavendra Rao'),
                    (?, 'In Progress', 'Waste clearing underway', 'worker', ?, 'Arjun Prasad'),
                    (?, 'Resolved', 'Bin cleared and area disinfected', 'worker', ?, 'Arjun Prasad')`,
            [cId, adminId, cId, adminId, cId, worker3.id, cId, worker3.id]
          );
        }
      }
    }

    console.log('[Seed] Done! Default demo credentials:');
    console.log('  Admin   -> Username: admin                 | Password: admin@123');
    console.log('  Worker  -> Worker ID: worker101..worker200 | Password: worker@101..worker@200');
    console.log('  Citizen -> Any 10-digit mobile number      | Any 5-digit numeric password');
  } finally {
    conn.release();
    await db.pool.end();
  }
}

seed().catch((err) => {
  console.error('[Seed] Failed:', err.message);
  process.exit(1);
});
