document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('citizen', 'dashboard', 'Citizen Dashboard');
  if (!user) return;

  try {
    const data = await apiFetch('/api/citizen/dashboard');
    const s = data.summary || {};

    document.getElementById('citTotal').textContent = s.total_complaints ?? 0;
    document.getElementById('citPending').textContent = s.pending_count ?? 0;
    document.getElementById('citInProgress').textContent = s.in_progress_count ?? 0;
    document.getElementById('citResolved').textContent = s.resolved_count ?? 0;
    document.getElementById('citUnreadNotifs').textContent = s.unread_notifications ?? 0;

    const tbody = document.getElementById('citRecentBody');
    const list = data.recentComplaints || [];
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted">You have not submitted any complaints yet. <a href="/citizen/report.html">Report an issue</a></td></tr>';
      return;
    }

    tbody.innerHTML = list
      .map(
        (c) => `
      <tr>
        <td class="fw-bold text-success">${escapeHtml(c.complaint_code)}</td>
        <td>
          <div class="fw-semibold">${escapeHtml(c.title)}</div>
          <small class="text-muted">${escapeHtml(c.location_text)}</small>
        </td>
        <td>${escapeHtml(c.category)}</td>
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
