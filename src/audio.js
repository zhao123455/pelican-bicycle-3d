/**
 * 纯 WebAudio 程序化海滨与自行车音效引擎（零外部音频文件依赖）
 * - 柔和海浪白噪声呼吸声
 * - 车轮滚过木栈道轻柔节奏声
 * - 复古黄铜车铃双音泛音「叮铃铃！」
 * - 俏皮鹈鹕欢呼/吞鱼音效
 * - 展翅风声 & 抛鱼水花声
 */
export class CoastalAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.masterGain = null;
    this.oceanGain = null;
    this.oceanFilter = null;
    this.lastPlankIndex = 0;
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0;
    this.masterGain.connect(this.ctx.destination);

    // 持续循环的柔和海浪声
    const bufLen = this.ctx.sampleRate * 3;
    const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03; // 温暖粉/棕噪声
      data[i] = last * 2.8;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    this.oceanFilter = this.ctx.createBiquadFilter();
    this.oceanFilter.type = 'lowpass';
    this.oceanFilter.frequency.value = 380;

    this.oceanGain = this.ctx.createGain();
    this.oceanGain.gain.value = 0.22;

    src.connect(this.oceanFilter);
    this.oceanFilter.connect(this.oceanGain);
    this.oceanGain.connect(this.masterGain);
    src.start();
  }

  toggle() {
    this.init();
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    this.enabled = !this.enabled;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.enabled ? 0.55 : 0.0, now, 0.08);
    return this.enabled;
  }

  update(time, distance, groundSpeed) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    // 海浪潮起潮落调制
    const surf = 0.5 + 0.5 * Math.sin(time * 0.58);
    this.oceanFilter.frequency.setTargetAtTime(240 + surf * 360 + groundSpeed * 28, now, 0.1);
    this.oceanGain.gain.setTargetAtTime(0.14 + surf * 0.16, now, 0.1);

    // 车轮驶过木栈道缝隙的极轻柔木质嗒嗒声（每隔 2 块板轻响）
    if (groundSpeed > 0.35) {
      const plankIdx = Math.floor(distance / 0.68);
      if (plankIdx !== this.lastPlankIndex) {
        this.lastPlankIndex = plankIdx;
        this._playPlankTick(Math.min(1, groundSpeed / 5));
      }
    }
  }

  _playPlankTick(vol) {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.025);
    g.gain.setValueAtTime(0.032 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  /**
   * 复古黄铜车铃清脆双响「叮—叮！」
   */
  playBell() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.16].forEach((delay) => {
      const t = now + delay;
      [2180, 4390, 6210].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        const amp = idx === 0 ? 0.22 : idx === 1 ? 0.09 : 0.035;
        g.gain.setValueAtTime(amp, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + (idx === 0 ? 0.65 : 0.32));
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.7);
      });
    });
  }

  /**
   * 抛鱼波普弹射声
   */
  playFishToss() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.16);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  /**
   * 接住并吞下小鱼的搞笑「咕咚！」声
   */
  playGulp() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.26);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  /**
   * 展翅欢呼羽翼扑棱声
   */
  playWingFlap() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.34;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, t);
      osc.frequency.exponentialRampToValueAtTime(72, t + 0.18);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.24);
    }
  }

  /**
   * 翘头特技轻快起跳音
   */
  playWheelie() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.22);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }
}
