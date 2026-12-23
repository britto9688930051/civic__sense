document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('worker', 'upload-photo', 'Upload After Photo');
  if (!user) return;

  const selectEl = document.getElementById('upComplaintSelect');
  const photoInput = document.getElementById('afterPhotoInput');
  const previewEl = document.getElementById('afterPhotoPreview');
  const form = document.getElementById('uploadAfterForm');

  try {
    const res = await apiFetch('/api/worker/complaints');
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

  photoInput.addEventListener('change', () => {
    const file = photoInput.files?.[0];
    if (!file) {
      previewEl.classList.add('d-none');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      previewEl.src = e.target.result;
      previewEl.classList.remove('d-none');
    };
    reader.readAsDataURL(file);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = selectEl.value;
    if (!id || !photoInput.files?.[0]) {
      showToast('Select a complaint and choose an after-completion photo.', 'warning');
      return;
    }

    const fd = new FormData();
    fd.append('photo', photoInput.files[0]);
    fd.append('caption', document.getElementById('afterCaption').value.trim());

    try {
      const res = await apiFetch(`/api/worker/complaints/${id}/after-photo`, {
        method: 'POST',
        body: fd,
      });
      showToast(res.message);
      form.reset();
      previewEl.classList.add('d-none');
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });
});
