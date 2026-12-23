document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('worker', 'work-details', 'Work Details');
  if (!user) return;

  const selector = document.getElementById('workSelector');
  const detailContainer = document.getElementById('workDetailCard');

  async function loadWorkDetail(id) {
    if (!id) {
      detailContainer.classList.add('d-none');
      return;
    }
    try {
      const res = await apiFetch(`/api/worker/complaints/${id}`);
      const w = res.work;

      document.getElementById('wdCode').textContent = w.complaint_code;
      document.getElementById('wdTitle').textContent = w.title;
      document.getElementById('wdBadge').innerHTML = statusBadge(w.status);
      document.getElementById('wdMeta').innerHTML = `
        <div class="row g-2 small">
          <div class="col-md-6"><strong>Category:</strong> ${escapeHtml(w.category)}</div>
          <div class="col-md-6"><strong>Priority:</strong> ${escapeHtml(w.priority)}</div>
          <div class="col-md-6"><strong>Location:</strong> ${escapeHtml(w.location_text)} ${w.ward_number ? `(${escapeHtml(w.ward_number)})` : ''}</div>
          <div class="col-md-6"><strong>Citizen Contact:</strong> ${escapeHtml(w.citizen_name)} (${escapeHtml(w.citizen_mobile)})</div>
          <div class="col-md-6"><strong>Due Date:</strong> ${formatDate(w.due_date)}</div>
          <div class="col-md-6"><strong>GPS:</strong> ${
            w.latitude && w.longitude
              ? `<a href="https://maps.google.com/?q=${encodeURIComponent(w.latitude + ',' + w.longitude)}" target="_blank" class="text-success fw-semibold">${escapeHtml(w.latitude)}, ${escapeHtml(w.longitude)} (Open Map)</a>`
              : 'Not provided'
          }</div>
        </div>
        <div class="mt-2 p-2 bg-light rounded border small"><strong>Description:</strong> ${escapeHtml(w.description)}</div>
        ${w.instructions ? `<div class="mt-2 p-2 bg-warning-subtle rounded border small"><strong>Admin Instructions:</strong> ${escapeHtml(w.instructions)}</div>` : ''}
      `;

      const beforeImgs = (res.images || []).filter((i) => i.image_type === 'before');
      const afterImgs = (res.images || []).filter((i) => i.image_type === 'after');
      document.getElementById('wdPhotos').innerHTML = `
        <div class="col-md-6">
          <div class="small fw-semibold text-muted mb-1">Before (Citizen Issue Photo)</div>
          ${beforeImgs.length ? `<img src="${escapeHtml(beforeImgs[0].image_url)}" class="img-fluid rounded border" style="max-height:220px;width:100%;object-fit:cover;" alt="Before" />` : '<div class="p-3 bg-light border rounded small text-muted">No before photo</div>'}
        </div>
        <div class="col-md-6">
          <div class="small fw-semibold text-muted mb-1">After (Completion Photo)</div>
          ${afterImgs.length ? `<img src="${escapeHtml(afterImgs[0].image_url)}" class="img-fluid rounded border" style="max-height:220px;width:100%;object-fit:cover;" alt="After" />` : '<div class="p-3 bg-light border rounded small text-muted">Not uploaded yet</div>'}
        </div>
      `;

      document.getElementById('wdUpdateLink').href = `/worker/update-status.html?id=${w.id}`;
      document.getElementById('wdUploadLink').href = `/worker/upload-photo.html?id=${w.id}`;
      detailContainer.classList.remove('d-none');
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  try {
    const res = await apiFetch('/api/worker/complaints');
    const list = res.complaints || [];
    selector.innerHTML =
      '<option value="">-- Select Assigned Work --</option>' +
      list.map((c) => `<option value="${c.id}">${escapeHtml(c.complaint_code)} - ${escapeHtml(c.title)} (${escapeHtml(c.status)})</option>`).join('');

    const params = new URLSearchParams(window.location.search);
    const initialId = params.get('id') || (list[0] ? String(list[0].id) : '');
    if (initialId) {
      selector.value = initialId;
      await loadWorkDetail(initialId);
    }

    selector.addEventListener('change', () => loadWorkDetail(selector.value));
  } catch (err) {
    showToast(err.message, 'danger');
  }
});
