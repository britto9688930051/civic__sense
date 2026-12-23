const SIDEBAR_MENUS = {
  admin: [
    { label: 'Dashboard', icon: 'bi-speedometer2', href: '/admin/dashboard.html', key: 'dashboard' },
    { label: 'All Complaints', icon: 'bi-journal-text', href: '/admin/complaints.html', key: 'complaints' },
    { label: 'Pending Complaints', icon: 'bi-hourglass-split', href: '/admin/pending.html', key: 'pending' },
    { label: 'Verified Complaints', icon: 'bi-patch-check', href: '/admin/verified.html', key: 'verified' },
    { label: 'Assign Workers', icon: 'bi-person-workspace', href: '/admin/assign-workers.html', key: 'assign-workers' },
    { label: 'Manage Workers', icon: 'bi-people', href: '/admin/manage-workers.html', key: 'manage-workers' },
    { label: 'Completed Complaints', icon: 'bi-check2-all', href: '/admin/completed.html', key: 'completed' },
    { label: 'Manage Citizens', icon: 'bi-person-lines-fill', href: '/admin/manage-citizens.html', key: 'manage-citizens' },
    { label: 'Reports & Analytics', icon: 'bi-bar-chart-line', href: '/admin/reports.html', key: 'reports' },
  ],
  citizen: [
    { label: 'Dashboard', icon: 'bi-house-door', href: '/citizen/dashboard.html', key: 'dashboard' },
    { label: 'Report New Complaint', icon: 'bi-plus-circle', href: '/citizen/report.html', key: 'report' },
    { label: 'My Complaints', icon: 'bi-card-checklist', href: '/citizen/complaints.html', key: 'complaints' },
    { label: 'Track Complaint', icon: 'bi-geo-alt', href: '/citizen/track.html', key: 'track' },
    { label: 'Notifications', icon: 'bi-bell', href: '/citizen/notifications.html', key: 'notifications' },
    { label: 'Profile', icon: 'bi-person-circle', href: '/citizen/profile.html', key: 'profile' },
  ],
  worker: [
    { label: 'Dashboard', icon: 'bi-speedometer2', href: '/worker/dashboard.html', key: 'dashboard' },
    { label: 'Assigned Complaints', icon: 'bi-clipboard-check', href: '/worker/assigned.html', key: 'assigned' },
    { label: 'Work Details', icon: 'bi-info-square', href: '/worker/work-details.html', key: 'work-details' },
    { label: 'Update Work Status', icon: 'bi-arrow-repeat', href: '/worker/update-status.html', key: 'update-status' },
    { label: 'Upload After Photo', icon: 'bi-camera', href: '/worker/upload-photo.html', key: 'upload-photo' },
    { label: 'Completed Works', icon: 'bi-check2-circle', href: '/worker/completed.html', key: 'completed' },
    { label: 'Profile', icon: 'bi-person-badge', href: '/worker/profile.html', key: 'profile' },
  ],
};

const ROLE_LABELS = {
  admin: 'Panchayat Admin Portal',
  citizen: 'Citizen Services Portal',
  worker: 'Field Worker Portal',
};

async function initDashboardShell(expectedRole, activeKey, pageTitle) {
  let currentUser = null;
  try {
    const res = await apiFetch('/api/auth/me');
    currentUser = res.user;
  } catch (_err) {
    window.location.href = '/login.html';
    return null;
  }

  if (!currentUser || currentUser.role !== expectedRole) {
    const fallback = {
      admin: '/admin/dashboard.html',
      citizen: '/citizen/dashboard.html',
      worker: '/worker/dashboard.html',
    };
    window.location.href = fallback[currentUser?.role] || '/login.html';
    return null;
  }

  const sidebarEl = document.getElementById('csSidebar');
  const topbarEl = document.getElementById('csTopbar');
  const backdropEl = document.getElementById('csSidebarBackdrop');

  if (sidebarEl) {
    const menuItems = SIDEBAR_MENUS[expectedRole] || [];
    sidebarEl.innerHTML = `
      <div class="cs-sidebar-brand">
        <a href="/index.html" class="d-flex align-items-center gap-2 text-decoration-none text-white">
          <div class="cs-brand-badge" style="width:36px;height:36px;font-size:1.05rem;">
            <i class="bi bi-shield-check"></i>
          </div>
          <div>
            <div class="fw-bold lh-sm">CivicSense</div>
            <small class="text-success-emphasis" style="color:#a7f3d0 !important;font-size:0.72rem;">${escapeHtml(ROLE_LABELS[expectedRole])}</small>
          </div>
        </a>
      </div>
      <nav class="cs-sidebar-nav">
        ${menuItems
          .map(
            (item) => `
          <a href="${item.href}" class="cs-sidebar-link ${item.key === activeKey ? 'active' : ''}">
            <i class="bi ${item.icon}"></i>
            <span>${escapeHtml(item.label)}</span>
          </a>`
          )
          .join('')}
        <hr class="border-light opacity-25 my-3" />
        <button type="button" id="csLogoutBtn" class="cs-sidebar-link text-warning">
          <i class="bi bi-box-arrow-right"></i>
          <span>Logout</span>
        </button>
      </nav>
    `;

    const logoutBtn = document.getElementById('csLogoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        try {
          await apiFetch('/api/auth/logout', { method: 'POST' });
        } catch (_e) {
          // ignore
        }
        window.location.href = '/login.html';
      });
    }
  }

  if (topbarEl) {
    topbarEl.innerHTML = `
      <div class="d-flex align-items-center gap-2">
        <button class="btn btn-outline-success btn-sm d-lg-none" id="csSidebarToggle" type="button" aria-label="Toggle Menu">
          <i class="bi bi-list fs-5"></i>
        </button>
        <div>
          <h5 class="mb-0 fw-bold text-success">${escapeHtml(pageTitle)}</h5>
        </div>
      </div>
      <div class="d-flex align-items-center gap-3">
        <a href="/index.html" class="btn btn-sm btn-outline-secondary d-none d-md-inline-flex align-items-center gap-1">
          <i class="bi bi-globe"></i> Public Site
        </a>
        <div class="text-end">
          <div class="fw-bold small lh-sm">${escapeHtml(currentUser.full_name)}</div>
          <small class="text-muted">${escapeHtml(currentUser.identifier)} (${escapeHtml(currentUser.role.toUpperCase())})</small>
        </div>
      </div>
    `;

    const toggleBtn = document.getElementById('csSidebarToggle');
    if (toggleBtn && sidebarEl && backdropEl) {
      toggleBtn.addEventListener('click', () => {
        sidebarEl.classList.toggle('open');
        backdropEl.classList.toggle('open');
      });
      backdropEl.addEventListener('click', () => {
        sidebarEl.classList.remove('open');
        backdropEl.classList.remove('open');
      });
    }
  }

  return currentUser;
}
