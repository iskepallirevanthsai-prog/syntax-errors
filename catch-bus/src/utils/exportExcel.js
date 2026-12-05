function escapeXmlHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Download an Excel-compatible .xls file of the Admin student/faculty commuter log sheet.
 * Opens cleanly in Microsoft Excel, LibreOffice Calc, and Google Sheets with zero extra packages.
 */
export function exportCommuterLogToExcel(rows = [], filenamePrefix = 'catch-bus-student-log') {
  const headers = [
    'ID / Roll Number',
    'Name',
    'Designation',
    'Department',
    'Bus Number',
    'Route',
    'Boarding Stop',
    'Pickup Time',
    'Annual Fee (INR)',
    'Paid Amount (INR)',
    'Pending Balance (INR)',
    'Credit / Refundable (INR)',
    'Fee Status',
    'Adjustment Note',
    'Joined Bus Date',
    'Stopped Bus Date',
    'Restart Bus Date',
    'Bus Service State',
    'Today Attendance',
    'Tomorrow Attendance',
    'Account Status',
  ];

  const headerRowHtml = headers
    .map(
      (h) =>
        `<th style="background:#0F172A;color:#FFFFFF;font-weight:bold;padding:8px;border:1px solid #CBD5E1;text-align:left;">${escapeXmlHtml(
          h
        )}</th>`
    )
    .join('');

  const bodyRowsHtml = rows
    .map((r) => {
      const cells = [
        r.rollNumber || '',
        r.name || '',
        r.passengerType === 'faculty' ? 'Faculty / Professor' : 'Student',
        r.department || '',
        r.bus?.busNumber || 'Unassigned',
        r.route?.name || 'Unassigned',
        r.stop?.name || 'Not Set',
        r.stop?.scheduledTime || '',
        r.resolvedAnnualFee ?? 0,
        r.resolvedPaidAmount ?? 0,
        r.pendingAmount ?? 0,
        r.creditAmount ?? 0,
        r.creditAmount > 0
          ? 'Paid (Credit Due)'
          : r.pendingAmount > 0
          ? r.resolvedPaidAmount > 0
            ? 'Partial'
            : 'Pending'
          : 'Paid',
        r.feeAdjustmentNote || '',
        r.busJoinedDate || '',
        r.busStoppedDate || '',
        r.busResumeDate || '',
        r.busServiceState || 'ACTIVE',
        r.todayAttendanceStatus || 'Not Marked',
        r.tomorrowAttendanceStatus || 'Not Marked',
        r.status || 'active',
      ];
      return `<tr>${cells
        .map(
          (c) =>
            `<td style="padding:6px 8px;border:1px solid #CBD5E1;">${escapeXmlHtml(c)}</td>`
        )
        .join('')}</tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:x="urn:schemas-microsoft-com:office:excel"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="UTF-8" />
  <title>Catch Bus Student Log Sheet</title>
</head>
<body>
  <table>
    <thead><tr>${headerRowHtml}</tr></thead>
    <tbody>${bodyRowsHtml}</tbody>
  </table>
</body>
</html>`;

  const blob = new Blob(['\uFEFF', html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenamePrefix}-${dateStr}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

