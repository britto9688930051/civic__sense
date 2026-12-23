document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('admin', 'manage-workers', 'Manage Workers');
  if (!user) return;

  const tbody = document.getElementById('workersTableBody');
  const form = document.getElementById('workerForm');
  const deptSelect = document.getElementById('workerDept');
  const editIdInput = document.getElementById('workerEditId');
  const formTitle = document.getElementById('workerFormTitle');
  const cancelEditBtn = document.getElementById('cancelWorkerEditBtn');

  let cachedWorkers = [];

  async function loadDepartments() {
    const res = await apiFetch('/api/admin/departments');
    deptSelect.innerHTML =
      '<option value="">-- Select Department --</option>' +
      (res.departments || []).map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('');
  }

  async function loadWorkers() {
    try {
      const res = await apiFetch('/api/admin/workers');
      cachedWorkers = res.workers || [];
      if (!cachedWorkers.length) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center py-4 text-muted">No workers added yet.</td></tr>';
        return;
      }

      tbody.innerHTML = cachedWorkers
        .map(
          (w) => `
        <tr>
          <td class="fw-bold text-success">${escapeHtml(w.worker_code)}</td>
          <td>
            <div class="fw-semibold">${escapeHtml(w.full_name)}</div>
            <small class="text-muted">${escapeHtml(w.specialization || 'Field Staff')}</small>
          </td>
          <td>${escapeHtml(w.department_name || 'General')}</td>
          <td>
            <div>${escapeHtml(w.phone)}</div>
            <small class="text-muted">${escapeHtml(w.email || '')}</small>
          </td>
          <td><span class="badge bg-info-subtle text-info-emphasis">${escapeHtml(w.availability_status)}</span></td>
          <td>${w.active_tasks ?? 0} active / ${w.completed_tasks ?? 0} done</td>
          <td>
            <span class="badge ${w.is_active ? 'bg-success' : 'bg-secondary'}">${w.is_active ? 'Active' : 'Inactive'}</span>
          </td>
          <td>
            <div class="d-flex gap-1">
              <button class="btn btn-sm btn-outline-primary js-edit-worker" data-id="${w.id}">Edit</button>
              <button class="btn btn-sm btn-outline-${w.is_active ? 'warning' : 'success'} js-toggle-worker" data-id="${w.id}">
                ${w.is_active ? 'Disable' : 'Enable'}
              </button>
            </div>
          </td>
        </tr>
      `
        )
        .join('');

      tbody.querySelectorAll('.js-edit-worker').forEach((btn) => {
        btn.addEventListener('click', () => populateEdit(Number(btn.dataset.id)));
      });
      tbody.querySelectorAll('.js-toggle-worker').forEach((btn) => {
        btn.addEventListener('click', () => toggleWorker(Number(btn.dataset.id)));
      });
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  function populateEdit(id) {
    const w = cachedWorkers.find((item) => item.id === id);
    if (!w) return;
    editIdInput.value = w.id;
    formTitle.textContent = `Edit Worker (${w.worker_code})`;
    document.getElementById('workerCodeInput').value = w.worker_code;
    document.getElementById('workerCodeInput').disabled = true;
    document.getElementById('workerName').value = w.full_name;
    document.getElementById('workerPhone').value = w.phone;
    document.getElementById('workerEmail').value = w.email || '';
    document.getElementById('workerDept').value = w.department_id || '';
    document.getElementById('workerSpec').value = w.specialization || '';
    document.getElementById('workerAvailability').value = w.availability_status;
    document.getElementById('workerPassword').value = '';
    document.getElementById('workerPassword').required = false;
    cancelEditBtn.classList.remove('d-none');
  }

  function resetForm() {
    editIdInput.value = '';
    form.reset();
    formTitle.textContent = 'Add New Field Worker';
    document.getElementById('workerCodeInput').disabled = false;
    document.getElementById('workerPassword').required = true;
    cancelEditBtn.classList.add('d-none');
  }

  async function toggleWorker(id) {
    try {
      const res = await apiFetch(`/api/admin/workers/${id}/toggle`, { method: 'PATCH' });
      showToast(res.message);
      await loadWorkers();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  cancelEditBtn.addEventListener('click', resetForm);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = editIdInput.value;
    const payload = {
      worker_code: document.getElementById('workerCodeInput').value.trim(),
      full_name: document.getElementById('workerName').value.trim(),
      phone: document.getElementById('workerPhone').value.trim(),
      email: document.getElementById('workerEmail').value.trim(),
      department_id: document.getElementById('workerDept').value || null,
      specialization: document.getElementById('workerSpec').value.trim(),
      availability_status: document.getElementById('workerAvailability').value,
      password: document.getElementById('workerPassword').value,
    };

    try {
      const res = editId
        ? await apiFetch(`/api/admin/workers/${editId}`, { method: 'PUT', body: payload })
        : await apiFetch('/api/admin/workers', { method: 'POST', body: payload });
      showToast(res.message);
      resetForm();
      await loadWorkers();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  await loadDepartments();
  await loadWorkers();
});
