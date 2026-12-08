import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createTireTextures,
  createWickerTextures,
  createLeatherTextures,
  createPlateTexture,
} from './textures.js';

/**
 * 精确机械参数常量（单位：米，地面 y = 0，前进方向 +X，骑手右侧 +Z）
 */
export const BIKE_SPEC = {
  wheelRadius: 0.42,
  tireTubeRadius: 0.036,
  rearAxle: new THREE.Vector3(-0.56, 0.42, 0),
  frontAxle: new THREE.Vector3(0.58, 0.42, 0),
  bottomBracket: new THREE.Vector3(-0.08, 0.34, 0),
  seatCluster: new THREE.Vector3(-0.28, 0.80, 0),
  saddleTop: new THREE.Vector3(-0.34, 0.96, 0),
  headLower: new THREE.Vector3(0.36, 0.72, 0),
  headUpper: new THREE.Vector3(0.30, 0.90, 0),
  chainringRadius: 0.115,
  cogRadius: 0.048,
  crankLength: 0.175,
  pedalOffsetZ: 0.14,
  pedalTopOffset: 0.015,
  gearRatio: 0.115 / 0.048, // ≈ 2.396
};

/**
 * 创建连接两点的圆柱管件
 */
function makeTubeBetween(p1, p2, r1, r2, material, radialSegments = 16) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r2, r1, len, radialSegments);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * 创建平滑曲线管件
 */
function makeCurvedTube(points, radius, material, tubularSegments = 28, radialSegments = 14) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * 创建带白边气球胎、轮圈、24根交叉切线辐条、黄铜辐条帽、气门嘴的完整车轮
 */
function createWheel(materials) {
  const group = new THREE.Group();
  const R = BIKE_SPEC.wheelRadius;
  const rTire = BIKE_SPEC.tireTubeRadius;
  const rMajor = R - rTire; // 0.384 -> 外径严格等于 0.420

  // 1. 复古白边气球轮胎
  const tireGeo = new THREE.TorusGeometry(rMajor, rTire, 24, 64);
  const tire = new THREE.Mesh(tireGeo, materials.tire);
  tire.castShadow = true;
  tire.receiveShadow = true;
  group.add(tire);

  // 2. 抛光铝合金双层轮圈
  const rimRadius = 0.346;
  const rimGeo = new THREE.TorusGeometry(rimRadius, 0.014, 14, 64);
  const rim = new THREE.Mesh(rimGeo, materials.chrome);
  rim.scale.set(1, 1, 1.35);
  rim.castShadow = true;
  group.add(rim);

  // 轮圈内侧复古海沫绿细漆线
  const stripeGeo = new THREE.TorusGeometry(rimRadius - 0.008, 0.005, 8, 64);
  const stripe = new THREE.Mesh(stripeGeo, materials.enamel);
  group.add(stripe);

  // 3. 车轴花鼓（Hub shell + 双侧法兰盘）
  const hubGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.088, 18);
  hubGeo.rotateX(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, materials.chrome);
  hub.castShadow = true;
  group.add(hub);

  const flangeOffset = 0.032;
  const flangeRadius = 0.038;
  for (const side of [-1, 1]) {
    const flangeGeo = new THREE.CylinderGeometry(flangeRadius, flangeRadius, 0.006, 20);
    flangeGeo.rotateX(Math.PI / 2);
    const flange = new THREE.Mesh(flangeGeo, materials.chrome);
    flange.position.z = side * flangeOffset;
    group.add(flange);
  }

  // 4. 24 根真实交叉编法（2-cross）不锈钢辐条 + 黄铜辐条帽
  const spokeCount = 24;
  const spokeGeo = new THREE.CylinderGeometry(0.0021, 0.0021, 1, 6);
  const spokeInst = new THREE.InstancedMesh(spokeGeo, materials.spoke, spokeCount);
  const nippleGeo = new THREE.CylinderGeometry(0.004, 0.0032, 0.013, 6);
  const nippleInst = new THREE.InstancedMesh(nippleGeo, materials.brass, spokeCount);

  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const pStart = new THREE.Vector3();
  const pEnd = new THREE.Vector3();
  const dir = new THREE.Vector3();

  for (let i = 0; i < spokeCount; i++) {
    const rimAngle = (i / spokeCount) * Math.PI * 2;
    const side = i % 2 === 0 ? 1 : -1;
    const crossDir = Math.floor(i / 2) % 2 === 0 ? 1 : -1;
    const hubAngle = rimAngle + crossDir * 0.56;

    pStart.set(
      Math.cos(hubAngle) * (flangeRadius - 0.004),
      Math.sin(hubAngle) * (flangeRadius - 0.004),
      side * flangeOffset
    );
    pEnd.set(
      Math.cos(rimAngle) * (rimRadius - 0.008),
      Math.sin(rimAngle) * (rimRadius - 0.008),
      side * 0.004
    );

    dir.subVectors(pEnd, pStart);
    const len = dir.length();
    dummy.position.copy(pStart).add(pEnd).multiplyScalar(0.5);
    dummy.quaternion.setFromUnitVectors(up, dir.clone().normalize());
    dummy.scale.set(1, len, 1);
    dummy.updateMatrix();
    spokeInst.setMatrixAt(i, dummy.matrix);

    // 黄铜帽位于轮圈端
    const nPos = pEnd.clone().addScaledVector(dir.normalize(), -0.006);
    dummy.position.copy(nPos);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    nippleInst.setMatrixAt(i, dummy.matrix);
  }
  spokeInst.instanceMatrix.needsUpdate = true;
  nippleInst.instanceMatrix.needsUpdate = true;
  group.add(spokeInst, nippleInst);

  // 5. 黄铜气门嘴 + 轮圈琥珀色反光片（旋转视觉极佳！）
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.036, 8), materials.brass);
  valve.position.set(0, rimRadius - 0.025, 0);
  group.add(valve);

  const reflector = new THREE.Mesh(
    new RoundedBoxGeometry(0.056, 0.022, 0.012, 2, 0.004),
    materials.amberReflector
  );
  reflector.position.set(0, -(rimRadius - 0.065), 0);
  group.add(reflector);

  // 中心车轴与镀铬螺母
  const axleGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.14, 12);
  axleGeo.rotateX(Math.PI / 2);
  group.add(new THREE.Mesh(axleGeo, materials.steel));
  for (const side of [-1, 1]) {
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), materials.chrome);
    nut.scale.set(1, 1, 0.7);
    nut.position.z = side * 0.068;
    group.add(nut);
  }

  return group;
}

/**
 * 创建带拱形截面的复古挡泥板
 */
