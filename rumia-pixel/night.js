// Small props are painted once, then positioned in the same 256-unit space as the body.
const tau = 2 * Math.PI;
const ramp = (v, a, b) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const envelope = (t, a, b, c, d) => ramp(t, a, b) * (1 - ramp(t, c, d));
export const expressions = { hungry: 'excited', mischievous: 'wink', puzzled: 'confused' };
export const scenes = new Set(['hideandseek', 'snack', 'catchlight']);

export function nightScenes(doc, ctx, images) {
  function tile(rows, palette) {
    const c = doc.createElement('canvas');
    c.width = rows[0].length; c.height = rows.length;
    const g = c.getContext('2d');
    rows.forEach((row, y) => [...row].forEach((pixel, x) => {
      if (palette[pixel]) { g.fillStyle = palette[pixel]; g.fillRect(x, y, 1, 1); }
    }));
    return c;
  }
  const candy = tile([
    '......gg.....','.....grrg....','.....rrr.....','...wwwwwww...',
    '..wwwwwwwww..','.wwpwwpwwpww.','.byyyyyyyyyb.','.byyryyyryyb.',
    '.bwwwwwwwwwb.','.byyyyyyyyyb.','..bbbbbbbbb..',
  ], {g:'#57ae75', r:'#e73751', w:'#fff8e3', p:'#ffadad', b:'#613044', y:'#f8bc65'});
  const star = tile(['...y...','...y...','..ywy..','yywwwyy','..ywy..','...y...','...y...'], {y:'#ffb634',w:'#fffbd8'});
  const question = tile(['.wwww.','ww..ww','....ww','...ww.','..ww..','..ww..','......','..ww..'], {w:'#ffb836'});
  const orb = doc.createElement('canvas');
  orb.width = orb.height = 288;
  const g = orb.getContext('2d');
  const night = g.createRadialGradient(144,144,58,144,144,143);
  night.addColorStop(0,'#110e20'); night.addColorStop(.8,'#23172f');
  night.addColorStop(.91,'#493056'); night.addColorStop(1,'#4d315600');
  g.fillStyle = night; g.fillRect(0,0,288,288);

  function icon(image, x, y, size) {
    if (size <= .05) return;
    ctx.drawImage(image, Math.round(x - image.width * size / 2), Math.round(y - image.height * size / 2),
      Math.round(image.width * size), Math.round(image.height * size));
  }
  function portrait(key, shift = 0, lift = 0, tilt = 0) {
    ctx.save();
    ctx.translate(128 + shift, 256 - lift);
    ctx.rotate(tilt);
    ctx.drawImage(images[key], -144, -273);
    ctx.restore();
  }
  function hide(k) {
    const cover = envelope(k, 0, .24, .71, .96);
    const peek = envelope(k, .35, .52, .61, .74);
    if (cover < .99) {
      ctx.save();
      ctx.globalAlpha = 1 - ramp(cover, .68, .99);
      portrait(k > .77 ? 'wink' : 'neutral', 0, 7 * cover);
      ctx.restore();
    }
    if (cover > 0) {
      const radius = 144 * cover;
      ctx.drawImage(orb, 128 - radius, 126 - radius, 2 * radius, 2 * radius);
      for (let i = 0; i < 7; i++) {
        const a = tau * (i / 7 + k * .45);
        icon(star, 128 + radius * .85 * Math.cos(a), 126 + radius * .85 * Math.sin(a), cover * (1.5 + i % 2));
      }
    }
    if (cover > .94 && peek < .35) {
      ctx.save();
      ctx.globalAlpha = 1 - ramp(peek, 0, .35);
      const glance = 12 * Math.sin(k * tau * 3);
      for (const x of [102, 150]) {
        ctx.fillStyle = '#ff6176'; ctx.fillRect(x + glance, 98, 13, 19);
        ctx.fillStyle = '#fff1bd'; ctx.fillRect(x + glance + 2, 99, 6, 6);
      }
      ctx.restore();
    }
    if (peek > .12) {
      ctx.save();
      ctx.globalAlpha = ramp(peek, .12, .45);
      ctx.beginPath(); ctx.arc(128, 80 + 46 * peek, peek * 108, 0, tau); ctx.clip();
      ctx.fillStyle = '#191127';
      ctx.fillRect(-32, -32, 320, 320);
      portrait('curious', 29 * peek, 7, -.06);
      ctx.restore();
    }
  }
  function snack(k) {
    const bite = ramp(k, .29, .47);
    const chew = Math.abs(Math.sin(7 * tau * k)) * envelope(k, .44, .5, .68, .75);
    portrait(k < .42 ? 'excited' : k < .74 ? 'shy' : 'happy', 0, 5 * chew, .055 * chew);
    const size = 4.6 * envelope(k, 0, .15, .39, .54);
    icon(candy, 124 + 2 * bite, 135 - 29 * bite, size);
    if (k > .44 && k < .77) {
      const t = (k - .44) / .33;
      for (let i = -2; i <= 2; i++) icon(star, 132 + i * t * 33, 105 - 33 * Math.sin(t * Math.PI) + t * 57, 2 * (1 - t));
    }
    if (k > .75) for (const sign of [-1, 1]) icon(star, 130 + sign * 90, 55, 4 * Math.sin((k - .75) * 4 * Math.PI));
  }
  function catchLight(k) {
    const catchK = ramp(k, .23, .51);
    const release = ramp(k, .63, .94);
    const x = 39 + 89 * catchK + 87 * release, y = 69 + 57 * catchK - 115 * release;
    portrait(k < .32 ? 'curious' : k < .65 ? 'shy' : 'happy', 0, 10 * Math.sin(release * Math.PI));
    for (let i = 4; i >= 0; i--) {
      const angle = k * tau * 3 - i * .21;
      icon(star, x + 19 * Math.cos(angle) * (1 - catchK + release) + 4 * i, y + 13 * Math.sin(angle) + 6 * i,
        (4.8 - i) * envelope(k, 0, .1, .88, 1));
    }
  }
  function accent(name, time) {
    const pulse = Math.sin(time * 5);
    if (name === 'hungry') icon(candy, 241, 30 + 5 * pulse, 3.5);
    if (name === 'puzzled') icon(question, 44, 49 + 6 * pulse, 4);
    if (name === 'mischievous') {
      icon(star, 199, 81, 3.4 + pulse);
      icon(star, 220, 102, 2.4 - pulse);
    }
  }
  return { hideandseek: hide, snack, catchlight: catchLight, accent };
}
