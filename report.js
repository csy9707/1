(function (global) {
  'use strict';

  const RISK_COLORS = {
    '重大': '#ef4444',
    '高': '#f97316',
    '中': '#eab308',
    '低': '#38bdf8',
    '无': '#10b981'
  };

  /**
   * 在取景器或图片 Canvas 上绘制隐患定位框与编号标签
   */
  function drawHazardBoxes(ctx, width, height, hazards) {
    ctx.clearRect(0, 0, width, height);
    if (!Array.isArray(hazards) || hazards.length === 0) return;

    const lineW = Math.max(2.5, Math.round(Math.min(width, height) * 0.005));
    const fontSize = Math.max(13, Math.round(Math.min(width, height) * 0.028));

    hazards.forEach((h, i) => {
      if (!h.bbox) return;
      const [ymin, xmin, ymax, xmax] = h.bbox;
      const x = (xmin / 1000) * width;
      const y = (ymin / 1000) * height;
      const bw = Math.max(24, ((xmax - xmin) / 1000) * width);
      const bh = Math.max(24, ((ymax - ymin) / 1000) * height);
      const col = RISK_COLORS[h.severity] || '#f97316';

      ctx.save();
      // Soft translucent hazard highlight
      ctx.fillStyle = col + '22';
      ctx.fillRect(x, y, bw, bh);

      // Crisp warning frame
      ctx.strokeStyle = col;
      ctx.lineWidth = lineW;
      ctx.strokeRect(x, y, bw, bh);

      // Corner accent brackets
      const corner = Math.min(18, bw * 0.25, bh * 0.25);
      ctx.lineWidth = lineW * 1.7;
      ctx.beginPath();
      ctx.moveTo(x, y + corner); ctx.lineTo(x, y); ctx.lineTo(x + corner, y);
      ctx.moveTo(x + bw - corner, y); ctx.lineTo(x + bw, y); ctx.lineTo(x + bw, y + corner);
      ctx.moveTo(x, y + bh - corner); ctx.lineTo(x, y + bh); ctx.lineTo(x + corner, y + bh);
      ctx.moveTo(x + bw - corner, y + bh); ctx.lineTo(x + bw, y + bh); ctx.lineTo(x + bw, y + bh - corner);
      ctx.stroke();

      // Label pill
      const label = `#${i + 1} [${h.severity}] ${h.title}`;
      ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
      const tw = ctx.measureText(label).width;
      const pillW = tw + 16;
      const pillH = fontSize + 10;
      const py = y > pillH + 4 ? y - pillH - 2 : y + 4;
      const px = Math.min(x, width - pillW - 4);

      ctx.fillStyle = col;
      ctx.fillRect(Math.max(2, px), py, pillW, pillH);
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, Math.max(2, px) + 8, py + pillH / 2);
      ctx.restore();
    });
  }

  function wrapLines(ctx, text, maxWidth) {
    const chars = Array.from(String(text || ''));
    const lines = [];
    let line = '';
    for (const ch of chars) {
      if (ch === '\n') {
        lines.push(line);
        line = '';
        continue;
      }
      if (ctx.measureText(line + ch).width > maxWidth && line.length > 0) {
        lines.push(line);
        line = ch;
      } else {
        line += ch;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  /**
   * 生成高清《现场安全隐患整改通知单》PNG DataURL（适合直接发微信群或存档）
   */
  async function generateNoticeImage(record) {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = record.imageUrl;
    });

    const W = 1080;
    const pad = 44;
    const contentW = W - pad * 2;
    const photoH = Math.min(720, Math.round((contentW * img.naturalHeight) / Math.max(1, img.naturalWidth)));

    // Pre-calculate text block heights
    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');
    mctx.font = '26px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';

    const cards = (record.hazards || []).map((h, idx) => {
      const descLines = wrapLines(mctx, `隐患描述：${h.description}`, contentW - 44);
      const stdLines = wrapLines(mctx, `违反标准：${h.standardCode} — ${h.standardClause}`, contentW - 44);
      const fixLines = wrapLines(mctx, `整改建议：${h.rectification}`, contentW - 44);
      const blockH = 74 + (descLines.length + stdLines.length + fixLines.length) * 36 + 34;
      return { h, idx, descLines, stdLines, fixLines, blockH };
    });

    const totalCardsH = cards.length > 0
      ? cards.reduce((s, c) => s + c.blockH + 22, 0)
      : 120;
    const H = 200 + photoH + 90 + totalCardsH + 170;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // White engineering document background
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, W, H);

    // Header banner
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, W, 152);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 146, W, 6);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText('现场安全隐患整改通知单', pad, 66);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    const dt = new Date(record.createdAt || Date.now()).toLocaleString('zh-CN', { hour12: false });
    ctx.fillText(`编号：${record.id}   |   部位：${record.location || record.scene}   |   时间：${dt}`, pad, 114);

    // Annotated photo
    let y = 180;
    ctx.drawImage(img, pad, y, contentW, photoH);
    const boxCanvas = document.createElement('canvas');
    boxCanvas.width = contentW;
    boxCanvas.height = photoH;
    drawHazardBoxes(boxCanvas.getContext('2d'), contentW, photoH, record.hazards);
    ctx.drawImage(boxCanvas, pad, y);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, y, contentW, photoH);
    y += photoH + 34;

    // Summary line
    const riskCol = RISK_COLORS[record.overallRisk] || '#f59e0b';
    ctx.fillStyle = riskCol;
    ctx.fillRect(pad, y, 10, 38);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(`综合研判（最高风险：${record.overallRisk}）：${record.hazards.length} 项隐患`, pad + 22, y + 29);
    y += 58;

    if (cards.length === 0) {
      ctx.fillStyle = '#ecfdf5';
      ctx.fillRect(pad, y, contentW, 90);
      ctx.fillStyle = '#065f46';
      ctx.font = '26px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText('现场检查未发现明显安全隐患，继续保持规范作业。', pad + 24, y + 54);
      y += 110;
    } else {
      for (const c of cards) {
        const col = RISK_COLORS[c.h.severity] || '#f97316';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(pad, y, contentW, c.blockH);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2;
        ctx.strokeRect(pad, y, contentW, c.blockH);
        ctx.fillStyle = col;
        ctx.fillRect(pad, y, 8, c.blockH);

        // Card header
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.fillText(`#${c.idx + 1} [${c.h.severity}风险 · ${c.h.category}] ${c.h.title}`, pad + 24, y + 42);

        ctx.fillStyle = col;
        ctx.font = 'bold 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`时限：${c.h.deadline}`, pad + contentW - 20, y + 42);
        ctx.textAlign = 'left';

        let ty = y + 84;
        ctx.font = '25px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.fillStyle = '#334155';
        for (const line of c.descLines) { ctx.fillText(line, pad + 24, ty); ty += 36; }
        ctx.fillStyle = '#b45309';
        for (const line of c.stdLines) { ctx.fillText(line, pad + 24, ty); ty += 36; }
        ctx.fillStyle = '#047857';
        for (const line of c.fixLines) { ctx.fillText(line, pad + 24, ty); ty += 36; }

        y += c.blockH + 22;
      }
    }

    // Sign-off footer
    y += 12;
    ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.stroke();
    ctx.fillStyle = '#475569';
    ctx.font = '24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText('检查人签字：____________    整改责任人：____________    复查闭环：____________', pad, y + 54);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText('由「安巡眼 HSSE AI」辅助生成，请结合现场实际与最新国家/行业规范复核执行。', pad, y + 104);

    return canvas.toDataURL('image/png');
  }

  function escapeCsvCell(v) {
    const s = String(v ?? '').replace(/"/g, '""');
    return `"${s}"`;
  }

  /**
   * 导出 UTF-8 BOM CSV 台账（Excel 直接打开无乱码）
   */
  function buildLedgerCsv(records) {
    const header = ['单号', '巡检时间', '部位/场景', '闭环状态', '隐患标题', '隐患类别', '风险等级', '隐患描述', '违反标准', '条款要点', '整改建议', '整改时限'];
    const rows = [header.map(escapeCsvCell).join(',')];

    for (const r of records || []) {
      const dt = new Date(r.createdAt || Date.now()).toLocaleString('zh-CN', { hour12: false });
      const status = r.closed ? '已闭环' : '待整改';
      const list = (r.hazards && r.hazards.length > 0) ? r.hazards : [{
        title: '无明显隐患', category: '-', severity: '无', description: r.summary, standardCode: '-', standardClause: '-', rectification: '-', deadline: '-'
      }];
      for (const h of list) {
        rows.push([
          r.id, dt, r.location || r.scene, status,
          h.title, h.category, h.severity, h.description,
          h.standardCode, h.standardClause, h.rectification, h.deadline
        ].map(escapeCsvCell).join(','));
      }
    }
    return '\uFEFF' + rows.join('\r\n');
  }

  const api = {
    RISK_COLORS,
    drawHazardBoxes,
    generateNoticeImage,
    buildLedgerCsv
  };

  global.HSSE = Object.assign(global.HSSE || {}, api);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
