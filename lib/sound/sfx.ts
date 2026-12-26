import { loadSoundSetting, useSoundStore } from "@/stores/soundStore";

// 효과음은 브라우저(Web Audio)로 만들어 내거나(도장, 자람, 물주기), 파일을 불러 쓴다(누르기, 맞음, 틀림). 소리는 모두 짧고 부드럽게 한다.
export type Sfx = "click" | "stamp" | "correct" | "wrong" | "grow" | "water";

type Env = { ctx: AudioContext; out: GainNode };

let env: Env | null = null;
let micBusy = false;
let settingLoaded = false;

/** 마이크가 듣는 동안에는 스피커 소리가 음성 인식에 섞이지 않게 효과음을 멈춘다 (docs/screens.md C3) */
export function setMicBusy(busy: boolean) {
  micBusy = busy;
}

function getEnv(): Env | null {
  if (typeof window === "undefined") return null;
  if (env) return env;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  const ctx = new Ctor();
  const out = ctx.createGain();
  out.gain.value = 1;
  // 여러 소리가 겹쳐도 찢어지지 않게 마지막에 눌러 준다
  const limiter = ctx.createDynamicsCompressor();
  out.connect(limiter);
  limiter.connect(ctx.destination);
  env = { ctx, out };
  return env;
}

type ToneOptions = { type?: OscillatorType; gain?: number; endFreq?: number };

// 짧게 올랐다 천천히 사라지는 한 음
function tone(e: Env, freq: number, start: number, dur: number, { type = "sine", gain = 0.2, endFreq }: ToneOptions = {}) {
  const t = e.ctx.currentTime + start;
  const osc = e.ctx.createOscillator();
  const amp = e.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(e.out);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

// 걸러 낸 바람 소리 같은 잡음 (도장 찍는 소리, 물 소리)
function noise(e: Env, start: number, dur: number, opts: { filter: BiquadFilterType; freq: number; endFreq?: number; q?: number; gain: number }) {
  const t = e.ctx.currentTime + start;
  const length = Math.max(1, Math.floor(e.ctx.sampleRate * dur));
  const buffer = e.ctx.createBuffer(1, length, e.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const src = e.ctx.createBufferSource();
  src.buffer = buffer;
  const filter = e.ctx.createBiquadFilter();
  filter.type = opts.filter;
  filter.frequency.setValueAtTime(opts.freq, t);
  if (opts.endFreq) filter.frequency.exponentialRampToValueAtTime(opts.endFreq, t + dur);
  filter.Q.value = opts.q ?? 0.8;
  const amp = e.ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(opts.gain, t + Math.min(0.03, dur / 3));
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(amp).connect(e.out);
  src.start(t);
  src.stop(t + dur + 0.02);
}

const RECIPES: Record<Sfx, (e: Env) => void> = {
  // 버튼: 작고 가벼운 "똑"
  click: (e) => tone(e, 800, 0, 0.09, { gain: 0.32, endFreq: 560 }),
  // 도장: 묵직한 "톡"
  stamp: (e) => {
    noise(e, 0, 0.08, { filter: "lowpass", freq: 900, gain: 0.5 });
    tone(e, 170, 0, 0.16, { gain: 0.5, endFreq: 70 });
  },
  // 맞았어요: 맑은 세 음
  correct: (e) => {
    tone(e, 1046.5, 0, 0.4, { gain: 0.26 });
    tone(e, 1318.5, 0.09, 0.4, { gain: 0.26 });
    tone(e, 1568, 0.18, 0.55, { gain: 0.26 });
  },
  // 틀렸어요: 낮고 부드러운 두 음. 날카롭거나 혼내는 소리는 쓰지 않는다
  wrong: (e) => {
    tone(e, 349, 0, 0.26, { type: "triangle", gain: 0.32, endFreq: 311 });
    tone(e, 294, 0.17, 0.4, { type: "triangle", gain: 0.3, endFreq: 262 });
  },
  // 나무가 자랄 때: 올라가는 반짝임
  grow: (e) => {
    tone(e, 196, 0, 0.18, { gain: 0.4, endFreq: 392 });
    [523.3, 587.3, 659.3, 784, 880, 1046.5].forEach((f, i) => tone(e, f, 0.12 + i * 0.075, 0.35, { gain: 0.22 }));
    tone(e, 2093, 0.6, 0.7, { gain: 0.08 });
  },
  // 물 주기: 졸졸 쏟아지는 물과 방울
  water: (e) => {
    noise(e, 0, 1.1, { filter: "bandpass", freq: 2200, endFreq: 1300, q: 1.1, gain: 0.4 });
    [0.35, 0.62, 0.9, 1.15].forEach((s, i) => tone(e, 1300 - i * 90, s, 0.09, { gain: 0.16, endFreq: 900 }));
  },
};

// 파일로 만든 효과음. 파일이 아직 불러와지기 전에는 위의 합성 소리로 대신한다(처음 한두 번만).
const FILE_SFX: Partial<Record<Sfx, { url: string; gain: number }>> = {
  click: { url: "/sounds/pop.mp3", gain: 1 },
  correct: { url: "/sounds/correct.mp3", gain: 0.7 },
  wrong: { url: "/sounds/wrong.mp3", gain: 0.8 },
};
const fileBuffers = new Map<Sfx, AudioBuffer>();
const fileLoading = new Map<Sfx, Promise<void>>();

function loadFileSfx(e: Env, name: Sfx) {
  const file = FILE_SFX[name];
  if (!file || fileBuffers.has(name) || fileLoading.has(name)) return;
  const job = fetch(file.url)
    .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error("sfx"))))
    .then((bytes) => e.ctx.decodeAudioData(bytes))
    .then((buf) => {
      fileBuffers.set(name, buf);
    })
    .catch(() => {
      fileLoading.delete(name); // 못 불러와도 합성 소리로 계속한다. 다음에 다시 시도한다
    });
  fileLoading.set(name, job);
}

