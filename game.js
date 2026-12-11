const VIEW_W = 960;
const VIEW_H = 540;
const GROUND_TOP = 318;
const GROUND_BOTTOM = 478;
const GRAVITY = 0.48;

const ATTACKS = {
  jab: { startup: 4, active: 5, recovery: 11, dmg: 7, kb: 4.2, lift: 0, reach: 58, next: "cross" },
  cross: { startup: 3, active: 5, recovery: 12, dmg: 9, kb: 5.2, lift: 0, reach: 62, next: "kick" },
  kick: { startup: 6, active: 6, recovery: 16, dmg: 14, kb: 8.5, lift: 4.4, reach: 70, next: null },
  heavy: { startup: 11, active: 7, recovery: 20, dmg: 18, kb: 11, lift: 5.6, reach: 74, next: null },
  air: { startup: 3, active: 10, recovery: 6, dmg: 12, kb: 7.2, lift: 2.4, reach: 64, next: null },
};

const CAST = {
  mai: {
    name: "阿勛",
    speed: 3.15,
    power: 1,
    maxHp: 100,
    slim: true,
    skin: "#f0c49a",
    skinShadow: "#d39b6a",
    hair: "#c45e22",
    hairDark: "#8a3d12",
    shirt: "#e07a2f",
    shirtDark: "#b85c18",
    pants: "#5c3a22",
    pantsDark: "#3e2716",
    shoe: "#3a2818",
    eye: "#3b2214",
  },
  chuan: {
    name: "小柏澄",
    speed: 3.55,
    power: 0.92,
    maxHp: 92,
    slim: false,
    skin: "#c68642",
    skinShadow: "#a66b32",
    hair: "#4a3424",
    hairDark: "#2c1d14",
    shirt: "#2aa3a3",
    shirtDark: "#1d7a7a",
    pants: "#3948b8",
    pantsDark: "#2a3488",
    shoe: "#4a3c28",
    eye: "#2b1a10",
  },
};

const P1_KEYS = {
  left: "KeyQ",
  right: "KeyE",
  up: "Digit2",
  down: "KeyW",
  atk: "KeyC",
  jump: "KeyX",
  blk: "KeyZ",
};

const P2_KEYS = {
  left: "ArrowLeft",
  right: "ArrowRight",
  up: "ArrowUp",
  down: "ArrowDown",
  atk: "KeyI",
  jump: "KeyO",
  blk: "KeyP",
};

const DIFFICULTIES = {
  easy: {
    label: "易",
    blockChance: 0.24,
    comboChance: 0.28,
    jumpChance: 0.03,
    heavyChance: 0.1,
    sidestepChance: 0.12,
    approachThink: 20,
    attackThink: 26,
    blockThink: 22,
    idleChance: 0.22,
    missChance: 0.22,
    cpuHpScale: 0.82,
    cpuPower: 0.78,
    cpuSpeed: 0.88,
  },
  medium: {
    label: "中",
    blockChance: 0.7,
    comboChance: 0.75,
    jumpChance: 0.06,
    heavyChance: 0.22,
    sidestepChance: 0.3,
    approachThink: 12,
    attackThink: 18,
    blockThink: 16,
    idleChance: 0.04,
    missChance: 0.04,
    cpuHpScale: 1,
    cpuPower: 1,
    cpuSpeed: 1,
  },
  hard: {
    label: "難",
    blockChance: 0.9,
    comboChance: 0.92,
    jumpChance: 0.12,
    heavyChance: 0.34,
    sidestepChance: 0.42,
    approachThink: 6,
    attackThink: 9,
    blockThink: 8,
    idleChance: 0,
    missChance: 0,
    cpuHpScale: 1.18,
    cpuPower: 1.15,
    cpuSpeed: 1.14,
  },
};

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const keys = new Set();
const buttons = [];

let pointer = { x: -1, y: -1 };
let fighters = [];
let mode = "cpu";
let difficulty = "medium";
let paused = false;
let phase = "title";
let intro = 0;
let koTimer = 0;
let scores = [0, 0];
let hitstop = 0;
let shake = 0;
let ball = null;
let ballTimer = 140;
let particles = [];
let floaters = [];
let acc = 0;
let lastTs = 0;
let audioCtx = null;
let winner = -1;

