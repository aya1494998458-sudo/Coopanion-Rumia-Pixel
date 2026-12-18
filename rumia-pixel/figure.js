import { createBody } from './body.js';
import { windowEdges } from './window-edges.js';
import { createPixelRig } from './pixel-rig.js';
import { expressions } from './night.js';

const portraits = {
  neutral: 'neutral', happy: 'happy', wink: 'wink', love: 'love', shy: 'shy',
  surprised: 'surprised', angry: 'angry', sad: 'sad', sleepy: 'sleepy', sleep: 'sleep',
  thinking: 'think', smug: 'proudly', determined: 'seriously', scared: 'afraid',
  excited: 'expect', cry: 'cry', confused: 'Confuse', curious: 'curiously', dragged: 'drag',
};
const fallbacks = {
  run: 'neutral', waking: 'sleepy', listening: 'curious', content: 'shy',
  flustered: 'shy', dizzy: 'confused', squeeze: 'wink', bowing: 'shy', worried: 'sad', pout: 'angry',
};

export async function createRumia(_base, { host, asset, loadImage }) {
  const sprites = Object.fromEntries(Object.entries(portraits).map(([face, file]) => [face, String(asset(`sprites/${file}.png`))]));
  const images = Object.fromEntries(await Promise.all(Object.entries(sprites).map(async ([key, url]) => [key, await loadImage(url)])));
  const doc = host.root.ownerDocument;
  const rig = createPixelRig(doc, images);
  const figure = {
    extent: [16, 0, 250, 256],
    hits: [[130, 90, 63], [132, 183, 58], [65, 140, 30], [197, 140, 29], [130, 245, 32]],
    anchors: { bubble: [132, 4], gaze: [138, 81], tear: [150, 91], tears: [[108, 87], [150, 87]], side: [221, 96] },
    colors: { z: '#f6ce76' },
    draw(group, _face, frame) {
      if (!rig.layer.parentNode) group.append(rig.layer);
      const key = portraits[frame.face] ? frame.face : expressions[frame.face] ?? fallbacks[frame.face] ?? 'neutral';
      rig.draw(key, frame);
    },
  };
  const body = createBody(host, { figure, words: {
    hungry: { expression: { like: 'excited', seconds: 3 } },
    mischievous: { expression: { like: 'wink', seconds: 2.8 } },
    puzzled: { expression: { like: 'confused', seconds: 2.6 } },
    hideandseek: { motion: { seconds: 3.6, face: 'wink' } },
    snack: { motion: { seconds: 3, face: 'happy' } },
    catchlight: { motion: { seconds: 3.3, face: 'happy', sound: 'chirps' } },
    curious: { expression: { like: 'listening', seconds: 2.4 } },
    dragged: { expression: { like: 'flustered', seconds: 2.1 } },
    nightfall: { motion: { seconds: 3.2, face: 'neutral', sound: 'chirps' } },
    fireflies: { motion: { seconds: 3.8, face: 'happy', sound: 'chirps' } },
    moonring: { motion: { seconds: 3, face: 'smug', sound: 'chirps' } },
  } });
  const step = body.step;
  let previousWindows, previousLedges;
  body.step = (dt, draw = true) => {
    const { windows, ledges, W, floorY } = host.bounds();
    if (ledges !== previousLedges) {
      previousLedges = ledges;
      body.set({ perchSurfaces: (ledges ?? []).map((s, i) => ({
        id: 'ledge-' + i, left: s.x0, right: s.x1, y: s.y, origin: s.x0,
      })) });
    }
    if (windows !== previousWindows) {
      previousWindows = windows;
      body.set({
        climbEdges: windows ? windowEdges(windows, { width: W, floor: floorY }) : [],
        climbWindows: windows?.map(w => w.id).filter(id => id != null) ?? null,
      });
    }
    step(dt, draw);
  };
  return body;
}
