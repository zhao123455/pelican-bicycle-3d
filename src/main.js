import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createBicycle, createFishMesh, BIKE_SPEC } from './bicycle.js';
import { createPelican } from './pelican.js';
import { createEnvironment, MOODS } from './environment.js';
import { CoastalAudio } from './audio.js';

// ===================== 1. 渲染器、场景与相机初始化 =====================
const container = document.getElementById('canvas-wrap');
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = MOODS.afternoon.exposure;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(MOODS.afternoon.fogColor.getHex(), MOODS.afternoon.fogNear, MOODS.afternoon.fogFar);

// 轻量 PMREM 室内外高光环境贴图（让镀铬车圈、黄铜车铃、烤漆车架和青花鱼质感大增！）
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.48;

const camera = new THREE.PerspectiveCamera(39, window.innerWidth / window.innerHeight, 0.08, 300);

// 5 组电影级相机预设（+X 向右骑行，+Z 镜头侧完全开阔，底部留出宽敞木栈道呼吸空间！）
const CAMERA_PRESETS = {
  hero: {
    pos: new THREE.Vector3(1.56, 1.54, 3.58),
    target: new THREE.Vector3(0.05, 0.86, -0.04),
    orbit: false,
  },
  side: {
    pos: new THREE.Vector3(0.04, 1.06, 3.92),
    target: new THREE.Vector3(0.04, 0.84, 0.0),
    orbit: false,
  },
  closeup: {
    pos: new THREE.Vector3(0.88, 1.66, 1.24),
    target: new THREE.Vector3(0.10, 1.46, 0.0),
    orbit: false,
  },
  drivetrain: {
    pos: new THREE.Vector3(-0.18, 0.54, 1.46),
    target: new THREE.Vector3(-0.26, 0.42, 0.04),
    orbit: false,
  },
  orbit: {
    pos: new THREE.Vector3(1.75, 1.68, 3.45),
    target: new THREE.Vector3(0.02, 0.88, 0.0),
    orbit: true,
  },
};

