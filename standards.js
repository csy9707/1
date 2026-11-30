(function (global) {
  'use strict';

  /**
   * 精选中国工业与施工现场 HSSE 权威国标/行标条款库
   * 用于交叉校验与补全 VLM 识别出的隐患依据，防止模型漏标或编造条款号。
   */
  const STANDARDS_DB = [
    {
      id: 'ppe_helmet',
      category: '个体防护',
      keywords: ['安全帽', '未戴帽', '下颌带', '帽带', '头部防护'],
      code: 'GB 39800.1-2020 / JGJ 59-2011 第3.1.3条',
      clause: '进入施工及生产作业现场必须正确佩戴符合国家标准的安全帽，并系紧下颌带。',
      defaultSeverity: '高',
      rectification: '立即责令作业人员停止作业并正确佩戴合格安全帽、系紧下颌带，对班组开展 PPE 专项安全交底。',
      deadline: '立即整改'
    },
    {
      id: 'ppe_harness',
      category: '高处作业',
      keywords: ['安全带', '高挂低用', '未系', '登高', '悬空', '高处作业'],
      code: 'GB 30871-2022 第8.2.3条 / JGJ 80-2016 第7.1.1条',
      clause: '坠落高度基准面 2m 及以上高处作业必须系挂全身式安全带，且坚持“高挂低用”，系挂点应牢固可靠。',
      defaultSeverity: '重大',
      rectification: '立即停止高处作业，配发并规范佩戴五点式双钩安全带，设置可靠独立生命线或牢固挂点，严格执行高挂低用。',
      deadline: '立即停工整改'
    },
    {
      id: 'edge_guardrail',
      category: '高处临边',
      keywords: ['临边', '护栏', '防护栏杆', '洞口', '孔洞', '踢脚板', '挡脚板', '盖板'],
      code: 'JGJ 80-2016 第4.1.1条、第4.2.1条',
      clause: '坠落高度基准面 2m 及以上临边应设两道防护栏杆（上杆 1.2m、下杆 0.6m）及 180mm 挡脚板；洞口应设严密牢固盖板或防护围栏并挂警示牌。',
      defaultSeverity: '重大',
      rectification: '立即封闭危险区域并拉设警戒线，按标准搭设 1.2m 高双道防护栏杆、180mm 挡脚板及密目安全网，洞口加装固定承重盖板并张贴警示标识。',
      deadline: '立即整改'
    },
    {
      id: 'elec_one_switch',
      category: '临时用电',
      keywords: ['一闸多机', '一机一闸', '私拉乱接', '拖地', '电缆破损', '裸露', '插座', '接线'],
      code: 'JGJ 46-2005 第8.1.3条、第7.2.1条',
      clause: '每台用电设备必须有各自专用的开关箱，严禁用同一个开关箱直接控制 2 台及以上用电设备（含插座）；电缆线路应架空或埋地敷设，严禁沿地面明设或泡水碾压。',
      defaultSeverity: '高',
      rectification: '立即断电拆除违规接线，按“三级配电、两级保护、一机一闸一漏一箱”配置专用开关箱；破损电缆立即更换，地面拖线改为绝缘架空敷设。',
      deadline: '当日整改'
    },
    {
      id: 'elec_box',
      category: '临时用电',
      keywords: ['箱门', '接地', '保护接零', '跨接', '漏电保护', '杂物', '无锁', '未上锁', '防雨', '配电箱破损'],
      code: 'JGJ 46-2005 第8.1.11条、第8.3.4条',
      clause: '配电箱、开关箱门与箱体必须采用编织软铜线可靠电气连接（PE 接地），箱门应保持关闭上锁、有防雨措施，箱内及周围 1.5m 内严禁堆放杂物。',
      defaultSeverity: '高',
      rectification: '清理配电箱周边及箱内杂物，修复箱门跨接接地线与箱锁，补充系统接线图与巡检记录，检测漏电保护器动作参数合格。',
      deadline: '24小时内'
    },
    {
      id: 'hotwork_cylinder',
      category: '动火与气瓶',
      keywords: ['氧气瓶', '乙炔瓶', '气瓶', '防倾倒', '防震圈', '间距', '暴晒', '回火防止器'],
      code: 'GB 30871-2022 第5.2.10条 / GB 9448-1999 第10.5条',
      clause: '使用气焊、气割动火作业时，乙炔瓶应直立放置并采取防倾倒措施，氧气瓶与乙炔瓶间距不应小于 5m，二者与动火作业点间距不应小于 10m，并设防晒与回火防止器。',
      defaultSeverity: '重大',
      rectification: '立即暂停气割作业，将乙炔瓶直立固定并加装防倾倒链条、防震圈与回火防止器，调整两瓶间距 ≥5m、距动火点 ≥10m，夏季加设遮阳棚。',
      deadline: '立即整改'
    },
    {
      id: 'hotwork_permit',
      category: '动火作业',
      keywords: ['动火', '焊接', '电焊', '火花', '易燃物', '灭火器材', '看火人', '接火盆'],
      code: 'GB 30871-2022 第5.2.2条、第5.2.6条',
      clause: '动火作业前必须办理动火作业票，清除周围 10m 内可燃物或采取隔离防火毯/接火盆措施，现场配备足量有效灭火器材并设专人监护。',
      defaultSeverity: '高',
      rectification: '立即停止无防护动火，核查动火许可证，清理周边油漆/纸箱/木材等易燃物，高处焊接加装接火斗与防火毯，现场配置 2 具以上合格干粉灭火器及专职看火人。',
      deadline: '立即整改'
    },
    {
      id: 'fire_extinguisher',
      category: '消防安全',
      keywords: ['灭火器', '消防栓', '消火栓', '压力', '过期', '遮挡', '消防通道', '疏散通道', '堵塞'],
      code: 'GB 50016-2014 / GB 55037-2022 第4.1.1条 / GB 50444',
      clause: '消防通道、安全出口和消防设施前严禁堆放物品遮挡或锁闭；灭火器压力指针应在绿区、外观完好、在有效检验期内并按月点检。',
      defaultSeverity: '高',
      rectification: '立即清空消防通道与消火栓/灭火器前堆放杂物，更换压力不足或过期失效灭火器，补齐月度点检卡并保持通道标识清晰畅通。',
      deadline: '立即整改'
    },
    {
      id: 'scaffold_ladder',
      category: '脚手架与梯子',
      keywords: ['脚手架', '脚手板', '探头板', '人字梯', '直梯', '爬梯', '满铺', '连墙件', '剪刀撑'],
      code: 'GB 55023-2022 第4.4.2条 / JGJ 80-2016 第5.1条',
      clause: '作业层脚手板必须满铺、铺稳、固定严密，严禁出现探头板；便携式梯子应有防滑底脚、拉撑齐全，严禁垫高使用或站在顶端两级作业。',
      defaultSeverity: '高',
      rectification: '立即停止在缺陷脚手架/梯子上作业，补齐并绑扎固定脚手板消除探头板；更换无防滑垫或无拉杆的梯子，高度超过 2m 优先改用合格移动操作平台。',
      deadline: '立即整改'
    },
    {
      id: 'lifting_crane',
      category: '起重吊装',
      keywords: ['吊装', '起重', '吊物', '吊索', '钢丝绳', '吊钩', '防脱钩', '警戒', '站人'],
      code: 'GB/T 6067.1-2010 / GB 30871-2022 第9.2条',
      clause: '吊装作业区域必须设置警戒线并设专人监护，严禁任何人员在吊物下方停留或穿行；吊钩必须配备完好防脱钩装置，钢丝绳无断丝磨损超标。',
      defaultSeverity: '重大',
      rectification: '立即叫停吊装，疏散吊臂回转半径及吊物下方全部人员，拉设硬质/醒目警戒区，检查更换失效防脱钩卡扣与磨损吊索具。',
      deadline: '立即停工整改'
    },
    {
      id: 'confined_space',
      category: '受限空间',
      keywords: ['受限空间', '有限空间', '井下', '储罐', '通风', '气体检测', '监护人'],
      code: 'GB 30871-2022 第6.2条、第6.4条',
      clause: '进入受限空间必须严格执行“先通风、再检测、后作业”，连续监测氧含量及有毒有害/可燃气体，入口处设置专人全程监护及应急救援器材。',
      defaultSeverity: '重大',
      rectification: '立即撤出受限空间内人员，强制机械通风并使用四合一气体检测仪检测合格后重新审批作业，配齐专人监护、安全照明（≤12V/36V）与救援三脚架。',
      deadline: '立即停工整改'
    },
    {
      id: 'machinery_guard',
      category: '机械防护',
      keywords: ['防护罩', '砂轮', '切割机', '转动部位', '皮带', '联轴器', '急停'],
      code: 'GB 5083-1999 第6.1.6条 / JGJ 33-2012',
      clause: '机械设备外露的旋转、传动、切割部位必须安装牢固可靠的防护罩，严禁拆除或失效运行，急停按钮应灵敏有效。',
      defaultSeverity: '高',
      rectification: '立即停机断电挂牌，恢复或加装符合强度要求的固定/联锁防护罩，检查急停开关功能正常后方可复工。',
      deadline: '立即整改'
    },
    {
      id: 'housekeeping_chemical',
      category: '危化品与现场文明',
      keywords: ['油漆', '化学品', '危化品', '防泄漏', '托盘', '标签', 'MSDS', '堆放', '倾倒', '积水', '油污'],
      code: 'GB 15603-2022 / GB 13690 / JGJ 59-2011 第3.2条',
      clause: '危险化学品应分类专库/专柜存放，设置防泄漏托盘、安全标签与 MSDS 告知卡；作业现场物料码放整齐稳固，及时清理油污积水防滑倒绊倒。',
      defaultSeverity: '中',
      rectification: '将现场散放油漆/溶剂移至合规防爆柜或防泄漏托盘内，补贴清晰安全标签与 MSDS；整理散落物料、清理地面油污与积水。',
      deadline: '24小时内'
    }
  ];

  const SEVERITY_ORDER = { '重大': 4, '高': 3, '中': 2, '低': 1, '无': 0 };

  function normalizeSeverity(raw) {
    const s = String(raw || '').trim();
    if (/重大|极高|严重|critical/i.test(s)) return '重大';
    if (/高|较大|high/i.test(s)) return '高';
    if (/中|一般|medium/i.test(s)) return '中';
    if (/低|轻微|low/i.test(s)) return '低';
    return '中';
  }

  function matchStandard(text) {
    const hay = String(text || '');
    let best = null;
    let bestHits = 0;
    for (const rule of STANDARDS_DB) {
      let hits = 0;
      for (const kw of rule.keywords) {
        if (hay.includes(kw)) hits++;
      }
      if (hits > bestHits) {
        bestHits = hits;
        best = rule;
      }
    }
    return best;
  }

  function clampBBox(bbox) {
    if (!Array.isArray(bbox) || bbox.length !== 4) return null;
    const nums = bbox.map((v) => Number(v));
    if (nums.some((n) => !Number.isFinite(n))) return null;
    // Support either 0..1 or 0..1000 normalized boxes
    const maxVal = Math.max(...nums);
    const scale = maxVal <= 1.05 ? 1000 : 1;
    let [ymin, xmin, ymax, xmax] = nums.map((n) => Math.max(0, Math.min(1000, Math.round(n * scale))));
    if (ymax <= ymin) ymax = Math.min(1000, ymin + 120);
    if (xmax <= xmin) xmax = Math.min(1000, xmin + 120);
    return [ymin, xmin, ymax, xmax];
  }

  /**
   * 交叉校验并补全每条隐患的标准依据与整改建议
   */
  function enrichHazardsWithStandards(hazards) {
    if (!Array.isArray(hazards)) return [];
    return hazards.map((h, idx) => {
      const combinedText = `${h.title || ''} ${h.category || ''} ${h.description || ''} ${h.standardCode || ''}`;
      const matched = matchStandard(combinedText);

      // Verify if model supplied a real Chinese standard code prefix (GB / JGJ / DL / AQ / SH / HG / DB)
      const hasValidCode = /(GB|JGJ|DL|AQ|SH|HG|SY|TSG|DB)\s*[\/T\s\-]*\d{3,5}/i.test(String(h.standardCode || ''));

      const standardCode = hasValidCode
        ? String(h.standardCode).trim()
        : (matched ? matched.code : '《中华人民共和国安全生产法》第四十一条');

      const standardClause = (h.standardClause && String(h.standardClause).trim().length >= 8)
        ? String(h.standardClause).trim()
        : (matched ? matched.clause : '生产经营单位应当建立健全并落实生产安全事故隐患排查治理制度，采取技术、管理措施，及时发现并消除事故隐患。');

      const rectification = (h.rectification && String(h.rectification).trim().length >= 8)
        ? String(h.rectification).trim()
        : (matched ? matched.rectification : '立即划定警示区域，暂停风险作业，按照对应国家安全标准落实工程防护与现场管理整改，验收合格后方可复工。');

      const severity = h.severity ? normalizeSeverity(h.severity) : (matched ? matched.defaultSeverity : '中');
      const deadline = (h.deadline && String(h.deadline).trim())
        ? String(h.deadline).trim()
        : (matched ? matched.deadline : (severity === '重大' ? '立即停工整改' : severity === '高' ? '立即整改' : '24小时内'));

      return {
        index: idx + 1,
        title: String(h.title || (matched ? `${matched.category}隐患` : '现场安全隐患')).trim(),
        category: String(h.category || (matched ? matched.category : '通用安全')).trim(),
        severity,
        bbox: clampBBox(h.bbox),
        description: String(h.description || h.title || '现场存在不符合安全规范的状态或行为。').trim(),
        standardCode,
        standardClause,
        rectification,
        deadline,
        verifiedByLocalDB: !!matched
      };
    });
  }

  /**
   * 稳健解析多模态大模型返回文本（兼容 ```json 代码块、前后废话、纯 JSON）
   */
  function parseVlmResponse(rawText) {
    const text = String(rawText || '').trim();
    if (!text) {
      throw new Error('模型返回内容为空');
    }

    let jsonStr = text;
    const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) {
      jsonStr = fence[1].trim();
    } else {
      const start = text.indexOf('{');
      const end = text.lastIndexOf('}');
      if (start !== -1 && end > start) {
        jsonStr = text.slice(start, end + 1);
      }
    }

    let parsed;
    try {
      parsed = JSON.parse(jsonStr);
    } catch (err) {
      throw new Error(`模型输出非合法 JSON：${err.message}`);
    }

    const hazards = enrichHazardsWithStandards(parsed.hazards || []);
    let overallRisk = '无';
    for (const h of hazards) {
      if ((SEVERITY_ORDER[h.severity] || 0) > (SEVERITY_ORDER[overallRisk] || 0)) {
        overallRisk = h.severity;
      }
    }

    const summary = String(
      parsed.summary ||
      (hazards.length > 0
        ? `共识别出 ${hazards.length} 项现场隐患，最高风险等级：${overallRisk}`
        : '当前画面未发现明显违章或设施安全隐患，现场总体受控。')
    ).trim();

    return {
      scene: String(parsed.scene || '工业/施工现场').trim(),
      overallRisk,
      summary,
      hazards
    };
  }

  const api = {
    STANDARDS_DB,
    SEVERITY_ORDER,
    normalizeSeverity,
    matchStandard,
    clampBBox,
    enrichHazardsWithStandards,
    parseVlmResponse
  };

  global.HSSE = Object.assign(global.HSSE || {}, api);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
