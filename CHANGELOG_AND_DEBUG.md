# 3D 鹈鹕骑车动画（`pelican-bicycle-3d`）更新与调试日志

## 2026-12-08 23:57 — 初版构建与两轮多视角视觉精修验收

### 1. 背景 / 问题现象
- **需求背景**：创建纯离线可运行的 3D 交互式「鹈鹕骑车动画」网页应用（Three.js `0.175.0`），兼顾角色雕塑美感、真实机械传动、无打滑运动学、丰富海滨环境氛围及趣味互动与音效。
- **首轮浏览器视觉验收发现的问题**：
  1. 奶油白半开放式上链罩落在了链条下方且前端悬空；
  2. 底部控制栏点击 `⏸ 暂停` 变为 `▶ 继续` 后呈浅白底配白字，几乎不可辨认；
  3. 条纹围巾圈位置偏低且飘带随脖颈倾斜向下，导致飘带穿过背部羽毛；折叠翼尖黑羽略向胸腹内插；大腿羽毛筒与躯干交界偏硬；淡金胸羽球体边缘生硬；船长帽檐略低遮挡眉骨；
  4. 夜骑模式下车灯体积光锥为普通 `MeshBasicMaterial`，边缘切线偏硬；星空使用离散网格哈希呈轻微方块感；远景沙洲偏亮；
  5. 木栈道板缝间略微透出下方蓝色海水；底部控制栏在默认机位略贴近前轮底缘；右侧黑色路灯杆略粗。

### 2. 根因分析（Debug 必填）
- **上链罩掉至链条下方**：`guardMesh` 的 `TubeGeometry` 顶点本身位于车架世界偏移高度 `y ≈ 0.47`，直接对 Mesh 执行 `guardMesh.scale.set(1, 0.55, 1.45)` 导致所有顶点 Y 坐标按原点缩放至 `0.47 × 0.55 ≈ 0.258`（链条下方）。**红线经验**：绝不对包含非零世界偏移的 `TubeGeometry` 使用非均匀 `scale`。
- **暂停按钮白底白字**：`index.html` 中 `button.chip.action-btn` 与 `button.chip.active` CSS 选择器优先级相同 `(0,3,0)`，且前者写在后者之后，覆盖了 `background` 却保留了 `color: #ffffff`。
- **围巾飘带穿背与翼羽内插**：围巾挂点 `t = 0.22` 处于 S 颈下凹处且飘带继承了领圈旋转；`aimBone` 生成的翼骨局部 `+X` 随 `side` 左右相反，未按 `side` 对齐后下缘 `-Z_local`。
- **光锥硬边**：半透明圆锥使用恒定 `opacity` 的 `MeshBasicMaterial`，在视线掠射角（silhouette edge）处缺乏法线-视线点积衰减。
- **眼睑开合方向**：球壳北半球绕 `+X` 旋转时，`side * -1.35` 对应向后收起（睁眼），`side * +0.88` 对应前盖瞳孔（闭眼）；下眼睑改用独立 `thetaStart = 0.48π` 南半球壳避免 `Euler XYZ` 混用 `rotZ = π` 产生的轴翻转。