camera.position.copy(CAMERA_PRESETS.hero.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.target.copy(CAMERA_PRESETS.hero.target);
controls.minDistance = 0.72;
controls.maxDistance = 12.5;
controls.maxPolarAngle = Math.PI * 0.492; // 防止穿到木栈道下方
controls.update();

// ===================== 2. 三点电影级布光 =====================
const hemiLight = new THREE.HemisphereLight(
  MOODS.afternoon.hemiSky,
  MOODS.afternoon.hemiGround,
  MOODS.afternoon.hemiIntensity
);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(MOODS.afternoon.sunColor, MOODS.afternoon.sunIntensity);
sunLight.position.set(8.5, 11.5, 6.2);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 36;
sunLight.shadow.camera.left = -4.5;
sunLight.shadow.camera.right = 4.5;
sunLight.shadow.camera.top = 3.8;
sunLight.shadow.camera.bottom = -2.2;
sunLight.shadow.bias = -0.00045;
sunLight.shadow.normalBias = 0.018;
scene.add(sunLight);

// 来自海面侧后方的暖色轮廓光（勾勒白色羽毛与喉囊的金色光边！）
const rimLight = new THREE.DirectionalLight(MOODS.afternoon.rimColor, MOODS.afternoon.rimIntensity);
rimLight.position.set(-4.5, 5.2, -7.5);
scene.add(rimLight);

const lights = { sun: sunLight, hemi: hemiLight, rim: rimLight };

// ===================== 3. 装配世界、复古自行车与鹈鹕 =====================
const env = createEnvironment(scene);
const bicycle = createBicycle();
scene.add(bicycle.root);

const pelican = createPelican();
// 挂载在 bicycle.frameRoot 下，确保翘头、微倾与颠簸时鹈鹕与车架刚性同步、零错位！
bicycle.frameRoot.add(pelican.root);

// 独立抛出的鲜活小鱼（用于「抛鱼接食」趣味动画）
const flyingFish = createFishMesh(1.14, 0x3f84b2);
flyingFish.visible = false;
scene.add(flyingFish);

const audio = new CoastalAudio();

// 立即套用初始午后光照
env.applyMood(MOODS.afternoon, lights, renderer, scene, 1.0);
bicycle.setNightIntensity(0.0);

// ===================== 4. 动画与互动状态机 =====================
const state = {
  playing: true,
  speedMultiplier: 1.0, // 0 .. 2.5
  moodKey: 'afternoon',
  presetKey: 'hero',
  wardrobe: true,
  time: 0,
  distance: 0,
  crankAngle: -0.45, // 初始优雅曲柄相位（右脚前下方发力位！）
  wheelAngle: 0,
  cameraLerp: false,
  desiredCamPos: CAMERA_PRESETS.hero.pos.clone(),
  desiredTarget: CAMERA_PRESETS.hero.target.clone(),
  autoOrbit: false,
  orbitAngle: Math.atan2(CAMERA_PRESETS.hero.pos.z, CAMERA_PRESETS.hero.pos.x),
  // 互动动作计时器（-1 表示未激活）
  bellAction: -1,
  bellDidRing1: false,
  bellDidRing2: false,
  flapAction: -1,
  wheelieAction: -1,
  fishAction: -1,
  fishCaughtPlayed: false,
  fishStartWorld: new THREE.Vector3(),
};

// 用户主动拖拽时停止镜头自动过渡与自动环绕
controls.addEventListener('start', () => {
  state.cameraLerp = false;
  if (state.autoOrbit) {
    state.autoOrbit = false;
    updatePresetButtons(null);
  }
});

// 触发趣味动作函数
function triggerBell() {
  state.bellAction = 0;
  state.bellDidRing1 = false;
  state.bellDidRing2 = false;
  flashButton('btn-bell');
}

function triggerFlap() {
  state.flapAction = 0;
  audio.playWingFlap();
  flashButton('btn-flap');
}

function triggerWheelie() {
  state.wheelieAction = 0;
  audio.playWheelie();
  flashButton('btn-wheelie');
}

function triggerFishToss() {
  if (state.fishAction >= 0 && state.fishAction < 2.2) return;
  state.fishAction = 0;
  state.fishCaughtPlayed = false;
  bicycle.fishLaunchAnchor.getWorldPosition(state.fishStartWorld);
  env.spawnSplash(state.fishStartWorld);
  audio.playFishToss();
  flashButton('btn-fish');
}

function setCameraPreset(key, instant = false) {
  const preset = CAMERA_PRESETS[key];
  if (!preset) return;
  state.presetKey = key;
  state.autoOrbit = preset.orbit;
  state.desiredCamPos.copy(preset.pos);
  state.desiredTarget.copy(preset.target);
  if (instant) {
    camera.position.copy(preset.pos);
    controls.target.copy(preset.target);
    state.cameraLerp = false;
    controls.update();
  } else {
    state.cameraLerp = !preset.orbit;
    if (preset.orbit) {
      state.orbitAngle = Math.atan2(
        camera.position.z - preset.target.z,
        camera.position.x - preset.target.x
      );
    }
  }
  updatePresetButtons(key);
}

function setMood(key, instant = false) {
  if (!MOODS[key]) return;
  state.moodKey = key;
  if (instant) {
    const nf = env.applyMood(MOODS[key], lights, renderer, scene, 1.0);
    bicycle.setNightIntensity(nf);
  }
  document.querySelectorAll('[data-mood]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mood === key);
  });
  document.body.dataset.mood = key;
}

// ===================== 5. UI 绑定 =====================
const uiPlay = document.getElementById('btn-play');
const uiSpeed = document.getElementById('speed-slider');
const uiSpeedVal = document.getElementById('speed-readout');
const uiRpmVal = document.getElementById('rpm-readout');
const uiAudio = document.getElementById('btn-audio');
const uiWardrobe = document.getElementById('btn-wardrobe');
const uiDock = document.getElementById('control-dock');
const uiToggleDock = document.getElementById('btn-toggle-dock');

function flashButton(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('pulse');
  void el.offsetWidth;
  el.classList.add('pulse');
}

function updatePresetButtons(activeKey) {
  document.querySelectorAll('[data-cam]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cam === activeKey);
  });
}

function syncPlayButton() {
  uiPlay.textContent = state.playing ? '⏸ 暂停' : '▶ 继续';
  uiPlay.classList.toggle('active', !state.playing);
}

