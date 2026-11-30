(function (global) {
  'use strict';

  const FILTERS = [
    {
      id: 'doka_portrait',
      name: 'Doka 人像',
      tag: '清透肤色',
      swatch: 'linear-gradient(135deg, #f3d5c0, #c89680)',
      params: {
        exposure: 0.06,
        contrast: 1.04,
        saturation: 0.96,
        warmth: 0.08,
        tint: 0.04,
        fade: 0.03,
        grain: 0.035,
        vignette: 0.16,
        halation: 0.12,
        shadowTint: [0.02, 0.01, 0.04],
        highlightTint: [0.05, 0.03, 0.01],
        mono: 0
      }
    },
    {
      id: 'kodak_portra',
      name: 'Kodak 400',
      tag: '暖调胶片',
      swatch: 'linear-gradient(135deg, #e7c294, #9f6b49)',
      params: {
        exposure: 0.05,
        contrast: 1.07,
        saturation: 0.94,
        warmth: 0.14,
        tint: 0.02,
        fade: 0.055,
        grain: 0.06,
        vignette: 0.22,
        halation: 0.1,
        shadowTint: [0.02, 0.025, 0.015],
        highlightTint: [0.07, 0.045, 0.01],
        mono: 0
      }
    },
    {
      id: 'fuji_chrome',
      name: 'Fuji CC',
      tag: '经典正片',
      swatch: 'linear-gradient(135deg, #648c8a, #2d444d)',
      params: {
        exposure: 0.0,
        contrast: 1.14,
        saturation: 0.84,
        warmth: -0.05,
        tint: -0.02,
        fade: 0.035,
        grain: 0.05,
        vignette: 0.24,
        halation: 0.05,
        shadowTint: [0.0, 0.035, 0.045],
        highlightTint: [0.03, 0.025, 0.01],
        mono: 0
      }
    },
    {
      id: 'fuji_neg',
      name: 'Fuji NC',
      tag: '街头负片',
      swatch: 'linear-gradient(135deg, #52796f, #b56576)',
      params: {
        exposure: -0.02,
        contrast: 1.18,
        saturation: 0.92,
        warmth: -0.02,
        tint: 0.05,
        fade: 0.04,
        grain: 0.075,
        vignette: 0.28,
        halation: 0.08,
        shadowTint: [0.0, 0.045, 0.04],
        highlightTint: [0.06, 0.02, 0.02],
        mono: 0
      }
    },
    {
      id: 'agfa_vista',
      name: 'Agfa 400',
      tag: '通透日系',
      swatch: 'linear-gradient(135deg, #74b9d8, #f2b880)',
      params: {
        exposure: 0.08,
        contrast: 1.06,
        saturation: 1.08,
        warmth: -0.06,
        tint: 0.03,
        fade: 0.045,
        grain: 0.05,
        vignette: 0.14,
        halation: 0.09,
        shadowTint: [0.01, 0.025, 0.055],
        highlightTint: [0.04, 0.035, 0.02],
        mono: 0
      }
    },
    {
      id: 'kodak_gold',
      name: 'Gold 200',
      tag: '落日复古',
      swatch: 'linear-gradient(135deg, #f4a261, #7f4f24)',
      params: {
        exposure: 0.03,
        contrast: 1.11,
        saturation: 1.05,
        warmth: 0.22,
        tint: -0.01,
        fade: 0.05,
        grain: 0.065,
        vignette: 0.25,
        halation: 0.14,
        shadowTint: [0.035, 0.02, 0.0],
        highlightTint: [0.09, 0.055, 0.0],
        mono: 0
      }
    },
    {
      id: 'cinestill_800t',
      name: 'Cine 800T',
      tag: '电影夜景',
      swatch: 'linear-gradient(135deg, #2b6cb0, #e53e3e)',
      params: {
        exposure: 0.02,
        contrast: 1.16,
        saturation: 1.04,
        warmth: -0.18,
        tint: 0.04,
        fade: 0.03,
        grain: 0.08,
        vignette: 0.3,
        halation: 0.26,
        shadowTint: [0.0, 0.045, 0.08],
        highlightTint: [0.09, 0.025, 0.01],
        mono: 0
      }
    },
    {
      id: 'ilford_hp5',
      name: 'HP5 黑白',
      tag: '纪实银盐',
      swatch: 'linear-gradient(135deg, #d4d4d8, #18181b)',
      params: {
        exposure: 0.02,
        contrast: 1.24,
        saturation: 0.0,
        warmth: 0.0,
        tint: 0.0,
        fade: 0.05,
        grain: 0.095,
        vignette: 0.32,
        halation: 0.06,
        shadowTint: [0.01, 0.01, 0.012],
        highlightTint: [0.02, 0.02, 0.018],
        mono: 1
      }
    },
    {
      id: 'natural',
      name: '原图直出',
      tag: '真实还原',
      swatch: 'linear-gradient(135deg, #e5e7eb, #6b7280)',
      params: {
        exposure: 0.0,
        contrast: 1.0,
        saturation: 1.0,
        warmth: 0.0,
        tint: 0.0,
        fade: 0.0,
        grain: 0.0,
        vignette: 0.0,
        halation: 0.0,
        shadowTint: [0, 0, 0],
        highlightTint: [0, 0, 0],
        mono: 0
      }
    }
  ];

  const PHOTOGRAPHERS = [
    {
      id: 'romy',
      name: 'Romy',
      role: 'AI 人像',
      initial: 'R',
      color: '#f5b895',
      rule: 'thirds_upper',
      defaultFilter: 'doka_portrait',
      preferredZoom: 2,
      retouch: { exposureBias: 0.05, contrastBoost: 0.04, satBoost: -0.02, warmthBias: 0.04, halationBoost: 0.06 }
    },
    {
      id: 'nick',
      name: 'Nick',
      role: 'AI 风景',
      initial: 'N',
      color: '#6ee7b7',
      rule: 'horizon_thirds',
      defaultFilter: 'fuji_chrome',
      preferredZoom: 1,
      retouch: { exposureBias: 0.0, contrastBoost: 0.1, satBoost: 0.06, warmthBias: 0.01, halationBoost: 0.02 }
    },
    {
      id: 'mina',
      name: 'Mina',
      role: '美食静物',
      initial: 'M',
      color: '#fcd34d',
      rule: 'golden_center',
      defaultFilter: 'kodak_gold',
      preferredZoom: 2,
      retouch: { exposureBias: 0.04, contrastBoost: 0.08, satBoost: 0.08, warmthBias: 0.07, halationBoost: 0.04 }
    },
    {
      id: 'koji',
      name: 'Koji',
      role: '扫街人文',
      initial: 'K',
      color: '#93c5fd',
      rule: 'dynamic_thirds',
      defaultFilter: 'fuji_neg',
      preferredZoom: 1,
      retouch: { exposureBias: -0.02, contrastBoost: 0.14, satBoost: -0.04, warmthBias: -0.02, halationBoost: 0.05 }
    }
  ];

  function getFilterById(id) {
    return FILTERS.find((f) => f.id === id) || FILTERS[0];
  }

  function getPhotographerById(id) {
    return PHOTOGRAPHERS.find((p) => p.id === id) || PHOTOGRAPHERS[0];
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  /**
   * Computes histogram-adaptive AI retouch adjustments from raw pixel data.
   * Keeps skin/mood natural while fixing under/over exposure, dull contrast, and color cast.
   */
  function analyzeAndComputeRetouch(rgba, photographerId) {
    const photographer = getPhotographerById(photographerId);
    const totalPixels = Math.max(1, rgba.length / 4);
    let sumR = 0, sumG = 0, sumB = 0, sumL = 0;
    const hist = new Uint32Array(256);

    for (let i = 0; i < rgba.length; i += 4) {
      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];
      sumR += r;
      sumG += g;
      sumB += b;
      const lum = Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b));
      sumL += lum;
      hist[lum]++;
    }

    const meanR = sumR / totalPixels / 255;
    const meanG = sumG / totalPixels / 255;
    const meanB = sumB / totalPixels / 255;
    const meanL = sumL / totalPixels / 255;

    // 5th and 95th percentile luminance for dynamic range evaluation
    let acc = 0, p05 = 0, p95 = 255;
    const loTarget = totalPixels * 0.05;
    const hiTarget = totalPixels * 0.95;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= loTarget && p05 === 0) p05 = i;
      if (acc >= hiTarget) { p95 = i; break; }
    }
    const dynamicRange = (p95 - p05) / 255;

    // Target balanced midtone around 0.48
    const autoExposure = clamp((0.48 - meanL) * 0.55, -0.22, 0.24) + photographer.retouch.exposureBias;
    // Boost contrast gently if image is flat
    const flatBoost = dynamicRange < 0.58 ? (0.58 - dynamicRange) * 0.35 : 0;
    const autoContrast = clamp(1.0 + flatBoost + photographer.retouch.contrastBoost, 0.95, 1.28);

    // Gentle gray-world color cast neutralization (capped so sunsets/warm rooms stay authentic)
    const autoWarmth = clamp((meanB - meanR) * 0.25, -0.09, 0.09) + photographer.retouch.warmthBias;
    const avgRB = (meanR + meanB) * 0.5;
    const autoTint = clamp((avgRB - meanG) * 0.18, -0.05, 0.05);

    return {
      photographer: photographer.name,
      exposure: Number(autoExposure.toFixed(3)),
      contrast: Number(autoContrast.toFixed(3)),
      saturation: Number(clamp(1.0 + photographer.retouch.satBoost, 0.8, 1.2).toFixed(3)),
      warmth: Number(autoWarmth.toFixed(3)),
      tint: Number(autoTint.toFixed(3)),
      halation: photographer.retouch.halationBoost,
      stats: {
        meanL: Number(meanL.toFixed(3)),
        dynamicRange: Number(dynamicRange.toFixed(3))
      }
    };
  }

  function mergeFilterWithRetouch(baseParams, extraExposure, retouch) {
    const p = Object.assign({}, baseParams);
    p.exposure = clamp((p.exposure || 0) + (extraExposure || 0) + (retouch ? retouch.exposure : 0), -0.7, 0.7);
    if (retouch) {
      p.contrast = clamp((p.contrast || 1) * retouch.contrast, 0.7, 1.5);
      p.saturation = p.mono > 0.5 ? 0 : clamp((p.saturation || 1) * retouch.saturation, 0, 1.45);
      p.warmth = clamp((p.warmth || 0) + retouch.warmth, -0.4, 0.45);
      p.tint = clamp((p.tint || 0) + retouch.tint, -0.2, 0.2);
      p.halation = clamp((p.halation || 0) + retouch.halation, 0, 0.45);
    }
    return p;
  }

  const VERT_SRC = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      v_uv.y = 1.0 - v_uv.y;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const FRAG_SRC = `
    precision mediump float;
    varying vec2 v_uv;

    uniform sampler2D u_tex;
    uniform vec2 u_uvScale;
    uniform float u_mirror;
    uniform float u_time;

    uniform float u_exposure;
    uniform float u_contrast;
    uniform float u_saturation;
    uniform float u_warmth;
    uniform float u_tint;
    uniform float u_fade;
    uniform float u_grain;
    uniform float u_vignette;
    uniform float u_halation;
    uniform float u_mono;
    uniform vec3 u_shadowTint;
    uniform vec3 u_highlightTint;

    float hash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec3 applyFilmCurve(vec3 c, float contrast) {
      // Soft filmic shoulder + contrast around mid-grey
      vec3 x = clamp(c, 0.0, 1.0);
      vec3 s = x * x * (3.0 - 2.0 * x);
      return mix(x, s, clamp((contrast - 1.0) * 1.45, 0.0, 0.85)) * (1.0 + (contrast - 1.0) * 0.18);
    }

    void main() {
      vec2 uv = (v_uv - 0.5) * u_uvScale + 0.5;
      if (u_mirror > 0.5) uv.x = 1.0 - uv.x;
      uv = clamp(uv, 0.001, 0.999);

      vec3 col = texture2D(u_tex, uv).rgb;

      // Subtle halation glow on bright highlights (CineStill / Portra bloom)
      if (u_halation > 0.01) {
        vec2 off = vec2(0.0035, 0.0035);
        vec3 b = (
          texture2D(u_tex, clamp(uv + vec2(off.x, 0.0), 0.0, 1.0)).rgb +
          texture2D(u_tex, clamp(uv - vec2(off.x, 0.0), 0.0, 1.0)).rgb +
          texture2D(u_tex, clamp(uv + vec2(0.0, off.y), 0.0, 1.0)).rgb +
          texture2D(u_tex, clamp(uv - vec2(0.0, off.y), 0.0, 1.0)).rgb
        ) * 0.25;
        float bright = smoothstep(0.72, 1.0, max(b.r, max(b.g, b.b)));
        col += b * vec3(1.0, 0.78, 0.68) * bright * u_halation * 0.65;
      }

      // Exposure
      col *= pow(2.0, u_exposure * 1.5);

      // White balance warmth & tint
      col.r *= (1.0 + u_warmth * 0.32 + u_tint * 0.12);
      col.g *= (1.0 - u_tint * 0.14);
      col.b *= (1.0 - u_warmth * 0.34 + u_tint * 0.10);

      // Filmic tone curve
      col = applyFilmCurve(col, u_contrast);

      // Luminance & saturation / monochrome
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      if (u_mono > 0.5) {
        // Classic panchromatic B&W response (slight red-channel lift for clean skin)
        float bw = dot(col, vec3(0.36, 0.52, 0.12));
        col = vec3(bw);
      } else {
        col = mix(vec3(lum), col, u_saturation);
      }

      // Shadow & highlight split toning
      float shadowMask = pow(1.0 - clamp(lum, 0.0, 1.0), 1.8);
      float highMask = pow(clamp(lum, 0.0, 1.0), 1.8);
      col += u_shadowTint * shadowMask * 0.85;
      col += u_highlightTint * highMask * 0.75;

      // Film matte black lift (fade)
      col = col * (1.0 - u_fade) + vec3(u_fade * 0.75);

      // Fine silver-halide organic film grain (stronger in midtones)
      if (u_grain > 0.001) {
        float g = (hash(v_uv * 900.0 + fract(u_time) * 73.1) - 0.5) * 2.0;
        float midWeight = 1.0 - abs(lum - 0.5) * 1.1;
        col += vec3(g * u_grain * (0.55 + midWeight * 0.65));
      }

      // Natural lens vignette
      if (u_vignette > 0.001) {
        float d = distance(v_uv, vec2(0.5));
        float vig = smoothstep(0.36, 0.88, d);
        col *= (1.0 - vig * u_vignette);
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `;

  class FilmRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = null;
      this.ctx2d = null;
      this.program = null;
      this.texture = null;
      this.uniforms = {};
      this.init();
    }

    init() {
      const opts = { preserveDrawingBuffer: true, antialias: false, alpha: false };
      const gl = this.canvas.getContext('webgl', opts) || this.canvas.getContext('experimental-webgl', opts);
      if (!gl) {
        this.ctx2d = this.canvas.getContext('2d');
        return;
      }
      this.gl = gl;

      const vs = this._compile(gl.VERTEX_SHADER, VERT_SRC);
      const fs = this._compile(gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) {
        this.gl = null;
        this.ctx2d = this.canvas.getContext('2d');
        return;
      }

      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        this.gl = null;
        this.ctx2d = this.canvas.getContext('2d');
        return;
      }
      this.program = prog;
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      this.texture = tex;

      const names = [
        'u_tex', 'u_uvScale', 'u_mirror', 'u_time',
        'u_exposure', 'u_contrast', 'u_saturation', 'u_warmth',
        'u_tint', 'u_fade', 'u_grain', 'u_vignette', 'u_halation',
        'u_mono', 'u_shadowTint', 'u_highlightTint'
      ];
      for (const n of names) {
        this.uniforms[n] = gl.getUniformLocation(prog, n);
      }
    }

    _compile(type, src) {
      const gl = this.gl;
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        return null;
      }
      return sh;
    }

    render(source, sourceWidth, sourceHeight, params, options) {
      const opts = options || {};
      const zoom = Math.max(0.5, opts.zoom || 1);
      const mirror = opts.mirror ? 1.0 : 0.0;
      const time = opts.time || 0;
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      if (!cw || !ch || !sourceWidth || !sourceHeight) return;

      // Compute cover UV scale (so aspect ratio matches cleanly without stretch)
      const srcAspect = sourceWidth / sourceHeight;
      const dstAspect = cw / ch;
      let scaleX = 1.0;
      let scaleY = 1.0;
      if (srcAspect > dstAspect) {
        scaleX = dstAspect / srcAspect;
      } else {
        scaleY = srcAspect / dstAspect;
      }
      // Digital zoom crop (zoom=0.5 acts as widest 1.0 if hardware wide not supported)
      const effectiveZoom = zoom < 1 ? 1.0 : zoom;
      scaleX /= effectiveZoom;
      scaleY /= effectiveZoom;

      if (this.gl && this.program) {
        const gl = this.gl;
        gl.viewport(0, 0, cw, ch);
        gl.useProgram(this.program);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

        gl.uniform1i(this.uniforms.u_tex, 0);
        gl.uniform2f(this.uniforms.u_uvScale, scaleX, scaleY);
        gl.uniform1f(this.uniforms.u_mirror, mirror);
        gl.uniform1f(this.uniforms.u_time, time);

        gl.uniform1f(this.uniforms.u_exposure, params.exposure || 0);
        gl.uniform1f(this.uniforms.u_contrast, params.contrast || 1);
        gl.uniform1f(this.uniforms.u_saturation, params.saturation ?? 1);
        gl.uniform1f(this.uniforms.u_warmth, params.warmth || 0);
        gl.uniform1f(this.uniforms.u_tint, params.tint || 0);
        gl.uniform1f(this.uniforms.u_fade, params.fade || 0);
        gl.uniform1f(this.uniforms.u_grain, params.grain || 0);
        gl.uniform1f(this.uniforms.u_vignette, params.vignette || 0);
        gl.uniform1f(this.uniforms.u_halation, params.halation || 0);
        gl.uniform1f(this.uniforms.u_mono, params.mono || 0);

        const st = params.shadowTint || [0, 0, 0];
        const ht = params.highlightTint || [0, 0, 0];
        gl.uniform3f(this.uniforms.u_shadowTint, st[0], st[1], st[2]);
        gl.uniform3f(this.uniforms.u_highlightTint, ht[0], ht[1], ht[2]);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (this.ctx2d) {
        // Fallback 2D renderer
        const ctx = this.ctx2d;
        const sw = sourceWidth * scaleX;
        const sh = sourceHeight * scaleY;
        const sx = (sourceWidth - sw) * 0.5;
        const sy = (sourceHeight - sh) * 0.5;
        ctx.save();
        if (mirror > 0.5) {
          ctx.translate(cw, 0);
          ctx.scale(-1, 1);
        }
        const bright = 1 + (params.exposure || 0) * 0.9;
        const sat = params.mono > 0.5 ? 0 : (params.saturation ?? 1);
        ctx.filter = `brightness(${bright}) contrast(${params.contrast || 1}) saturate(${sat})`;
        ctx.drawImage(source, sx, sy, sw, sh, 0, 0, cw, ch);
        ctx.restore();
      }
    }
  }

  /**
   * Optional minimal Doka-style subtle corner film watermark (OFF by default).
   */
  function drawWatermark(ctx, width, height, meta) {
    const pad = Math.round(Math.min(width, height) * 0.036);
    const fontSize = Math.max(12, Math.round(Math.min(width, height) * 0.022));
    ctx.save();
    ctx.font = `500 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Mono", monospace`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 6;
    const leftText = `DOKA FREE · ${meta.filterName} · ${meta.photographerName}`;
    const rightText = meta.dateText || new Date().toISOString().slice(0, 10).replace(/-/g, '.');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(leftText, pad, height - pad);
    ctx.textAlign = 'right';
    ctx.fillText(rightText, width - pad, height - pad);
    ctx.restore();
  }

  const api = {
    FILTERS,
    PHOTOGRAPHERS,
    getFilterById,
    getPhotographerById,
    analyzeAndComputeRetouch,
    mergeFilterWithRetouch,
    FilmRenderer,
    drawWatermark
  };

  global.Doka = Object.assign(global.Doka || {}, api);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
