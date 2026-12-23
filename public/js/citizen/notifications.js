document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('citizen', 'notifications', 'Notifications');
  if (!user) return;

  const listEl = document.getElementById('citNotifList');
  const markAllBtn = document.getElementById('markAllReadBtn');

  async function loadNotifications() {
    try {
      const res = await apiFetch('/api/citizen/notifications');
      const items = res.notifications || [];
      if (!items.length) {
        listEl.innerHTML = '<div class="text-center py-5 text-muted">No notifications yet.</div>';
        return;
      }

      listEl.innerHTML = items
        .map(
          (n) => `
        <div class="list-group-item d-flex justify-content-between align-items-start gap-3 ${n.is_read ? '' : 'bg-success-subtle'}">
          <div>
            <div class="fw-bold ${n.is_read ? '' : 'text-success'}">${escapeHtml(n.title)}</div>
            <div class="small text-muted">${escapeHtml(n.message)}</div>
            <small class="text-muted">${formatDateTime(n.created_at)}</small>
          </div>
          ${
            n.is_read
              ? '<span class="badge bg-light text-muted border">Read</span>'
              : `<button class="btn btn-sm btn-outline-success js-mark-read" data-id="${n.id}">Mark Read</button>`
          }
        </div>
      `
        )
        .join('');

      listEl.querySelectorAll('.js-mark-read').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await apiFetch(`/api/citizen/notifications/${btn.dataset.id}/read`, { method: 'PATCH' });
          await loadNotifications();
        });
      });
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  markAllBtn.addEventListener('click', async () => {
    try {
      const res = await apiFetch('/api/citizen/notifications/read-all', { method: 'PATCH' });
      showToast(res.message);
      await loadNotifications();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  await loadNotifications();
});