uiPlay.addEventListener('click', () => {
  state.playing = !state.playing;
  syncPlayButton();
});

uiSpeed.addEventListener('input', (e) => {
  state.speedMultiplier = parseFloat(e.target.value);
  updateTelemetry();
});

document.getElementById('btn-fish').addEventListener('click', triggerFishToss);
document.getElementById('btn-bell').addEventListener('click', triggerBell);
document.getElementById('btn-flap').addEventListener('click', triggerFlap);
document.getElementById('btn-wheelie').addEventListener('click', triggerWheelie);

document.querySelectorAll('[data-cam]').forEach((btn) => {
  btn.addEventListener('click', () => setCameraPreset(btn.dataset.cam));
});

document.querySelectorAll('[data-mood]').forEach((btn) => {
  btn.addEventListener('click', () => setMood(btn.dataset.mood));
});

uiWardrobe.addEventListener('click', () => {
  state.wardrobe = !state.wardrobe;
  pelican.setWardrobeVisible(state.wardrobe);
  uiWardrobe.classList.toggle('active', state.wardrobe);
  uiWardrobe.textContent = state.wardrobe ? '⚓ 船长装扮' : '🪶 原生态';
});

uiAudio.addEventListener('click', () => {
  const on = audio.toggle();
  uiAudio.classList.toggle('active', on);
  uiAudio.textContent = on ? '🔊 音效开' : '🔇 音效关';
});

uiToggleDock.addEventListener('click', () => {
  const collapsed = uiDock.classList.toggle('collapsed');
  uiToggleDock.textContent = collapsed ? '🎛 展开控制栏' : '✕ 收起';
});

function updateTelemetry() {
  const baseCrankOmega = 3.25; // rad/s (1.0x 巡航 ≈ 31 RPM，后轮 7.78 rad/s ≈ 11.8 km/h)
  const omegaCrank = baseCrankOmega * state.speedMultiplier;
  const omegaWheel = omegaCrank * BIKE_SPEC.gearRatio;
  const speedMs = omegaWheel * BIKE_SPEC.wheelRadius;
  const speedKmh = speedMs * 3.6;
  const rpm = (omegaCrank / (Math.PI * 2)) * 60;
  uiSpeedVal.textContent = `${speedKmh.toFixed(1)} km/h`;
  uiRpmVal.textContent = `${Math.round(rpm)} RPM`;
}
updateTelemetry();

// 键盘快捷键
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === ' ') {
    e.preventDefault();
    state.playing = !state.playing;
    syncPlayButton();
  } else if (k === 'f') triggerFishToss();
  else if (k === 'b') triggerBell();
  else if (k === 'w') triggerFlap();
  else if (k === 'j') triggerWheelie();
  else if (k === '1') setCameraPreset('hero');
  else if (k === '2') setCameraPreset('side');
  else if (k === '3') setCameraPreset('closeup');
  else if (k === '4') setCameraPreset('drivetrain');
  else if (k === '5') setCameraPreset('orbit');
});

// 自适应窗口尺寸
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ===================== 6. 复用临时向量（主循环零 GC） =====================
const _rFootLocal = new THREE.Vector3();
const _lFootLocal = new THREE.Vector3();
const _rGripLocal = new THREE.Vector3();
const _lGripLocal = new THREE.Vector3();
const _bellLocal = new THREE.Vector3();
const _worldTmp = new THREE.Vector3();
const _catchWorld = new THREE.Vector3();
const _invFrameMat = new THREE.Matrix4();

function toFrameLocal(obj3d, outVec) {
  obj3d.getWorldPosition(_worldTmp);
  return outVec.copy(_worldTmp).applyMatrix4(_invFrameMat);
}