function playFileSfx(e: Env, name: Sfx): boolean {
  const buf = fileBuffers.get(name);
  if (!buf) {
    loadFileSfx(e, name);
    return false;
  }
  const src = e.ctx.createBufferSource();
  const amp = e.ctx.createGain();
  src.buffer = buf;
  amp.gain.value = FILE_SFX[name]?.gain ?? 1;
  src.connect(amp);
  amp.connect(e.out);
  src.start();
  return true;
}

/** 파일로 만든 효과음을 미리 불러 둔다. 화면을 처음 누를 때 한 번 부른다. */
function preloadFileSfx() {
  const e = getEnv();
  if (!e) return;
  for (const name of Object.keys(FILE_SFX) as Sfx[]) loadFileSfx(e, name);
}

if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", preloadFileSfx, { once: true, capture: true });
}

/** 효과음을 낸다. 꺼 두었거나 마이크가 듣는 중이거나 브라우저가 아직 소리를 허락하지 않았으면 조용히 넘어간다. */
export function playSfx(name: Sfx) {
  if (typeof window === "undefined") return;
  if (!settingLoaded) {
    settingLoaded = true;
    loadSoundSetting();
  }
  if (useSoundStore.getState().muted || micBusy) return;
  const e = getEnv();
  if (!e) return;
  if (e.ctx.state === "suspended") void e.ctx.resume();
  // 누르거나 건드린 적이 없어 소리가 막혀 있으면, 나중에 한꺼번에 울리지 않게 이번 소리는 건너뛴다
  if (e.ctx.state !== "running") return;
  if (FILE_SFX[name] && playFileSfx(e, name)) return;
  RECIPES[name](e);
}

// 연필 소리(쪽지시험을 푸는 동안): 48초짜리 긁는 소리 파일을 이어 붙여 틀고, 끝나면 사그라들게 한다.
// 파일 자체가 작아서 소리를 키워 준다(재서 3배쯤). 틀 때마다 다른 곳에서 시작해 똑같이 들리지 않게 한다.
const PENCIL_URL = "/sounds/pencil.mp3";
const PENCIL_GAIN = 3.2;
const PENCIL_FADE = 0.25;

let pencilBuffer: AudioBuffer | null = null;
let pencilLoading: Promise<AudioBuffer | null> | null = null;
let pencilPlaying: { src: AudioBufferSourceNode; amp: GainNode } | null = null;
let pencilWanted = false;

function loadPencil(e: Env): Promise<AudioBuffer | null> {
  if (pencilBuffer) return Promise.resolve(pencilBuffer);
  pencilLoading ??= fetch(PENCIL_URL)
    .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error("pencil"))))
    .then((bytes) => e.ctx.decodeAudioData(bytes))
    .then((buf) => (pencilBuffer = buf))
    .catch(() => {
      pencilLoading = null; // 못 불러와도 수업은 그대로. 다음에 다시 시도한다
      return null;
    });
  return pencilLoading;
}

/** 쪽지시험 화면이 열릴 때 미리 불러 둬서 첫 연필 소리가 늦지 않게 한다. */
export function preloadPencil() {
  const e = getEnv();
  if (e) void loadPencil(e);
}

/** 연필 소리를 틀기 시작한다. 꺼 두었거나 소리가 막혀 있으면 조용히 넘어간다. */
export function startPencil() {
  if (typeof window === "undefined") return;
  if (!settingLoaded) {
    settingLoaded = true;
    loadSoundSetting();
  }
  pencilWanted = true;
  if (useSoundStore.getState().muted || micBusy || pencilPlaying) return;
  const e = getEnv();
  if (!e) return;
  if (e.ctx.state === "suspended") void e.ctx.resume();
  if (e.ctx.state !== "running") return;
  void loadPencil(e).then((buf) => {
    // 불러오는 사이에 멈춰야 하게 됐거나 이미 다른 곳에서 틀었다면 건너뛴다
    if (!buf || !pencilWanted || pencilPlaying) return;
    const src = e.ctx.createBufferSource();
    const amp = e.ctx.createGain();
    src.buffer = buf;
    src.loop = true;
    const now = e.ctx.currentTime;
    amp.gain.setValueAtTime(0, now);
    amp.gain.linearRampToValueAtTime(PENCIL_GAIN, now + PENCIL_FADE);
    src.connect(amp);
    amp.connect(e.out);
    src.start(now, Math.random() * Math.max(0, buf.duration - 1));
    pencilPlaying = { src, amp };
  });
}

/** 연필 소리를 서서히 줄이며 멈춘다. */
export function stopPencil() {
  pencilWanted = false;
  const cur = pencilPlaying;
  if (!cur) return;
  pencilPlaying = null;
  const e = getEnv();
  if (!e) return;
  const now = e.ctx.currentTime;
  cur.amp.gain.setValueAtTime(PENCIL_GAIN, now);
  cur.amp.gain.linearRampToValueAtTime(0, now + PENCIL_FADE);
  cur.src.stop(now + PENCIL_FADE + 0.05);
}
