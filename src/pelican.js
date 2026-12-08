import * as THREE from 'three';
import { createFeatherTextures, createPouchTextures, createScarfTexture } from './textures.js';

/**
 * 通用 2-Bone 解析逆向运动学（IK）求解器
 * 给定起点 A、目标点 B、两段骨长 L1/L2、弯曲极向量 poleDir（单位向量），输出中关节位置 outMid
 */
const _ikAB = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikOrtho = new THREE.Vector3();

function solveTwoBoneIK(A, B, L1, L2, poleDir, outMid) {
  _ikAB.subVectors(B, A);
  const rawDist = _ikAB.length();
  const minD = Math.abs(L1 - L2) + 0.008;
  const maxD = L1 + L2 - 0.004;
  const d = THREE.MathUtils.clamp(rawDist, minD, maxD);

  if (rawDist > 1e-6) {
    _ikDir.copy(_ikAB).multiplyScalar(1 / rawDist);
  } else {
    _ikDir.set(0, -1, 0);
  }

  // 余弦定理求 A 端投影距离 x 与垂距 h
  const x = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const hSq = Math.max(0, L1 * L1 - x * x);
  const h = Math.sqrt(hSq);

  // 将极向量正交化到垂直于 AB 的平面
  _ikOrtho.copy(poleDir).addScaledVector(_ikDir, -poleDir.dot(_ikDir));
  if (_ikOrtho.lengthSq() < 1e-6) {
    _ikOrtho.set(1, 0, 0).addScaledVector(_ikDir, -_ikDir.x);
  }
  _ikOrtho.normalize();

  outMid.copy(A).addScaledVector(_ikDir, x).addScaledVector(_ikOrtho, h);
  return outMid;
}

/**
 * 将带局部 -Y 朝向（或 +Y 朝向）的骨骼容器精确对齐从 start 到 end，并保持参考侧向向量无万向翻转
 */
const _matBasis = new THREE.Matrix4();
const _bx = new THREE.Vector3();
const _by = new THREE.Vector3();
const _bz = new THREE.Vector3();

function aimBone(obj, start, end, hintZ) {
  obj.position.copy(start);
  _by.subVectors(end, start).normalize(); // +Y 指向 end
  _bx.crossVectors(_by, hintZ);
  if (_bx.lengthSq() < 1e-6) {
    _bx.set(1, 0, 0);
  } else {
    _bx.normalize();
  }
  _bz.crossVectors(_bx, _by).normalize();
  _matBasis.makeBasis(_bx, _by, _bz);
  obj.quaternion.setFromRotationMatrix(_matBasis);
}

/**
 * 雕塑感鹈鹕梨形躯干几何体（饱满挺拔前胸 + 柔顺淡金胸羽顶点色渐变 + 坐姿贴合臀部 + 优雅后收尾根）
 */
function createPelicanBodyGeometry() {
  const geo = new THREE.SphereGeometry(1, 36, 28);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cWhite = new THREE.Color(0xffffff);
  const cGold = new THREE.Color(0xfce1a2); // 极其柔和的繁殖期暖金前胸晕染（零硬接缝！）
  const cShade = new THREE.Color(0xf2ece0);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); // 前(+X) 后(-X)
    const y = pos.getY(i); // 上(+Y) 下(-Y)
    const z = pos.getZ(i); // 右(+Z) 左(-Z)

    const rx = 0.255;
    const ry = 0.205;
    const rz = 0.195;

    const chestBulge = Math.max(0, x) * Math.exp(-Math.pow(y - 0.15, 2) * 2.2) * 0.055;
    const bellyDrop = y < 0 ? 1 + (1 - Math.abs(x)) * 0.08 : 1;
    const tailTaper = x < 0 ? 1 - Math.pow(Math.abs(x), 1.6) * 0.48 : 1;
    const tailLift = x < -0.15 ? Math.pow(Math.abs(x + 0.15), 1.7) * 0.095 : 0;
    const backSlope = y > 0.35 && x < 0.2 ? -0.025 * (y - 0.35) : 0;

    const nx = x * rx + chestBulge;
    let ny = y * ry * bellyDrop * (x < -0.25 ? tailTaper + 0.22 : 1) + tailLift + backSlope;
    const nz = z * rz * tailTaper * (y < 0 ? 1.05 : 0.96);

    if (ny < -0.165 && nx > -0.16 && nx < 0.09) {
      ny = -0.165 + (ny + 0.165) * 0.35;
    }

    pos.setXYZ(i, nx, ny, nz);

    // 柔顺高斯晕染前胸淡金色与腹底暖灰微暗
    const chestWeight = Math.max(0, x - 0.15) * Math.exp(-(y - 0.14) * (y - 0.14) * 3.0) * Math.exp(-z * z * 2.4);
    const bellyWeight = Math.max(0, -y - 0.25) * 0.45;
    tmp.copy(cWhite).lerp(cGold, Math.min(1, chestWeight * 1.15)).lerp(cShade, bellyWeight);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 构建单片带自然弧度与羽尖轮廓的雕塑羽毛
 */
function createFeatherGeometry(length, width, thickness = 0.008, curveDrop = 0.015) {
  const segL = 8;
  const segW = 4;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segL; i++) {
    const u = i / segL; // 0=羽根, 1=羽尖
    // 经典飞羽宽度轮廓（中段饱满、末端圆尖）
    const wFactor = Math.sin(Math.pow(u, 0.72) * Math.PI);
    const halfW = width * 0.5 * Math.max(0.06, wFactor);
    const x = u * length;
    const archY = Math.sin(u * Math.PI) * thickness - u * u * curveDrop;

    for (let j = 0; j <= segW; j++) {
      const v = j / segW;
      const t = (v - 0.5) * 2; // -1..1
      const z = t * halfW;
      const crossY = (1 - t * t) * thickness * 0.55;
      positions.push(x, archY + crossY, z);
      uvs.push(u, v);
    }
  }
  const stride = segW + 1;
  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segW; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 构建鹈鹕标志性的长阔扁平上喙（带中央脊线与末端红色弯钩 dertrum）
 */