function beep(freq, dur, type, gain) {
  try {
    if (!audioCtx) audioCtx = new AudioContext();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const amp = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.value = gain;
    amp.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(amp);
    amp.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch (err) {
    /* sound is optional */
  }
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeOutCubic(t) {
  t = clamp(t, 0, 1);
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t) {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function attackEnvelope(f) {
  const spec = ATTACKS[f.state];
  if (!spec) return { wind: 0, strike: 0 };
  const total = spec.startup + spec.active + spec.recovery;
  const t = clamp(f.frame / total, 0, 1);
  const windEnd = 0.2;
  const strikeEnd = 0.46;
  if (t < windEnd) return { wind: easeInOutCubic(t / windEnd), strike: 0 };
  if (t < strikeEnd) {
    const p = easeOutCubic((t - windEnd) / (strikeEnd - windEnd));
    return { wind: 1 - p, strike: p };
  }
  return { wind: 0, strike: 1 - easeInOutCubic((t - strikeEnd) / (1 - strikeEnd)) };
}

function makeFighter(style, x, facing, ai) {
  return {
    style,
    name: style.name,
    x,
    z: 390,
    y: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    facing,
    hp: style.maxHp,
    displayHp: style.maxHp,
    state: "idle",
    frame: 0,
    buffer: 0,
    prevAtk: false,
    prevJump: false,
    atkPressed: false,
    jumpPressed: false,
    attackHit: false,
    holding: false,
    ai,
    think: 0,
    desire: emptyInput(),
    invuln: 0,
    combo: 0,
    comboTimer: 0,
    flash: 0,
    guardStyle: "hands",
  };
}

function emptyInput() {
  return { left: false, right: false, up: false, down: false, atk: false, jump: false, blk: false };
}

function faceOpponent(f, opponent) {
  if (!opponent) return;
  if (f.state === "down" || f.state === "hit" || f.state === "launch") return;
  if (Math.abs(opponent.x - f.x) < 6) return;
  f.facing = opponent.x >= f.x ? 1 : -1;
}

function setState(f, name) {
  f.state = name;
  f.frame = 0;
  f.attackHit = false;
}

function currentDiff() {
  return DIFFICULTIES[difficulty];
}

function scaledStyle(base, asCpu) {
  if (!asCpu) return base;
  const d = currentDiff();
  return {
    ...base,
    speed: base.speed * d.cpuSpeed,
    power: base.power * d.cpuPower,
    maxHp: Math.round(base.maxHp * d.cpuHpScale),
  };
}

function startMatch(nextMode) {
  mode = nextMode;
  paused = false;
  scores = [0, 0];
  winner = -1;
  fighters = [
    makeFighter(CAST.mai, 280, 1, false),
    makeFighter(scaledStyle(CAST.chuan, nextMode === "cpu"), 680, -1, nextMode === "cpu"),
  ];
  ball = null;
  ballTimer = 160;
  particles = [];
  floaters = [];
  beginRound();
}

function beginRound() {
  const spots = [280, 680];
  fighters.forEach((f, i) => {
    f.x = spots[i];
    f.z = 390;
    f.y = 0;
    f.vx = 0;
    f.vz = 0;
    f.vy = 0;
    f.facing = i === 0 ? 1 : -1;
    f.hp = f.style.maxHp;
    f.displayHp = f.style.maxHp;
    f.holding = false;
    f.buffer = 0;
    f.invuln = 0;
    f.combo = 0;
    setState(f, "idle");
  });
  if (ball) ball.holder = null;
  ball = null;
  ballTimer = 150;
  intro = 75;
  koTimer = 0;
  paused = false;
  phase = "fight";
}

function readPad(map) {
  if (map === P1_KEYS && isTouchPlay()) {
    return {
      left: touchPad.left,
      right: touchPad.right,
      up: touchPad.up,
      down: touchPad.down,
      atk: touchPad.atk,
      jump: touchPad.jump,
      blk: touchPad.blk,
    };
  }
  return {
    left: keys.has(map.left),
    right: keys.has(map.right),
    up: keys.has(map.up),
    down: keys.has(map.down),
    atk: keys.has(map.atk),
    jump: keys.has(map.jump),
    blk: keys.has(map.blk),
  };
}

function think(cpu, target) {
  cpu.think -= 1;
  if (cpu.think > 0) return;
  const d = currentDiff();
  const dx = target.x - cpu.x;
  const dz = target.z - cpu.z;
  const dist = Math.abs(dx) + Math.abs(dz) * 1.15;
  const desire = emptyInput();
  const incoming = isAttack(target.state) && Math.abs(dx) < 96 && Math.abs(dz) < 34 && (cpu.x - target.x) * target.facing > 0;
  if (incoming && cpu.y < 4 && Math.random() < d.blockChance) {
    desire.blk = true;
    if (target.state === "kick" || target.state === "heavy") desire.down = true;
    cpu.desire = desire;
    cpu.think = d.blockThink;
    return;
  }
  if (cpu.holding) {
    desire.atk = true;
    cpu.desire = desire;
    cpu.think = 8;
    return;
  }
  if (dist > 78) {
    if (Math.random() < d.idleChance) {
      cpu.desire = desire;
      cpu.think = d.approachThink;
      return;
    }
    desire.left = dx < -10;
    desire.right = dx > 10;
    desire.up = dz < -12;
    desire.down = dz > 12;
    if (Math.random() < d.jumpChance) desire.jump = true;
    cpu.think = d.approachThink;
  } else if (Math.random() < d.missChance) {
    cpu.think = d.attackThink;
  } else {
    desire.atk = true;
    if (Math.random() < d.heavyChance) desire.down = true;
    if (Math.random() < d.sidestepChance) {
      desire.up = Math.random() < 0.5;
      desire.down = !desire.up && !desire.down;
    }
    cpu.think = d.attackThink;
  }
  cpu.desire = desire;
}

function isAttack(state) {
  return Object.prototype.hasOwnProperty.call(ATTACKS, state);
}

function controllable(f) {
  return f.state === "idle" || f.state === "walk" || f.state === "block";
}

function updateFighter(f, opponent, input) {
  f.frame += 1;
  f.flash = Math.max(0, f.flash - 1);
  f.invuln = Math.max(0, f.invuln - 1);
  if (f.comboTimer > 0) {
    f.comboTimer -= 1;
    if (f.comboTimer === 0) f.combo = 0;
  }

  f.atkPressed = input.atk && !f.prevAtk;
  f.jumpPressed = input.jump && !f.prevJump;
  f.prevAtk = input.atk;
  f.prevJump = input.jump;
  if (f.atkPressed) f.buffer = 8;
  else f.buffer = Math.max(0, f.buffer - 1);

  if (intro > 0 || phase !== "fight") {
    coast(f);
    return;
  }

  faceOpponent(f, opponent);

  if (isAttack(f.state)) tickAttack(f, opponent);
  else if (f.state === "hit") {
    if (f.frame > 14 && f.y <= 0) setState(f, "idle");
  } else if (f.state === "launch") {
    /* landing is handled in coast */
  } else if (f.state === "down") {
    if (f.hp > 0 && f.frame > 34) {
      setState(f, "idle");
      f.invuln = 22;
    }
  } else if (f.state === "jump") {
    if (f.buffer > 0) {
      f.buffer = 0;
      setState(f, "air");
    } else {
      steerAir(f, input);
    }
  } else {
    act(f, opponent, input);
  }

  if (f.ai && isAttack(f.state)) {
    const spec = ATTACKS[f.state];
    const cancelAt = spec.startup + spec.active + 2;
    if (spec.next && f.frame === cancelAt && Math.random() < currentDiff().comboChance) f.buffer = 6;
  }

  coast(f);
}

function act(f, opponent, input) {
  if (input.blk && f.y <= 0 && !f.holding) {
    if (f.state !== "block") setState(f, "block");
    f.guardStyle = input.down ? "legs" : "hands";
    f.vx = 0;
    f.vz = 0;
    return;
  }

  if (f.state === "block") setState(f, "idle");

  let mx = 0;
  let mz = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) mz -= 1;
  if (input.down) mz += 1;
  f.vx = mx * f.style.speed;
  f.vz = mz * f.style.speed * 0.68;

  if (mx || mz) {
    if (f.state !== "walk") setState(f, "walk");
  } else if (f.state === "walk") {
    setState(f, "idle");
  }

  if (f.jumpPressed && f.y <= 0) {
    f.vy = 9.1;
    f.y = 0.1;
    f.vx = mx * f.style.speed * 1.08;
    f.vz = mz * f.style.speed * 0.74;
    setState(f, "jump");
    beep(420, 0.08, "square", 0.04);
    return;
  }

  if (f.buffer > 0 && f.y <= 0) {
    f.buffer = 0;
    if (f.holding) {
      throwBall(f);
      return;
    }
    setState(f, input.down ? "heavy" : "jab");
    beep(input.down ? 180 : 260, 0.06, "square", 0.045);
  }
}

function steerAir(f, input) {
  let mx = 0;
  let mz = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) mz -= 1;
  if (input.down) mz += 1;
  const air = f.style.speed * 0.98;
  if (mx) f.vx = mx * air;
  if (mz) f.vz = mz * air * 0.7;
}

function tickAttack(f, opponent) {
  const spec = ATTACKS[f.state];
  const activeStart = spec.startup;
  const activeEnd = spec.startup + spec.active;
  if (f.frame >= activeStart && f.frame < activeEnd) tryHit(f, opponent, spec);
  const cancelAt = activeEnd + 2;
  if (spec.next && f.buffer > 0 && f.frame >= cancelAt && f.frame < activeEnd + spec.recovery) {
    f.buffer = 0;
    setState(f, spec.next);
    beep(300, 0.05, "square", 0.04);
    return;
  }
  if (f.frame >= activeEnd + spec.recovery) {
    setState(f, f.y > 0 ? "jump" : "idle");
  }
}

function tryHit(attacker, defender, spec) {
  if (attacker.attackHit || defender.invuln > 0) return;
  if (defender.state === "down" || defender.hp <= 0) return;
  const dx = defender.x - attacker.x;
  const inFront = dx * attacker.facing > 8;
  const heightOk = Math.abs(attacker.y - defender.y) < 58;
  if (!inFront || Math.abs(dx) > spec.reach || Math.abs(defender.z - attacker.z) > 30 || !heightOk) return;
  attacker.attackHit = true;
  const height = attacker.state === "air" || (attacker.y > 22)
    ? "overhead"
    : attacker.state === "kick" || attacker.state === "heavy"
      ? "low"
      : "high";
  const facingOk = (attacker.x - defender.x) * defender.facing > 0;
  const guardOk = (defender.guardStyle === "hands" && height === "high")
    || (defender.guardStyle === "legs" && height === "low");
  const blocking = defender.state === "block" && defender.y < 6 && facingOk && guardOk;
  connect(attacker, defender, spec, blocking);
}

function connect(attacker, defender, spec, blocking) {
  hitstop = blocking ? 3 : 5;
  shake = blocking ? 3 : 7;
  defender.flash = 6;
  const dir = attacker.facing;
  if (blocking) {
    const chip = Math.max(1, Math.round(spec.dmg * spec.powerScale(attacker) * 0.18));
    defender.hp = Math.max(0, defender.hp - chip);
    defender.x += dir * 3;
    spawnBurst(defender.x, defender.z - 46 - defender.y, "#d7e4f2", 6);
    beep(140, 0.05, "triangle", 0.05);
    floaters.push({
      x: defender.x,
      y: defender.z - 78 - defender.y,
      text: defender.guardStyle === "legs" ? "舉腳" : "舉手",
      life: 28,
      vy: -0.6,
      color: "#d5e6f5",
    });
  } else {
    const dmg = Math.round(spec.dmg * spec.powerScale(attacker));
    defender.hp = Math.max(0, defender.hp - dmg);
    defender.facing = -dir;
    defender.vx = dir * spec.kb;
    if (Number.isFinite(attacker.z)) defender.vz = (defender.z - attacker.z) * 0.08;
    attacker.combo += 1;
    attacker.comboTimer = 50;
    if (spec.lift > 0) {
      defender.vy = spec.lift;
      defender.y = Math.max(defender.y, 1);
      setState(defender, "launch");
    } else {
      setState(defender, "hit");
    }
    spawnBurst(defender.x - dir * 8, defender.z - 48 - defender.y, "#ffe08a", 10);
    beep(defender.hp <= 0 ? 90 : 520, defender.hp <= 0 ? 0.22 : 0.07, "square", 0.06);
    floaters.push({
      x: defender.x,
      y: defender.z - 84 - defender.y,
      text: attacker.combo > 1 ? attacker.combo + " HIT" : "-" + dmg,
      life: 36,
      vy: -0.7,
      color: "#fff4d2",
    });
  }
  if (defender.hp <= 0) {
    defender.hp = 0;
    defender.vy = Math.max(defender.vy, 5.2);
    defender.y = Math.max(defender.y, 1);
    setState(defender, "launch");
  }
}

ATTACKS.jab.powerScale = (f) => f.style.power;
ATTACKS.cross.powerScale = (f) => f.style.power;
ATTACKS.kick.powerScale = (f) => f.style.power;
ATTACKS.heavy.powerScale = (f) => f.style.power;
ATTACKS.air.powerScale = (f) => f.style.power;

function hurtFromBall(defender, dir, dmg, kb, lift, sourceZ) {
  if (defender.invuln > 0 || defender.hp <= 0 || defender.state === "down") return;
  const fake = { facing: dir, combo: 0, comboTimer: 0, style: { power: 1 }, z: sourceZ };
  const spec = { dmg, kb, lift, powerScale: () => 1 };
  connect(fake, defender, spec, defender.state === "block" && lift < 3);
}

function coast(f) {
  if (f.y > 0 || f.vy > 0) {
    f.vy -= GRAVITY;
    f.y += f.vy;
    if (f.y <= 0) {
      f.y = 0;
      f.vy = 0;
      if (f.state === "launch" || f.hp <= 0) setState(f, "down");
      else if (f.state === "jump" || f.state === "air") setState(f, "idle");
      spawnBurst(f.x, f.z, "rgba(90,70,40,0.45)", 5);
    }
  }
  f.x += f.vx;
  f.z += f.vz;
  if (f.state === "jump" || f.state === "air") {
    f.vx *= 0.992;
    f.vz *= 0.992;
  } else if (!controllable(f) || f.state === "block") {
    f.vx *= 0.86;
    f.vz *= 0.8;
  }
  f.x = clamp(f.x, 48, 912);
  f.z = clamp(f.z, GROUND_TOP, GROUND_BOTTOM);
  if (!Number.isFinite(f.x)) f.x = 480;
  if (!Number.isFinite(f.z)) f.z = 390;
  if (!Number.isFinite(f.y)) f.y = 0;
}

function separate() {
  const a = fighters[0];
  const b = fighters[1];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  if (Math.abs(dx) < 30 && Math.abs(dz) < 16 && a.y < 8 && b.y < 8) {
    const push = dx === 0 ? 1 : Math.sign(dx);
    a.x -= push * 1.1;
    b.x += push * 1.1;
  }
}

function spawnBall() {
  ball = {
    x: 180 + Math.random() * 600,
    z: GROUND_TOP + 16 + Math.random() * (GROUND_BOTTOM - GROUND_TOP - 28),
    y: 230,
    vy: 0,
    vx: 0,
    holder: null,
    grounded: false,
    spent: false,
  };
}

function updateBall() {
  if (phase !== "fight") return;
  if (!ball) {
    if (intro > 0) return;
    ballTimer -= 1;
    if (ballTimer <= 0) spawnBall();
    return;
  }
  if (ball.holder) {
    const h = ball.holder;
    if (h.hp <= 0 || h.state === "hit" || h.state === "launch" || h.state === "down") {
      dropBall(h);
    } else {
      ball.x = h.x + h.facing * 26;
      ball.z = h.z - 2;
      ball.y = 42 + h.y;
      return;
    }
  }
  ball.vy -= 0.34;
  ball.y += ball.vy;
  ball.x += ball.vx;
  ball.x = clamp(ball.x, 40, 920);
  ball.z = clamp(ball.z, GROUND_TOP, GROUND_BOTTOM);
  if (ball.y <= 0) {
    const fallingHard = !ball.grounded && ball.vy < -2;
    ball.y = 0;
    ball.vy = 0;
    ball.vx *= 0.45;
    if (fallingHard) {
      fighters.forEach((f) => {
        if (Math.abs(f.x - ball.x) < 28 && Math.abs(f.z - ball.z) < 22 && f.y < 16) {
          hurtFromBall(f, ball.x >= f.x ? -1 : 1, 12, 6, 3.4, ball.z);
        }
      });
      spawnBurst(ball.x, ball.z, "#f0d2a0", 8);
    }
    ball.grounded = true;
    ball.spent = false;
    return;
  }
  ball.grounded = false;
  if (!ball.spent && Math.abs(ball.vx) > 2) {
    fighters.forEach((f) => {
      if (ball.spent || f.holding) return;
      const close = Math.abs(f.x - ball.x) < 26 && Math.abs(f.z - ball.z) < 24 && Math.abs(f.y + 36 - ball.y) < 36;
      if (close && f.state !== "down") {
        ball.spent = true;
        hurtFromBall(f, Math.sign(ball.vx) || 1, 11, 7, 2.2, ball.z);
      }
    });
  }
}

function pickupBall() {
  if (!ball || !ball.grounded || ball.holder || intro > 0) return;
  fighters.forEach((f) => {
    if (ball.holder || f.holding || f.hp <= 0) return;
    if (!controllable(f) || f.state === "block") return;
    if (Math.abs(f.x - ball.x) < 28 && Math.abs(f.z - ball.z) < 20) {
      ball.holder = f;
      f.holding = true;
      beep(640, 0.05, "triangle", 0.04);
    }
  });
}

function throwBall(f) {
  if (!ball || ball.holder !== f) {
    f.holding = false;
    return;
  }
  ball.holder = null;
  f.holding = false;
  ball.x = f.x + f.facing * 28;
  ball.z = f.z;
  ball.y = 40 + f.y;
  ball.vx = f.facing * 8.2;
  ball.vy = 3.6;
  ball.grounded = false;
  ball.spent = false;
  setState(f, "jab");
  beep(200, 0.07, "sawtooth", 0.04);
}

function dropBall(f) {
  if (!ball || ball.holder !== f) return;
  ball.holder = null;
  f.holding = false;
  ball.y = 30 + f.y;
  ball.vx = f.vx;
  ball.vy = 1;
  ball.grounded = false;
  ball.spent = true;
}

function spawnBurst(x, y, color, n) {
  for (let i = 0; i < n; i += 1) {
    particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 4,
      vy: -Math.random() * 3,
      life: 18 + Math.random() * 10,
      color,
      size: 2 + Math.random() * 3,
    });
  }
}