function createFender(radius, startAngle, endAngle, width, material, stripeMaterial) {
  const segs = 36;
  const crossSegs = 9;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = startAngle + (endAngle - startAngle) * u;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);

    for (let j = 0; j <= crossSegs; j++) {
      const v = j / crossSegs;
      const t = (v - 0.5) * 2; // -1 .. 1
      const z = t * (width * 0.5);
      // 拱形向下包裹轮胎边缘
      const rOff = -t * t * 0.022;
      const r = radius + rOff;
      positions.push(ca * r, sa * r, z);
      uvs.push(u, v);
    }
  }

  const stride = crossSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < crossSegs; j++) {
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

  const group = new THREE.Group();
  const matDouble = material.clone();
  matDouble.side = THREE.DoubleSide;
  const shell = new THREE.Mesh(geo, matDouble);
  shell.castShadow = true;
  shell.receiveShadow = true;
  group.add(shell);

  // 顶部奶油白中心细装饰条
  const stripePts = [];
  for (let i = 0; i <= 24; i++) {
    const ang = startAngle + (endAngle - startAngle) * (i / 24);
    stripePts.push(new THREE.Vector3(Math.cos(ang) * (radius + 0.0022), Math.sin(ang) * (radius + 0.0022), 0));
  }
  const stripe = makeCurvedTube(stripePts, 0.0045, stripeMaterial, 28, 6);
  stripe.scale.set(1, 1, 1.8);
  group.add(stripe);

  return group;
}

/**
 * 构建精确外公切线闭合链条路径，用于驱动真实滚动的 InstancedMesh 链节
 */
function buildChainLoop(c1, r1, c2, r2, z) {
  const dx = c2.x - c1.x;
  const dy = c2.y - c1.y;
  const d = Math.hypot(dx, dy);
  const baseAngle = Math.atan2(dy, dx);
  // 外公切线夹角
  const alpha = Math.acos(THREE.MathUtils.clamp((r1 - r2) / d, -1, 1));

  const a1Top = baseAngle + alpha;
  const a1Bot = baseAngle - alpha;

  const samples = [];
  const pushArc = (cx, cy, r, startA, endA, steps) => {
    let diff = endA - startA;
    // 顺时针或逆时针确保走外侧大/小弧
    while (diff < 0) diff += Math.PI * 2;
    for (let i = 0; i < steps; i++) {
      const a = startA + diff * (i / steps);
      samples.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    }
  };
  const pushLine = (pA, pB, steps) => {
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      samples.push(new THREE.Vector2(pA.x + (pB.x - pA.x) * t, pA.y + (pB.y - pA.y) * t));
    }
  };

  // c1 是前牙盘 (x=-0.08), c2 是后飞轮 (x=-0.56) -> baseAngle ≈ π
  // a1Bot (下方外切) -> 逆时针绕过前牙盘右侧(+X) -> a1Top (上方外切)
  // 验证：baseAngle ≈ 2.97 rad (170°)，alpha ≈ 1.43 rad (82°)
  // a1Top ≈ 4.40 rad (-108° 即下方！), a1Bot ≈ 1.54 rad (+88° 即上方！)
  // 所以从 a1Top 逆时针增加到 a1Bot 恰好绕过前牙盘前缘 (+X, angle=0)！
  pushArc(c1.x, c1.y, r1, a1Top, a1Bot, 22);
  const p1Top = new THREE.Vector2(c1.x + Math.cos(a1Bot) * r1, c1.y + Math.sin(a1Bot) * r1);
  const p2Top = new THREE.Vector2(c2.x + Math.cos(a1Bot) * r2, c2.y + Math.sin(a1Bot) * r2);
  pushLine(p1Top, p2Top, 26);
  pushArc(c2.x, c2.y, r2, a1Bot, a1Top, 16);
  const p2Bot = new THREE.Vector2(c2.x + Math.cos(a1Top) * r2, c2.y + Math.sin(a1Top) * r2);
  const p1Bot = new THREE.Vector2(c1.x + Math.cos(a1Top) * r1, c1.y + Math.sin(a1Top) * r1);
  pushLine(p2Bot, p1Bot, 26);

  // 计算累计弧长便于等距采样
  const cumLen = [0];
  let total = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    total += a.distanceTo(b);
    cumLen.push(total);
  }

  function sampleAt(dist) {
    const dMod = ((dist % total) + total) % total;
    let lo = 0;
    let hi = samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cumLen[mid] <= dMod) lo = mid;
      else hi = mid - 1;
    }
    const segStart = cumLen[lo];
    const segLen = cumLen[lo + 1] - segStart || 1;
    const t = (dMod - segStart) / segLen;
    const a = samples[lo];
    const b = samples[(lo + 1) % samples.length];
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    };
  }

  return { totalLength: total, sampleAt };
}

/**
 * 构建一条带光泽鱼鳞与可摆动尾鳍的鲜活小青花鱼（用于车篮与抛鱼互动）
 */
export function createFishMesh(scale = 1, tint = 0x5c9ec4) {
  const group = new THREE.Group();

  // 鱼身
  const bodyGeo = new THREE.SphereGeometry(0.042, 16, 12);
  bodyGeo.scale(2.55, 0.86, 0.44);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: tint,
    metalness: 0.45,
    roughness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  group.add(body);

  // 银白鱼腹
  const bellyGeo = new THREE.SphereGeometry(0.036, 14, 10);
  bellyGeo.scale(2.35, 0.56, 0.41);
  const bellyMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf3f8,
    metalness: 0.5,
    roughness: 0.15,
    clearcoat: 0.85,
  });
  const belly = new THREE.Mesh(bellyGeo, bellyMat);
  belly.position.y = -0.014;
  group.add(belly);

  // 深蓝背部条纹
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0x204868, roughness: 0.35, metalness: 0.3 });
  for (let i = -2; i <= 2; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.034), stripeMat);
    s.position.set(i * 0.024, 0.02, 0);
    s.rotation.z = 0.25;
    group.add(s);
  }

  // 背鳍
  const dorsalShape = new THREE.Shape();
  dorsalShape.moveTo(-0.025, 0);
  dorsalShape.quadraticCurveTo(0, 0.032, 0.026, 0);
  const dorsal = new THREE.Mesh(
    new THREE.ExtrudeGeometry(dorsalShape, { depth: 0.004, bevelEnabled: false }),
    stripeMat
  );
  dorsal.position.set(0.005, 0.03, -0.002);
  group.add(dorsal);

  // 可摆动分叉尾鳍
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.095, 0, 0);
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0);
  tailShape.lineTo(-0.048, 0.038);
  tailShape.quadraticCurveTo(-0.028, 0, -0.048, -0.038);
  tailShape.closePath();
  const tail = new THREE.Mesh(
    new THREE.ExtrudeGeometry(tailShape, { depth: 0.004, bevelEnabled: false }),
    new THREE.MeshStandardMaterial({ color: 0x36698e, roughness: 0.3, metalness: 0.35 })
  );
  tail.position.z = -0.002;
  tailPivot.add(tail);
  group.add(tailPivot);

  // 亮晶晶的呆萌鱼眼
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x11151c, roughness: 0.1 });
  for (const side of [-1, 1]) {
    const ew = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 8), eyeWhiteMat);
    ew.position.set(0.068, 0.009, side * 0.013);
    const ep = new THREE.Mesh(new THREE.SphereGeometry(0.005, 8, 8), pupilMat);
    ep.position.set(0.072, 0.01, side * 0.019);
    group.add(ew, ep);
  }

  group.scale.setScalar(scale);
  group.userData.tailPivot = tailPivot;
  return group;
}

