import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createWoodPlankTextures } from './textures.js';

/**
 * 3 套精心调校的海滨时段氛围配置
 */
export const MOODS = {
  afternoon: {
    name: '暖阳午后',
    skyTop: new THREE.Color(0x2d8be0),
    skyMid: new THREE.Color(0x7ac7f5),
    skyHorizon: new THREE.Color(0xfcead2),
    sunColor: new THREE.Color(0xfff4d6),
    sunDir: new THREE.Vector3(0.48, 0.56, -0.67).normalize(),
    sunIntensity: 2.65,
    hemiSky: new THREE.Color(0xa6dcff),
    hemiGround: new THREE.Color(0xd2a878),
    hemiIntensity: 1.05,
    rimColor: new THREE.Color(0xfff0c8),
    rimIntensity: 0.75,
    fogColor: new THREE.Color(0xd9eff9),
    fogNear: 28,
    fogFar: 135,
    waterShallow: new THREE.Color(0x47d2c8),
    waterDeep: new THREE.Color(0x0f6ca3),
    waterSpec: new THREE.Color(0xfff6dc),
    cloudColor: new THREE.Color(0xffffff),
    cloudShadow: new THREE.Color(0xcde2f4),
    nightFactor: 0.0,
    exposure: 1.08,
  },
  sunset: {
    name: '落日余晖',
    skyTop: new THREE.Color(0x28366b),
    skyMid: new THREE.Color(0xd96b59),
    skyHorizon: new THREE.Color(0xffca7a),
    sunColor: new THREE.Color(0xffb463),
    sunDir: new THREE.Vector3(0.56, 0.16, -0.81).normalize(),
    sunIntensity: 2.9,
    hemiSky: new THREE.Color(0xffb88c),
    hemiGround: new THREE.Color(0x5e3b38),
    hemiIntensity: 0.85,
    rimColor: new THREE.Color(0xff944d),
    rimIntensity: 1.15,
    fogColor: new THREE.Color(0xf4b684),
    fogNear: 24,
    fogFar: 120,
    waterShallow: new THREE.Color(0x3a8d96),
    waterDeep: new THREE.Color(0x1b3763),
    waterSpec: new THREE.Color(0xffca72),
    cloudColor: new THREE.Color(0xffdfba),
    cloudShadow: new THREE.Color(0xa85f70),
    nightFactor: 0.58,
    exposure: 1.02,
  },
  night: {
    name: '星光夜骑',
    skyTop: new THREE.Color(0x070d1f),
    skyMid: new THREE.Color(0x122244),
    skyHorizon: new THREE.Color(0x25436e),
    sunColor: new THREE.Color(0xc8deff), // 银白月光
    sunDir: new THREE.Vector3(-0.35, 0.52, -0.78).normalize(),
    sunIntensity: 0.95,
    hemiSky: new THREE.Color(0x3b5f96),
    hemiGround: new THREE.Color(0x1b1a26),
    hemiIntensity: 0.52,
    rimColor: new THREE.Color(0x88b8ff),
    rimIntensity: 0.72,
    fogColor: new THREE.Color(0x142645),
    fogNear: 22,
    fogFar: 112,
    waterShallow: new THREE.Color(0x164a66),
    waterDeep: new THREE.Color(0x071a30),
    waterSpec: new THREE.Color(0xd2e6ff),
    cloudColor: new THREE.Color(0x415c82),
    cloudShadow: new THREE.Color(0x1c2b45),
    nightFactor: 1.0,
    exposure: 1.06,
  },
};

/**
 * 构建带柔和太阳/月亮光晕与地平线大气渐变的程序化天空穹顶
 */
