document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('worker', 'assigned', 'Assigned Complaints');
  if (!user) return;

  const tbody = document.getElementById('assignedBody');

  try {
    const res = await apiFetch('/api/worker/complaints?filter=active');
    const list = res.complaints || [];
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center py-4 text-muted">No active assigned complaints.</td></tr>';
      return;
    }

    tbody.innerHTML = list
      .map(
        (w) => `
      <tr>
        <td class="fw-bold text-success">${escapeHtml(w.complaint_code)}</td>
        <td>
          ${w.before_photo ? `<img src="${escapeHtml(w.before_photo)}" class="photo-thumb" alt="Issue" />` : '<span class="badge bg-light text-muted border">None</span>'}
        </td>
        <td>
          <div class="fw-semibold">${escapeHtml(w.title)}</div>
          <small class="text-muted"><i class="bi bi-geo-alt me-1"></i>${escapeHtml(w.location_text)}</small>
        </td>
        <td>${escapeHtml(w.category)}</td>
        <td>${priorityBadge(w.priority)}</td>
        <td>${statusBadge(w.status)}</td>
        <td class="small text-muted">${formatDate(w.due_date || w.assigned_at)}</td>
        <td>
          <div class="d-flex gap-1">
            <a href="/worker/work-details.html?id=${w.id}" class="btn btn-sm btn-outline-success">Details</a>
            <a href="/worker/update-status.html?id=${w.id}" class="btn btn-sm btn-cs-primary">Update</a>
          </div>
        </td>
      </tr>
    `
      )
      .join('');
  } catch (err) {
    showToast(err.message, 'danger');
  }
});
