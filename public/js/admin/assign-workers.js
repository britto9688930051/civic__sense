document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('admin', 'assign-workers', 'Assign Workers');
  if (!user) return;

  const complaintSelect = document.getElementById('assignComplaintSelect');
  const workerSelect = document.getElementById('assignWorkerSelect');
  const deptSelect = document.getElementById('assignDeptSelect');
  const queueBody = document.getElementById('assignQueueBody');
  const assignForm = document.getElementById('assignWorkerForm');

  async function loadData() {
    try {
      const [compRes, workRes, deptRes] = await Promise.all([
        apiFetch('/api/admin/complaints?status=Submitted,Under%20Verification,Verified,Worker%20Assigned'),
        apiFetch('/api/admin/workers'),
        apiFetch('/api/admin/departments'),
      ]);

      const complaints = compRes.complaints || [];
      const workers = (workRes.workers || []).filter((w) => w.is_active);
      const departments = deptRes.departments || [];

      complaintSelect.innerHTML =
        '<option value="">-- Select Complaint --</option>' +
        complaints
          .map(
            (c) =>
              `<option value="${c.id}">${escapeHtml(c.complaint_code)} - ${escapeHtml(c.title)} (${escapeHtml(c.status)})</option>`
          )
          .join('');

      workerSelect.innerHTML =
        '<option value="">-- Select Worker --</option>' +
        workers
          .map(
            (w) =>
              `<option value="${w.id}">${escapeHtml(w.full_name)} (${escapeHtml(w.worker_code)}) &bull; ${escapeHtml(w.department_name || 'General')} &bull; [${escapeHtml(w.availability_status)}]</option>`
          )
          .join('');

      deptSelect.innerHTML =
        '<option value="">-- Auto / Keep Existing --</option>' +
        departments.map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('');

      if (!complaints.length) {
        queueBody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">All pending complaints have been resolved!</td></tr>';
        return;
      }

      queueBody.innerHTML = complaints
        .map(
          (c) => `
        <tr>
          <td class="fw-bold text-success">${escapeHtml(c.complaint_code)}</td>
          <td>
            <div class="fw-semibold">${escapeHtml(c.title)}</div>
            <small class="text-muted">${escapeHtml(c.location_text)}</small>
          </td>
          <td>${escapeHtml(c.category)}</td>
          <td>${priorityBadge(c.priority)}</td>
          <td>${statusBadge(c.status)}</td>
          <td>
            <button type="button" class="btn btn-sm btn-cs-primary js-pick-complaint" data-id="${c.id}">
              Select
            </button>
          </td>
        </tr>
      `
        )
        .join('');

      queueBody.querySelectorAll('.js-pick-complaint').forEach((btn) => {
        btn.addEventListener('click', () => {
          complaintSelect.value = btn.dataset.id;
          complaintSelect.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      });
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  assignForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const complaintId = complaintSelect.value;
    const workerId = workerSelect.value;
    if (!complaintId || !workerId) {
      showToast('Please select both a complaint and a worker.', 'warning');
      return;
    }

    try {
      const res = await apiFetch(`/api/admin/complaints/${complaintId}/assign`, {
        method: 'POST',
        body: {
          worker_id: Number(workerId),
          department_id: deptSelect.value ? Number(deptSelect.value) : null,
          priority: document.getElementById('assignPrioritySelect').value,
          due_date: document.getElementById('assignDueDate').value || null,
          instructions: document.getElementById('assignInstructions').value.trim(),
        },
      });
      showToast(res.message);
      assignForm.reset();
      await loadData();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  await loadData();
});
