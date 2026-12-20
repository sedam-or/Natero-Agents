export type OfficeThemeId = 'coastal-glass' | 'industrial-loft' | 'midnight-studio';
export type FloorFilter = 'both' | 'f1' | 'f2';
export type CharacterActivity = 'typing' | 'walking' | 'coffee' | 'meeting' | 'auditing' | 'idle';

export interface OfficePalette {
  id: OfficeThemeId;
  label: string;
  skyTop: string;
  skyBottom: string;
  skyHorizon: string;
  slabEdgeLeft: string;
  slabEdgeRight: string;
  f1FloorA: string;
  f1FloorB: string;
  f2FloorA: string;
  f2FloorB: string;
  wallLeft: string;
  wallRight: string;
  wallTrim: string;
  glassFill: string;
  glassEdge: string;
  deskTop: string;
  deskSide: string;
  deskDark: string;
  chair: string;
  chairBack: string;
  metal: string;
  sofa: string;
  sofaShade: string;
  pillow: string;
  rugF1: string;
  rugF1Trim: string;
  rugF2: string;
  rugF2Trim: string;
  accent: string;
  glow: string;
  ink: string;
  pillBg: string;
  shadow: string;
  plantLeaf: string;
  plantLeafHi: string;
  plantLeafDark: string;
  plantPot: string;
  windowSky: string;
  windowSkyLow: string;
  screenGlow: string;
}

export const OFFICE_PALETTES: Record<OfficeThemeId, OfficePalette> = {
  'coastal-glass': {
    id: 'coastal-glass',
    label: 'Coastal Glass',
    skyTop: '#dbeafe',
    skyBottom: '#f8fafc',
    skyHorizon: 'rgba(186, 230, 253, 0.55)',
    slabEdgeLeft: '#cbd5e1',
    slabEdgeRight: '#94a3b8',
    f1FloorA: '#f4efe7',
    f1FloorB: '#ebe4d8',
    f2FloorA: '#ecdfd0',
    f2FloorB: '#e1d3c2',
    wallLeft: '#f8fafc',
    wallRight: '#e2e8f0',
    wallTrim: '#94a3b8',
    glassFill: 'rgba(186, 230, 253, 0.34)',
    glassEdge: 'rgba(14, 165, 233, 0.72)',
    deskTop: '#d4ab7e',
    deskSide: '#a27951',
    deskDark: '#6e4e30',
    chair: '#334155',
    chairBack: '#1e293b',
    metal: '#475569',
    sofa: '#3b82f6',
    sofaShade: '#1e40af',
    pillow: '#fbbf24',
    rugF1: '#dbeafe',
    rugF1Trim: '#60a5fa',
    rugF2: '#e2e8f0',
    rugF2Trim: '#94a3b8',
    accent: '#1d4ed8',
    glow: 'rgba(59, 130, 246, 0.18)',
    ink: '#0f172a',
    pillBg: 'rgba(255, 255, 255, 0.94)',
    shadow: 'rgba(15, 23, 42, 0.18)',
    plantLeaf: '#16a34a',
    plantLeafHi: '#4ade80',
    plantLeafDark: '#166534',
    plantPot: '#c2410c',
    windowSky: '#38bdf8',
    windowSkyLow: '#bae6fd',
    screenGlow: '#38bdf8',
  },
  'industrial-loft': {
    id: 'industrial-loft',
    label: 'Industrial Loft',
    skyTop: '#efe5d6',
    skyBottom: '#d8cbb8',
    skyHorizon: 'rgba(253, 186, 116, 0.25)',
    slabEdgeLeft: '#a89f91',
    slabEdgeRight: '#78716c',
    f1FloorA: '#d9d0c7',
    f1FloorB: '#ccc1b6',
    f2FloorA: '#bf9b76',
    f2FloorB: '#ad8964',
    wallLeft: '#eae2d6',
    wallRight: '#d2c5b4',
    wallTrim: '#57534e',
    glassFill: 'rgba(254, 243, 199, 0.28)',
    glassEdge: 'rgba(180, 83, 9, 0.58)',
    deskTop: '#9c6644',
    deskSide: '#7f5539',
    deskDark: '#4a2f1d',
    chair: '#292524',
    chairBack: '#1c1917',
    metal: '#44403c',
    sofa: '#9a3412',
    sofaShade: '#7c2d12',
    pillow: '#fde68a',
    rugF1: '#d6d3d1',
    rugF1Trim: '#78716c',
    rugF2: '#e7e5e4',
    rugF2Trim: '#a8a29e',
    accent: '#c2410c',
    glow: 'rgba(234, 88, 12, 0.20)',
    ink: '#1c1917',
    pillBg: 'rgba(255, 251, 235, 0.94)',
    shadow: 'rgba(28, 25, 23, 0.24)',
    plantLeaf: '#15803d',
    plantLeafHi: '#4ade80',
    plantLeafDark: '#14532d',
    plantPot: '#9a3412',
    windowSky: '#f59e0b',
    windowSkyLow: '#fde68a',
    screenGlow: '#fb923c',
  },
  'midnight-studio': {
    id: 'midnight-studio',
    label: 'Midnight Studio',
    skyTop: '#030712',
    skyBottom: '#0f172a',
    skyHorizon: 'rgba(56, 189, 248, 0.14)',
    slabEdgeLeft: '#334155',
    slabEdgeRight: '#1e293b',
    f1FloorA: '#17223b',
    f1FloorB: '#121b31',
    f2FloorA: '#1e2b4a',
    f2FloorB: '#17223b',
    wallLeft: '#1e293b',
    wallRight: '#0f172a',
    wallTrim: '#475569',
    glassFill: 'rgba(56, 189, 248, 0.16)',
    glassEdge: 'rgba(96, 165, 250, 0.72)',
    deskTop: '#475569',
    deskSide: '#334155',
    deskDark: '#1e293b',
    chair: '#64748b',
    chairBack: '#334155',
    metal: '#94a3b8',
    sofa: '#2563eb',
    sofaShade: '#1e3a8a',
    pillow: '#38bdf8',
    rugF1: '#1e293b',
    rugF1Trim: '#3b82f6',
    rugF2: '#172554',
    rugF2Trim: '#60a5fa',
    accent: '#60a5fa',
    glow: 'rgba(56, 189, 248, 0.28)',
    ink: '#f8fafc',
    pillBg: 'rgba(15, 23, 42, 0.90)',
    shadow: 'rgba(0, 0, 0, 0.50)',
    plantLeaf: '#10b981',
    plantLeafHi: '#6ee7b7',
    plantLeafDark: '#065f46',
    plantPot: '#64748b',
    windowSky: '#0f172a',
    windowSkyLow: '#1d4ed8',
    screenGlow: '#38bdf8',
  },
};

export interface OfficeWaypoint {
  id: string;
  floor: 0 | 1;
  x: number;
  y: number;
  activity: CharacterActivity;
  facing: 1 | -1;
}

