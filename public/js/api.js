const WORKFLOW_STATUSES = [
  'Submitted',
  'Under Verification',
  'Verified',
  'Worker Assigned',
  'In Progress',
  'Resolved',
  'Closed',
];

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusBadge(status) {
  const slug = String(status || 'Submitted').toLowerCase().replace(/\s+/g, '-');
  return `<span class="status-pill status-${escapeHtml(slug)}">${escapeHtml(status)}</span>`;
}

function priorityBadge(priority) {
  const map = {
    Low: 'bg-secondary-subtle text-secondary-emphasis',
    Medium: 'bg-info-subtle text-info-emphasis',
    High: 'bg-warning-subtle text-warning-emphasis',
    Urgent: 'bg-danger-subtle text-danger-emphasis',
  };
  const cls = map[priority] || 'bg-secondary-subtle text-secondary-emphasis';
  return `<span class="badge rounded-pill ${cls} px-2 py-1">${escapeHtml(priority || 'Medium')}</span>`;
}

function renderStepper(currentStatus) {
  const currentIdx = WORKFLOW_STATUSES.indexOf(currentStatus);
  return `
    <div class="cs-stepper mb-3">
      ${WORKFLOW_STATUSES.map((step, idx) => {
        const cls = idx < currentIdx ? 'done' : idx === currentIdx ? 'active' : '';
        const icon = idx < currentIdx ? 'bi-check-circle-fill' : idx === currentIdx ? 'bi-record-circle-fill' : 'bi-circle';
        return `
          <div class="cs-step ${cls}">
            <div class="mb-1"><i class="bi ${icon}"></i></div>
            <div>${escapeHtml(step)}</div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function showToast(message, type = 'success') {
  let container = document.getElementById('csToastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'csToastContainer';
    container.className = 'toast-container position-fixed top-0 end-0 p-3';
    container.style.zIndex = '1090';
    document.body.appendChild(container);
  }

  const bgClass =
    type === 'danger' || type === 'error'
      ? 'text-bg-danger'
      : type === 'warning'
        ? 'text-bg-warning'
        : 'text-bg-success';

  const el = document.createElement('div');
  el.className = `toast align-items-center ${bgClass} border-0 show mb-2`;
  el.setAttribute('role', 'alert');
  el.innerHTML = `
    <div class="d-flex">
      <div class="toast-body fw-semibold">${escapeHtml(message)}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" aria-label="Close"></button>
    </div>
  `;
  container.appendChild(el);
  el.querySelector('.btn-close').addEventListener('click', () => el.remove());
  setTimeout(() => el.remove(), 4500);
}

async function apiFetch(url, options = {}) {
  const config = {
    credentials: 'include',
    ...options,
  };

  if (config.body && !(config.body instanceof FormData) && typeof config.body === 'object') {
    config.headers = {
      'Content-Type': 'application/json',
      ...(config.headers || {}),
    };
    config.body = JSON.stringify(config.body);
  }

  const response = await fetch(url, config);
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const err = new Error(data?.message || `Request failed (${response.status})`);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}