function createUpperBeakGeometry(length = 0.45) {
  const segL = 26;
  const segC = 14;
  const positions = [];
  const colors = [];
  const indices = [];

  const cBase = new THREE.Color(0xf6be47); // 奶油金黄
  const cMid = new THREE.Color(0xf4a138); // 暖琥珀橙
  const cEdge = new THREE.Color(0xeb6c44); // 珊瑚鲑红边缘
  const cTip = new THREE.Color(0xdc442d); // 尖端朱红喙钩
  const tmpCol = new THREE.Color();

  for (let i = 0; i <= segL; i++) {
    const u = i / segL;
    const x = u * length;
    // 上喙宽度：根部宽，中前段略收窄后微宽，末端急收成圆钩
    const widthProfile =
      u < 0.85
        ? 0.056 * (1 - u * 0.34) + Math.sin(u * Math.PI) * 0.008
        : 0.056 * 0.71 * Math.cos(((u - 0.85) / 0.15) * Math.PI * 0.5);
    const halfW = Math.max(0.0025, widthProfile);

    // 上喙厚度：根部厚实衔接额头，向前端扁平舒展
    const heightProfile =
      u < 0.9
        ? 0.048 * Math.pow(1 - u, 1.05) + 0.011
        : 0.015 * (1 - (u - 0.9) / 0.1) + 0.003;

    // 顶部脊线微微向下弯，最末 12% 骤然勾下形成鹈鹕经典弯钩！
    const hookDrop = u > 0.88 ? Math.pow((u - 0.88) / 0.12, 1.8) * 0.046 : 0;
    const baseY = -u * 0.016 - hookDrop;

    for (let j = 0; j <= segC; j++) {
      const v = j / segC; // 0..1 绕截面一周
      const theta = v * Math.PI * 2;
      const cz = Math.cos(theta);
      const sy = Math.sin(theta);

      const z = cz * halfW;
      let y;
      if (sy >= 0) {
        // 拱形上表面 + 中央微凸喙脊
        const ridge = Math.exp(-cz * cz * 9) * 0.007 * (1 - u * 0.55);
        y = baseY + Math.pow(sy, 0.82) * heightProfile + ridge;
      } else {
        // 扁平微凹下咬合面
        y = baseY + sy * 0.0055 * (1 - u * 0.6);
      }

      positions.push(x, y, z);

      // 顶点色自然过渡（根部金黄 -> 侧缘珊瑚红 -> 弯钩朱红）
      tmpCol.copy(cBase).lerp(cMid, Math.pow(u, 0.7));
      const edgeMix = Math.pow(Math.abs(cz), 2.0) * 0.52 * (0.3 + u * 0.7);
      tmpCol.lerp(cEdge, edgeMix);
      if (u > 0.82) {
        tmpCol.lerp(cTip, THREE.MathUtils.smoothstep(u, 0.82, 0.98));
      }
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  const stride = segC + 1;
  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segC; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 构建可实时弹性形变的鹈鹕金橙色大喉囊（Gular Pouch）
 * 零 GC 更新：预分配 BufferGeometry，支持颠簸弹跳、海风侧摆、张嘴撑大与吞鱼鼓包！
 */
function createDeformablePouch(length = 0.41, material) {
  const segL = 22;
  const segC = 14;
  const count = (segL + 1) * (segC + 1);
  const positions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const indices = [];

  for (let i = 0; i <= segL; i++) {
    const u = i / segL;
    for (let j = 0; j <= segC; j++) {
      const v = j / segC;
      const idx = i * (segC + 1) + j;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }
  const stride = segC + 1;
  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segC; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  function updatePouch({
    sag = 1.0, // 基础下垂饱满度
    bounceY = 0, // 骑行颠簸上下弹性
    swayZ = 0, // 海风左右轻微晃动
    gulpPos = -1, // 0..1 吞鱼鼓包位置（<0 则无鼓包）
    gulpStrength = 0, // 鼓包幅度
    openFactor = 0, // 张嘴时喉囊横向微微撑宽下坠
  }) {
    for (let i = 0; i <= segL; i++) {
      const u = i / segL; // 0=咽喉根部, 1=下喙尖端
      const x = u * length - 0.03 * (1 - u); // 根部略向咽喉延伸无缝衔接脖子

      // 两侧下颌骨边缘宽度（与上喙精准契合）
      const rimHalfW =
        u < 0.85
          ? 0.052 * (1 - u * 0.35) + Math.sin(u * Math.PI) * 0.008
          : 0.052 * 0.70 * Math.cos(((u - 0.85) / 0.15) * Math.PI * 0.5);

      // 经典饱满船底形喉囊深度曲线（中后段最深最有标志性！）
      const envelope = Math.sin(Math.pow(u, 0.74) * Math.PI);
      const deepBase = (0.142 * sag + openFactor * 0.068) * envelope;

      // 吞鱼卡通大鼓包！
      const gulpGauss =
        gulpPos >= 0
          ? Math.exp(-Math.pow((u - gulpPos) / 0.18, 2)) * 0.088 * gulpStrength
          : 0;

      const totalDepth = Math.max(0.004, deepBase + gulpGauss + bounceY * envelope);
      const bellyWiden = 1 + envelope * (0.28 + openFactor * 0.34) + gulpGauss * 5.2;

      for (let j = 0; j <= segC; j++) {
        const v = j / segC; // 0=右颌缘(+Z), 0.5=囊底(-Y), 1=左颌缘(-Z)
        const angle = v * Math.PI; // 0..π
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);

        const z = cosA * Math.max(0.002, rimHalfW) * (1 + sinA * (bellyWiden - 1)) + swayZ * sinA * envelope;
        const y = -Math.pow(sinA, 0.88) * totalDepth - u * 0.016;

        const idx = (i * stride + j) * 3;
        positions[idx] = x;
        positions[idx + 1] = y;
        positions[idx + 2] = z;
      }
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
  }

  updatePouch({});
  return { mesh, updatePouch };
}

/**
 * 构建零 GC 动态平滑 S 形椭圆柱脖颈（实时跟随 4 点三次 Bézier 曲线）
 */
function createDynamicNeck(material, segL = 18, segR = 16) {
  const count = (segL + 1) * (segR + 1);
  const positions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const indices = [];

  for (let i = 0; i <= segL; i++) {
    for (let j = 0; j <= segR; j++) {
      const idx = i * (segR + 1) + j;
      uvs[idx * 2] = j / segR;
      uvs[idx * 2 + 1] = i / segL;
    }
  }
  const stride = segR + 1;
  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segR; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3(0, 0, 1);
  const fwd = new THREE.Vector3();
  const side = new THREE.Vector3();

  function evalCubic(p0, p1, p2, p3, t, outP, outT) {
    const it = 1 - t;
    const it2 = it * it;
    const t2 = t * t;
    outP.set(
      it2 * it * p0.x + 3 * it2 * t * p1.x + 3 * it * t2 * p2.x + t2 * t * p3.x,
      it2 * it * p0.y + 3 * it2 * t * p1.y + 3 * it * t2 * p2.y + t2 * t * p3.y,
      it2 * it * p0.z + 3 * it2 * t * p1.z + 3 * it * t2 * p2.z + t2 * t * p3.z
    );
    outT.set(
      3 * it2 * (p1.x - p0.x) + 6 * it * t * (p2.x - p1.x) + 3 * t2 * (p3.x - p2.x),
      3 * it2 * (p1.y - p0.y) + 6 * it * t * (p2.y - p1.y) + 3 * t2 * (p3.y - p2.y),
      3 * it2 * (p1.z - p0.z) + 6 * it * t * (p2.z - p1.z) + 3 * t2 * (p3.z - p2.z)
    ).normalize();
  }

  function updateNeck(p0, p1, p2, p3, throatBulgeT = -1, throatBulgeAmp = 0) {
    for (let i = 0; i <= segL; i++) {
      const t = i / segL;
      evalCubic(p0, p1, p2, p3, t, p, tan);
      // 稳定局部标架（right 基本沿 +Z）
      fwd.crossVectors(tan, right).normalize();
      side.crossVectors(fwd, tan).normalize();

      // 脖颈粗细：根部宽厚融入胸肩 -> 中段修长优雅 -> 顶部微扩融入头颅
      const baseRx = THREE.MathUtils.lerp(0.118, 0.068, Math.pow(t, 0.72)) + Math.pow(t, 4) * 0.012;
      const baseRz = THREE.MathUtils.lerp(0.112, 0.064, Math.pow(t, 0.72)) + Math.pow(t, 4) * 0.010;
      // 吞鱼滑下脖子的搞笑卡通鼓包！
      const bulge =
        throatBulgeT >= 0
          ? Math.exp(-Math.pow((t - throatBulgeT) / 0.16, 2)) * 0.048 * throatBulgeAmp
          : 0;

      const rx = baseRx + bulge;
      const rz = baseRz + bulge * 0.9;

      for (let j = 0; j <= segR; j++) {
        const a = (j / segR) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const idx = (i * stride + j) * 3;
        positions[idx] = p.x + fwd.x * ca * rx + side.x * sa * rz;
        positions[idx + 1] = p.y + fwd.y * ca * rx + side.y * sa * rz;
        positions[idx + 2] = p.z + fwd.z * ca * rx + side.z * sa * rz;
      }
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
  }

  return { mesh, updateNeck, evalCubic };
}

/**
 * 构建随海风动态飘扬的条纹布料围巾飘带（零 GC BufferGeometry）
 */
function createScarfRibbon(material, length = 0.44, width = 0.056, segL = 16, segW = 4) {
  const count = (segL + 1) * (segW + 1);
  const positions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const indices = [];

  for (let i = 0; i <= segL; i++) {
    for (let j = 0; j <= segW; j++) {
      const idx = i * (segW + 1) + j;
      uvs[idx * 2] = i / segL;
      uvs[idx * 2 + 1] = j / segW;
    }
  }
  const stride = segW + 1;
  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segW; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;

  function updateRibbon(time, speedNorm, phaseOffset, liftBias, spreadZ) {
    const wind = 0.3 + speedNorm * 0.7;
    const freq = 5.5 + speedNorm * 6.5;
    for (let i = 0; i <= segL; i++) {
      const u = i / segL; // 0=围巾结, 1=尾端
      const waveAmp = u * u * (0.016 + wind * 0.044);
      // 迎风高高向后上方优雅飘扬，完全绕开并悬于背部羽毛之上，绝不穿背！
      const arcLift = Math.sin(u * Math.PI * 0.7) * 0.065 * wind + liftBias * u - (1 - wind) * 0.08 * u * u;
      const x = -u * length * (0.72 + wind * 0.32);
      const y = arcLift + Math.sin(u * 5.6 - time * freq + phaseOffset) * waveAmp;
      const zCenter =
        spreadZ * Math.pow(u, 0.8) + Math.cos(u * 4.2 - time * (freq * 0.82) + phaseOffset) * (waveAmp * 0.78);
      const twist = Math.sin(u * 3.4 - time * (freq * 0.7) + phaseOffset) * 0.42 * u;
      const wHere = width * (0.72 + u * 0.52);

      for (let j = 0; j <= segW; j++) {
        const t = (j / segW - 0.5) * wHere;
        const idx = (i * stride + j) * 3;
        positions[idx] = x;
        positions[idx + 1] = y + Math.sin(twist) * t;
        positions[idx + 2] = zCenter + Math.cos(twist) * t;
      }
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
  }

  return { mesh, updateRibbon };
}

/**
 * 构建带全蹼（Totipalmate 4趾连蹼）的可爱珊瑚橙鹈鹕脚掌
 */
function createWebbedFoot(skinMat, webMat, clawMat) {
  const foot = new THREE.Group();

  // 脚踝垫
  const heel = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), skinMat);
  heel.scale.set(1.2, 0.7, 1.0);
  heel.position.set(-0.012, 0.008, 0);
  foot.add(heel);

  // 3 根向前张开的主脚趾 + 1 根内侧后扣小趾
  const toeSpecs = [
    { angle: -0.34, len: 0.072 },
    { angle: 0.0, len: 0.084 },
    { angle: 0.34, len: 0.072 },
  ];
  for (const spec of toeSpecs) {
    const toeHolder = new THREE.Group();
    toeHolder.rotation.y = spec.angle;
    const toe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.0085, spec.len, 8),
      skinMat
    );
    toe.rotation.z = -Math.PI / 2;
    toe.position.set(spec.len * 0.5 - 0.006, 0.005, 0);
    toe.castShadow = true;
    toeHolder.add(toe);

    // 淡象牙色圆润小趾甲（略微扣住脚踏前缘）
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.0055, 0.014, 7), clawMat);
    claw.rotation.z = -Math.PI / 2 - 0.32;
    claw.position.set(spec.len, 0.002, 0);
    toeHolder.add(claw);
    foot.add(toeHolder);
  }

  // 后跟小抓趾
  const backToe = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.007, 0.036, 8), skinMat);
  backToe.rotation.z = Math.PI / 2 - 0.12;
  backToe.position.set(-0.028, 0.005, 0);
  foot.add(backToe);

  // 扇形弹性脚蹼薄膜（微微前倾包裹脚踏）
  const webShape = new THREE.Shape();
  webShape.moveTo(-0.012, 0);
  const pLeft = [Math.cos(0.34) * 0.068, Math.sin(0.34) * 0.068];
  const pMid = [0.079, 0];
  const pRight = [Math.cos(-0.34) * 0.068, Math.sin(-0.34) * 0.068];
  webShape.lineTo(pLeft[0], pLeft[1]);
  webShape.quadraticCurveTo(0.062, 0.013, pMid[0], pMid[1]);
  webShape.quadraticCurveTo(0.062, -0.013, pRight[0], pRight[1]);
  webShape.closePath();

  const webGeo = new THREE.ExtrudeGeometry(webShape, { depth: 0.0045, bevelEnabled: false });
  webGeo.rotateX(Math.PI / 2);
  const webMesh = new THREE.Mesh(webGeo, webMat);
  webMesh.position.y = 0.006;
  webMesh.castShadow = true;
  foot.add(webMesh);

  return foot;
}

