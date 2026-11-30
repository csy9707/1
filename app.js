(function () {
  'use strict';

  const {
    STANDARDS_DB,
    PROVIDERS,
    DEMO_SCENES,
    getProviderById,
    analyzeWithVLM,
    renderDemoSceneCanvas,
    analyzeDemoScene,
    drawHazardBoxes,
    generateNoticeImage,
    buildLedgerCsv
  } = window.HSSE;

  // --- IndexedDB Ledger Storage ---
  const DB_NAME = 'HSSEGuardLedgerDB';
  const STORE = 'records';

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function putRecord(rec) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(rec);
      tx.oncomplete = () => resolve(rec);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getAllRecords() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => b.createdAt - a.createdAt));
      req.onerror = () => reject(req.error);
    });
  }

  async function removeRecord(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // --- App State ---
  const state = {
    sourceMode: 'idle', // 'camera' | 'demo' | 'image' | 'idle'
    stream: null,
    demoSceneId: DEMO_SCENES[0].id,
    demoCanvas: null,
    importedImg: null,
    frozenImage: null, // frozen snapshot while viewing results
    analyzing: false,
    autoScan: false,
    autoTimer: null,
    voiceEnabled: true,
    currentRecord: null,
    records: [],
    ledgerTab: 'ledger',
    config: {
      providerId: 'zhipu',
      apiKey: '',
      customModel: '',
      customEndpoint: '',
      focusNote: ''
    }
  };

  try {
    const saved = JSON.parse(localStorage.getItem('hsse_guard_cfg') || '{}');
    Object.assign(state.config, saved);
  } catch (_) {}

  function saveConfig() {
    try {
      localStorage.setItem('hsse_guard_cfg', JSON.stringify(state.config));
    } catch (_) {}
  }

  // --- DOM Elements ---
  const el = {
    video: document.getElementById('liveVideo'),
    stageWrap: document.getElementById('stageWrap'),
    stageCanvas: document.getElementById('stageCanvas'),
    overlayCanvas: document.getElementById('overlayCanvas'),
    scanLine: document.getElementById('scanLine'),
    statusDot: document.getElementById('statusDot'),
    statusLabel: document.getElementById('statusLabel'),
    engineStatusText: document.getElementById('engineStatusText'),
    startOverlay: document.getElementById('startOverlay'),
    startMsg: document.getElementById('startMsg'),
    demoStrip: document.getElementById('demoStrip'),
    resultPanel: document.getElementById('resultPanel'),
    resultTitle: document.getElementById('resultTitle'),
    resultRiskBadge: document.getElementById('resultRiskBadge'),
    resultSummary: document.getElementById('resultSummary'),
    locationInput: document.getElementById('locationInput'),
    hazardList: document.getElementById('hazardList'),
    ledgerCount: document.getElementById('ledgerCount'),
    btnStartCam: document.getElementById('btnStartCam'),
    btnDemoStart: document.getElementById('btnDemoStart'),
    btnImportStart: document.getElementById('btnImportStart'),
    btnInspect: document.getElementById('btnInspect'),
    btnAutoScan: document.getElementById('btnAutoScan'),
    btnVoice: document.getElementById('btnVoice'),
    btnSettings: document.getElementById('btnSettings'),
    btnLedger: document.getElementById('btnLedger'),
    btnImport: document.getElementById('btnImport'),
    btnResumeLive: document.getElementById('btnResumeLive'),
    btnExportNotice: document.getElementById('btnExportNotice'),
    btnCloseResult: document.getElementById('btnCloseResult'),
    fileInput: document.getElementById('fileInput'),
    toast: document.getElementById('toast'),
    settingsModal: document.getElementById('settingsModal'),
    btnCloseSettings: document.getElementById('btnCloseSettings'),
    cfgProvider: document.getElementById('cfgProvider'),
    providerHint: document.getElementById('providerHint'),
    cfgApiKey: document.getElementById('cfgApiKey'),
    cfgModel: document.getElementById('cfgModel'),
    cfgEndpoint: document.getElementById('cfgEndpoint'),
    customEndpointField: document.getElementById('customEndpointField'),
    cfgFocus: document.getElementById('cfgFocus'),
    ledgerModal: document.getElementById('ledgerModal'),
    btnCloseLedger: document.getElementById('btnCloseLedger'),
    btnExportCsv: document.getElementById('btnExportCsv'),
    tabLedger: document.getElementById('tabLedger'),
    tabStandards: document.getElementById('tabStandards'),
    ledgerContent: document.getElementById('ledgerContent')
  };

  const stageCtx = el.stageCanvas.getContext('2d');
  const overlayCtx = el.overlayCanvas.getContext('2d');

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2600);
  }

  function speakAlert(text) {
    if (!state.voiceEnabled || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      u.rate = 1.08;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  function updateEngineBadge() {
    const p = getProviderById(state.config.providerId);
    if (state.config.apiKey.trim()) {
      el.engineStatusText.textContent = `${p.name} · 已就绪`;
      el.engineStatusText.style.color = '#10b981';
    } else {
      el.engineStatusText.textContent = '未填 Key（可免费填智谱/Gemini 或用演示）';
      el.engineStatusText.style.color = '#f59e0b';
    }
  }

  function setStatus(label, kind) {
    el.statusLabel.textContent = label;
    el.statusDot.className = 'status-dot' + (kind ? ` ${kind}` : '');
  }

  // --- Stage Sizing & Render Loop ---
  function syncCanvasSize() {
    const rect = el.stageWrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(240, Math.round(rect.width * dpr));
    const h = Math.max(240, Math.round(rect.height * dpr));
    if (el.stageCanvas.width !== w || el.stageCanvas.height !== h) {
      el.stageCanvas.width = w;
      el.stageCanvas.height = h;
      el.overlayCanvas.width = w;
      el.overlayCanvas.height = h;
      if (state.currentRecord) {
        drawHazardBoxes(overlayCtx, w, h, state.currentRecord.hazards);
      }
    }
  }

  function drawCover(ctx, src, sw, sh, dw, dh) {
    if (!sw || !sh || !dw || !dh) return;
    const scale = Math.max(dw / sw, dh / sh);
    const nw = sw * scale;
    const nh = sh * scale;
    const dx = (dw - nw) * 0.5;
    const dy = (dh - nh) * 0.5;
    ctx.drawImage(src, dx, dy, nw, nh);
  }

  function renderLoop() {
    requestAnimationFrame(renderLoop);
    syncCanvasSize();
    const w = el.stageCanvas.width;
    const h = el.stageCanvas.height;

    if (state.frozenImage) {
      drawCover(stageCtx, state.frozenImage, state.frozenImage.naturalWidth || state.frozenImage.width, state.frozenImage.naturalHeight || state.frozenImage.height, w, h);
      return;
    }

    if (state.sourceMode === 'camera' && el.video.readyState >= 2) {
      drawCover(stageCtx, el.video, el.video.videoWidth, el.video.videoHeight, w, h);
    } else if (state.sourceMode === 'demo' && state.demoCanvas) {
      drawCover(stageCtx, state.demoCanvas, state.demoCanvas.width, state.demoCanvas.height, w, h);
    } else if (state.sourceMode === 'image' && state.importedImg) {
      drawCover(stageCtx, state.importedImg, state.importedImg.naturalWidth, state.importedImg.naturalHeight, w, h);
    }
  }

  // --- Camera / Demo / Import Sources ---
  async function startCamera() {
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      el.startMsg.textContent = '当前浏览器无法调用摄像头，可点「免 Key 演示现场」或「相册导入照片」立即体验。';
      el.startOverlay.classList.remove('hidden');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1200 } },
        audio: false
      });
      state.stream = stream;
      el.video.srcObject = stream;
      await el.video.play();
      state.sourceMode = 'camera';
      state.frozenImage = null;
      el.startOverlay.classList.add('hidden');
      el.demoStrip.classList.remove('visible');
      el.btnResumeLive.style.display = 'none';
      overlayCtx.clearRect(0, 0, el.overlayCanvas.width, el.overlayCanvas.height);
      setStatus('实时取景 · 对准部位点「识别隐患」');
    } catch (_) {
      el.startMsg.textContent = '未获取相机权限，可直接用「免 Key 演示现场」或「相册导入照片」。';
      el.startOverlay.classList.remove('hidden');
    }
  }

  function stopCamera() {
    if (state.stream) {
      state.stream.getTracks().forEach((t) => t.stop());
      state.stream = null;
    }
  }

  function enterDemoMode(sceneId) {
    stopCamera();
    state.sourceMode = 'demo';
    state.demoSceneId = sceneId || DEMO_SCENES[0].id;
    state.demoCanvas = renderDemoSceneCanvas(state.demoSceneId, 900, 1200);
    state.frozenImage = null;
    el.startOverlay.classList.add('hidden');
    el.demoStrip.classList.add('visible');
    el.btnResumeLive.style.display = 'none';
    overlayCtx.clearRect(0, 0, el.overlayCanvas.width, el.overlayCanvas.height);
    renderDemoStrip();
    setStatus('演示现场 · 点击「识别隐患」测试诊断');
  }

  function renderDemoStrip() {
    el.demoStrip.innerHTML = DEMO_SCENES.map((s) => `
      <button class="demo-chip ${s.id === state.demoSceneId ? 'active' : ''}" data-demo="${s.id}">${s.label}</button>
    `).join('') + '<button class="demo-chip" id="btnDemoToCam">切真机镜头</button>';
  }

  function importPhoto(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        stopCamera();
        state.importedImg = img;
        state.sourceMode = 'image';
        state.frozenImage = null;
        el.startOverlay.classList.add('hidden');
        el.demoStrip.classList.remove('visible');
        el.btnResumeLive.style.display = 'none';
        overlayCtx.clearRect(0, 0, el.overlayCanvas.width, el.overlayCanvas.height);
        setStatus('照片已导入 · 正在自动识别…');
        runInspection();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  // --- Capture Current Stage as Compressed JPEG for Fast VLM Upload ---
  function captureStageDataUrl() {
    const cap = document.createElement('canvas');
    const maxEdge = 1024;
    const sw = el.stageCanvas.width;
    const sh = el.stageCanvas.height;
    const scale = Math.min(1, maxEdge / Math.max(sw, sh));
    cap.width = Math.round(sw * scale);
    cap.height = Math.round(sh * scale);
    cap.getContext('2d').drawImage(el.stageCanvas, 0, 0, cap.width, cap.height);
    return cap.toDataURL('image/jpeg', 0.84);
  }

  // --- Core Hazard Inspection Pipeline ---
  async function runInspection(isAuto) {
    if (state.analyzing) return;
    if (state.sourceMode === 'idle') {
      enterDemoMode(DEMO_SCENES[0].id);
    }

    state.analyzing = true;
    el.btnInspect.disabled = true;
    el.btnInspect.textContent = 'AI 识别中…';
    el.scanLine.classList.add('active');
    setStatus('正在识别现场隐患与匹配国标…', 'busy');

    const snapshotUrl = captureStageDataUrl();

    try {
      let result;
      if (state.sourceMode === 'demo' && !state.config.apiKey.trim()) {
        // Short realistic scan delay in zero-key demo mode
        await new Promise((r) => setTimeout(r, 750));
        result = analyzeDemoScene(state.demoSceneId);
      } else {
        result = await analyzeWithVLM(snapshotUrl, state.config);
      }

      const record = {
        id: `YH-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${String(Date.now()).slice(-4)}`,
        createdAt: Date.now(),
        imageUrl: snapshotUrl,
        scene: result.scene,
        location: result.scene,
        overallRisk: result.overallRisk,
        summary: result.summary,
        hazards: result.hazards,
        closed: false
      };

      state.currentRecord = record;

      // Freeze snapshot when manual inspect (in auto-scan keep live view rolling while drawing boxes)
      if (!isAuto) {
        const frozen = new Image();
        frozen.onload = () => {
          state.frozenImage = frozen;
          el.btnResumeLive.style.display = state.sourceMode === 'camera' ? 'inline-block' : 'none';
        };
        frozen.src = snapshotUrl;
      }

      drawHazardBoxes(overlayCtx, el.overlayCanvas.width, el.overlayCanvas.height, record.hazards);
      renderResultPanel(record);

      // Save to IndexedDB ledger whenever hazards found (or always on manual check)
      if (!isAuto || record.hazards.length > 0) {
        await putRecord(record);
        await refreshLedgerCount();
      }

      if (record.hazards.length > 0) {
        const high = record.overallRisk === '重大' || record.overallRisk === '高';
        setStatus(`识别到 ${record.hazards.length} 项隐患（最高：${record.overallRisk}）`, high ? 'danger' : 'busy');
        if (high) {
          if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
          speakAlert(`发现${record.overallRisk}风险隐患，${record.hazards[0].title}，请${record.hazards[0].deadline}`);
        }
      } else {
        setStatus('当前画面未发现明显安全隐患');
      }
    } catch (err) {
      setStatus('识别失败 · 请检查模型配置', 'danger');
      showToast(err.message || '识别请求失败');
      if (!state.config.apiKey.trim()) {
        el.settingsModal.classList.add('open');
      }
    } finally {
      state.analyzing = false;
      el.btnInspect.disabled = false;
      el.btnInspect.textContent = '识别隐患';
      el.scanLine.classList.remove('active');
    }
  }

  function renderResultPanel(record) {
    el.resultPanel.classList.add('visible');
    el.resultTitle.textContent = `${record.scene} · ${record.hazards.length} 项隐患`;
    el.resultRiskBadge.textContent = record.overallRisk === '无' ? '安全受控' : `${record.overallRisk}风险`;
    el.resultRiskBadge.className = `risk-badge risk-${record.overallRisk}`;
    el.resultSummary.textContent = record.summary;
    el.locationInput.value = record.location || record.scene;

    if (record.hazards.length === 0) {
      el.hazardList.innerHTML = '<div class="hint-text" style="color:#6ee7b7;">未检出明显违章行为或设施缺陷。</div>';
      return;
    }

    el.hazardList.innerHTML = record.hazards.map((h, i) => `
      <div class="hazard-card sev-${h.severity}">
        <div class="hazard-top">
          <span class="hazard-title">#${i + 1} [${h.severity} · ${h.category}] ${h.title}</span>
          <span class="hazard-deadline">${h.deadline}</span>
        </div>
        <div class="hazard-desc">${h.description}</div>
        <div class="hazard-std"><strong>依据标准：</strong>${h.standardCode}<br/>${h.standardClause}</div>
        <div class="hazard-fix"><strong>整改建议：</strong>${h.rectification}</div>
      </div>
    `).join('');
  }

  function resumeLiveView() {
    state.frozenImage = null;
    el.btnResumeLive.style.display = 'none';
    el.resultPanel.classList.remove('visible');
    overlayCtx.clearRect(0, 0, el.overlayCanvas.width, el.overlayCanvas.height);
    setStatus('就绪 · 对准下一个隐患部位');
  }

  // --- Export Rectification Notice PNG (Native iOS Share Sheet + Download Fallback) ---
  async function exportNoticeForRecord(record) {
    if (!record) return;
    showToast('正在生成高清隐患整改通知单…');
    try {
      const dataUrl = await generateNoticeImage(record);
      const filename = `${record.id}_整改通知单.png`;
      try {
        const resp = await fetch(dataUrl);
        const blob = await resp.blob();
        const file = new File([blob], filename, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: `隐患整改通知单 ${record.id}` });
          return;
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      a.click();
      showToast('整改通知单已生成下载');
    } catch (err) {
      showToast('生成整改单失败：' + err.message);
    }
  }

  // --- Ledger & Built-in Standards Modal ---
  async function refreshLedgerCount() {
    state.records = await getAllRecords();
    el.ledgerCount.textContent = String(state.records.length);
  }

  function renderLedgerBody() {
    el.tabLedger.classList.toggle('active', state.ledgerTab === 'ledger');
    el.tabStandards.classList.toggle('active', state.ledgerTab === 'standards');

    if (state.ledgerTab === 'standards') {
      el.ledgerContent.innerHTML = STANDARDS_DB.map((s) => `
        <div class="hazard-card sev-${s.defaultSeverity}">
          <div class="hazard-top">
            <span class="hazard-title">${s.category}</span>
            <span class="hazard-deadline">默认：${s.defaultSeverity}风险 · ${s.deadline}</span>
          </div>
          <div class="hazard-std"><strong>${s.code}</strong><br/>${s.clause}</div>
          <div class="hazard-fix"><strong>标准整改措施：</strong>${s.rectification}</div>
        </div>
      `).join('');
      return;
    }

    if (state.records.length === 0) {
      el.ledgerContent.innerHTML = '<div class="hint-text" style="text-align:center;padding:36px 0;">暂无巡检记录，去现场拍一张试试吧</div>';
      return;
    }

    el.ledgerContent.innerHTML = state.records.map((r) => {
      const dt = new Date(r.createdAt).toLocaleString('zh-CN', { hour12: false });
      return `
        <div class="ledger-card" data-rid="${r.id}">
          <div class="ledger-row">
            <img class="ledger-thumb" src="${r.imageUrl}" alt="现场图" />
            <div class="ledger-info">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                <span class="ledger-title">${r.location || r.scene}</span>
                <span class="risk-badge risk-${r.overallRisk}">${r.overallRisk}</span>
              </div>
              <div class="ledger-meta">${r.id} · ${dt}</div>
              <div class="ledger-meta">${r.hazards.length} 项隐患 · ${r.closed ? '✅ 已闭环' : '🟠 待整改'}</div>
            </div>
          </div>
          <div class="ledger-btns">
            <button class="mini-btn warn" data-act="view">查看标注</button>
            <button class="mini-btn" data-act="notice">导出整改单</button>
            <button class="mini-btn ok" data-act="toggle">${r.closed ? '标为待整改' : '标记已闭环'}</button>
            <button class="mini-btn del" data-act="delete">删除</button>
          </div>
        </div>
      `;
    }).join('');
  }

  // --- Settings Modal Setup ---
  function initSettingsForm() {
    el.cfgProvider.innerHTML = PROVIDERS.map((p) => `<option value="${p.id}">${p.name}</option>`).join('');
    el.cfgProvider.value = state.config.providerId;
    syncProviderFields(false);
    el.cfgApiKey.value = state.config.apiKey || '';
    el.cfgFocus.value = state.config.focusNote || '';
  }

  function syncProviderFields(resetDefaults) {
    const p = getProviderById(el.cfgProvider.value);
    el.providerHint.textContent = p.keyHint;
    el.customEndpointField.style.display = p.id === 'custom' ? 'flex' : 'none';
    if (resetDefaults) {
      el.cfgModel.value = p.model;
      el.cfgEndpoint.value = p.endpoint;
    } else {
      el.cfgModel.value = state.config.customModel || p.model;
      el.cfgEndpoint.value = state.config.customEndpoint || p.endpoint;
    }
  }

  // --- Event Wiring ---
  el.btnStartCam.onclick = startCamera;
  el.btnDemoStart.onclick = () => enterDemoMode(DEMO_SCENES[0].id);
  el.btnImportStart.onclick = () => el.fileInput.click();
  el.btnImport.onclick = () => el.fileInput.click();
  el.fileInput.onchange = (e) => {
    importPhoto(e.target.files[0]);
    e.target.value = '';
  };

  el.demoStrip.onclick = (e) => {
    if (e.target.id === 'btnDemoToCam') return startCamera();
    const chip = e.target.closest('[data-demo]');
    if (!chip) return;
    enterDemoMode(chip.dataset.demo);
    el.resultPanel.classList.remove('visible');
  };

  el.btnInspect.onclick = () => runInspection(false);
  el.btnResumeLive.onclick = resumeLiveView;
  el.btnCloseResult.onclick = resumeLiveView;

  el.locationInput.oninput = async () => {
    if (!state.currentRecord) return;
    state.currentRecord.location = el.locationInput.value.trim() || state.currentRecord.scene;
    await putRecord(state.currentRecord);
  };

  el.btnExportNotice.onclick = () => exportNoticeForRecord(state.currentRecord);

  el.btnAutoScan.onclick = () => {
    state.autoScan = !state.autoScan;
    el.btnAutoScan.classList.toggle('active', state.autoScan);
    clearInterval(state.autoTimer);
    if (state.autoScan) {
      if (state.sourceMode === 'idle') enterDemoMode(DEMO_SCENES[0].id);
      showToast('自动巡检已开启：每 4 秒自动抓拍识别');
      state.autoTimer = setInterval(() => {
        if (!state.analyzing && !el.settingsModal.classList.contains('open') && !el.ledgerModal.classList.contains('open')) {
          runInspection(true);
        }
      }, 4000);
    } else {
      showToast('已关闭自动巡检');
    }
  };

  el.btnVoice.classList.add('active');
  el.btnVoice.onclick = () => {
    state.voiceEnabled = !state.voiceEnabled;
    el.btnVoice.classList.toggle('active', state.voiceEnabled);
    showToast(state.voiceEnabled ? '已开启高风险语音播报' : '已关闭语音播报');
  };

  el.btnSettings.onclick = () => {
    initSettingsForm();
    el.settingsModal.classList.add('open');
  };

  el.cfgProvider.onchange = () => syncProviderFields(true);

  el.btnCloseSettings.onclick = () => {
    const p = getProviderById(el.cfgProvider.value);
    state.config.providerId = p.id;
    state.config.apiKey = el.cfgApiKey.value.trim();
    state.config.customModel = el.cfgModel.value.trim() === p.model ? '' : el.cfgModel.value.trim();
    state.config.customEndpoint = p.id === 'custom' ? el.cfgEndpoint.value.trim() : '';
    state.config.focusNote = el.cfgFocus.value.trim();
    saveConfig();
    updateEngineBadge();
    el.settingsModal.classList.remove('open');
    showToast('模型配置已保存到本机');
  };

  el.btnLedger.onclick = async () => {
    await refreshLedgerCount();
    renderLedgerBody();
    el.ledgerModal.classList.add('open');
  };

  el.btnCloseLedger.onclick = () => el.ledgerModal.classList.remove('open');
  el.tabLedger.onclick = () => { state.ledgerTab = 'ledger'; renderLedgerBody(); };
  el.tabStandards.onclick = () => { state.ledgerTab = 'standards'; renderLedgerBody(); };

  el.ledgerContent.onclick = async (e) => {
    const btn = e.target.closest('[data-act]');
    const card = e.target.closest('[data-rid]');
    if (!btn || !card) return;
    const rec = state.records.find((r) => r.id === card.dataset.rid);
    if (!rec) return;

    const act = btn.dataset.act;
    if (act === 'view') {
      state.currentRecord = rec;
      const img = new Image();
      img.onload = () => {
        state.frozenImage = img;
        el.startOverlay.classList.add('hidden');
        el.btnResumeLive.style.display = state.sourceMode === 'camera' ? 'inline-block' : 'none';
        drawHazardBoxes(overlayCtx, el.overlayCanvas.width, el.overlayCanvas.height, rec.hazards);
        renderResultPanel(rec);
        el.ledgerModal.classList.remove('open');
      };
      img.src = rec.imageUrl;
    } else if (act === 'notice') {
      exportNoticeForRecord(rec);
    } else if (act === 'toggle') {
      rec.closed = !rec.closed;
      await putRecord(rec);
      await refreshLedgerCount();
      renderLedgerBody();
    } else if (act === 'delete') {
      await removeRecord(rec.id);
      await refreshLedgerCount();
      renderLedgerBody();
      showToast('已删除台账记录');
    }
  };

  el.btnExportCsv.onclick = () => {
    if (state.records.length === 0) {
      showToast('台账为空，暂无可导出记录');
      return;
    }
    const csv = buildLedgerCsv(state.records);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `安巡眼_隐患台账_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('已导出 Excel 台账（CSV）');
  };

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Boot
  updateEngineBadge();
  refreshLedgerCount().catch(() => {});
  requestAnimationFrame(renderLoop);
})();
