document.addEventListener('DOMContentLoaded', async () => {
  const pageMode = document.body.dataset.adminMode || 'all';
  const menuKeyMap = {
    all: 'complaints',
    pending: 'pending',
    verified: 'verified',
    completed: 'completed',
  };
  const titleMap = {
    all: 'All Complaints',
    pending: 'Pending Complaints',
    verified: 'Verified Complaints',
    completed: 'Completed Complaints',
  };

  const user = await initDashboardShell('admin', menuKeyMap[pageMode] || 'complaints', titleMap[pageMode] || 'Complaints');
  if (!user) return;

  const tbody = document.getElementById('complaintsTableBody');
  const searchInput = document.getElementById('filterSearch');
  const categorySelect = document.getElementById('filterCategory');
  const statusSelect = document.getElementById('filterStatus');
  const prioritySelect = document.getElementById('filterPriority');

  let workersList = [];
  let detailModal = null;
  let activeComplaintId = null;

  const modalEl = document.getElementById('complaintDetailModal');
  if (modalEl && window.bootstrap) {
    detailModal = new bootstrap.Modal(modalEl);
  }

  async function loadWorkers() {
    try {
      const res = await apiFetch('/api/admin/workers');
      workersList = (res.workers || []).filter((w) => w.is_active);
      const assignSelect = document.getElementById('modalAssignWorker');
      if (assignSelect) {
        assignSelect.innerHTML =
          '<option value="">-- Select Field Worker --</option>' +
          workersList
            .map(
              (w) =>
                `<option value="${w.id}">${escapeHtml(w.full_name)} (${escapeHtml(w.worker_code)}) - ${escapeHtml(w.department_name || 'General')} [${escapeHtml(w.availability_status)}]</option>`
            )
            .join('');
      }
    } catch (_err) {
      // ignore
    }
  }

  function buildQuery() {
    const params = new URLSearchParams();
    if (pageMode === 'pending') {
      params.set('status', 'Submitted,Under Verification');
    } else if (pageMode === 'verified') {
      params.set('status', 'Verified');
    } else if (pageMode === 'completed') {
      params.set('status', 'Resolved,Closed');
    } else if (statusSelect && statusSelect.value) {
      params.set('status', statusSelect.value);
    }

    if (categorySelect && categorySelect.value) params.set('category', categorySelect.value);
    if (prioritySelect && prioritySelect.value) params.set('priority', prioritySelect.value);
    if (searchInput && searchInput.value.trim()) params.set('search', searchInput.value.trim());

    return params.toString();
  }

  async function loadComplaints() {
    try {
      tbody.innerHTML = '<tr><td colspan="9" class="text-center py-4 text-muted">Loading complaints...</td></tr>';
      const qs = buildQuery();
      const res = await apiFetch(`/api/admin/complaints${qs ? `?${qs}` : ''}`);
      const list = res.complaints || [];

      if (!list.length) {
        tbody.innerHTML = '<tr><td colspan="9" class="text-center py-4 text-muted">No matching complaints found.</td></tr>';
        return;
      }

      tbody.innerHTML = list
        .map(
          (c) => `
        <tr>
          <td class="fw-bold text-success">${escapeHtml(c.complaint_code)}</td>
          <td>
            ${
              c.before_photo
                ? `<img src="${escapeHtml(c.before_photo)}" alt="Issue" class="photo-thumb" />`
                : '<span class="badge bg-light text-muted border">No Photo</span>'
            }
          </td>
          <td>
            <div class="fw-semibold">${escapeHtml(c.title)}</div>
            <small class="text-muted"><i class="bi bi-geo-alt me-1"></i>${escapeHtml(c.location_text)}</small>
          </td>
          <td>${escapeHtml(c.category)}</td>
          <td>
            <div>${escapeHtml(c.citizen_name)}</div>
            <small class="text-muted">${escapeHtml(c.citizen_mobile)}</small>
          </td>
          <td>${priorityBadge(c.priority)}</td>
          <td>${statusBadge(c.status)}</td>
          <td>${c.worker_name ? `${escapeHtml(c.worker_name)}<br><small class="text-muted">${escapeHtml(c.worker_code)}</small>` : '<span class="text-muted">Unassigned</span>'}</td>
          <td>
            <div class="d-flex gap-1">
              <button class="btn btn-sm btn-outline-success js-view-btn" data-id="${c.id}">
                <i class="bi bi-eye"></i> Manage
              </button>
            </div>
          </td>
        </tr>
      `
        )
        .join('');

      tbody.querySelectorAll('.js-view-btn').forEach((btn) => {
        btn.addEventListener('click', () => openDetailModal(Number(btn.dataset.id)));
      });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="9" class="text-center py-4 text-danger">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  async function openDetailModal(id) {
    try {
      const res = await apiFetch(`/api/admin/complaints/${id}`);
      const c = res.complaint;
      activeComplaintId = c.id;

      document.getElementById('modalComplaintCode').textContent = c.complaint_code;
      document.getElementById('modalTitle').textContent = c.title;
      document.getElementById('modalMeta').innerHTML = `
        <div class="row g-2 small">
          <div class="col-md-6"><strong>Category:</strong> ${escapeHtml(c.category)}</div>
          <div class="col-md-6"><strong>Department:</strong> ${escapeHtml(c.department_name || 'General')}</div>
          <div class="col-md-6"><strong>Citizen:</strong> ${escapeHtml(c.citizen_name)} (${escapeHtml(c.citizen_mobile)})</div>
          <div class="col-md-6"><strong>Location:</strong> ${escapeHtml(c.location_text)} ${c.ward_number ? `(${escapeHtml(c.ward_number)})` : ''}</div>
          <div class="col-md-6"><strong>Submitted:</strong> ${formatDateTime(c.created_at)}</div>
          <div class="col-md-6"><strong>GPS:</strong> ${c.latitude && c.longitude ? `${escapeHtml(c.latitude)}, ${escapeHtml(c.longitude)}` : 'Not provided'}</div>
        </div>
        <div class="mt-2 p-2 bg-light rounded border small">
          <strong>Description:</strong> ${escapeHtml(c.description)}
        </div>
      `;

      document.getElementById('modalStepper').innerHTML = renderStepper(c.status);
      document.getElementById('modalStatusSelect').value = c.status;
      document.getElementById('modalPrioritySelect').value = c.priority;
      document.getElementById('modalStatusRemarks').value = '';

      const beforeImgs = (res.images || []).filter((i) => i.image_type === 'before');
      const afterImgs = (res.images || []).filter((i) => i.image_type === 'after');
      document.getElementById('modalImages').innerHTML = `
        <div class="col-md-6">
          <div class="fw-semibold small mb-1 text-muted">Issue Photo (Before)</div>
          ${
            beforeImgs.length
              ? beforeImgs.map((img) => `<a href="${escapeHtml(img.image_url)}" target="_blank"><img src="${escapeHtml(img.image_url)}" class="img-fluid rounded border mb-2" style="max-height:200px;object-fit:cover;width:100%;" alt="Before" /></a>`).join('')
              : '<div class="p-3 border rounded text-muted small bg-light text-center">No before photo uploaded</div>'
          }
        </div>
        <div class="col-md-6">
          <div class="fw-semibold small mb-1 text-muted">Completion Photo (After)</div>
          ${
            afterImgs.length
              ? afterImgs.map((img) => `<a href="${escapeHtml(img.image_url)}" target="_blank"><img src="${escapeHtml(img.image_url)}" class="img-fluid rounded border mb-2" style="max-height:200px;object-fit:cover;width:100%;" alt="After" /></a>`).join('')
              : '<div class="p-3 border rounded text-muted small bg-light text-center">No after photo uploaded yet</div>'
          }
        </div>
      `;

      document.getElementById('modalHistory').innerHTML = (res.history || [])
        .map(
          (h) => `
        <li class="list-group-item px-0 py-2 small">
          <div class="d-flex justify-content-between">
            <strong>${escapeHtml(h.status)}</strong>
            <span class="text-muted">${formatDateTime(h.created_at)}</span>
          </div>
          <div class="text-muted">${escapeHtml(h.remarks || '')} &mdash; <em>${escapeHtml(h.changed_by_name || h.changed_by_role)}</em></div>
        </li>`
        )
        .join('');

      if (detailModal) detailModal.show();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  const updateStatusForm = document.getElementById('modalStatusForm');
  if (updateStatusForm) {
    updateStatusForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeComplaintId) return;
      try {
        const res = await apiFetch(`/api/admin/complaints/${activeComplaintId}/status`, {
          method: 'PATCH',
          body: {
            status: document.getElementById('modalStatusSelect').value,
            priority: document.getElementById('modalPrioritySelect').value,
            remarks: document.getElementById('modalStatusRemarks').value.trim(),
          },
        });
        showToast(res.message);
        await openDetailModal(activeComplaintId);
        await loadComplaints();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  }

  const quickVerifyBtn = document.getElementById('modalQuickVerifyBtn');
  if (quickVerifyBtn) {
    quickVerifyBtn.addEventListener('click', async () => {
      if (!activeComplaintId) return;
      try {
        const res = await apiFetch(`/api/admin/complaints/${activeComplaintId}/status`, {
          method: 'PATCH',
          body: { status: 'Verified', remarks: 'Verified by Panchayat Administrator' },
        });
        showToast(res.message);
        await openDetailModal(activeComplaintId);
        await loadComplaints();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  }

  const assignForm = document.getElementById('modalAssignForm');
  if (assignForm) {
    assignForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeComplaintId) return;
      const workerId = document.getElementById('modalAssignWorker').value;
      if (!workerId) {
        showToast('Please select a worker.', 'warning');
        return;
      }
      try {
        const res = await apiFetch(`/api/admin/complaints/${activeComplaintId}/assign`, {
          method: 'POST',
          body: {
            worker_id: Number(workerId),
            due_date: document.getElementById('modalAssignDue').value || null,
            instructions: document.getElementById('modalAssignNotes').value.trim(),
          },
        });
        showToast(res.message);
        await openDetailModal(activeComplaintId);
        await loadComplaints();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  }

  const applyFilterBtn = document.getElementById('applyFilterBtn');
  if (applyFilterBtn) {
    applyFilterBtn.addEventListener('click', loadComplaints);
  }
  if (searchInput) {
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        loadComplaints();
      }
    });
  }

  await loadWorkers();
  await loadComplaints();
});