function createSkyDome() {
  const uniforms = {
    uTop: { value: MOODS.afternoon.skyTop.clone() },
    uMid: { value: MOODS.afternoon.skyMid.clone() },
    uHorizon: { value: MOODS.afternoon.skyHorizon.clone() },
    uSunDir: { value: MOODS.afternoon.sunDir.clone() },
    uSunColor: { value: MOODS.afternoon.sunColor.clone() },
    uNight: { value: 0.0 },
    uTime: { value: 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uNight;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);

        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
        col = mix(col, uTop, smoothstep(0.22, 0.88, h));

        // 太阳 / 月亮圆盘与柔和大光晕
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float disk = smoothstep(0.9968, 0.9986, sunDot);
        float halo1 = pow(sunDot, 22.0) * 0.42;
        float halo2 = pow(sunDot, 4.5) * 0.18;
        col += uSunColor * (halo2 + halo1 + disk * 1.85);

        // 夜晚细腻圆润闪烁星空（无像素方块感）
        if (uNight > 0.05 && d.y > 0.04) {
          vec3 scaled = d * 135.0;
          vec3 cell = floor(scaled);
          vec3 f = fract(scaled) - 0.5;
          float rnd = hash(cell);
          if (rnd > 0.985) {
            vec3 offset = (vec3(hash(cell + 1.1), hash(cell + 2.3), hash(cell + 3.7)) - 0.5) * 0.48;
            float dist = length(f - offset);
            float starDot = smoothstep(0.16, 0.02, dist);
            float twinkle = 0.55 + 0.45 * sin(uTime * (2.2 + fract(rnd * 73.1) * 4.2) + rnd * 100.0);
            float starVis = smoothstep(0.04, 0.26, d.y) * smoothstep(0.25, 1.0, uNight);
            col += mix(vec3(0.86, 0.93, 1.0), vec3(1.0, 0.95, 0.84), fract(rnd * 31.7)) * starDot * twinkle * starVis * 1.15;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(170, 32, 20), mat);
  return { mesh, uniforms };
}

/**
 * 构建带多层波浪、菲涅尔反射、岸边浪花与闪耀日光的 GLSL 碧蓝大海
 */
function createOcean() {
  const uniforms = {
    uTime: { value: 0 },
    uScrollX: { value: 0 },
    uShallow: { value: MOODS.afternoon.waterShallow.clone() },
    uDeep: { value: MOODS.afternoon.waterDeep.clone() },
    uSkyHorizon: { value: MOODS.afternoon.skyHorizon.clone() },
    uSpecColor: { value: MOODS.afternoon.waterSpec.clone() },
    uSunDir: { value: MOODS.afternoon.sunDir.clone() },
    uFogColor: { value: MOODS.afternoon.fogColor.clone() },
    uFogNear: { value: MOODS.afternoon.fogNear },
    uFogFar: { value: MOODS.afternoon.fogFar },
  };

  const geo = new THREE.PlaneGeometry(340, 220, 120, 80);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uScrollX;
      varying vec3 vWorldPos;
      varying float vWaveH;

      float wave(vec2 p, float t) {
        float w = sin(p.x * 0.34 + t * 1.45 + p.y * 0.16) * 0.14;
        w += sin(p.x * -0.22 + p.y * 0.48 + t * 1.9) * 0.10;
        w += sin(p.x * 0.78 - p.y * 0.62 + t * 2.6) * 0.045;
        return w;
      }

      void main() {
        vec3 pos = position;
        vec2 wp = vec2(pos.x + uScrollX, pos.z);
        float h = wave(wp, uTime);
        pos.y += h;
        vWaveH = h;
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uScrollX;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSpecColor;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      varying vec3 vWorldPos;
      varying float vWaveH;

      void main() {
        vec2 p = vec2(vWorldPos.x + uScrollX, vWorldPos.z);

        // 精细解析法线扰动，制造波光粼粼的碎金效果
        float nx = cos(p.x * 0.95 + uTime * 2.1 + p.y * 0.4) * 0.12
                 + cos(p.x * 2.4 - p.y * 1.9 + uTime * 3.4) * 0.06
                 + sin(p.x * 5.2 + p.y * 4.1 - uTime * 4.3) * 0.025;
        float nz = sin(p.y * 1.15 + uTime * 1.8 - p.x * 0.35) * 0.12
                 + sin(p.y * 2.8 + p.x * 2.1 + uTime * 3.1) * 0.055
                 + cos(p.x * 4.8 - p.y * 5.6 + uTime * 4.8) * 0.025;
        vec3 N = normalize(vec3(nx, 1.0, nz));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // 浅水翡翠 -> 深海蔚蓝渐变
        float distFromPier = clamp((-vWorldPos.z - 1.5) / 38.0, 0.0, 1.0);
        vec3 waterCol = mix(uShallow, uDeep, pow(distFromPier, 0.72));

        // 浪脊微亮透光感
        waterCol += vec3(0.06, 0.14, 0.13) * smoothstep(0.04, 0.24, vWaveH);

        // 菲涅尔天空倒影
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
        waterCol = mix(waterCol, uSkyHorizon, clamp(fresnel * 0.68, 0.0, 0.72));

        // 璀璨太阳/月亮镜面碎光
        vec3 H = normalize(L + V);
        float specBroad = pow(max(dot(N, H), 0.0), 42.0) * 0.52;
        float specGlint = pow(max(dot(N, H), 0.0), 320.0) * 2.4;
        waterCol += uSpecColor * (specBroad + specGlint);

        // 栈道木桩附近柔和拍岸白沫线
        float pierDist = abs(vWorldPos.z + 2.2);
        float foamWave = sin(p.x * 0.9 + uTime * 2.6) * 0.35 + sin(p.x * 2.3 - uTime * 3.2) * 0.18;
        float foamBand = smoothstep(2.4 + foamWave, 0.35, pierDist) * 0.42;
        float rippleRing = smoothstep(0.82, 0.96, sin(pierDist * 4.5 - uTime * 3.2 + foamWave * 2.0))
                         * smoothstep(4.5, 0.8, pierDist) * 0.32;
        waterCol = mix(waterCol, vec3(0.95, 0.99, 1.0), clamp(foamBand + rippleRing, 0.0, 0.65));

        // 柔和距离雾与天空融合
        float camDist = length(cameraPosition - vWorldPos);
        float fogF = smoothstep(uFogNear, uFogFar, camDist);
        waterCol = mix(waterCol, uFogColor, fogF);

        gl_FragColor = vec4(waterCol, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, -1.65, -72);
  return { mesh, uniforms };
}

/**
 * 构建可爱蓬松的吉卜力风雕塑云朵
 */
function createCloudMesh(material) {
  const g = new THREE.Group();
  const puffs = [
    [0, 0, 0, 2.2, 1.45, 1.5],
    [-1.9, -0.25, 0.2, 1.55, 1.1, 1.2],
    [1.85, -0.2, -0.1, 1.65, 1.15, 1.25],
    [-0.9, 0.65, -0.2, 1.35, 1.05, 1.1],
    [0.95, 0.55, 0.25, 1.25, 0.95, 1.0],
    [3.1, -0.45, 0, 1.05, 0.72, 0.9],
    [-3.1, -0.5, -0.1, 0.95, 0.68, 0.85],
  ];
  const baseGeo = new THREE.SphereGeometry(1, 14, 12);
  for (const [x, y, z, sx, sy, sz] of puffs) {
    const m = new THREE.Mesh(baseGeo, material);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    g.add(m);
  }
  return g;
}

/**
 * 构建摇曳的海滨椰子树
 */
function createPalmTree(scale = 1, curveSign = 1) {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a6443, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x3b8f52,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const coconutMat = new THREE.MeshStandardMaterial({ color: 0x5c3b1e, roughness: 0.8 });

  const pts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.25 * curveSign, 1.6, 0.1),
    new THREE.Vector3(0.65 * curveSign, 3.2, -0.1),
    new THREE.Vector3(0.95 * curveSign, 4.6, 0.05),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const segs = 10;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const p0 = curve.getPoint(t0);
    const p1 = curve.getPoint(t1);
    const r0 = THREE.MathUtils.lerp(0.25, 0.13, t0);
    const r1 = THREE.MathUtils.lerp(0.23, 0.11, t1);
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, dir.length() * 1.06, 8), trunkMat);
    seg.position.copy(p0).add(p1).multiplyScalar(0.5);
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    g.add(seg);
  }

  const crown = new THREE.Group();
  crown.position.copy(pts[3]);
  g.add(crown);

  // 几颗圆滚滚的小椰子
  for (let c = 0; c < 3; c++) {
    const a = (c / 3) * Math.PI * 2;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), coconutMat);
    nut.position.set(Math.cos(a) * 0.18, -0.1, Math.sin(a) * 0.18);
    crown.add(nut);
  }

  // 8 片自然下垂的弧形椰叶
  const frondGeo = new THREE.PlaneGeometry(2.3, 0.62, 8, 2);
  frondGeo.translate(1.15, 0, 0);
  frondGeo.rotateX(-Math.PI / 2);
  const fPos = frondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const x = fPos.getX(i);
    const z = fPos.getZ(i);
    const u = x / 2.3;
    const wScale = Math.sin(Math.pow(u, 0.65) * Math.PI);
    const droop = Math.sin(u * Math.PI * 0.85) * 0.42 - u * u * 1.15;
    const vFold = -Math.abs(z) * 0.35;
    fPos.setXYZ(i, x, droop + vFold, z * Math.max(0.05, wScale));
  }
  frondGeo.computeVertexNormals();

  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + (k % 2) * 0.12;
    const leaf = new THREE.Mesh(frondGeo, leafMat);
    leaf.rotation.y = a;
    leaf.rotation.z = k % 2 === 0 ? 0.22 : -0.05;
    crown.add(leaf);
  }

  g.scale.setScalar(scale);
  g.userData.crown = crown;
  return g;
}

