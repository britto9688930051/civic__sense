document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('worker', 'update-status', 'Update Work Status');
  if (!user) return;

  const selectEl = document.getElementById('updComplaintSelect');
  const form = document.getElementById('workerStatusForm');

  try {
    const res = await apiFetch('/api/worker/complaints?filter=active');
    const list = res.complaints || [];
    selectEl.innerHTML =
      '<option value="">-- Select Assigned Complaint --</option>' +
      list.map((c) => `<option value="${c.id}">${escapeHtml(c.complaint_code)} - ${escapeHtml(c.title)} (${escapeHtml(c.status)})</option>`).join('');

    const params = new URLSearchParams(window.location.search);
    if (params.get('id')) {
      selectEl.value = params.get('id');
    }
  } catch (err) {
    showToast(err.message, 'danger');
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = selectEl.value;
    if (!id) {
      showToast('Please select an assigned complaint.', 'warning');
      return;
    }

    try {
      const res = await apiFetch(`/api/worker/complaints/${id}/status`, {
        method: 'PATCH',
        body: {
          status: document.getElementById('updStatusSelect').value,
          remarks: document.getElementById('updRemarks').value.trim(),
        },
      });
      showToast(res.message);
      form.reset();
      const refreshed = await apiFetch('/api/worker/complaints?filter=active');
      selectEl.innerHTML =
        '<option value="">-- Select Assigned Complaint --</option>' +
        (refreshed.complaints || [])
          .map((c) => `<option value="${c.id}">${escapeHtml(c.complaint_code)} - ${escapeHtml(c.title)} (${escapeHtml(c.status)})</option>`)
          .join('');
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });
});