function updateParticles() {
  particles.forEach((p) => {
    p.life -= 1;
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.08;
  });
  particles = particles.filter((p) => p.life > 0);
  floaters.forEach((f) => {
    f.life -= 1;
    f.y += f.vy;
  });
  floaters = floaters.filter((f) => f.life > 0);
}

function checkRound() {
  if (phase !== "fight" || intro > 0) return;
  if (fighters.every((f) => f.hp > 0)) return;
  if (fighters.some((f) => f.hp <= 0 && f.state !== "down")) return;
  phase = "ko";
  koTimer = 110;
  const p1Dead = fighters[0].hp <= 0;
  const p2Dead = fighters[1].hp <= 0;
  if (p1Dead && p2Dead) winner = -1;
  else if (p1Dead) {
    winner = 1;
    scores[1] += 1;
  } else {
    winner = 0;
    scores[0] += 1;
  }
  beep(220, 0.18, "triangle", 0.06);
}

function update() {
  if (paused || phase === "title" || phase === "match") return;
  if (hitstop > 0) {
    hitstop -= 1;
    return;
  }
  if (intro > 0) intro -= 1;
  if (fighters[1].ai) think(fighters[1], fighters[0]);
  const pads = [readPad(P1_KEYS), fighters[1].ai ? fighters[1].desire : readPad(P2_KEYS)];
  updateFighter(fighters[0], fighters[1], pads[0]);
  updateFighter(fighters[1], fighters[0], pads[1]);
  separate();
  updateBall();
  pickupBall();
  fighters.forEach((f) => {
    f.displayHp += (f.hp - f.displayHp) * 0.12;
  });
  updateParticles();
  if (shake > 0) shake *= 0.86;
  checkRound();
  if (phase === "ko") {
    koTimer -= 1;
    if (koTimer <= 0) {
      if (scores[0] >= 2 || scores[1] >= 2) phase = "match";
      else beginRound();
    }
  }
}

