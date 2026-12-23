document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('citizen', 'report', 'Report New Complaint');
  if (!user) return;

  const form = document.getElementById('reportComplaintForm');
  const photoInput = document.getElementById('compPhoto');
  const photoPreview = document.getElementById('photoPreview');
  const gpsBtn = document.getElementById('captureGpsBtn');
  const gpsDisplay = document.getElementById('gpsDisplay');
  const latInput = document.getElementById('compLat');
  const lngInput = document.getElementById('compLng');
  const aiBtn = document.getElementById('aiDetectBtn');
  const alertEl = document.getElementById('reportAlert');

  if (user.ward_number) {
    document.getElementById('compWard').value = user.ward_number;
  }

  photoInput.addEventListener('change', () => {
    const file = photoInput.files?.[0];
    if (!file) {
      photoPreview.classList.add('d-none');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      photoPreview.src = e.target.result;
      photoPreview.classList.remove('d-none');
    };
    reader.readAsDataURL(file);
  });

  gpsBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser.', 'warning');
      return;
    }
    gpsBtn.disabled = true;
    gpsBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Detecting...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        latInput.value = lat;
        lngInput.value = lng;
        gpsDisplay.value = `${lat}, ${lng}`;
        gpsBtn.disabled = false;
        gpsBtn.innerHTML = '<i class="bi bi-geo-alt-fill me-1"></i>GPS Captured';
        showToast('GPS coordinates captured!');
      },
      (err) => {
        gpsBtn.disabled = false;
        gpsBtn.innerHTML = '<i class="bi bi-geo-alt me-1"></i>Get GPS Location';
        showToast(`Could not get location: ${err.message}`, 'warning');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

  aiBtn.addEventListener('click', async () => {
    const title = document.getElementById('compTitle').value.trim();
    const description = document.getElementById('compDescription').value.trim();
    if (!title && !description) {
      showToast('Enter a title or description first to auto-detect category.', 'warning');
      return;
    }
    try {
      aiBtn.disabled = true;
      const res = await apiFetch('/api/public/ai/detect-category', {
        method: 'POST',
        body: { title, description },
      });
      document.getElementById('compCategory').value = res.category;
      showToast(`Detected category: ${res.category}`);
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      aiBtn.disabled = false;
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertEl.className = 'alert d-none';

    const fd = new FormData();
    fd.append('title', document.getElementById('compTitle').value.trim());
    fd.append('category', document.getElementById('compCategory').value);
    fd.append('description', document.getElementById('compDescription').value.trim());
    fd.append('location_text', document.getElementById('compLocation').value.trim());
    fd.append('ward_number', document.getElementById('compWard').value.trim());
    if (latInput.value) fd.append('latitude', latInput.value);
    if (lngInput.value) fd.append('longitude', lngInput.value);
    if (photoInput.files?.[0]) fd.append('photo', photoInput.files[0]);

    try {
      const res = await apiFetch('/api/citizen/complaints', {
        method: 'POST',
        body: fd,
      });
      alertEl.className = 'alert alert-success';
      alertEl.innerHTML = `
        <strong>${escapeHtml(res.message)}</strong>
        <div class="mt-2">
          <a href="/citizen/track.html?code=${encodeURIComponent(res.complaint.complaint_code)}" class="btn btn-sm btn-success me-2">Track Complaint</a>
          <a href="/citizen/complaints.html" class="btn btn-sm btn-outline-success">View My Complaints</a>
        </div>
      `;
      form.reset();
      photoPreview.classList.add('d-none');
      gpsDisplay.value = '';
      latInput.value = '';
      lngInput.value = '';
    } catch (err) {
      alertEl.className = 'alert alert-danger';
      alertEl.textContent = err.message;
    }
  });
});