export interface OfficeCharacter {
  id: string;
  name: string;
  role: string;
  status: 'idle' | 'running' | 'finished' | 'failed' | 'stopped';
  floor: number;
  x: number;
  y: number;
  targetFloor: 0 | 1;
  targetX: number;
  targetY: number;
  path: Array<{ floor: number; x: number; y: number }>;
  homeWaypoint: OfficeWaypoint;
  activity: CharacterActivity;
  facing: 1 | -1;
  walkPhase: number;
  pauseTimer: number;
  shirt: string;
  pants: string;
  skin: string;
  hair: string;
  accessory: 'crown' | 'headset' | 'glasses' | 'badge' | 'cap' | 'none';
  hitX: number;
  hitY: number;
}

export const FLOOR_HEIGHT_PX = 148;
const BASE_TILE_W = 54;
const BASE_TILE_H = 27;
const GRID_W = 10;
const GRID_D = 7;

export const WAYPOINTS: Record<string, OfficeWaypoint> = {
  ceoDesk: { id: 'ceoDesk', floor: 1, x: 2.1, y: 2.35, activity: 'typing', facing: 1 },
  meeting1: { id: 'meeting1', floor: 1, x: 4.5, y: 4.65, activity: 'meeting', facing: 1 },
  meeting2: { id: 'meeting2', floor: 1, x: 6.1, y: 3.15, activity: 'meeting', facing: -1 },
  adsDesk: { id: 'adsDesk', floor: 1, x: 8.1, y: 2.35, activity: 'typing', facing: -1 },
  devDesk1: { id: 'devDesk1', floor: 0, x: 1.85, y: 2.45, activity: 'typing', facing: 1 },
  devDesk2: { id: 'devDesk2', floor: 0, x: 3.85, y: 2.45, activity: 'typing', facing: 1 },
  devDesk3: { id: 'devDesk3', floor: 0, x: 1.85, y: 4.85, activity: 'typing', facing: 1 },
  qaDesk: { id: 'qaDesk', floor: 0, x: 3.85, y: 5.25, activity: 'auditing', facing: 1 },
  secRack: { id: 'secRack', floor: 0, x: 5.6, y: 2.15, activity: 'auditing', facing: 1 },
  coffee: { id: 'coffee', floor: 0, x: 8.35, y: 2.35, activity: 'coffee', facing: -1 },
  lounge: { id: 'lounge', floor: 0, x: 7.75, y: 5.45, activity: 'idle', facing: -1 },
};

const STAIR_BOTTOM = { floor: 0, x: 6.55, y: 3.55 };
const STAIR_TOP = { floor: 1, x: 5.15, y: 2.15 };

const SKIN_TONES = ['#f5cba7', '#e0ac69', '#f1c27d', '#c68642', '#d9a066'];
const HAIR_COLORS = ['#1e293b', '#3f2a1d', '#7c2d12', '#0f172a', '#57534e', '#451a03'];

function roleStyle(
  role: string,
  idx: number,
  customColor?: string | null
): Pick<OfficeCharacter, 'shirt' | 'pants' | 'accessory' | 'homeWaypoint'> {
  const r = role.toLowerCase();
  if (r.includes('ceo') || r.includes('coord') || r.includes('lead')) {
    return { shirt: customColor || '#fb923c', pants: '#1e293b', accessory: 'crown', homeWaypoint: WAYPOINTS.ceoDesk };
  }
  if (r.includes('cmo') || r.includes('ads') || r.includes('market') || r.includes('growth')) {
    return { shirt: customColor || '#e879f9', pants: '#1c1917', accessory: 'badge', homeWaypoint: WAYPOINTS.adsDesk };
  }
  if (r.includes('arch')) {
    return { shirt: customColor || '#f59e0b', pants: '#334155', accessory: 'glasses', homeWaypoint: WAYPOINTS.meeting2 };
  }
  if (r.includes('front') || r.includes('ui') || r.includes('design')) {
    return { shirt: customColor || '#38bdf8', pants: '#1e293b', accessory: 'headset', homeWaypoint: WAYPOINTS.devDesk1 };
  }
  if (r.includes('back') || r.includes('dev') || r.includes('eng')) {
    return { shirt: customColor || '#a78bfa', pants: '#0f172a', accessory: 'headset', homeWaypoint: WAYPOINTS.devDesk2 };
  }
  if (r.includes('qa') || r.includes('test')) {
    return { shirt: customColor || '#34d399', pants: '#1e293b', accessory: 'glasses', homeWaypoint: WAYPOINTS.qaDesk };
  }
  if (r.includes('sec') || r.includes('loop') || r.includes('audit')) {
    return { shirt: customColor || '#f87171', pants: '#0f172a', accessory: 'cap', homeWaypoint: WAYPOINTS.secRack };
  }
  const fallback = [WAYPOINTS.devDesk3, WAYPOINTS.meeting1, WAYPOINTS.adsDesk, WAYPOINTS.devDesk1, WAYPOINTS.qaDesk];
  const fallbackCols = ['#60a5fa', '#34d399', '#fbbf24', '#c084fc', '#fb7185'];
  return {
    shirt: customColor || fallbackCols[idx % fallbackCols.length],
    pants: '#1e293b',
    accessory: idx % 2 === 0 ? 'glasses' : 'none',
    homeWaypoint: fallback[idx % fallback.length],
  };
}

export function createCharacters(
  agents: Array<{ id: string; name: string; role: string; custom_color?: string | null }>,
  statusByAgent: Record<string, OfficeCharacter['status']>
): OfficeCharacter[] {
  const chars: OfficeCharacter[] = agents.map((a, i) => {
    const st = roleStyle(a.role, i, a.custom_color);
    const home = st.homeWaypoint;
    const live = statusByAgent[a.id] || 'idle';
    return {
      id: a.id,
      name: a.name,
      role: a.role,
      status: live,
      floor: home.floor,
      x: home.x,
      y: home.y,
      targetFloor: home.floor,
      targetX: home.x,
      targetY: home.y,
      path: [],
      homeWaypoint: home,
      activity: live === 'running' ? home.activity : home.activity,
      facing: home.facing,
      walkPhase: i * 1.1,
      pauseTimer: 0.9 + (i % 4) * 1.35,
      shirt: st.shirt,
      pants: st.pants,
      skin: SKIN_TONES[i % SKIN_TONES.length],
      hair: HAIR_COLORS[(i * 2) % HAIR_COLORS.length],
      accessory: st.accessory,
      hitX: 0,
      hitY: 0,
    };
  });

  // Start two agents mid-stroll immediately so the office looks alive on frame 1
  if (chars.length >= 4) {
    assignWaypoint(chars[2], WAYPOINTS.coffee);
    chars[2].x = 5.4;
    chars[2].y = 3.1;
  }
  if (chars.length >= 6) {
    assignWaypoint(chars[5], WAYPOINTS.meeting1);
    chars[5].floor = 0.45;
    chars[5].x = STAIR_BOTTOM.x + (STAIR_TOP.x - STAIR_BOTTOM.x) * 0.45;
    chars[5].y = STAIR_BOTTOM.y + (STAIR_TOP.y - STAIR_BOTTOM.y) * 0.45;
  }
  return chars;
}

