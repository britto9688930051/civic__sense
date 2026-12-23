document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('admin', 'dashboard', 'Admin Dashboard');
  if (!user) return;

  try {
    const data = await apiFetch('/api/admin/dashboard');
    const s = data.summary || {};

    document.getElementById('statTotal').textContent = s.total_complaints ?? 0;
    document.getElementById('statPending').textContent = s.pending_count ?? 0;
    document.getElementById('statActive').textContent = s.active_work_count ?? 0;
    document.getElementById('statCompleted').textContent = s.completed_count ?? 0;
    document.getElementById('statWorkers').textContent = `${s.available_workers ?? 0} / ${s.total_workers ?? 0}`;
    document.getElementById('statCitizens').textContent = s.total_citizens ?? 0;

    // Category Chart
    const catCtx = document.getElementById('categoryChart');
    if (catCtx && window.Chart) {
      new Chart(catCtx, {
        type: 'bar',
        data: {
          labels: (data.byCategory || []).map((c) => c.category),
          datasets: [
            {
              label: 'Complaints',
              data: (data.byCategory || []).map((c) => Number(c.total)),
              backgroundColor: '#16a34a',
              borderRadius: 8,
            },
          ],
        },
        options: {
          responsive: true,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });
    }

    // Status Chart
    const statusCtx = document.getElementById('statusChart');
    if (statusCtx && window.Chart) {
      new Chart(statusCtx, {
        type: 'doughnut',
        data: {
          labels: (data.byStatus || []).map((st) => st.status),
          datasets: [
            {
              data: (data.byStatus || []).map((st) => Number(st.total)),
              backgroundColor: ['#64748b', '#f59e0b', '#3b82f6', '#8b5cf6', '#f97316', '#22c55e', '#14532d'],
            },
          ],
        },
        options: {
          responsive: true,
          plugins: { legend: { position: 'bottom' } },
        },
      });
    }

    // Recent Complaints Table
    const tbody = document.getElementById('recentComplaintsBody');
    const rows = data.recentComplaints || [];
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">No complaints recorded yet.</td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map(
        (c) => `
      <tr>
        <td class="fw-bold text-success">${escapeHtml(c.complaint_code)}</td>
        <td>
          <div class="fw-semibold">${escapeHtml(c.title)}</div>
          <small class="text-muted">${escapeHtml(c.location_text)}</small>
        </td>
        <td>${escapeHtml(c.category)}</td>
        <td>
          <div>${escapeHtml(c.citizen_name)}</div>
          <small class="text-muted">${escapeHtml(c.citizen_mobile)}</small>
        </td>
        <td>${c.worker_name ? `${escapeHtml(c.worker_name)} <small class="text-muted">(${escapeHtml(c.worker_code)})</small>` : '<span class="text-muted">Unassigned</span>'}</td>
        <td>${statusBadge(c.status)}</td>
        <td class="text-muted small">${formatDate(c.created_at)}</td>
      </tr>
    `
      )
      .join('');
  } catch (err) {
    showToast(err.message, 'danger');
  }
});
