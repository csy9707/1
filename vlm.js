(function (global) {
  'use strict';

  const PROVIDERS = [
    {
      id: 'zhipu',
      name: '智谱 GLM-4V-Flash（免费）',
      protocol: 'openai',
      endpoint: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      model: 'glm-4v-flash',
      keyHint: '在 bigmodel.cn 控制台免费申请 API Key（glm-4v-flash 免费调用）'
    },
    {
      id: 'siliconflow',
      name: '硅基流动 Qwen2.5-VL',
      protocol: 'openai',
      endpoint: 'https://api.siliconflow.cn/v1/chat/completions',
      model: 'Qwen/Qwen2.5-VL-72B-Instruct',
      keyHint: '在 cloud.siliconflow.cn 注册即送免费额度，支持高精度 72B 视觉模型'
    },
    {
      id: 'dashscope',
      name: '通义千问 Qwen-VL-Max',
      protocol: 'openai',
      endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
      model: 'qwen-vl-max-latest',
      keyHint: '阿里云百炼 dashscope.console.aliyun.com 申请 API Key'
    },
    {
      id: 'gemini',
      name: 'Google Gemini 2.5 Flash',
      protocol: 'gemini',
      endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
      model: 'gemini-2.5-flash',
      keyHint: '在 aistudio.google.com 免费获取 Gemini API Key（定位框极其精准）'
    },
    {
      id: 'custom',
      name: '自定义 OpenAI 兼容接口',
      protocol: 'openai',
      endpoint: 'https://api.openai.com/v1/chat/completions',
      model: 'gpt-4o-mini',
      keyHint: '支持任意 OpenAI Vision 兼容中转站、豆包方舟或本地 Ollama 网关'
    }
  ];

  function getProviderById(id) {
    return PROVIDERS.find((p) => p.id === id) || PROVIDERS[0];
  }

  function buildSystemPrompt(focusNote) {
    const extra = focusNote && focusNote.trim() ? `\n本次巡检重点关注：${focusNote.trim()}` : '';
    return `你是一名资深中国注册安全工程师（HSSE 隐患排查专家），精通《施工现场临时用电安全技术规范》(JGJ 46-2005)、《建筑施工高处作业安全技术规范》(JGJ 80-2016)、《建筑施工安全检查标准》(JGJ 59-2011)、《危险化学品企业特殊作业安全规范》(GB 30871-2022)、《建筑防火通用规范》(GB 55037-2022)、《个体防护装备配备规范》(GB 39800.1-2020)、《建筑与市政施工现场安全卫生与职业健康通用规范》(GB 55034-2022)等国家与行业标准。

请仔细审视现场照片，精准识别所有可见的安全隐患（不编造画面中不存在的隐患；若画面完全合规安全，hazards 返回空数组）。${extra}

必须严格只输出以下 JSON 对象（不要输出任何 Markdown 之外的解释文字）：
{
  "scene": "现场场景简述（如：配电区域/高处临边/动火作业点/消防通道）",
  "summary": "一句话总体安全评估",
  "hazards": [
    {
      "title": "隐患简短名称（10字内，如：配电箱一闸多机）",
      "category": "类别（如：临时用电/高处临边/动火与气瓶/消防安全/个体防护/起重吊装/机械防护/现场文明）",
      "severity": "重大 或 高 或 中 或 低",
      "bbox": [ymin, xmin, ymax, xmax],
      "description": "具体现场问题客观描述（结合画面细节）",
      "standardCode": "准确的中国国家或行业标准编号及条款号（如：JGJ 46-2005 第8.1.3条）",
      "standardClause": "该标准条款的核心要求原文要点",
      "rectification": "具体可落地的现场整改措施（步骤清晰）",
      "deadline": "建议整改时限（如：立即停工整改 / 立即整改 / 24小时内）"
    }
  ]
}
注意：bbox 坐标使用 0 到 1000 的整数比例 [ymin, xmin, ymax, xmax]，精准框住隐患所在部位。`;
  }

  /**
   * 调用多模态视觉大模型分析现场照片
   */
  async function analyzeWithVLM(imageDataUrl, config) {
    const provider = getProviderById(config.providerId);
    const apiKey = (config.apiKey || '').trim();
    if (!apiKey) {
      throw new Error('请先在右上角「模型设置」填入 API Key，或切换到「演示现场」免 Key 体验。');
    }

    const endpoint = (config.customEndpoint || provider.endpoint).trim();
    const model = (config.customModel || provider.model).trim();
    const systemPrompt = buildSystemPrompt(config.focusNote);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);

    try {
      let rawText = '';

      if (provider.protocol === 'gemini') {
        const base64 = imageDataUrl.replace(/^data:image\/\w+;base64,/, '');
        const url = `${endpoint.replace('{model}', encodeURIComponent(model))}?key=${encodeURIComponent(apiKey)}`;
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{
              role: 'user',
              parts: [
                { text: '请识别这张现场照片中的安全隐患，按要求输出 JSON。' },
                { inlineData: { mimeType: 'image/jpeg', data: base64 } }
              ]
            }],
            generationConfig: {
              temperature: 0.15,
              responseMimeType: 'application/json'
            }
          })
        });
        if (!resp.ok) {
          const errText = await resp.text().catch(() => '');
          throw new Error(`Gemini API 错误 (${resp.status})：${errText.slice(0, 180)}`);
        }
        const data = await resp.json();
        rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      } else {
        // OpenAI-compatible Vision Chat Completions (智谱 GLM-4V / 硅基流动 / 通义千问 / OpenAI / Ollama)
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
          },
          signal: controller.signal,
          body: JSON.stringify({
            model,
            temperature: 0.15,
            max_tokens: 1600,
            messages: [
              { role: 'system', content: systemPrompt },
              {
                role: 'user',
                content: [
                  { type: 'text', text: '请识别这张现场照片中的安全隐患，严格返回 JSON。' },
                  { type: 'image_url', image_url: { url: imageDataUrl } }
                ]
              }
            ]
          })
        });
        if (!resp.ok) {
          const errText = await resp.text().catch(() => '');
          throw new Error(`模型 API 错误 (${resp.status})：${errText.slice(0, 180)}`);
        }
        const data = await resp.json();
        const content = data?.choices?.[0]?.message?.content;
        rawText = Array.isArray(content)
          ? content.map((c) => c.text || '').join('\n')
          : String(content || '');
      }

      return global.HSSE.parseVlmResponse(rawText);
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('识别请求超时（45秒），请检查网络或更换响应更快的视觉模型。');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  // --- Built-in Demo Industrial Hazard Scenes (Zero-Key Instant Preview) ---
  const DEMO_SCENES = [
    {
      id: 'demo_elec',
      label: '临电配电箱',
      scene: '施工临时配电区域',
      summary: '发现 2 项临时用电高风险隐患：开关箱一闸多机私拉乱接、电缆拖地浸泡积水，需当日整改。',
      hazards: [
        {
          title: '开关箱一闸多机且箱门敞开',
          category: '临时用电',
          severity: '高',
          bbox: [180, 180, 560, 560],
          description: '单个三级开关箱同一断路器下并联接入 3 条用电回路，箱门敞开未上锁且缺少门体 PE 跨接软铜线。',
          standardCode: 'JGJ 46-2005 第8.1.3条、第8.1.11条',
          standardClause: '每台用电设备必须有各自专用的开关箱，严禁用同一个开关箱直接控制 2 台及以上用电设备（含插座）；配电箱门应与箱体可靠电气连接并保持锁闭。',
          rectification: '立即断电拆改违规并线，严格按“一机一闸一漏一箱”配置专用开关箱；修复箱门跨接接地线与箱锁并补全接线系统图。',
          deadline: '立即整改'
        },
        {
          title: '动力电缆直接拖地涉水敷设',
          category: '临时用电',
          severity: '高',
          bbox: [640, 120, 890, 860],
          description: '黑色橡套电缆直接拖放于潮湿积水地面，存在车辆碾压及绝缘破损漏电触电风险。',
          standardCode: 'JGJ 46-2005 第7.2.1条',
          standardClause: '电缆线路应采用埋地或架空敷设，严禁沿地面明设，并应避免机械损伤和介质腐蚀。',
          rectification: '将拖地电缆改用绝缘挂钩沿墙架空敷设（高度 ≥2.5m），跨通道处穿钢管埋地保护，清理地面作业积水。',
          deadline: '当日整改'
        }
      ]
    },
    {
      id: 'demo_height',
      label: '高处临边作业',
      scene: '二层平台临边作业面',
      summary: '发现 2 项高处作业重大隐患：临边防护栏杆缺失、作业人员未系安全带，必须立即停工整改。',
      hazards: [
        {
          title: '高处作业未系挂安全带',
          category: '高处作业',
          severity: '重大',
          bbox: [210, 420, 620, 680],
          description: '作业人员处于坠落高度超过 2m 的临边平台边缘作业，未佩戴全身式安全带且未设置生命线挂点。',
          standardCode: 'GB 30871-2022 第8.2.3条 / JGJ 80-2016 第7.1.1条',
          standardClause: '坠落高度基准面 2m 及以上高处作业必须系挂全身式安全带，且坚持“高挂低用”，挂点牢固可靠。',
          rectification: '立即叫停作业并撤离危险边缘，配发五点式双钩安全带，在上方牢固钢梁架设独立钢丝绳生命线，验收合格后复工。',
          deadline: '立即停工整改'
        },
        {
          title: '临边防护栏杆及挡脚板缺失',
          category: '高处临边',
          severity: '重大',
          bbox: [560, 80, 820, 920],
          description: '平台临边仅拉设一条塑料警戒带，缺少 1.2m 双道硬质防护栏杆与 180mm 挡脚板，极易发生高处坠落及落物伤人。',
          standardCode: 'JGJ 80-2016 第4.1.1条、第4.3.1条',
          standardClause: '临边作业应设置上杆离地 1.2m、下杆 0.6m 的硬质防护栏杆及不低于 180mm 的挡脚板，并挂密目式安全立网封闭。',
          rectification: '立即使用 Φ48mm 钢管搭设标准双道红白警示护栏并安装 180mm 挡脚板，外侧满挂密目安全网。',
          deadline: '立即停工整改'
        }
      ]
    },
    {
      id: 'demo_hotwork',
      label: '气瓶动火作业',
      scene: '厂房金属气割动火点',
      summary: '发现 2 项动火与气瓶重大隐患：氧气乙炔瓶间距不足且无防倾倒、周边堆放易燃物，需立即停火整改。',
      hazards: [
        {
          title: '氧气乙炔瓶混放间距不足 5m 且无防倾倒',
          category: '动火与气瓶',
          severity: '重大',
          bbox: [240, 140, 780, 440],
          description: '蓝色氧气瓶与白色乙炔瓶紧贴并排摆放（间距不足 0.5m），未安装防倾倒链条与防震圈，存在倾倒撞击燃爆风险。',
          standardCode: 'GB 30871-2022 第5.2.10条',
          standardClause: '气焊、气割动火作业时，乙炔瓶应直立放置并采取防倾倒措施，氧气瓶与乙炔瓶间距不应小于 5m，二者与动火点间距不应小于 10m。',
          rectification: '立即关闭气瓶阀门停止气割，将两瓶分离至 ≥5m 并均装入带防倾倒铁链的气瓶小车，补齐防震圈与回火防止器，距动火点 ≥10m。',
          deadline: '立即停工整改'
        },
        {
          title: '动火点下方堆放油漆桶等易燃物',
          category: '动火作业',
          severity: '高',
          bbox: [580, 560, 860, 890],
          description: '气割火花飞溅区正下方堆放未清理的油漆桶与纸箱，且现场未见配套灭火器材。',
          standardCode: 'GB 30871-2022 第5.2.6条',
          standardClause: '动火点周围或其下方如有可燃物、空洞、窨井等，应检查分析并采取清理或封盖等措施；现场应配备足量消防器材。',
          rectification: '彻底清理动火点周边 10m 内全部油漆桶与纸箱，铺设阻燃防火毯并现场配置 2 具合格 4kg 干粉灭火器及专职看火人。',
          deadline: '立即整改'
        }
      ]
    },
    {
      id: 'demo_fire',
      label: '消防通道阻塞',
      scene: '车间安全出口与消防器材点',
      summary: '发现 2 项消防高风险隐患：安全疏散通道堆货堵塞、灭火器被遮挡，需立即清理恢复畅通。',
      hazards: [
        {
          title: '安全出口与消防疏散通道堆物堵塞',
          category: '消防安全',
          severity: '高',
          bbox: [360, 220, 840, 740],
          description: '绿色安全出口标志下方通道被木托盘与纸箱占压超过 70% 宽度，紧急疏散时极易造成踩踏受阻。',
          standardCode: 'GB 55037-2022 第4.1.1条 / GB 50016-2014',
          standardClause: '安全出口、疏散通道和消防车通道必须保持畅通，严禁占用、堵塞或锁闭。',
          rectification: '立即将全部托盘与纸箱清运至指定仓储区，重新施划黄色禁占标线，纳入班组每日巡检红线项。',
          deadline: '立即整改'
        },
        {
          title: '干粉灭火器被货箱遮挡且缺月检卡',
          category: '消防安全',
          severity: '中',
          bbox: [560, 760, 860, 930],
          description: '灭火器放置于杂物箱后方难以快速取用，瓶体未悬挂当月点检记录卡。',
          standardCode: 'GB 50444-2008 第5.2.1条',
          standardClause: '灭火器配置点应位置明显、便于取用，不得影响安全疏散，并按月检查压力、铅封及有效期。',
          rectification: '移走遮挡物将灭火器置于显眼定位箱内，核查压力表在绿区并补挂当月点检签字卡。',
          deadline: '24小时内'
        }
      ]
    }
  ];

  function renderDemoSceneCanvas(sceneId, width, height) {
    const c = document.createElement('canvas');
    c.width = width || 900;
    c.height = height || 1200;
    const ctx = c.getContext('2d');
    const w = c.width;
    const h = c.height;

    // Industrial concrete wall & floor backdrop
    const wall = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    wall.addColorStop(0, '#363b42');
    wall.addColorStop(1, '#4b525c');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, w, h * 0.72);

    const floor = ctx.createLinearGradient(0, h * 0.72, 0, h);
    floor.addColorStop(0, '#2a2e33');
    floor.addColorStop(1, '#1b1e22');
    ctx.fillStyle = floor;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);

    // Subtle tile/concrete grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 2;
    for (let y = 120; y < h * 0.72; y += 120) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    if (sceneId === 'demo_elec') {
      // Distribution box (door ajar, tangled wires)
      ctx.fillStyle = '#d97706';
      ctx.fillRect(w * 0.21, h * 0.20, w * 0.30, h * 0.33);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(w * 0.23, h * 0.22, w * 0.26, h * 0.29);
      // Breakers inside
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(w * 0.27, h * 0.27, w * 0.14, h * 0.09);
      // Multiple tangled wires coming from ONE breaker (一闸多机)
      const wireColors = ['#ef4444', '#facc15', '#3b82f6', '#111827'];
      wireColors.forEach((col, i) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(w * 0.33, h * 0.36);
        ctx.bezierCurveTo(w * (0.28 + i * 0.08), h * 0.56, w * (0.15 + i * 0.19), h * 0.68, w * (0.16 + i * 0.22), h * 0.80);
        ctx.stroke();
      });
      // Puddle on floor + black power cable running through water
      ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.beginPath();
      ctx.ellipse(w * 0.52, h * 0.80, w * 0.34, h * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(w * 0.14, h * 0.78);
      ctx.quadraticCurveTo(w * 0.48, h * 0.86, w * 0.84, h * 0.75);
      ctx.stroke();
      // Warning bolt symbol
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText('⚡ 三级箱(一闸多机)', w * 0.21, h * 0.18);
    } else if (sceneId === 'demo_height') {
      // Sky outside open edge
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.68);
      sky.addColorStop(0, '#2c5385');
      sky.addColorStop(1, '#7ea8cf');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.68);
      // Concrete slab edge (no guardrail!)
      ctx.fillStyle = '#6b7280';
      ctx.fillRect(w * 0.08, h * 0.66, w * 0.84, h * 0.12);
      ctx.fillStyle = '#4b5563';
      ctx.fillRect(w * 0.08, h * 0.78, w * 0.84, h * 0.22);
      // Flimsy red/white caution tape instead of steel railing
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 8;
      ctx.setLineDash([28, 18]);
      ctx.beginPath();
      ctx.moveTo(w * 0.09, h * 0.60);
      ctx.quadraticCurveTo(w * 0.50, h * 0.65, w * 0.91, h * 0.59);
      ctx.stroke();
      ctx.setLineDash([]);
      // Worker standing right at open edge without safety harness
      const wx = w * 0.55;
      const wy = h * 0.36;
      ctx.fillStyle = '#facc15'; // hard hat
      ctx.beginPath(); ctx.arc(wx, wy - 45, 36, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e5b293';
      ctx.beginPath(); ctx.arc(wx, wy - 32, 28, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2563eb'; // jacket without harness straps
      ctx.fillRect(wx - 44, wy, 88, 130);
      ctx.fillStyle = '#1f2937'; // legs
      ctx.fillRect(wx - 38, wy + 130, 30, 145);
      ctx.fillRect(wx + 8, wy + 130, 30, 145);
    } else if (sceneId === 'demo_hotwork') {
      // Oxygen (blue) & Acetylene (white) cylinders standing tightly together without chain!
      ctx.fillStyle = '#0284c7';
      ctx.beginPath(); ctx.roundRect(w * 0.18, h * 0.29, w * 0.10, h * 0.45, 36); ctx.fill();
      ctx.fillStyle = '#e5e7eb';
      ctx.beginPath(); ctx.roundRect(w * 0.30, h * 0.31, w * 0.10, h * 0.43, 36); ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('氧气', w * 0.195, h * 0.50);
      ctx.fillText('乙炔', w * 0.315, h * 0.50);
      // Welding sparks
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#fb923c';
        const sx = w * 0.68 + (Math.sin(i * 7.3) * 140);
        const sy = h * 0.45 + (Math.cos(i * 4.1) * 110);
        ctx.beginPath(); ctx.arc(sx, sy, 4 + (i % 4), 0, Math.PI * 2); ctx.fill();
      }
      // Flammable paint buckets & cardboard boxes directly below sparks
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(w * 0.60, h * 0.64, w * 0.12, h * 0.16);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(w * 0.74, h * 0.61, w * 0.14, h * 0.19);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('油漆', w * 0.625, h * 0.73);
      ctx.fillText('纸箱', w * 0.775, h * 0.72);
    } else {
      // Green exit door & sign
      ctx.fillStyle = '#334155';
      ctx.fillRect(w * 0.30, h * 0.22, w * 0.36, h * 0.50);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(w * 0.36, h * 0.14, w * 0.24, h * 0.06);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('安全出口 EXIT', w * 0.38, h * 0.18);
      // Stacked cardboard crates blocking exit
      ctx.fillStyle = '#a16207';
      ctx.fillRect(w * 0.25, h * 0.48, w * 0.26, h * 0.29);
      ctx.fillStyle = '#854d0e';
      ctx.fillRect(w * 0.46, h * 0.40, w * 0.24, h * 0.37);
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 3;
      ctx.strokeRect(w * 0.25, h * 0.48, w * 0.26, h * 0.29);
      ctx.strokeRect(w * 0.46, h * 0.40, w * 0.24, h * 0.37);
      // Partially occluded red fire extinguisher in corner
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.roundRect(w * 0.79, h * 0.59, w * 0.09, h * 0.22, 24); ctx.fill();
      ctx.fillStyle = '#111';
      ctx.fillRect(w * 0.815, h * 0.56, w * 0.04, h * 0.04);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(w * 0.74, h * 0.67, w * 0.10, h * 0.15);
    }

    return c;
  }

  function analyzeDemoScene(sceneId) {
    const item = DEMO_SCENES.find((s) => s.id === sceneId) || DEMO_SCENES[0];
    return {
      scene: item.scene,
      overallRisk: item.hazards.some((h) => h.severity === '重大') ? '重大' : '高',
      summary: item.summary,
      hazards: global.HSSE.enrichHazardsWithStandards(item.hazards)
    };
  }

  const api = {
    PROVIDERS,
    DEMO_SCENES,
    getProviderById,
    buildSystemPrompt,
    analyzeWithVLM,
    renderDemoSceneCanvas,
    analyzeDemoScene
  };

  global.HSSE = Object.assign(global.HSSE || {}, api);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