// ===================== 7. 核心步进函数 =====================
function stepSimulation(dt) {
  state.time += dt;
  const t = state.time;

  // 严格无打滑运动学：曲柄角速度 -> 牙盘飞轮传动比 -> 车轮角速度 -> 栈道滚动线速度
  const baseCrankOmega = 3.25;
  const omegaCrank = baseCrankOmega * state.speedMultiplier;
  const omegaWheel = omegaCrank * BIKE_SPEC.gearRatio;
  const groundSpeed = omegaWheel * BIKE_SPEC.wheelRadius;

  state.crankAngle -= omegaCrank * dt; // 绕 +Z 负向为向 +X 前进踩踏
  state.wheelAngle -= omegaWheel * dt;
  state.distance += groundSpeed * dt;

  // 互动 1：按响黄铜车铃（时长 1.05s）
  let bellReach = 0;
  let bellRingT = 0;
  let happySquint = 0;
  if (state.bellAction >= 0) {
    state.bellAction += dt;
    const bt = state.bellAction;
    if (bt < 0.24) {
      bellReach = THREE.MathUtils.smoothstep(bt, 0, 0.24);
    } else if (bt < 0.56) {
      bellReach = 1.0 - Math.sin((bt - 0.24) * 28) * 0.12;
      if (!state.bellDidRing1) {
        state.bellDidRing1 = true;
        audio.playBell();
        bicycle.bellGroup.getWorldPosition(_worldTmp);
        env.spawnBellRing(_worldTmp);
      }
      if (bt > 0.40 && !state.bellDidRing2) {
        state.bellDidRing2 = true;
        bicycle.bellGroup.getWorldPosition(_worldTmp);
        env.spawnBellRing(_worldTmp);
      }
    } else if (bt < 0.85) {
      bellReach = 1.0 - THREE.MathUtils.smoothstep(bt, 0.56, 0.85);
    }
    if (bt >= 0.24 && bt < 0.98) {
      bellRingT = Math.max(0, 1 - (bt - 0.24) / 0.74);
      happySquint = Math.max(happySquint, Math.sin(((bt - 0.24) / 0.74) * Math.PI) * 0.9);
    }
    if (bt > 1.05) state.bellAction = -1;
  }

  // 互动 2：脱把展翅欢呼（时长 1.75s）
  let flapWeight = 0;
  let flapPhase = 0;
  if (state.flapAction >= 0) {
    state.flapAction += dt;
    const ft = state.flapAction;
    if (ft < 0.26) flapWeight = THREE.MathUtils.smoothstep(ft, 0, 0.26);
    else if (ft < 1.38) flapWeight = 1.0;
    else if (ft < 1.75) flapWeight = 1.0 - THREE.MathUtils.smoothstep(ft, 1.38, 1.75);
    flapPhase = ft * 16.5;
    happySquint = Math.max(happySquint, flapWeight * 0.85);
    if (ft > 1.75) state.flapAction = -1;
  }

  // 互动 3：翘头特技 Wheelie（时长 1.45s，落地带微弹性！）
  let wheelieAngle = 0;
  if (state.wheelieAction >= 0) {
    state.wheelieAction += dt;
    const wt = state.wheelieAction;
    if (wt < 0.36) {
      const p = THREE.MathUtils.smoothstep(wt, 0, 0.36);
      wheelieAngle = p * 0.34;
    } else if (wt < 0.96) {
      wheelieAngle = 0.34 + Math.sin((wt - 0.36) * 8.5) * 0.032;
    } else if (wt < 1.24) {
      const p = THREE.MathUtils.smoothstep(wt, 0.96, 1.24);
      wheelieAngle = (1 - p) * 0.34;
    } else if (wt < 1.45) {
      // 柔和落地小弹跳
      const p = (wt - 1.24) / 0.21;
      wheelieAngle = Math.sin(p * Math.PI) * 0.035;
    } else {
      state.wheelieAction = -1;
    }
  }

  // 互动 4：抛鱼接食 + 喉囊与脖颈卡通吞咽鼓包（总时长 2.4s）
  let jawOpen = 0;
  let headLookUp = 0;
  let neckStretch = 0;
  let gulpProgress = -1;
  let hideMiddleFish = false;

  if (state.fishAction >= 0) {
    state.fishAction += dt;
    const ft = state.fishAction;
    hideMiddleFish = ft < 2.25;

    if (ft < 0.78) {
      // 0..0.78s: 小鱼从藤篮划出高抛物线飞向鹈鹕大嘴！
      const u = ft / 0.78;
      jawOpen = THREE.MathUtils.smoothstep(u, 0.15, 0.78);
      headLookUp = THREE.MathUtils.smoothstep(u, 0.05, 0.65) * 0.95;
      neckStretch = THREE.MathUtils.smoothstep(u, 0.12, 0.72) * 0.85;
    } else if (ft < 1.02) {
      // 0.78..1.02s: 一口咔嚓合嘴接住！
      const u = (ft - 0.78) / 0.24;
      jawOpen = 1 - THREE.MathUtils.smoothstep(u, 0, 1);
      headLookUp = THREE.MathUtils.lerp(0.95, 1.05, u);
      neckStretch = THREE.MathUtils.lerp(0.85, 0.45, u);
      happySquint = Math.max(happySquint, u * 0.95);
      if (!state.fishCaughtPlayed) {
        state.fishCaughtPlayed = true;
        audio.playGulp();
        pelican.catchAnchor.getWorldPosition(_worldTmp);
        env.spawnSplash(_worldTmp);
      }
    } else if (ft < 2.08) {
      // 1.02..2.08s: 仰头「咕咚」吞鱼，鼓包依次滑过喉囊与 S 形脖子！
      const u = (ft - 1.02) / 1.06;
      gulpProgress = u;
      headLookUp = (1 - THREE.MathUtils.smoothstep(u, 0.4, 1.0)) * 0.92;
      neckStretch = (1 - u) * 0.45;
      happySquint = Math.max(happySquint, Math.sin(u * Math.PI) * 0.95);
    } else if (ft > 2.4) {
      state.fishAction = -1;
    }
  }

  // 自然轻柔的转向微调与木栈道木缝弹性微震
  const steerAngle =
    Math.sin(t * 1.15) * 0.065 * (1 - flapWeight * 0.75) +
    Math.sin(state.crankAngle) * 0.022;
  const leanAngle = Math.sin(state.crankAngle) * (0.018 + state.speedMultiplier * 0.008) - steerAngle * 0.25;
  const roadBump =
    state.speedMultiplier > 0.05
      ? Math.abs(Math.sin(state.distance * (Math.PI / 0.34))) * 0.0035 * Math.min(1.5, state.speedMultiplier)
      : 0;

  // 1) 更新自行车机械状态与世界矩阵
  bicycle.update({
    crankAngle: state.crankAngle,
    wheelAngle: state.wheelAngle,
    steerAngle,
    wheelieAngle,
    leanAngle,
    roadBump,
    bellRingT,
    time: t,
    speedNorm: state.speedMultiplier,
    hideMiddleFish,
  });
  bicycle.root.updateMatrixWorld(true);

  // 2) 将脚踏、把套、车铃锚点精确转换到 bicycle.frameRoot 局部坐标
  _invFrameMat.copy(bicycle.frameRoot.matrixWorld).invert();
  toFrameLocal(bicycle.rightFootAnchor, _rFootLocal);
  toFrameLocal(bicycle.leftFootAnchor, _lFootLocal);
  toFrameLocal(bicycle.rightGripAnchor, _rGripLocal);
  toFrameLocal(bicycle.leftGripAnchor, _lGripLocal);
  toFrameLocal(bicycle.bellAnchor, _bellLocal);

  const ankleTiltR = Math.sin(state.crankAngle) * 0.16 - 0.06;
  const ankleTiltL = Math.sin(state.crankAngle + Math.PI) * 0.16 - 0.06;

  // 3) 更新鹈鹕全身动画 + 双足/双翼精确 IK
  pelican.update({
    dt,
    time: t,
    crankAngle: state.crankAngle,
    speedNorm: state.speedMultiplier,
    rightFootLocal: _rFootLocal,
    leftFootLocal: _lFootLocal,
    rightFootRotZ: ankleTiltR,
    leftFootRotZ: ankleTiltL,
    rightGripLocal: _rGripLocal,
    leftGripLocal: _lGripLocal,
    bellLocal: _bellLocal,
    flapWeight,
    flapPhase,
    bellReach,
    jawOpen,
    headLookUp,
    neckStretch,
    happySquint,
    gulpProgress,
    wheelieAngle,
  });
  pelican.root.updateMatrixWorld(true);

  // 4) 更新空中飞行的抛鱼位置（精确落入鹈鹕大嘴！）
  if (state.fishAction >= 0 && state.fishAction < 0.80) {
    const u = state.fishAction / 0.78;
    pelican.catchAnchor.getWorldPosition(_catchWorld);
    bicycle.fishLaunchAnchor.getWorldPosition(state.fishStartWorld);
    flyingFish.visible = true;
    flyingFish.position.lerpVectors(state.fishStartWorld, _catchWorld, Math.min(1, u));
    flyingFish.position.y += Math.sin(Math.min(1, u) * Math.PI) * 0.82;
    flyingFish.rotation.set(0.2, Math.PI, -u * Math.PI * 3.1 + 0.6);
    if (flyingFish.userData.tailPivot) {
      flyingFish.userData.tailPivot.rotation.y = Math.sin(t * 28) * 0.55;
    }
  } else {
    flyingFish.visible = false;
  }

  // 5) 更新无尽海滨栈道、海浪、云朵、灯塔、帆船、海鸥与粒子
  env.update(dt, t, groundSpeed, camera);

  // 6) 平滑过渡昼夜时段光照
  const moodObj = MOODS[state.moodKey];
  const nightFactor = env.applyMood(moodObj, lights, renderer, scene, Math.min(1, dt * 3.2));
  bicycle.setNightIntensity(nightFactor);

  // 7) 同步 WebAudio 音效
  audio.update(t, state.distance, groundSpeed);
}

