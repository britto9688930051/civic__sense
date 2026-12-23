document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('admin', 'manage-citizens', 'Manage Citizens');
  if (!user) return;

  const tbody = document.getElementById('citizensTableBody');
  const searchInput = document.getElementById('citizenSearch');
  let citizens = [];

  function renderTable() {
    const q = (searchInput.value || '').trim().toLowerCase();
    const filtered = citizens.filter(
      (c) =>
        !q ||
        c.full_name.toLowerCase().includes(q) ||
        c.mobile_number.includes(q) ||
        (c.ward_number || '').toLowerCase().includes(q)
    );

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">No citizens found.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (c) => `
      <tr>
        <td class="fw-semibold">${escapeHtml(c.full_name)}</td>
        <td>${escapeHtml(c.mobile_number)}</td>
        <td>${escapeHtml(c.email || '—')}</td>
        <td>
          <div>${escapeHtml(c.ward_number || '—')}</div>
          <small class="text-muted">${escapeHtml(c.address || '')}</small>
        </td>
        <td>${c.total_complaints ?? 0} total (${c.resolved_complaints ?? 0} resolved)</td>
        <td><span class="badge ${c.is_active ? 'bg-success' : 'bg-secondary'}">${c.is_active ? 'Active' : 'Disabled'}</span></td>
        <td>
          <button class="btn btn-sm btn-outline-${c.is_active ? 'danger' : 'success'} js-toggle-citizen" data-id="${c.id}">
            ${c.is_active ? 'Deactivate' : 'Activate'}
          </button>
        </td>
      </tr>
    `
      )
      .join('');

    tbody.querySelectorAll('.js-toggle-citizen').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await apiFetch(`/api/admin/citizens/${btn.dataset.id}/toggle`, { method: 'PATCH' });
          showToast(res.message);
          await loadCitizens();
        } catch (err) {
          showToast(err.message, 'danger');
        }
      });
    });
  }

  async function loadCitizens() {
    try {
      const res = await apiFetch('/api/admin/citizens');
      citizens = res.citizens || [];
      renderTable();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  searchInput.addEventListener('input', renderTable);
  await loadCitizens();
});
