(function () {
  'use strict';

  const {
    FILTERS,
    PHOTOGRAPHERS,
    getFilterById,
    getPhotographerById,
    analyzeAndComputeRetouch,
    mergeFilterWithRetouch,
    FilmRenderer,
    drawWatermark,
    analyzeFrame,
    drawAROverlay,
    DemoSceneSource
  } = window.Doka;

  // --- Lightweight IndexedDB Local Album ---
  const DB_NAME = 'DokaFreeAlbumDB';
  const STORE_NAME = 'photos';

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function savePhotoRecord(record) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function listPhotoRecords() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => b.createdAt - a.createdAt));
      req.onerror = () => reject(req.error);
    });
  }

  async function deletePhotoRecord(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // --- App State ---
  const RATIOS = ['3:4', '4:3', '1:1', '16:9'];
  const state = {
    sourceMode: 'idle', // 'camera' | 'demo' | 'image' | 'idle'
    facingMode: 'environment',
    stream: null,
    importedImage: null,
    demoSource: new DemoSceneSource(720, 960),
    ratioIndex: 0,
    zoom: 1,
    exposureEV: 0,
    filterId: 'doka_portrait',
    photographerId: 'romy',
    showAR: true,
    showGrid: true,
    autoRetouch: true,
    watermark: false,
    sound: true,
    sensorTiltDeg: null,
    detectedFace: null,
    lastAnalysis: null,
    smoothSubX: 0.5,
    smoothSubY: 0.5,
    smoothTilt: 0,
    recommendedFilterId: null,
    photos: [],
    activePhotoId: null
  };

  // Load saved preferences
  try {
    const saved = JSON.parse(localStorage.getItem('doka_free_prefs') || '{}');
    if (typeof saved.autoRetouch === 'boolean') state.autoRetouch = saved.autoRetouch;
    if (typeof saved.watermark === 'boolean') state.watermark = saved.watermark;
    if (typeof saved.showGrid === 'boolean') state.showGrid = saved.showGrid;
    if (typeof saved.sound === 'boolean') state.sound = saved.sound;
  } catch (_) {}

  function savePrefs() {
    try {
      localStorage.setItem('doka_free_prefs', JSON.stringify({
        autoRetouch: state.autoRetouch,
        watermark: state.watermark,
        showGrid: state.showGrid,
        sound: state.sound
      }));
    } catch (_) {}
  }

  // --- DOM Refs ---
  const el = {
    video: document.getElementById('rawVideo'),
    camCanvas: document.getElementById('cameraCanvas'),
    arCanvas: document.getElementById('arCanvas'),
    viewfinder: document.getElementById('viewfinderFrame'),
    shutterFlash: document.getElementById('shutterFlash'),
    focusRing: document.getElementById('focusRing'),
    sceneBadge: document.getElementById('sceneBadge'),
    sceneText: document.getElementById('sceneText'),
    scoreText: document.getElementById('scoreText'),
    btnRecFilter: document.getElementById('btnRecFilter'),
    recFilterName: document.getElementById('recFilterName'),
    guidancePill: document.getElementById('guidancePill'),
    zoomBar: document.getElementById('zoomBar'),
    evSlider: document.getElementById('evSlider'),
    evValue: document.getElementById('evValue'),
    sourceOverlay: document.getElementById('sourceOverlay'),
    sourceMessage: document.getElementById('sourceMessage'),
    demoBar: document.getElementById('demoBar'),
    photographerRow: document.getElementById('photographerRow'),
    filterStrip: document.getElementById('filterStrip'),
    btnAR: document.getElementById('btnAR'),
    btnRatio: document.getElementById('btnRatio'),
    btnImport: document.getElementById('btnImport'),
    btnImportOverlay: document.getElementById('btnImportOverlay'),
    btnStartCam: document.getElementById('btnStartCam'),
    btnDemoMode: document.getElementById('btnDemoMode'),
    btnBackToCam: document.getElementById('btnBackToCam'),
    btnSettings: document.getElementById('btnSettings'),
    btnShutter: document.getElementById('btnShutter'),
    btnFlip: document.getElementById('btnFlip'),
    btnAlbum: document.getElementById('btnAlbum'),
    fileInput: document.getElementById('fileInput'),
    toast: document.getElementById('toast'),
    albumModal: document.getElementById('albumModal'),
    albumTitle: document.getElementById('albumTitle'),
    albumBody: document.getElementById('albumBody'),
    btnCloseAlbum: document.getElementById('btnCloseAlbum'),
    settingsModal: document.getElementById('settingsModal'),
    btnCloseSettings: document.getElementById('btnCloseSettings'),
    optAutoRetouch: document.getElementById('optAutoRetouch'),
    optWatermark: document.getElementById('optWatermark'),
    optGrid: document.getElementById('optGrid'),
    optSound: document.getElementById('optSound')
  };

  // Renderers & offscreen CV analyzer canvas
  const renderer = new FilmRenderer(el.camCanvas);
  const arCtx = el.arCanvas.getContext('2d');
  const cvCanvas = document.createElement('canvas');
  cvCanvas.width = 128;
  cvCanvas.height = 96;
  const cvCtx = cvCanvas.getContext('2d', { willReadFrequently: true });
  const faceDetector = ('FaceDetector' in window) ? new window.FaceDetector({ fastMode: true, maxDetectedFaces: 2 }) : null;

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2200);
  }

  // Synthesized crisp film shutter click (no audio file needed)
  function playShutterSound() {
    if (!state.sound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC();
      const bufferSize = ctx.sampleRate * 0.045;
      const buf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.22));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800;
      const gain = ctx.createGain();
      gain.gain.value = 0.28;
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start();
      setTimeout(() => ctx.close(), 120);
    } catch (_) {}
  }

  // --- Build UI Lists ---
  function renderPhotographers() {
    el.photographerRow.innerHTML = PHOTOGRAPHERS.map((p) => `
      <button class="photographer-chip ${p.id === state.photographerId ? 'active' : ''}" data-pid="${p.id}">
        <span class="avatar" style="background:${p.color}">${p.initial}</span>
        <span class="meta">
          <span class="name">${p.name}</span>
          <span class="role">${p.role}</span>
        </span>
      </button>
    `).join('');
  }

  function renderFilters() {
    el.filterStrip.innerHTML = FILTERS.map((f) => {
      const active = f.id === state.filterId ? 'active' : '';
      const aiPick = f.id === state.recommendedFilterId ? 'ai-pick' : '';
      return `
        <button class="filter-item ${active} ${aiPick}" data-fid="${f.id}">
          <span class="filter-swatch" style="background:${f.swatch}"></span>
          <span class="filter-name">${f.name}</span>
        </button>
      `;
    }).join('');
  }

  function syncSettingsUI() {
    el.optAutoRetouch.checked = state.autoRetouch;
    el.optWatermark.checked = state.watermark;
    el.optGrid.checked = state.showGrid;
    el.optSound.checked = state.sound;
  }

  // --- Canvas Sizing ---
  function syncCanvasSize() {
    const rect = el.viewfinder.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(240, Math.round(rect.width * dpr));
    const h = Math.max(240, Math.round(rect.height * dpr));
    if (el.camCanvas.width !== w || el.camCanvas.height !== h) {
      el.camCanvas.width = w;
      el.camCanvas.height = h;
      el.arCanvas.width = w;
      el.arCanvas.height = h;
    }
  }

  // --- Camera & Sensor Control ---
  function enableOrientationSensor() {
    if (typeof DeviceOrientationEvent === 'undefined') return;
    const attach = () => {
      window.addEventListener('deviceorientation', (e) => {
        if (typeof e.gamma === 'number' && Math.abs(e.gamma) < 50) {
          state.sensorTiltDeg = e.gamma;
        }
      }, { passive: true });
    };
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      DeviceOrientationEvent.requestPermission().then((res) => {
        if (res === 'granted') attach();
      }).catch(() => {});
    } else {
      attach();
    }
  }

  async function startCamera() {
    enableOrientationSensor();
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      el.sourceMessage.textContent = '当前浏览器不支持摄像头接口（或非 HTTPS 环境），可点击「演示取景」或「导入照片」体验全部功能。';
      el.sourceOverlay.classList.remove('hidden');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: state.facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1440 }
        },
        audio: false
      });
      state.stream = stream;
      el.video.srcObject = stream;
      await el.video.play();
      state.sourceMode = 'camera';
      el.sourceOverlay.classList.add('hidden');
      el.demoBar.classList.remove('visible');
      applyHardwareZoomIfSupported();
      showToast('相机已就绪 · 移动对准绿圈');
    } catch (err) {
      el.sourceMessage.textContent = '未获取摄像头权限，可直接体验交互演示模式或导入本地照片修图。';
      el.sourceOverlay.classList.remove('hidden');
    }
  }

  function stopCamera() {
    if (state.stream) {
      state.stream.getTracks().forEach((t) => t.stop());
      state.stream = null;
    }
  }

  function applyHardwareZoomIfSupported() {
    if (!state.stream) return;
    const track = state.stream.getVideoTracks()[0];
    if (!track || !track.getCapabilities) return;
    try {
      const caps = track.getCapabilities();
      if (caps.zoom) {
        const clamped = Math.max(caps.zoom.min, Math.min(caps.zoom.max, state.zoom));
        track.applyConstraints({ advanced: [{ zoom: clamped }] }).catch(() => {});
      }
    } catch (_) {}
  }

  function enterDemoMode(scene) {
    stopCamera();
    state.sourceMode = 'demo';
    if (scene) state.demoSource.setScene(scene);
    el.sourceOverlay.classList.add('hidden');
    el.demoBar.classList.add('visible');
    showToast('演示模式：在取景框拖动画面，对准绿圈即可锁定');
  }

  function loadImportedPhoto(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        stopCamera();
        state.importedImage = img;
        state.sourceMode = 'image';
        el.sourceOverlay.classList.add('hidden');
        el.demoBar.classList.remove('visible');
        showToast('照片已导入 · 可切换 AI 摄影师与滤镜后按快门精修');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  // --- Main Render & Real-Time CV Loop ---
  let lastCvTime = 0;
  let faceBusy = false;

  function getActiveFrameSource(nowSec) {
    if (state.sourceMode === 'camera' && el.video.readyState >= 2) {
      return { src: el.video, w: el.video.videoWidth, h: el.video.videoHeight, mirror: state.facingMode === 'user' };
    }
    if (state.sourceMode === 'demo') {
      const c = state.demoSource.render(nowSec);
      return { src: c, w: c.width, h: c.height, mirror: false };
    }
    if (state.sourceMode === 'image' && state.importedImage) {
      return { src: state.importedImage, w: state.importedImage.naturalWidth, h: state.importedImage.naturalHeight, mirror: false };
    }
    return null;
  }

  function updateHUD(analysis) {
    el.sceneText.textContent = analysis.sceneLabel;
    el.scoreText.textContent = `${analysis.score}分`;
    el.sceneBadge.classList.toggle('locked', analysis.locked);
    el.guidancePill.textContent = analysis.cue;
    el.guidancePill.classList.toggle('locked', analysis.locked);
    el.btnShutter.classList.toggle('ready', analysis.locked);

    // Highlight AI-recommended focal zoom dot
    el.zoomBar.querySelectorAll('.zoom-btn').forEach((btn) => {
      const z = parseFloat(btn.dataset.zoom);
      btn.classList.toggle('recommended', z === analysis.recommendedZoom);
    });

    // Show AI filter recommendation chip if different from current filter
    if (analysis.recommendedFilter !== state.recommendedFilterId) {
      state.recommendedFilterId = analysis.recommendedFilter;
      renderFilters();
    }
    if (analysis.recommendedFilter && analysis.recommendedFilter !== state.filterId) {
      const f = getFilterById(analysis.recommendedFilter);
      el.recFilterName.textContent = f.name;
      el.btnRecFilter.style.display = 'inline-flex';
    } else {
      el.btnRecFilter.style.display = 'none';
    }
  }

  function loop(nowMs) {
    requestAnimationFrame(loop);
    syncCanvasSize();

    const nowSec = nowMs * 0.001;
    const frame = getActiveFrameSource(nowSec);
    if (!frame) return;

    const filter = getFilterById(state.filterId);
    const params = mergeFilterWithRetouch(filter.params, state.exposureEV, null);
    renderer.render(frame.src, frame.w, frame.h, params, {
      zoom: state.zoom,
      mirror: frame.mirror,
      time: nowSec
    });

    // Run local CV composition analysis at ~10 Hz (zero lag!)
    if (nowMs - lastCvTime >= 100) {
      lastCvTime = nowMs;
      cvCtx.drawImage(el.camCanvas, 0, 0, cvCanvas.width, cvCanvas.height);
      const imgData = cvCtx.getImageData(0, 0, cvCanvas.width, cvCanvas.height);

      // Optional native FaceDetector (non-blocking)
      if (faceDetector && !faceBusy) {
        faceBusy = true;
        faceDetector.detect(cvCanvas).then((faces) => {
          if (faces && faces.length > 0) {
            const b = faces[0].boundingBox;
            state.detectedFace = {
              x: b.x / cvCanvas.width,
              y: b.y / cvCanvas.height,
              w: b.width / cvCanvas.width,
              h: b.height / cvCanvas.height
            };
          } else {
            state.detectedFace = null;
          }
        }).catch(() => { state.detectedFace = null; })
          .finally(() => { faceBusy = false; });
      }

      const raw = analyzeFrame(imgData.data, cvCanvas.width, cvCanvas.height, {
        photographerId: state.photographerId,
        sensorTiltDeg: state.sourceMode === 'camera' ? state.sensorTiltDeg : null,
        detectedFace: state.detectedFace
      });

      // Smooth subject dot & horizon bar with EMA
      const alpha = 0.28;
      state.smoothSubX += (raw.subject.x - state.smoothSubX) * alpha;
      state.smoothSubY += (raw.subject.y - state.smoothSubY) * alpha;
      state.smoothTilt += (raw.tiltDeg - state.smoothTilt) * alpha;

      state.lastAnalysis = Object.assign({}, raw, {
        tiltDeg: state.smoothTilt,
        subject: Object.assign({}, raw.subject, { x: state.smoothSubX, y: state.smoothSubY })
      });
      updateHUD(state.lastAnalysis);
    }

    drawAROverlay(arCtx, el.arCanvas.width, el.arCanvas.height, state.lastAnalysis, {
      showGrid: state.showGrid,
      showAR: state.showAR,
      time: nowSec
    });
  }

  // --- Capture & AI Photographer Auto-Retouch Pipeline ---
  function renderPhotoToDataURL(source, srcW, srcH, filterId, exposureEV, retouch, options) {
    const opts = options || {};
    const ratio = RATIOS[state.ratioIndex];
    const [rw, rh] = ratio === '16:9' ? [9, 16] : ratio.split(':').map(Number);
    const longEdge = 1600;
    const outW = rw >= rh ? longEdge : Math.round((longEdge * rw) / rh);
    const outH = rh > rw ? longEdge : Math.round((longEdge * rh) / rw);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outRenderer = new FilmRenderer(outCanvas);
    const filter = getFilterById(filterId);
    const params = mergeFilterWithRetouch(filter.params, exposureEV, retouch);
    outRenderer.render(source, srcW, srcH, params, {
      zoom: opts.zoom || 1,
      mirror: !!opts.mirror,
      time: Math.random() * 10
    });

    if (opts.watermark) {
      // Composite WebGL output onto 2D canvas to draw crisp watermark text
      const comp = document.createElement('canvas');
      comp.width = outW;
      comp.height = outH;
      const cctx = comp.getContext('2d');
      cctx.drawImage(outCanvas, 0, 0);
      drawWatermark(cctx, outW, outH, {
        filterName: filter.name,
        photographerName: getPhotographerById(opts.photographerId || state.photographerId).name
      });
      return comp.toDataURL('image/jpeg', 0.92);
    }
    return outCanvas.toDataURL('image/jpeg', 0.92);
  }

  async function capturePhoto() {
    const frame = getActiveFrameSource(performance.now() * 0.001);
    if (!frame) {
      showToast('请先开启相机或演示模式');
      return;
    }

    playShutterSound();
    el.shutterFlash.classList.add('fire');
    requestAnimationFrame(() => setTimeout(() => el.shutterFlash.classList.remove('fire'), 30));

    // 1. Capture clean natural original (for non-destructive Before/After & re-editing)
    const originalUrl = renderPhotoToDataURL(frame.src, frame.w, frame.h, 'natural', state.exposureEV, null, {
      zoom: state.zoom,
      mirror: frame.mirror,
      watermark: false
    });

    // 2. Compute histogram-adaptive AI Photographer retouch if enabled
    let retouch = null;
    if (state.autoRetouch) {
      cvCtx.drawImage(el.camCanvas, 0, 0, cvCanvas.width, cvCanvas.height);
      const rawPixels = cvCtx.getImageData(0, 0, cvCanvas.width, cvCanvas.height).data;
      retouch = analyzeAndComputeRetouch(rawPixels, state.photographerId);
    }

    // 3. Render final graded & retouched image
    const finalUrl = renderPhotoToDataURL(frame.src, frame.w, frame.h, state.filterId, state.exposureEV, retouch, {
      zoom: state.zoom,
      mirror: frame.mirror,
      watermark: state.watermark,
      photographerId: state.photographerId
    });

    const photographer = getPhotographerById(state.photographerId);
    const filter = getFilterById(state.filterId);
    const record = {
      id: `doka_${Date.now()}`,
      createdAt: Date.now(),
      originalUrl,
      finalUrl,
      filterId: state.filterId,
      filterName: filter.name,
      photographerId: state.photographerId,
      photographerName: photographer.name,
      score: state.lastAnalysis ? state.lastAnalysis.score : 88,
      sceneLabel: state.lastAnalysis ? state.lastAnalysis.sceneLabel : '日常',
      retouched: !!retouch
    };

    await savePhotoRecord(record);
    await refreshAlbumThumb();
    showToast(retouch ? `${photographer.name} 已精修直出 · 已存相册` : '成片已存入内置相册');
  }

  // --- Built-in Album & AI Retouch Studio ---
  async function refreshAlbumThumb() {
    state.photos = await listPhotoRecords();
    if (state.photos.length > 0) {
      const latest = state.photos[0];
      el.btnAlbum.innerHTML = `<img src="${latest.finalUrl}" alt="最新照片" /><span class="album-count">${state.photos.length}</span>`;
    } else {
      el.btnAlbum.innerHTML = '<span>相册</span>';
    }
  }

  function renderAlbumGrid() {
    state.activePhotoId = null;
    el.albumTitle.textContent = `内置相册 (${state.photos.length})`;
    if (state.photos.length === 0) {
      el.albumBody.innerHTML = '<div class="album-empty">还没有照片，去拍一张吧</div>';
      return;
    }
    el.albumBody.innerHTML = `<div class="album-grid">${state.photos.map((p) => `
      <div class="album-cell" data-id="${p.id}">
        <img src="${p.finalUrl}" alt="${p.filterName}" />
        <span class="cell-tag">${p.photographerName} · ${p.filterName}</span>
      </div>
    `).join('')}</div>`;
  }

  function openPhotoStudio(id) {
    const photo = state.photos.find((p) => p.id === id);
    if (!photo) return renderAlbumGrid();
    state.activePhotoId = id;
    el.albumTitle.textContent = `${photo.photographerName} 精修工作台`;

    el.albumBody.innerHTML = `
      <div class="studio-view">
        <div class="studio-stage" id="studioStage">
          <img id="studioImg" src="${photo.finalUrl}" alt="成片预览" />
          <span class="compare-badge" id="compareBadge">长按画面对比原图</span>
        </div>
        <div class="studio-meta">
          <span>${photo.sceneLabel} · 构图 ${photo.score}分</span>
          <span>${photo.photographerName} · ${photo.filterName}</span>
        </div>
        <div class="filter-strip" id="studioFilters">
          ${FILTERS.map((f) => `
            <button class="filter-item ${f.id === photo.filterId ? 'active' : ''}" data-sfid="${f.id}">
              <span class="filter-swatch" style="background:${f.swatch}"></span>
              <span class="filter-name">${f.name}</span>
            </button>
          `).join('')}
        </div>
        <div class="studio-actions">
          <button class="secondary-btn" id="btnStudioBack">返回列表</button>
          <button class="primary-btn" id="btnStudioDownload">保存原图</button>
          <button class="secondary-btn" id="btnStudioDelete" style="color:#f87171;">删除</button>
        </div>
      </div>
    `;

    const imgEl = document.getElementById('studioImg');
    const badge = document.getElementById('compareBadge');
    const showOrig = () => { imgEl.src = photo.originalUrl; badge.textContent = '原图 (对比中)'; };
    const showFinal = () => { imgEl.src = photo.finalUrl; badge.textContent = '长按画面对比原图'; };
    imgEl.addEventListener('pointerdown', showOrig);
    imgEl.addEventListener('pointerup', showFinal);
    imgEl.addEventListener('pointerleave', showFinal);

    document.getElementById('btnStudioBack').onclick = renderAlbumGrid;
    document.getElementById('btnStudioDownload').onclick = async () => {
      const filename = `${photo.id}_${photo.filterId}.jpg`;
      // Prefer native iOS Share Sheet ("存储图像" directly to iPhone Photos)
      try {
        const resp = await fetch(photo.finalUrl);
        const blob = await resp.blob();
        const file = new File([blob], filename, { type: 'image/jpeg' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: 'Doka Free 成片' });
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
      const a = document.createElement('a');
      a.href = photo.finalUrl;
      a.download = filename;
      a.click();
      showToast('已开始下载高清成片');
    };
    document.getElementById('btnStudioDelete').onclick = async () => {
      await deletePhotoRecord(photo.id);
      await refreshAlbumThumb();
      renderAlbumGrid();
      showToast('已删除照片');
    };

    // Non-destructive re-grade on stored original!
    document.getElementById('studioFilters').onclick = (e) => {
      const btn = e.target.closest('[data-sfid]');
      if (!btn) return;
      const newFid = btn.dataset.sfid;
      const origImg = new Image();
      origImg.onload = async () => {
        const tmp = document.createElement('canvas');
        tmp.width = 128; tmp.height = 96;
        const tctx = tmp.getContext('2d');
        tctx.drawImage(origImg, 0, 0, 128, 96);
        const retouch = analyzeAndComputeRetouch(tctx.getImageData(0, 0, 128, 96).data, photo.photographerId);
        photo.filterId = newFid;
        photo.filterName = getFilterById(newFid).name;
        photo.finalUrl = renderPhotoToDataURL(origImg, origImg.naturalWidth, origImg.naturalHeight, newFid, 0, retouch, {
          zoom: 1,
          mirror: false,
          watermark: state.watermark,
          photographerId: photo.photographerId
        });
        await savePhotoRecord(photo);
        await refreshAlbumThumb();
        openPhotoStudio(photo.id);
      };
      origImg.src = photo.originalUrl;
    };
  }

  // --- Event Wiring ---
  el.btnStartCam.onclick = startCamera;
  el.btnBackToCam.onclick = startCamera;
  el.btnDemoMode.onclick = () => enterDemoMode('portrait');
  el.btnImport.onclick = () => el.fileInput.click();
  el.btnImportOverlay.onclick = () => el.fileInput.click();
  el.fileInput.onchange = (e) => {
    loadImportedPhoto(e.target.files[0]);
    e.target.value = '';
  };

  el.btnAR.onclick = () => {
    state.showAR = !state.showAR;
    el.btnAR.classList.toggle('active', state.showAR);
    el.guidancePill.style.display = state.showAR ? '' : 'none';
  };

  el.btnRatio.onclick = () => {
    state.ratioIndex = (state.ratioIndex + 1) % RATIOS.length;
    const r = RATIOS[state.ratioIndex];
    el.btnRatio.textContent = r;
    el.viewfinder.dataset.ratio = r;
  };

  el.btnFlip.onclick = () => {
    if (state.sourceMode === 'demo') {
      const scenes = ['portrait', 'landscape', 'food', 'street'];
      const next = scenes[(scenes.indexOf(state.demoSource.sceneName) + 1) % scenes.length];
      state.demoSource.setScene(next);
      el.demoBar.querySelectorAll('[data-demo]').forEach((b) => b.classList.toggle('active', b.dataset.demo === next));
      return;
    }
    state.facingMode = state.facingMode === 'environment' ? 'user' : 'environment';
    if (state.sourceMode === 'camera') startCamera();
  };

  el.btnShutter.onclick = capturePhoto;

  el.zoomBar.onclick = (e) => {
    const btn = e.target.closest('.zoom-btn');
    if (!btn) return;
    state.zoom = parseFloat(btn.dataset.zoom);
    el.zoomBar.querySelectorAll('.zoom-btn').forEach((b) => b.classList.toggle('active', b === btn));
    applyHardwareZoomIfSupported();
  };

  el.evSlider.oninput = () => {
    state.exposureEV = parseFloat(el.evSlider.value);
    el.evValue.textContent = (state.exposureEV >= 0 ? '+' : '') + (state.exposureEV * 3).toFixed(1);
  };

  el.photographerRow.onclick = (e) => {
    const chip = e.target.closest('[data-pid]');
    if (!chip) return;
    const pid = chip.dataset.pid;
    state.photographerId = pid;
    const p = getPhotographerById(pid);
    state.filterId = p.defaultFilter;
    renderPhotographers();
    renderFilters();
    showToast(`已切换 AI 摄影师 ${p.name}（${p.role}）`);
  };

  el.filterStrip.onclick = (e) => {
    const item = e.target.closest('[data-fid]');
    if (!item) return;
    state.filterId = item.dataset.fid;
    renderFilters();
  };

  el.btnRecFilter.onclick = () => {
    if (!state.recommendedFilterId) return;
    state.filterId = state.recommendedFilterId;
    renderFilters();
    showToast(`已应用 AI 推荐：${getFilterById(state.filterId).name}`);
  };

  el.demoBar.onclick = (e) => {
    const btn = e.target.closest('[data-demo]');
    if (!btn) return;
    const scene = btn.dataset.demo;
    state.demoSource.setScene(scene);
    el.demoBar.querySelectorAll('[data-demo]').forEach((b) => b.classList.toggle('active', b === btn));
  };

  // Tap-to-focus & drag-to-pan in Demo mode
  let dragStart = null;
  el.viewfinder.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input')) return;
    const rect = el.viewfinder.getBoundingClientRect();
    el.focusRing.style.left = `${e.clientX - rect.left}px`;
    el.focusRing.style.top = `${e.clientY - rect.top}px`;
    el.focusRing.classList.add('show');
    setTimeout(() => el.focusRing.classList.remove('show'), 700);
    if (state.sourceMode === 'demo') {
      dragStart = { x: e.clientX, y: e.clientY, w: rect.width, h: rect.height };
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragStart || state.sourceMode !== 'demo') return;
    const dx = (e.clientX - dragStart.x) / dragStart.w;
    const dy = (e.clientY - dragStart.y) / dragStart.h;
    dragStart.x = e.clientX;
    dragStart.y = e.clientY;
    state.demoSource.nudge(dx, dy);
  });

  window.addEventListener('pointerup', () => { dragStart = null; });

  // Album Modal
  el.btnAlbum.onclick = async () => {
    await refreshAlbumThumb();
    renderAlbumGrid();
    el.albumModal.classList.add('open');
  };
  el.btnCloseAlbum.onclick = () => el.albumModal.classList.remove('open');
  el.albumBody.onclick = (e) => {
    const cell = e.target.closest('.album-cell');
    if (cell) openPhotoStudio(cell.dataset.id);
  };

  // Settings Modal
  el.btnSettings.onclick = () => {
    syncSettingsUI();
    el.settingsModal.classList.add('open');
  };
  el.btnCloseSettings.onclick = () => el.settingsModal.classList.remove('open');
  el.optAutoRetouch.onchange = () => { state.autoRetouch = el.optAutoRetouch.checked; savePrefs(); };
  el.optWatermark.onchange = () => { state.watermark = el.optWatermark.checked; savePrefs(); };
  el.optGrid.onchange = () => { state.showGrid = el.optGrid.checked; savePrefs(); };
  el.optSound.onchange = () => { state.sound = el.optSound.checked; savePrefs(); };

  // Keyboard shortcut: Space to shoot
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !el.albumModal.classList.contains('open') && !el.settingsModal.classList.contains('open')) {
      e.preventDefault();
      capturePhoto();
    }
  });

  // Register PWA Service Worker
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Boot
  renderPhotographers();
  renderFilters();
  syncSettingsUI();
  refreshAlbumThumb().catch(() => {});
  requestAnimationFrame(loop);
})();
