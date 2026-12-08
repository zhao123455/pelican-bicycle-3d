import * as THREE from 'three';

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  return { canvas, ctx };
}

function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true, anisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * 确定性伪随机，保证每次加载木纹/羽毛纹理质感一致
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 风化雪松木栈道纹理（颜色 + 凹凸）
 */
export function createWoodPlankTextures() {
  const w = 512;
  const h = 256;
  const rng = mulberry32(104729);
  const { canvas: cColor, ctx } = makeCanvas(w, h);
  const { canvas: cBump, ctx: bCtx } = makeCanvas(w, h);

  // 温暖的海滨雪松底色
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#c69a6b');
  grad.addColorStop(0.5, '#cfa575');
  grad.addColorStop(1, '#c09364');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // 细腻纵向木纹纤维
  for (let i = 0; i < 160; i++) {
    const y = rng() * h;
    const thickness = 0.8 + rng() * 2.8;
    const dark = rng() > 0.45;
    ctx.strokeStyle = dark
      ? `rgba(88, 56, 28, ${0.06 + rng() * 0.14})`
      : `rgba(240, 214, 178, ${0.05 + rng() * 0.11})`;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    const waveAmp = 1.5 + rng() * 5;
    const waveFreq = 0.008 + rng() * 0.015;
    const phase = rng() * Math.PI * 2;
    for (let x = 0; x <= w; x += 16) {
      const yy = y + Math.sin(x * waveFreq + phase) * waveAmp;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();

    bCtx.strokeStyle = dark
      ? `rgba(40, 40, 40, ${0.15 + rng() * 0.2})`
      : `rgba(215, 215, 215, ${0.12 + rng() * 0.16})`;
    bCtx.lineWidth = thickness;
    bCtx.stroke();
  }

  // 木节
  for (let k = 0; k < 3; k++) {
    const kx = 80 + rng() * (w - 160);
    const ky = 45 + rng() * (h - 90);
    const krx = 18 + rng() * 24;
    const kry = 6 + rng() * 9;
    const kGrad = ctx.createRadialGradient(kx, ky, 1, kx, ky, krx);
    kGrad.addColorStop(0, 'rgba(68, 42, 20, 0.52)');
    kGrad.addColorStop(0.55, 'rgba(98, 64, 34, 0.25)');
    kGrad.addColorStop(1, 'rgba(98, 64, 34, 0)');
    ctx.save();
    ctx.translate(kx, ky);
    ctx.scale(1, kry / krx);
    ctx.fillStyle = kGrad;
    ctx.beginPath();
    ctx.arc(0, 0, krx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 微微泛白的盐雾磨砂边角
  ctx.fillStyle = 'rgba(246, 236, 220, 0.12)';
  ctx.fillRect(0, 0, w, 10);
  ctx.fillRect(0, h - 10, w, 10);

  // 轻微暗边勾缝
  ctx.fillStyle = 'rgba(55, 34, 18, 0.28)';
  ctx.fillRect(0, 0, w, 3);
  ctx.fillRect(0, h - 3, w, 3);

  bCtx.fillStyle = '#242424';
  bCtx.fillRect(0, 0, w, 4);
  bCtx.fillRect(0, h - 4, w, 4);

  return {
    map: finalizeTexture(cColor, { srgb: true }),
    bumpMap: finalizeTexture(cBump, { srgb: false }),
  };
}

/**
 * 藤编车篮纹理（温暖蜜糖藤条交错编织 + 深度凹凸）
 */
export function createWickerTextures() {
  const size = 256;
  const { canvas: cColor, ctx } = makeCanvas(size, size);
  const { canvas: cBump, ctx: bCtx } = makeCanvas(size, size);

  ctx.fillStyle = '#734b26';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, 0, size, size);

  const cols = 8;
  const rows = 16;
  const cw = size / cols;
  const ch = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const over = (r + c) % 2 === 0;
      const x = c * cw;
      const y = r * ch;

      if (over) {
        const g = ctx.createLinearGradient(x, y, x + cw, y);
        g.addColorStop(0, '#996839');
        g.addColorStop(0.5, '#d7a569');
        g.addColorStop(1, '#996839');
        ctx.fillStyle = g;
        ctx.fillRect(x + 1, y + 1.5, cw - 2, ch - 3);

        const bg = bCtx.createLinearGradient(x, y, x + cw, y);
        bg.addColorStop(0, '#707070');
        bg.addColorStop(0.5, '#f2f2f2');
        bg.addColorStop(1, '#707070');
        bCtx.fillStyle = bg;
        bCtx.fillRect(x + 1, y + 1.5, cw - 2, ch - 3);
      } else {
        const g = ctx.createLinearGradient(x, y, x, y + ch);
        g.addColorStop(0, '#82552b');
        g.addColorStop(0.5, '#be8c53');
        g.addColorStop(1, '#82552b');
        ctx.fillStyle = g;
        ctx.fillRect(x + 2, y + 0.5, cw - 4, ch - 1);

        const bg = bCtx.createLinearGradient(x, y, x, y + ch);
        bg.addColorStop(0, '#555555');
        bg.addColorStop(0.5, '#b8b8b8');
        bg.addColorStop(1, '#555555');
        bCtx.fillStyle = bg;
        bCtx.fillRect(x + 2, y + 0.5, cw - 4, ch - 1);
      }
    }
  }

  return {
    map: finalizeTexture(cColor, { repeatX: 3, repeatY: 1.5, srgb: true }),
    bumpMap: finalizeTexture(cBump, { repeatX: 3, repeatY: 1.5, srgb: false }),
  };
}

