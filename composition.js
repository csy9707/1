(function (global) {
  'use strict';

  const SCENE_LABELS = {
    portrait: '人像',
    landscape: '风景',
    food: '美食',
    street: '街拍',
    night: '夜景',
    still: '静物'
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  /**
   * Real-time local CV frame analyzer.
   * Inputs: RGBA Uint8ClampedArray (downscaled ~128x96), width, height, options.
   * Outputs: scene, subject centroid/box, horizon tilt, target anchor, score (0-100),
   *          green-circle lock boolean, action cue, recommended focal zoom & filter.
   */
  function analyzeFrame(rgba, width, height, options) {
    const opts = options || {};
    const photographerId = opts.photographerId || 'romy';
    const sensorTilt = typeof opts.sensorTiltDeg === 'number' ? opts.sensorTiltDeg : null;
    const detectedFace = opts.detectedFace || null; // optional { x, y, w, h } normalized 0..1

    const n = width * height;
    const lum = new Float32Array(n);
    const sat = new Float32Array(n);
    const skinMask = new Uint8Array(n);

    let sumL = 0;
    let sumWarm = 0;
    let upperSkyCount = 0;
    let greenCount = 0;
    let skinCount = 0;
    let skinSumX = 0;
    let skinSumY = 0;

    for (let y = 0; y < height; y++) {
      const isUpper = y < height * 0.4;
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const p = idx * 4;
        const r = rgba[p] / 255;
        const g = rgba[p + 1] / 255;
        const b = rgba[p + 2] / 255;

        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        lum[idx] = l;
        sumL += l;
        sumWarm += (r - b);

        const mx = Math.max(r, g, b);
        const mn = Math.min(r, g, b);
        sat[idx] = mx > 0.01 ? (mx - mn) / mx : 0;

        if (isUpper && b > r + 0.08 && b > 0.35 && l > 0.35) upperSkyCount++;
        if (g > r + 0.05 && g > b + 0.05 && l > 0.15) greenCount++;

        // YCbCr skin-tone heuristic
        const cb = 128 - 0.168736 * rgba[p] - 0.331264 * rgba[p + 1] + 0.5 * rgba[p + 2];
        const cr = 128 + 0.5 * rgba[p] - 0.418688 * rgba[p + 1] - 0.081312 * rgba[p + 2];
        if (cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173 && l > 0.22 && l < 0.88) {
          skinMask[idx] = 1;
          skinCount++;
          skinSumX += x / width;
          skinSumY += y / height;
        }
      }
    }

    const meanL = sumL / n;
    const meanWarm = sumWarm / n;
    const upperSkyRatio = upperSkyCount / Math.max(1, n * 0.4);
    const greenRatio = greenCount / n;
    const skinRatio = skinCount / n;

    // Sobel gradient magnitude + structure-consistent horizon tilt & visual saliency
    let salSumW = 0, salSumX = 0, salSumY = 0;
    let salSumXX = 0, salSumYY = 0;
    let edgeTotal = 0;
    let hSumGx = 0, hSumGy = 0, hWeight = 0;

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        const tl = lum[i - width - 1], t = lum[i - width], tr = lum[i - width + 1];
        const l = lum[i - 1], r = lum[i + 1];
        const bl = lum[i + width - 1], b = lum[i + width], br = lum[i + width + 1];

        const gx = -tl + tr - 2 * l + 2 * r - bl + br;
        const gy = -tl - 2 * t - tr + bl + 2 * b + br;
        const mag = Math.hypot(gx, gy);
        edgeTotal += mag;

        // Visual saliency combines edge energy, color vividness, border falloff, and skin cue
        const nx = x / width;
        const ny = y / height;
        const distBorder = Math.min(nx, 1 - nx, ny, 1 - ny);
        const borderMask = clamp(distBorder * 8, 0.1, 1.0);
        let weight = (mag * 2.4 + sat[i] * 0.45) * borderMask;
        if (skinMask[i] && (photographerId === 'romy' || skinRatio > 0.04)) {
          weight += 0.55;
        }

        if (weight > 0.14) {
          salSumW += weight;
          salSumX += nx * weight;
          salSumY += ny * weight;
          salSumXX += nx * nx * weight;
          salSumYY += ny * ny * weight;
        }

        // Accumulate sign-aligned gradient vectors along near-horizontal edges
        // Staircase quantization cancels cleanly across the horizon run
        if (mag > 0.15 && Math.abs(gy) > Math.abs(gx) * 1.15) {
          const sign = gy < 0 ? -1 : 1;
          hSumGx += gx * sign;
          hSumGy += gy * sign;
          hWeight += mag;
        }
      }
    }

    const edgeDensity = edgeTotal / n;

    const visualTiltDeg = hWeight > 2.0
      ? (Math.atan2(-hSumGx, hSumGy) * 180) / Math.PI
      : 0;
    const tiltDeg = sensorTilt !== null
      ? clamp(sensorTilt * 0.75 + visualTiltDeg * 0.25, -35, 35)
      : clamp(visualTiltDeg, -24, 24);

    // Subject center & estimated fill size
    let subX = salSumW > 0.01 ? salSumX / salSumW : 0.5;
    let subY = salSumW > 0.01 ? salSumY / salSumW : 0.5;
    let spreadX = salSumW > 0.01 ? Math.sqrt(Math.max(0.002, salSumXX / salSumW - subX * subX)) * 2.6 : 0.35;
    let spreadY = salSumW > 0.01 ? Math.sqrt(Math.max(0.002, salSumYY / salSumW - subY * subY)) * 2.6 : 0.35;

    if (detectedFace) {
      subX = detectedFace.x + detectedFace.w * 0.5;
      subY = detectedFace.y + detectedFace.h * 0.42;
      spreadX = detectedFace.w * 1.4;
      spreadY = detectedFace.h * 1.6;
    } else if (skinRatio > 0.055 && photographerId === 'romy') {
      subX = subX * 0.35 + (skinSumX / skinCount) * 0.65;
      subY = subY * 0.35 + (skinSumY / skinCount) * 0.65;
    }

    const fillRatio = clamp(Math.max(spreadX, spreadY), 0.12, 0.92);

    // Scene classification (face/skin takes priority in dim indoor portraits unless nearly pitch dark)
    let scene = 'still';
    if (meanL < 0.14) {
      scene = 'night';
    } else if (detectedFace || skinRatio > 0.05) {
      scene = 'portrait';
    } else if (meanL < 0.24) {
      scene = 'night';
    } else if (upperSkyRatio > 0.22 || greenRatio > 0.26) {
      scene = 'landscape';
    } else if (meanWarm > 0.09 && fillRatio > 0.25 && fillRatio < 0.72) {
      scene = 'food';
    } else if (edgeDensity > 0.24) {
      scene = 'street';
    }

    // Choose target anchor point based on AI Photographer's composition rule
    const target = chooseTargetPoint(photographerId, scene, subX, subY);

    // Distance from subject to target anchor
    const dx = target.x - subX;
    const dy = target.y - subY;
    const dist = Math.hypot(dx, dy);

    // Composition score (0 - 100)
    const alignScore = clamp(1 - dist / 0.36, 0, 1) * 68;
    const levelPenalty = Math.max(0, Math.abs(tiltDeg) - 1.5) / 14;
    const levelScore = clamp(1 - levelPenalty, 0, 1) * 22;
    const framingIdeal = photographerId === 'nick' ? 0.55 : 0.42;
    const frameScore = clamp(1 - Math.abs(fillRatio - framingIdeal) / 0.45, 0, 1) * 10;
    const score = Math.round(clamp(alignScore + levelScore + frameScore, 15, 100));

    const levelOk = Math.abs(tiltDeg) <= 2.5;
    const posOk = dist <= 0.068;
    const locked = score >= 84 && levelOk && (photographerId === 'nick' ? Math.abs(dy) <= 0.1 : posOk);

    // Concise human-friendly guidance cue (Doka style)
    let cue = '构图完美 · 按下快门';
    if (!locked) {
      if (Math.abs(tiltDeg) > 3.2) {
        cue = tiltDeg > 0 ? '逆时针微调水平' : '顺时针微调水平';
      } else if (dist > 0.068) {
        if (Math.abs(dx) >= Math.abs(dy)) {
          // Moving camera right shifts subject left in frame
          cue = dx > 0 ? '镜头微向左移，对准绿圈' : '镜头微向右移，对准绿圈';
        } else {
          cue = dy > 0 ? '镜头微向上抬，对准绿圈' : '镜头微向下压，对准绿圈';
        }
      } else if (fillRatio < 0.22 && photographerId !== 'nick') {
        cue = '离主体稍近一点或切 2x';
      } else {
        cue = '微调对准绿圈，保持稳定';
      }
    }

    // Smart focal length recommendation
    let recommendedZoom = 1;
    if (scene === 'portrait' || photographerId === 'romy') {
      recommendedZoom = fillRatio < 0.32 ? 3 : 2;
    } else if (scene === 'landscape' || photographerId === 'nick') {
      recommendedZoom = upperSkyRatio > 0.35 ? 0.5 : 1;
    } else if (scene === 'food' || photographerId === 'mina') {
      recommendedZoom = 2;
    } else if (fillRatio < 0.22) {
      recommendedZoom = 2;
    }

    // Smart filter recommendation
    const recommendedFilter = recommendFilter(scene, meanL, meanWarm, photographerId);

    return {
      scene,
      sceneLabel: SCENE_LABELS[scene] || '日常',
      subject: {
        x: clamp(subX, 0.08, 0.92),
        y: clamp(subY, 0.08, 0.92),
        w: spreadX,
        h: spreadY,
        fillRatio
      },
      target,
      tiltDeg: Number(tiltDeg.toFixed(1)),
      levelOk,
      score,
      locked,
      cue,
      recommendedZoom,
      recommendedFilter,
      lighting: {
        meanL: Number(meanL.toFixed(2)),
        meanWarm: Number(meanWarm.toFixed(2))
      }
    };
  }

  function chooseTargetPoint(photographerId, scene, subX, subY) {
    if (photographerId === 'romy' || scene === 'portrait') {
      // Eye-line on upper third intersection closest to current subject
      const tx = subX < 0.45 ? 1 / 3 : subX > 0.55 ? 2 / 3 : 0.5;
      return { x: tx, y: 0.35, label: '人像黄金点', mode: 'thirds' };
    }
    if (photographerId === 'nick' || scene === 'landscape') {
      // Horizon on lower or upper third line
      const ty = subY < 0.5 ? 1 / 3 : 2 / 3;
      return { x: 0.5, y: ty, label: '三分地平线', mode: 'horizon' };
    }
    if (photographerId === 'mina' || scene === 'food') {
      return { x: 0.5, y: 0.48, label: '中心聚焦点', mode: 'center' };
    }
    // Koji street / dynamic rule-of-thirds power points
    const pts = [
      { x: 1 / 3, y: 1 / 3 },
      { x: 2 / 3, y: 1 / 3 },
      { x: 1 / 3, y: 2 / 3 },
      { x: 2 / 3, y: 2 / 3 }
    ];
    let best = pts[0];
    let bestD = Infinity;
    for (const p of pts) {
      const d = Math.hypot(p.x - subX, p.y - subY);
      if (d < bestD) { bestD = d; best = p; }
    }
    return { x: best.x, y: best.y, label: '三分视觉点', mode: 'thirds' };
  }

  function recommendFilter(scene, meanL, meanWarm, photographerId) {
    if (scene === 'night') return 'cinestill_800t';
    if (scene === 'portrait') return photographerId === 'romy' ? 'doka_portrait' : 'kodak_portra';
    if (meanL < 0.18) return 'cinestill_800t';
    if (scene === 'food') return 'kodak_gold';
    if (scene === 'landscape') return meanWarm > 0.08 ? 'kodak_gold' : 'agfa_vista';
    if (scene === 'street') return photographerId === 'koji' ? 'fuji_neg' : 'fuji_chrome';
    return 'kodak_portra';
  }

  /**
   * Draws Doka-style minimalist AR composition HUD (green circle lock, vector guide, horizon level).
   */
  function drawAROverlay(ctx, width, height, state, options) {
    const opts = options || {};
    ctx.clearRect(0, 0, width, height);
    if (!state) return;

    const showGrid = opts.showGrid !== false;
    const showAR = opts.showAR !== false;

    // 1. Subtle Rule-of-Thirds Grid
    if (showGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(width / 3, 0); ctx.lineTo(width / 3, height);
      ctx.moveTo((width * 2) / 3, 0); ctx.lineTo((width * 2) / 3, height);
      ctx.moveTo(0, height / 3); ctx.lineTo(width, height / 3);
      ctx.moveTo(0, (height * 2) / 3); ctx.lineTo(width, (height * 2) / 3);
      ctx.stroke();
      ctx.restore();
    }

    if (!showAR) return;

    const tx = state.target.x * width;
    const ty = state.target.y * height;
    const sx = state.subject.x * width;
    const sy = state.subject.y * height;

    // 2. Center Horizon Level Indicator
    ctx.save();
    const cx = width * 0.5;
    const cy = height * 0.5;
    const halfLen = Math.min(width, height) * 0.14;
    // Reference ticks
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - halfLen - 12, cy); ctx.lineTo(cx - halfLen - 4, cy);
    ctx.moveTo(cx + halfLen + 4, cy); ctx.lineTo(cx + halfLen + 12, cy);
    ctx.stroke();

    // Tilted live horizon bar
    ctx.translate(cx, cy);
    ctx.rotate((state.tiltDeg * Math.PI) / 180);
    ctx.strokeStyle = state.levelOk ? '#34d399' : 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = state.levelOk ? 2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(-halfLen, 0);
    ctx.lineTo(halfLen, 0);
    ctx.stroke();
    ctx.restore();

    // 3. Guidance line between subject dot and target ring
    const distPx = Math.hypot(tx - sx, ty - sy);
    if (!state.locked && distPx > 14) {
      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Current Subject Floating Dot
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, state.locked ? 5 : 6, 0, Math.PI * 2);
    ctx.fillStyle = state.locked ? '#34d399' : '#fbbf24';
    ctx.shadowColor = state.locked ? 'rgba(52, 211, 153, 0.8)' : 'rgba(251, 191, 36, 0.7)';
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.restore();

    // 5. Doka Signature Target Green Circle (绿圈)
    const pulse = opts.time ? Math.sin(opts.time * 4.5) * 2.5 : 0;
    const radius = state.locked ? 26 + pulse * 0.6 : 24;

    ctx.save();
    if (state.locked) {
      ctx.beginPath();
      ctx.arc(tx, ty, radius + 7, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.28)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(tx, ty, radius, 0, Math.PI * 2);
    ctx.strokeStyle = state.locked ? '#34d399' : 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = state.locked ? 2.6 : 1.8;
    ctx.shadowColor = state.locked ? 'rgba(52, 211, 153, 0.75)' : 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = state.locked ? 14 : 6;
    ctx.stroke();

    // Inner crosshair ticks
    const tick = 5;
    ctx.beginPath();
    ctx.moveTo(tx - radius - tick, ty); ctx.lineTo(tx - radius + 2, ty);
    ctx.moveTo(tx + radius - 2, ty); ctx.lineTo(tx + radius + tick, ty);
    ctx.moveTo(tx, ty - radius - tick); ctx.lineTo(tx, ty - radius + 2);
    ctx.moveTo(tx, ty + radius - 2); ctx.lineTo(tx, ty + radius + tick);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Interactive virtual camera test scene when no physical webcam is attached.
   * Dragging shifts pan/tilt so users can test Doka's green-circle AR lock live!
   */
  class DemoSceneSource {
    constructor(width, height) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = width || 720;
      this.canvas.height = height || 960;
      this.ctx = this.canvas.getContext('2d');
      this.sceneName = 'portrait';
      this.panX = 0.14; // intentionally slightly off-center initially so AR guides user!
      this.panY = 0.08;
      this.tilt = 4.5;
    }

    setScene(name) {
      this.sceneName = name;
      this.panX = 0.14;
      this.panY = 0.08;
      this.tilt = name === 'landscape' ? 5.5 : 2.0;
    }

    nudge(dx, dy) {
      this.panX = clamp(this.panX + dx, -0.35, 0.35);
      this.panY = clamp(this.panY + dy, -0.3, 0.3);
      // Gradually level tilt as user drags smoothly
      this.tilt *= 0.94;
      if (Math.abs(this.tilt) < 0.5) this.tilt = 0;
    }

    render(time) {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const ox = this.panX * w;
      const oy = this.panY * h;

      ctx.save();
      ctx.fillStyle = '#111';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      ctx.rotate((this.tilt * Math.PI) / 180);
      ctx.translate(-w / 2, -h / 2);

      if (this.sceneName === 'portrait') {
        // Warm window-lit café background
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, '#2a333e');
        bg.addColorStop(0.55, '#473e38');
        bg.addColorStop(1, '#1e1c1a');
        ctx.fillStyle = bg;
        ctx.fillRect(-100, -100, w + 200, h + 200);

        // Soft bokeh lights
        const bokeh = [
          [0.18, 0.22, 48, 'rgba(255,214,160,0.22)'],
          [0.82, 0.18, 62, 'rgba(180,220,255,0.16)'],
          [0.75, 0.45, 36, 'rgba(255,195,130,0.2)']
        ];
        for (const [bx, by, r, c] of bokeh) {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.arc(bx * w + ox * 0.4, by * h + oy * 0.4, r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Stylized portrait silhouette with warm skin tone so skin + saliency detectors track naturally
        const px = w * 0.5 + ox;
        const py = h * 0.44 + oy + Math.sin(time * 1.4) * 3;
        // Shoulders / coat
        ctx.fillStyle = '#2d3138';
        ctx.beginPath();
        ctx.ellipse(px, py + h * 0.26, w * 0.24, h * 0.22, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(px - w * 0.24, py + h * 0.26, w * 0.48, h * 0.35);
        // Neck & face
        ctx.fillStyle = '#d9a484';
        ctx.fillRect(px - 22, py + 45, 44, 58);
        const faceGrad = ctx.createRadialGradient(px - 18, py - 15, 10, px, py, 95);
        faceGrad.addColorStop(0, '#f2c8ac');
        faceGrad.addColorStop(1, '#c98e6b');
        ctx.fillStyle = faceGrad;
        ctx.beginPath();
        ctx.ellipse(px, py, 74, 92, 0, 0, Math.PI * 2);
        ctx.fill();
        // Hair crown
        ctx.fillStyle = '#1f1918';
        ctx.beginPath();
        ctx.arc(px, py - 24, 78, Math.PI * 0.92, Math.PI * 2.08);
        ctx.fill();
      } else if (this.sceneName === 'landscape') {
        // Golden hour mountain & lake horizon
        const hy = h * 0.56 + oy;
        const sky = ctx.createLinearGradient(0, -100, 0, hy);
        sky.addColorStop(0, '#2c5385');
        sky.addColorStop(0.65, '#6a96bd');
        sky.addColorStop(1, '#f3b784');
        ctx.fillStyle = sky;
        ctx.fillRect(-140, -140, w + 280, hy + 140);

        // Sun glow
        ctx.fillStyle = 'rgba(255, 224, 170, 0.85)';
        ctx.beginPath();
        ctx.arc(w * 0.62 + ox, hy - 70, 42, 0, Math.PI * 2);
        ctx.fill();

        // Mountain ridge
        ctx.fillStyle = '#334659';
        ctx.beginPath();
        ctx.moveTo(-140, hy);
        ctx.lineTo(w * 0.15 + ox * 0.6, hy - 140);
        ctx.lineTo(w * 0.42 + ox * 0.6, hy - 65);
        ctx.lineTo(w * 0.72 + ox * 0.6, hy - 170);
        ctx.lineTo(w + 140, hy - 40);
        ctx.lineTo(w + 140, hy);
        ctx.closePath();
        ctx.fill();

        // Calm lake reflection
        const water = ctx.createLinearGradient(0, hy, 0, h + 140);
        water.addColorStop(0, '#d89f74');
        water.addColorStop(0.4, '#36546e');
        water.addColorStop(1, '#182532');
        ctx.fillStyle = water;
        ctx.fillRect(-140, hy, w + 280, h - hy + 200);
      } else if (this.sceneName === 'food') {
        // Warm wooden tabletop + latte art cup & croissant
        const wood = ctx.createLinearGradient(0, 0, w, h);
        wood.addColorStop(0, '#5c4033');
        wood.addColorStop(1, '#3b261d');
        ctx.fillStyle = wood;
        ctx.fillRect(-120, -120, w + 240, h + 240);

        const fx = w * 0.5 + ox;
        const fy = h * 0.5 + oy;
        // Ceramic plate
        ctx.fillStyle = '#f2ede4';
        ctx.beginPath();
        ctx.arc(fx, fy, 138, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d6cbb9';
        ctx.lineWidth = 6;
        ctx.stroke();

        // Coffee surface
        ctx.fillStyle = '#8d5b3c';
        ctx.beginPath();
        ctx.arc(fx, fy, 92, 0, Math.PI * 2);
        ctx.fill();

        // Latte foam heart
        ctx.fillStyle = '#f8f0e3';
        ctx.beginPath();
        ctx.arc(fx - 18, fy - 10, 24, 0, Math.PI * 2);
        ctx.arc(fx + 18, fy - 10, 24, 0, Math.PI * 2);
        ctx.moveTo(fx - 40, fy);
        ctx.lineTo(fx, fy + 44);
        ctx.lineTo(fx + 40, fy);
        ctx.fill();
      } else {
        // Night neon Tokyo street
        const night = ctx.createLinearGradient(0, 0, 0, h);
        night.addColorStop(0, '#090d1a');
        night.addColorStop(0.6, '#131d33');
        night.addColorStop(1, '#0b0e17');
        ctx.fillStyle = night;
        ctx.fillRect(-120, -120, w + 240, h + 240);

        const sx = w * 0.5 + ox;
        const sy = h * 0.45 + oy;
        // Neon signs
        ctx.fillStyle = '#ff4d6d';
        ctx.shadowColor = '#ff4d6d';
        ctx.shadowBlur = 28;
        ctx.fillRect(sx - 120, sy - 130, 68, 175);

        ctx.fillStyle = '#38bdf8';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 24;
        ctx.fillRect(sx + 55, sy - 90, 62, 130);
        ctx.shadowBlur = 0;

        // Wet street reflections
        ctx.fillStyle = 'rgba(255, 77, 109, 0.22)';
        ctx.fillRect(sx - 110, sy + 140, 56, 220);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
        ctx.fillRect(sx + 60, sy + 140, 54, 220);
      }
      ctx.restore();
      return this.canvas;
    }
  }

  const api = {
    SCENE_LABELS,
    analyzeFrame,
    drawAROverlay,
    DemoSceneSource
  };

  global.Doka = Object.assign(global.Doka || {}, api);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