### 3. 具体改动与涉及文件
- 离线依赖拷贝：`/Users/sunting/antigravit/pelican-bicycle-3d/vendor/`（`three.module.min.js`、`three.core.min.js`、`OrbitControls.js`、`RoomEnvironment.js`、`RoundedBoxGeometry.js`）。
- [textures.js](file:///Users/sunting/antigravit/pelican-bicycle-3d/src/textures.js)：新增程序化 PBR `CanvasTexture` 生成器（风化雪松木纹与凹凸、藤编车篮、复古白边气球胎与胎纹、羽毛微纹理、金橙喉囊皮纹、海魂条纹围巾、棕色皮革、复古 `PELI-01` 车尾号牌）。
- [bicycle.js](file:///Users/sunting/antigravit/pelican-bicycle-3d/src/bicycle.js)：构建精确贴地（`R = 0.42m`，最低点 `y = 0`）海沫绿烤漆复古巡航车、24 根 2-cross 交叉辐条+黄铜帽、外公切线闭合 60 节 `InstancedMesh` 实时滚动链条与镀铬销钉、36 齿镂空牙盘与 16 齿飞轮、修复后贴合牙盘上缘的奶油白上链罩及前后镀铬支架、蜂蜜色皮革双弹簧座垫、精确绕头管轴转向的前叉/车把/黄铜车铃/藤篮（含 3 条摇尾青花鱼）、以及升级为 **GLSL 菲涅尔+纵深羽化体积光锥** 的复古子弹头车灯。
- [pelican.js](file:///Users/sunting/antigravit/pelican-bicycle-3d/src/pelican.js)：构建梨形躯干（改用顶点色高斯渐变淡金前胸，消除硬接缝）、11 片双层黑尖扇形尾羽、零 GC 三次 Bézier 动态 S 形脖颈、带红色弯钩的上喙与零 GC 弹性形变金橙大喉囊（支持颠簸、海风侧摆、张嘴撑大及吞鱼滑下脖颈的卡通鼓包）、双点高光眼珠+独立上下眨眼睑、抬高帽位的船长帽、抬高至 `t = 0.36` 且独立挂结凌空飘扬的双条纹围巾、泪滴形绒羽大腿+圆润髋部过渡球、精确 2-Bone 解析 IK 双腿与全蹼脚掌（紧锁脚踏顶面）、修正后沿 `-Z_local` 后下缘顺流舒展的黑尖层叠双翼 2-Bone IK（支持握把、敲铃、脱把大幅展翅）。
- [environment.js](file:///Users/sunting/antigravit/pelican-bicycle-3d/src/environment.js)：无尽无缝滚动木栈道（新增暗色底层承重板消除板缝透蓝）、悬链麻绳白栏杆、纤巧海滨复古路灯与救生圈、自定义 GLSL 多层波浪/菲涅尔反射/拍岸白沫大海、程序化天空穹顶（升级圆润无方块感闪烁星空）、3 套时段氛围（暖阳午后 / 落日余晖 / 星光夜骑）、椰林沙洲（夜晚自动压暗）、带 GLSL 柔光旋转光束的红白灯塔岛、摇曳帆船、拍翼海鸥群与动态粒子（速度风线、后轮金尘、铃声波纹环、抛鱼水花）。
- [audio.js](file:///Users/sunting/antigravit/pelican-bicycle-3d/src/audio.js)：纯 WebAudio 程序化音效引擎（潮汐海浪声、木栈道节拍声、黄铜车铃双响泛音、抛鱼弹射、咕咚吞鱼、展翅扑棱、翘头音效）。
- [main.js](file:///Users/sunting/antigravit/pelican-bicycle-3d/src/main.js)：主渲染循环、ACES 电影级色调映射与 2048px 软阴影、`RoomEnvironment` PMREM 金属反射、严格无打滑运动学联动、4 大互动动作状态机、5 组优化留白后的相机预设、快捷键与 `OrbitControls`。
- [index.html](file:///Users/sunting/antigravit/pelican-bicycle-3d/index.html)：海滨编辑风轻量化 HUD、修复 `button.chip.action-btn.active` 优先级对比度、优化紧凑底部控制坞与三套氛围配色。

### 4. 验证结果
- **静态语法校验**：`node --check src/*.js`（6 个模块 `audio.js`、`bicycle.js`、`environment.js`、`main.js`、`pelican.js`、`textures.js`）两轮修改后均全部通过（退出码 `0`）。
- **浏览器两轮多视角验收**（`http://127.0.0.1:18791/`，1440×820 视口）：
  - 控制台报错（`console error` / `pageerror`）：**0 条**；
  - 资源加载：12 个本地资源全部 HTTP **200**，无 404；
  - 视觉核验：默认 `侧前 1`、`正侧 2`（含暂停态按钮）、`特写 3`、`传动 4`、`展翅 W`、`抛鱼接食 F`、`落日` 与 `夜骑` 全部逐帧截图核验，6 项首轮问题全部确认修复。