/**
 * 复古白边气球轮胎纹理（炭黑胎面 + 奶油白边胎壁 + 胎纹凹凸）
 */
export function createTireTextures() {
  const w = 512;
  const h = 256;
  const { canvas: cColor, ctx } = makeCanvas(w, h);
  const { canvas: cBump, ctx: bCtx } = makeCanvas(w, h);

  // TorusGeometry 默认 v ∈ [0, 1] 绕管截面一圈：
  // v=0 和 v=1 在外圆胎冠，v=0.5 在内圆轮圈侧，v=0.25 和 v=0.75 在左右胎壁
  ctx.fillStyle = '#25282e';
  ctx.fillRect(0, 0, w, h);

  // 经典复古奶油白壁条带（位于左右侧面）
  const drawWall = (centerY) => {
    ctx.fillStyle = '#efe6d2';
    ctx.fillRect(0, centerY - 24, w, 48);
    ctx.fillStyle = '#d6c8ad';
    ctx.fillRect(0, centerY - 26, w, 3);
    ctx.fillRect(0, centerY + 23, w, 3);
  };
  drawWall(h * 0.28);
  drawWall(h * 0.72);

  // 胎纹凹凸（人字形巡航花纹）
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, w, h);
  bCtx.strokeStyle = '#d8d8d8';
  bCtx.lineWidth = 5;
  const step = 16;
  for (let x = 0; x < w + step; x += step) {
    // 顶部胎冠 (y 靠近 0 与 h)
    bCtx.beginPath();
    bCtx.moveTo(x - 6, 0);
    bCtx.lineTo(x + 4, 34);
    bCtx.moveTo(x - 6, h);
    bCtx.lineTo(x + 4, h - 34);
    bCtx.stroke();
  }

  return {
    map: finalizeTexture(cColor, { repeatX: 6, repeatY: 1, srgb: true }),
    bumpMap: finalizeTexture(cBump, { repeatX: 6, repeatY: 1, srgb: false }),
  };
}

/**
 * 鹈鹕柔顺羽毛微纹理（细腻层叠鳞羽暗影 + 柔滑凹凸）
 */
