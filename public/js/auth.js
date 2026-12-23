document.addEventListener('DOMContentLoaded', () => {
  const roleButtons = document.querySelectorAll('[data-role-tab]');
  const panels = document.querySelectorAll('[data-role-panel]');

  function activateRole(role) {
    roleButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.roleTab === role);
    });
    panels.forEach((panel) => {
      panel.classList.toggle('d-none', panel.dataset.rolePanel !== role);
    });
  }

  roleButtons.forEach((btn) => {
    btn.addEventListener('click', () => activateRole(btn.dataset.roleTab));
  });

  const params = new URLSearchParams(window.location.search);
  const initialRole = params.get('role');
  if (initialRole && ['citizen', 'admin', 'worker'].includes(initialRole)) {
    activateRole(initialRole);
  }

  // Citizen Login Form
  const citizenForm = document.getElementById('citizenLoginForm');
  if (citizenForm) {
    citizenForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertEl = document.getElementById('loginAlert');
      alertEl.className = 'alert d-none';
      const mobile = document.getElementById('citizenMobile').value.trim();
      const password = document.getElementById('citizenPassword').value;
      if (!/^[0-9]{10}$/.test(mobile)) {
        alertEl.className = 'alert alert-danger';
        alertEl.textContent = 'Mobile number must be exactly 10 digits.';
        return;
      }
      if (!/^[0-9]{5}$/.test(password)) {
        alertEl.className = 'alert alert-danger';
        alertEl.textContent = 'Citizen password must be exactly 5 numeric digits (0-9).';
        return;
      }
      try {
        const res = await apiFetch('/api/auth/citizen/login', {
          method: 'POST',
          body: {
            mobile_number: mobile,
            password,
          },
        });
        window.location.href = res.redirectUrl || '/citizen/dashboard.html';
      } catch (err) {
        alertEl.className = 'alert alert-danger';
        alertEl.textContent = err.message;
      }
    });
  }

  // Admin Login Form
  const adminForm = document.getElementById('adminLoginForm');
  if (adminForm) {
    adminForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertEl = document.getElementById('loginAlert');
      alertEl.className = 'alert d-none';
      try {
        const res = await apiFetch('/api/auth/admin/login', {
          method: 'POST',
          body: {
            username: document.getElementById('adminUsername').value.trim(),
            password: document.getElementById('adminPassword').value,
          },
        });
        window.location.href = res.redirectUrl || '/admin/dashboard.html';
      } catch (err) {
        alertEl.className = 'alert alert-danger';
        alertEl.textContent = err.message;
      }
    });
  }

  // Worker Login Form
  const workerForm = document.getElementById('workerLoginForm');
  if (workerForm) {
    workerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertEl = document.getElementById('loginAlert');
      alertEl.className = 'alert d-none';
      try {
        const res = await apiFetch('/api/auth/worker/login', {
          method: 'POST',
          body: {
            worker_code: document.getElementById('workerCode').value.trim(),
            password: document.getElementById('workerPassword').value,
          },
        });
        window.location.href = res.redirectUrl || '/worker/dashboard.html';
      } catch (err) {
        alertEl.className = 'alert alert-danger';
        alertEl.textContent = err.message;
      }
    });
  }

  // Citizen Registration Form
  const registerForm = document.getElementById('citizenRegisterForm');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertEl = document.getElementById('registerAlert');
      alertEl.className = 'alert d-none';

      const mobile = document.getElementById('regMobile').value.trim();
      const password = document.getElementById('regPassword').value;
      const confirm = document.getElementById('regConfirmPassword').value;
      if (!/^[0-9]{10}$/.test(mobile)) {
        alertEl.className = 'alert alert-danger';
        alertEl.textContent = 'Mobile number must be exactly 10 digits.';
        return;
      }
      if (!/^[0-9]{5}$/.test(password)) {
        alertEl.className = 'alert alert-danger';
        alertEl.textContent = 'Password must consist of exactly 5 numeric digits (0-9).';
        return;
      }
      if (password !== confirm) {
        alertEl.className = 'alert alert-danger';
        alertEl.textContent = 'Passwords do not match.';
        return;
      }

      try {
        const res = await apiFetch('/api/auth/citizen/register', {
          method: 'POST',
          body: {
            full_name: document.getElementById('regFullName').value.trim(),
            mobile_number: mobile,
            email: document.getElementById('regEmail').value.trim(),
            ward_number: document.getElementById('regWard').value.trim(),
            address: document.getElementById('regAddress').value.trim(),
            password,
          },
        });
        window.location.href = res.redirectUrl || '/citizen/dashboard.html';
      } catch (err) {
        alertEl.className = 'alert alert-danger';
        alertEl.textContent = err.message;
      }
    });
  }

  // Forgot Password Step 1 & Step 2
  const requestCodeForm = document.getElementById('forgotStep1Form');
  const resetPasswordForm = document.getElementById('forgotStep2Form');
  if (requestCodeForm && resetPasswordForm) {
    requestCodeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertEl = document.getElementById('forgotAlert');
      alertEl.className = 'alert d-none';
      const mobile = document.getElementById('forgotMobile').value.trim();
      if (!/^[0-9]{10}$/.test(mobile)) {
        alertEl.className = 'alert alert-danger';
        alertEl.textContent = 'Mobile number must be exactly 10 digits.';
        return;
      }

      try {
        const res = await apiFetch('/api/auth/citizen/forgot-password', {
          method: 'POST',
          body: { mobile_number: mobile },
        });
        alertEl.className = 'alert alert-success';
        alertEl.textContent = res.demoResetCode
          ? `${res.message} Verification Code: ${res.demoResetCode}`
          : res.message;
        document.getElementById('resetMobileHidden').value = mobile;
        resetPasswordForm.classList.remove('d-none');
      } catch (err) {
        alertEl.className = 'alert alert-danger';
        alertEl.textContent = err.message;
      }
    });

    resetPasswordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertEl = document.getElementById('forgotAlert');
      alertEl.className = 'alert d-none';
      const newPassword = document.getElementById('resetNewPassword').value;
      if (!/^[0-9]{5}$/.test(newPassword)) {
        alertEl.className = 'alert alert-danger';
        alertEl.textContent = 'New password must consist of exactly 5 numeric digits (0-9).';
        return;
      }

      try {
        const res = await apiFetch('/api/auth/citizen/reset-password', {
          method: 'POST',
          body: {
            mobile_number: document.getElementById('resetMobileHidden').value.trim(),
            reset_code: document.getElementById('resetCode').value.trim(),
            new_password: newPassword,
          },
        });
        alertEl.className = 'alert alert-success';
        alertEl.innerHTML = `${escapeHtml(res.message)} <a href="/login.html" class="fw-bold text-success">Go to Login</a>`;
        resetPasswordForm.reset();
      } catch (err) {
        alertEl.className = 'alert alert-danger';
        alertEl.textContent = err.message;
      }
    });
  }
});