export function assignWaypoint(ch: OfficeCharacter, wp: OfficeWaypoint): void {
  const path: Array<{ floor: number; x: number; y: number }> = [];
  const curFloor = ch.floor < 0.5 ? 0 : 1;
  if (curFloor !== wp.floor) {
    if (curFloor === 0) {
      path.push({ ...STAIR_BOTTOM });
      path.push({ ...STAIR_TOP });
    } else {
      path.push({ ...STAIR_TOP });
      path.push({ ...STAIR_BOTTOM });
    }
  }
  path.push({ floor: wp.floor, x: wp.x, y: wp.y });
  ch.path = path;
  ch.targetFloor = wp.floor;
  ch.targetX = wp.x;
  ch.targetY = wp.y;
  ch.activity = 'walking';
  ch.pauseTimer = 4.5 + Math.random() * 4.5;
}

export function stepCharacters(chars: OfficeCharacter[], dt: number): void {
  const speed = 1.6;
  const roamTargets = [
    WAYPOINTS.coffee,
    WAYPOINTS.lounge,
    WAYPOINTS.meeting1,
    WAYPOINTS.meeting2,
    WAYPOINTS.adsDesk,
    WAYPOINTS.qaDesk,
    WAYPOINTS.ceoDesk,
  ];
  for (const ch of chars) {
    if (ch.path.length > 0) {
      const next = ch.path[0];
      const dx = next.x - ch.x;
      const dy = next.y - ch.y;
      const df = next.floor - ch.floor;
      const dist = Math.hypot(dx, dy, df * 1.5);
      if (dist < 0.08) {
        ch.x = next.x;
        ch.y = next.y;
        ch.floor = next.floor;
        ch.path.shift();
        if (ch.path.length === 0) {
          const matched = Object.values(WAYPOINTS).find(
            (w) => w.floor === next.floor && Math.hypot(w.x - next.x, w.y - next.y) < 0.3
          );
          ch.activity = matched ? matched.activity : ch.status === 'running' ? 'typing' : 'idle';
          ch.facing = matched ? matched.facing : ch.facing;
        }
      } else {
        const step = Math.min(dist, speed * dt);
        ch.x += (dx / dist) * step;
        ch.y += (dy / dist) * step;
        ch.floor += (df / dist) * step;
        ch.facing = dx - dy >= 0 ? 1 : -1;
        ch.walkPhase += dt * 10.5;
        ch.activity = 'walking';
      }
    } else {
      ch.pauseTimer -= dt;
      if (ch.pauseTimer <= 0) {
        const goHome =
          Math.hypot(ch.x - ch.homeWaypoint.x, ch.y - ch.homeWaypoint.y) > 0.35 ||
          Math.abs(ch.floor - ch.homeWaypoint.floor) > 0.1;
        if (goHome) {
          assignWaypoint(ch, ch.homeWaypoint);
        } else if (ch.status !== 'running' || Math.random() < 0.36) {
          const pick = roamTargets[Math.floor(Math.random() * roamTargets.length)];
          assignWaypoint(ch, pick);
        } else {
          ch.pauseTimer = 5 + Math.random() * 4;
        }
      }
    }
  }
}

interface Proj {
  ox: number;
  oy: number;
  tw: number;
  th: number;
  fh: number;
  sc: number;
}

function project(gx: number, gy: number, floor: number, pr: Proj): [number, number] {
  return [
    pr.ox + (gx - gy) * (pr.tw / 2),
    pr.oy + (gx + gy) * (pr.th / 2) - floor * pr.fh,
  ];
}

function poly(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, fill?: string, stroke?: string, lw = 0.7) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  gw: number,
  gd: number,
  gz: number,
  gh: number,
  floor: number,
  pr: Proj,
  topCol: string,
  leftCol: string,
  rightCol: string,
  strokeCol?: string
) {
  const f = floor + gz / FLOOR_HEIGHT_PX;
  const fTop = floor + (gz + gh) / FLOOR_HEIGHT_PX;
  const p0 = project(gx, gy, fTop, pr);
  const p1 = project(gx + gw, gy, fTop, pr);
  const p2 = project(gx + gw, gy + gd, fTop, pr);
  const p3 = project(gx, gy + gd, fTop, pr);
  const b1 = project(gx + gw, gy, f, pr);
  const b2 = project(gx + gw, gy + gd, f, pr);
  const b3 = project(gx, gy + gd, f, pr);

  poly(ctx, [p3, p2, b2, b3], leftCol, strokeCol, 0.65);
  poly(ctx, [p2, p1, b1, b2], rightCol, strokeCol, 0.65);
  poly(ctx, [p0, p1, p2, p3], topCol, strokeCol, 0.65);
}

function drawBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number, p: OfficePalette, t: number) {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, p.skyTop);
  grad.addColorStop(1, p.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural dot grid for studio polish
  ctx.fillStyle = p.id === 'midnight-studio' ? 'rgba(148,163,184,0.08)' : 'rgba(71,85,105,0.06)';
  for (let gx = 20; gx < width; gx += 36) {
    for (let gy = 20; gy < height; gy += 36) {
      ctx.fillRect(gx, gy, 1.4, 1.4);
    }
  }

  // Horizon radial glow
  const rad = ctx.createRadialGradient(width * 0.52, height * 0.42, 40, width * 0.5, height * 0.5, width * 0.58);
  rad.addColorStop(0, p.glow);
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, width, height);

  // Twinkling stars in Midnight Studio
  if (p.id === 'midnight-studio') {
    for (let i = 0; i < 24; i++) {
      const sx = ((i * 197) % width);
      const sy = ((i * 83) % Math.round(height * 0.65));
      const a = 0.25 + 0.35 * Math.sin(t * 1.8 + i * 2.1);
      ctx.fillStyle = `rgba(226,232,240,${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, i % 3 === 0 ? 1.4 : 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlant(ctx: CanvasRenderingContext2D, gx: number, gy: number, floor: number, pr: Proj, p: OfficePalette) {
  const [sx, sy] = project(gx, gy, floor, pr);
  const s = pr.sc;
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(sx, sy + 2 * s, 11 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  drawIsoBox(ctx, gx - 0.19, gy - 0.19, 0.38, 0.38, 0, 14, floor, pr, '#5c3a21', p.plantPot, '#7c2d12', 'rgba(0,0,0,0.12)');
  // Botanical stem
  ctx.strokeStyle = '#5c3a21';
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 12 * s);
  ctx.lineTo(sx, sy - 23 * s);
  ctx.stroke();
  // Layered foliage
  ctx.fillStyle = p.plantLeafDark;
  ctx.beginPath();
  ctx.arc(sx + 5 * s, sy - 22 * s, 8 * s, 0, Math.PI * 2);
  ctx.arc(sx - 5 * s, sy - 20 * s, 7.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.plantLeaf;
  ctx.beginPath();
  ctx.arc(sx - 6 * s, sy - 26 * s, 8.2 * s, 0, Math.PI * 2);
  ctx.arc(sx + 6 * s, sy - 27 * s, 7.8 * s, 0, Math.PI * 2);
  ctx.arc(sx, sy - 33 * s, 10 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.plantLeafHi;
  ctx.beginPath();
  ctx.arc(sx - 2 * s, sy - 36 * s, 4.2 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawChair(ctx: CanvasRenderingContext2D, gx: number, gy: number, floor: number, pr: Proj, p: OfficePalette, facingBack = false) {
  const s = pr.sc;
  const [sx, sy] = project(gx, gy, floor, pr);
  // Subtle wheel star base
  ctx.strokeStyle = p.metal;
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.moveTo(sx - 7 * s, sy + 1 * s); ctx.lineTo(sx + 7 * s, sy - 1 * s);
  ctx.moveTo(sx - 4 * s, sy - 3 * s); ctx.lineTo(sx + 4 * s, sy + 3 * s);
  ctx.stroke();
  // Stem
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx, sy - 9 * s);
  ctx.stroke();
  // Seat cushion
  drawIsoBox(ctx, gx - 0.21, gy - 0.21, 0.42, 0.42, 9, 3.5, floor, pr, p.chair, p.chairBack, '#0f172a');
  // Ergonomic backrest
  if (facingBack) {
    drawIsoBox(ctx, gx - 0.19, gy - 0.21, 0.38, 0.08, 12.5, 14, floor, pr, p.chair, p.chairBack, '#0f172a');
  } else {
    drawIsoBox(ctx, gx - 0.19, gy + 0.14, 0.38, 0.08, 12.5, 14, floor, pr, p.chair, p.chairBack, '#0f172a');
  }
}

function drawDeskWithMonitors(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  gw: number,
  gd: number,
  floor: number,
  pr: Proj,
  p: OfficePalette,
  t: number,
  dual = true,
  hasLamp = false
) {
  const s = pr.sc;
  // Soft desk floor shadow
  const sh0 = project(gx + 0.05, gy + 0.05, floor, pr);
  const sh1 = project(gx + gw + 0.08, gy + 0.05, floor, pr);
  const sh2 = project(gx + gw + 0.08, gy + gd + 0.08, floor, pr);
  const sh3 = project(gx + 0.05, gy + gd + 0.08, floor, pr);
  poly(ctx, [sh0, sh1, sh2, sh3], p.shadow);

  // Under-desk PC tower
  drawIsoBox(ctx, gx + gw - 0.36, gy + 0.18, 0.26, 0.48, 0, 15, floor, pr, '#334155', '#0f172a', '#1e293b', '#475569');
  // Slender steel desk legs
  drawIsoBox(ctx, gx + 0.05, gy + 0.05, 0.07, 0.07, 0, 20, floor, pr, p.metal, p.metal, '#1e293b');
  drawIsoBox(ctx, gx + gw - 0.12, gy + 0.05, 0.07, 0.07, 0, 20, floor, pr, p.metal, p.metal, '#1e293b');
  drawIsoBox(ctx, gx + 0.05, gy + gd - 0.12, 0.07, 0.07, 0, 20, floor, pr, p.metal, p.metal, '#1e293b');
  drawIsoBox(ctx, gx + gw - 0.12, gy + gd - 0.12, 0.07, 0.07, 0, 20, floor, pr, p.metal, p.metal, '#1e293b');
  // Beveled tabletop
  drawIsoBox(ctx, gx, gy, gw, gd, 20, 4, floor, pr, p.deskTop, p.deskSide, p.deskDark, 'rgba(0,0,0,0.14)');
  // Desk mat + keyboard
  drawIsoBox(ctx, gx + gw * 0.2, gy + gd * 0.54, gw * 0.54, 0.26, 24, 0.9, floor, pr, '#334155', '#1e293b', '#0f172a');
  // Tiny coffee mug
  drawIsoBox(ctx, gx + gw - 0.28, gy + gd - 0.28, 0.11, 0.11, 24, 4.5, floor, pr, '#f8fafc', '#e2e8f0', '#cbd5e1');

  // Dual or single monitors on slim stands
  const pulse = 0.65 + 0.35 * Math.sin(t * 2.6 + gx * 1.3);
  const count = dual ? 2 : 1;
  for (let m = 0; m < count; m++) {
    const mx = gx + (dual ? 0.18 + m * 0.62 : gw * 0.32);
    drawIsoBox(ctx, mx + 0.18, gy + 0.12, 0.12, 0.12, 24, 6, floor, pr, '#475569', '#334155', '#1e293b');
    drawIsoBox(ctx, mx, gy + 0.12, 0.48, 0.06, 29, 17, floor, pr, '#0f172a', '#1e293b', '#020617', p.screenGlow);
    const [scx, scy] = project(mx + 0.24, gy + 0.18, floor + 37.5 / FLOOR_HEIGHT_PX, pr);
    ctx.fillStyle = `rgba(56, 189, 248, ${(0.55 * pulse).toFixed(2)})`;
    ctx.fillRect(scx - 7 * s, scy - 4 * s, 14 * s, 2 * s);
    ctx.fillStyle = `rgba(52, 211, 153, ${(0.55 * pulse).toFixed(2)})`;
    ctx.fillRect(scx - 7 * s, scy - 0.5 * s, 9 * s, 2 * s);
    ctx.fillStyle = `rgba(251, 191, 36, ${(0.45 * pulse).toFixed(2)})`;
    ctx.fillRect(scx - 7 * s, scy + 3 * s, 11 * s, 1.8 * s);
  }

  // Optional warm architectural desk lamp
  if (hasLamp) {
    const [lx, ly] = project(gx + 0.18, gy + 0.2, floor + 24 / FLOOR_HEIGHT_PX, pr);
    ctx.strokeStyle = p.metal;
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(lx, ly); ctx.lineTo(lx - 2 * s, ly - 15 * s); ctx.lineTo(lx + 6 * s, ly - 18 * s);
    ctx.stroke();
    ctx.fillStyle = p.id === 'midnight-studio' ? '#fde047' : '#fef08a';
    ctx.beginPath();
    ctx.arc(lx + 6 * s, ly - 17 * s, 3.2 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ergonomic swivel chair facing desk
  drawChair(ctx, gx + gw * 0.48, gy + gd + 0.28, floor, pr, p, false);
}

function drawConferenceTable(ctx: CanvasRenderingContext2D, gx: number, gy: number, floor: number, pr: Proj, p: OfficePalette, t: number) {
  const s = pr.sc;
  const gw = 2.6;
  const gd = 1.25;
  // Back row of chairs first for correct depth layering
  drawChair(ctx, gx + 0.55, gy - 0.34, floor, pr, p, true);
  drawChair(ctx, gx + 1.3, gy - 0.34, floor, pr, p, true);
  drawChair(ctx, gx + 2.05, gy - 0.34, floor, pr, p, true);

  // Twin pedestal architectural legs (NOT a solid brick!)
  drawIsoBox(ctx, gx + 0.45, gy + 0.42, 0.24, 0.4, 0, 17, floor, pr, p.metal, p.metal, '#0f172a');
  drawIsoBox(ctx, gx + gw - 0.69, gy + 0.42, 0.24, 0.4, 0, 17, floor, pr, p.metal, p.metal, '#0f172a');
  // Soft shadow underneath table
  const sh0 = project(gx + 0.1, gy + 0.1, floor, pr);
  const sh1 = project(gx + gw, gy + 0.1, floor, pr);
  const sh2 = project(gx + gw, gy + gd, floor, pr);
  const sh3 = project(gx + 0.1, gy + gd, floor, pr);
  poly(ctx, [sh0, sh1, sh2, sh3], p.shadow);

  // Sleek beveled wooden conference tabletop
  drawIsoBox(ctx, gx, gy, gw, gd, 17, 4, floor, pr, p.deskTop, p.deskSide, p.deskDark, 'rgba(0,0,0,0.14)');
  // Center frosted-glass inlay strip
  drawIsoBox(ctx, gx + 0.22, gy + 0.44, gw - 0.44, 0.36, 21, 0.7, floor, pr, 'rgba(186,230,253,0.52)', p.glassEdge, p.glassEdge);
  // Two sleek open laptops + water carafe centerpiece
  drawIsoBox(ctx, gx + 0.38, gy + 0.16, 0.34, 0.24, 21, 1.2, floor, pr, '#cbd5e1', '#64748b', '#475569');
  drawIsoBox(ctx, gx + 0.38, gy + 0.14, 0.34, 0.04, 22, 9, floor, pr, '#1e293b', '#38bdf8', '#0f172a');
  drawIsoBox(ctx, gx + 1.88, gy + 0.84, 0.34, 0.24, 21, 1.2, floor, pr, '#cbd5e1', '#64748b', '#475569');
  drawIsoBox(ctx, gx + 1.88, gy + 0.84, 0.34, 0.04, 22, 9, floor, pr, '#1e293b', '#34d399', '#0f172a');
  // Centerpiece tiny succulent
  const [cx, cy] = project(gx + 1.3, gy + 0.62, floor + 22 / FLOOR_HEIGHT_PX, pr);
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.arc(cx, cy - 3 * s, 4 * s, 0, Math.PI * 2);
  ctx.fill();
  const glowA = 0.12 + 0.06 * Math.sin(t * 1.5);
  ctx.fillStyle = `rgba(56,189,248,${glowA.toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 1 * s, 14 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Front row of chairs
  drawChair(ctx, gx + 0.55, gy + gd + 0.32, floor, pr, p, false);
  drawChair(ctx, gx + 1.3, gy + gd + 0.32, floor, pr, p, false);
  drawChair(ctx, gx + 2.05, gy + gd + 0.32, floor, pr, p, false);
}

function drawServerRack(ctx: CanvasRenderingContext2D, gx: number, gy: number, floor: number, pr: Proj, t: number) {
  const s = pr.sc;
  drawIsoBox(ctx, gx, gy, 0.78, 0.58, 0, 62, floor, pr, '#334155', '#0f172a', '#1e293b', '#475569');
  for (let r = 0; r < 6; r++) {
    const z = 8 + r * 8.5;
    const [lx, ly] = project(gx + 0.16, gy + 0.59, floor + z / FLOOR_HEIGHT_PX, pr);
    // Horizontal bay divider
    const [rx, ry] = project(gx + 0.68, gy + 0.59, floor + z / FLOOR_HEIGHT_PX, pr);
    ctx.strokeStyle = 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 0.8 * s;
    ctx.beginPath(); ctx.moveTo(lx, ly + 4 * s); ctx.lineTo(rx, ry + 4 * s); ctx.stroke();
    // Status LEDs
    const on = Math.sin(t * 5 + r * 1.9) > -0.25;
    ctx.fillStyle = on ? (r === 2 ? '#f59e0b' : r === 4 ? '#38bdf8' : '#10b981') : '#334155';
    ctx.fillRect(lx, ly, 4.2 * s, 2.8 * s);
    ctx.fillRect(lx + 7 * s, ly, 4.2 * s, 2.8 * s);
  }
}

function drawEspressoBar(ctx: CanvasRenderingContext2D, gx: number, gy: number, floor: number, pr: Proj, p: OfficePalette, t: number) {
  const s = pr.sc;
  // Wood cabinet + marble top
  drawIsoBox(ctx, gx, gy, 1.8, 0.68, 0, 22, floor, pr, '#f1f5f9', p.deskSide, p.deskDark, 'rgba(0,0,0,0.12)');
  // Brushed red espresso machine
  drawIsoBox(ctx, gx + 0.25, gy + 0.12, 0.48, 0.36, 22, 16, floor, pr, '#cbd5e1', '#dc2626', '#991b1b');
  // Mini fridge beside bar
  drawIsoBox(ctx, gx + 1.25, gy + 0.12, 0.44, 0.42, 22, 24, floor, pr, '#e2e8f0', '#cbd5e1', '#94a3b8');
  // Animated rising coffee steam
  const [sx, sy] = project(gx + 0.92, gy + 0.32, floor + 26 / FLOOR_HEIGHT_PX, pr);
  ctx.strokeStyle = p.id === 'midnight-studio' ? 'rgba(226,232,240,0.5)' : 'rgba(100,116,139,0.42)';
  ctx.lineWidth = 1.4 * s;
  for (let i = 0; i < 2; i++) {
    const drift = ((t * 14 + i * 10) % 18) * s;
    ctx.beginPath();
    ctx.moveTo(sx + i * 6 * s, sy - drift);
    ctx.quadraticCurveTo(sx + (i * 6 + 3) * s, sy - drift - 5 * s, sx + (i * 6 - 1) * s, sy - drift - 10 * s);
    ctx.stroke();
  }
}

function drawSofaLounge(ctx: CanvasRenderingContext2D, gx: number, gy: number, floor: number, pr: Proj, p: OfficePalette) {
  // Area rug with border
  const r0 = project(gx - 0.3, gy - 0.25, floor, pr);
  const r1 = project(gx + 2.35, gy - 0.25, floor, pr);
  const r2 = project(gx + 2.35, gy + 1.85, floor, pr);
  const r3 = project(gx - 0.3, gy + 1.85, floor, pr);
  poly(ctx, [r0, r1, r2, r3], p.rugF1, p.rugF1Trim, 1.2);

  // Sofa seat + backrest + armrests
  drawIsoBox(ctx, gx, gy, 1.9, 0.68, 0, 11, floor, pr, p.sofa, p.sofaShade, '#0f172a');
  drawIsoBox(ctx, gx, gy, 1.9, 0.2, 11, 13, floor, pr, p.sofa, p.sofaShade, '#0f172a');
  drawIsoBox(ctx, gx, gy, 0.18, 0.68, 11, 7, floor, pr, p.sofa, p.sofaShade, '#0f172a');
  drawIsoBox(ctx, gx + 1.72, gy, 0.18, 0.68, 11, 7, floor, pr, p.sofa, p.sofaShade, '#0f172a');
  // Two accent throw pillows
  drawIsoBox(ctx, gx + 0.25, gy + 0.22, 0.28, 0.18, 11, 8, floor, pr, p.pillow, p.pillow, '#d97706');
  drawIsoBox(ctx, gx + 1.32, gy + 0.22, 0.28, 0.18, 11, 8, floor, pr, '#f8fafc', '#cbd5e1', '#94a3b8');
  // Coffee table
  drawIsoBox(ctx, gx + 0.36, gy + 1.0, 1.18, 0.54, 0, 9.5, floor, pr, p.deskTop, p.deskSide, p.deskDark, 'rgba(0,0,0,0.12)');
  drawIsoBox(ctx, gx + 0.62, gy + 1.14, 0.34, 0.24, 9.5, 1.2, floor, pr, '#f8fafc', '#38bdf8', '#0284c7');
}

function drawWallBoard(ctx: CanvasRenderingContext2D, gx: number, gy: number, gw: number, floor: number, pr: Proj, p: OfficePalette, isTv: boolean, t: number) {
  const s = pr.sc;
  drawIsoBox(ctx, gx, gy, gw, 0.08, 28, 28, floor, pr, '#334155', isTv ? '#0f172a' : '#f8fafc', '#475569', p.wallTrim);
  const [cx, cy] = project(gx + gw * 0.5, gy + 0.09, floor + 42 / FLOOR_HEIGHT_PX, pr);
  if (isTv) {
    // Live animated dashboard bar chart on boardroom TV
    const bars = [0.45, 0.72, 0.58, 0.88, 0.66];
    const cols = ['#38bdf8', '#34d399', '#fbbf24', '#a78bfa', '#f472b6'];
    bars.forEach((bh, i) => {
      const h = (7 + bh * 10 + Math.sin(t * 2 + i) * 1.6) * s;
      ctx.fillStyle = cols[i];
      ctx.fillRect(cx + (-18 + i * 8) * s, cy + 7 * s - h, 5 * s, h);
    });
  } else {
    // Kanban sticky notes on whiteboard
    const notes = ['#fde047', '#38bdf8', '#4ade80', '#fb7185', '#c084fc', '#fb923c'];
    notes.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(cx + (-15 + (i % 3) * 11) * s, cy + (-7 + Math.floor(i / 3) * 9) * s, 7 * s, 6 * s);
    });
  }
}

interface PendingLabel {
  id: string;
  text: string;
  anchorX: number;
  anchorY: number;
  x: number;
  y: number;
  w: number;
  h: number;
  selected: boolean;
  running: boolean;
}

function drawCharacter(
  ctx: CanvasRenderingContext2D,
  ch: OfficeCharacter,
  pr: Proj,
  p: OfficePalette,
  t: number,
  selected: boolean,
  labels: PendingLabel[]
) {
  const s = pr.sc;
  const [sx, sy] = project(ch.x, ch.y, ch.floor, pr);
  ch.hitX = sx;
  ch.hitY = sy - 20 * s;

  const isWalking = ch.activity === 'walking';
  const isTyping = ch.activity === 'typing' || ch.activity === 'auditing';
  const bob = (isWalking ? Math.abs(Math.sin(ch.walkPhase)) * 3.6 : isTyping ? Math.sin(t * 7 + ch.walkPhase) * 0.8 : Math.sin(t * 2 + ch.walkPhase) * 0.6) * s;
  const legSwing = isWalking ? Math.sin(ch.walkPhase) * 5.8 : 0;
  const armSwing = isWalking ? -Math.sin(ch.walkPhase) * 5.0 : isTyping ? Math.sin(t * 12) * 2.2 : 0;

  // Ground contact shadow + live/selected ring
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(sx, sy + 2 * s, 11 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  if (selected || ch.status === 'running') {
    ctx.strokeStyle = selected ? '#f59e0b' : '#10b981';
    ctx.lineWidth = (selected ? 2.4 : 1.7) * s;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2 * s, (selected ? 16 : 13.5) * s, (selected ? 7.5 : 6) * s, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(sx, sy - bob);
  ctx.scale(ch.facing * s, s);

  // Articulated legs + shoes
  ctx.strokeStyle = ch.pants;
  ctx.lineWidth = 4.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, -12);
  ctx.lineTo(-3 + legSwing, -1);
  ctx.moveTo(3, -12);
  ctx.lineTo(3 - legSwing, -1);
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-5 + legSwing, -2, 5.2, 2.5);
  ctx.fillRect(1 - legSwing, -2, 5.2, 2.5);

  // Tailored torso jacket/shirt using agent custom_color
  ctx.fillStyle = ch.shirt;
  ctx.beginPath();
  ctx.roundRect(-7.5, -28, 15, 17, 4.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.beginPath();
  ctx.roundRect(-5, -27, 5, 14, 2.5);
  ctx.fill();

  // Back arm
  ctx.strokeStyle = ch.shirt;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-6, -24);
  ctx.lineTo(-8.5 - armSwing * 0.6, -15);
  ctx.stroke();

  // Front arm (holding white coffee cup during break)
  ctx.beginPath();
  ctx.moveTo(6, -24);
  ctx.lineTo(9.5 + armSwing * 0.7, ch.activity === 'coffee' ? -20 : -15);
  ctx.stroke();
  if (ch.activity === 'coffee') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(8.5, -24, 5, 5.5);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(9.2, -24, 3.6, 1.5);
  }

  // Head
  ctx.fillStyle = ch.skin;
  ctx.beginPath();
  ctx.arc(0, -35.5, 7.6, 0, Math.PI * 2);
  ctx.fill();

  // Hair cap
  ctx.fillStyle = ch.hair;
  ctx.beginPath();
  ctx.arc(0, -37.8, 7.8, Math.PI * 0.92, Math.PI * 2.08);
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(1.8, -36.5, 1.8, 2.2);
  ctx.fillRect(5.0, -36.5, 1.5, 2.2);

  // Role accessories
  if (ch.accessory === 'crown') {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(-5.5, -43); ctx.lineTo(-4.5, -49.5); ctx.lineTo(0, -45); ctx.lineTo(4.5, -49.5); ctx.lineTo(5.5, -43);
    ctx.closePath();
    ctx.fill();
  } else if (ch.accessory === 'headset') {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -36.5, 8.6, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-7.5, -35, 2.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (ch.accessory === 'glasses') {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(1, -38, 4.2, 3.2);
  } else if (ch.accessory === 'cap') {
    ctx.fillStyle = '#881337';
    ctx.beginPath();
    ctx.roundRect(-7.5, -44, 17, 4.4, 2);
    ctx.fill();
  } else if (ch.accessory === 'badge') {
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(1, -24, 3.5, 4.5);
  }
  ctx.restore();

  const emoji =
    ch.activity === 'walking' ? '🚶' :
    ch.activity === 'coffee' ? '☕' :
    ch.activity === 'meeting' ? '🗣️' :
    ch.activity === 'auditing' ? '🔍' :
    ch.activity === 'typing' ? '💻' : '💤';
  const text = `${emoji} ${ch.name}`;
  ctx.font = '600 10px system-ui, -apple-system, sans-serif';
  const tw = ctx.measureText(text).width + 12;
  const th = 16;
  labels.push({
    id: ch.id,
    text,
    anchorX: sx,
    anchorY: sy - 50 * s - bob,
    x: sx - tw / 2,
    y: sy - 66 * s - bob,
    w: tw,
    h: th,
    selected,
    running: ch.status === 'running',
  });
}

function drawResolvedLabels(ctx: CanvasRenderingContext2D, labels: PendingLabel[], p: OfficePalette, width: number) {
  // Sort top-to-bottom and resolve overlaps iteratively so zero pills ever collide
  const sorted = [...labels].sort((a, b) => a.y - b.y);
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i];
      a.x = Math.max(8, Math.min(width - a.w - 8, a.x));
      a.y = Math.max(8, a.y);
      for (let j = 0; j < i; j++) {
        const b = sorted[j];
        const overlapX = a.x < b.x + b.w + 4 && a.x + a.w + 4 > b.x;
        const overlapY = a.y < b.y + b.h + 3 && a.y + a.h + 3 > b.y;
        if (overlapX && overlapY) {
          if (b.y - a.h - 4 > 8) {
            a.y = b.y - a.h - 4;
          } else {
            a.y = b.y + b.h + 4;
          }
        }
      }
    }
  }

  ctx.font = '600 10px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  for (const lb of sorted) {
    // Subtle leader tick when pill was nudged away from character head
    const cx = lb.x + lb.w / 2;
    const cy = lb.y + lb.h;
    if (Math.hypot(cx - lb.anchorX, cy - lb.anchorY) > 22) {
      ctx.strokeStyle = p.id === 'midnight-studio' ? 'rgba(148,163,184,0.45)' : 'rgba(100,116,139,0.40)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(lb.anchorX, lb.anchorY);
      ctx.lineTo(cx, cy);
      ctx.stroke();
    }
    ctx.fillStyle = p.pillBg;
    ctx.strokeStyle = lb.selected ? '#f59e0b' : lb.running ? '#10b981' : 'rgba(100,116,139,0.38)';
    ctx.lineWidth = lb.selected ? 1.6 : 1;
    ctx.beginPath();
    ctx.roundRect(lb.x, lb.y, lb.w, lb.h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.ink;
    ctx.fillText(lb.text, lb.x + 6, lb.y + lb.h / 2 + 0.5);
  }
}