export function createFeatherTextures() {
  const size = 256;
  const { canvas: cColor, ctx } = makeCanvas(size, size);
  const { canvas: cBump, ctx: bCtx } = makeCanvas(size, size);

  ctx.fillStyle = '#fbf8f1';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  const cols = 8;
  const rows = 10;
  const cw = size / cols;
  const ch = size / rows;

  for (let r = -1; r <= rows; r++) {
    for (let c = -1; c <= cols; c++) {
      const ox = c * cw + (r % 2 === 0 ? 0 : cw * 0.5);
      const oy = r * ch;

      // 柔和羽毛边影
      const g = ctx.createRadialGradient(ox, oy + ch * 0.1, 2, ox, oy + ch * 0.35, cw * 0.75);
      g.addColorStop(0, 'rgba(255, 253, 248, 0.92)');
      g.addColorStop(0.75, 'rgba(241, 233, 218, 0.6)');
      g.addColorStop(1, 'rgba(214, 203, 186, 0.42)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(ox, oy + ch * 0.3, cw * 0.56, ch * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // 细微羽轴高光
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ox, oy - ch * 0.2);
      ctx.lineTo(ox, oy + ch * 0.7);
      ctx.stroke();

      // 凹凸
      const bg = bCtx.createRadialGradient(ox, oy + ch * 0.15, 2, ox, oy + ch * 0.35, cw * 0.7);
      bg.addColorStop(0, '#e8e8e8');
      bg.addColorStop(0.8, '#a0a0a0');
      bg.addColorStop(1, '#585858');
      bCtx.fillStyle = bg;
      bCtx.beginPath();
      bCtx.ellipse(ox, oy + ch * 0.3, cw * 0.55, ch * 0.7, 0, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  return {
    map: finalizeTexture(cColor, { repeatX: 2.5, repeatY: 2.5, srgb: true }),
    bumpMap: finalizeTexture(cBump, { repeatX: 2.5, repeatY: 2.5, srgb: false }),
  };
}

/**
 * 鹈鹕金橙色喉囊（Gular Pouch）柔软皮纹纹理
 */
export function createPouchTextures() {
  const w = 256;
  const h = 256;
  const { canvas: cColor, ctx } = makeCanvas(w, h);
  const { canvas: cBump, ctx: bCtx } = makeCanvas(w, h);

  // 温暖的金黄到珊瑚橙渐变
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#f5b942');
  grad.addColorStop(0.5, '#f49034');
  grad.addColorStop(1, '#e86f34');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // 柔和横向弹性褶皱
  for (let i = 0; i < 24; i++) {
    const y = (i / 24) * h;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 224, 152, 0.22)' : 'rgba(186, 72, 24, 0.18)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.33, y + 6, w * 0.66, y - 6, w, y);
    ctx.stroke();

    bCtx.strokeStyle = i % 2 === 0 ? 'rgba(210,210,210,0.35)' : 'rgba(55,55,55,0.35)';
    bCtx.lineWidth = 3;
    bCtx.stroke();
  }

  // 极淡暖色皮下纹路，增强生物质感
  ctx.strokeStyle = 'rgba(212, 82, 34, 0.11)';
  ctx.lineWidth = 1.5;
  for (let v = 0; v < 8; v++) {
    const x = (v + 0.5) * (w / 8);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + (v % 2 === 0 ? 18 : -18), h * 0.5, x, h);
    ctx.stroke();
  }

  return {
    map: finalizeTexture(cColor, { repeatX: 1, repeatY: 1, srgb: true }),
    bumpMap: finalizeTexture(cBump, { repeatX: 1, repeatY: 1, srgb: false }),
  };
}

/**
 * 海魂条纹围巾纹理（珊瑚红 + 奶油白 + 细海军蓝边线）
 */
export function createScarfTexture() {
  const w = 256;
  const h = 128;
  const { canvas, ctx } = makeCanvas(w, h);

  ctx.fillStyle = '#f8f2e4';
  ctx.fillRect(0, 0, w, h);

  const stripes = 8;
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    if (i % 2 === 0) {
      ctx.fillStyle = '#d9483b';
      ctx.fillRect(i * sw, 0, sw, h);
    } else {
      ctx.fillStyle = '#1f4166';
      ctx.fillRect(i * sw + sw * 0.42, 0, sw * 0.16, h);
    }
  }

  // 细织物纹理
  ctx.fillStyle = 'rgba(0,0,0,0.04)';
  for (let y = 0; y < h; y += 3) {
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 3) {
    ctx.fillRect(x, 0, 1, h);
  }

  return finalizeTexture(canvas, { repeatX: 3, repeatY: 1, srgb: true });
}

/**
 * 复古车尾小号牌纹理（PELI-01）
 */
export function createPlateTexture() {
  const w = 256;
  const h = 128;
  const { canvas, ctx } = makeCanvas(w, h);

  ctx.fillStyle = '#f7efda';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#1f6c72';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = '#d95338';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUNNY PIER', w / 2, 42);

  ctx.fillStyle = '#173842';
  ctx.font = '900 48px sans-serif';
  ctx.fillText('PELI-01', w / 2, 96);

  return finalizeTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
}

/**
 * 自行车棕色缝线皮革纹理
 */
export function createLeatherTextures() {
  const size = 128;
  const rng = mulberry32(4242);
  const { canvas: cColor, ctx } = makeCanvas(size, size);
  const { canvas: cBump, ctx: bCtx } = makeCanvas(size, size);

  ctx.fillStyle = '#8b4b24';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.8 + rng() * 2.2;
    const shade = rng() > 0.5 ? 'rgba(175, 106, 56, 0.14)' : 'rgba(65, 30, 12, 0.16)';
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = Math.floor(95 + rng() * 65);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, 2, 2);
  }

  return {
    map: finalizeTexture(cColor, { repeatX: 2, repeatY: 2, srgb: true }),
    bumpMap: finalizeTexture(cBump, { repeatX: 2, repeatY: 2, srgb: false }),
  };
}