function draw() {
  buttons.length = 0;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  if (shake > 0.4) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }
  if (phase !== "title") drawStage();
  if (phase !== "title") {
    const sprites = [
      { z: fighters[0].z, draw: () => drawFighter(fighters[0]) },
      { z: fighters[1].z, draw: () => drawFighter(fighters[1]) },
    ];
    if (ball) {
      sprites.push({
        z: ball.holder ? ball.holder.z + 0.1 : ball.z,
        draw: () => drawBall(),
      });
    }
    sprites.sort((a, b) => a.z - b.z);
    sprites.forEach((sprite) => sprite.draw());
    drawHud();
    drawFloaters();
    if (phase === "fight" && intro > 0 && !paused) drawBanner(intro > 28 ? "準備" : "開打！");
    if (phase === "ko" && !paused) drawBanner(winner < 0 ? "同時倒下" : fighters[winner].name + " 得分");
    if (phase === "match") drawMatchEnd();
    if (paused) drawPause();
  } else {
    drawTitle();
  }
  ctx.restore();
}

function drawStage() {
  const sky = ctx.createLinearGradient(0, 0, 0, 300);
  sky.addColorStop(0, "#79c8f3");
  sky.addColorStop(1, "#dff4ff");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, 300);

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  drawCloud(120, 70, 1);
  drawCloud(420, 48, 0.8);
  drawCloud(760, 86, 1.1);

  ctx.fillStyle = "#f7f1e4";
  ctx.fillRect(70, 168, 210, 132);
  ctx.fillStyle = "#e07a5f";
  ctx.beginPath();
  ctx.moveTo(60, 168);
  ctx.lineTo(175, 112);
  ctx.lineTo(290, 168);
  ctx.fill();
  ctx.fillStyle = "#9fd0ea";
  for (let i = 0; i < 3; i += 1) ctx.fillRect(96 + i * 52, 196, 28, 34);
  ctx.fillStyle = "#c9843a";
  ctx.fillRect(158, 246, 34, 54);

  ctx.fillStyle = "#3f7d46";
  ctx.beginPath();
  ctx.arc(820, 214, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#6b4a2d";
  ctx.fillRect(812, 214, 16, 86);

  const yard = ctx.createLinearGradient(0, 300, 0, VIEW_H);
  yard.addColorStop(0, "#8dca63");
  yard.addColorStop(1, "#5f9a45");
  ctx.fillStyle = yard;
  ctx.fillRect(0, 300, VIEW_W, 240);

  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 3;
  ctx.strokeRect(120, 336, 720, 130);
  ctx.beginPath();
  ctx.moveTo(480, 336);
  ctx.lineTo(480, 466);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(480, 400, 36, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#d7b15e";
  ctx.fillRect(0, 292, VIEW_W, 14);
  ctx.fillStyle = "#efe3c2";
  for (let x = 0; x < VIEW_W; x += 28) ctx.fillRect(x, 294, 14, 8);
}

function drawCloud(x, y, s) {
  ctx.beginPath();
  ctx.arc(x, y, 18 * s, 0, Math.PI * 2);
  ctx.arc(x + 22 * s, y + 4, 14 * s, 0, Math.PI * 2);
  ctx.arc(x - 20 * s, y + 6, 12 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawBall() {
  if (!ball) return;
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.z + 4, Math.max(8, 16 - ball.y * 0.03), 6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!ball.grounded) {
    ctx.strokeStyle = "rgba(80,50,20,0.35)";
    ctx.beginPath();
    ctx.arc(ball.x, ball.z, 10, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.translate(ball.x, ball.z - ball.y);
  ctx.fillStyle = "#f2f2f4";
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#d24a3a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0.4, 2.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 12, 2.8, 5);
  ctx.stroke();
  ctx.restore();
}

function drawFighter(f) {
  const s = f.style;
  const u = 3;
  const walk = f.state === "walk" ? Math.sin(f.frame * 0.38) : 0;
  const motion = attackEnvelope(f);
  const punching = f.state === "jab" || f.state === "cross";
  const kicking = f.state === "kick" || f.state === "air" || f.state === "heavy";
  const guard = f.state === "block";
  const hurt = f.state === "hit" || f.state === "launch";
  const jumping = f.state === "jump" || f.state === "air";
  const bob = f.state === "walk" ? Math.sin(f.frame * 0.38) * 1.1 : jumping ? -1.2 : 0;
  const armW = s.slim ? 3 : 4;
  const punchPower = f.state === "cross" ? 1 : 0.84;
  const kickPower = f.state === "heavy" ? 1 : f.state === "air" ? 0.9 : 0.82;
  const lean = punching
    ? motion.strike * -0.08 * punchPower + motion.wind * 0.05
    : kicking
      ? motion.strike * 0.07 * kickPower
      : 0;

  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(f.x, f.z + 2, Math.max(10, 18 - f.y * 0.04), 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(f.x, f.z - f.y + bob);
  if (f.state === "down") ctx.rotate(f.facing * -1.15);
  ctx.scale(f.facing, 1);
  ctx.rotate(lean);
  ctx.imageSmoothingEnabled = false;

  const px = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x * u, y * u, w * u, h * u);
  };

  const drawArm = (sx, sy, upperAng, lowerAng, skin, sleeve) => {
    const upper = 6.2;
    const lower = 6.2;
    ctx.save();
    ctx.translate(sx * u, sy * u);
    ctx.rotate(upperAng);
    ctx.fillStyle = sleeve;
    ctx.fillRect((-armW * u) / 2, -1.4 * u, armW * u, 4.2 * u);
    ctx.fillStyle = skin;
    ctx.fillRect((-armW * u) / 2, 2.4 * u, armW * u, (upper - 2.4) * u);
    ctx.translate(0, upper * u);
    ctx.rotate(lowerAng);
    ctx.fillStyle = skin;
    ctx.fillRect((-armW * u) / 2, -1.3 * u, armW * u, (lower + 1.3) * u);
    ctx.restore();
  };

  const drawLeg = (hx, hy, thighAng, shinAng, pants, shoe) => {
    const thigh = 6.2;
    const shin = 6.2;
    ctx.save();
    ctx.translate(hx * u, hy * u);
    ctx.rotate(thighAng);
    ctx.fillStyle = pants;
    ctx.fillRect(-2 * u, -1.4 * u, 4 * u, (thigh + 1.4) * u);
    ctx.translate(0, thigh * u);
    ctx.rotate(shinAng);
    ctx.fillStyle = pants;
    ctx.fillRect(-2 * u, -1.3 * u, 4 * u, (shin - 0.7) * u);
    ctx.fillStyle = shoe;
    ctx.fillRect(-2 * u, (shin - 2) * u, 4 * u, 2 * u);
    ctx.restore();
  };

  let frontUpper = -walk * 0.38;
  let frontLower = Math.max(0, walk) * 0.18;
  let backUpper = walk * 0.38;
  let backLower = Math.max(0, -walk) * 0.18;
  let frontThigh = walk * 0.42;
  let frontShin = Math.max(0, -walk) * 0.28;
  let backThigh = -walk * 0.42;
  let backShin = Math.max(0, walk) * 0.28;

  if (jumping && !kicking) {
    frontUpper = -0.32;
    backUpper = 0.26;
    frontLower = 0.18;
    backLower = 0.12;
    frontThigh = -0.18;
    backThigh = 0.16;
    frontShin = 0.22;
    backShin = 0.12;
  }
  if (guard) {
    frontUpper = -2.98;
    frontLower = 0.95;
    backUpper = -2.78;
    backLower = 1.08;
    if (f.guardStyle === "legs") {
      frontThigh = -1.38;
      frontShin = 0.78;
      backThigh = 0.14;
      backShin = 0.1;
    } else {
      frontThigh = 0.08;
      backThigh = -0.06;
    }
  }
  if (hurt) {
    frontUpper = 0.4;
    backUpper = 0.32;
    frontLower = 0.35;
    backLower = 0.28;
    frontThigh = 0.18;
    backThigh = -0.1;
    frontShin = 0.2;
    backShin = 0.12;
  }
  if (punching) {
    frontUpper = lerp(frontUpper, 0.55 * punchPower, motion.wind);
    frontUpper = lerp(frontUpper, -1.18 * punchPower, motion.strike);
    frontLower = lerp(frontLower, 0.7, motion.wind);
    frontLower = lerp(frontLower, -0.08, motion.strike);
    backUpper = lerp(backUpper, 0.35, motion.wind + motion.strike * 0.45);
    backLower = lerp(backLower, 0.22, motion.strike);
    frontThigh = lerp(frontThigh, -0.1, motion.strike);
    backThigh = lerp(backThigh, 0.16, motion.strike);
  } else if (kicking) {
    frontThigh = lerp(frontThigh, 0.42 * kickPower, motion.wind);
    frontThigh = lerp(frontThigh, -1.12 * kickPower, motion.strike);
    frontShin = lerp(frontShin, 0.95, motion.wind);
    frontShin = lerp(frontShin, -0.06, motion.strike);
    backThigh = lerp(backThigh, 0.22, motion.strike);
    backShin = lerp(backShin, 0.18, motion.strike);
    frontUpper = lerp(frontUpper, 0.28, motion.strike);
    backUpper = lerp(backUpper, -0.48, motion.strike);
    backLower = lerp(backLower, 0.2, motion.strike);
  }

  drawLeg(-2, -12, backThigh, backShin, s.pantsDark, s.shoe);
  if (!guard) drawArm(-3, -23, backUpper, backLower, s.skinShadow, s.shirtDark);

  px(-4, -24, 8, 12, s.shirt);
  px(-4, -24, 8, 2, s.shirtDark);
  px(-4, -22, 1, 10, s.shirtDark);
  px(-4.2, -24.2, 2.6, 3, s.shirtDark);
  px(-3.2, -13, 2.6, 2.4, s.pantsDark);

  drawLeg(2, -12, frontThigh, frontShin, s.pants, s.shoe);
  if (!guard) drawArm(3, -23, frontUpper, frontLower, s.skin, s.shirt);
  px(1.6, -24.2, 2.6, 3, s.shirt);
  px(0.6, -13, 2.6, 2.4, s.pants);

  px(-10, -40, 20, 16, s.skinShadow);
  px(-8, -40, 16, 16, s.skin);
  px(-8, -40, 16, 6, s.hair);
  px(-8, -34, 2, 8, s.hair);
  px(6, -38, 2, 6, s.hairDark);
  px(-6, -36, 6, 4, s.hair);
  px(2, -36, 4, 2, s.hairDark);
  px(-10, -34, 2, 6, s.skinShadow);

  if (hurt) {
    px(-4, -30, 4, 4, "#7a3030");
    px(2, -30, 4, 4, "#7a3030");
  } else {
    px(-4, -30, 4, 4, "#fff8ee");
    px(2, -30, 4, 4, "#fff8ee");
    px(-2, -30, 2, 4, s.eye);
    px(4, -30, 2, 4, s.eye);
  }
  px(0, -24, 4, 2, s.skinShadow);

  if (guard) {
    drawArm(-3, -24, backUpper, backLower, s.skinShadow, s.shirtDark);
    drawArm(3, -24, frontUpper, frontLower, s.skin, s.shirt);
  }

  if (f.flash > 0 || hurt) {
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fillRect(-11 * u, -41 * u, 22 * u, 44 * u);
  }
  ctx.restore();
}

function roundRect(context, x, y, w, h, r) {
  context.beginPath();
  context.roundRect(x, y, w, h, r);
}

function drawHud() {
  drawBar(24, 22, fighters[0], "left");
  drawBar(VIEW_W - 24 - 280, 22, fighters[1], "right");
  ctx.fillStyle = "#1d2430";
  ctx.font = "700 18px Microsoft JhengHei, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(scores[0] + "  :  " + scores[1], 480, 36);
  ctx.font = "14px Microsoft JhengHei, sans-serif";
  ctx.fillStyle = "rgba(29,36,48,0.8)";
  const hint = mode === "cpu" ? "先得兩分　難度 " + currentDiff().label : "先得兩分";
  ctx.fillText(hint, 480, 56);
}

function drawBar(x, y, f, side) {
  ctx.fillStyle = "rgba(255,255,255,0.78)";
  roundRect(ctx, x, y, 280, 28, 8);
  ctx.fill();
  const ratio = clamp(f.hp / f.style.maxHp, 0, 1);
  const trail = clamp(f.displayHp / f.style.maxHp, 0, 1);
  ctx.fillStyle = "#efb4a8";
  ctx.fillRect(x + 8, y + 8, 264 * trail, 12);
  ctx.fillStyle = ratio > 0.35 ? "#45b36b" : "#e15b4c";
  ctx.fillRect(x + 8, y + 8, 264 * ratio, 12);
  ctx.fillStyle = "#1d2430";
  ctx.font = "700 14px Microsoft JhengHei, sans-serif";
  ctx.textAlign = side;
  ctx.fillText(f.name, side === "left" ? x : x + 280, y + 46);
}

function drawFloaters() {
  floaters.forEach((f) => {
    ctx.globalAlpha = clamp(f.life / 20, 0, 1);
    ctx.fillStyle = f.color;
    ctx.font = "700 18px Microsoft JhengHei, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  });
  particles.forEach((p) => {
    ctx.globalAlpha = clamp(p.life / 12, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
    ctx.globalAlpha = 1;
  });
}

function drawBanner(text) {
  ctx.fillStyle = "rgba(20, 24, 32, 0.45)";
  ctx.fillRect(300, 188, 360, 78);
  ctx.fillStyle = "#fffaf0";
  ctx.font = "700 42px Microsoft JhengHei, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(text, 480, 240);
}

function drawTitle() {
  drawStage();
  ctx.fillStyle = "rgba(18, 24, 32, 0.48)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.fillStyle = "#fffaf0";
  ctx.textAlign = "center";
  ctx.font = "700 46px Microsoft JhengHei, sans-serif";
  ctx.fillText("操場亂鬥", 480, 54);
  ctx.font = "16px Microsoft JhengHei, sans-serif";
  ctx.fillStyle = "#f3e2c2";
  ctx.fillText("左右走位、跳踢、連打，把對手打下操場", 480, 80);

  ctx.fillStyle = "#fffaf0";
  ctx.font = "15px Microsoft JhengHei, sans-serif";
  ctx.fillText("難度", 480, 108);
  drawButton(250, 118, 140, 42, "易", "diff-easy", pointer, difficulty === "easy");
  drawButton(410, 118, 140, 42, "中", "diff-medium", pointer, difficulty === "medium");
  drawButton(570, 118, 140, 42, "難", "diff-hard", pointer, difficulty === "hard");

  if (isTouchPlay()) {
    drawButton(330, 172, 300, 48, "單人對電腦", "cpu", pointer);
  } else {
    drawButton(150, 172, 310, 48, "單人對電腦", "cpu", pointer);
    drawButton(500, 172, 310, 48, "雙人同鍵盤", "p2", pointer);
  }

  drawHelpPanel(70, 236, 820, 278);
}

function drawHelpPanel(x, y, w, h) {
  ctx.fillStyle = "rgba(255, 246, 234, 0.94)";
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();

  ctx.fillStyle = "#243044";
  ctx.textAlign = "center";
  ctx.font = "700 20px Microsoft JhengHei, sans-serif";
  ctx.fillText("操作說明", x + w / 2, y + 32);

  ctx.strokeStyle = "rgba(36, 48, 68, 0.16)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 24, y + 46);
  ctx.lineTo(x + w - 24, y + 46);
  ctx.stroke();

  if (isTouchPlay()) {
    drawControlColumn(x + 36, y + 66, "手機單人操作", [
      ["移動", "左圓盤滑動"],
      ["攻擊", "攻"],
      ["跳躍", "跳"],
      ["防禦", "防"],
    ]);
    drawControlColumn(x + w / 2 + 16, y + 66, "提示", [
      ["擋拳", "防"],
      ["擋踢", "下 + 防"],
      ["重踢", "下 + 攻"],
      ["暫停", "右上暫停"],
    ]);
  } else {
    drawControlColumn(x + 36, y + 66, "阿勛（麥塊橘衣）", [
      ["移動", "2 Q W E"],
      ["攻擊", "C"],
      ["跳躍", "X"],
      ["防禦", "Z"],
    ]);
    drawControlColumn(x + w / 2 + 16, y + 66, "小柏澄（麥塊青衣）", [
      ["移動", "方向鍵"],
      ["攻擊", "I"],
      ["跳躍", "O"],
      ["防禦", "P"],
    ]);
  }

  ctx.strokeStyle = "rgba(36, 48, 68, 0.16)";
  ctx.beginPath();
  ctx.moveTo(x + 24, y + 188);
  ctx.lineTo(x + w - 24, y + 188);
  ctx.stroke();

  ctx.fillStyle = "#243044";
  ctx.textAlign = "left";
  ctx.font = "15px Microsoft JhengHei, sans-serif";
  ctx.fillText("連按攻擊：直拳 → 重拳 → 踢飛　　下 + 攻擊：重踢　　跳踢可破防", x + 36, y + 216);
  ctx.fillText("防禦舉手擋拳，下 + 防禦舉腳擋踢。身體會自動面向對手。", x + 36, y + 240);
  ctx.fillText("手機：左邊滑動移動，右邊攻／跳／防。橫向較好操作。", x + 36, y + 264);
}

function drawControlColumn(x, y, title, rows) {
  ctx.textAlign = "left";
  ctx.fillStyle = "#243044";
  ctx.font = "700 16px Microsoft JhengHei, sans-serif";
  ctx.fillText(title, x, y);
  rows.forEach((row, i) => {
    const ry = y + 26 + i * 24;
    ctx.fillStyle = "#6b7384";
    ctx.font = "14px Microsoft JhengHei, sans-serif";
    ctx.fillText(row[0], x, ry);
    drawKeys(x + 52, ry - 14, row[1]);
  });
}

function drawKeys(x, y, text) {
  let cx = x;
  text.split(" ").forEach((part) => {
    const w = Math.max(26, 14 + part.length * 9);
    ctx.fillStyle = "#243044";
    roundRect(ctx, cx, y, w, 20, 5);
    ctx.fill();
    ctx.fillStyle = "#fffaf0";
    ctx.font = "700 12px Microsoft JhengHei, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(part, cx + w / 2, y + 15);
    ctx.textAlign = "left";
    cx += w + 6;
  });
}

function drawPause() {
  ctx.fillStyle = "rgba(18, 24, 32, 0.55)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = "#fffaf0";
  ctx.textAlign = "center";
  ctx.font = "700 52px Microsoft JhengHei, sans-serif";
  ctx.fillText("暫停", 480, 210);
  ctx.font = "20px Microsoft JhengHei, sans-serif";
  ctx.fillStyle = "#f3e2c2";
  ctx.fillText("點按鈕或按空白鍵繼續", 480, 252);
  drawButton(330, 286, 300, 52, "繼續", "resume", pointer);
  drawButton(330, 354, 300, 52, "回標題", "title", pointer);
}

function drawMatchEnd() {
  ctx.fillStyle = "rgba(18, 24, 32, 0.5)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const name = scores[0] >= 2 ? fighters[0].name : fighters[1].name;
  ctx.fillStyle = "#fffaf0";
  ctx.textAlign = "center";
  ctx.font = "700 48px Microsoft JhengHei, sans-serif";
  ctx.fillText(name + " 贏了", 480, 230);
  drawButton(330, 280, 300, 52, "再來一場", "rematch", pointer);
  drawButton(330, 348, 300, 52, "回標題", "title", pointer);
}

function drawButton(x, y, w, h, label, id, mouse, selected) {
  const hot = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  buttons.push({ x, y, w, h, id });
  ctx.fillStyle = selected ? "#ffb15a" : hot ? "#ffe3c0" : "#fff6ea";
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  if (selected) {
    ctx.strokeStyle = "#d9782c";
    ctx.lineWidth = 3;
    roundRect(ctx, x, y, w, h, 12);
    ctx.stroke();
  }
  ctx.fillStyle = "#243044";
  ctx.font = "700 " + (h >= 52 ? 22 : 20) + "px Microsoft JhengHei, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x + w / 2, y + h * 0.64);
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW_W,
    y: ((event.clientY - rect.top) / rect.height) * VIEW_H,
  };
}

function pressButton(id) {
  if (id === "p2" && isTouchPlay()) return;
  if (id === "cpu" || id === "p2") startMatch(id);
  else if (id === "rematch") startMatch(mode);
  else if (id === "resume") paused = false;
  else if (id === "title") {
    paused = false;
    phase = "title";
    clearTouchKeys();
  } else if (id === "diff-easy") difficulty = "easy";
  else if (id === "diff-medium") difficulty = "medium";
  else if (id === "diff-hard") difficulty = "hard";
}

window.addEventListener("keydown", (event) => {
  noteKeyboard(event);
  keys.add(event.code);
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
    event.preventDefault();
  }
  if (event.code === "Space" && !event.repeat && (phase === "fight" || phase === "ko")) {
    paused = !paused;
    return;
  }
  if (phase === "title") {
    if (event.code === "Digit1" || event.code === "Numpad1") startMatch("cpu");
    if (!isTouchPlay() && (event.code === "Digit3" || event.code === "Numpad3")) startMatch("p2");
    if (event.code === "ArrowLeft") cycleDifficulty(-1);
    if (event.code === "ArrowRight") cycleDifficulty(1);
  } else if (phase === "match") {
    if (event.code === "Enter") startMatch(mode);
    if (event.code === "Escape") {
      paused = false;
      phase = "title";
    }
  } else if (event.code === "Escape") {
    paused = false;
    phase = "title";
  }
});

function cycleDifficulty(step) {
  const order = ["easy", "medium", "hard"];
  const next = (order.indexOf(difficulty) + step + order.length) % order.length;
  difficulty = order[next];
}

window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});

canvas.addEventListener("mousemove", (event) => {
  pointer = canvasPoint(event);
});

canvas.addEventListener("mouseleave", () => {
  pointer = { x: -1, y: -1 };
});

canvas.addEventListener("pointerdown", (event) => {
  pointer = canvasPoint(event);
  const hit = buttons.find((b) => pointer.x >= b.x && pointer.x <= b.x + b.w && pointer.y >= b.y && pointer.y <= b.y + b.h);
  if (hit) {
    event.preventDefault();
    pressButton(hit.id);
  }
});

const touchPad = {
  left: false,
  right: false,
  up: false,
  down: false,
  atk: false,
  jump: false,
  blk: false,
};

const TOUCH_ACTIONS = {
  KeyQ: "left",
  KeyE: "right",
  Digit2: "up",
  KeyW: "down",
  KeyC: "atk",
  KeyX: "jump",
  KeyZ: "blk",
};

let keyboardSeen = false;

function mediaMatches(query) {
  try {
    return window.matchMedia(query).matches;
  } catch (err) {
    return false;
  }
}

function isPhone() {
  const ua = navigator.userAgent || "";
  if (/Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini|Mobile|SamsungBrowser/i.test(ua)) {
    return true;
  }
  try {
    if (navigator.userAgentData && navigator.userAgentData.mobile) return true;
  } catch (err) { /* ignore */ }
  const shortScreen = Math.min(screen.width || 9999, screen.height || 9999);
  if (shortScreen <= 640) return true;
  if (mediaMatches("(max-device-width: 640px), (max-device-height: 640px)")) return true;
  return false;
}

function isTypingKey(event) {
  const code = event.code || "";
  if (!code || code === "Unidentified") return false;
  if (code.startsWith("Volume") || code.startsWith("Media") || code === "Power") return false;
  return /^(Key|Digit|Arrow|Numpad|Space|Enter|Shift|Control|Alt)/.test(code);
}

function noteKeyboard(event) {
  if (!isTypingKey(event)) return;
  keyboardSeen = true;
}

function hasKeyboard() {
  return keyboardSeen || !isPhone();
}

function isTouchPlay() {
  return !hasKeyboard();
}

function setDirKeys(left, right, up, down) {
  touchPad.left = left;
  touchPad.right = right;
  touchPad.up = up;
  touchPad.down = down;
}

function clearTouchKeys() {
  touchPad.left = false;
  touchPad.right = false;
  touchPad.up = false;
  touchPad.down = false;
  touchPad.atk = false;
  touchPad.jump = false;
  touchPad.blk = false;
  document.querySelectorAll(".touch-btn.held").forEach((btn) => btn.classList.remove("held"));
  const knob = document.getElementById("stick-knob");
  if (knob) knob.style.transform = "translate(0px, 0px)";
}

let touchUiShown = false;

function syncTouchUi() {
  const show = isTouchPlay() && (phase === "fight" || phase === "ko");
  document.body.classList.toggle("touch-play", show);
  if (touchUiShown && !show) clearTouchKeys();
  touchUiShown = show;
}

function bindStick() {
  const stick = document.getElementById("stick");
  const knob = document.getElementById("stick-knob");
  if (!stick || !knob) return;
  let pid = null;

  const apply = (clientX, clientY) => {
    const rect = stick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const max = rect.width * 0.33;
    const len = Math.hypot(dx, dy) || 1;
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    knob.style.transform = "translate(" + dx + "px, " + dy + "px)";
    const dead = max * 0.22;
    setDirKeys(dx < -dead, dx > dead, dy < -dead, dy > dead);
  };

  const end = () => {
    pid = null;
    knob.style.transform = "translate(0px, 0px)";
    setDirKeys(false, false, false, false);
  };

  const start = (event) => {
    event.preventDefault();
    pid = event.pointerId != null ? event.pointerId : 1;
    if (event.pointerId != null && stick.setPointerCapture) {
      try { stick.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    }
    const t = event.touches ? event.touches[0] : event;
    apply(t.clientX, t.clientY);
  };
  const move = (event) => {
    const t = event.touches ? event.touches[0] : event;
    if (!t || (event.pointerId != null && pid !== event.pointerId && event.touches == null)) return;
    event.preventDefault();
    apply(t.clientX, t.clientY);
  };
  stick.addEventListener("pointerdown", start);
  stick.addEventListener("pointermove", move);
  stick.addEventListener("pointerup", end);
  stick.addEventListener("pointercancel", end);
  stick.addEventListener("touchstart", start, { passive: false });
  stick.addEventListener("touchmove", move, { passive: false });
  stick.addEventListener("touchend", end);
  stick.addEventListener("touchcancel", end);
}

function bindHold(el, onDown, onUp) {
  let holding = false;
  const down = (event) => {
    event.preventDefault();
    if (holding) return;
    holding = true;
    if (event.pointerId != null && el.setPointerCapture) {
      try { el.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    }
    onDown(event);
  };
  const up = (event) => {
    if (!holding) return;
    holding = false;
    onUp(event);
  };
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("touchstart", down, { passive: false });
  el.addEventListener("touchend", up);
  el.addEventListener("touchcancel", up);
}

function bindTouchControls() {
  bindStick();
  document.querySelectorAll("[data-code]").forEach((btn) => {
    const action = TOUCH_ACTIONS[btn.dataset.code];
    bindHold(btn, () => {
      if (action) touchPad[action] = true;
      btn.classList.add("held");
    }, () => {
      if (action) touchPad[action] = false;
      btn.classList.remove("held");
    });
  });
  const pauseBtn = document.getElementById("touch-pause");
  if (pauseBtn) {
    bindHold(pauseBtn, () => {
      if (phase === "fight" || phase === "ko") paused = !paused;
    }, () => {});
    pauseBtn.addEventListener("click", (event) => event.preventDefault());
  }
}

window.addEventListener("touchmove", (event) => {
  if (document.body.classList.contains("touch-play")) event.preventDefault();
}, { passive: false });

bindTouchControls();

function loop(ts) {
  if (!lastTs) lastTs = ts;
  acc += Math.min(40, ts - lastTs);
  lastTs = ts;
  while (acc >= 1000 / 60) {
    update();
    acc -= 1000 / 60;
  }
  draw();
  syncTouchUi();
  requestAnimationFrame(loop);
}

draw();
requestAnimationFrame(loop);