/**
 * 构建完整 3D 鹈鹕角色（含动态 S 颈、弹性大喉囊、眼神高光、眨眼、黑尖层次双翼 IK、双足全蹼 IK、船长帽与飘动围巾）
 */
export function createPelican() {
  const root = new THREE.Group();
  root.name = 'SculptedPelican';

  const featherTex = createFeatherTextures();
  const pouchTex = createPouchTextures();
  const scarfTex = createScarfTexture();

  const materials = {
    plumage: new THREE.MeshPhysicalMaterial({
      color: 0xfcf9f2, // 温暖奶油白羽毛
      map: featherTex.map,
      bumpMap: featherTex.bumpMap,
      bumpScale: 0.004,
      roughness: 0.72,
      metalness: 0.0,
      sheen: 0.55,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0xfff1d6),
    }),
    plumageDouble: new THREE.MeshPhysicalMaterial({
      color: 0xfbf7ee,
      map: featherTex.map,
      roughness: 0.74,
      sheen: 0.45,
      sheenColor: new THREE.Color(0xfff0d4),
      side: THREE.DoubleSide,
    }),
    goldCrest: new THREE.MeshPhysicalMaterial({
      color: 0xf5cf7a, // 繁殖期淡金羽冠与前胸晕染
      roughness: 0.74,
      sheen: 0.5,
      sheenColor: new THREE.Color(0xffe9aa),
      side: THREE.DoubleSide,
    }),
    blackTip: new THREE.MeshStandardMaterial({
      color: 0x222731, // 标志性炭黑飞羽末端（极强轮廓识别度）
      roughness: 0.62,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
    beakUpper: new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.42,
      clearcoatRoughness: 0.28,
    }),
    beakRim: new THREE.MeshPhysicalMaterial({
      color: 0xf09f36,
      roughness: 0.38,
      clearcoat: 0.35,
    }),
    pouch: new THREE.MeshPhysicalMaterial({
      map: pouchTex.map,
      bumpMap: pouchTex.bumpMap,
      bumpScale: 0.0045,
      roughness: 0.46,
      metalness: 0.0,
      sheen: 0.35,
      sheenColor: new THREE.Color(0xffd28a),
      emissive: new THREE.Color(0x8a3408),
      emissiveIntensity: 0.14, // 模拟阳光透射喉囊的柔和次表面散射暖意！
      side: THREE.DoubleSide,
    }),
    mouthInside: new THREE.MeshStandardMaterial({
      color: 0xd96662,
      roughness: 0.55,
      side: THREE.DoubleSide,
    }),
    eyeRing: new THREE.MeshStandardMaterial({
      color: 0xffcf40,
      roughness: 0.45,
    }),
    iris: new THREE.MeshPhysicalMaterial({
      color: 0x26758c,
      roughness: 0.08,
      clearcoat: 1.0,
    }),
    pupil: new THREE.MeshPhysicalMaterial({
      color: 0x0b0e14,
      roughness: 0.05,
      clearcoat: 1.0,
    }),
    catchlight: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    legSkin: new THREE.MeshPhysicalMaterial({
      color: 0xf07f2e, // 明亮珊瑚橙鸟腿与脚趾
      roughness: 0.48,
      clearcoat: 0.25,
    }),
    webbing: new THREE.MeshPhysicalMaterial({
      color: 0xf69848,
      roughness: 0.52,
      emissive: 0x6b2805,
      emissiveIntensity: 0.08,
      side: THREE.DoubleSide,
    }),
    claw: new THREE.MeshStandardMaterial({ color: 0xeee2cc, roughness: 0.4 }),
    scarf: new THREE.MeshStandardMaterial({
      map: scarfTex,
      roughness: 0.85,
      side: THREE.DoubleSide,
    }),
    capWhite: new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.72 }),
    capNavy: new THREE.MeshStandardMaterial({ color: 0x1b3454, roughness: 0.45 }),
    capGold: new THREE.MeshStandardMaterial({ color: 0xe6bc52, metalness: 0.85, roughness: 0.22 }),
  };

  // ===================== 1. 躯干（Pelvis / Torso） =====================
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(-0.31, 1.11, 0); // 底部稳稳落于座垫 y ≈ 0.945..0.96
  root.add(torsoGroup);

  const bodyMat = materials.plumage.clone();
  bodyMat.vertexColors = true;
  const bodyMesh = new THREE.Mesh(createPelicanBodyGeometry(), bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  torsoGroup.add(bodyMesh);

  // 蓬松前胸小羽簇（柔顺衔接淡金前胸，零硬接缝！）
  const tuftGeo = createFeatherGeometry(0.072, 0.044, 0.007, 0.014);
  for (let i = -2; i <= 2; i++) {
    const tMesh = new THREE.Mesh(tuftGeo, materials.plumageDouble);
    tMesh.position.set(0.22 - Math.abs(i) * 0.022, -0.025 + Math.abs(i) * 0.012, i * 0.042);
    tMesh.rotation.set(0, -i * 0.28, -0.68 - Math.abs(i) * 0.06);
    torsoGroup.add(tMesh);
  }

  // 优雅饱满扇形尾羽（11 片双层白底黑尖雕塑尾羽，随踩踏欢快轻摆）
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.21, 0.068, 0);
  torsoGroup.add(tailGroup);
  const tailFeatherGeo = createFeatherGeometry(0.23, 0.068, 0.012, 0.016);
  const tailTipGeo = createFeatherGeometry(0.095, 0.056, 0.008, 0.008);
  for (let i = -5; i <= 5; i++) {
    const fHolder = new THREE.Group();
    const fanAngle = i * 0.125;
    const lenScale = 1.04 - Math.abs(i) * 0.062;
    fHolder.rotation.y = Math.PI + fanAngle;
    fHolder.rotation.z = 0.24 + Math.abs(i) * 0.025 + (i % 2 === 0 ? 0.045 : 0);
    fHolder.scale.set(lenScale, 1, 0.94);

    const fw = new THREE.Mesh(tailFeatherGeo, materials.plumageDouble);
    fw.castShadow = true;
    fHolder.add(fw);

    const ft = new THREE.Mesh(tailTipGeo, materials.blackTip);
    ft.position.set(0.135, -0.003, 0);
    fHolder.add(ft);

    tailGroup.add(fHolder);
  }

  // ===================== 2. 动态平滑 S 形脖颈 =====================
  const dynamicNeck = createDynamicNeck(materials.plumage, 20, 18);
  root.add(dynamicNeck.mesh);

  // 围巾（船长装扮可开关）
  const wardrobeGroup = new THREE.Group();
  root.add(wardrobeGroup);

  // 围巾（紧贴脖颈中下段，双飘带挂在独立不随脖子倾角下压的节点上，直接从后颈围巾结自然迎风飘出！）
  const scarfCollarGroup = new THREE.Group();
  wardrobeGroup.add(scarfCollarGroup);
  const collarTorus = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.027, 14, 28), materials.scarf);
  collarTorus.rotation.x = Math.PI / 2;
  collarTorus.scale.set(1.04, 0.98, 1.0);
  collarTorus.castShadow = true;
  scarfCollarGroup.add(collarTorus);

  const scarfKnotWorld = new THREE.Group();
  wardrobeGroup.add(scarfKnotWorld);
  const collarKnot = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), materials.scarf);
  collarKnot.castShadow = true;
  scarfKnotWorld.add(collarKnot);

  const ribbonA = createScarfRibbon(materials.scarf, 0.48, 0.056, 16, 4);
  ribbonA.mesh.position.set(-0.015, 0.006, 0.012);
  scarfKnotWorld.add(ribbonA.mesh);
  const ribbonB = createScarfRibbon(materials.scarf, 0.37, 0.046, 14, 4);
  ribbonB.mesh.position.set(-0.015, -0.012, -0.012);
  scarfKnotWorld.add(ribbonB.mesh);

  // ===================== 3. 极富表现力的头部、眼神、冠羽与标志性大喙喉囊 =====================
  const headGroup = new THREE.Group();
  root.add(headGroup);

  // 塑形椭圆头颅（衔接额头与腮部）
  const skullGeo = new THREE.SphereGeometry(0.098, 24, 18);
  skullGeo.scale(1.16, 0.98, 0.88);
  const skull = new THREE.Mesh(skullGeo, materials.plumage);
  skull.castShadow = true;
  skull.receiveShadow = true;
  headGroup.add(skull);

  // 俏皮的后脑勺凌乱淡金羽冠（随海风轻轻颤动！）
  const crestFeathers = [];
  const crestGeo = createFeatherGeometry(0.13, 0.042, 0.006, 0.024);
  const crestConfigs = [
    { pos: [-0.055, 0.068, 0], rot: [0, Math.PI, 0.25], scale: 1.08, mat: materials.goldCrest },
    { pos: [-0.072, 0.048, 0.026], rot: [0.15, Math.PI + 0.18, 0.08], scale: 0.94, mat: materials.plumageDouble },
    { pos: [-0.072, 0.048, -0.026], rot: [-0.15, Math.PI - 0.18, 0.08], scale: 0.94, mat: materials.plumageDouble },
    { pos: [-0.082, 0.022, 0], rot: [0, Math.PI, -0.18], scale: 0.88, mat: materials.goldCrest },
    { pos: [-0.028, 0.082, 0.01], rot: [0.05, Math.PI + 0.08, 0.45], scale: 0.78, mat: materials.goldCrest },
  ];
  for (const cfg of crestConfigs) {
    const f = new THREE.Mesh(crestGeo, cfg.mat);
    f.position.set(...cfg.pos);
    f.rotation.set(...cfg.rot);
    f.scale.setScalar(cfg.scale);
    headGroup.add(f);
    crestFeathers.push({ mesh: f, baseRotZ: cfg.rot[2] });
  }

  // 俏皮微歪的迷你海滨船长帽（抬高帽位，露出完整可爱的白色绒眉与鹅黄眼圈！）
  const capGroup = new THREE.Group();
  capGroup.position.set(-0.012, 0.102, 0.0);
  capGroup.rotation.set(0.06, 0, -0.06);
  headGroup.add(capGroup);

  const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.062, 0.024, 20), materials.capNavy);
  capBand.castShadow = true;
  capGroup.add(capBand);
  const capGoldTrim = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.004, 8, 24), materials.capGold);
  capGoldTrim.rotation.x = Math.PI / 2;
  capGoldTrim.position.y = 0.007;
  capGroup.add(capGoldTrim);
  const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.066, 0.042, 20), materials.capWhite);
  capCrown.position.y = 0.030;
  capCrown.scale.set(1.06, 1, 0.96);
  capCrown.castShadow = true;
  capGroup.add(capCrown);
  const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.088, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), materials.capWhite);
  capTop.scale.set(1.06, 0.25, 0.96);
  capTop.position.y = 0.044;
  capGroup.add(capTop);
  // 漆皮帽檐（略微上翘显精神，绝不遮挡眉毛）
  const visorGeo = new THREE.CylinderGeometry(0.068, 0.072, 0.007, 16, 1, false, -Math.PI * 0.36, Math.PI * 0.72);
  visorGeo.rotateY(Math.PI / 2);
  const visor = new THREE.Mesh(visorGeo, materials.capNavy);
  visor.position.set(0.046, -0.004, 0);
  visor.rotation.z = -0.10;
  capGroup.add(visor);
  // 金色船锚徽章
  const capBadge = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), materials.capGold);
  capBadge.scale.set(0.45, 1.15, 0.95);
  capBadge.position.set(0.078, 0.032, 0);
  capGroup.add(capBadge);

  // 双眼（明亮鹅黄眼圈 + 海蓝虹膜 + 黑瞳 + 双点白色高光 + 上下可眨眼睑 + 可动眉毛）
  const eyePairs = [];
  for (const side of [-1, 1]) {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(0.042, 0.026, side * 0.068);
    eyeSocket.rotation.y = side * -0.26; // 略微朝前看路！
    headGroup.add(eyeSocket);

    // 标志性黄色眼圈皮肤
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0075, 10, 20), materials.eyeRing);
    ring.scale.set(1.12, 1.0, 0.7);
    eyeSocket.add(ring);

    // 眼白微垫 + 虹膜 + 瞳孔
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 12), materials.capWhite);
    sclera.scale.set(1, 1, 0.72);
    eyeSocket.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0175, 14, 12), materials.iris);
    iris.scale.set(1, 1, 0.52);
    iris.position.set(0.005, 0, side * 0.012);
    eyeSocket.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 10), materials.pupil);
    pupil.scale.set(1, 1, 0.45);
    pupil.position.set(0.0065, 0, side * 0.0175);
    eyeSocket.add(pupil);

    // 皮克斯风格双点白色眼神高光（瞬间点亮灵魂！）
    const catchBig = new THREE.Mesh(new THREE.SphereGeometry(0.0046, 8, 6), materials.catchlight);
    catchBig.position.set(0.011, 0.0065, side * 0.022);
    const catchSmall = new THREE.Mesh(new THREE.SphereGeometry(0.0023, 8, 6), materials.catchlight);
    catchSmall.position.set(0.001, -0.0045, side * 0.022);
    eyeSocket.add(catchBig, catchSmall);

    // 上眼睑（北半球壳，rotX = side * -1.35 睁眼收起，side * 0.88 闭眼盖住瞳孔）
    const upperLidGeo = new THREE.SphereGeometry(0.0265, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const upperLid = new THREE.Mesh(upperLidGeo, materials.plumage);
    upperLid.scale.set(1, 1, 0.82);
    upperLid.rotation.x = side * -1.35;
    eyeSocket.add(upperLid);

    // 下眼睑（南半球壳，用于开心眯眼笑！rotX = side * 1.42 收起，side * -0.15 微笑上弯）
    const lowerLidGeo = new THREE.SphereGeometry(
      0.0268,
      14,
      10,
      0,
      Math.PI * 2,
      Math.PI * 0.48,
      Math.PI * 0.52
    );
    const lowerLid = new THREE.Mesh(lowerLidGeo, materials.eyeRing);
    lowerLid.scale.set(1.01, 1.01, 0.84);
    lowerLid.rotation.x = side * 1.42;
    eyeSocket.add(lowerLid);

    // 小绒毛眉毛
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0042, 0.026, 4, 8), materials.plumage);
    brow.rotation.z = Math.PI / 2 - 0.14;
    brow.position.set(0.003, 0.032, side * 0.01);
    eyeSocket.add(brow);

    eyePairs.push({ side, upperLid, lowerLid, brow, iris, pupil });
  }

  // 上喙（固定在头颅前方）
  const beakBase = new THREE.Group();
  beakBase.position.set(0.072, -0.002, 0);
  headGroup.add(beakBase);

  const upperBeak = new THREE.Mesh(createUpperBeakGeometry(0.44), materials.beakUpper);
  upperBeak.castShadow = true;
  upperBeak.receiveShadow = true;
  beakBase.add(upperBeak);

  // 可动下喙 + 弹性大喉囊
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0.002, -0.006, 0);
  beakBase.add(jawPivot);

  // U 形细长下颌骨侧缘
  const jawLen = 0.41;
  const jawPts = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20; // 0(右根) -> 0.5(嘴尖) -> 1(左根)
    const u = 1 - Math.abs(t - 0.5) * 2;
    const signZ = t < 0.5 ? 1 : -1;
    const halfW =
      u < 0.85
        ? 0.052 * (1 - u * 0.35) + Math.sin(u * Math.PI) * 0.008
        : 0.052 * 0.70 * Math.cos(((u - 0.85) / 0.15) * Math.PI * 0.5);
    jawPts.push(new THREE.Vector3(u * jawLen, -u * 0.016, signZ * halfW));
  }
  const jawRim = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(jawPts), 32, 0.0075, 8, false),
    materials.beakRim
  );
  jawRim.castShadow = true;
  jawPivot.add(jawRim);

  // 粉红口腔内衬（张大嘴接鱼时可见！）
  const mouthGeo = new THREE.PlaneGeometry(0.32, 0.076);
  mouthGeo.rotateX(-Math.PI / 2);
  const mouthFloor = new THREE.Mesh(mouthGeo, materials.mouthInside);
  mouthFloor.position.set(0.16, -0.012, 0);
  jawPivot.add(mouthFloor);

  // 弹性金橙色大喉囊
  const pouch = createDeformablePouch(jawLen, materials.pouch);
  jawPivot.add(pouch.mesh);

  // 供“抛鱼接食”动画追踪的嘴部接球锚点
  const catchAnchor = new THREE.Object3D();
  catchAnchor.position.set(0.22, -0.015, 0);
  beakBase.add(catchAnchor);

  // ===================== 4. 双腿 2-Bone IK + 全蹼脚掌 =====================
  const LEG_L1 = 0.40; // 羽绒大腿 (tibiotarsus)
  const LEG_L2 = 0.44; // 珊瑚橙鸟胫 (tarsometatarsus)

  function buildLegRig(side) {
    // 局部 +Y 指向下端关节
    const thigh = new THREE.Group();
    root.add(thigh);

    // 圆润髋部绒羽过渡球（完全消除“裤管接缝”感！）
    const hipBlend = new THREE.Mesh(new THREE.SphereGeometry(0.086, 16, 12), materials.plumage);
    hipBlend.scale.set(1.12, 1.05, 0.92);
    hipBlend.position.set(0, 0.015, 0);
    hipBlend.castShadow = true;
    thigh.add(hipBlend);

    // 雕塑泪滴形蓬松白色羽毛腿套（上圆润饱满、自然收拢至膝上）
    const cuffGeo = new THREE.SphereGeometry(1, 18, 14);
    const cp = cuffGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const px = cp.getX(i);
      const py = cp.getY(i); // -1(髋部) .. +1(膝上)
      const pz = cp.getZ(i);
      const t = (py + 1) * 0.5; // 0..1
      const rad = THREE.MathUtils.lerp(0.078, 0.032, Math.pow(t, 0.78)) * Math.sin(Math.pow(0.18 + t * 0.8, 0.65) * Math.PI);
      cp.setXYZ(i, px * Math.max(0.022, rad * 1.06), t * (LEG_L1 * 0.58), pz * Math.max(0.022, rad * 0.96));
    }
    cuffGeo.computeVertexNormals();
    const cuff = new THREE.Mesh(cuffGeo, materials.plumage);
    cuff.castShadow = true;
    thigh.add(cuff);

    // 下段裸露橙色大腿骨
    const upperBareGeo = new THREE.CylinderGeometry(0.016, 0.024, LEG_L1 * 0.52, 12);
    upperBareGeo.translate(0, LEG_L1 * 0.74, 0);
    const upperBare = new THREE.Mesh(upperBareGeo, materials.legSkin);
    upperBare.castShadow = true;
    thigh.add(upperBare);

    // 羽毛裙边柔和绒圈
    const frill = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 8), materials.plumage);
    frill.scale.set(1.06, 0.62, 1.02);
    frill.position.y = LEG_L1 * 0.52;
    thigh.add(frill);

    // 膝关节圆骨节
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 8), materials.legSkin);
    kneeCap.position.y = LEG_L1;
    thigh.add(kneeCap);

    // 纤细光滑的珊瑚橙小腿
    const shin = new THREE.Group();
    root.add(shin);
    const shinGeo = new THREE.CylinderGeometry(0.0125, 0.0165, LEG_L2, 12);
    shinGeo.translate(0, LEG_L2 * 0.5, 0);
    const shinMesh = new THREE.Mesh(shinGeo, materials.legSkin);
    shinMesh.castShadow = true;
    shin.add(shinMesh);

    // 细腻角质环纹装饰
    for (let k = 1; k <= 5; k++) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(THREE.MathUtils.lerp(0.016, 0.013, k / 6), 0.0018, 6, 12),
        materials.webbing
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = (k / 6) * LEG_L2;
      shin.add(band);
    }

    // 独立脚掌（直接锁在脚踏锚点上！）
    const foot = createWebbedFoot(materials.legSkin, materials.webbing, materials.claw);
    root.add(foot);

    return { side, thigh, shin, foot };
  }

  const rightLeg = buildLegRig(1);
  const leftLeg = buildLegRig(-1);

  // ===================== 5. 双翼 2-Bone IK + 黑尖层叠飞羽 =====================
  const WING_L1 = 0.25;
  const WING_L2 = 0.25;
  const secFeatherGeo = createFeatherGeometry(0.155, 0.056, 0.008, 0.012);
  const priFeatherGeo = createFeatherGeometry(0.20, 0.052, 0.007, 0.014);

  function buildWingRig(side) {
    // 约定：aimBone(..., hint = (0, 0, side)) 或 (0, 1, 0)
    // 使用 hint = (0, 1, 0)：当 +Y 沿翼骨向外/向前时，+Z 朝向正上方/背侧，+X = by × (0,1,0)
    // 对右侧翅膀 (+Y ≈ +X,+Z)，+X_local = (+X) × (+Y) = +Z_world（外侧！）
    // 对左侧翅膀 (+Y ≈ +X,-Z)，+X_local = (+X) × (+Y) = +Z_world（内侧！）
    // 因此引入 side 符号，确保羽片永远顺着翅膀**后下方/外侧**优雅舒展，绝不戳进胸腹！
    const upper = new THREE.Group();
    root.add(upper);

    // 翼型饱满上臂羽垫
    const uCoreGeo = new THREE.SphereGeometry(1, 16, 12);
    uCoreGeo.scale(0.046, WING_L1 * 0.58, 0.078);
    uCoreGeo.translate(0, WING_L1 * 0.48, 0);
    const uCore = new THREE.Mesh(uCoreGeo, materials.plumage);
    uCore.castShadow = true;
    upper.add(uCore);

    // 肩部柔和覆羽（自然融合躯干肩背）
    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), materials.plumage);
    shoulderCap.scale.set(0.76, 1.05, 1.15);
    shoulderCap.castShadow = true;
    upper.add(shoulderCap);

    // 肘部圆润羽垫
    const elbowPad = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), materials.plumage);
    elbowPad.position.y = WING_L1;
    upper.add(elbowPad);

    // 上臂次级覆羽（沿翼骨后缘 -Z_local 向下/向后平顺叠放，绝不向胸口内插！）
    const upperFan = [];
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(secFeatherGeo, i >= 2 ? materials.blackTip : materials.plumageDouble);
      // 羽片默认沿 +X 伸出；rotY = +PI/2 让其沿 -Z_local（翅后下缘！）顺流伸展
      f.position.set(side * 0.018, 0.055 + i * 0.046, -0.042);
      f.rotation.set(0, Math.PI * 0.5 + side * 0.14, 0.18 + i * 0.06);
      f.scale.set(0.82 + i * 0.08, 1, 0.92);
      f.castShadow = true;
      upper.add(f);
      upperFan.push(f);
    }

    // 前臂（肘 -> 翼尖/握把）
    const fore = new THREE.Group();
    root.add(fore);
    const fCoreGeo = new THREE.SphereGeometry(1, 16, 12);
    fCoreGeo.scale(0.036, WING_L2 * 0.56, 0.064);
    fCoreGeo.translate(0, WING_L2 * 0.48, 0);
    const fCore = new THREE.Mesh(fCoreGeo, materials.plumage);
    fCore.castShadow = true;
    fore.add(fCore);

    // 前臂标志性白根炭黑尖初级飞羽扇（沿后下缘 -Z_local 舒展，展翅时如真鹈鹕般宏伟！）
    const priGroup = new THREE.Group();
    priGroup.position.set(side * 0.012, WING_L2 * 0.14, -0.036);
    fore.add(priGroup);
    const priFeathers = [];
    for (let i = 0; i < 6; i++) {
      const holder = new THREE.Group();
      holder.position.set(side * (0.006 - i * 0.0015), i * 0.034, 0);
      const fWhite = new THREE.Mesh(
        createFeatherGeometry(0.095, 0.046, 0.006, 0.006),
        materials.plumageDouble
      );
      const fBlack = new THREE.Mesh(priFeatherGeo, materials.blackTip);
      fBlack.position.set(0.042, -0.002, 0);
      fBlack.scale.set(0.62 + (i / 5) * 0.34, 1, 0.86);
      fBlack.castShadow = true;
      holder.add(fWhite, fBlack);
      const baseRotY = Math.PI * 0.5 + side * 0.18;
      const baseRotZ = 0.14 + i * 0.06;
      holder.rotation.set(0, baseRotY, baseRotZ);
      priGroup.add(holder);
      priFeathers.push({ holder, baseRotY, baseRotZ, idx: i });
    }

    // 握把翼梢“小羽手”（3 根圆润可爱白羽指稳搭皮革把套）
    const hand = new THREE.Group();
    hand.position.y = WING_L2;
    fore.add(hand);
    for (let d = -1; d <= 1; d++) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.032, 4, 8), materials.plumage);
      finger.rotation.x = Math.PI / 2 - 0.38;
      finger.position.set(d * 0.018, -0.004, -0.012);
      finger.castShadow = true;
      hand.add(finger);
    }

    return { side, upper, fore, priFeathers, upperFan, hand };
  }

  const rightWing = buildWingRig(1);
  const leftWing = buildWingRig(-1);

  // 复用的临时向量（严控每帧 GC 为 0）
  const _hipPos = new THREE.Vector3();
  const _kneePos = new THREE.Vector3();
  const _footPos = new THREE.Vector3();
  const _legPole = new THREE.Vector3(1, 0.14, 0).normalize();
  const _hintZ = new THREE.Vector3(0, 0, 1);

  const _shPos = new THREE.Vector3();
  const _elbowPos = new THREE.Vector3();
  const _handTarget = new THREE.Vector3();
  const _wingPole = new THREE.Vector3();
  const _flapTarget = new THREE.Vector3();

  const _nP0 = new THREE.Vector3();
  const _nP1 = new THREE.Vector3();
  const _nP2 = new THREE.Vector3();
  const _nP3 = new THREE.Vector3();
  const _collarPos = new THREE.Vector3();
  const _collarTan = new THREE.Vector3();
  const _tmpVec = new THREE.Vector3();

  // 内部眨眼状态
  let blinkTimer = 1.8;
  let blinkAmount = 0;
  let wardrobeVisible = true;

  function setWardrobeVisible(flag) {
    wardrobeVisible = flag;
    wardrobeGroup.visible = flag;
    capGroup.visible = flag;
  }

  /**
   * 每帧更新鹈鹕全身姿态、动态脖颈、喉囊弹性、眨眼、双足与双翼 IK
   * 注意：所有传入锚点坐标均位于 bicycle.frameRoot 的局部空间（因为 pelican.root 挂在 bicycle.frameRoot 下！）
   */
  function update({
    dt = 0.016,
    time = 0,
    crankAngle = 0,
    speedNorm = 1,
    rightFootLocal,
    leftFootLocal,
    rightFootRotZ = 0,
    leftFootRotZ = 0,
    rightGripLocal,
    leftGripLocal,
    bellLocal,
    // 趣味互动状态权重（0..1）
    flapWeight = 0,
    flapPhase = 0,
    bellReach = 0,
    jawOpen = 0,
    headLookUp = 0,
    neckStretch = 0,
    happySquint = 0,
    gulpProgress = -1, // 0..1: 0..0.45 在喉囊, 0.45..1.0 沿脖子滑入肚中
    wheelieAngle = 0,
  }) {
    // 1. 躯干律动（与踩踏 cadence 同频的臀部微弹 + 轻微左右扭动 + 速度前倾）
    const cadenceBob = Math.abs(Math.sin(crankAngle)) * (0.011 + speedNorm * 0.008);
    const hipRoll = Math.sin(crankAngle) * (0.042 + speedNorm * 0.018);
    const hipYaw = Math.cos(crankAngle) * 0.032;
    const speedLean = -0.18 - speedNorm * 0.09 + flapWeight * 0.22 + wheelieAngle * 0.35;

    torsoGroup.position.set(-0.32, 1.115 + cadenceBob, Math.sin(crankAngle) * 0.009);
    torsoGroup.rotation.set(hipRoll, hipYaw, speedLean);

    // 尾羽欢快摇摆
    tailGroup.rotation.z = Math.sin(crankAngle * 2) * 0.08 + flapWeight * 0.16;
    tailGroup.rotation.y = Math.sin(time * (3.2 + speedNorm * 2.5)) * 0.09;

    // 2. 动态 S 形脖颈 + 头部位置（经典优雅回缩 S 曲线，接鱼/加速时舒展前探）
    _nP0.set(
      torsoGroup.position.x + 0.145,
      torsoGroup.position.y + 0.095,
      torsoGroup.position.z * 0.5
    );
    const headBob = Math.sin(crankAngle * 2 - 0.65) * (0.013 + speedNorm * 0.007);
    const headYaw = Math.sin(time * 0.9) * 0.09 * (1 - neckStretch) + bellReach * -0.18;
    const headSwayZ = Math.sin(time * 1.3) * 0.018;

    const headX = -0.11 + speedNorm * 0.045 + neckStretch * 0.18 - flapWeight * 0.05;
    const headY = 1.62 + cadenceBob * 0.65 + headBob + neckStretch * 0.09 + flapWeight * 0.06;
    const headZ = headSwayZ;

    _nP3.set(headX - 0.02, headY - 0.025, headZ);
    // S 曲线两个控制点：下段先微微后仰兜出饱满胸颈弧，上段再优雅前送托起头颅
    _nP1.set(
      _nP0.x - 0.11 + neckStretch * 0.08,
      _nP0.y + 0.17,
      headZ * 0.25
    );
    _nP2.set(
      _nP3.x - 0.12 + neckStretch * 0.10,
      _nP3.y - 0.10,
      headZ * 0.72
    );

    // 吞鱼滑下脖子的卡通鼓包
    const throatT = gulpProgress >= 0.42 && gulpProgress <= 1.0
      ? 1.0 - (gulpProgress - 0.42) / 0.58
      : -1;
    const throatAmp = throatT >= 0 ? Math.sin(((gulpProgress - 0.42) / 0.58) * Math.PI) : 0;
    dynamicNeck.updateNeck(_nP0, _nP1, _nP2, _nP3, throatT, throatAmp);

    // 更新围巾领圈与双飘带（抬高至 t = 0.36 紧贴脖颈曲线，围巾结与飘带位于后颈外侧凌空飘扬，零穿背！）
    if (wardrobeVisible) {
      dynamicNeck.evalCubic(_nP0, _nP1, _nP2, _nP3, 0.36, _collarPos, _collarTan);
      scarfCollarGroup.position.copy(_collarPos);
      scarfCollarGroup.rotation.set(0, 0, Math.atan2(_collarTan.y, _collarTan.x) - Math.PI / 2);

      // 围巾结紧贴领圈正后侧偏右外缘
      scarfKnotWorld.position.set(_collarPos.x - 0.095, _collarPos.y + 0.008, _collarPos.z + 0.032);
      ribbonA.updateRibbon(time, speedNorm, 0, 0.045, 0.065);
      ribbonB.updateRibbon(time, speedNorm, 1.85, -0.025, -0.025);
    }

    // 3. 头部姿态与冠羽风动
    headGroup.position.set(headX, headY, headZ);
    const headPitch =
      -0.06 +
      Math.sin(crankAngle * 2 - 1.1) * 0.032 +
      headLookUp * 0.42 +
      flapWeight * 0.14 -
      bellReach * 0.12;
    const headRoll = Math.sin(time * 1.25) * 0.055 + Math.sin(crankAngle) * 0.025;
    headGroup.rotation.set(headRoll, headYaw, headPitch);

    crestFeathers.forEach((cf, i) => {
      cf.mesh.rotation.z =
        cf.baseRotZ + Math.sin(time * (7 + speedNorm * 8) + i * 1.1) * (0.04 + speedNorm * 0.06);
    });

    // 4. 下喙开合 + 喉囊弹性晃动 + 吞鱼鼓包
    jawPivot.rotation.z = -(jawOpen * 0.68 + flapWeight * 0.22 * (0.5 + 0.5 * Math.sin(flapPhase * 2)));
    const pouchBounce = Math.sin(crankAngle * 2 - 1.45) * (0.012 + speedNorm * 0.015);
    const pouchSway = Math.sin(time * (4.2 + speedNorm * 3.8)) * (0.006 + speedNorm * 0.008);
    const pouchGulpPos = gulpProgress >= 0 && gulpProgress < 0.48
      ? 1.0 - gulpProgress / 0.48
      : -1;
    const pouchGulpAmp = pouchGulpPos >= 0 ? Math.sin((gulpProgress / 0.48) * Math.PI) : 0;

    pouch.updatePouch({
      sag: 1.0,
      bounceY: pouchBounce,
      swayZ: pouchSway,
      gulpPos: pouchGulpPos,
      gulpStrength: pouchGulpAmp,
      openFactor: jawOpen,
    });

    // 5. 自然眨眼与开心眯眼表情
    blinkTimer -= dt;
    if (blinkTimer <= 0) {
      blinkTimer = 2.6 + Math.sin(time * 13.7) * 1.1 + 1.1;
    }
    const inBlink = blinkTimer < 0.16;
    blinkAmount = inBlink ? Math.sin((blinkTimer / 0.16) * Math.PI) : 0;
    const squint = Math.max(happySquint, flapWeight * 0.65);

    for (const ep of eyePairs) {
      const s = ep.side;
      // 睁眼 -1.35 -> 闭眼 +0.88
      ep.upperLid.rotation.x = s * THREE.MathUtils.lerp(-1.35, 0.88, Math.max(blinkAmount, squint * 0.25));
      // 开心笑时下眼睑向上弯起（+1.42 收起 -> -0.12 眯眼笑）
      ep.lowerLid.rotation.x = s * THREE.MathUtils.lerp(1.42, -0.12, squint);
      ep.brow.position.y = 0.032 + jawOpen * 0.008 + squint * 0.005;
      ep.brow.rotation.z = Math.PI / 2 - 0.14 + (speedNorm > 1.6 ? -0.18 : 0) + squint * 0.22;
    }

    // 6. 双腿 2-Bone IK（脚掌 100% 紧贴脚踏顶面，膝盖自然向前弯曲！）
    const legs = [
      { rig: rightLeg, target: rightFootLocal, rotZ: rightFootRotZ },
      { rig: leftLeg, target: leftFootLocal, rotZ: leftFootRotZ },
    ];
    for (const { rig, target, rotZ } of legs) {
      const s = rig.side;
      _hipPos.set(
        torsoGroup.position.x + 0.02,
        torsoGroup.position.y - 0.125 + s * Math.sin(hipRoll) * 0.04,
        s * 0.135
      );
      _footPos.copy(target);
      solveTwoBoneIK(_hipPos, _footPos, LEG_L1, LEG_L2, _legPole, _kneePos);
      aimBone(rig.thigh, _hipPos, _kneePos, _hintZ);
      aimBone(rig.shin, _kneePos, _footPos, _hintZ);

      rig.foot.position.copy(_footPos);
      rig.foot.rotation.set(0, 0, rotZ);
    }

    // 7. 双翼 2-Bone IK（默认稳稳抓握车把；按铃时右翼抬手敲铃；欢呼时脱把大幅展翅！）
    const wings = [
      { rig: rightWing, grip: rightGripLocal, isRight: true },
      { rig: leftWing, grip: leftGripLocal, isRight: false },
    ];
    for (const { rig, grip, isRight } of wings) {
      const s = rig.side;
      _shPos.set(
        torsoGroup.position.x + 0.115,
        torsoGroup.position.y + 0.085 + s * Math.sin(hipRoll) * 0.06,
        s * 0.175
      );

      _handTarget.copy(grip);

      // 右翼抬手轻敲黄铜车铃
      if (isRight && bellReach > 0.001 && bellLocal) {
        _tmpVec.copy(bellLocal);
        _tmpVec.y += Math.sin(bellReach * Math.PI) * 0.045;
        _handTarget.lerp(_tmpVec, bellReach);
      }

      // 脱把展翅欢呼！（大幅外展至 ±0.66m，远离颈圈，展现震撼鹈鹕翼展！）
      if (flapWeight > 0.001) {
        const beat = Math.sin(flapPhase);
        _flapTarget.set(
          _shPos.x - 0.03,
          _shPos.y + 0.14 + beat * 0.28,
          s * (0.64 - Math.abs(beat) * 0.06)
        );
        _handTarget.lerp(_flapTarget, flapWeight);
      }

      // 肘部外展极向量（骑车时自然微向外下方弯曲，展翅时略向后上方舒展）
      _wingPole
        .set(-0.42, THREE.MathUtils.lerp(-0.48, 0.28 + Math.sin(flapPhase - 0.5) * 0.35, flapWeight), s * 0.96)
        .normalize();

      solveTwoBoneIK(_shPos, _handTarget, WING_L1, WING_L2, _wingPole, _elbowPos);
      // 骑行时 hintZ ≈ +Y(上)，展翅时平滑过渡到 +X(前)，确保 -Z_local 羽片永远朝后下方拖曳！
      _tmpVec.set(flapWeight * 0.85, 1.0 - flapWeight * 0.55, 0).normalize();
      aimBone(rig.upper, _shPos, _elbowPos, _tmpVec);
      aimBone(rig.fore, _elbowPos, _handTarget, _tmpVec);

      // 展翅时初级黑尖飞羽大幅绽放成扇形；骑行握把时贴合收拢显利落！
      for (const pf of rig.priFeathers) {
        const spread = flapWeight * (0.25 + pf.idx * 0.11);
        const scaleBoost = THREE.MathUtils.lerp(0.68, 1.25, flapWeight);
        const breeze = Math.sin(time * (6 + speedNorm * 5) + pf.idx * 0.6) * (0.02 + speedNorm * 0.025);
        pf.holder.rotation.y = pf.baseRotY + s * (flapWeight * 0.12) + breeze;
        pf.holder.rotation.z = pf.baseRotZ + spread;
        pf.holder.scale.set(scaleBoost, 1, THREE.MathUtils.lerp(0.86, 1.08, flapWeight));
      }
      for (let ui = 0; ui < rig.upperFan.length; ui++) {
        const uf = rig.upperFan[ui];
        uf.scale.x = THREE.MathUtils.lerp(0.62, 1.18, flapWeight) * (0.82 + ui * 0.08);
      }
    }
  }

  return {
    root,
    torsoGroup,
    headGroup,
    catchAnchor,
    setWardrobeVisible,
    update,
  };
}
