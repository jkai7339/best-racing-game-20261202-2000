// Everything the eye sees: the circuit, the cars, the speed feel (skid marks,
// dust, speed lines), the HUD (lap, position, speed, times, minimap) and the
// title, pause and results screens. It keeps no race rules — main.js and
// race.js own those — but it does own the buttons the mouse can click.
import { CHASSIS, TOTAL_LAPS, TRACK } from './config.js';
import { formatTime, standingsRows } from './race.js';
import { createRandom } from './random.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const GRASS_A = '#3f7a34';
const GRASS_B = '#3a7030';
const ASPHALT = '#3d414c';
const ASPHALT_INNER = '#464b58';

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let dpr = 1;
  const buttons = [];
  const skids = [];
  const particles = [];
  const lastRear = new Map();
  let shake = 0;

  // Scenery: trees, bushes and rocks scattered by seed, never on the road.
  const scenery = [];
  {
    const random = createRandom(20261202);
    let placed = 0;
    let tries = 0;
    while (placed < 150 && tries < 3000) {
      tries += 1;
      const x = track.bounds.minX - 120 + random() * (track.bounds.maxX - track.bounds.minX + 240);
      const y = track.bounds.minY - 120 + random() * (track.bounds.maxY - track.bounds.minY + 240);
      let clear = true;
      for (let i = 0; i < track.total; i += 12) {
        const dx = track.centre[i][0] - x;
        const dy = track.centre[i][1] - y;
        if (dx * dx + dy * dy < (track.halfWidth + 85) * (track.halfWidth + 85)) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      const roll = random();
      scenery.push({
        x, y,
        kind: roll < 0.62 ? 'tree' : roll < 0.85 ? 'bush' : 'rock',
        size: 14 + random() * 22,
        shade: random(),
      });
      placed += 1;
    }
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth || 1280;
    height = canvas.clientHeight || 800;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  function tracePath(scale = 1) {
    ctx.beginPath();
    ctx.moveTo(track.centre[0][0] * scale, track.centre[0][1] * scale);
    for (let i = 1; i < track.total; i += 1) ctx.lineTo(track.centre[i][0] * scale, track.centre[i][1] * scale);
    ctx.closePath();
  }

  function drawScenery(view) {
    for (const item of scenery) {
      if (item.x < view.x0 - 60 || item.x > view.x1 + 60 || item.y < view.y0 - 60 || item.y > view.y1 + 60) continue;
      if (item.kind === 'tree') {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.arc(item.x + 6, item.y + 8, item.size * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = item.shade > 0.5 ? '#2c5c26' : '#356b2d';
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = item.shade > 0.5 ? '#3f7a34' : '#4a8a3e';
        ctx.beginPath();
        ctx.arc(item.x - item.size * 0.25, item.y - item.size * 0.25, item.size * 0.62, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.kind === 'bush') {
        ctx.fillStyle = '#2f6b2a';
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#8d8d84';
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawTrack(view) {
    // Grass with mowing stripes.
    ctx.fillStyle = GRASS_A;
    ctx.fillRect(view.x0 - 40, view.y0 - 40, view.x1 - view.x0 + 80, view.y1 - view.y0 + 80);
    ctx.fillStyle = GRASS_B;
    const stripe = 260;
    const first = Math.floor((view.y0 - 40) / stripe) * stripe;
    for (let y = first; y < view.y1 + 40; y += stripe * 2) {
      ctx.fillRect(view.x0 - 40, y, view.x1 - view.x0 + 80, stripe);
    }
    drawScenery(view);

    // The road: a pale edge, then asphalt, then a lighter inner ribbon.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    tracePath();
    ctx.strokeStyle = '#e8e6da';
    ctx.lineWidth = track.halfWidth * 2 + 10;
    ctx.stroke();
    tracePath();
    ctx.strokeStyle = ASPHALT;
    ctx.lineWidth = track.halfWidth * 2;
    ctx.stroke();
    tracePath();
    ctx.strokeStyle = ASPHALT_INNER;
    ctx.lineWidth = track.halfWidth * 2 - 22;
    ctx.stroke();

    // Red-and-white kerbs where the road bends hard.
    for (let i = 0; i < track.total; i += 2) {
      if (track.curvature[i] < 0.011) continue;
      const t = track.tangent[i];
      const c = track.centre[i];
      const nx = -t[1];
      const ny = t[0];
      const red = Math.floor(i / 2) % 2 === 0;
      ctx.strokeStyle = red ? '#d23b2e' : '#f2f0e6';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(c[0] + nx * (track.halfWidth - 2), c[1] + ny * (track.halfWidth - 2));
      ctx.lineTo(c[0] + nx * (track.halfWidth - 2) + t[0] * 14, c[1] + ny * (track.halfWidth - 2) + t[1] * 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(c[0] - nx * (track.halfWidth - 2), c[1] - ny * (track.halfWidth - 2));
      ctx.lineTo(c[0] - nx * (track.halfWidth - 2) + t[0] * 14, c[1] - ny * (track.halfWidth - 2) + t[1] * 14);
      ctx.stroke();
    }

    // Centre dashes.
    ctx.setLineDash([26, 34]);
    tracePath();
    ctx.strokeStyle = 'rgba(240,220,120,0.55)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([]);

    drawStartLine();
  }

  function drawStartLine() {
    const c = track.centre[0];
    const t = track.tangent[0];
    const nx = -t[1];
    const ny = t[0];
    const squares = 8;
    const across = (track.halfWidth * 2) / squares;
    for (let row = 0; row < 2; row += 1) {
      for (let s = 0; s < squares; s += 1) {
        const light = (s + row) % 2 === 0;
        ctx.fillStyle = light ? '#f5f5f0' : '#151515';
        const ax = c[0] - nx * track.halfWidth + nx * s * across + t[0] * (row * 11 - 11);
        const ay = c[1] - ny * track.halfWidth + ny * s * across + t[1] * (row * 11 - 11);
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(Math.atan2(t[1], t[0]));
        ctx.fillRect(0, 0, 11, across + 1);
        ctx.restore();
      }
    }
    // Flag poles either side of the line.
    for (const side of [-1, 1]) {
      const px = c[0] + nx * side * (track.halfWidth + 26);
      const py = c[1] + ny * side * (track.halfWidth + 26);
      ctx.strokeStyle = '#222';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, py - 64);
      ctx.stroke();
      ctx.fillStyle = '#111';
      for (let r = 0; r < 3; r += 1) {
        for (let col = 0; col < 4; col += 1) {
          if ((r + col) % 2 === 0) continue;
          ctx.fillRect(px + 2 + col * 9, py - 64 + r * 9, 9, 9);
        }
      }
      ctx.fillStyle = '#f5f5f0';
      ctx.fillRect(px + 2, py - 64, 36, 27);
      ctx.fillStyle = '#111';
      for (let r = 0; r < 3; r += 1) {
        for (let col = 0; col < 4; col += 1) {
          if ((r + col) % 2 === 0) continue;
          ctx.fillRect(px + 2 + col * 9, py - 64 + r * 9, 9, 9);
        }
      }
    }
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.roundRect(-CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 4, CAR_LENGTH, CAR_WIDTH, 8);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#161616';
    for (const [wx, wy] of [[-13, -11], [13, -11], [-13, 11], [13, 11]]) {
      ctx.fillRect(wx - 5, wy - 3, 10, 6);
    }
    // Body: nose, cabin, wing — the silhouette differs by body type.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    if (car.body === 'sleek') {
      ctx.moveTo(CAR_LENGTH / 2, 0);
      ctx.lineTo(CAR_LENGTH / 2 - 10, -CAR_WIDTH / 2 + 2);
      ctx.lineTo(-CAR_LENGTH / 2 + 6, -CAR_WIDTH / 2 + 2);
      ctx.lineTo(-CAR_LENGTH / 2, 0);
      ctx.lineTo(-CAR_LENGTH / 2 + 6, CAR_WIDTH / 2 - 2);
      ctx.lineTo(CAR_LENGTH / 2 - 10, CAR_WIDTH / 2 - 2);
    } else if (car.body === 'boxy') {
      ctx.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 5);
    } else {
      ctx.moveTo(CAR_LENGTH / 2 - 4, 0);
      ctx.lineTo(CAR_LENGTH / 2 - 12, -CAR_WIDTH / 2);
      ctx.lineTo(-CAR_LENGTH / 2 + 4, -CAR_WIDTH / 2);
      ctx.lineTo(-CAR_LENGTH / 2, 0);
      ctx.lineTo(-CAR_LENGTH / 2 + 4, CAR_WIDTH / 2);
      ctx.lineTo(CAR_LENGTH / 2 - 12, CAR_WIDTH / 2);
    }
    ctx.closePath();
    ctx.fill();
    // Cabin glass.
    ctx.fillStyle = 'rgba(20,30,45,0.85)';
    ctx.beginPath();
    ctx.roundRect(-6, -7, 16, 14, 5);
    ctx.fill();
    // Rear wing for the winged bodies, stripe for the player.
    if (car.body === 'wing') {
      ctx.fillStyle = car.dark;
      ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 3, 6, CAR_WIDTH + 6);
    }
    if (car.isPlayer) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(-4, -3, CAR_LENGTH / 2 - 2, 6);
    }
    // Nose detail.
    ctx.fillStyle = car.dark;
    ctx.fillRect(CAR_LENGTH / 2 - 8, -CAR_WIDTH / 2 + 3, 4, 3);
    ctx.fillRect(CAR_LENGTH / 2 - 8, CAR_WIDTH / 2 - 6, 4, 3);
    ctx.restore();
  }

  function updateEffects(race, dt) {
    for (const car of race.cars) {
      const rearX = car.x - Math.cos(car.angle) * (CAR_LENGTH / 2 - 4);
      const rearY = car.y - Math.sin(car.angle) * (CAR_LENGTH / 2 - 4);
      const prev = lastRear.get(car);
      if (car.drifting && prev) {
        skids.push({ x1: prev.x, y1: prev.y, x2: rearX, y2: rearY, life: 1 });
        if (skids.length > 500) skids.splice(0, skids.length - 500);
        if (Math.random() < 0.6) {
          particles.push({ x: rearX, y: rearY, vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 20, life: 0.7, max: 0.7, size: 10 + Math.random() * 10, color: '200,200,200' });
        }
      }
      if (car.offTrack && car.speed > 8 && Math.random() < 0.5) {
        particles.push({ x: rearX, y: rearY, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, life: 0.5, max: 0.5, size: 8 + Math.random() * 8, color: '120,160,90' });
      }
      lastRear.set(car, { x: rearX, y: rearY });
    }
    for (let i = skids.length - 1; i >= 0; i -= 1) {
      skids[i].life -= dt * 0.12;
      if (skids[i].life <= 0) skids.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += dt * 18;
      if (p.life <= 0) particles.splice(i, 1);
    }
    if (shake > 0) shake = Math.max(0, shake - dt * 3);
  }

  function drawSkidsAndParticles() {
    for (const s of skids) {
      ctx.strokeStyle = `rgba(20,20,20,${0.5 * s.life})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    for (const p of particles) {
      ctx.fillStyle = `rgba(${p.color},${0.5 * (p.life / p.max)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function panel(x, y, w, h, alpha = 0.72) {
    ctx.fillStyle = `rgba(10,14,20,${alpha})`;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function text(str, x, y, size, color, weight = 700, align = 'left') {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function drawMinimap(race, x, y, w, h) {
    panel(x, y, w, h, 0.72);
    const b = track.bounds;
    const pad = 12;
    const sx = (w - pad * 2) / (b.maxX - b.minX);
    const sy = (h - pad * 2 - 16) / (b.maxY - b.minY);
    const scale = Math.min(sx, sy);
    const ox = x + pad + ((w - pad * 2) - (b.maxX - b.minX) * scale) / 2;
    const oy = y + pad + 16 + ((h - pad * 2 - 16) - (b.maxY - b.minY) * scale) / 2;
    const px = (wx) => ox + (wx - b.minX) * scale;
    const py = (wy) => oy + (wy - b.minY) * scale;
    ctx.beginPath();
    ctx.moveTo(px(track.centre[0][0]), py(track.centre[0][1]));
    for (let i = 1; i < track.total; i += 1) ctx.lineTo(px(track.centre[i][0]), py(track.centre[i][1]));
    ctx.closePath();
    ctx.strokeStyle = '#c9ced8';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#3d414c';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Start line tick.
    const s0 = track.centre[0];
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px(s0[0]) - 5, py(s0[1]));
    ctx.lineTo(px(s0[0]) + 5, py(s0[1]));
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(px(car.x), py(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    text(TRACK.name.toUpperCase(), x + w / 2, y + 14, 10, '#c9ced8', 700, 'center');
  }

  function drawHud(race) {
    const player = race.player;
    const speedKmh = Math.round(player.speed * 3.6);
    const position = race.positions.indexOf(player) + 1;
    const lapShown = Math.min(race.lap, TOTAL_LAPS);

    // Lap counter, top left.
    panel(16, 14, 168, 74);
    text('LAP', 30, 40, 13, '#9fb2c8', 700);
    text(`${lapShown}/${TOTAL_LAPS}`, 30, 74, 34, '#fff', 800);
    if (race.lap > TOTAL_LAPS && player.finished) text('FINISHED', 96, 40, 12, '#ffd34d', 800);

    // Position and race time, top centre.
    panel(width / 2 - 130, 14, 260, 74);
    text(`P${position}`, width / 2 - 112, 62, 40, position === 1 ? '#ffd34d' : '#fff', 800);
    text(`/ ${race.cars.length}`, width / 2 - 46, 62, 22, '#c9ced8', 700);
    text(formatTime(race.time), width / 2 + 112, 40, 15, '#c9ced8', 700, 'right');
    text(player.bestLap ? `BEST ${formatTime(player.bestLap)}` : 'BEST --:--.---', width / 2 + 112, 62, 15, '#c9ced8', 700, 'right');

    // Speed, top right — the biggest number on the screen.
    panel(width - 204, 14, 188, 74);
    text('SPEED', width - 190, 40, 13, '#9fb2c8', 700);
    const speedStr = String(speedKmh);
    ctx.font = '800 34px "Segoe UI", system-ui, sans-serif';
    const speedWidth = ctx.measureText(speedStr).width;
    text(speedStr, width - 30, 74, 34, '#fff', 800, 'right');
    text('km/h', width - 30 - speedWidth - 8, 74, 14, '#c9ced8', 700, 'right');
    if (player.offTrack) text('OFF TRACK', width - 110, 104, 13, '#ffb020', 800, 'center');
    if (player.drifting) text('DRIFT!', width - 110, 104, 13, '#ff7a1a', 800, 'center');

    // Lap times, bottom left.
    panel(16, height - 124, 210, 108);
    text('LAST LAP', 30, height - 96, 12, '#9fb2c8', 700);
    text(formatTime(player.lastLap), 30, height - 70, 20, '#fff', 700);
    text('BEST LAP', 30, height - 44, 12, '#9fb2c8', 700);
    text(formatTime(player.bestLap), 30, height - 18, 20, '#ffd34d', 700);

    // Standings, left edge under the lap panel.
    const rows = standingsRows(race);
    panel(16, 100, 196, 30 + rows.length * 22);
    text('STANDINGS', 30, 122, 11, '#9fb2c8', 700);
    rows.forEach((row, i) => {
      const y = 144 + i * 22;
      ctx.fillStyle = row.color;
      ctx.fillRect(28, y - 9, 10, 10);
      text(`P${row.position}  ${row.name}${row.isPlayer ? ' (YOU)' : ''}`, 44, y, 13, row.isPlayer ? '#fff' : '#dbe2ec', row.isPlayer ? 800 : 600);
      text(row.gap, 198, y, 11, '#9fb2c8', 600, 'right');
    });

    drawMinimap(race, width - 236, height - 164, 220, 148);

    // Countdown lights and GO.
    if (race.phase === 'countdown') {
      const cx = width / 2;
      const cy = height / 2 - 90;
      panel(cx - 150, cy - 74, 300, 148, 0.8);
      text('EMBER RIDGE', cx, cy - 44, 13, '#9fb2c8', 700, 'center');
      for (let i = 0; i < 3; i += 1) {
        const lit = race.countdownShown <= 3 - i;
        ctx.fillStyle = lit ? '#ff3b30' : '#3a2020';
        ctx.beginPath();
        ctx.arc(cx - 56 + i * 56, cy - 8, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      text(race.countdownShown > 0 ? String(race.countdownShown) : 'GO!', cx, cy + 52, 30, '#fff', 800, 'center');
    } else if (race.phase === 'racing' && race.time < 1.2) {
      text('GO!', width / 2, height / 2 - 60, 64, '#7dff6a', 800, 'center');
    }
    if (race.phase === 'racing' && race.lap === TOTAL_LAPS && !player.finished) {
      text('FINAL LAP', width / 2, 116, 26, '#ffd34d', 800, 'center');
    }
    if (player.finished && race.phase === 'racing') {
      panel(width / 2 - 190, height / 2 - 130, 380, 90, 0.85);
      text(`FINISHED  P${position}`, width / 2, height / 2 - 96, 30, '#ffd34d', 800, 'center');
      text('Waiting for the field…', width / 2, height / 2 - 64, 15, '#dbe2ec', 600, 'center');
    }
  }

  function drawButton(id, label, x, y, w, h, primary = false) {
    const hover = false;
    ctx.fillStyle = primary ? '#ff7a1a' : 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = primary ? '#ffb37a' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(label, x + w / 2, y + h / 2 + 7, 18, primary ? '#1a1206' : '#fff', 800, 'center');
    buttons.push({ id, x, y, w, h, hover });
  }

  function drawTitle(chassisIndex, bestLap, dt) {
    // A slow pan across the circuit as the backdrop.
    const t = performance.now() / 1000;
    const cx = track.bounds.minX + (track.bounds.maxX - track.bounds.minX) * (0.5 + 0.3 * Math.sin(t * 0.07));
    const cy = track.bounds.minY + (track.bounds.maxY - track.bounds.minY) * (0.5 + 0.3 * Math.cos(t * 0.05));
    const scale = Math.min(width / (track.bounds.maxX - track.bounds.minX + 500), height / (track.bounds.maxY - track.bounds.minY + 500));
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);
    const view = { x0: cx - width / 2 / scale, x1: cx + width / 2 / scale, y0: cy - height / 2 / scale, y1: cy + height / 2 / scale };
    drawTrack(view);
    ctx.restore();
    ctx.fillStyle = 'rgba(8,12,18,0.55)';
    ctx.fillRect(0, 0, width, height);

    text('EMBER RIDGE', width / 2, 108, 64, '#fff', 800, 'center');
    text('G R A N D   P R I X', width / 2, 146, 22, '#ffb37a', 700, 'center');
    text(`${TRACK.name}  ·  ${TRACK.lengthKm} km  ·  ${TOTAL_LAPS} laps  ·  6 cars`, width / 2, 178, 15, '#dbe2ec', 600, 'center');

    // Car picker.
    const cardW = 210;
    const cardH = 190;
    const gap = 24;
    const totalW = cardW * 3 + gap * 2;
    const startX = (width - totalW) / 2;
    const cardY = 210;
    CHASSIS.forEach((chassis, i) => {
      const x = startX + i * (cardW + gap);
      const selected = i === chassisIndex;
      ctx.fillStyle = selected ? 'rgba(255,122,26,0.22)' : 'rgba(10,14,20,0.72)';
      ctx.beginPath();
      ctx.roundRect(x, cardY, cardW, cardH, 12);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ff7a1a' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = selected ? 3 : 1;
      ctx.stroke();
      // A top view of the car, drawn big.
      ctx.save();
      ctx.translate(x + cardW / 2, cardY + 62);
      ctx.rotate(Math.PI / 2);
      ctx.scale(1.5, 1.5);
      ctx.fillStyle = '#161616';
      for (const [wx, wy] of [[-13, -11], [13, -11], [-13, 11], [13, 11]]) ctx.fillRect(wx - 5, wy - 3, 10, 6);
      ctx.fillStyle = chassis.color;
      ctx.beginPath();
      ctx.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 6);
      ctx.fill();
      ctx.fillStyle = 'rgba(20,30,45,0.85)';
      ctx.beginPath();
      ctx.roundRect(-6, -7, 16, 14, 5);
      ctx.fill();
      ctx.restore();
      text(chassis.name, x + cardW / 2, cardY + 122, 20, '#fff', 800, 'center');
      text(chassis.tag, x + cardW / 2, cardY + 144, 13, '#ffb37a', 700, 'center');
      text(chassis.blurb, x + cardW / 2, cardY + 168, 11, '#c9ced8', 600, 'center');
      buttons.push({ id: `car-${i}`, x, y: cardY, w: cardW, h: cardH });
    });

    drawButton('start', 'START RACE  ▶', width / 2 - 130, 440, 260, 56, true);
    text('Click a car to pick it, then START — or press Enter.', width / 2, 520, 14, '#dbe2ec', 600, 'center');
    text('Drive: ↑/W accelerate · ↓/S brake & reverse · ←/→ steer · Space drift · P pause · M mute', width / 2, 546, 14, '#9fb2c8', 600, 'center');
    if (bestLap) text(`Your best lap here: ${formatTime(bestLap)}`, width / 2, 576, 14, '#ffd34d', 700, 'center');
    text('An original game — no licensed cars, tracks or music. Built for make.fun.', width / 2, height - 24, 12, 'rgba(255,255,255,0.45)', 600, 'center');
  }

  function drawResults(race) {
    ctx.fillStyle = 'rgba(8,12,18,0.72)';
    ctx.fillRect(0, 0, width, height);
    const player = race.player;
    const position = race.positions.indexOf(player) + 1;
    const standings = race.finalStandings ?? race.positions;
    text('RACE COMPLETE', width / 2, 96, 44, '#fff', 800, 'center');
    text(`You finished P${position} of ${race.cars.length}  ·  ${formatTime(player.finishTime || race.time)}`, width / 2, 132, 18, '#ffd34d', 700, 'center');
    const tableW = 600;
    const x = width / 2 - tableW / 2;
    panel(x, 160, tableW, 60 + standings.length * 36);
    text('POS', x + 24, 192, 13, '#9fb2c8', 700);
    text('DRIVER', x + 90, 192, 13, '#9fb2c8', 700);
    text('BEST LAP', x + tableW - 210, 192, 13, '#9fb2c8', 700);
    text('TOTAL', x + tableW - 24, 192, 13, '#9fb2c8', 700, 'right');
    standings.forEach((car, i) => {
      const y = 222 + i * 36;
      if (car.isPlayer) {
        ctx.fillStyle = 'rgba(255,122,26,0.18)';
        ctx.fillRect(x + 8, y - 22, tableW - 16, 32);
      }
      ctx.fillStyle = car.color;
      ctx.fillRect(x + 24, y - 12, 12, 12);
      text(`P${i + 1}`, x + 46, y, 16, '#fff', 800);
      text(`${car.name}${car.isPlayer ? '  (YOU)' : ''}`, x + 90, y, 16, car.isPlayer ? '#fff' : '#dbe2ec', car.isPlayer ? 800 : 600);
      text(formatTime(car.bestLap), x + tableW - 210, y, 16, '#dbe2ec', 600);
      text(car.finished ? formatTime(car.finishTime) : 'DNF', x + tableW - 24, y, 16, '#dbe2ec', 600, 'right');
    });
    drawButton('again', 'RACE AGAIN  (R)', width / 2 - 250, height - 150, 230, 52, true);
    drawButton('title', 'CHANGE CAR', width / 2 + 20, height - 150, 230, 52, false);
    text('Press R to race again, or Enter for the title screen.', width / 2, height - 72, 14, '#9fb2c8', 600, 'center');
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,12,18,0.66)';
    ctx.fillRect(0, 0, width, height);
    text('PAUSED', width / 2, height / 2 - 90, 48, '#fff', 800, 'center');
    drawButton('resume', 'RESUME  (P)', width / 2 - 120, height / 2 - 40, 240, 52, true);
    drawButton('restart', 'RESTART RACE', width / 2 - 120, height / 2 + 26, 240, 52, false);
    drawButton('quit', 'QUIT TO TITLE', width / 2 - 120, height / 2 + 92, 240, 52, false);
  }

  function drawRace(race, dt) {
    updateEffects(race, dt);
    const player = race.player;
    const speedRatio = Math.min(1, player.speed / 65);
    const zoomBase = Math.min(width / 1250, height / 850);
    const zoom = zoomBase * (1 - speedRatio * 0.1);
    const lookX = player.x + player.vx * 0.35;
    const lookY = player.y + player.vy * 0.35;
    if (shake === 0 && player.offTrack && player.speed > 20) shake = 0.15;
    const shakeX = shake > 0 ? (Math.random() - 0.5) * 7 * shake : 0;
    const shakeY = shake > 0 ? (Math.random() - 0.5) * 7 * shake : 0;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(width / 2, height / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-lookX + shakeX, -lookY + shakeY);
    const view = {
      x0: lookX - width / 2 / zoom - 80,
      x1: lookX + width / 2 / zoom + 80,
      y0: lookY - height / 2 / zoom - 80,
      y1: lookY + height / 2 / zoom + 80,
    };
    drawTrack(view);
    drawSkidsAndParticles();
    const ordered = race.cars.slice().sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of ordered) drawCar(car);
    ctx.restore();

    // Speed lines at the edges when flat out.
    if (speedRatio > 0.72) {
      const alpha = (speedRatio - 0.72) * 1.6;
      ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.35})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i += 1) {
        const y = ((i * 137 + performance.now() * 0.9) % (height + 120)) - 60;
        ctx.beginPath();
        ctx.moveTo(8, y);
        ctx.lineTo(8 + 46 * speedRatio, y + 10);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(width - 8, height - y);
        ctx.lineTo(width - 8 - 46 * speedRatio, height - y - 10);
        ctx.stroke();
      }
    }
    drawHud(race);
  }

  /** Paint one frame. `view` is { screen, race, chassisIndex, bestLap }. */
  function draw(view, dt) {
    buttons.length = 0;
    resize();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (view.screen === SCREEN_TITLE) drawTitle(view.chassisIndex, view.bestLap, dt);
    else if (view.screen === SCREEN_RACE) drawRace(view.race, dt);
    else if (view.screen === SCREEN_PAUSED) {
      drawRace(view.race, 0);
      drawPaused();
    } else if (view.screen === SCREEN_RESULTS) drawResults(view.race);
  }

  function buttonAt(x, y) {
    for (let i = buttons.length - 1; i >= 0; i -= 1) {
      const b = buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
    }
    return null;
  }

  return { draw, buttonAt, get width() { return width; }, get height() { return height; } };
}
