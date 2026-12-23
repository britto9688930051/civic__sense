document.addEventListener('DOMContentLoaded', async () => {
  const page = document.body.dataset.publicPage;

  // Load live public stats on home / about / contact
  if (page === 'home' || page === 'about' || page === 'contact') {
    try {
      const res = await apiFetch('/api/public/stats');
      const st = res.stats || {};

      const elTotal = document.getElementById('pubTotalComplaints');
      const elResolved = document.getElementById('pubResolvedComplaints');
      const elRepairs = document.getElementById('pubActiveRepairs');
      const elWorkers = document.getElementById('pubActiveWorkers');

      if (elTotal) elTotal.textContent = st.total_complaints ?? 0;
      if (elResolved) elResolved.textContent = st.resolved_complaints ?? 0;
      if (elRepairs) elRepairs.textContent = st.active_repairs ?? 0;
      if (elWorkers) elWorkers.textContent = st.active_workers ?? 0;

      const deptContainer = document.getElementById('pubDepartmentsList');
      if (deptContainer) {
        const depts = res.departments || [];
        deptContainer.innerHTML = depts
          .map(
            (d) => `
          <div class="col-md-6 col-lg-4">
            <div class="cs-card p-3 h-100">
              <span class="badge bg-success-subtle text-success mb-2">${escapeHtml(d.code)}</span>
              <h6 class="fw-bold mb-1">${escapeHtml(d.name)}</h6>
              <p class="small text-muted mb-2">${escapeHtml(d.description || '')}</p>
              <div class="small fw-semibold text-success"><i class="bi bi-telephone me-1"></i>${escapeHtml(d.contact_phone || '1800-425-0100')}</div>
            </div>
          </div>`
          )
          .join('');
      }
    } catch (_err) {
      // Keep graceful defaults if DB is not seeded yet
    }
  }

  // Home quick track redirect
  const homeTrackForm = document.getElementById('homeQuickTrackForm');
  if (homeTrackForm) {
    homeTrackForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = document.getElementById('homeTrackInput').value.trim();
      if (code) {
        window.location.href = `/track.html?code=${encodeURIComponent(code)}`;
      }
    });
  }

  // Report page session check
  if (page === 'report') {
    const authCta = document.getElementById('reportSessionBox');
    if (authCta) {
      try {
        const me = await apiFetch('/api/auth/me');
        if (me.user?.role === 'citizen') {
          authCta.innerHTML = `
            <div class="alert alert-success d-flex flex-wrap justify-content-between align-items-center gap-2">
              <div>
                <strong>Signed in as ${escapeHtml(me.user.full_name)}</strong> &mdash; Ready to submit your issue with photo and GPS.
              </div>
              <a href="/citizen/report.html" class="btn btn-cs-primary">Open Complaint Form</a>
            </div>`;
        }
      } catch (_err) {
        // Not logged in; default guest CTA remains visible
      }
    }
  }

  // Public Track Complaint page
  const pubTrackForm = document.getElementById('pubTrackForm');
  if (pubTrackForm) {
    const codeInput = document.getElementById('pubTrackCode');
    const alertEl = document.getElementById('pubTrackAlert');
    const resultCard = document.getElementById('pubTrackResult');

    async function trackCode(code) {
      alertEl.className = 'alert d-none';
      resultCard.classList.add('d-none');
      if (!code) return;

      try {
        const res = await apiFetch(`/api/public/track/${encodeURIComponent(code)}`);
        const c = res.complaint;
        document.getElementById('pubTrCode').textContent = c.complaint_code;
        document.getElementById('pubTrTitle').textContent = c.title;
        document.getElementById('pubTrBadge').innerHTML = statusBadge(c.status);
        document.getElementById('pubTrStepper').innerHTML = renderStepper(c.status);
        document.getElementById('pubTrMeta').innerHTML = `
          <div class="row g-2 small">
            <div class="col-md-4"><strong>Category:</strong> ${escapeHtml(c.category)}</div>
            <div class="col-md-4"><strong>Department:</strong> ${escapeHtml(c.department_name || 'General')}</div>
            <div class="col-md-4"><strong>Location:</strong> ${escapeHtml(c.location_text)} ${c.ward_number ? `(${escapeHtml(c.ward_number)})` : ''}</div>
            <div class="col-md-4"><strong>Assigned Worker:</strong> ${c.assigned_worker_name ? `${escapeHtml(c.assigned_worker_name)} (${escapeHtml(c.worker_code)})` : 'Pending assignment'}</div>
            <div class="col-md-4"><strong>Submitted:</strong> ${formatDateTime(c.created_at)}</div>
            <div class="col-md-4"><strong>Last Updated:</strong> ${formatDateTime(c.updated_at)}</div>
          </div>
          <p class="mt-2 mb-0 small text-muted">${escapeHtml(c.description)}</p>
        `;

        const beforeImgs = (res.images || []).filter((i) => i.image_type === 'before');
        const afterImgs = (res.images || []).filter((i) => i.image_type === 'after');
        document.getElementById('pubTrPhotos').innerHTML = `
          <div class="col-md-6">
            <div class="small fw-semibold text-muted mb-1">Before Photo</div>
            ${beforeImgs.length ? `<img src="${escapeHtml(beforeImgs[0].image_url)}" class="img-fluid rounded border" style="max-height:200px;width:100%;object-fit:cover;" alt="Before" />` : '<div class="p-3 bg-light border rounded small text-muted">No photo uploaded</div>'}
          </div>
          <div class="col-md-6">
            <div class="small fw-semibold text-muted mb-1">After Completion Photo</div>
            ${afterImgs.length ? `<img src="${escapeHtml(afterImgs[0].image_url)}" class="img-fluid rounded border" style="max-height:200px;width:100%;object-fit:cover;" alt="After" />` : '<div class="p-3 bg-light border rounded small text-muted">Awaiting resolution photo</div>'}
          </div>
        `;

        document.getElementById('pubTrHistory').innerHTML = (res.history || [])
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

        resultCard.classList.remove('d-none');
      } catch (err) {
        alertEl.className = 'alert alert-danger';
        alertEl.textContent = err.message;
      }
    }

    pubTrackForm.addEventListener('submit', (e) => {
      e.preventDefault();
      trackCode(codeInput.value.trim());
    });

    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('code');
    if (codeParam) {
      codeInput.value = codeParam;
      trackCode(codeParam);
    }
  }

  // Contact form feedback
  const contactForm = document.getElementById('contactMessageForm');
  if (contactForm) {
    contactForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const alertEl = document.getElementById('contactAlert');
      alertEl.className = 'alert alert-success';
      alertEl.textContent = 'Thank you for contacting the Panchayat Office. Our grievance desk will respond within 1 working day.';
      contactForm.reset();
    });
  }
});