// 预热一帧确保初始姿态完美锁定
stepSimulation(0.001);

// 暴露调试钩子用于精准多视角验收截图（不影响正常交互）
window.__PELICAN_DEBUG__ = {
  setCamera(pos, target) {
    state.cameraLerp = false;
    state.autoOrbit = false;
    camera.position.set(pos[0], pos[1], pos[2]);
    controls.target.set(target[0], target[1], target[2]);
    controls.update();
    renderer.render(scene, camera);
  },
  setPreset: (key) => setCameraPreset(key, true),
  setMood: (key) => setMood(key, true),
  setWardrobe: (flag) => {
    state.wardrobe = flag;
    pelican.setWardrobeVisible(flag);
    renderer.render(scene, camera);
  },
  setSpeed: (s) => {
    state.speedMultiplier = s;
    uiSpeed.value = String(s);
    updateTelemetry();
  },
  setPaused: (p) => {
    state.playing = !p;
    syncPlayButton();
  },
  triggerFlap,
  triggerBell,
  triggerWheelie,
  triggerFishToss,
  step: (dt) => {
    stepSimulation(dt);
    renderer.render(scene, camera);
  },
  getState: () => ({ ...state }),
  getSceneStats: () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
  }),
};

// ===================== 8. 主渲染循环 =====================
let lastNow = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastNow) / 1000, 0.05);
  lastNow = now;

  if (state.playing) {
    stepSimulation(dt);
  } else {
    // 暂停时依然支持流畅切换昼夜氛围
    const moodObj = MOODS[state.moodKey];
    const nightFactor = env.applyMood(moodObj, lights, renderer, scene, Math.min(1, dt * 4.5));
    bicycle.setNightIntensity(nightFactor);
  }

  // 相机预设平滑过渡或自动环绕
  if (state.cameraLerp) {
    const alpha = Math.min(1, dt * 5.2);
    camera.position.lerp(state.desiredCamPos, alpha);
    controls.target.lerp(state.desiredTarget, alpha);
    if (
      camera.position.distanceTo(state.desiredCamPos) < 0.008 &&
      controls.target.distanceTo(state.desiredTarget) < 0.008
    ) {
      state.cameraLerp = false;
    }
  } else if (state.autoOrbit) {
    state.orbitAngle += dt * 0.28;
    const radius = 3.55;
    camera.position.x = state.desiredTarget.x + Math.cos(state.orbitAngle) * radius;
    camera.position.z = state.desiredTarget.z + Math.sin(state.orbitAngle) * radius;
    camera.position.y = 1.48 + Math.sin(state.orbitAngle * 1.5) * 0.28;
    controls.target.lerp(state.desiredTarget, Math.min(1, dt * 4));
  }

  controls.update();
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