function drawFloorSlab(
  ctx: CanvasRenderingContext2D,
  floor: number,
  w: number,
  d: number,
  pr: Proj,
  p: OfficePalette,
  tileA: string,
  tileB: string,
  tagText: string
) {
  // Architectural slab edge
  drawIsoBox(ctx, 0, 0, w, d, -14, 14, floor, pr, tileA, p.slabEdgeLeft, p.slabEdgeRight, 'rgba(0,0,0,0.08)');
  // Subtle parquet / tile checkerboard
  for (let gx = 0; gx < w; gx++) {
    for (let gy = 0; gy < d; gy++) {
      const a = project(gx, gy, floor, pr);
      const b = project(gx + 1, gy, floor, pr);
      const c = project(gx + 1, gy + 1, floor, pr);
      const e = project(gx, gy + 1, floor, pr);
      poly(ctx, [a, b, c, e], (gx + gy) % 2 === 0 ? tileA : tileB, 'rgba(100,116,139,0.11)', 0.55);
    }
  }
  // Cutaway back walls
  drawIsoBox(ctx, 0, 0, w, 0.14, 0, 74, floor, pr, p.wallTrim, p.wallLeft, p.wallRight);
  drawIsoBox(ctx, 0, 0, 0.14, d, 0, 74, floor, pr, p.wallTrim, p.wallRight, p.wallLeft);
  // Panoramic recessed windows with mullions & sheen (skip TV bay on F2 & whiteboard bay on F1)
  for (let wx = 0.8; wx < w - 1.2; wx += 2.2) {
    if (floor === 1 && wx > 2.8 && wx < 5.5) continue;
    if (floor === 0 && wx > 4.8 && wx < 6.8) continue;
    drawIsoBox(ctx, wx, 0.02, 1.55, 0.13, 18, 42, floor, pr, p.wallTrim, p.windowSky, p.windowSkyLow, p.glassEdge);
    const g0 = project(wx + 0.15, 0.16, floor + 56 / FLOOR_HEIGHT_PX, pr);
    const g1 = project(wx + 0.55, 0.16, floor + 56 / FLOOR_HEIGHT_PX, pr);
    const g2 = project(wx + 0.25, 0.16, floor + 22 / FLOOR_HEIGHT_PX, pr);
    poly(ctx, [g0, g1, g2], 'rgba(255,255,255,0.28)');
  }

  // Sleek architectural floor tag placed cleanly OUTSIDE left corner (zero overlap!)
  const [cornerX, cornerY] = project(0, d, floor, pr);
  ctx.font = '700 9.5px system-ui, -apple-system, sans-serif';
  const tw = ctx.measureText(tagText).width + 14;
  const tx = Math.max(12, cornerX - tw - 24);
  const ty = cornerY - 12;
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(tx + tw, ty + 8.5);
  ctx.lineTo(cornerX - 2, cornerY - 3);
  ctx.stroke();
  ctx.fillStyle = p.pillBg;
  ctx.strokeStyle = p.accent;
  ctx.beginPath();
  ctx.roundRect(tx, ty, tw, 17, 8.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = p.accent;
  ctx.textBaseline = 'middle';
  ctx.fillText(tagText, tx + 7, ty + 8.8);
}

function drawStaircase(ctx: CanvasRenderingContext2D, pr: Proj, p: OfficePalette) {
  const s = pr.sc;
  const steps = 9;
  const bPt = project(STAIR_BOTTOM.x, STAIR_BOTTOM.y, 0.05, pr);
  const tPt = project(STAIR_TOP.x, STAIR_TOP.y, 0.94, pr);
  // Steel stringer beam
  ctx.strokeStyle = p.metal;
  ctx.lineWidth = 4.2 * s;
  ctx.beginPath();
  ctx.moveTo(bPt[0], bPt[1]);
  ctx.lineTo(tPt[0], tPt[1]);
  ctx.stroke();

  // Floating oak treads
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const gx = STAIR_BOTTOM.x + (STAIR_TOP.x - STAIR_BOTTOM.x) * t;
    const gy = STAIR_BOTTOM.y + (STAIR_TOP.y - STAIR_BOTTOM.y) * t;
    const gz = t * (FLOOR_HEIGHT_PX - 14);
    drawIsoBox(ctx, gx - 0.36, gy - 0.3, 0.85, 0.5, gz, 6, 0, pr, p.deskTop, p.deskSide, p.deskDark, 'rgba(0,0,0,0.18)');
  }

  // Handrail line
  ctx.strokeStyle = p.glassEdge;
  ctx.lineWidth = 1.8 * s;
  ctx.beginPath();
  ctx.moveTo(bPt[0], bPt[1] - 22 * s);
  ctx.lineTo(tPt[0], tPt[1] - 22 * s);
  ctx.stroke();
}

