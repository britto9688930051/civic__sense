document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('citizen', 'track', 'Track Complaint');
  if (!user) return;

  const form = document.getElementById('citTrackForm');
  const codeInput = document.getElementById('citTrackCode');
  const resultBox = document.getElementById('citTrackResult');
  const alertEl = document.getElementById('citTrackAlert');

  async function runTrack(code) {
    alertEl.className = 'alert d-none';
    resultBox.classList.add('d-none');
    if (!code) return;

    try {
      const res = await apiFetch(`/api/citizen/track/${encodeURIComponent(code)}`);
      const c = res.complaint;

      document.getElementById('trCode').textContent = c.complaint_code;
      document.getElementById('trTitle').textContent = c.title;
      document.getElementById('trBadge').innerHTML = statusBadge(c.status);
      document.getElementById('trStepper').innerHTML = renderStepper(c.status);
      document.getElementById('trMeta').innerHTML = `
        <div class="row g-2 small">
          <div class="col-md-4"><strong>Category:</strong> ${escapeHtml(c.category)}</div>
          <div class="col-md-4"><strong>Location:</strong> ${escapeHtml(c.location_text)}</div>
          <div class="col-md-4"><strong>Submitted:</strong> ${formatDateTime(c.created_at)}</div>
        </div>
        <p class="mt-2 mb-0 small text-muted">${escapeHtml(c.description)}</p>
      `;

      document.getElementById('trHistory').innerHTML = (res.history || [])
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

      resultBox.classList.remove('d-none');
    } catch (err) {
      alertEl.className = 'alert alert-danger';
      alertEl.textContent = err.message;
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    runTrack(codeInput.value.trim());
  });

  const params = new URLSearchParams(window.location.search);
  const prefill = params.get('code');
  if (prefill) {
    codeInput.value = prefill;
    runTrack(prefill);
  }
});
