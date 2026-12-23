document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('worker', 'completed', 'Completed Works');
  if (!user) return;

  const tbody = document.getElementById('completedWorksBody');

  try {
    const res = await apiFetch('/api/worker/complaints?filter=completed');
    const list = res.complaints || [];
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">No completed works yet.</td></tr>';
      return;
    }

    tbody.innerHTML = list
      .map(
        (w) => `
      <tr>
        <td class="fw-bold text-success">${escapeHtml(w.complaint_code)}</td>
        <td>
          <div class="fw-semibold">${escapeHtml(w.title)}</div>
          <small class="text-muted">${escapeHtml(w.location_text)}</small>
        </td>
        <td>${escapeHtml(w.category)}</td>
        <td>
          ${w.before_photo ? `<a href="${escapeHtml(w.before_photo)}" target="_blank"><img src="${escapeHtml(w.before_photo)}" class="photo-thumb" alt="Before" /></a>` : '<span class="text-muted small">None</span>'}
        </td>
        <td>
          ${w.after_photo ? `<a href="${escapeHtml(w.after_photo)}" target="_blank"><img src="${escapeHtml(w.after_photo)}" class="photo-thumb" alt="After" /></a>` : '<span class="text-muted small">Pending</span>'}
        </td>
        <td>${statusBadge(w.status)}</td>
        <td class="small text-muted">${formatDateTime(w.completed_at || w.resolved_at)}</td>
      </tr>
    `
      )
      .join('');
  } catch (err) {
    showToast(err.message, 'danger');
  }
});
