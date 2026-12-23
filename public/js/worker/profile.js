document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('worker', 'profile', 'Worker Profile');
  if (!user) return;

  try {
    const res = await apiFetch('/api/worker/profile');
    const p = res.profile;
    document.getElementById('wrkCode').value = p.worker_code || '';
    document.getElementById('wrkName').value = p.full_name || '';
    document.getElementById('wrkDept').value = p.department_name || 'General';
    document.getElementById('wrkPhone').value = p.phone || '';
    document.getElementById('wrkEmail').value = p.email || '';
    document.getElementById('wrkAvailability').value = p.availability_status || 'Available';
  } catch (err) {
    showToast(err.message, 'danger');
  }

  document.getElementById('wrkProfileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/worker/profile', {
        method: 'PUT',
        body: {
          phone: document.getElementById('wrkPhone').value.trim(),
          email: document.getElementById('wrkEmail').value.trim(),
          availability_status: document.getElementById('wrkAvailability').value,
        },
      });
      showToast(res.message);
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  document.getElementById('wrkPasswordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/worker/password', {
        method: 'PUT',
        body: {
          current_password: document.getElementById('wrkCurPass').value,
          new_password: document.getElementById('wrkNewPass').value,
        },
      });
      showToast(res.message);
      e.target.reset();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });
});
