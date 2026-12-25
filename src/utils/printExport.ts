import { Constituency, Voter } from '../types/election';
import { maskIndianPhone } from './documentValidation';

function triggerDownload(canvas: HTMLCanvasElement, filename: string): void {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(' ');
  let line = '';
  let curY = y;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

function drawTricolorBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const third = w / 3;
  ctx.fillStyle = '#FF9933';
  ctx.fillRect(x, y, third, h);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x + third, y, third, h);
  ctx.fillStyle = '#138808';
  ctx.fillRect(x + third * 2, y, third + 1, h);
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function downloadVoteReceiptPng(params: {
  receiptId: string;
  timestamp: string;
  constituency: Constituency;
  voteHash: string;
  vvpatSlipNumber: string;
  voter: Voter;
}): Promise<boolean> {
  const { receiptId, timestamp, constituency, voteHash, vvpatSlipNumber, voter } = params;
  const width = 1000;
  const height = 680;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Outer background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Main card
  const cx = 40;
  const cy = 40;
  const cw = width - 80;
  const ch = height - 80;
  drawRoundedRect(ctx, cx, cy, cw, ch, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#CBD5E1';
  ctx.stroke();

  // Clip inner header
  ctx.save();
  drawRoundedRect(ctx, cx, cy, cw, ch, 20);
  ctx.clip();

  // Tricolor top stripe
  drawTricolorBar(ctx, cx, cy, cw, 12);

  // Header band
  ctx.fillStyle = '#0A192F';
  ctx.fillRect(cx, cy + 12, cw, 108);

  ctx.fillStyle = '#FBBF24';
  ctx.font = 'bold 16px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('DIGITAL E-VOTE INDIA · EDUCATIONAL DEMO', cx + 36, cy + 56);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
  ctx.fillText('Digital Vote Receipt', cx + 36, cy + 94);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 14px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('RECEIPT ID', cx + cw - 36, cy + 56);
  ctx.fillStyle = '#FDE68A';
  ctx.font = 'bold 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(receiptId, cx + cw - 36, cy + 88);
  ctx.textAlign = 'left';

  // Grid details
  const rows: Array<[string, string, string, string]> = [
    ['Voter Name', voter.name, 'Voter ID Number (EPIC)', voter.epicNumber],
    [
      'Voting Area',
      `${constituency.name} (${constituency.code})`,
      'Paper Slip Number (VVPAT)',
      vvpatSlipNumber,
    ],
    [
      'Date & Time',
      new Date(timestamp).toLocaleString(),
      'Vote Choice Status',
      'HIDDEN (Secret Ballot)',
    ],
  ];

  let ry = cy + 170;
  rows.forEach(([l1, v1, l2, v2]) => {
    ctx.fillStyle = '#64748B';
    ctx.font = '600 14px system-ui, -apple-system, sans-serif';
    ctx.fillText(l1, cx + 36, ry);
    ctx.fillText(l2, cx + 490, ry);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 21px system-ui, -apple-system, sans-serif';
    ctx.fillText(v1, cx + 36, ry + 30);

    ctx.fillStyle = l2.includes('Paper Slip') || l2.includes('Status') ? '#065F46' : '#0F172A';
    ctx.font = 'bold 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(v2, cx + 490, ry + 30);

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + 36, ry + 52);
    ctx.lineTo(cx + cw - 36, ry + 52);
    ctx.stroke();

    ry += 78;
  });

  // Polling booth line
  ctx.fillStyle = '#64748B';
  ctx.font = '600 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('Polling Booth', cx + 36, ry);
  ctx.fillStyle = '#1E293B';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(voter.pollingStation, cx + 36, ry + 28);

  // Secret Receipt Hash Box
  const hx = cx + 36;
  const hy = cy + 448;
  const hw = cw - 72;
  const hh = 112;
  drawRoundedRect(ctx, hx, hy, hw, hh, 12);
  ctx.fillStyle = '#F1F5F9';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#CBD5E1';
  ctx.stroke();

  ctx.fillStyle = '#1E3A8A';
  ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('SECRET RECEIPT CODE (SHA-256)', hx + 18, hy + 28);

  ctx.fillStyle = '#0F172A';
  ctx.font = '600 16px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(voteHash, hx + 18, hy + 58);

  ctx.fillStyle = '#475569';
  ctx.font = '13px system-ui, -apple-system, sans-serif';
  wrapText(
    ctx,
    'Privacy Note: Which candidate you chose is NEVER shown on this receipt so your vote stays strictly secret.',
    hx + 18,
    hy + 86,
    hw - 36,
    18
  );

  ctx.restore();

  triggerDownload(canvas, `vote-receipt-${receiptId}.png`);
  return true;
}