export function renderVirtualOffice(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: OfficePalette,
  characters: OfficeCharacter[],
  floorFilter: FloorFilter,
  timeSec: number,
  selectedId: string | null
): void {
  drawBackdrop(ctx, width, height, palette, timeSec);

  // Compute exact crisp scale & origin so the entire building fits symmetrically with breathing room
  const sc = floorFilter === 'both'
    ? Math.min(width / 790, height / 490)
    : Math.min(width / 740, height / 380);
  const pr: Proj = {
    sc,
    tw: BASE_TILE_W * sc,
    th: BASE_TILE_H * sc,
    fh: FLOOR_HEIGHT_PX * sc,
    ox: width * 0.49,
    oy: floorFilter === 'both' ? height * 0.57 : floorFilter === 'f2' ? height * 0.68 : height * 0.30,
  };

  const showF1 = floorFilter === 'both' || floorFilter === 'f1';
  const showF2 = floorFilter === 'both' || floorFilter === 'f2';
  const labels: PendingLabel[] = [];

  // Floating ground diorama shadow beneath Floor 1
  if (showF1) {
    ctx.save();
    ctx.globalAlpha = 0.20;
    const s0 = project(0.2, 0.2, -0.15, pr);
    const s1 = project(GRID_W + 0.3, 0.2, -0.15, pr);
    const s2 = project(GRID_W + 0.3, GRID_D + 0.3, -0.15, pr);
    const s3 = project(0.2, GRID_D + 0.3, -0.15, pr);
    poly(ctx, [s0, s1, s2, s3], '#000');
    ctx.restore();
  }

  // --- FLOOR 1: Dev Wing, QA/Security Lab, Espresso Bar & Lounge ---
  if (showF1) {
    drawFloorSlab(ctx, 0, GRID_W, GRID_D, pr, palette, palette.f1FloorA, palette.f1FloorB, 'F1 · DEV, QA & LOUNGE');
    drawWallBoard(ctx, 5.95, 0.12, 1.35, 0, pr, palette, false, timeSec);
    drawDeskWithMonitors(ctx, 0.9, 1.35, 1.65, 0.85, 0, pr, palette, timeSec, true, true);
    drawDeskWithMonitors(ctx, 2.9, 1.35, 1.65, 0.85, 0, pr, palette, timeSec, true, false);
    drawDeskWithMonitors(ctx, 0.9, 3.75, 1.65, 0.85, 0, pr, palette, timeSec, true, false);
    drawDeskWithMonitors(ctx, 2.9, 4.25, 1.65, 0.85, 0, pr, palette, timeSec, true, true);
    drawServerRack(ctx, 5.15, 0.72, 0, pr, timeSec);
    drawEspressoBar(ctx, 7.5, 0.88, 0, pr, palette, timeSec);
    drawSofaLounge(ctx, 7.15, 4.35, 0, pr, palette);
    drawPlant(ctx, 0.55, 6.25, 0, pr, palette);
    drawPlant(ctx, 9.45, 0.75, 0, pr, palette);

    characters
      .filter((c) => c.floor < 0.5)
      .sort((a, b) => a.x + a.y - (b.x + b.y))
      .forEach((c) => drawCharacter(ctx, c, pr, palette, timeSec, c.id === selectedId, labels));
  }

  // Diagonal staircase & slender structural columns connecting Floor 1 <-> Floor 2
  if (floorFilter === 'both') {
    drawStaircase(ctx, pr, palette);
    drawIsoBox(ctx, 0.22, 6.55, 0.16, 0.16, 0, FLOOR_HEIGHT_PX - 14, 0, pr, palette.metal, palette.metal, '#0f172a');
    drawIsoBox(ctx, 9.52, 0.3, 0.16, 0.16, 0, FLOOR_HEIGHT_PX - 14, 0, pr, palette.metal, palette.metal, '#0f172a');
  }

  // --- FLOOR 2: CEO Penthouse, Executive Boardroom, Growth War Room ---
  if (showF2) {
    if (floorFilter === 'both') {
      ctx.save();
      ctx.globalAlpha = 0.14;
      const m0 = project(0.2, 0.2, 0.02, pr);
      const m1 = project(GRID_W, 0.2, 0.02, pr);
      const m2 = project(GRID_W, GRID_D - 1.0, 0.02, pr);
      const m3 = project(0.2, GRID_D - 1.0, 0.02, pr);
      poly(ctx, [m0, m1, m2, m3], '#000');
      ctx.restore();
    }
    drawFloorSlab(ctx, 1, GRID_W, GRID_D - 1.0, pr, palette, palette.f2FloorA, palette.f2FloorB, 'F2 · CEO, BOARDROOM & GROWTH');
    // Boardroom area rug
    const rg0 = project(3.55, 2.7, 1, pr);
    const rg1 = project(7.0, 2.7, 1, pr);
    const rg2 = project(7.0, 5.25, 1, pr);
    const rg3 = project(3.55, 5.25, 1, pr);
    poly(ctx, [rg0, rg1, rg2, rg3], palette.rugF2, palette.rugF2Trim, 1.1);

    // Executive roadmap TV mounted on center solid wall bay
    drawWallBoard(ctx, 3.85, 0.12, 1.85, 1, pr, palette, true, timeSec);
    // CEO Penthouse desk & Growth War Room desk
    drawDeskWithMonitors(ctx, 1.15, 1.15, 1.9, 0.9, 1, pr, palette, timeSec, true, true);
    drawDeskWithMonitors(ctx, 7.1, 1.15, 1.85, 0.85, 1, pr, palette, timeSec, true, true);
    // Realistic Executive Conference Table + 6 surrounding chairs
    drawConferenceTable(ctx, 3.95, 3.3, 1, pr, palette, timeSec);
    drawPlant(ctx, 0.55, 5.0, 1, pr, palette);
    drawPlant(ctx, 9.25, 4.75, 1, pr, palette);

    characters
      .filter((c) => c.floor >= 0.5)
      .sort((a, b) => a.x + a.y - (b.x + b.y))
      .forEach((c) => drawCharacter(ctx, c, pr, palette, timeSec, c.id === selectedId, labels));

    // Sleek glass balustrade along front mezzanine edge (drawn after characters so rail sits in front)
    drawIsoBox(ctx, 0, GRID_D - 1.08, 4.4, 0.07, 0, 20, 1, pr, palette.glassEdge, palette.glassFill, palette.glassFill, palette.glassEdge);
    drawIsoBox(ctx, 5.75, GRID_D - 1.08, 4.25, 0.07, 0, 20, 1, pr, palette.glassEdge, palette.glassFill, palette.glassFill, palette.glassEdge);
  }

  // Final crisp collision-free name pill layer on top of everything
  drawResolvedLabels(ctx, labels, palette, width);
}
