import { formatCurrencyINR, formatDateTime } from './formatters';

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Build a standalone printable/downloadable HTML receipt for BOTH SUCCESS & FAILED transactions.
 */
export function buildReceiptHtml(receipt, collegeName = 'Main College Campus') {
  const isSuccess = receipt?.status === 'SUCCESS';
  const statusColor = isSuccess ? '#16A34A' : '#DC2626';
  const statusBg = isSuccess ? '#ECFDF5' : '#FEF2F2';
  const statusLabel = isSuccess ? 'PAYMENT SUCCESSFUL — PAID' : 'TRANSACTION FAILED';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Catch Bus Receipt - ${escapeHtml(receipt.receiptNumber)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; background: #F8FAFC; color: #0F172A; padding: 24px; margin: 0; }
    .card { max-width: 620px; margin: 0 auto; background: #FFFFFF; border: 1px solid #CBD5E1; border-radius: 14px; overflow: hidden; box-shadow: 0 12px 28px rgba(15,23,42,0.08); }
    .head { background: #0F172A; color: #FFFFFF; padding: 20px 24px; display: flex; justify-content: space-between; align-items: center; }
    .brand h1 { margin: 0; font-size: 20px; }
    .brand p { margin: 4px 0 0; font-size: 12px; color: #94A3B8; }
    .stamp { background: ${statusBg}; color: ${statusColor}; border: 2px solid ${statusColor}; padding: 6px 12px; border-radius: 999px; font-weight: 800; font-size: 12px; letter-spacing: 0.4px; }
    .body { padding: 24px; }
    .grid { width: 100%; border-collapse: collapse; margin-top: 12px; }
    .grid td { padding: 9px 10px; border-bottom: 1px solid #E2E8F0; font-size: 13px; }
    .grid td.label { color: #64748B; width: 42%; font-weight: 600; }
    .grid td.val { color: #0F172A; font-weight: 700; text-align: right; }
    .amount-box { margin-top: 18px; padding: 14px 16px; border-radius: 10px; background: ${statusBg}; border: 1px solid ${statusColor}44; display: flex; justify-content: space-between; align-items: center; }
    .amount-box .ttl { font-size: 13px; font-weight: 700; color: ${statusColor}; }
    .amount-box .num { font-size: 22px; font-weight: 800; color: ${statusColor}; }
    .fail-note { margin-top: 14px; padding: 10px 12px; border-radius: 8px; background: #FEF2F2; border: 1px solid #FECACA; color: #991B1B; font-size: 12px; }
    .foot { padding: 14px 24px; background: #F8FAFC; border-top: 1px solid #E2E8F0; font-size: 11px; color: #64748B; text-align: center; }
    @media print { body { background: #FFFFFF; padding: 0; } .card { box-shadow: none; border: 1px solid #94A3B8; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="head">
      <div class="brand">
        <h1>Catch Bus — Transport Fee Receipt</h1>
        <p>${escapeHtml(collegeName)}</p>
      </div>
      <div class="stamp">${escapeHtml(statusLabel)}</div>
    </div>
    <div class="body">
      <table class="grid">
        <tr><td class="label">Receipt Number</td><td class="val">${escapeHtml(receipt.receiptNumber)}</td></tr>
        <tr><td class="label">Transaction Ref</td><td class="val">${escapeHtml(receipt.transactionRef)}</td></tr>
        <tr><td class="label">Date &amp; Time</td><td class="val">${escapeHtml(formatDateTime(receipt.timestamp))}</td></tr>
        <tr><td class="label">Commuter Name</td><td class="val">${escapeHtml(receipt.studentName)}</td></tr>
        <tr><td class="label">ID / Roll Number</td><td class="val">${escapeHtml(receipt.rollNumber)}</td></tr>
        <tr><td class="label">Assigned Bus &amp; Route</td><td class="val">Bus ${escapeHtml(receipt.busNumber)} (${escapeHtml(receipt.routeName)})</td></tr>
        <tr><td class="label">Boarding Stop</td><td class="val">${escapeHtml(receipt.stopName)}</td></tr>
        <tr><td class="label">Payment Method</td><td class="val">${escapeHtml(receipt.method)}${receipt.paymentDetail ? ` (${escapeHtml(receipt.paymentDetail)})` : ''}</td></tr>
        <tr><td class="label">Annual Bus Fee</td><td class="val">${escapeHtml(formatCurrencyINR(receipt.annualFee))}</td></tr>
        <tr><td class="label">Total Paid After Txn</td><td class="val">${escapeHtml(formatCurrencyINR(receipt.paidAfter))}</td></tr>
        <tr><td class="label">Remaining Balance</td><td class="val">${escapeHtml(formatCurrencyINR(receipt.balanceAfter))}</td></tr>
      </table>

      <div class="amount-box">
        <span class="ttl">${isSuccess ? 'Amount Paid in This Transaction' : 'Attempted Transaction Amount (Not Charged)'}</span>
        <span class="num">${escapeHtml(formatCurrencyINR(receipt.amount))}</span>
      </div>

      ${
        !isSuccess && receipt.failureReason
          ? `<div class="fail-note"><strong>Failure Reason:</strong> ${escapeHtml(receipt.failureReason)}</div>`
          : ''
      }
    </div>
    <div class="foot">
      Automatically generated by Catch Bus Transportation Portal • Track. Connect. Catch Your Bus.
    </div>
  </div>
</body>
</html>`;
}

export function downloadReceiptDocument(receipt, collegeName) {
  const html = buildReceiptHtml(receipt, collegeName);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `CatchBus-Receipt-${receipt.receiptNumber || 'TXN'}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function printReceiptDocument(receipt, collegeName) {
  const html = buildReceiptHtml(receipt, collegeName);
  const win = window.open('', '_blank', 'width=720,height=820');
  if (!win) {
    downloadReceiptDocument(receipt, collegeName);
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
  }, 300);
}