/**
 * 构建完整的 3D 复古海滨巡航自行车
 */
export function createBicycle() {
  const root = new THREE.Group();
  root.name = 'VintageCruiserBicycle';

  const tireTex = createTireTextures();
  const wickerTex = createWickerTextures();
  const leatherTex = createLeatherTextures();
  const plateTex = createPlateTexture();

  const materials = {
    enamel: new THREE.MeshPhysicalMaterial({
      color: 0x24969b, // 经典海沫松石绿烤漆
      metalness: 0.28,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
    cream: new THREE.MeshPhysicalMaterial({
      color: 0xf7efe0,
      metalness: 0.08,
      roughness: 0.32,
      clearcoat: 0.7,
    }),
    coral: new THREE.MeshPhysicalMaterial({
      color: 0xe66445,
      metalness: 0.15,
      roughness: 0.28,
      clearcoat: 0.85,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xe8edf2,
      metalness: 0.94,
      roughness: 0.12,
    }),
    spoke: new THREE.MeshStandardMaterial({
      color: 0xd9e0e6,
      metalness: 0.88,
      roughness: 0.18,
    }),
    steel: new THREE.MeshStandardMaterial({
      color: 0x4b525c,
      metalness: 0.82,
      roughness: 0.32,
    }),
    chainDark: new THREE.MeshStandardMaterial({
      color: 0x2f343b,
      metalness: 0.85,
      roughness: 0.3,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xdfb24c,
      metalness: 0.9,
      roughness: 0.18,
    }),
    tire: new THREE.MeshStandardMaterial({
      map: tireTex.map,
      bumpMap: tireTex.bumpMap,
      bumpScale: 0.008,
      roughness: 0.86,
      metalness: 0.02,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0x26292e,
      roughness: 0.9,
      metalness: 0.02,
    }),
    leather: new THREE.MeshStandardMaterial({
      map: leatherTex.map,
      bumpMap: leatherTex.bumpMap,
      bumpScale: 0.004,
      roughness: 0.56,
      metalness: 0.04,
    }),
    wicker: new THREE.MeshStandardMaterial({
      map: wickerTex.map,
      bumpMap: wickerTex.bumpMap,
      bumpScale: 0.012,
      roughness: 0.82,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    amberReflector: new THREE.MeshPhysicalMaterial({
      color: 0xffa61a,
      emissive: 0xaa4400,
      emissiveIntensity: 0.3,
      roughness: 0.15,
      clearcoat: 1.0,
    }),
    rubyLight: new THREE.MeshPhysicalMaterial({
      color: 0xd92626,
      emissive: 0xff2a2a,
      emissiveIntensity: 0.45,
      roughness: 0.12,
      clearcoat: 1.0,
    }),
    headlightGlass: new THREE.MeshPhysicalMaterial({
      color: 0xfff8df,
      emissive: 0xffde88,
      emissiveIntensity: 0.5,
      roughness: 0.08,
      metalness: 0.05,
    }),
    woodSlat: new THREE.MeshStandardMaterial({
      color: 0xb9824f,
      roughness: 0.68,
      metalness: 0.02,
    }),
  };

  // 用于整体翘头（wheelie）的枢纽，围绕后轮接地点 (-0.56, 0, 0) 抬头！
  const wheeliePivot = new THREE.Group();
  wheeliePivot.position.set(BIKE_SPEC.rearAxle.x, 0, 0);
  root.add(wheeliePivot);

  const frameRoot = new THREE.Group();
  frameRoot.position.set(-BIKE_SPEC.rearAxle.x, 0, 0);
  wheeliePivot.add(frameRoot);

  const { rearAxle: REAR, frontAxle: FRONT, bottomBracket: BB, seatCluster: SC, headLower: HL, headUpper: HU } =
    BIKE_SPEC;

  // ===================== 1. 后轮 =====================
  const rearWheel = createWheel(materials);
  rearWheel.position.copy(REAR);
  frameRoot.add(rearWheel);

  // ===================== 2. 经典弧形双上管复古车架 =====================
  // 立管（Seat tube）
  frameRoot.add(makeTubeBetween(BB, SC, 0.019, 0.0175, materials.enamel));
  // 头管（Head tube）
  frameRoot.add(makeTubeBetween(HL, HU, 0.022, 0.022, materials.enamel));

  // 黄铜头管套环与中轴五通外壳
  const bbShell = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.082, 20), materials.enamel);
  bbShell.rotation.x = Math.PI / 2;
  bbShell.position.copy(BB);
  bbShell.castShadow = true;
  frameRoot.add(bbShell);

  for (const pt of [HL, HU]) {
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.0245, 0.0245, 0.02, 18), materials.brass);
    lug.position.copy(pt);
    lug.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3().subVectors(HU, HL).normalize()
    );
    frameRoot.add(lug);
  }
  const seatLug = new THREE.Mesh(new THREE.CylinderGeometry(0.0215, 0.0215, 0.026, 16), materials.brass);
  seatLug.position.copy(SC);
  seatLug.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3().subVectors(SC, BB).normalize()
  );
  frameRoot.add(seatLug);

  // 优雅弧形主上管
  frameRoot.add(
    makeCurvedTube(
      [
        new THREE.Vector3(HU.x, HU.y - 0.022, 0),
        new THREE.Vector3(0.11, 0.875, 0),
        new THREE.Vector3(-0.09, 0.84, 0),
        new THREE.Vector3(SC.x, SC.y - 0.015, 0),
      ],
      0.0165,
      materials.enamel
    )
  );

  // 复古副桁架弧管（Cruiser cantilever bar）
  frameRoot.add(
    makeCurvedTube(
      [
        new THREE.Vector3(HU.x + 0.022, HU.y - 0.078, 0),
        new THREE.Vector3(0.08, 0.775, 0),
        new THREE.Vector3(-0.12, 0.735, 0),
        new THREE.Vector3(SC.x + 0.032, SC.y - 0.088, 0),
      ],
      0.012,
      materials.cream
    )
  );

  // 车架中段珊瑚红复古铭牌装饰片
  const badgeGeo = new RoundedBoxGeometry(0.24, 0.054, 0.024, 4, 0.008);
  const badge = new THREE.Mesh(badgeGeo, materials.coral);
  badge.position.set(0.06, 0.818, 0);
  badge.rotation.z = 0.14;
  badge.castShadow = true;
  frameRoot.add(badge);
  const badgeTrim = new THREE.Mesh(new RoundedBoxGeometry(0.20, 0.014, 0.027, 2, 0.003), materials.cream);
  badgeTrim.position.copy(badge.position);
  badgeTrim.rotation.copy(badge.rotation);
  frameRoot.add(badgeTrim);

  // 下管（Down tube，略带弧度承托）
  frameRoot.add(
    makeCurvedTube(
      [
        new THREE.Vector3(HL.x - 0.008, HL.y + 0.025, 0),
        new THREE.Vector3(0.21, 0.57, 0),
        new THREE.Vector3(0.05, 0.43, 0),
        new THREE.Vector3(BB.x + 0.01, BB.y + 0.01, 0),
      ],
      0.0195,
      materials.enamel
    )
  );

  // 后下叉 & 后上叉（左右对称，留足轮胎间隙）
  for (const side of [-1, 1]) {
    frameRoot.add(
      makeCurvedTube(
        [
          new THREE.Vector3(BB.x, BB.y, side * 0.028),
          new THREE.Vector3(-0.24, 0.355, side * 0.062),
          new THREE.Vector3(-0.42, 0.39, side * 0.062),
          new THREE.Vector3(REAR.x, REAR.y, side * 0.056),
        ],
        0.0105,
        materials.enamel,
        20,
        10
      )
    );
    frameRoot.add(
      makeCurvedTube(
        [
          new THREE.Vector3(SC.x, SC.y - 0.02, side * 0.018),
          new THREE.Vector3(-0.36, 0.72, side * 0.056),
          new THREE.Vector3(-0.48, 0.56, side * 0.058),
          new THREE.Vector3(REAR.x, REAR.y, side * 0.056),
        ],
        0.009,
        materials.enamel,
        20,
        10
      )
    );
    // 后叉爪片
    const dropout = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.008, 12), materials.chrome);
    dropout.rotation.x = Math.PI / 2;
    dropout.position.set(REAR.x, REAR.y, side * 0.056);
    frameRoot.add(dropout);
  }

  // 头管前方黄铜船锚徽章
  const headBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.006, 14), materials.brass);
  headBadge.position.set(0.352, 0.81, 0);
  headBadge.rotation.z = Math.PI / 2 - 0.32;
  frameRoot.add(headBadge);

  // ===================== 3. 后挡泥板、尾灯与复古货架 =====================
  const rearFender = createFender(0.442, Math.PI * 0.14, Math.PI * 1.12, 0.094, materials.enamel, materials.cream);
  rearFender.position.copy(REAR);
  frameRoot.add(rearFender);

  // 后挡泥板镀铬支杆
  for (const side of [-1, 1]) {
    for (const ang of [Math.PI * 0.86, Math.PI * 1.07]) {
      const tip = new THREE.Vector3(
        REAR.x + Math.cos(ang) * 0.44,
        REAR.y + Math.sin(ang) * 0.44,
        side * 0.044
      );
      const base = new THREE.Vector3(REAR.x, REAR.y, side * 0.06);
      frameRoot.add(makeTubeBetween(base, tip, 0.0032, 0.0032, materials.chrome, 6));
    }
  }

  // 红宝石复古尾灯 + 小车牌
  const tailLightBase = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.032, 12), materials.chrome);
  tailLightBase.rotation.z = Math.PI / 2 + 0.35;
  tailLightBase.position.set(REAR.x - 0.435, REAR.y + 0.13, 0);
  frameRoot.add(tailLightBase);
  const tailLightLens = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 10), materials.rubyLight);
  tailLightLens.position.set(REAR.x - 0.452, REAR.y + 0.136, 0);
  frameRoot.add(tailLightLens);

  const plate = new THREE.Mesh(
    new RoundedBoxGeometry(0.006, 0.068, 0.128, 2, 0.002),
    new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.42, metalness: 0.2 })
  );
  plate.position.set(REAR.x - 0.435, REAR.y - 0.04, 0);
  plate.rotation.z = -0.18;
  frameRoot.add(plate);

  // 后货架（镀铬框 + 3根实木板条）
  const rackY = 0.89;
  const rackX1 = -0.40;
  const rackX2 = -0.84;
  for (const side of [-1, 1]) {
    frameRoot.add(
      makeTubeBetween(
        new THREE.Vector3(rackX1, rackY, side * 0.075),
        new THREE.Vector3(rackX2, rackY, side * 0.075),
        0.006,
        0.006,
        materials.chrome,
        8
      )
    );
    // 货架斜撑到后轴
    frameRoot.add(
      makeTubeBetween(
        new THREE.Vector3(REAR.x, REAR.y, side * 0.062),
        new THREE.Vector3(rackX2 + 0.07, rackY, side * 0.075),
        0.005,
        0.005,
        materials.chrome,
        8
      )
    );
    // 前连接杆到立管
    frameRoot.add(
      makeTubeBetween(
        new THREE.Vector3(SC.x - 0.02, SC.y - 0.02, side * 0.024),
        new THREE.Vector3(rackX1, rackY, side * 0.075),
        0.005,
        0.005,
        materials.chrome,
        8
      )
    );
  }
  frameRoot.add(
    makeTubeBetween(
      new THREE.Vector3(rackX2, rackY, -0.075),
      new THREE.Vector3(rackX2, rackY, 0.075),
      0.006,
      0.006,
      materials.chrome,
      8
    )
  );
  for (const zOff of [-0.045, 0, 0.045]) {
    const slat = new THREE.Mesh(
      new RoundedBoxGeometry(rackX1 - rackX2 - 0.02, 0.009, 0.032, 2, 0.002),
      materials.woodSlat
    );
    slat.position.set((rackX1 + rackX2) * 0.5, rackY + 0.006, zOff);
    slat.castShadow = true;
    frameRoot.add(slat);
  }

  // ===================== 4. 蜂蜜色皮革弹簧座垫 =====================
  const seatAxis = new THREE.Vector3().subVectors(SC, BB).normalize();
  const seatPostTop = SC.clone().addScaledVector(seatAxis, 0.125);
  frameRoot.add(makeTubeBetween(SC, seatPostTop, 0.013, 0.013, materials.chrome));

  const saddleGroup = new THREE.Group();
  saddleGroup.position.set(-0.34, 0.935, 0);
  frameRoot.add(saddleGroup);

  // 塑形座垫（宽后部 + 窄前鼻）
  const saddleBaseGeo = new THREE.SphereGeometry(0.115, 20, 14);
  saddleBaseGeo.scale(1.28, 0.30, 0.95);
  const posAttr = saddleBaseGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    // 前鼻收窄
    const taper = x > 0 ? Math.max(0.32, 1 - (x / 0.15) * 0.68) : 1 + Math.abs(x) * 0.25;
    // 顶部微凹
    const scoop = y > 0 ? -Math.exp(-x * x * 40) * 0.012 : 0;
    posAttr.setXYZ(i, x, y + scoop, z * taper);
  }
  saddleBaseGeo.computeVertexNormals();
  const saddleMesh = new THREE.Mesh(saddleBaseGeo, materials.leather);
  saddleMesh.castShadow = true;
  saddleMesh.receiveShadow = true;
  saddleGroup.add(saddleMesh);

  // 尾部 5 颗黄铜铆钉
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.34;
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 6), materials.brass);
    rivet.position.set(-0.125 + Math.abs(i) * 0.012, 0.016, Math.sin(a) * 0.088);
    saddleGroup.add(rivet);
  }

  // 双侧镀铬螺旋减震弹簧
  for (const side of [-1, 1]) {
    const springPts = [];
    const turns = 4;
    for (let k = 0; k <= 32; k++) {
      const t = k / 32;
      const a = t * turns * Math.PI * 2;
      springPts.push(new THREE.Vector3(-0.08 + Math.cos(a) * 0.019, -0.015 - t * 0.062, side * 0.056 + Math.sin(a) * 0.019));
    }
    saddleGroup.add(makeCurvedTube(springPts, 0.0042, materials.chrome, 32, 6));
  }

  // ===================== 5. 传动系统（牙盘、飞轮、真实滚动链条、曲柄、自平衡脚踏） =====================
  const driveZ = 0.052;
  const crankGroup = new THREE.Group();
  crankGroup.position.copy(BB);
  frameRoot.add(crankGroup);

  // 前大牙盘（镂空复古圆孔 + 齿圈）
  const ringR = BIKE_SPEC.chainringRadius;
  const ringShape = new THREE.Shape();
  const teeth = 36;
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? ringR + 0.006 : ringR - 0.005;
    if (i === 0) ringShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ringShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ringShape.closePath();
  // 5 个复古圆形镂空
  for (let h = 0; h < 5; h++) {
    const a = (h / 5) * Math.PI * 2;
    const hole = new THREE.Path();
    hole.absarc(Math.cos(a) * (ringR * 0.56), Math.sin(a) * (ringR * 0.56), ringR * 0.23, 0, Math.PI * 2, true);
    ringShape.holes.push(hole);
  }
  const chainringGeo = new THREE.ExtrudeGeometry(ringShape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.0015,
    bevelSize: 0.0015,
    bevelSegments: 2,
  });
  chainringGeo.translate(0, 0, -0.003);
  const chainring = new THREE.Mesh(chainringGeo, materials.chrome);
  chainring.position.z = driveZ;
  chainring.castShadow = true;
  crankGroup.add(chainring);

  // 后飞轮（挂在 rearWheel 上同步高速旋转）
  const cogR = BIKE_SPEC.cogRadius;
  const cogShape = new THREE.Shape();
  const cogTeeth = 16;
  for (let i = 0; i < cogTeeth * 2; i++) {
    const a = (i / (cogTeeth * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? cogR + 0.005 : cogR - 0.004;
    if (i === 0) cogShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else cogShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  cogShape.closePath();
  const cogGeo = new THREE.ExtrudeGeometry(cogShape, { depth: 0.008, bevelEnabled: false });
  cogGeo.translate(0, 0, -0.004);
  const rearCog = new THREE.Mesh(cogGeo, materials.steel);
  rearCog.position.z = driveZ;
  rearWheel.add(rearCog);

  // 纤巧复古半开放式上链罩（无非均匀 scale 偏移，紧贴前牙盘上缘与链条上方 + 双镀铬支架！）
  const guardPts = [];
  for (let k = 0; k <= 8; k++) {
    const ang = THREE.MathUtils.lerp(0.18, Math.PI * 0.56, k / 8);
    guardPts.push(
      new THREE.Vector3(
        BB.x + Math.cos(ang) * (ringR + 0.022),
        BB.y + Math.sin(ang) * (ringR + 0.022),
        driveZ + 0.012
      )
    );
  }
  guardPts.push(
    new THREE.Vector3(-0.24, BB.y + ringR + 0.02, driveZ + 0.012),
    new THREE.Vector3(-0.42, REAR.y + cogR + 0.021, driveZ + 0.012),
    new THREE.Vector3(REAR.x + 0.005, REAR.y + cogR + 0.022, driveZ + 0.012)
  );
  const guardCurve = new THREE.CatmullRomCurve3(guardPts);
  const guardGeo = new THREE.TubeGeometry(guardCurve, 32, 0.0105, 8, false);
  const guardMesh = new THREE.Mesh(guardGeo, materials.cream);
  guardMesh.castShadow = true;
  frameRoot.add(guardMesh);

  // 链罩前后固定小镀铬支架（严丝合缝连接立管与后下叉，绝不悬空！）
  frameRoot.add(
    makeTubeBetween(
      new THREE.Vector3(BB.x - 0.06, BB.y + ringR + 0.018, driveZ + 0.01),
      new THREE.Vector3(BB.x - 0.06, BB.y + ringR + 0.018, 0.012),
      0.0035,
      0.0035,
      materials.chrome,
      6
    )
  );
  frameRoot.add(
    makeTubeBetween(
      new THREE.Vector3(REAR.x + 0.02, REAR.y + cogR + 0.018, driveZ + 0.01),
      new THREE.Vector3(REAR.x + 0.02, REAR.y + 0.005, 0.056),
      0.0035,
      0.0035,
      materials.chrome,
      6
    )
  );

  // 真实外公切线闭合链条（60 节 InstancedMesh 链节）
  const chainLoop = buildChainLoop(BB, ringR, REAR, cogR, driveZ);
  const linkCount = 60;
  const linkGeo = new RoundedBoxGeometry(0.021, 0.0105, 0.011, 2, 0.0025);
  const chainInst = new THREE.InstancedMesh(linkGeo, materials.chainDark, linkCount);
  chainInst.castShadow = false;
  frameRoot.add(chainInst);

  const pinGeo = new THREE.CylinderGeometry(0.0032, 0.0032, 0.0135, 6);
  pinGeo.rotateX(Math.PI / 2);
  const chainPins = new THREE.InstancedMesh(pinGeo, materials.chrome, linkCount);
  frameRoot.add(chainPins);

  const chainDummy = new THREE.Object3D();
  function updateChain(crankAngle) {
    // 骑行前进 (+X) 时，车轮顺时针转（绕 +Z 为负角！），所以牙盘 crankAngle 也为负递增
    const travel = crankAngle * ringR;
    const step = chainLoop.totalLength / linkCount;
    for (let i = 0; i < linkCount; i++) {
      const s = chainLoop.sampleAt(i * step + travel);
      chainDummy.position.set(s.x, s.y, s.z);
      chainDummy.rotation.set(0, 0, s.angle);
      chainDummy.scale.set(1, i % 2 === 0 ? 1.0 : 0.82, i % 2 === 0 ? 1.08 : 0.86);
      chainDummy.updateMatrix();
      chainInst.setMatrixAt(i, chainDummy.matrix);

      chainDummy.scale.set(1, 1, 1);
      chainDummy.updateMatrix();
      chainPins.setMatrixAt(i, chainDummy.matrix);
    }
    chainInst.instanceMatrix.needsUpdate = true;
    chainPins.instanceMatrix.needsUpdate = true;
  }

  // 左右曲柄臂 + 自平衡脚踏
  const Lcrank = BIKE_SPEC.crankLength;
  const pedalZ = BIKE_SPEC.pedalOffsetZ;

  function buildCrankAndPedal(side, phaseOffset) {
    const armHolder = new THREE.Group();
    armHolder.rotation.z = phaseOffset;
    crankGroup.add(armHolder);

    const armZ = side * 0.078;
    const arm = new THREE.Mesh(
      new RoundedBoxGeometry(Lcrank + 0.028, 0.024, 0.014, 3, 0.005),
      materials.chrome
    );
    arm.position.set(Lcrank * 0.5, 0, armZ);
    arm.castShadow = true;
    armHolder.add(arm);

    // 曲柄中心防尘盖
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.018, 12), materials.brass);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = armZ + side * 0.002;
    armHolder.add(cap);

    // 脚踏枢轴
    const pedalPivot = new THREE.Group();
    pedalPivot.position.set(Lcrank, 0, side * pedalZ);
    armHolder.add(pedalPivot);

    // 脚踏钢轴连接曲柄
    const spindle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0065, 0.0065, Math.abs(pedalZ - 0.078) + 0.03, 10),
      materials.steel
    );
    spindle.rotation.x = Math.PI / 2;
    spindle.position.z = -side * (Math.abs(pedalZ - 0.078) * 0.5);
    pedalPivot.add(spindle);

    // 复古橡胶块防滑脚踏平台 + 镀铬边框 + 琥珀反光条
    const plat = new THREE.Mesh(
      new RoundedBoxGeometry(0.105, 0.026, 0.078, 3, 0.005),
      materials.rubber
    );
    plat.castShadow = true;
    pedalPivot.add(plat);

    for (const endZ of [-0.04, 0.04]) {
      const capPlate = new THREE.Mesh(
        new RoundedBoxGeometry(0.11, 0.022, 0.008, 2, 0.002),
        materials.chrome
      );
      capPlate.position.z = endZ;
      pedalPivot.add(capPlate);
    }
    for (const fx of [-0.053, 0.053]) {
      const ref = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.011, 0.048), materials.amberReflector);
      ref.position.x = fx;
      pedalPivot.add(ref);
    }

    // 供鹈鹕脚掌 IK 直接读取的脚踏顶面锚点
    const footAnchor = new THREE.Object3D();
    footAnchor.position.set(0.005, BIKE_SPEC.pedalTopOffset, 0);
    pedalPivot.add(footAnchor);

    return { pedalPivot, footAnchor };
  }

  const rightPedal = buildCrankAndPedal(1, 0);
  const leftPedal = buildCrankAndPedal(-1, Math.PI);

  // ===================== 6. 完整转向总成（精确绕头管轴旋转） =====================
  const steerAxis = new THREE.Vector3().subVectors(HU, HL).normalize();
  const steerBase = new THREE.Group();
  steerBase.position.copy(HL);
  steerBase.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), steerAxis);
  frameRoot.add(steerBase);

  const steerPivot = new THREE.Group(); // 绕局部 Y 轴即头管中心轴转向！
  steerBase.add(steerPivot);

  // 反向变换容器，让我们仍能使用直观的车架绝对坐标摆放前叉、前轮、车把与车篮！
  const steerWorldSpace = new THREE.Group();
  const invQuat = steerBase.quaternion.clone().invert();
  steerWorldSpace.quaternion.copy(invQuat);
  steerWorldSpace.position.copy(HL).negate().applyQuaternion(invQuat);
  steerPivot.add(steerWorldSpace);

  // 前轮
  const frontWheel = createWheel(materials);
  frontWheel.position.copy(FRONT);
  steerWorldSpace.add(frontWheel);

  // 前叉肩盖
  const forkCrown = new THREE.Mesh(new RoundedBoxGeometry(0.048, 0.026, 0.095, 3, 0.006), materials.chrome);
  forkCrown.position.set(HL.x + 0.006, HL.y - 0.018, 0);
  forkCrown.rotation.z = 0.32;
  steerWorldSpace.add(forkCrown);

  // 优雅前掠弯管前叉（双侧）
  for (const side of [-1, 1]) {
    steerWorldSpace.add(
      makeCurvedTube(
        [
          new THREE.Vector3(HL.x + 0.008, HL.y - 0.02, side * 0.042),
          new THREE.Vector3(0.415, 0.59, side * 0.056),
          new THREE.Vector3(0.49, 0.48, side * 0.058),
          new THREE.Vector3(FRONT.x, FRONT.y, side * 0.056),
        ],
        0.012,
        materials.enamel,
        22,
        12
      )
    );
    // 镀铬叉脚装饰袜套
    steerWorldSpace.add(
      makeCurvedTube(
        [
          new THREE.Vector3(0.505, 0.466, side * 0.0575),
          new THREE.Vector3(FRONT.x, FRONT.y, side * 0.056),
        ],
        0.013,
        materials.chrome,
        8,
        10
      )
    );
  }

  // 前挡泥板 + 镀铬支杆
  const frontFender = createFender(0.442, Math.PI * 0.22, Math.PI * 1.16, 0.094, materials.enamel, materials.cream);
  frontFender.position.copy(FRONT);
  steerWorldSpace.add(frontFender);
  for (const side of [-1, 1]) {
    for (const ang of [Math.PI * 0.88, Math.PI * 1.1]) {
      const tip = new THREE.Vector3(
        FRONT.x + Math.cos(ang) * 0.44,
        FRONT.y + Math.sin(ang) * 0.44,
        side * 0.044
      );
      steerWorldSpace.add(
        makeTubeBetween(new THREE.Vector3(FRONT.x, FRONT.y, side * 0.06), tip, 0.0032, 0.0032, materials.chrome, 6)
      );
    }
  }

  // 复古鹅颈立管（Quill Stem）
  const stemTop = HU.clone().addScaledVector(steerAxis, 0.19);
  const barCenter = new THREE.Vector3(stemTop.x + 0.055, stemTop.y + 0.015, 0);
  steerWorldSpace.add(
    makeCurvedTube(
      [
        HU.clone(),
        HU.clone().addScaledVector(steerAxis, 0.14),
        stemTop,
        barCenter,
      ],
      0.0135,
      materials.chrome,
      16,
      12
    )
  );
  const stemClamp = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.044, 14), materials.chrome);
  stemClamp.rotation.x = Math.PI / 2;
  stemClamp.position.copy(barCenter);
  steerWorldSpace.add(stemClamp);

  // 宽大后掠海滨巡航车把（精准匹配鹈鹕双翼自然前伸抓握位置）
  const gripAnchors = {};
  for (const side of [-1, 1]) {
    const pts = [
      barCenter.clone(),
      new THREE.Vector3(barCenter.x + 0.015, barCenter.y + 0.032, side * 0.12),
      new THREE.Vector3(barCenter.x - 0.025, barCenter.y + 0.055, side * 0.245),
      new THREE.Vector3(barCenter.x - 0.135, barCenter.y + 0.042, side * 0.295),
    ];
    steerWorldSpace.add(makeCurvedTube(pts, 0.0115, materials.chrome, 22, 12));

    // 缝线棕皮革把套
    const pGripStart = new THREE.Vector3(barCenter.x - 0.042, barCenter.y + 0.053, side * 0.258);
    const pGripEnd = new THREE.Vector3(barCenter.x - 0.148, barCenter.y + 0.039, side * 0.30);
    steerWorldSpace.add(makeTubeBetween(pGripStart, pGripEnd, 0.0165, 0.0175, materials.leather, 14));

    // 复古黄铜把堵
    const endCap = new THREE.Mesh(new THREE.SphereGeometry(0.0175, 10, 8), materials.brass);
    endCap.position.copy(pGripEnd);
    steerWorldSpace.add(endCap);

    // 镀铬手刹拉杆
    steerWorldSpace.add(
      makeCurvedTube(
        [
          new THREE.Vector3(barCenter.x - 0.035, barCenter.y + 0.042, side * 0.245),
          new THREE.Vector3(barCenter.x - 0.005, barCenter.y + 0.022, side * 0.265),
          new THREE.Vector3(barCenter.x - 0.075, barCenter.y + 0.005, side * 0.305),
        ],
        0.0042,
        materials.chrome,
        10,
        6
      )
    );

    const anchor = new THREE.Object3D();
    anchor.position.copy(pGripStart).lerp(pGripEnd, 0.55);
    anchor.position.y += 0.016;
    steerWorldSpace.add(anchor);
    if (side === 1) gripAnchors.right = anchor;
    else gripAnchors.left = anchor;
  }

  // 右手把亮闪闪黄铜车铃（可动画敲响！）
  const bellGroup = new THREE.Group();
  bellGroup.position.set(barCenter.x - 0.005, barCenter.y + 0.072, 0.195);
  steerWorldSpace.add(bellGroup);

  const bellDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.028, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    materials.brass
  );
  bellDome.castShadow = true;
  bellGroup.add(bellDome);
  const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.012, 16), materials.chrome);
  bellBase.position.y = -0.006;
  bellGroup.add(bellBase);
  const bellNut = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), materials.chrome);
  bellNut.position.y = 0.029;
  bellGroup.add(bellNut);

  const bellStriker = new THREE.Group();
  bellStriker.position.set(0, -0.004, 0.01);
  const strikerArm = new THREE.Mesh(new RoundedBoxGeometry(0.036, 0.007, 0.01, 2, 0.002), materials.chrome);
  strikerArm.position.set(-0.022, 0, 0.016);
  bellStriker.add(strikerArm);
  bellGroup.add(bellStriker);

  const bellAnchor = new THREE.Object3D();
  bellAnchor.position.set(-0.02, 0.025, 0.02);
  bellGroup.add(bellAnchor);

  // 镀铬子弹头复古车灯 + 柔和体积光锥（黄昏/夜晚自动点亮）
  const lampGroup = new THREE.Group();
  lampGroup.position.set(0.54, 0.904, 0);
  steerWorldSpace.add(lampGroup);
  const lampBody = new THREE.Mesh(new THREE.SphereGeometry(0.036, 18, 14), materials.chrome);
  lampBody.scale.set(1.55, 0.94, 0.94);
  lampBody.castShadow = true;
  lampGroup.add(lampBody);
  const lampBezel = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.0045, 10, 20), materials.brass);
  lampBezel.rotation.y = Math.PI / 2;
  lampBezel.position.x = 0.04;
  lampGroup.add(lampBezel);
  const lampLens = new THREE.Mesh(
    new THREE.SphereGeometry(0.031, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    materials.headlightGlass
  );
  lampLens.rotation.z = -Math.PI / 2;
  lampLens.position.x = 0.036;
  lampGroup.add(lampLens);

  // 车灯体积光束锥（自定义菲涅尔+纵深羽化 GLSL 着色器，丝滑海雾光晕无硬切边！）
  const beamLen = 3.8;
  const beamGeo = new THREE.ConeGeometry(0.76, beamLen, 32, 1, true);
  beamGeo.translate(0, -beamLen * 0.5, 0);
  beamGeo.rotateZ(Math.PI / 2 - 0.14);
  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xffe8a8) },
      uOpacity: { value: 0.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        // vUv.y = 1 在灯口顶点, 0 在远端底面
        float along = smoothstep(0.0, 0.85, vUv.y);
        float nearFade = smoothstep(1.0, 0.94, vUv.y);
        float edge = pow(abs(dot(normalize(vNormalV), normalize(vViewDir))), 2.35);
        float alpha = along * along * nearFade * edge * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  const headlightBeam = new THREE.Mesh(beamGeo, beamMat);
  headlightBeam.position.set(0.045, 0, 0);
  lampGroup.add(headlightBeam);

  // 真实 SpotLight（夜晚照亮前方木栈道）
  const headlightSpot = new THREE.SpotLight(0xffe19c, 0, 12, Math.PI * 0.24, 0.65, 1.4);
  headlightSpot.position.set(0.06, 0, 0);
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(4.5, -0.88, 0);
  lampGroup.add(spotTarget);
  headlightSpot.target = spotTarget;
  lampGroup.add(headlightSpot);

  // ===================== 7. 前置编织藤篮 + 鲜活小鱼 + 卷起的条纹沙滩巾 =====================
  const basketGroup = new THREE.Group();
  basketGroup.position.set(0.51, 1.052, 0);
  steerWorldSpace.add(basketGroup);

  // 下方支架连至前叉肩
  steerWorldSpace.add(
    makeCurvedTube(
      [
        new THREE.Vector3(HL.x + 0.015, HL.y - 0.01, 0),
        new THREE.Vector3(0.465, 0.82, 0),
        new THREE.Vector3(0.50, 0.96, 0),
      ],
      0.007,
      materials.chrome,
      14,
      8
    )
  );

  // 梯形开口藤篮（上宽下窄圆角矩形）
  const bwTop = 0.23, bdTop = 0.31, bwBot = 0.16, bdBot = 0.23, bh = 0.185;
  const wallGeo = new THREE.CylinderGeometry(1, 0.73, bh, 24, 4, true);
  // 将圆截面平滑塑形为圆角方篮（superellipse）
  const wPos = wallGeo.attributes.position;
  for (let i = 0; i < wPos.count; i++) {
    const x = wPos.getX(i);
    const y = wPos.getY(i);
    const z = wPos.getZ(i);
    const ang = Math.atan2(z, x);
    const rScale = Math.hypot(x, z);
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.56);
    const sz = Math.sign(sa) * Math.pow(Math.abs(sa), 0.56);
    wPos.setXYZ(i, sx * (bwTop * 0.5) * rScale, y, sz * (bdTop * 0.5) * rScale);
  }
  wallGeo.computeVertexNormals();
  const basketShell = new THREE.Mesh(wallGeo, materials.wicker);
  basketShell.castShadow = true;
  basketShell.receiveShadow = true;
  basketGroup.add(basketShell);

  // 藤篮底部
  const basketFloor = new THREE.Mesh(
    new RoundedBoxGeometry(bwBot, 0.016, bdBot, 3, 0.006),
    materials.wicker
  );
  basketFloor.position.y = -bh * 0.5 + 0.008;
  basketGroup.add(basketFloor);

  // 粗编织篮口滚边
  const rimPts = [];
  for (let i = 0; i < 32; i++) {
    const ang = (i / 32) * Math.PI * 2;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    rimPts.push(
      new THREE.Vector3(
        Math.sign(ca) * Math.pow(Math.abs(ca), 0.56) * (bwTop * 0.5),
        bh * 0.5,
        Math.sign(sa) * Math.pow(Math.abs(sa), 0.56) * (bdTop * 0.5)
      )
    );
  }
  const basketRimCurve = new THREE.CatmullRomCurve3(rimPts, true);
  const basketRim = new THREE.Mesh(
    new THREE.TubeGeometry(basketRimCurve, 40, 0.013, 10, true),
    materials.wicker
  );
  basketRim.castShadow = true;
  basketGroup.add(basketRim);

  // 两条棕皮革搭扣绑带把篮子固定到车把上
  for (const side of [-1, 1]) {
    const strap = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.022, 0.018, 2, 0.004), materials.leather);
    strap.position.set(-0.145, 0.075, side * 0.095);
    strap.rotation.z = -0.34;
    basketGroup.add(strap);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.028, 0.024), materials.brass);
    buckle.position.set(-0.12, 0.068, side * 0.095);
    basketGroup.add(buckle);
  }

  // 篮内卷起的蓝白沙滩巾
  const towel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.044, 0.21, 14),
    new THREE.MeshStandardMaterial({ color: 0xf6efe1, roughness: 0.9 })
  );
  towel.rotation.x = Math.PI / 2;
  towel.rotation.z = 0.14;
  towel.position.set(-0.03, -0.025, 0);
  basketGroup.add(towel);

  // 篮内 3 条闪闪发光的新鲜海鱼（尾巴探出篮口，随骑行颠簸微微摆动！）
  const basketFish = [];
  const fishConfigs = [
    { pos: [0.035, 0.068, 0.075], rot: [0.15, 0.35, 0.88], scale: 1.12, tint: 0x4b93bf },
    { pos: [0.028, 0.078, -0.06], rot: [-0.2, -0.25, 0.72], scale: 1.05, tint: 0x62a9cf },
    { pos: [-0.01, 0.088, 0.01], rot: [0.08, 0.05, 1.08], scale: 1.08, tint: 0x3f84b2 },
  ];
  for (const cfg of fishConfigs) {
    const f = createFishMesh(cfg.scale, cfg.tint);
    f.position.set(...cfg.pos);
    f.rotation.set(...cfg.rot);
    basketGroup.add(f);
    basketFish.push({ mesh: f, basePos: f.position.clone(), baseRot: f.rotation.clone() });
  }

  // 抛鱼起点锚点
  const fishLaunchAnchor = new THREE.Object3D();
  fishLaunchAnchor.position.set(0.01, 0.11, 0.01);
  basketGroup.add(fishLaunchAnchor);

  // 初始化链条矩阵
  updateChain(0);

  /**
   * 每帧更新自行车机械运动状态
   */
  function update({
    crankAngle = 0,
    wheelAngle = 0,
    steerAngle = 0,
    wheelieAngle = 0,
    leanAngle = 0,
    roadBump = 0,
    bellRingT = 0,
    time = 0,
    speedNorm = 1,
    hideMiddleFish = false,
  }) {
    // 翘头 & 柔和车身摇摆（真实踩踏时车架左右极微倾摆）
    wheeliePivot.rotation.z = wheelieAngle;
    frameRoot.rotation.x = leanAngle;
    // 轮胎轻微弹性压迫感
    frameRoot.position.y = roadBump;

    // 车轮旋转（绕 +Z 负向为向 +X 前进滚动）
    rearWheel.rotation.z = wheelAngle;
    frontWheel.rotation.z = wheelAngle;

    // 曲柄旋转
    crankGroup.rotation.z = crankAngle;

    // 脚踏自平衡 + 踩踏发力时的自然轻微踝角摆动
    const ankleTiltR = Math.sin(crankAngle) * 0.16 - 0.06;
    const ankleTiltL = Math.sin(crankAngle + Math.PI) * 0.16 - 0.06;
    rightPedal.pedalPivot.rotation.z = -crankAngle + ankleTiltR;
    leftPedal.pedalPivot.rotation.z = -(crankAngle + Math.PI) + ankleTiltL;

    // 同步滚动链条
    updateChain(crankAngle);

    // 转向总成绕精确头管轴转动
    steerPivot.rotation.y = steerAngle;

    // 车铃敲击震动
    if (bellRingT > 0) {
      const vib = Math.sin(bellRingT * 95) * bellRingT * 0.08;
      bellDome.rotation.z = vib;
      bellDome.rotation.x = Math.cos(bellRingT * 82) * bellRingT * 0.06;
      bellStriker.rotation.y = Math.sin(bellRingT * Math.PI * 4) * 0.55;
    } else {
      bellDome.rotation.set(0, 0, 0);
      bellStriker.rotation.y = 0;
    }

    // 车篮里的小鱼随海风与栈道木缝轻微弹跳摇尾
    basketFish.forEach((item, idx) => {
      if (idx === 2) {
        item.mesh.visible = !hideMiddleFish;
      }
      const bounce = Math.sin(time * (6 + speedNorm * 6) + idx * 1.9) * (0.004 + speedNorm * 0.005);
      item.mesh.position.y = item.basePos.y + bounce;
      item.mesh.rotation.z = item.baseRot.z + Math.sin(time * 4.2 + idx * 2.1) * 0.06;
      const tail = item.mesh.userData.tailPivot;
      if (tail) {
        tail.rotation.y = Math.sin(time * (9 + idx * 2.3) + idx) * 0.34;
      }
    });
  }

  /**
   * 随昼夜模式调节车灯与尾灯亮度
   */
  function setNightIntensity(intensity) {
    materials.headlightGlass.emissiveIntensity = 0.35 + intensity * 2.4;
    materials.rubyLight.emissiveIntensity = 0.4 + intensity * 2.2;
    beamMat.uniforms.uOpacity.value = intensity * 0.34;
    headlightBeam.visible = intensity > 0.01;
    headlightSpot.intensity = intensity * 15.0;
  }

  return {
    root,
    wheeliePivot,
    frameRoot,
    rightFootAnchor: rightPedal.footAnchor,
    leftFootAnchor: leftPedal.footAnchor,
    rightGripAnchor: gripAnchors.right,
    leftGripAnchor: gripAnchors.left,
    bellAnchor,
    bellGroup,
    fishLaunchAnchor,
    saddleGroup,
    update,
    setNightIntensity,
  };
}
