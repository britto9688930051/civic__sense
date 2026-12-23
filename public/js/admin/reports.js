document.addEventListener('DOMContentLoaded', async () => {
  const user = await initDashboardShell('admin', 'reports', 'Reports & Analytics');
  if (!user) return;

  let reportData = null;

  try {
    reportData = await apiFetch('/api/admin/reports');
    const m = reportData.metrics || {};

    document.getElementById('metricAvgHours').textContent = `${m.avgResolutionHours || 0} hrs`;
    document.getElementById('metricResolvedTotal').textContent = m.resolvedTotal ?? 0;
    document.getElementById('metricAvgRating').textContent = `${m.avgRating || 0} / 5`;
    document.getElementById('metricFeedbackCount').textContent = m.feedbackCount ?? 0;

    if (window.Chart) {
      new Chart(document.getElementById('monthlyTrendChart'), {
        type: 'line',
        data: {
          labels: (reportData.monthlyTrend || []).map((r) => r.month_label),
          datasets: [
            {
              label: 'Submitted',
              data: (reportData.monthlyTrend || []).map((r) => Number(r.submitted)),
              borderColor: '#166534',
              backgroundColor: 'rgba(22, 101, 52, 0.15)',
              fill: true,
              tension: 0.3,
            },
            {
              label: 'Completed',
              data: (reportData.monthlyTrend || []).map((r) => Number(r.completed)),
              borderColor: '#22c55e',
              backgroundColor: 'rgba(34, 197, 94, 0.15)',
              fill: true,
              tension: 0.3,
            },
          ],
        },
        options: {
          responsive: true,
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });

      new Chart(document.getElementById('categoryReportChart'), {
        type: 'bar',
        data: {
          labels: (reportData.byCategory || []).map((c) => c.category),
          datasets: [
            {
              label: 'Total',
              data: (reportData.byCategory || []).map((c) => Number(c.total)),
              backgroundColor: '#15803d',
            },
            {
              label: 'Resolved / Closed',
              data: (reportData.byCategory || []).map((c) => Number(c.resolved_count)),
              backgroundColor: '#86efac',
            },
          ],
        },
        options: {
          responsive: true,
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });
    }

    const perfBody = document.getElementById('workerPerfBody');
    const perfRows = reportData.workerPerformance || [];
    perfBody.innerHTML = perfRows.length
      ? perfRows
          .map(
            (w) => `
          <tr>
            <td class="fw-bold text-success">${escapeHtml(w.worker_code)}</td>
            <td>${escapeHtml(w.full_name)}</td>
            <td>${escapeHtml(w.department_name || 'General')}</td>
            <td>${w.total_assigned ?? 0}</td>
            <td class="text-success fw-bold">${w.completed_count ?? 0}</td>
            <td>${w.pending_count ?? 0}</td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="6" class="text-center py-4 text-muted">No worker performance data yet.</td></tr>';
  } catch (err) {
    showToast(err.message, 'danger');
  }

  const exportBtn = document.getElementById('exportCsvBtn');
  if (exportBtn) {
    exportBtn.addEventListener('click', async () => {
      try {
        const res = await apiFetch('/api/admin/complaints');
        const rows = res.complaints || [];
        const header = ['Complaint ID', 'Title', 'Category', 'Location', 'Priority', 'Status', 'Citizen', 'Worker', 'Created At'];
        const csvLines = [
          header.join(','),
          ...rows.map((r) =>
            [
              r.complaint_code,
              r.title,
              r.category,
              r.location_text,
              r.priority,
              r.status,
              r.citizen_name,
              r.worker_name || 'Unassigned',
              r.created_at,
            ]
              .map((val) => `"${String(val ?? '').replace(/"/g, '""')}"`)
              .join(',')
          ),
        ];
        const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `civicsense-complaints-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  }
});
