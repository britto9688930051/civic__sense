document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('citizen', 'profile', 'My Profile');
  if (!user) return;

  try {
    const res = await apiFetch('/api/citizen/profile');
    const p = res.profile;
    document.getElementById('profName').value = p.full_name || '';
    document.getElementById('profMobile').value = p.mobile_number || '';
    document.getElementById('profEmail').value = p.email || '';
    document.getElementById('profWard').value = p.ward_number || '';
    document.getElementById('profAddress').value = p.address || '';
  } catch (err) {
    showToast(err.message, 'danger');
  }

  document.getElementById('citProfileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/citizen/profile', {
        method: 'PUT',
        body: {
          full_name: document.getElementById('profName').value.trim(),
          email: document.getElementById('profEmail').value.trim(),
          ward_number: document.getElementById('profWard').value.trim(),
          address: document.getElementById('profAddress').value.trim(),
        },
      });
      showToast(res.message);
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  document.getElementById('citPasswordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const newPassword = document.getElementById('newPass').value;
    if (!/^[0-9]{5}$/.test(newPassword)) {
      showToast('New password must be exactly 5 numeric digits (0-9).', 'danger');
      return;
    }
    try {
      const res = await apiFetch('/api/citizen/password', {
        method: 'PUT',
        body: {
          current_password: document.getElementById('curPass').value,
          new_password: newPassword,
        },
      });
      showToast(res.message);
      e.target.reset();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });
});