export async function downloadVoterIdCardPng(params: {
  voter: Voter;
  constituency: Constituency;
}): Promise<boolean> {
  const { voter, constituency } = params;
  const width = 960;
  const height = 580;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  const cx = 36;
  const cy = 36;
  const cw = width - 72;
  const ch = height - 72;
  drawRoundedRect(ctx, cx, cy, cw, ch, 22);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#94A3B8';
  ctx.stroke();

  ctx.save();
  drawRoundedRect(ctx, cx, cy, cw, ch, 22);
  ctx.clip();

  // Tricolor top stripe
  drawTricolorBar(ctx, cx, cy, cw, 14);

  // Dark header
  ctx.fillStyle = '#0A192F';
  ctx.fillRect(cx, cy + 14, cw, 98);

  ctx.fillStyle = '#FBBF24';
  ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('DIGITAL E-VOTE INDIA', cx + 34, cy + 54);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('Digital Voter Identity Card', cx + 34, cy + 90);

  // EPIC pill
  const epicText = voter.epicNumber;
  ctx.font = 'bold 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  const epicW = ctx.measureText(epicText).width + 36;
  drawRoundedRect(ctx, cx + cw - 34 - epicW, cy + 40, epicW, 46, 10);
  ctx.fillStyle = '#1E293B';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#475569';
  ctx.stroke();
  ctx.fillStyle = '#FCD34D';
  ctx.textAlign = 'center';
  ctx.fillText(epicText, cx + cw - 34 - epicW / 2, cy + 71);
  ctx.textAlign = 'left';

  // Portrait frame (3:4)
  const px = cx + 36;
  const py = cy + 144;
  const pw = 162;
  const ph = 216;
  drawRoundedRect(ctx, px, py, pw, ph, 14);
  ctx.fillStyle = '#E2E8F0';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#CBD5E1';
  ctx.stroke();

  if (voter.avatarUrl) {
    const img = await loadImageSafe(voter.avatarUrl);
    if (img) {
      ctx.save();
      drawRoundedRect(ctx, px, py, pw, ph, 14);
      ctx.clip();
      // Object-cover object-top framing
      const scale = Math.max(pw / img.width, ph / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      const dx = px + (pw - dw) / 2;
      const dy = py;
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
    } else {
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(voter.name.slice(0, 2).toUpperCase(), px + pw / 2, py + ph / 2 + 14);
      ctx.textAlign = 'left';
    }
  } else {
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(voter.name.slice(0, 2).toUpperCase(), px + pw / 2, py + ph / 2 + 14);
    ctx.textAlign = 'left';
  }

  // Personal Details
  const dx = px + pw + 36;
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
  ctx.fillText(voter.name, dx, py + 34);

  const infoRows: Array<[string, string]> = [
    ['Father / Guardian:', voter.fatherName],
    ['Date of Birth:', `${voter.dob} (${voter.age} yrs · ${voter.gender})`],
    ['Registered Mobile:', maskIndianPhone(voter.phone)],
    ['Aadhaar (Masked):', `XXXX-XXXX-${voter.aadhaarLast4}`],
    ...(voter.panMasked ? ([['PAN (Masked):', voter.panMasked]] as Array<[string, string]>) : []),
  ];

  let iy = py + 76;
  infoRows.forEach(([label, val]) => {
    ctx.fillStyle = '#64748B';
    ctx.font = '600 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(label, dx, iy);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(val, dx + 190, iy);
    iy += 32;
  });

  // Footer band (Area & Polling Booth)
  const fy = cy + 388;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(cx, fy, cw, ch - 388);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, fy);
  ctx.lineTo(cx + cw, fy);
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = '600 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('LOK SABHA CONSTITUENCY', cx + 36, fy + 34);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${constituency.name} (${constituency.code}), ${constituency.state}`, cx + 36, fy + 62);

  ctx.fillStyle = '#64748B';
  ctx.font = '600 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('POLLING STATION', cx + 36, fy + 92);
  ctx.fillStyle = '#1E293B';
  ctx.font = '600 16px system-ui, -apple-system, sans-serif';
  ctx.fillText(voter.pollingStation, cx + 36, fy + 114);

  // Status badge bottom right
  const statusLabel = voter.hasVoted ? 'ALREADY VOTED' : 'ELIGIBLE TO VOTE';
  ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
  const sw = ctx.measureText(statusLabel).width + 28;
  drawRoundedRect(ctx, cx + cw - 36 - sw, fy + 40, sw, 36, 8);
  ctx.fillStyle = voter.hasVoted ? '#FEF3C7' : '#DCFCE7';
  ctx.fill();
  ctx.strokeStyle = voter.hasVoted ? '#F59E0B' : '#22C55E';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = voter.hasVoted ? '#92400E' : '#166534';
  ctx.textAlign = 'center';
  ctx.fillText(statusLabel, cx + cw - 36 - sw / 2, fy + 63);
  ctx.textAlign = 'left';

  ctx.restore();

  triggerDownload(canvas, `voter-id-${voter.epicNumber}.png`);
  return true;
}
