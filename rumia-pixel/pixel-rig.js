import { expressions, scenes, nightScenes } from './night.js';

// Sprite coordinates use the original 288px drawings. Local (128,256) is the floor pivot.
const tau = Math.PI * 2;
const effects = new Set(['nightfall', 'fireflies', 'moonring']);
const mobile = new Set(['walk', 'run', 'dance', 'air', 'swimming', 'flying', 'climb', 'mantle']);

// Center and chin height on each original portrait.
const headAnchors = {
  neutral: [144, 129], happy: [147, 121], wink: [138, 134], curious: [111, 135],
  scared: [145, 135], confused: [146, 128], excited: [140, 135], thinking: [139, 126],
  shy: [138, 130], sad: [145, 137], sleepy: [141, 127], determined: [138, 130],
  smug: [140, 123], surprised: [147, 131], angry: [142, 134], love: [139, 129],
};

export function createPixelRig(doc, images) {
  const layer = doc.createElementNS('http://www.w3.org/2000/svg', 'foreignObject');
  for (const [name, n] of Object.entries({ x: -32, y: -32, width: 320, height: 320 })) layer.setAttribute(name, n);
  const canvas = doc.createElement('canvas');
  canvas.width = canvas.height = 320;
  canvas.style.imageRendering = 'pixelated';
  layer.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const night = nightScenes(doc, ctx, images);
  const halo = ctx.createRadialGradient(128, 133, 68, 128, 133, 151);
  halo.addColorStop(0, '#18112e');
  halo.addColorStop(.78, '#291c43ed');
  halo.addColorStop(1, '#56377300');
  let lastPose, lastTime = 0, pace = 0, phase = 0, sprint = 0;

  function limb(x, y, x2, y2, width, fill) {
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = width + 6;
    ctx.strokeStyle = '#342438';
    ctx.stroke();
    ctx.lineWidth = width;
    ctx.strokeStyle = fill;
    ctx.stroke();
  }

  function leg(side, x, bottom, angle, hipY) {
    limb(128 + side * 12, hipY, x, bottom - 12, 14, '#f4eeff');
    ctx.save();
    ctx.translate(x, bottom - 12);
    ctx.rotate(angle);
    ctx.drawImage(images.neutral, side < 0 ? 117 : 144, 240, 27, 33, -13, -21, 27, 33);
    ctx.restore();
  }

  function arms(left, right, nearOnly = false) {
    for (const side of nearOnly ? [-1] : [-1, 1]) {
      const pivot = side < 0 ? 120 : 168;
      const start = side < 0 ? 33 : 165;
      ctx.save();
      ctx.translate(pivot, 142);
      ctx.rotate(side < 0 ? left : right);
      ctx.drawImage(images.neutral, start, 129, 90, 30, start - pivot, -13, 90, 30);
      ctx.restore();
    }
  }

  function face(blink, talk, look) {
    if (blink) {
      ctx.save();
      ctx.globalAlpha = blink / 3;
      for (const x of [111, 153]) ctx.drawImage(images.happy, x, 78, 24, 21, x, 87, 24, 21);
      ctx.restore();
    } else if (look) {
      ctx.fillStyle = '#fff9de';
      for (const x of [120, 160]) ctx.fillRect(x + look, 94, 3, 3);
    }
    if (talk) ctx.drawImage(images.happy, 134, 101, 27, 21, 133, 112, 22, 11 + talk * 3);
  }

  function grip(f, key) {
    // Frame x=156 on both sides after the host's mirror transform.
    const push = f.climbPush || 0, reach = f.climbGrab || 0;
    const slip = Math.min(1, (f.strain || 0) * 3);
    leg(-1, 125 - slip * 19, 252 - push * 10, -.45, 198);
    leg(1, 149 - slip * 13, 243 - push * 15, -.62, 196);
    // Only the torso leans toward the frame. Keep the head at its original aspect ratio.
    ctx.save();
    ctx.translate(115 - slip * 8, 206 - 3 * push);
    ctx.transform(.86, 0, -.105, .96, 0, 0);
    ctx.drawImage(images.neutral, 116, 129, 56, 42, -28, -91, 56, 42);
    ctx.drawImage(images.neutral, 0, 171, 288, 57, -144, -49, 288, 57);
    ctx.restore();

    const smiling = key === 'happy' && f.strain <= .16;
    const head = f.strain > .16 ? 'scared' : smiling ? 'neutral' : key;
    const [center, chin] = headAnchors[head] ?? [144, 129];
    ctx.save();
    ctx.translate(Math.round(125 - slip * 7) - center, Math.round(121 - push * 3) - chin);
    // Round off the hair tips without picking up hands beside the cheeks.
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(288, 0);
    ctx.lineTo(288, chin - 26);
    ctx.lineTo(center + 70, chin - 26);
    ctx.lineTo(center + 57, chin - 8);
    ctx.lineTo(center + 31, chin - 5);
    ctx.lineTo(center + 17, chin);
    ctx.lineTo(center - 17, chin);
    ctx.lineTo(center - 33, chin - 5);
    ctx.lineTo(center - (head === 'wink' ? 38 : 54), chin - 9);
    ctx.lineTo(center - (head === 'wink' ? 48 : 68), chin - 26);
    ctx.lineTo(0, chin - 26);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(images[head], 0, 0, 288, chin, 0, 0, 288, chin);
    if (head === 'neutral') face(smiling ? 3 : Math.round(f.blink * 3), Math.round(f.talk * 2), Math.round(f.look[0] * .5));
    ctx.restore();
    for (const [x, y, end] of [[134, 150, 159], [112, 140, 141 - 22 * reach]]) {
      limb(x, y, 149, end, 16, '#efeafa');
      limb(151, end, 157, end - 1, 10, '#ffcebb');
    }
  }

  function magic(kind, k, behind) {
    ctx.save();
    const fade = Math.min(1, k * 6, (1 - k) * 6);
    if (kind === 'nightfall' && behind) {
      ctx.globalAlpha = fade;
      ctx.fillStyle = halo;
      ctx.fillRect(-28, -22, 312, 312);
    }
    const count = kind === 'moonring' ? 6 : 18;
    for (let i = 0; i < count; i++) {
      const a = tau * (i / count + k * 1.5);
      if ((Math.sin(a) < 0) !== behind) continue;
      const rise = (k * 1.2 + i * .618) % 1;
      const firefly = kind === 'fireflies';
      const x = firefly ? 12 + i * 79 % 240 + 15 * Math.sin(a) : 128 + 123 * Math.cos(a);
      const y = firefly ? 261 - 262 * rise : 134 + Math.sin(a) * (kind === 'nightfall' ? 119 : 54) - 39 * Math.sin(tau * k);
      ctx.globalAlpha = fade * (firefly ? Math.sin(Math.PI * rise) : behind ? .72 : 1);
      ctx.fillStyle = '#ffdc83';
      if (kind === 'moonring') {
        ctx.beginPath();
        ctx.arc(x, y, 11, -.5 * Math.PI, Math.PI * .5, true);
        ctx.quadraticCurveTo(x - 10, y, x, y - 11);
        ctx.fill();
      } else {
        ctx.fillRect(x - 2, y - 5, 4, 10);
        ctx.fillRect(x - 5, y - 2, 10, 4);
        ctx.fillStyle = '#fffae5';
        ctx.fillRect(x - 2, y - 2, 4, 4);
      }
    }
    ctx.restore();
  }

  function draw(key, f) {
    const dt = Math.max(0, Math.min(.25, f.t - lastTime));
    lastTime = f.t;
    const run = f.mode === 'run', walk = run || f.mode === 'walk';
    const flying = f.mode === 'flying', swimming = f.mode === 'swimming';
    const dance = f.mode === 'dance';
    const gesture = f.gesture?.kind, wave = gesture === 'wave';
    const scene = scenes.has(gesture) && f.mode === 'idle';
    const accent = Object.hasOwn(expressions, f.face);
    const magicOn = effects.has(gesture);
    const target = walk ? Math.min(1, f.speed / (run ? 180 : 55)) : 0;
    pace += (target - pace) * (1 - Math.exp(-22 * dt));
    // Blend into a low glide on a dash. Keep the arms level through the
    // stride cycle, and let the feet settle before returning to rest.
    sprint += ((run ? Math.min(1, f.speed / 145) : 0) - sprint) * (1 - Math.exp(-12 * dt));
    const glide = run || walk || f.mode === 'idle' ? sprint : 0;
    if (walk || dance) phase = f.phase;
    const stepping = walk || (f.mode === 'idle' && (pace > .025 || glide > .025));
    if (wave || flying || swimming || dance || gesture === 'nightfall') key = 'neutral';
    const sit = Math.min(1, Math.max(0, f.sit));
    const blink = Math.round(f.blink * 3), mouth = Math.round(f.talk * 2);
    const look = Math.round(f.look[0] * .5);
    const dynamic = mobile.has(f.mode) || stepping || magicOn || wave || gesture === 'flap' || scene;
    if (!dynamic) {
      const detail = key === 'neutral' ? blink * 10 + look : 0;
      const pose = key + '/' + f.mode + '/' + Number(f.footHold) + '/' + Math.round(f.strain * 40) +
        '/' + Math.round(sit * 35) + '/' + mouth + '/' + detail + '/' + (accent ? Math.floor(f.t * 20) : -1);
      if (lastPose === pose) return;
      lastPose = pose;
    } else lastPose = null;
    ctx.setTransform(1, 0, 0, 1, 32, 32);
    ctx.clearRect(-32, -32, 320, 320);
    if (scene) { night[gesture](f.gesture.k); return; }
    if (f.mode === 'cling' || f.mode === 'climb') {
      grip(f, key);
      if (accent) night.accent(f.face, f.t);
      return;
    }
    if (f.footHold) { ctx.translate(256, 284); ctx.rotate(Math.PI); }
    if (magicOn) magic(gesture, f.gesture.k, true);
    const separate = stepping || flying || swimming || dance || sit > .02 || f.mode === 'air' && key !== 'dragged';
    const drift = Math.sin(f.t * 3.6);
    const hover = glide * (17 + 3 * drift);
    const bounce = stepping ? pace * (1 - glide) * 2.5 * Math.cos(phase) ** 2 : dance ? 7 * Math.sin(phase) ** 2 : 0;
    const top = (key === 'dragged' ? -2 : -17) + Math.round(20 * sit - mouth - hover - bounce);
    if (separate) {
      for (const side of [-1, 1]) {
        const cycle = phase + (side < 0 ? 0 : Math.PI);
        const reach = Math.sin(cycle), lift = Math.max(0, Math.cos(cycle));
        if (stepping) {
          const stride = lift ? reach : Math.asin(reach) * 2 / Math.PI;
          const step = 128 + side * (13 - pace * 8) + stride * 27 * pace;
          const trailing = 108 + side * 14 + 3 * Math.sin(f.t * 3.6 + side);
          leg(side, step + (trailing - step) * glide,
            256 - hover - 12 * lift * pace * (1 - glide) - glide * (4 + side * 3),
            lift * (.23 - .5 * reach) * pace * (1 - glide) + .27 * glide, top + 211);
        } else if (dance) {
          leg(side, 128 + side * 17 + reach * 16, 255 - 22 * lift, side * .3, top + 211);
        } else if (sit > .02) {
          leg(side, 128 + side * 13 + 21 * sit, 256, -.86 * sit, top + 207);
        } else if (flying) {
          leg(side, 118 + side * 14 + 4 * Math.sin(f.t * 3 + side), 251 + side * drift * 3, .17, top + 211);
        } else {
          leg(side, 128 + side * 18 - 8 + side * Math.sin(f.t * 7) * 9, 249 + side * Math.cos(f.t * 7) * 6, .22, top + 211);
        }
      }
    }
    ctx.save();
    ctx.translate(-16, top);
    const img = images[key], cut = separate ? 228 : 288;
    if (key === 'neutral') {
      const relaxed = stepping ? .22 * pace * (1 - glide) : 0;
      const flap = swimming || gesture === 'flap' ? Math.sin(f.t * 9) * .23 : 0;
      const lift = dance ? .55 + .35 * Math.sin(phase) : 0;
      const hello = wave ? (.68 + .26 * Math.sin(f.gesture.k * tau * 3)) * Math.sin(f.gesture.k * Math.PI) : 0;
      arms(-relaxed + hello + flap + lift, relaxed - flap - lift);
      ctx.drawImage(img, 0, 0, 288, 129, 0, 0, 288, 129);
      ctx.drawImage(img, 120, 129, 48, 30, 120, 129, 48, 30);
      ctx.drawImage(img, 0, 159, 288, cut - 159, 0, 159, 288, cut - 159);
      face(blink, mouth, look);
      if (wave) arms(hello, 0, true);
    } else ctx.drawImage(img, 0, 0, 288, cut, 0, 0, 288, cut);
    ctx.restore();
    if (magicOn) magic(gesture, f.gesture.k, false);
    if (accent) night.accent(f.face, f.t);
  }
  return { layer, draw };
}
