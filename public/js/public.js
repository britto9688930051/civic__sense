function renderPublicHeader(activeKey) {
  const host = document.getElementById('csPublicHeader');
  if (!host) return;

  const links = [
    { key: 'home', label: 'Home', href: '/index.html' },
    { key: 'about', label: 'About Us', href: '/about.html' },
    { key: 'report', label: 'Report Issue', href: '/report.html' },
    { key: 'track', label: 'Track Complaint', href: '/track.html' },
    { key: 'awareness', label: 'Awareness', href: '/awareness.html' },
    { key: 'contact', label: 'Contact Us', href: '/contact.html' },
  ];

  host.innerHTML = `
    <div class="gov-top-strip">
      <div class="container d-flex flex-wrap justify-content-between align-items-center gap-2">
        <span><i class="bi bi-building-check me-1"></i> Gram Panchayat Civic Governance Portal &bull; Transparent Public Grievance Redressal</span>
        <span><i class="bi bi-telephone me-1"></i> Citizen Helpline: 1800-425-0100</span>
      </div>
    </div>
    <nav class="navbar navbar-expand-lg cs-navbar sticky-top">
      <div class="container">
        <a class="navbar-brand d-flex align-items-center gap-2" href="/index.html">
          <span class="cs-brand-badge"><i class="bi bi-shield-check"></i></span>
          <div>
            <div class="fw-extrabold text-success lh-sm" style="font-size:1.15rem;">CivicSense</div>
            <div class="text-muted" style="font-size:0.72rem;font-weight:600;">Smart Public Issue System</div>
          </div>
        </a>
        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#csNavbarMenu" aria-controls="csNavbarMenu" aria-expanded="false" aria-label="Toggle navigation">
          <span class="navbar-toggler-icon"></span>
        </button>
        <div class="collapse navbar-collapse" id="csNavbarMenu">
          <ul class="navbar-nav ms-auto align-items-lg-center gap-lg-1">
            ${links
              .map(
                (l) => `
              <li class="nav-item">
                <a class="nav-link ${l.key === activeKey ? 'active' : ''}" href="${l.href}">${escapeHtml(l.label)}</a>
              </li>`
              )
              .join('')}
            <li class="nav-item ms-lg-2 mt-2 mt-lg-0">
              <a class="btn btn-cs-primary btn-sm px-3 py-2" href="/login.html">
                <i class="bi bi-box-arrow-in-right me-1"></i> Login / Register
              </a>
            </li>
          </ul>
        </div>
      </div>
    </nav>
  `;
}

function renderPublicFooter() {
  const host = document.getElementById('csPublicFooter');
  if (!host) return;

  host.innerHTML = `
    <footer class="cs-footer pt-5 pb-4 mt-5">
      <div class="container">
        <div class="row g-4">
          <div class="col-lg-4">
            <div class="d-flex align-items-center gap-2 mb-3">
              <span class="cs-brand-badge"><i class="bi bi-shield-check"></i></span>
              <h5 class="text-white fw-bold mb-0">CivicSense</h5>
            </div>
            <p class="small text-light opacity-75">
              Official smart public issue reporting and Panchayat grievance redressal platform empowering citizens and field workers to keep every ward clean, safe, and well-maintained.
            </p>
          </div>
          <div class="col-6 col-lg-2">
            <h6 class="text-white fw-bold mb-3">Quick Links</h6>
            <ul class="list-unstyled small d-grid gap-2">
              <li><a href="/index.html">Home</a></li>
              <li><a href="/about.html">About Us</a></li>
              <li><a href="/report.html">Report Issue</a></li>
              <li><a href="/track.html">Track Complaint</a></li>
            </ul>
          </div>
          <div class="col-6 col-lg-3">
            <h6 class="text-white fw-bold mb-3">Citizen Services</h6>
            <ul class="list-unstyled small d-grid gap-2">
              <li><a href="/awareness.html">Civic Awareness</a></li>
              <li><a href="/contact.html">Contact Panchayat</a></li>
              <li><a href="/login.html">Citizen / Admin / Worker Login</a></li>
              <li><a href="/register.html">Register Citizen Account</a></li>
            </ul>
          </div>
          <div class="col-lg-3">
            <h6 class="text-white fw-bold mb-3">Panchayat Office</h6>
            <p class="small mb-1"><i class="bi bi-geo-alt me-2 text-success"></i>Gram Panchayat Bhavan, Main Road</p>
            <p class="small mb-1"><i class="bi bi-envelope me-2 text-success"></i>support@civicsense.gov.in</p>
            <p class="small mb-0"><i class="bi bi-clock me-2 text-success"></i>Mon - Sat: 9:00 AM to 5:30 PM</p>
          </div>
        </div>
        <hr class="border-light opacity-25 my-4" />
        <div class="d-flex flex-wrap justify-content-between align-items-center small opacity-75">
          <span>&copy; ${new Date().getFullYear()} CivicSense &ndash; Smart Public Issue Reporting System.</span>
          <span>Digital Panchayat Initiative</span>
        </div>
      </div>
    </footer>
  `;
}

document.addEventListener('DOMContentLoaded', () => {
  const activeKey = document.body.dataset.publicPage || '';
  if (activeKey) {
    renderPublicHeader(activeKey);
    renderPublicFooter();
  }
});
