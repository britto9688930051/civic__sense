document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('citizen', 'complaints', 'My Complaints');
  if (!user) return;

  const tbody = document.getElementById('myComplaintsBody');
  const statusFilter = document.getElementById('citStatusFilter');
  const modalEl = document.getElementById('citDetailModal');
  const detailModal = modalEl && window.bootstrap ? new bootstrap.Modal(modalEl) : null;
  let activeComplaintId = null;

  async function loadComplaints() {
    const status = statusFilter.value;
    const res = await apiFetch(`/api/citizen/complaints${status ? `?status=${encodeURIComponent(status)}` : ''}`);
    const list = res.complaints || [];

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">No complaints found.</td></tr>';
      return;
    }

    tbody.innerHTML = list
      .map(
        (c) => `
      <tr>
        <td class="fw-bold text-success">${escapeHtml(c.complaint_code)}</td>
        <td>
          ${c.before_photo ? `<img src="${escapeHtml(c.before_photo)}" class="photo-thumb" alt="Issue" />` : '<span class="badge bg-light text-muted border">None</span>'}
        </td>
        <td>
          <div class="fw-semibold">${escapeHtml(c.title)}</div>
          <small class="text-muted">${escapeHtml(c.location_text)}</small>
        </td>
        <td>${escapeHtml(c.category)}</td>
        <td>${statusBadge(c.status)}</td>
        <td class="small text-muted">${formatDate(c.created_at)}</td>
        <td>
          <button class="btn btn-sm btn-outline-success js-cit-view" data-id="${c.id}">View Progress</button>
        </td>
      </tr>
    `
      )
      .join('');

    tbody.querySelectorAll('.js-cit-view').forEach((btn) => {
      btn.addEventListener('click', () => openDetail(Number(btn.dataset.id)));
    });
  }

  async function openDetail(id) {
    try {
      const res = await apiFetch(`/api/citizen/complaints/${id}`);
      const c = res.complaint;
      activeComplaintId = c.id;

      document.getElementById('citModalCode').textContent = c.complaint_code;
      document.getElementById('citModalTitle').textContent = c.title;
      document.getElementById('citModalStepper').innerHTML = renderStepper(c.status);
      document.getElementById('citModalInfo').innerHTML = `
        <div class="row g-2 small">
          <div class="col-md-6"><strong>Category:</strong> ${escapeHtml(c.category)}</div>
          <div class="col-md-6"><strong>Department:</strong> ${escapeHtml(c.department_name || 'General')}</div>
          <div class="col-md-6"><strong>Location:</strong> ${escapeHtml(c.location_text)}</div>
          <div class="col-md-6"><strong>Assigned Worker:</strong> ${res.assignment ? `${escapeHtml(res.assignment.worker_name)} (${escapeHtml(res.assignment.worker_code)})` : 'Pending assignment'}</div>
        </div>
        <div class="mt-2 p-2 bg-light rounded border small">${escapeHtml(c.description)}</div>
      `;

      const beforeImgs = (res.images || []).filter((i) => i.image_type === 'before');
      const afterImgs = (res.images || []).filter((i) => i.image_type === 'after');
      document.getElementById('citModalPhotos').innerHTML = `
        <div class="col-md-6">
          <div class="small fw-semibold text-muted mb-1">Reported Issue Photo</div>
          ${beforeImgs.length ? `<img src="${escapeHtml(beforeImgs[0].image_url)}" class="img-fluid rounded border" style="max-height:190px;width:100%;object-fit:cover;" alt="Before" />` : '<div class="p-3 bg-light border rounded text-muted small">No photo</div>'}
        </div>
        <div class="col-md-6">
          <div class="small fw-semibold text-muted mb-1">After Resolution Photo</div>
          ${afterImgs.length ? `<img src="${escapeHtml(afterImgs[0].image_url)}" class="img-fluid rounded border" style="max-height:190px;width:100%;object-fit:cover;" alt="After" />` : '<div class="p-3 bg-light border rounded text-muted small">Awaiting completion photo</div>'}
        </div>
      `;

      document.getElementById('citModalHistory').innerHTML = (res.history || [])
        .map(
          (h) => `
        <li class="list-group-item px-0 py-2 small">
          <div class="d-flex justify-content-between">
            <strong>${escapeHtml(h.status)}</strong>
            <span class="text-muted">${formatDateTime(h.created_at)}</span>
          </div>
          <div class="text-muted">${escapeHtml(h.remarks || '')}</div>
        </li>`
        )
        .join('');

      const fbBox = document.getElementById('citFeedbackBox');
      if (['Resolved', 'Closed'].includes(c.status)) {
        fbBox.classList.remove('d-none');
        if (res.feedback) {
          document.getElementById('citFeedbackForm').classList.add('d-none');
          document.getElementById('citFeedbackSubmitted').classList.remove('d-none');
          document.getElementById('citFeedbackSubmitted').textContent = `Your Rating: ${res.feedback.rating}/5 — ${res.feedback.comments || 'Thank you!'}`;
        } else {
          document.getElementById('citFeedbackForm').classList.remove('d-none');
          document.getElementById('citFeedbackSubmitted').classList.add('d-none');
        }
      } else {
        fbBox.classList.add('d-none');
      }

      if (detailModal) detailModal.show();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  document.getElementById('citFeedbackForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeComplaintId) return;
    try {
      const res = await apiFetch(`/api/citizen/complaints/${activeComplaintId}/feedback`, {
        method: 'POST',
        body: {
          rating: Number(document.getElementById('fbRating').value),
          comments: document.getElementById('fbComments').value.trim(),
        },
      });
      showToast(res.message);
      await openDetail(activeComplaintId);
      await loadComplaints();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  statusFilter.addEventListener('change', loadComplaints);
  await loadComplaints();
});