/**
 * 构建远处礁石岛 + 红白条纹经典灯塔（带旋转体积光束！）
 */
function createLighthouseIsland() {
  const group = new THREE.Group();

  // 礁石与草坡
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6f7378, roughness: 0.92, flatShading: true });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x5da160, roughness: 0.88, flatShading: true });

  const rockBase = new THREE.Mesh(new THREE.DodecahedronGeometry(6.5, 1), rockMat);
  rockBase.scale.set(2.2, 0.52, 1.35);
  rockBase.position.y = -0.3;
  group.add(rockBase);

  const grassTop = new THREE.Mesh(new THREE.SphereGeometry(5.6, 12, 8), grassMat);
  grassTop.scale.set(1.9, 0.42, 1.15);
  grassTop.position.y = 1.4;
  group.add(grassTop);

  // 红白相间灯塔塔身
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf7f3ea, roughness: 0.55 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xd64638, roughness: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x222c38, roughness: 0.45 });

  const towerY = 2.7;
  const bands = 5;
  const bandH = 2.0;
  for (let i = 0; i < bands; i++) {
    const rBot = THREE.MathUtils.lerp(1.85, 1.05, i / bands);
    const rTop = THREE.MathUtils.lerp(1.85, 1.05, (i + 1) / bands);
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, bandH, 16),
      i % 2 === 0 ? whiteMat : redMat
    );
    seg.position.y = towerY + (i + 0.5) * bandH;
    group.add(seg);
  }

  // 观景平台、玻璃灯室与尖顶
  const topY = towerY + bands * bandH;
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.25, 0.35, 16), darkMat);
  deck.position.y = topY + 0.15;
  group.add(deck);

  const glassMat = new THREE.MeshBasicMaterial({ color: 0xfff3b8 });
  const lampRoom = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 1.45, 14), glassMat);
  lampRoom.position.y = topY + 1.0;
  group.add(lampRoom);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.22, 1.5, 14), redMat);
  roof.position.y = topY + 2.4;
  group.add(roof);

  // 旋转双侧柔光羽化探照光束
  const beamPivot = new THREE.Group();
  beamPivot.position.y = topY + 1.0;
  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xffeaa3) },
      uOpacity: { value: 0.04 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float fade = pow(smoothstep(0.0, 0.92, vUv.y), 1.8);
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
        gl_FragColor = vec4(uColor, fade * edge * uOpacity);
      }
    `,
  });
  for (const dir of [-1, 1]) {
    const cGeo = new THREE.ConeGeometry(4.2, 32, 16, 1, true);
    cGeo.translate(0, -16, 0);
    cGeo.rotateZ(dir * (Math.PI / 2));
    beamPivot.add(new THREE.Mesh(cGeo, beamMat));
  }
  group.add(beamPivot);

  // 塔旁小屋
  const cottage = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.0, 2.4), whiteMat);
  cottage.position.set(3.4, 3.6, 0.2);
  group.add(cottage);
  const cRoof = new THREE.Mesh(new THREE.ConeGeometry(2.55, 1.4, 4), redMat);
  cRoof.rotation.y = Math.PI / 4;
  cRoof.position.set(3.4, 5.2, 0.2);
  group.add(cRoof);

  group.userData = { beamPivot, beamMat };
  return group;
}

/**
 * 构建海面随波轻摇的白色小帆船
 */
function createSailboat(sailTint = 0xfffaf0, stripeColor = 0xe45e45) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.45 });
  const accentMat = new THREE.MeshStandardMaterial({ color: stripeColor, roughness: 0.45 });
  const sailMat = new THREE.MeshStandardMaterial({ color: sailTint, roughness: 0.72, side: THREE.DoubleSide });
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x6f5136, roughness: 0.75 });

  const hull = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.6, 6), hullMat);
  hull.rotation.z = -Math.PI / 2;
  hull.scale.set(0.45, 1, 0.78);
  hull.position.y = 0.25;
  g.add(hull);

  const hullStripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 1.15), accentMat);
  hullStripe.position.set(-0.2, 0.35, 0);
  g.add(hullStripe);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 4.1, 8), mastMat);
  mast.position.set(0.1, 2.3, 0);
  g.add(mast);

  // 主帆
  const mainShape = new THREE.Shape();
  mainShape.moveTo(0, 0);
  mainShape.quadraticCurveTo(-0.85, 1.4, -1.65, 0.05);
  mainShape.lineTo(0, 3.3);
  mainShape.closePath();
  const mainSail = new THREE.Mesh(new THREE.ShapeGeometry(mainShape), sailMat);
  mainSail.position.set(0.04, 0.85, 0.02);
  g.add(mainSail);

  // 前三角帆
  const jibShape = new THREE.Shape();
  jibShape.moveTo(0, 0);
  jibShape.lineTo(1.2, 0.0);
  jibShape.lineTo(0, 2.65);
  jibShape.closePath();
  const jib = new THREE.Mesh(new THREE.ShapeGeometry(jibShape), accentMat);
  jib.position.set(0.18, 0.9, -0.02);
  g.add(jib);

  return g;
}

/**
 * 构建空中展翅翱翔的可拍翼海鸥
 */
function createSeagull() {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfaf8f4, roughness: 0.65 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0x333b48, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), whiteMat);
  body.scale.set(2.4, 0.75, 0.78);
  g.add(body);

  const wings = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.02, 0.02, side * 0.06);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.56), whiteMat);
    inner.position.z = side * 0.28;
    const outer = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.34), tipMat);
    outer.position.set(-0.04, -0.02, side * 0.70);
    outer.rotation.x = side * -0.18;
    pivot.add(inner, outer);
    g.add(pivot);
    wings.push({ pivot, side });
  }
  g.userData.wings = wings;
  return g;
}

/**
 * 构建完整无尽海滨栈道与动态环境世界
 */
export function createEnvironment(scene) {
  const root = new THREE.Group();
  scene.add(root);

  // ===================== 1. 天空与大海 =====================
  const sky = createSkyDome();
  scene.add(sky.mesh);

  const ocean = createOcean();
  scene.add(ocean.mesh);

  // ===================== 2. 无尽木质海滨栈道（顶面严格 y = 0.000！） =====================
  const woodTex = createWoodPlankTextures();
  const plankMat = new THREE.MeshStandardMaterial({
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.012,
    roughness: 0.84,
    metalness: 0.02,
  });

  const plankPitch = 0.34; // 每块木板+缝隙步距
  const plankWidth = 0.312;
  const plankDepth = 4.6; // Z 从 -2.3 到 +2.3
  const plankThickness = 0.085;
  const plankCount = 240; // 覆盖 81.6 米无缝循环！
  const spanX = plankCount * plankPitch;

  const plankGeo = new RoundedBoxGeometry(plankWidth, plankThickness, plankDepth, 2, 0.008);
  const plankInst = new THREE.InstancedMesh(plankGeo, plankMat, plankCount);
  plankInst.receiveShadow = true;
  plankInst.castShadow = false;

  const palette = [
    new THREE.Color(0xf2e4d0),
    new THREE.Color(0xe6d2b8),
    new THREE.Color(0xdcc2a2),
    new THREE.Color(0xeedcc4),
    new THREE.Color(0xd3b899),
  ];
  const pDummy = new THREE.Object3D();
  for (let i = 0; i < plankCount; i++) {
    const x = -spanX * 0.5 + i * plankPitch;
    // 顶面严格落在 y = 0（微米级自然起伏 ±1.2mm 绝不穿胎）
    const microY = Math.sin(i * 19.37) * 0.0012;
    pDummy.position.set(x, -plankThickness * 0.5 + microY, 0);
    pDummy.rotation.set(0, Math.sin(i * 7.1) * 0.003, 0);
    pDummy.updateMatrix();
    plankInst.setMatrixAt(i, pDummy.matrix);
    plankInst.setColorAt(i, palette[(i * 7 + (i % 3)) % palette.length]);
  }
  plankInst.instanceMatrix.needsUpdate = true;
  if (plankInst.instanceColor) plankInst.instanceColor.needsUpdate = true;

  const scrollingPier = new THREE.Group();
  root.add(scrollingPier);
  scrollingPier.add(plankInst);

  // 两侧纵向厚实木护边梁 + 暗色防透光栈道底层承重板（消除木板缝隙刺眼透蓝）
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x6f5034, roughness: 0.92 });
  const underDeck = new THREE.Mesh(
    new THREE.BoxGeometry(spanX, 0.04, plankDepth - 0.14),
    new THREE.MeshStandardMaterial({ color: 0x4b3522, roughness: 0.98 })
  );
  underDeck.position.set(0, -plankThickness - 0.015, 0);
  root.add(underDeck);
  const subBeamGeo = new THREE.BoxGeometry(spanX, 0.24, 0.28);
  for (const z of [-2.18, 0, 2.18]) {
    const sub = new THREE.Mesh(subBeamGeo, beamMat);
    sub.position.set(0, -0.20, z);
    sub.receiveShadow = true;
    root.add(sub);
  }
  // 临海侧（-Z）优雅白色边缘踢脚线
  const whitePaintMat = new THREE.MeshStandardMaterial({ color: 0xf2ede2, roughness: 0.72 });
  const curbBack = new THREE.Mesh(new THREE.BoxGeometry(spanX, 0.09, 0.14), whitePaintMat);
  curbBack.position.set(0, 0.045, -2.22);
  curbBack.receiveShadow = true;
  root.add(curbBack);

  // 栈道下插向海面的粗大风化木桩 + 临海侧白色立柱、悬链麻绳护栏与复古海滨路灯
  const baySpacing = 3.4; // 每跨 3.4 米 = 10 块木板！保证循环步长严格对齐
  const bayCount = 24; // 81.6 米
  const baySpan = bayCount * baySpacing;
  const scrollingRails = new THREE.Group();
  root.add(scrollingRails);

  const pilingMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.94 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xd8c29d, roughness: 0.92 });
  const postCapMat = new THREE.MeshStandardMaterial({ color: 0x2d6e75, roughness: 0.5 });
  const lampMetalMat = new THREE.MeshStandardMaterial({ color: 0x3b5866, metalness: 0.55, roughness: 0.42 });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: 0xffc862,
    emissiveIntensity: 0.15,
    roughness: 0.2,
  });
  const lanternHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffd275,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  // 预构造单段自然下垂的悬链线麻绳几何体
  const buildRopeGeo = (heightY, sag) => {
    const pts = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      const x = t * baySpacing;
      const y = heightY - Math.sin(t * Math.PI) * sag;
      pts.push(new THREE.Vector3(x, y, 0));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.022, 7, false);
  };
  const topRopeGeo = buildRopeGeo(0.94, 0.16);
  const botRopeGeo = buildRopeGeo(0.54, 0.13);
  const postGeo = new RoundedBoxGeometry(0.14, 1.08, 0.14, 2, 0.015);
  const capGeo = new THREE.ConeGeometry(0.115, 0.09, 4);
  capGeo.rotateY(Math.PI / 4);
  const pilingGeo = new THREE.CylinderGeometry(0.16, 0.18, 2.3, 10);
  const haloGeo = new THREE.SphereGeometry(0.55, 10, 8);

  const lanternLights = [];
  for (let i = 0; i < bayCount; i++) {
    const x = -baySpan * 0.5 + i * baySpacing;
    const bay = new THREE.Group();
    bay.position.set(x, 0, -2.18);

    // 白色海滨栏杆柱 + 海沫蓝尖顶帽
    const post = new THREE.Mesh(postGeo, whitePaintMat);
    post.position.y = 0.54;
    post.castShadow = true;
    post.receiveShadow = true;
    bay.add(post);

    const cap = new THREE.Mesh(capGeo, postCapMat);
    cap.position.y = 1.12;
    bay.add(cap);

    // 下方插入海水的木桩（前后两排）
    const pilBack = new THREE.Mesh(pilingGeo, pilingMat);
    pilBack.position.set(0, -1.15, 0);
    bay.add(pilBack);
    const pilFront = new THREE.Mesh(pilingGeo, pilingMat);
    pilFront.position.set(0, -1.15, 4.36);
    bay.add(pilFront);

    // 双层悬垂麻绳
    const rTop = new THREE.Mesh(topRopeGeo, ropeMat);
    rTop.castShadow = true;
    bay.add(rTop);
    bay.add(new THREE.Mesh(botRopeGeo, ropeMat));

    // 每隔 4 跨设一盏纤巧复古海滨路灯（错开默认英雄视角正前方）
    if (i % 4 === 2) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.040, 3.15, 10), lampMetalMat);
      pole.position.set(0, 2.22, -0.02);
      pole.castShadow = true;
      bay.add(pole);

      // 弯臂略伸向栈道内侧
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.62, 8), lampMetalMat);
      arm.rotation.x = Math.PI / 2 - 0.28;
      arm.position.set(0, 3.64, 0.24);
      bay.add(arm);

      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 6), lampMetalMat);
      hood.position.set(0, 3.57, 0.50);
      bay.add(hood);

      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.075, 0.22, 6), lanternGlowMat);
      bulb.position.set(0, 3.39, 0.50);
      bay.add(bulb);

      const halo = new THREE.Mesh(haloGeo, lanternHaloMat);
      halo.position.set(0, 3.39, 0.50);
      bay.add(halo);

      // 只给离主角最近的 2 盏灯挂轻量点光源以保持高帧率
      if (i === 10 || i === 14) {
        const pt = new THREE.PointLight(0xffcb70, 0, 12, 1.75);
        pt.position.set(0, 3.2, 0.56);
        bay.add(pt);
        lanternLights.push(pt);
      }
    }

    // 偶尔在栏杆边放一个复古救生圈点缀故事感！
    if (i % 6 === 4) {
      const buoyGroup = new THREE.Group();
      buoyGroup.position.set(0.02, 0.68, 0.11);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.055, 10, 22),
        new THREE.MeshStandardMaterial({ color: 0xfaf6ed, roughness: 0.55 })
      );
      buoyGroup.add(ring);
      const redMat = new THREE.MeshStandardMaterial({ color: 0xdf4c3a, roughness: 0.5 });
      for (let b = 0; b < 4; b++) {
        const a = (b / 4) * Math.PI * 2;
        const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.058, 8, 6, 0.34), redMat);
        stripe.rotation.z = a - 0.17;
        buoyGroup.add(stripe);
      }
      bay.add(buoyGroup);
    }

    scrollingRails.add(bay);
  }

  // ===================== 3. 远景椰林沙洲、灯塔岛、帆船与云朵 =====================
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xd9bf8e, roughness: 0.96, flatShading: true });
  const palmIslets = [];
  const isletPositions = [-48, -11, 26, 62];
  isletPositions.forEach((ix, idx) => {
    const islet = new THREE.Group();
    const zDist = -22 - (idx % 2) * 9;
    islet.position.set(ix, -1.68, zDist);

    const mound = new THREE.Mesh(new THREE.SphereGeometry(4.2, 12, 8), sandMat);
    mound.scale.set(1.65 + (idx % 2) * 0.35, 0.28, 1.05);
    islet.add(mound);

    const palm1 = createPalmTree(0.95 + (idx % 3) * 0.15, idx % 2 === 0 ? 1 : -1);
    palm1.position.set(-0.9, 0.9, 0.1);
    islet.add(palm1);

    if (idx % 2 === 0) {
      const palm2 = createPalmTree(0.76, -1);
      palm2.position.set(1.5, 0.75, -0.4);
      palm2.rotation.y = 1.4;
      islet.add(palm2);
      islet.userData.palms = [palm1, palm2];
    } else {
      islet.userData.palms = [palm1];
    }

    // 彩色海滨遮阳伞点缀
    if (idx === 1 || idx === 3) {
      const umb = new THREE.Group();
      umb.position.set(1.9, 1.0, 0.5);
      umb.rotation.z = -0.18;
      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 2.0, 6),
        new THREE.MeshStandardMaterial({ color: 0xf4eee0 })
      );
      stick.position.y = 1.0;
      const top = new THREE.Mesh(
        new THREE.ConeGeometry(1.35, 0.55, 8),
        new THREE.MeshStandardMaterial({
          color: idx === 1 ? 0xee6c52 : 0x3ea8b5,
          roughness: 0.65,
          flatShading: true,
        })
      );
      top.position.y = 2.0;
      umb.add(stick, top);
      islet.add(umb);
    }

    root.add(islet);
    palmIslets.push(islet);
  });

  // 经典红白条纹灯塔岛（位于 -Z 远处右后方，绝佳构图锚点，与帆船错开层次！）
  const lighthouse = createLighthouseIsland();
  lighthouse.position.set(18, -1.65, -56);
  root.add(lighthouse);

  // 4 艘缓缓漂浮的帆船（与礁石岛保持充裕前后距，不穿插）
  const sailboats = [];
  const boatConfigs = [
    { x: -20, z: -28, scale: 0.92, tint: 0xfffaf0, accent: 0xe65c45, speed: 0.42 },
    { x: -4, z: -38, scale: 0.78, tint: 0xf4fbff, accent: 0x2d8bb5, speed: -0.32 },
    { x: 40, z: -32, scale: 0.88, tint: 0xfff8e6, accent: 0xf2a63b, speed: 0.46 },
    { x: -50, z: -42, scale: 0.72, tint: 0xffffff, accent: 0x379c8e, speed: -0.26 },
  ];
  for (const bc of boatConfigs) {
    const b = createSailboat(bc.tint, bc.accent);
    b.position.set(bc.x, -1.62, bc.z);
    b.scale.setScalar(bc.scale);
    if (bc.speed < 0) b.rotation.y = Math.PI;
    root.add(b);
    sailboats.push({ mesh: b, baseSpeed: bc.speed, phase: bc.x * 0.37 });
  }

  // 蓬松天空云朵
  const cloudMat = new THREE.MeshStandardMaterial({
    color: MOODS.afternoon.cloudColor.clone(),
    roughness: 0.96,
    metalness: 0,
    emissive: MOODS.afternoon.cloudShadow.clone(),
    emissiveIntensity: 0.24,
  });
  const clouds = [];
  for (let i = 0; i < 14; i++) {
    const c = createCloudMesh(cloudMat);
    const s = 1.4 + (i % 4) * 0.65;
    c.scale.set(s * 1.25, s * 0.82, s);
    c.position.set(
      -95 + i * 14.5 + Math.sin(i * 3.1) * 4,
      14 + (i % 5) * 3.8,
      -55 - (i % 3) * 24
    );
    root.add(c);
    clouds.push({ mesh: c, speed: 0.35 + (i % 3) * 0.22 });
  }

  // 空中盘旋拍翼海鸥群
  const seagulls = [];
  for (let i = 0; i < 6; i++) {
    const g = createSeagull();
    const s = 0.75 + (i % 3) * 0.18;
    g.scale.setScalar(s);
    root.add(g);
    seagulls.push({
      mesh: g,
      cx: -14 + i * 7.5,
      cy: 6.2 + (i % 3) * 2.2,
      cz: -14 - (i % 4) * 5.5,
      rx: 4.5 + (i % 3) * 2.0,
      rz: 2.8 + (i % 2) * 1.8,
      omega: 0.42 + (i % 3) * 0.11,
      phase: i * 1.35,
    });
  }

  // ===================== 4. 动感粒子特效（风带、后轮金尘、铃声波纹、水花星点） =====================
  // 速度风线丝带
  const windLines = [];
  const windMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
  });
  const windGeo = new THREE.BoxGeometry(1.4, 0.012, 0.012);
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(windGeo, windMat.clone());
    m.position.set(
      -6 + Math.random() * 14,
      0.35 + Math.random() * 2.0,
      -1.6 + Math.random() * 2.4
    );
    root.add(m);
    windLines.push({ mesh: m, len: 0.6 + (i % 4) * 0.45, spd: 1.0 + (i % 3) * 0.35 });
  }

  // 后轮扬起的细碎暖金微尘/海盐光点
  const dustCount = 26;
  const dustGeo = new THREE.SphereGeometry(0.02, 6, 6);
  const dustMat = new THREE.MeshBasicMaterial({
    color: 0xfff2d2,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const dustParticles = [];
  for (let i = 0; i < dustCount; i++) {
    const m = new THREE.Mesh(dustGeo, dustMat);
    m.visible = false;
    root.add(m);
    dustParticles.push({ mesh: m, life: 0, maxLife: 0.6, vx: 0, vy: 0, vz: 0 });
  }
  let dustCursor = 0;
  let dustAccum = 0;

  // 车铃扩散声波环
  const bellRings = [];
  const ringGeo = new THREE.TorusGeometry(0.06, 0.006, 8, 24);
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffe478,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    m.visible = false;
    root.add(m);
    bellRings.push({ mesh: m, life: 0, maxLife: 0.55 });
  }
  let bellRingIdx = 0;

  function spawnBellRing(worldPos) {
    const r = bellRings[bellRingIdx % bellRings.length];
    bellRingIdx++;
    r.mesh.position.copy(worldPos);
    r.mesh.scale.setScalar(0.5);
    r.mesh.visible = true;
    r.life = r.maxLife;
  }

  // 抛鱼水花星点
  const splashDots = [];
  const dropMat = new THREE.MeshBasicMaterial({
    color: 0xbef5ff,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 6), dropMat);
    m.visible = false;
    root.add(m);
    splashDots.push({ mesh: m, life: 0, maxLife: 0.55, vx: 0, vy: 0, vz: 0 });
  }

  function spawnSplash(worldPos) {
    for (let i = 0; i < splashDots.length; i++) {
      const p = splashDots[i];
      const a = (i / splashDots.length) * Math.PI * 2;
      const spd = 0.65 + (i % 3) * 0.35;
      p.mesh.position.copy(worldPos);
      p.mesh.visible = true;
      p.vx = Math.cos(a) * spd - 0.3;
      p.vy = 1.0 + (i % 4) * 0.45;
      p.vz = Math.sin(a) * spd;
      p.life = p.maxLife;
    }
  }

  // ===================== 5. 氛围平滑插值 =====================
  let currentNight = 0;
  function applyMood(targetMood, lights, renderer, sceneRef, lerpAlpha = 1) {
    const m = targetMood;
    sky.uniforms.uTop.value.lerp(m.skyTop, lerpAlpha);
    sky.uniforms.uMid.value.lerp(m.skyMid, lerpAlpha);
    sky.uniforms.uHorizon.value.lerp(m.skyHorizon, lerpAlpha);
    sky.uniforms.uSunDir.value.lerp(m.sunDir, lerpAlpha).normalize();
    sky.uniforms.uSunColor.value.lerp(m.sunColor, lerpAlpha);
    currentNight = THREE.MathUtils.lerp(currentNight, m.nightFactor, lerpAlpha);
    sky.uniforms.uNight.value = currentNight;

    ocean.uniforms.uShallow.value.lerp(m.waterShallow, lerpAlpha);
    ocean.uniforms.uDeep.value.lerp(m.waterDeep, lerpAlpha);
    ocean.uniforms.uSkyHorizon.value.lerp(m.skyHorizon, lerpAlpha);
    ocean.uniforms.uSpecColor.value.lerp(m.waterSpec, lerpAlpha);
    ocean.uniforms.uSunDir.value.copy(sky.uniforms.uSunDir.value);
    ocean.uniforms.uFogColor.value.lerp(m.fogColor, lerpAlpha);
    ocean.uniforms.uFogNear.value = THREE.MathUtils.lerp(ocean.uniforms.uFogNear.value, m.fogNear, lerpAlpha);
    ocean.uniforms.uFogFar.value = THREE.MathUtils.lerp(ocean.uniforms.uFogFar.value, m.fogFar, lerpAlpha);

    cloudMat.color.lerp(m.cloudColor, lerpAlpha);
    cloudMat.emissive.lerp(m.cloudShadow, lerpAlpha);

    lights.sun.color.lerp(m.sunColor, lerpAlpha);
    lights.sun.intensity = THREE.MathUtils.lerp(lights.sun.intensity, m.sunIntensity, lerpAlpha);
    lights.sun.position.copy(sky.uniforms.uSunDir.value).multiplyScalar(18);
    // 让主阴影太阳略偏前景侧上方一点，确保鹈鹕面向镜头一侧立体受光、不黑脸！
    lights.sun.position.z = Math.abs(lights.sun.position.z) * 0.52;
    lights.sun.position.y = Math.max(5.5, lights.sun.position.y);

    lights.hemi.color.lerp(m.hemiSky, lerpAlpha);
    lights.hemi.groundColor.lerp(m.hemiGround, lerpAlpha);
    lights.hemi.intensity = THREE.MathUtils.lerp(lights.hemi.intensity, m.hemiIntensity, lerpAlpha);

    lights.rim.color.lerp(m.rimColor, lerpAlpha);
    lights.rim.intensity = THREE.MathUtils.lerp(lights.rim.intensity, m.rimIntensity, lerpAlpha);

    sceneRef.fog.color.lerp(m.fogColor, lerpAlpha);
    sceneRef.fog.near = ocean.uniforms.uFogNear.value;
    sceneRef.fog.far = ocean.uniforms.uFogFar.value;
    renderer.toneMappingExposure = THREE.MathUtils.lerp(renderer.toneMappingExposure, m.exposure, lerpAlpha);

    // 路灯与灯塔光束随夜色渐亮
    lanternGlowMat.emissiveIntensity = 0.15 + currentNight * 2.6;
    lanternHaloMat.opacity = currentNight * 0.24;
    for (const pt of lanternLights) {
      pt.intensity = currentNight * 5.2;
    }
    lighthouse.userData.beamMat.uniforms.uOpacity.value = 0.02 + currentNight * 0.34;
    // 夜晚自然压低远景沙洲亮度，避免泛白抢镜
    sandMat.color.setHex(0xd9bf8e).lerp(new THREE.Color(0x3a485e), currentNight * 0.65);

    return currentNight;
  }

  let totalDistance = 0;

  /**
   * 每帧滚动木栈道、驱动海浪/云朵/灯塔/海鸥与粒子（groundSpeed 精确匹配车轮线速度，零打滑！）
   */
  function update(dt, time, groundSpeed, camera) {
    totalDistance += groundSpeed * dt;

    // 严格按单跨 / 单板周期取模实现丝滑无尽滚动
    scrollingPier.position.x = -(totalDistance % baySpacing);
    scrollingRails.position.x = -(totalDistance % baySpacing);

    // 海浪着色器滚动
    sky.uniforms.uTime.value = time;
    ocean.uniforms.uTime.value = time;
    ocean.uniforms.uScrollX.value = totalDistance * 0.55;

    // 远景视差滚动（近快远慢，电影级纵深感！）
    for (const islet of palmIslets) {
      islet.position.x -= groundSpeed * dt * 0.42;
      if (islet.position.x < -72) islet.position.x += 144;
      for (const palm of islet.userData.palms) {
        palm.userData.crown.rotation.z = Math.sin(time * 1.9 + islet.position.x * 0.2) * 0.08;
        palm.userData.crown.rotation.x = Math.cos(time * 1.4 + islet.position.z * 0.2) * 0.05;
      }
    }

    // 灯塔极缓视差 + 探照灯匀速旋转
    lighthouse.position.x -= groundSpeed * dt * 0.11;
    if (lighthouse.position.x < -82) lighthouse.position.x += 164;
    lighthouse.userData.beamPivot.rotation.y += dt * 0.65;

    // 帆船随波摇曳
    for (const sb of sailboats) {
      sb.mesh.position.x += (sb.baseSpeed - groundSpeed * 0.18) * dt;
      if (sb.mesh.position.x < -80) sb.mesh.position.x += 160;
      if (sb.mesh.position.x > 80) sb.mesh.position.x -= 160;
      sb.mesh.rotation.z = Math.sin(time * 1.6 + sb.phase) * 0.065;
      sb.mesh.rotation.x = Math.cos(time * 1.2 + sb.phase) * 0.045;
      sb.mesh.position.y = -1.62 + Math.sin(time * 1.9 + sb.phase) * 0.09;
    }

    // 云朵缓缓飘移
    for (const c of clouds) {
      c.mesh.position.x -= (c.speed + groundSpeed * 0.04) * dt;
      if (c.mesh.position.x < -105) c.mesh.position.x += 210;
    }

    // 海鸥盘旋与展翅拍打
    for (const sg of seagulls) {
      const a = time * sg.omega + sg.phase;
      const nx = sg.cx + Math.cos(a) * sg.rx;
      const nz = sg.cz + Math.sin(a) * sg.rz;
      const ny = sg.cy + Math.sin(a * 2.0) * 0.45;
      sg.mesh.position.set(nx, ny, nz);
      sg.mesh.rotation.y = Math.atan2(-Math.cos(a) * sg.rz, -Math.sin(a) * sg.rx);
      const flap = Math.sin(time * 5.8 + sg.phase * 3.0) * 0.48;
      for (const w of sg.mesh.userData.wings) {
        w.pivot.rotation.x = w.side * flap;
      }
    }

    // 速度风线（高速冲刺时才清晰显现）
    const windAlpha = THREE.MathUtils.clamp((groundSpeed - 2.2) / 5.5, 0, 0.34);
    for (const wl of windLines) {
      wl.mesh.position.x -= (groundSpeed * 1.45 * wl.spd + 1.2) * dt;
      if (wl.mesh.position.x < -9) {
        wl.mesh.position.x = 9 + Math.random() * 4;
        wl.mesh.position.y = 0.4 + Math.random() * 1.9;
      }
      wl.mesh.scale.x = wl.len * (0.6 + groundSpeed * 0.14);
      wl.mesh.material.opacity = windAlpha;
      wl.mesh.visible = windAlpha > 0.015;
    }

    // 后轮扬尘粒子
    if (groundSpeed > 0.6) {
      dustAccum += dt * groundSpeed * 3.8;
      while (dustAccum >= 1) {
        dustAccum -= 1;
        const p = dustParticles[dustCursor % dustParticles.length];
        dustCursor++;
        p.mesh.position.set(-0.62, 0.04, (Math.random() - 0.5) * 0.08);
        p.vx = -groundSpeed * (0.75 + Math.random() * 0.35);
        p.vy = 0.28 + Math.random() * 0.55;
        p.vz = (Math.random() - 0.5) * 0.25;
        p.maxLife = 0.35 + Math.random() * 0.3;
        p.life = p.maxLife;
        p.mesh.visible = true;
      }
    }
    for (const p of dustParticles) {
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
        } else {
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.position.z += p.vz * dt;
          p.vy -= 1.2 * dt;
          if (p.mesh.position.y < 0.015) p.mesh.position.y = 0.015;
          const s = (p.life / p.maxLife) * (0.7 + groundSpeed * 0.06);
          p.mesh.scale.setScalar(s);
        }
      }
    }

    // 车铃扩散声波环（始终朝向相机！）
    for (const r of bellRings) {
      if (r.life > 0) {
        r.life -= dt;
        if (r.life <= 0) {
          r.mesh.visible = false;
        } else {
          const prog = 1 - r.life / r.maxLife;
          r.mesh.quaternion.copy(camera.quaternion);
          r.mesh.scale.setScalar(0.6 + prog * 4.4);
          r.mesh.material.opacity = (1 - prog) * 0.85;
        }
      }
    }

    // 抛鱼水花星点
    for (const p of splashDots) {
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
        } else {
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.position.z += p.vz * dt;
          p.vy -= 5.8 * dt;
          p.mesh.scale.setScalar(p.life / p.maxLife);
        }
      }
    }
  }

  return {
    root,
    applyMood,
    update,
    spawnBellRing,
    spawnSplash,
  };
}
