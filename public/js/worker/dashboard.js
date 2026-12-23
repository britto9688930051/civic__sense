document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('worker', 'dashboard', 'Worker Dashboard');
  if (!user) return;

  try {
    const data = await apiFetch('/api/worker/dashboard');
    const s = data.summary || {};

    document.getElementById('wrkTotal').textContent = s.total_assigned ?? 0;
    document.getElementById('wrkNew').textContent = s.newly_assigned ?? 0;
    document.getElementById('wrkProgress').textContent = s.in_progress_count ?? 0;
    document.getElementById('wrkCompleted').textContent = s.completed_count ?? 0;

    const tbody = document.getElementById('wrkActiveBody');
    const works = data.activeWorks || [];
    if (!works.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No active assignments right now.</td></tr>';
      return;
    }

    tbody.innerHTML = works
      .map(
        (w) => `
      <tr>
        <td class="fw-bold text-success">${escapeHtml(w.complaint_code)}</td>
        <td>
          <div class="fw-semibold">${escapeHtml(w.title)}</div>
          <small class="text-muted">${escapeHtml(w.location_text)}</small>
        </td>
        <td>${escapeHtml(w.category)}</td>
        <td>${priorityBadge(w.priority)}</td>
        <td>${statusBadge(w.status)}</td>
        <td>
          <a href="/worker/work-details.html?id=${w.id}" class="btn btn-sm btn-cs-primary">Open Work</a>
        </td>
      </tr>
    `
      )
      .join('');
  } catch (err) {
    showToast(err.message, 'danger');
  }
});
