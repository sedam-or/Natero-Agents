export type OfficeThemeId = 'coastal-glass' | 'industrial-loft' | 'midnight-studio';
export type FloorFilter = 'both' | 'f1' | 'f2';
export type CharacterActivity = 'typing' | 'walking' | 'coffee' | 'meeting' | 'auditing' | 'reporting' | 'idle';
export type CharacterPosture = 'standing' | 'sitting' | 'sofa';
export type PersonalityTrait = 'Decisive' | 'Analytical' | 'Creative' | 'Focused' | 'Meticulous' | 'Vigilant' | 'Charismatic';

export interface OfficePalette {
  id: OfficeThemeId;
  label: string;
  skyTop: string;
  skyBottom: string;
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
  asphalt: string;
  asphaltEdge: string;
  lawn: string;
  lawnEdge: string;
  walkway: string;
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
    id: 'coastal-glass', label: 'Coastal Glass',
    skyTop: '#dbeafe', skyBottom: '#f8fafc',
    slabEdgeLeft: '#cbd5e1', slabEdgeRight: '#94a3b8',
    f1FloorA: '#f4efe7', f1FloorB: '#ebe4d8', f2FloorA: '#ecdfd0', f2FloorB: '#e1d3c2',
    wallLeft: '#f8fafc', wallRight: '#e2e8f0', wallTrim: '#94a3b8',
    glassFill: 'rgba(186,230,253,0.34)', glassEdge: 'rgba(14,165,233,0.72)',
    deskTop: '#d4ab7e', deskSide: '#a27951', deskDark: '#6e4e30',
    chair: '#334155', chairBack: '#1e293b', metal: '#475569',
    sofa: '#3b82f6', sofaShade: '#1e40af', pillow: '#fbbf24',
    rugF1: '#dbeafe', rugF1Trim: '#60a5fa', rugF2: '#e2e8f0', rugF2Trim: '#94a3b8',
    asphalt: '#475569', asphaltEdge: '#334155', lawn: '#86efac', lawnEdge: '#22c55e', walkway: '#e2e8f0',
    accent: '#1d4ed8', glow: 'rgba(59,130,246,0.16)', ink: '#0f172a',
    pillBg: 'rgba(255,255,255,0.95)', shadow: 'rgba(15,23,42,0.18)',
    plantLeaf: '#16a34a', plantLeafHi: '#4ade80', plantLeafDark: '#166534', plantPot: '#c2410c',
    windowSky: '#38bdf8', windowSkyLow: '#bae6fd', screenGlow: '#38bdf8',
  },
  'industrial-loft': {
    id: 'industrial-loft', label: 'Industrial Loft',
    skyTop: '#efe5d6', skyBottom: '#d8cbb8',
    slabEdgeLeft: '#a89f91', slabEdgeRight: '#78716c',
    f1FloorA: '#d9d0c7', f1FloorB: '#ccc1b6', f2FloorA: '#bf9b76', f2FloorB: '#ad8964',
    wallLeft: '#eae2d6', wallRight: '#d2c5b4', wallTrim: '#57534e',
    glassFill: 'rgba(254,243,199,0.28)', glassEdge: 'rgba(180,83,9,0.58)',
    deskTop: '#9c6644', deskSide: '#7f5539', deskDark: '#4a2f1d',
    chair: '#292524', chairBack: '#1c1917', metal: '#44403c',
    sofa: '#9a3412', sofaShade: '#7c2d12', pillow: '#fde68a',
    rugF1: '#d6d3d1', rugF1Trim: '#78716c', rugF2: '#e7e5e4', rugF2Trim: '#a8a29e',
    asphalt: '#44403c', asphaltEdge: '#292524', lawn: '#84cc16', lawnEdge: '#4d7c0f', walkway: '#d6d3d1',
    accent: '#c2410c', glow: 'rgba(234,88,12,0.18)', ink: '#1c1917',
    pillBg: 'rgba(255,251,235,0.95)', shadow: 'rgba(28,25,23,0.24)',
    plantLeaf: '#15803d', plantLeafHi: '#4ade80', plantLeafDark: '#14532d', plantPot: '#9a3412',
    windowSky: '#f59e0b', windowSkyLow: '#fde68a', screenGlow: '#fb923c',
  },
  'midnight-studio': {
    id: 'midnight-studio', label: 'Midnight Studio',
    skyTop: '#030712', skyBottom: '#0f172a',
    slabEdgeLeft: '#334155', slabEdgeRight: '#1e293b',
    f1FloorA: '#17223b', f1FloorB: '#121b31', f2FloorA: '#1e2b4a', f2FloorB: '#17223b',
    wallLeft: '#1e293b', wallRight: '#0f172a', wallTrim: '#475569',
    glassFill: 'rgba(56,189,248,0.16)', glassEdge: 'rgba(96,165,250,0.72)',
    deskTop: '#475569', deskSide: '#334155', deskDark: '#1e293b',
    chair: '#64748b', chairBack: '#334155', metal: '#94a3b8',
    sofa: '#2563eb', sofaShade: '#1e3a8a', pillow: '#38bdf8',
    rugF1: '#1e293b', rugF1Trim: '#3b82f6', rugF2: '#172554', rugF2Trim: '#60a5fa',
    asphalt: '#1e293b', asphaltEdge: '#0f172a', lawn: '#166534', lawnEdge: '#14532d', walkway: '#334155',
    accent: '#60a5fa', glow: 'rgba(56,189,248,0.26)', ink: '#f8fafc',
    pillBg: 'rgba(15,23,42,0.92)', shadow: 'rgba(0,0,0,0.50)',
    plantLeaf: '#10b981', plantLeafHi: '#6ee7b7', plantLeafDark: '#065f46', plantPot: '#64748b',
    windowSky: '#0f172a', windowSkyLow: '#1d4ed8', screenGlow: '#38bdf8',
  },
};

export interface OfficeWaypoint {
  id: string;
  floor: 0 | 1;
  x: number;
  y: number;
  activity: CharacterActivity;
  posture: CharacterPosture;
  facing: 1 | -1;
}

export interface OfficeBubble {
  id: number;
  charId: string;
  text: string;
  ttl: number;
  maxTtl: number;
}

export interface OfficeCharacter {
  id: string;
  name: string;
  role: string;
  isBoss: boolean;
  trait: PersonalityTrait;
  hairStyle: 'classic' | 'spiky' | 'bun' | 'parted' | 'curly';
  gesture: 'point' | 'think' | 'wave' | 'sprint' | 'clipboard' | 'scan' | 'pitch';
  walkSpeed: number;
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
  posture: CharacterPosture;
  facing: 1 | -1;
  walkPhase: number;
  pauseTimer: number;
  chatCooldown: number;
  bossReportStage: 0 | 1 | 2; // 0: none, 1: en-route to boss, 2: talking w/ boss
  bossReportTimer: number;
  shirt: string;
  accentTrim: string;
  pants: string;
  skin: string;
  hair: string;
  accessory: 'crown' | 'headset' | 'glasses' | 'badge' | 'cap' | 'none';
  hitX: number;
  hitY: number;
}

interface BoxRect { x0: number; y0: number; x1: number; y1: number; }

export const FLOOR_HEIGHT_PX = 148;
const BASE_TILE_W = 50;
const BASE_TILE_H = 25;
const GRID_W = 10;
const GRID_D = 7;
const RES = 2;

// Single source of truth for furniture geometry & collision footprints
const F1_DESKS = [
  { x: 0.75, y: 1.15, w: 1.65, d: 0.85, lamp: true },
  { x: 2.85, y: 1.15, w: 1.65, d: 0.85, lamp: false },
  { x: 0.75, y: 3.55, w: 1.65, d: 0.85, lamp: false },
  { x: 2.85, y: 3.75, w: 1.65, d: 0.85, lamp: true },
];
const F1_RACK = { x: 4.95, y: 0.65, w: 0.78, d: 0.58 };
const F1_BAR = { x: 7.45, y: 0.7, w: 1.85, d: 0.68 };
const F1_COOLER = { x: 9.25, y: 1.85, w: 0.42, d: 0.42 };
const F1_PRINTER = { x: 1.5, y: 5.75, w: 0.78, d: 0.56 };
const F1_SOFA = { x: 7.35, y: 4.2, w: 1.9, d: 0.68 };
const F1_TABLE = { x: 7.7, y: 5.2, w: 1.2, d: 0.54 };
const F1_STAIR = { x: 5.95, yBottom: 4.55, yTop: 1.65, w: 0.92 };

const F2_CEO = { x: 1.0, y: 1.1, w: 1.85, d: 0.88, lamp: true };
const F2_GROWTH = { x: 7.45, y: 1.1, w: 1.8, d: 0.85, lamp: true };
const F2_BOOK = { x: 0.35, y: 3.1, w: 0.45, d: 1.65 };
const F2_CONF = { x: 2.0, y: 3.25, w: 2.6, d: 1.25 };

const STAIR_BOTTOM = { floor: 0, x: 6.41, y: 4.95 };
const STAIR_RUN_B = { floor: 0, x: 6.41, y: 4.5 };
const STAIR_RUN_T = { floor: 1, x: 6.41, y: 1.65 };
const STAIR_TOP = { floor: 1, x: 6.41, y: 1.15 };

const FRONT_DOOR = { x: 5.2, y: 7.0 };
const SIDE_DOOR = { x: 10.0, y: 3.15 };

const F1_OBSTACLES: BoxRect[] = [
  ...F1_DESKS.map((k) => ({ x0: k.x - 0.12, y0: k.y - 0.12, x1: k.x + k.w + 0.12, y1: k.y + k.d + 0.12 })),
  { x0: F1_RACK.x - 0.12, y0: F1_RACK.y - 0.1, x1: F1_RACK.x + F1_RACK.w + 0.12, y1: F1_RACK.y + F1_RACK.d + 0.12 },
  { x0: F1_BAR.x - 0.12, y0: F1_BAR.y - 0.1, x1: F1_BAR.x + F1_BAR.w + 0.12, y1: F1_BAR.y + F1_BAR.d + 0.12 },
  { x0: F1_COOLER.x - 0.08, y0: F1_COOLER.y - 0.08, x1: F1_COOLER.x + F1_COOLER.w + 0.08, y1: F1_COOLER.y + F1_COOLER.d + 0.08 },
  { x0: F1_PRINTER.x - 0.1, y0: F1_PRINTER.y - 0.1, x1: F1_PRINTER.x + F1_PRINTER.w + 0.1, y1: F1_PRINTER.y + F1_PRINTER.d + 0.1 },
  { x0: F1_SOFA.x - 0.1, y0: F1_SOFA.y - 0.1, x1: F1_SOFA.x + F1_SOFA.w + 0.1, y1: F1_SOFA.y + F1_SOFA.d + 0.1 },
  { x0: F1_TABLE.x - 0.1, y0: F1_TABLE.y - 0.1, x1: F1_TABLE.x + F1_TABLE.w + 0.1, y1: F1_TABLE.y + F1_TABLE.d + 0.1 },
  { x0: F1_STAIR.x - 0.05, y0: F1_STAIR.yTop, x1: F1_STAIR.x + F1_STAIR.w + 0.05, y1: F1_STAIR.yBottom },
];

const F2_OBSTACLES: BoxRect[] = [
  { x0: F2_CEO.x - 0.12, y0: F2_CEO.y - 0.1, x1: F2_CEO.x + F2_CEO.w + 0.12, y1: F2_CEO.y + F2_CEO.d + 0.12 },
  { x0: F2_GROWTH.x - 0.12, y0: F2_GROWTH.y - 0.1, x1: F2_GROWTH.x + F2_GROWTH.w + 0.12, y1: F2_GROWTH.y + F2_GROWTH.d + 0.12 },
  { x0: F2_BOOK.x - 0.05, y0: F2_BOOK.y - 0.08, x1: F2_BOOK.x + F2_BOOK.w + 0.15, y1: F2_BOOK.y + F2_BOOK.d + 0.08 },
  { x0: F2_CONF.x - 0.12, y0: F2_CONF.y - 0.12, x1: F2_CONF.x + F2_CONF.w + 0.12, y1: F2_CONF.y + F2_CONF.d + 0.12 },
  { x0: F1_STAIR.x - 0.05, y0: F1_STAIR.yTop, x1: F1_STAIR.x + F1_STAIR.w + 0.05, y1: F1_STAIR.yBottom },
];

// Desk chair coordinates aligned directly to chairs so sitting agents sit cleanly ON chairs facing monitors
export const WAYPOINTS: Record<string, OfficeWaypoint> = {
  ceoDesk: { id: 'ceoDesk', floor: 1, x: 1.88, y: 2.25, activity: 'typing', posture: 'sitting', facing: 1 },
  ceoVisitor: { id: 'ceoVisitor', floor: 1, x: 3.18, y: 2.18, activity: 'reporting', posture: 'standing', facing: -1 },
  meeting1: { id: 'meeting1', floor: 1, x: 2.55, y: 2.86, activity: 'meeting', posture: 'sitting', facing: 1 },
  meeting2: { id: 'meeting2', floor: 1, x: 3.3, y: 4.84, activity: 'meeting', posture: 'sitting', facing: -1 },
  adsDesk: { id: 'adsDesk', floor: 1, x: 8.32, y: 2.22, activity: 'typing', posture: 'sitting', facing: -1 },
  devDesk1: { id: 'devDesk1', floor: 0, x: 1.54, y: 2.26, activity: 'typing', posture: 'sitting', facing: 1 },
  devDesk2: { id: 'devDesk2', floor: 0, x: 3.64, y: 2.26, activity: 'typing', posture: 'sitting', facing: 1 },
  devDesk3: { id: 'devDesk3', floor: 0, x: 1.54, y: 4.66, activity: 'typing', posture: 'sitting', facing: 1 },
  qaDesk: { id: 'qaDesk', floor: 0, x: 3.64, y: 4.86, activity: 'auditing', posture: 'sitting', facing: 1 },
  secRack: { id: 'secRack', floor: 0, x: 5.34, y: 1.75, activity: 'auditing', posture: 'standing', facing: 1 },
  coffee: { id: 'coffee', floor: 0, x: 8.2, y: 1.85, activity: 'coffee', posture: 'standing', facing: -1 },
  lounge: { id: 'lounge', floor: 0, x: 8.28, y: 4.55, activity: 'idle', posture: 'sofa', facing: 1 },
  entrance: { id: 'entrance', floor: 0, x: 5.2, y: 6.45, activity: 'idle', posture: 'standing', facing: 1 },
  parking: { id: 'parking', floor: 0, x: 9.45, y: 3.15, activity: 'idle', posture: 'standing', facing: 1 },
};

const SKIN_TONES = ['#f5cba7', '#e0ac69', '#f1c27d', '#c68642', '#d9a066'];
const HAIR_COLORS = ['#1e293b', '#3f2a1d', '#7c2d12', '#0f172a', '#57534e', '#451a03'];

const ROLE_BOSS_REPORTS: Record<string, string> = {
  arch: 'Boss, blueprint v2 siap!',
  front: 'Boss, UI 3D mulus 60fps!',
  back: 'Boss, latency turun 40ms!',
  qa: 'Boss, 49/49 test hijau!',
  sec: 'Boss, audit zero-leak OK!',
  growth: 'Boss, konversi naik 18%!',
  other: 'Boss, update sprint siap!',
};

const BOSS_REPLIES = [
  'Mantap! Gas ke staging 🚀',
  'Sip, sync sama QA dulu!',
  'Bagus! Fokus UX & speed 💡',
  'LGTM! Lanjut eksekusi ✅',
];

const CHAT_LINES: Record<string, string[]> = {
  meeting: ['Review PR dulu?', 'LGTM, ship staging!', 'Cek latency p95', 'Sprint on track!'],
  coffee: ['Ngopi dulu bro ☕', 'Build hijau semua!', 'Espresso mantap', 'Recharge bentar'],
  typing: ['Test 49/49 pass', 'Commit rapi ke dev', 'A* collision aman', 'Cek diff dulu'],
  auditing: ['Zero leak audit!', 'Semgrep & Trivy OK', 'CSP ketat aktif', 'Coverage 100%'],
  walk: ['Otw lapor ke Boss', 'Cek server bentar', 'Ketemu di atas', 'Siap, meluncur!'],
};

const ACTIVE_BUBBLES: OfficeBubble[] = [];
let nextBubbleId = 1;

export function pushLiveBubble(charId: string, text: string, ttl = 4.5): void {
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, 44);
  if (!clean) return;
  const existing = ACTIVE_BUBBLES.find((b) => b.charId === charId);
  if (existing && existing.text === clean) return;
  if (existing) {
    existing.text = clean;
    existing.ttl = ttl;
    existing.maxTtl = ttl;
    return;
  }
  ACTIVE_BUBBLES.push({ id: nextBubbleId++, charId, text: clean, ttl, maxTtl: ttl });
  if (ACTIVE_BUBBLES.length > 6) ACTIVE_BUBBLES.shift();
}
const DOOR_STATE = { front: 0, side: 0 };
let nextBossSyncTimer = 5.5;

function isBlocked(floor: 0 | 1, wx: number, wy: number): boolean {
  const maxD = floor === 0 ? GRID_D - 0.35 : GRID_D - 1.35;
  if (wx < 0.45 || wy < 0.65 || wx > GRID_W - 0.35 || wy > maxD) return true;
  const obs = floor === 0 ? F1_OBSTACLES : F2_OBSTACLES;
  for (const r of obs) {
    if (wx >= r.x0 && wx <= r.x1 && wy >= r.y0 && wy <= r.y1) return true;
  }
  return false;
}

function findPath(floor: 0 | 1, sx: number, sy: number, gx: number, gy: number): Array<{ floor: number; x: number; y: number }> {
  const cols = GRID_W * RES;
  const rows = GRID_D * RES;
  const toCell = (x: number, y: number): [number, number] => [
    Math.max(1, Math.min(cols - 2, Math.floor(x * RES))),
    Math.max(1, Math.min(rows - 2, Math.floor(y * RES))),
  ];
  const [sc, sr] = toCell(sx, sy);
  let [gc, gr] = toCell(gx, gy);

  if (isBlocked(floor, (gc + 0.5) / RES, (gr + 0.5) / RES)) {
    let bestD = 999;
    for (let dc = -2; dc <= 2; dc++) {
      for (let dr = -2; dr <= 2; dr++) {
        const nc = gc + dc; const nr = gr + dr;
        if (nc > 0 && nr > 0 && nc < cols - 1 && nr < rows - 1 && !isBlocked(floor, (nc + 0.5) / RES, (nr + 0.5) / RES)) {
          const d = Math.hypot(dc, dr);
          if (d < bestD) { bestD = d; gc = nc; gr = nr; }
        }
      }
    }
  }

  const key = (c: number, r: number) => r * cols + c;
  const open: Array<{ c: number; r: number; f: number; g: number }> = [{ c: sc, r: sr, g: 0, f: Math.hypot(gc - sc, gr - sr) }];
  const came = new Map<number, number>();
  const gScore = new Map<number, number>([[key(sc, sr), 0]]);
  const closed = new Set<number>();
  const dirs: Array<[number, number, number]> = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414],
  ];

  let found = false;
  let guard = 0;
  while (open.length > 0 && guard++ < 420) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift()!;
    const ck = key(cur.c, cur.r);
    if (cur.c === gc && cur.r === gr) { found = true; break; }
    if (closed.has(ck)) continue;
    closed.add(ck);

    for (const [dc, dr, cost] of dirs) {
      const nc = cur.c + dc; const nr = cur.r + dr;
      if (nc <= 0 || nr <= 0 || nc >= cols - 1 || nr >= rows - 1) continue;
      const nk = key(nc, nr);
      if (closed.has(nk)) continue;
      const wx = (nc + 0.5) / RES; const wy = (nr + 0.5) / RES;
      if ((nc !== gc || nr !== gr) && isBlocked(floor, wx, wy)) continue;
      if (dc !== 0 && dr !== 0) {
        if (isBlocked(floor, (cur.c + dc + 0.5) / RES, (cur.r + 0.5) / RES)) continue;
        if (isBlocked(floor, (cur.c + 0.5) / RES, (cur.r + dr + 0.5) / RES)) continue;
      }
      const ng = cur.g + cost;
      if (ng < (gScore.get(nk) ?? 1e9)) {
        gScore.set(nk, ng); came.set(nk, ck);
        open.push({ c: nc, r: nr, g: ng, f: ng + Math.hypot(gc - nc, gr - nr) });
      }
    }
  }

  if (!found) return [{ floor, x: gx, y: gy }];
  const pts: Array<{ floor: number; x: number; y: number }> = [];
  let curK: number | undefined = key(gc, gr);
  while (curK !== undefined && curK !== key(sc, sr)) {
    const c = curK % cols; const r = Math.floor(curK / cols);
    pts.push({ floor, x: (c + 0.5) / RES, y: (r + 0.5) / RES });
    curK = came.get(curK);
  }
  pts.reverse();
  if (pts.length > 0) pts[pts.length - 1] = { floor, x: gx, y: gy };
  return pts;
}

function rolePersona(role: string, idx: number, customColor?: string | null): Pick<
  OfficeCharacter,
  'isBoss' | 'trait' | 'hairStyle' | 'gesture' | 'walkSpeed' | 'shirt' | 'accentTrim' | 'pants' | 'accessory' | 'homeWaypoint'
> {
  const r = role.toLowerCase();
  if (r.includes('ceo') || r.includes('coord') || r.includes('lead')) {
    return { isBoss: true, trait: 'Decisive', hairStyle: 'parted', gesture: 'point', walkSpeed: 1.72, shirt: customColor || '#fb923c', accentTrim: '#1e293b', pants: '#0f172a', accessory: 'crown', homeWaypoint: WAYPOINTS.ceoDesk };
  }
  if (r.includes('cmo') || r.includes('ads') || r.includes('market') || r.includes('growth')) {
    return { isBoss: false, trait: 'Charismatic', hairStyle: 'bun', gesture: 'pitch', walkSpeed: 1.78, shirt: customColor || '#e879f9', accentTrim: '#fde047', pants: '#1c1917', accessory: 'badge', homeWaypoint: WAYPOINTS.adsDesk };
  }
  if (r.includes('arch')) {
    return { isBoss: false, trait: 'Analytical', hairStyle: 'classic', gesture: 'think', walkSpeed: 1.5, shirt: customColor || '#f59e0b', accentTrim: '#fef3c7', pants: '#334155', accessory: 'glasses', homeWaypoint: WAYPOINTS.meeting1 };
  }
  if (r.includes('front') || r.includes('ui') || r.includes('design')) {
    return { isBoss: false, trait: 'Creative', hairStyle: 'curly', gesture: 'wave', walkSpeed: 1.7, shirt: customColor || '#38bdf8', accentTrim: '#e0f2fe', pants: '#1e293b', accessory: 'headset', homeWaypoint: WAYPOINTS.devDesk1 };
  }
  if (r.includes('back') || r.includes('dev') || r.includes('eng')) {
    return { isBoss: false, trait: 'Focused', hairStyle: 'spiky', gesture: 'sprint', walkSpeed: 1.62, shirt: customColor || '#a78bfa', accentTrim: '#312e81', pants: '#0f172a', accessory: 'headset', homeWaypoint: WAYPOINTS.devDesk2 };
  }
  if (r.includes('qa') || r.includes('test')) {
    return { isBoss: false, trait: 'Meticulous', hairStyle: 'bun', gesture: 'clipboard', walkSpeed: 1.54, shirt: customColor || '#34d399', accentTrim: '#ecfdf5', pants: '#1e293b', accessory: 'glasses', homeWaypoint: WAYPOINTS.qaDesk };
  }
  if (r.includes('sec') || r.includes('loop') || r.includes('audit')) {
    return { isBoss: false, trait: 'Vigilant', hairStyle: 'spiky', gesture: 'scan', walkSpeed: 1.66, shirt: customColor || '#f87171', accentTrim: '#450a0a', pants: '#0f172a', accessory: 'cap', homeWaypoint: WAYPOINTS.secRack };
  }
  const fallback = [WAYPOINTS.devDesk3, WAYPOINTS.meeting2, WAYPOINTS.adsDesk, WAYPOINTS.devDesk1, WAYPOINTS.qaDesk];
  const cols = ['#60a5fa', '#34d399', '#fbbf24', '#c084fc', '#fb7185'];
  return { isBoss: false, trait: 'Focused', hairStyle: 'classic', gesture: 'wave', walkSpeed: 1.6, shirt: customColor || cols[idx % cols.length], accentTrim: '#e2e8f0', pants: '#1e293b', accessory: idx % 2 === 0 ? 'glasses' : 'none', homeWaypoint: fallback[idx % fallback.length] };
}

function roleReportLine(role: string): string {
  const r = role.toLowerCase();
  if (r.includes('arch')) return ROLE_BOSS_REPORTS.arch;
  if (r.includes('front') || r.includes('ui')) return ROLE_BOSS_REPORTS.front;
  if (r.includes('back') || r.includes('dev')) return ROLE_BOSS_REPORTS.back;
  if (r.includes('qa') || r.includes('test')) return ROLE_BOSS_REPORTS.qa;
  if (r.includes('sec') || r.includes('audit')) return ROLE_BOSS_REPORTS.sec;
  if (r.includes('growth') || r.includes('ads') || r.includes('market')) return ROLE_BOSS_REPORTS.growth;
  return ROLE_BOSS_REPORTS.other;
}

function pushBubbleText(ch: OfficeCharacter, text: string, ttl = 3.4) {
  const existingIdx = ACTIVE_BUBBLES.findIndex((b) => b.charId === ch.id);
  if (existingIdx >= 0) ACTIVE_BUBBLES.splice(existingIdx, 1);
  if (ACTIVE_BUBBLES.length >= 2) ACTIVE_BUBBLES.shift();
  ACTIVE_BUBBLES.push({ id: nextBubbleId++, charId: ch.id, text, ttl, maxTtl: ttl });
  ch.chatCooldown = 5.5 + Math.random() * 5;
}

function pushBubble(ch: OfficeCharacter, kind: string) {
  const pool = CHAT_LINES[kind] || CHAT_LINES.walk;
  pushBubbleText(ch, pool[Math.floor(Math.random() * pool.length)], 3.4);
}

export function triggerReportToBoss(ch: OfficeCharacter): void {
  if (ch.isBoss) return;
  ch.bossReportStage = 1;
  ch.bossReportTimer = 0;
  assignWaypoint(ch, WAYPOINTS.ceoVisitor);
  pushBubbleText(ch, 'Otw lapor ke Boss!', 2.6);
}

export function createCharacters(
  agents: Array<{ id: string; name: string; role: string; custom_color?: string | null }>,
  statusByAgent: Record<string, OfficeCharacter['status']>
): OfficeCharacter[] {
  ACTIVE_BUBBLES.length = 0;
  nextBossSyncTimer = 5.5;
  const chars: OfficeCharacter[] = agents.map((a, i) => {
    const st = rolePersona(a.role, i, a.custom_color);
    const home = st.homeWaypoint;
    const live = statusByAgent[a.id] || 'idle';
    return {
      id: a.id, name: a.name, role: a.role, status: live,
      ...st,
      floor: home.floor, x: home.x, y: home.y,
      targetFloor: home.floor, targetX: home.x, targetY: home.y,
      path: [], homeWaypoint: home, activity: home.activity, posture: home.posture, facing: home.facing,
      walkPhase: i * 1.1, pauseTimer: 2.2 + (i % 4) * 1.5, chatCooldown: 2 + i * 1.1,
      bossReportStage: 0, bossReportTimer: 0,
      skin: SKIN_TONES[i % SKIN_TONES.length], hair: HAIR_COLORS[(i * 2) % HAIR_COLORS.length],
      hitX: 0, hitY: 0,
    };
  });

  // Live opening choreography: Architect already reporting to Boss on F2, Security climbing stairs, Frontend seated coding
  if (chars.length >= 2) {
    const rep = chars[1];
    rep.floor = 1; rep.x = WAYPOINTS.ceoVisitor.x; rep.y = WAYPOINTS.ceoVisitor.y;
    rep.posture = 'standing'; rep.activity = 'reporting'; rep.facing = -1;
    rep.bossReportStage = 2; rep.bossReportTimer = 2.8;
    pushBubbleText(rep, roleReportLine(rep.role), 3.6);
    pushBubbleText(chars[0], BOSS_REPLIES[0], 3.8);
  }
  if (chars.length >= 6) {
    chars[5].floor = 0.42;
    chars[5].x = STAIR_RUN_B.x;
    chars[5].y = STAIR_RUN_B.y + (STAIR_RUN_T.y - STAIR_RUN_B.y) * 0.42;
    chars[5].posture = 'standing';
    chars[5].path = [
      { ...STAIR_RUN_T }, { ...STAIR_TOP },
      ...findPath(1, STAIR_TOP.x, STAIR_TOP.y, WAYPOINTS.meeting2.x, WAYPOINTS.meeting2.y),
    ];
    chars[5].activity = 'walking';
  }
  return chars;
}

export function assignWaypoint(ch: OfficeCharacter, wp: OfficeWaypoint): void {
  const curFloor: 0 | 1 = ch.floor < 0.5 ? 0 : 1;
  let path: Array<{ floor: number; x: number; y: number }> = [];
  if (curFloor !== wp.floor) {
    if (curFloor === 0) {
      path = [
        ...findPath(0, ch.x, ch.y, STAIR_BOTTOM.x, STAIR_BOTTOM.y),
        { ...STAIR_RUN_B }, { ...STAIR_RUN_T }, { ...STAIR_TOP },
        ...findPath(1, STAIR_TOP.x, STAIR_TOP.y, wp.x, wp.y),
      ];
    } else {
      path = [
        ...findPath(1, ch.x, ch.y, STAIR_TOP.x, STAIR_TOP.y),
        { ...STAIR_RUN_T }, { ...STAIR_RUN_B }, { ...STAIR_BOTTOM },
        ...findPath(0, STAIR_BOTTOM.x, STAIR_BOTTOM.y, wp.x, wp.y),
      ];
    }
  } else {
    path = findPath(curFloor, ch.x, ch.y, wp.x, wp.y);
  }
  ch.path = path;
  ch.targetFloor = wp.floor;
  ch.targetX = wp.x;
  ch.targetY = wp.y;
  ch.activity = 'walking';
  ch.posture = 'standing';
  ch.pauseTimer = 4.6 + Math.random() * 4.5;
}

export function stepCharacters(chars: OfficeCharacter[], dt: number): void {
  const roamTargets = [
    WAYPOINTS.coffee, WAYPOINTS.lounge, WAYPOINTS.meeting1, WAYPOINTS.meeting2,
    WAYPOINTS.entrance, WAYPOINTS.parking,
  ];
  const boss = chars.find((c) => c.isBoss) || chars[0];

  for (let i = ACTIVE_BUBBLES.length - 1; i >= 0; i--) {
    ACTIVE_BUBBLES[i].ttl -= dt;
    if (ACTIVE_BUBBLES[i].ttl <= 0) ACTIVE_BUBBLES.splice(i, 1);
  }

  // Real-time Boss sync scheduler: periodically have a specialist climb up & report to CEO!
  nextBossSyncTimer -= dt;
  const anyReporting = chars.some((c) => c.bossReportStage > 0);
  if (nextBossSyncTimer <= 0 && !anyReporting && boss && chars.length > 1) {
    const candidates = chars.filter((c) => !c.isBoss && c.path.length === 0);
    if (candidates.length > 0) {
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      triggerReportToBoss(pick);
    }
    nextBossSyncTimer = 6.5 + Math.random() * 4;
  }

  let frontNear = false;
  let sideNear = false;

  for (const ch of chars) {
    ch.chatCooldown = Math.max(0, ch.chatCooldown - dt);
    if (ch.floor < 0.25 && Math.hypot(ch.x - FRONT_DOOR.x, ch.y - FRONT_DOOR.y) < 1.35) frontNear = true;
    if (ch.floor < 0.25 && Math.hypot(ch.x - SIDE_DOOR.x, ch.y - SIDE_DOOR.y) < 1.35) sideNear = true;

    // Handle active 2-way Boss conversation state
    if (ch.bossReportStage === 2) {
      ch.bossReportTimer -= dt;
      ch.activity = 'reporting';
      ch.posture = 'standing';
      ch.facing = -1;
      if (boss && Math.abs(ch.bossReportTimer - 1.7) < dt * 1.1) {
        pushBubbleText(boss, BOSS_REPLIES[Math.floor(Math.random() * BOSS_REPLIES.length)], 3.2);
      }
      if (ch.bossReportTimer <= 0) {
        ch.bossReportStage = 0;
        assignWaypoint(ch, ch.homeWaypoint);
      }
      continue;
    }

    if (ch.path.length > 0) {
      const next = ch.path[0];
      const dx = next.x - ch.x; const dy = next.y - ch.y; const df = next.floor - ch.floor;
      const onStairs = Math.abs(df) > 0.01;
      const dist = Math.hypot(dx, dy, df * 1.45);
      if (dist < 0.08) {
        ch.x = next.x; ch.y = next.y; ch.floor = next.floor;
        ch.path.shift();
        if (ch.path.length === 0) {
          if (ch.bossReportStage === 1) {
            ch.bossReportStage = 2;
            ch.bossReportTimer = 3.4;
            ch.activity = 'reporting';
            ch.posture = 'standing';
            ch.facing = -1;
            pushBubbleText(ch, roleReportLine(ch.role), 3.1);
          } else {
            const matched = Object.values(WAYPOINTS).find((w) => w.floor === next.floor && Math.hypot(w.x - next.x, w.y - next.y) < 0.35);
            ch.activity = matched ? matched.activity : ch.status === 'running' ? 'typing' : 'idle';
            ch.posture = matched ? matched.posture : 'standing';
            ch.facing = matched ? matched.facing : ch.facing;
            if (ch.chatCooldown <= 0 && matched && Math.random() < 0.55) pushBubble(ch, matched.activity);
          }
        }
      } else {
        const curSpd = onStairs ? ch.walkSpeed * 0.78 : ch.walkSpeed;
        const step = Math.min(dist, curSpd * dt);
        ch.x += (dx / dist) * step; ch.y += (dy / dist) * step; ch.floor += (df / dist) * step;
        ch.facing = dx - dy >= 0 ? 1 : -1;
        ch.walkPhase += dt * (onStairs ? 9.0 : 11.2);
        ch.activity = 'walking';
        ch.posture = 'standing';
      }
    } else {
      ch.pauseTimer -= dt;
      if (ch.pauseTimer <= 0) {
        if (ch.isBoss) {
          // Boss stays mostly at executive desk / boardroom so employees can report!
          const atHome = Math.hypot(ch.x - ch.homeWaypoint.x, ch.y - ch.homeWaypoint.y) < 0.35;
          if (!atHome) assignWaypoint(ch, ch.homeWaypoint);
          else if (!anyReporting && Math.random() < 0.25) assignWaypoint(ch, WAYPOINTS.meeting1);
          else ch.pauseTimer = 6 + Math.random() * 4;
        } else {
          const goHome = Math.hypot(ch.x - ch.homeWaypoint.x, ch.y - ch.homeWaypoint.y) > 0.35 || Math.abs(ch.floor - ch.homeWaypoint.floor) > 0.1;
          if (goHome) assignWaypoint(ch, ch.homeWaypoint);
          else if (Math.random() < 0.35) assignWaypoint(ch, roamTargets[Math.floor(Math.random() * roamTargets.length)]);
          else ch.pauseTimer = 5 + Math.random() * 4;
        }
      }
    }
  }

  DOOR_STATE.front += ((frontNear ? 1 : 0) - DOOR_STATE.front) * Math.min(1, dt * 6);
  DOOR_STATE.side += ((sideNear ? 1 : 0) - DOOR_STATE.side) * Math.min(1, dt * 6);

  // Pairwise collision avoidance + spontaneous colleague chat
  for (let i = 0; i < chars.length; i++) {
    for (let j = i + 1; j < chars.length; j++) {
      const a = chars[i]; const b = chars[j];
      if (Math.abs(a.floor - b.floor) > 0.2) continue;
      const dx = b.x - a.x; const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 0.62 && a.path.length > 0 && b.path.length > 0) {
        const push = (0.62 - d) * 0.38 * dt * 5;
        const nx = (dx / d) * push; const ny = (dy / d) * push;
        if (!isBlocked(a.floor < 0.5 ? 0 : 1, a.x - nx, a.y - ny)) { a.x -= nx; a.y -= ny; }
        if (!isBlocked(b.floor < 0.5 ? 0 : 1, b.x + nx, b.y + ny)) { b.x += nx; b.y += ny; }
      }
      if (d < 1.8 && a.chatCooldown <= 0 && b.chatCooldown <= 0 && a.bossReportStage === 0 && Math.random() < dt * 0.32) {
        pushBubble(a, a.activity === 'walking' ? 'walk' : a.activity);
      }
    }
  }
}

interface Proj { ox: number; oy: number; tw: number; th: number; fh: number; sc: number; }
function project(gx: number, gy: number, floor: number, pr: Proj): [number, number] {
  return [pr.ox + (gx - gy) * (pr.tw / 2), pr.oy + (gx + gy) * (pr.th / 2) - floor * pr.fh];
}
function poly(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, fill?: string, stroke?: string, lw = 0.7) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function drawIsoBox(
  ctx: CanvasRenderingContext2D, gx: number, gy: number, gw: number, gd: number, gz: number, gh: number,
  floor: number, pr: Proj, topCol: string, leftCol: string, rightCol: string, strokeCol?: string
) {
  const f = floor + gz / FLOOR_HEIGHT_PX;
  const fTop = floor + (gz + gh) / FLOOR_HEIGHT_PX;
  const p0 = project(gx, gy, fTop, pr), p1 = project(gx + gw, gy, fTop, pr);
  const p2 = project(gx + gw, gy + gd, fTop, pr), p3 = project(gx, gy + gd, fTop, pr);
  const b1 = project(gx + gw, gy, f, pr), b2 = project(gx + gw, gy + gd, f, pr), b3 = project(gx, gy + gd, f, pr);
  poly(ctx, [p3, p2, b2, b3], leftCol, strokeCol, 0.65);
  poly(ctx, [p2, p1, b1, b2], rightCol, strokeCol, 0.65);
  poly(ctx, [p0, p1, p2, p3], topCol, strokeCol, 0.65);
}

function drawBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, p: OfficePalette, t: number) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, p.skyTop); grad.addColorStop(1, p.skyBottom);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = p.id === 'midnight-studio' ? 'rgba(148,163,184,0.08)' : 'rgba(71,85,105,0.06)';
  for (let gx = 24; gx < w; gx += 38) for (let gy = 24; gy < h; gy += 38) ctx.fillRect(gx, gy, 1.3, 1.3);

  const rad = ctx.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.5, w * 0.58);
  rad.addColorStop(0, p.glow); rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad; ctx.fillRect(0, 0, w, h);

  if (p.id === 'coastal-glass') {
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    for (let i = 0; i < 3; i++) {
      const cx = ((i * 340 + t * (9 + i * 2)) % (w + 180)) - 90;
      const cy = 38 + i * 30;
      ctx.beginPath(); ctx.ellipse(cx, cy, 46, 11, 0, 0, Math.PI * 2); ctx.ellipse(cx + 22, cy - 7, 26, 9, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (p.id === 'midnight-studio') {
    for (let i = 0; i < 28; i++) {
      const sx = (i * 197) % w; const sy = (i * 83) % Math.round(h * 0.62);
      const a = 0.25 + 0.35 * Math.sin(t * 1.8 + i * 2.1);
      ctx.fillStyle = `rgba(226,232,240,${a.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(sx, sy, i % 3 === 0 ? 1.4 : 0.9, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawParkedCar(ctx: CanvasRenderingContext2D, gx: number, gy: number, pr: Proj, body: string, roof: string, p: OfficePalette) {
  poly(ctx, [project(gx + 0.08, gy + 0.1, 0, pr), project(gx + 1.55, gy + 0.1, 0, pr), project(gx + 1.55, gy + 2.45, 0, pr), project(gx + 0.08, gy + 2.45, 0, pr)], 'rgba(0,0,0,0.32)');
  drawIsoBox(ctx, gx + 0.02, gy + 0.35, 0.16, 0.42, 0, 7, 0, pr, '#0f172a', '#020617', '#1e293b');
  drawIsoBox(ctx, gx + 0.02, gy + 1.65, 0.16, 0.42, 0, 7, 0, pr, '#0f172a', '#020617', '#1e293b');
  drawIsoBox(ctx, gx + 1.32, gy + 0.35, 0.16, 0.42, 0, 7, 0, pr, '#0f172a', '#020617', '#1e293b');
  drawIsoBox(ctx, gx + 1.32, gy + 1.65, 0.16, 0.42, 0, 7, 0, pr, '#0f172a', '#020617', '#1e293b');
  drawIsoBox(ctx, gx + 0.06, gy + 0.1, 1.36, 2.25, 4, 12, 0, pr, body, body, '#1e293b', 'rgba(0,0,0,0.2)');
  drawIsoBox(ctx, gx + 0.18, gy + 0.58, 1.12, 1.25, 16, 10, 0, pr, roof, '#93c5fd', '#38bdf8', 'rgba(0,0,0,0.18)');
  drawIsoBox(ctx, gx + 0.18, gy + 2.31, 0.28, 0.07, 8, 4, 0, pr, '#fef08a', '#fef08a', '#f59e0b');
  drawIsoBox(ctx, gx + 1.02, gy + 2.31, 0.28, 0.07, 8, 4, 0, pr, '#fef08a', '#fef08a', '#f59e0b');
  if (p.id === 'midnight-studio') {
    const [hx, hy] = project(gx + 0.74, gy + 2.65, 0, pr);
    ctx.fillStyle = 'rgba(254,240,138,0.16)';
    ctx.beginPath(); ctx.ellipse(hx, hy, 22 * pr.sc, 9 * pr.sc, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawExteriorBase(ctx: CanvasRenderingContext2D, pr: Proj, p: OfficePalette) {
  const s = pr.sc;
  drawIsoBox(ctx, -0.1, GRID_D, 10.2, 1.25, -14, 14, 0, pr, p.lawn, p.lawnEdge, p.lawnEdge);
  poly(ctx, [project(4.5, GRID_D, 0, pr), project(5.95, GRID_D, 0, pr), project(5.95, GRID_D + 1.25, 0, pr), project(4.5, GRID_D + 1.25, 0, pr)], p.walkway, 'rgba(100,116,139,0.28)', 0.9);
  drawIsoBox(ctx, 10.05, 0.4, 3.95, 6.75, -14, 14, 0, pr, p.asphalt, p.asphaltEdge, '#0f172a');
  ctx.strokeStyle = 'rgba(248,250,252,0.72)'; ctx.lineWidth = 1.5 * s;
  for (let by = 0.6; by <= 6.2; by += 2.2) {
    const pA = project(11.65, by, 0.01, pr), pB = project(13.85, by, 0.01, pr);
    ctx.beginPath(); ctx.moveTo(pA[0], pA[1]); ctx.lineTo(pB[0], pB[1]); ctx.stroke();
  }
  const [px, py] = project(10.85, 5.4, 0.02, pr);
  ctx.font = `700 ${Math.round(13 * s)}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(248,250,252,0.78)'; ctx.fillText('P', px - 4 * s, py + 4 * s);
  drawIsoBox(ctx, 13.65, 1.45, 0.25, 0.25, 0, 28, 0, pr, '#10b981', '#0f172a', '#1e293b', '#10b981');
  drawParkedCar(ctx, 11.95, 0.75, pr, '#f8fafc', '#e2e8f0', p);
  drawParkedCar(ctx, 11.95, 3.05, pr, '#2563eb', '#1d4ed8', p);
}

function drawExteriorForeground(ctx: CanvasRenderingContext2D, pr: Proj, p: OfficePalette, t: number) {
  const s = pr.sc;
  drawPlant(ctx, 1.15, 7.62, 0, pr, p, t, 0.72);
  drawPlant(ctx, 3.25, 7.62, 0, pr, p, t, 0.68);
  drawPlant(ctx, 7.25, 7.62, 0, pr, p, t, 0.72);
  const [lx, ly] = project(6.35, 7.55, 0, pr);
  ctx.strokeStyle = p.metal; ctx.lineWidth = 2.4 * s;
  ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly - 50 * s); ctx.stroke();
  ctx.fillStyle = p.id === 'midnight-studio' ? '#fde047' : '#fef08a';
  ctx.beginPath(); ctx.arc(lx, ly - 52 * s, 4.5 * s, 0, Math.PI * 2); ctx.fill();
  if (p.id === 'midnight-studio') {
    const g = ctx.createRadialGradient(lx, ly - 20 * s, 4 * s, lx, ly + 4 * s, 36 * s);
    g.addColorStop(0, 'rgba(253,224,71,0.30)'); g.addColorStop(1, 'rgba(253,224,71,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly - 10 * s, 36 * s, 0, Math.PI * 2); ctx.fill();
  }
}

function drawDoors(ctx: CanvasRenderingContext2D, pr: Proj, p: OfficePalette) {
  const s = pr.sc;
  drawIsoBox(ctx, 4.65, 6.72, 1.1, 0.28, 0, 1.5, 0, pr, '#475569', '#334155', '#1e293b');
  const slideF = DOOR_STATE.front * 0.26;
  drawIsoBox(ctx, 4.6, 6.96, 0.55 - slideF * 0.6, 0.06, 0, 44, 0, pr, p.glassEdge, p.glassFill, p.glassFill, p.glassEdge);
  drawIsoBox(ctx, 5.25 + slideF * 0.6, 6.96, 0.55 - slideF * 0.6, 0.06, 0, 44, 0, pr, p.glassEdge, p.glassFill, p.glassFill, p.glassEdge);
  drawIsoBox(ctx, 4.45, 6.9, 1.55, 0.52, 46, 4.5, 0, pr, p.accent, p.accent, '#0f172a');
  const [ex, ey] = project(5.2, 6.95, 55 / FLOOR_HEIGHT_PX, pr);
  ctx.fillStyle = '#10b981'; ctx.fillRect(ex - 9 * s, ey - 3 * s, 18 * s, 7 * s);
  ctx.font = `700 ${Math.max(6, Math.round(5.2 * s))}px system-ui, sans-serif`;
  ctx.fillStyle = '#ffffff'; ctx.fillText('EXIT', ex - 6.5 * s, ey + 2.5 * s);

  const slideS = DOOR_STATE.side * 0.24;
  drawIsoBox(ctx, 9.96, 2.6, 0.06, 0.5 - slideS * 0.5, 0, 42, 0, pr, p.glassEdge, p.glassFill, p.glassFill, p.glassEdge);
  drawIsoBox(ctx, 9.96, 3.2 + slideS * 0.5, 0.06, 0.5 - slideS * 0.5, 0, 42, 0, pr, p.glassEdge, p.glassFill, p.glassFill, p.glassEdge);
}

function drawPlant(ctx: CanvasRenderingContext2D, gx: number, gy: number, floor: number, pr: Proj, p: OfficePalette, t = 0, scaleMul = 1) {
  const s = pr.sc * scaleMul;
  const sway = Math.sin(t * 1.4 + gx * 1.7) * 1.3 * s;
  const [sx, sy] = project(gx, gy, floor, pr);
  ctx.fillStyle = p.shadow;
  ctx.beginPath(); ctx.ellipse(sx, sy + 2 * s, 10 * s, 4.2 * s, 0, 0, Math.PI * 2); ctx.fill();
  drawIsoBox(ctx, gx - 0.17 * scaleMul, gy - 0.17 * scaleMul, 0.34 * scaleMul, 0.34 * scaleMul, 0, 13 * scaleMul, floor, pr, '#5c3a21', p.plantPot, '#7c2d12', 'rgba(0,0,0,0.12)');
  ctx.strokeStyle = '#5c3a21'; ctx.lineWidth = 2 * s;
  ctx.beginPath(); ctx.moveTo(sx, sy - 11 * s); ctx.lineTo(sx + sway * 0.5, sy - 22 * s); ctx.stroke();
  ctx.fillStyle = p.plantLeafDark;
  ctx.beginPath(); ctx.arc(sx + 5 * s + sway, sy - 21 * s, 7.6 * s, 0, Math.PI * 2); ctx.arc(sx - 5 * s + sway, sy - 19 * s, 7.2 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = p.plantLeaf;
  ctx.beginPath(); ctx.arc(sx - 6 * s + sway, sy - 25 * s, 7.8 * s, 0, Math.PI * 2); ctx.arc(sx + 6 * s + sway, sy - 26 * s, 7.4 * s, 0, Math.PI * 2); ctx.arc(sx + sway, sy - 32 * s, 9.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = p.plantLeafHi;
  ctx.beginPath(); ctx.arc(sx - 2 * s + sway, sy - 35 * s, 3.8 * s, 0, Math.PI * 2); ctx.fill();
}

function drawChair(ctx: CanvasRenderingContext2D, gx: number, gy: number, floor: number, pr: Proj, p: OfficePalette, facingBack = false) {
  const s = pr.sc; const [sx, sy] = project(gx, gy, floor, pr);
  ctx.strokeStyle = p.metal; ctx.lineWidth = 1.5 * s;
  ctx.beginPath(); ctx.moveTo(sx - 6.5 * s, sy + 1 * s); ctx.lineTo(sx + 6.5 * s, sy - 1 * s); ctx.moveTo(sx - 4 * s, sy - 3 * s); ctx.lineTo(sx + 4 * s, sy + 3 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 8.5 * s); ctx.stroke();
  drawIsoBox(ctx, gx - 0.2, gy - 0.2, 0.4, 0.4, 8.5, 3.5, floor, pr, p.chair, p.chairBack, '#0f172a');
  drawIsoBox(ctx, gx - 0.18, facingBack ? gy - 0.2 : gy + 0.13, 0.36, 0.08, 12, 13, floor, pr, p.chair, p.chairBack, '#0f172a');
}

function drawDeskWithMonitors(ctx: CanvasRenderingContext2D, gx: number, gy: number, gw: number, gd: number, floor: number, pr: Proj, p: OfficePalette, t: number, hasLamp = false) {
  const s = pr.sc;
  poly(ctx, [project(gx + 0.05, gy + 0.05, floor, pr), project(gx + gw + 0.08, gy + 0.05, floor, pr), project(gx + gw + 0.08, gy + gd + 0.08, floor, pr), project(gx + 0.05, gy + gd + 0.08, floor, pr)], p.shadow);
  drawIsoBox(ctx, gx + gw - 0.34, gy + 0.16, 0.25, 0.46, 0, 15, floor, pr, '#334155', '#0f172a', '#1e293b', '#475569');
  drawIsoBox(ctx, gx + 0.05, gy + 0.05, 0.07, 0.07, 0, 19, floor, pr, p.metal, p.metal, '#1e293b');
  drawIsoBox(ctx, gx + gw - 0.12, gy + 0.05, 0.07, 0.07, 0, 19, floor, pr, p.metal, p.metal, '#1e293b');
  drawIsoBox(ctx, gx + 0.05, gy + gd - 0.12, 0.07, 0.07, 0, 19, floor, pr, p.metal, p.metal, '#1e293b');
  drawIsoBox(ctx, gx + gw - 0.12, gy + gd - 0.12, 0.07, 0.07, 0, 19, floor, pr, p.metal, p.metal, '#1e293b');
  drawIsoBox(ctx, gx, gy, gw, gd, 19, 4, floor, pr, p.deskTop, p.deskSide, p.deskDark, 'rgba(0,0,0,0.14)');
  // Desk mat + keyboard + mouse on right pad!
  drawIsoBox(ctx, gx + gw * 0.18, gy + gd * 0.52, gw * 0.45, 0.24, 23, 0.9, floor, pr, '#334155', '#1e293b', '#0f172a');
  const mouseDrift = Math.sin(t * 4.5 + gx) * 0.04;
  drawIsoBox(ctx, gx + gw * 0.68 + mouseDrift, gy + gd * 0.56, 0.13, 0.18, 23, 1.8, floor, pr, '#f8fafc', '#cbd5e1', '#64748b');
  drawIsoBox(ctx, gx + gw - 0.26, gy + gd - 0.26, 0.1, 0.1, 23, 4.5, floor, pr, '#f8fafc', '#e2e8f0', '#cbd5e1');
  const pulse = 0.65 + 0.35 * Math.sin(t * 2.6 + gx * 1.3);
  for (let m = 0; m < 2; m++) {
    const mx = gx + 0.18 + m * 0.6;
    drawIsoBox(ctx, mx + 0.17, gy + 0.12, 0.11, 0.11, 23, 6, floor, pr, '#475569', '#334155', '#1e293b');
    drawIsoBox(ctx, mx, gy + 0.12, 0.46, 0.06, 28, 16, floor, pr, '#0f172a', '#1e293b', '#020617', p.screenGlow);
    const [scx, scy] = project(mx + 0.23, gy + 0.18, floor + 36 / FLOOR_HEIGHT_PX, pr);
    ctx.fillStyle = `rgba(56,189,248,${(0.55 * pulse).toFixed(2)})`; ctx.fillRect(scx - 6.5 * s, scy - 3.5 * s, 13 * s, 1.8 * s);
    ctx.fillStyle = `rgba(52,211,153,${(0.55 * pulse).toFixed(2)})`; ctx.fillRect(scx - 6.5 * s, scy - 0.2 * s, 8.5 * s, 1.8 * s);
    ctx.fillStyle = `rgba(251,191,36,${(0.45 * pulse).toFixed(2)})`; ctx.fillRect(scx - 6.5 * s, scy + 2.8 * s, 10.5 * s, 1.6 * s);
  }
  if (hasLamp) {
    const [lx, ly] = project(gx + 0.16, gy + 0.18, floor + 23 / FLOOR_HEIGHT_PX, pr);
    ctx.strokeStyle = p.metal; ctx.lineWidth = 1.5 * s;
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx - 2 * s, ly - 14 * s); ctx.lineTo(lx + 6 * s, ly - 16.5 * s); ctx.stroke();
    ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(lx + 6 * s, ly - 16 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
  }
  drawChair(ctx, gx + gw * 0.48, gy + gd + 0.26, floor, pr, p, false);
}

function drawConferenceTable(ctx: CanvasRenderingContext2D, floor: number, pr: Proj, p: OfficePalette, t: number) {
  const { x: gx, y: gy, w: gw, d: gd } = F2_CONF; const s = pr.sc;
  drawChair(ctx, gx + 0.55, gy - 0.34, floor, pr, p, true);
  drawChair(ctx, gx + 1.3, gy - 0.34, floor, pr, p, true);
  drawChair(ctx, gx + 2.05, gy - 0.34, floor, pr, p, true);
  drawIsoBox(ctx, gx + 0.45, gy + 0.42, 0.24, 0.4, 0, 17, floor, pr, p.metal, p.metal, '#0f172a');
  drawIsoBox(ctx, gx + gw - 0.69, gy + 0.42, 0.24, 0.4, 0, 17, floor, pr, p.metal, p.metal, '#0f172a');
  poly(ctx, [project(gx + 0.1, gy + 0.1, floor, pr), project(gx + gw, gy + 0.1, floor, pr), project(gx + gw, gy + gd, floor, pr), project(gx + 0.1, gy + gd, floor, pr)], p.shadow);
  drawIsoBox(ctx, gx, gy, gw, gd, 17, 4, floor, pr, p.deskTop, p.deskSide, p.deskDark, 'rgba(0,0,0,0.14)');
  drawIsoBox(ctx, gx + 0.22, gy + 0.44, gw - 0.44, 0.36, 21, 0.7, floor, pr, 'rgba(186,230,253,0.52)', p.glassEdge, p.glassEdge);
  drawIsoBox(ctx, gx + 0.38, gy + 0.16, 0.34, 0.24, 21, 1.2, floor, pr, '#cbd5e1', '#64748b', '#475569');
  drawIsoBox(ctx, gx + 0.38, gy + 0.14, 0.34, 0.04, 22, 9, floor, pr, '#1e293b', '#38bdf8', '#0f172a');
  drawIsoBox(ctx, gx + 1.88, gy + 0.84, 0.34, 0.24, 21, 1.2, floor, pr, '#cbd5e1', '#64748b', '#475569');
  drawIsoBox(ctx, gx + 1.88, gy + 0.84, 0.34, 0.04, 22, 9, floor, pr, '#1e293b', '#34d399', '#0f172a');
  for (let i = 0; i < 2; i++) {
    const [px, py] = project(gx + 0.85 + i * 0.95, gy + 0.62, floor + 72 / FLOOR_HEIGHT_PX, pr);
    ctx.strokeStyle = p.metal; ctx.lineWidth = 1.2 * s;
    ctx.beginPath(); ctx.moveTo(px, py - 10 * s); ctx.lineTo(px, py + 12 * s); ctx.stroke();
    ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(px, py + 13 * s, 3.8 * s, 0, Math.PI * 2); ctx.fill();
    const g = 0.08 + 0.04 * Math.sin(t * 1.4 + i);
    ctx.fillStyle = `rgba(253,224,71,${g.toFixed(2)})`;
    ctx.beginPath(); ctx.ellipse(px, py + 50 * s, 18 * s, 7 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
  drawChair(ctx, gx + 0.55, gy + gd + 0.32, floor, pr, p, false);
  drawChair(ctx, gx + 1.3, gy + gd + 0.32, floor, pr, p, false);
  drawChair(ctx, gx + 2.05, gy + gd + 0.32, floor, pr, p, false);
}

function drawWallClock(ctx: CanvasRenderingContext2D, gx: number, gy: number, floor: number, pr: Proj, p: OfficePalette, t: number) {
  const s = pr.sc; const [cx, cy] = project(gx, gy, floor + 52 / FLOOR_HEIGHT_PX, pr);
  ctx.fillStyle = '#f8fafc'; ctx.strokeStyle = p.metal; ctx.lineWidth = 1.4 * s;
  ctx.beginPath(); ctx.arc(cx, cy, 8 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(t * 0.35) * 5.2 * s, cy + Math.sin(t * 0.35) * 5.2 * s);
  ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(t * 0.05) * 3.4 * s, cy + Math.sin(t * 0.05) * 3.4 * s);
  ctx.stroke();
}

function drawBookshelf(ctx: CanvasRenderingContext2D, floor: number, pr: Proj, p: OfficePalette) {
  const { x, y, w, d } = F2_BOOK;
  drawIsoBox(ctx, x, y, w, d, 0, 50, floor, pr, p.deskTop, p.deskSide, p.deskDark, 'rgba(0,0,0,0.16)');
  const cols = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 4; i++) {
      drawIsoBox(ctx, x + 0.06, y + 0.14 + i * 0.34, 0.3, 0.2, 8 + row * 14, 9, floor, pr, cols[(row + i) % cols.length], cols[(row + i) % cols.length], '#0f172a');
    }
  }
}

function drawWallBoard(ctx: CanvasRenderingContext2D, gx: number, gy: number, gw: number, floor: number, pr: Proj, p: OfficePalette, isTv: boolean, t: number) {
  const s = pr.sc;
  drawIsoBox(ctx, gx, gy, gw, 0.08, 28, 28, floor, pr, '#334155', isTv ? '#0f172a' : '#f8fafc', '#475569', p.wallTrim);
  const [cx, cy] = project(gx + gw * 0.5, gy + 0.09, floor + 42 / FLOOR_HEIGHT_PX, pr);
  if (isTv) {
    const bars = [0.45, 0.72, 0.58, 0.88, 0.66];
    const cols = ['#38bdf8', '#34d399', '#fbbf24', '#a78bfa', '#f472b6'];
    bars.forEach((bh, i) => {
      const h = (7 + bh * 10 + Math.sin(t * 2 + i) * 1.6) * s;
      ctx.fillStyle = cols[i]; ctx.fillRect(cx + (-18 + i * 8) * s, cy + 7 * s - h, 5 * s, h);
    });
  } else {
    const notes = ['#fde047', '#38bdf8', '#4ade80', '#fb7185', '#c084fc', '#fb923c'];
    notes.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(cx + (-15 + (i % 3) * 11) * s, cy + (-7 + Math.floor(i / 3) * 9) * s, 7 * s, 6 * s); });
  }
}

function drawStaircase(ctx: CanvasRenderingContext2D, pr: Proj, p: OfficePalette) {
  const s = pr.sc; const steps = 11;
  const bL = project(F1_STAIR.x + 0.06, F1_STAIR.yBottom, 0.04, pr);
  const tL = project(F1_STAIR.x + 0.06, F1_STAIR.yTop, 0.96, pr);
  const bR = project(F1_STAIR.x + F1_STAIR.w - 0.06, F1_STAIR.yBottom, 0.04, pr);
  const tR = project(F1_STAIR.x + F1_STAIR.w - 0.06, F1_STAIR.yTop, 0.96, pr);
  ctx.strokeStyle = p.metal; ctx.lineWidth = 3.8 * s;
  ctx.beginPath(); ctx.moveTo(bL[0], bL[1]); ctx.lineTo(tL[0], tL[1]); ctx.moveTo(bR[0], bR[1]); ctx.lineTo(tR[0], tR[1]); ctx.stroke();
  for (let i = 0; i < steps; i++) {
    const u = i / (steps - 1);
    const gy = F1_STAIR.yBottom + (F1_STAIR.yTop - F1_STAIR.yBottom) * u;
    const gz = u * (FLOOR_HEIGHT_PX - 12);
    drawIsoBox(ctx, F1_STAIR.x + 0.04, gy - 0.14, F1_STAIR.w - 0.08, 0.28, gz, 5.5, 0, pr, p.deskTop, p.deskSide, p.deskDark, 'rgba(0,0,0,0.18)');
  }
  ctx.strokeStyle = p.glassEdge; ctx.lineWidth = 2 * s;
  ctx.beginPath(); ctx.moveTo(bL[0], bL[1] - 20 * s); ctx.lineTo(tL[0], tL[1] - 20 * s); ctx.stroke();
  ctx.strokeStyle = p.metal; ctx.lineWidth = 1.4 * s;
  for (let i = 0; i <= 3; i++) {
    const u = i / 3;
    const px = bL[0] + (tL[0] - bL[0]) * u; const py = bL[1] + (tL[1] - bL[1]) * u;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - 20 * s); ctx.stroke();
  }
}

interface PendingLabel {
  id: string; text: string; anchorX: number; anchorY: number;
  x: number; y: number; w: number; h: number; selected: boolean; running: boolean;
}

function drawCharacter(ctx: CanvasRenderingContext2D, ch: OfficeCharacter, pr: Proj, p: OfficePalette, t: number, selected: boolean, labels: PendingLabel[]) {
  const s = pr.sc; const [sx, sy] = project(ch.x, ch.y, ch.floor, pr);
  const isSit = ch.posture === 'sitting' || ch.posture === 'sofa';
  const sitDrop = ch.posture === 'sitting' ? 5.5 : ch.posture === 'sofa' ? 7.5 : 0;
  ch.hitX = sx; ch.hitY = sy - (20 - sitDrop * 0.5) * s;

  const isWalk = ch.activity === 'walking';
  const isWork = ch.activity === 'typing' || ch.activity === 'auditing';
  const isReport = ch.activity === 'reporting';
  const bob = (isWalk ? Math.abs(Math.sin(ch.walkPhase)) * 3.4 : isWork ? Math.sin(t * 7 + ch.walkPhase) * 0.6 : Math.sin(t * 2.2 + ch.walkPhase) * 0.65) * s;
  const leg = isWalk ? Math.sin(ch.walkPhase) * 5.6 : 0;
  const arm = isWalk ? -Math.sin(ch.walkPhase) * 4.8 : 0;
  // Subtle head gaze shift scanning dual monitors left <-> right when seated at desk!
  const gazeX = isSit && isWork ? Math.sin(t * 1.4 + ch.walkPhase) * 1.8 : ch.gesture === 'scan' && !isWalk ? Math.sin(t * 2.4) * 2.2 : 0;

  ctx.fillStyle = p.shadow;
  ctx.beginPath(); ctx.ellipse(sx, sy + 2 * s, 10.5 * s, 4.8 * s, 0, 0, Math.PI * 2); ctx.fill();
  if (selected || ch.status === 'running') {
    ctx.strokeStyle = selected ? '#f59e0b' : '#10b981'; ctx.lineWidth = (selected ? 2.4 : 1.6) * s;
    ctx.beginPath(); ctx.ellipse(sx, sy + 2 * s, (selected ? 15.5 : 13) * s, (selected ? 7 : 5.8) * s, 0, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.save(); ctx.translate(sx, sy - bob + sitDrop * s); ctx.scale(ch.facing * s, s);

  // Legs: bent seated knees vs striding standing legs!
  ctx.strokeStyle = ch.pants; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
  ctx.beginPath();
  if (isSit) {
    // Bent thighs forward + calves down toward floor/desk
    ctx.moveTo(-2.5, -12); ctx.lineTo(3.5, -10.5); ctx.lineTo(4.5, -4);
    ctx.moveTo(2.5, -12); ctx.lineTo(7.5, -10.5); ctx.lineTo(8.5, -4);
  } else {
    ctx.moveTo(-3, -12); ctx.lineTo(-3 + leg, -1);
    ctx.moveTo(3, -12); ctx.lineTo(3 - leg, -1);
  }
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  if (isSit) { ctx.fillRect(3, -5, 4.5, 2.4); ctx.fillRect(7, -5, 4.5, 2.4); }
  else { ctx.fillRect(-5 + leg, -2, 5, 2.5); ctx.fillRect(1 - leg, -2, 5, 2.5); }

  // Tailored torso jacket/hoodie + unique accent collar/tie/vest
  ctx.fillStyle = ch.shirt; ctx.beginPath(); ctx.roundRect(-7.2, -27.5, 14.4, 16.5, 4.2); ctx.fill();
  ctx.fillStyle = ch.accentTrim;
  if (ch.isBoss) { ctx.fillRect(-1.5, -26.5, 3, 12); } // executive tie
  else { ctx.beginPath(); ctx.roundRect(-5, -26.5, 4.5, 13, 2); ctx.fill(); }

  // Expressive arms: typing + mousing when seated at desk, gesturing when reporting/unique trait!
  ctx.strokeStyle = ch.shirt; ctx.lineWidth = 3.4;
  ctx.beginPath();
  if (isSit && isWork) {
    // Left arm tapping keyboard rapidly + right arm gliding mouse on desk!
    const tap = Math.sin(t * 14 + ch.walkPhase) * 1.4;
    const mouse = Math.sin(t * 4.5 + ch.walkPhase) * 2.2;
    ctx.moveTo(-5.5, -23); ctx.lineTo(3, -19.5 + tap);
    ctx.moveTo(5.5, -23); ctx.lineTo(10.5 + mouse, -19.5);
  } else if (isReport || (ch.gesture === 'pitch' && ch.activity === 'meeting')) {
    const wave = Math.sin(t * 7 + ch.walkPhase) * 3.5;
    ctx.moveTo(-6, -23.5); ctx.lineTo(-9, -15);
    ctx.moveTo(6, -23.5); ctx.lineTo(11, -24 + wave);
  } else if (ch.gesture === 'think' && !isWalk) {
    ctx.moveTo(-6, -23.5); ctx.lineTo(-7, -15);
    ctx.moveTo(6, -23.5); ctx.lineTo(4, -30.5); // chin-stroke thinking pose!
  } else if (ch.gesture === 'wave' && !isWalk && Math.sin(t * 1.5) > 0.4) {
    ctx.moveTo(-6, -23.5); ctx.lineTo(-8, -15);
    ctx.moveTo(6, -23.5); ctx.lineTo(10.5, -31 + Math.sin(t * 10) * 2.5);
  } else {
    ctx.moveTo(-6, -23.5); ctx.lineTo(-8.2 - arm * 0.6, -14.5);
    ctx.moveTo(6, -23.5); ctx.lineTo(9 + arm * 0.7, ch.activity === 'coffee' ? -20 : -14.5);
  }
  ctx.stroke();

  // Props: coffee mug, QA clipboard, or tiny mouse indicator
  if (ch.activity === 'coffee') {
    ctx.fillStyle = '#fff'; ctx.fillRect(8.2, -24, 4.8, 5.2);
    ctx.fillStyle = '#78350f'; ctx.fillRect(8.9, -24, 3.4, 1.5);
  } else if (ch.gesture === 'clipboard' && !isWalk && !isSit) {
    ctx.fillStyle = '#d97706'; ctx.fillRect(8, -21, 5.5, 7);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(9, -19.5, 3.5, 4.5);
  }

  // Head + unique hairstyle
  ctx.fillStyle = ch.skin; ctx.beginPath(); ctx.arc(gazeX * 0.4, -34.8, 7.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = ch.hair;
  if (ch.hairStyle === 'bun') {
    ctx.beginPath(); ctx.arc(0, -37.2, 7.5, Math.PI * 0.9, Math.PI * 2.1); ctx.arc(-6, -40.5, 3.6, 0, Math.PI * 2); ctx.fill();
  } else if (ch.hairStyle === 'spiky') {
    ctx.beginPath(); ctx.moveTo(-7, -36); ctx.lineTo(-4, -44); ctx.lineTo(0, -41); ctx.lineTo(3, -44.5); ctx.lineTo(7, -36); ctx.closePath(); ctx.fill();
  } else if (ch.hairStyle === 'curly') {
    ctx.beginPath(); ctx.arc(-4.5, -39.5, 4.2, 0, Math.PI * 2); ctx.arc(0, -41, 4.5, 0, Math.PI * 2); ctx.arc(4.5, -39.2, 4, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(0, -37.2, 7.6, Math.PI * 0.92, Math.PI * 2.08); ctx.fill();
  }

  // Eyes tracking gaze toward monitor / speaker
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(1.6 + gazeX * 0.6, -35.8, 1.8, 2.1);
  ctx.fillRect(4.8 + gazeX * 0.6, -35.8, 1.5, 2.1);

  if (ch.accessory === 'crown') { ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.moveTo(-5.2, -42); ctx.lineTo(-4.2, -48.5); ctx.lineTo(0, -44); ctx.lineTo(4.2, -48.5); ctx.lineTo(5.2, -42); ctx.closePath(); ctx.fill(); }
  else if (ch.accessory === 'headset') { ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.arc(0, -35.8, 8.4, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(-7.3, -34.5, 2.2, 0, Math.PI * 2); ctx.fill(); }
  else if (ch.accessory === 'glasses') { ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.1; ctx.strokeRect(1 + gazeX * 0.4, -37.2, 4, 3); }
  else if (ch.accessory === 'cap') { ctx.fillStyle = '#881337'; ctx.beginPath(); ctx.roundRect(-7.2, -43, 16.5, 4.2, 2); ctx.fill(); }
  else if (ch.accessory === 'badge') { ctx.fillStyle = '#fef08a'; ctx.fillRect(1, -23.5, 3.4, 4.4); }
  ctx.restore();

  const emoji =
    ch.activity === 'reporting' ? '💬' :
    ch.activity === 'walking' ? '🚶' :
    ch.activity === 'coffee' ? '☕' :
    ch.activity === 'meeting' ? '🗣️' :
    ch.activity === 'auditing' ? '🔍' :
    ch.activity === 'typing' ? '💻' : '🛋️';
  const text = `${emoji} ${ch.name}`;
  ctx.font = '600 9.8px system-ui, -apple-system, sans-serif';
  const tw = ctx.measureText(text).width + 12;
  labels.push({
    id: ch.id, text,
    anchorX: sx, anchorY: sy - (48 - sitDrop) * s - bob,
    x: sx - tw / 2, y: sy - (64 - sitDrop) * s - bob,
    w: tw, h: 15.5, selected, running: ch.status === 'running',
  });
}

function drawSpeechBubbles(ctx: CanvasRenderingContext2D, chars: OfficeCharacter[], pr: Proj, p: OfficePalette, w: number, floorFilter: FloorFilter) {
  ctx.font = '600 10px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  const placed: Array<{ bx: number; by: number; tw: number; th: number; sx: number; text: string; alpha: number }> = [];
  for (const b of ACTIVE_BUBBLES) {
    const ch = chars.find((c) => c.id === b.charId);
    if (!ch) continue;
    if (floorFilter === 'f1' && ch.floor >= 0.5) continue;
    if (floorFilter === 'f2' && ch.floor < 0.5) continue;
    const [sx, sy] = project(ch.x, ch.y, ch.floor, pr);
    const alpha = Math.min(1, b.ttl * 1.4, (b.maxTtl - b.ttl + 0.15) * 4.5);
    const tw = ctx.measureText(b.text).width + 16;
    const th = 21;
    let bx = Math.max(10, Math.min(w - tw - 10, sx - tw / 2));
    let by = Math.max(8, sy - 82 * pr.sc - th);
    for (const prev of placed) {
      if (bx < prev.bx + prev.tw + 6 && bx + tw + 6 > prev.bx && by < prev.by + prev.th + 8 && by + th + 8 > prev.by) {
        if (sx >= prev.sx && prev.bx + prev.tw + 10 + tw < w - 10) bx = prev.bx + prev.tw + 10;
        else if (prev.by - th - 9 >= 8) by = prev.by - th - 9;
        else by = prev.by + prev.th + 9;
      }
    }
    placed.push({ bx, by, tw, th, sx, text: b.text, alpha });
  }
  for (const item of placed) {
    ctx.save(); ctx.globalAlpha = item.alpha;
    ctx.fillStyle = p.id === 'midnight-studio' ? '#1e293b' : '#ffffff';
    ctx.strokeStyle = p.accent; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(item.bx, item.by, item.tw, item.th, 10); ctx.fill(); ctx.stroke();
    const tx = Math.max(item.bx + 10, Math.min(item.bx + item.tw - 10, item.sx));
    ctx.beginPath(); ctx.moveTo(tx - 4.5, item.by + item.th - 0.5); ctx.lineTo(tx, item.by + item.th + 6); ctx.lineTo(tx + 4.5, item.by + item.th - 0.5); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = p.ink;
    ctx.fillText(item.text, item.bx + 8, item.by + item.th / 2 + 0.5);
    ctx.restore();
  }
}

function drawResolvedLabels(ctx: CanvasRenderingContext2D, labels: PendingLabel[], p: OfficePalette, w: number) {
  const sorted = [...labels].sort((a, b) => a.y - b.y);
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i];
      a.x = Math.max(8, Math.min(w - a.w - 8, a.x));
      a.y = Math.max(8, a.y);
      for (let j = 0; j < i; j++) {
        const b = sorted[j];
        if (a.x < b.x + b.w + 4 && a.x + a.w + 4 > b.x && a.y < b.y + b.h + 3 && a.y + a.h + 3 > b.y) {
          a.y = b.y - a.h - 4 > 8 ? b.y - a.h - 4 : b.y + b.h + 4;
        }
      }
    }
  }
  ctx.font = '600 9.8px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  for (const lb of sorted) {
    const cx = lb.x + lb.w / 2; const cy = lb.y + lb.h;
    if (Math.hypot(cx - lb.anchorX, cy - lb.anchorY) > 22) {
      ctx.strokeStyle = p.id === 'midnight-studio' ? 'rgba(148,163,184,0.45)' : 'rgba(100,116,139,0.4)';
      ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(lb.anchorX, lb.anchorY); ctx.lineTo(cx, cy); ctx.stroke();
    }
    ctx.fillStyle = p.pillBg;
    ctx.strokeStyle = lb.selected ? '#f59e0b' : lb.running ? '#10b981' : 'rgba(100,116,139,0.38)';
    ctx.lineWidth = lb.selected ? 1.6 : 1;
    ctx.beginPath(); ctx.roundRect(lb.x, lb.y, lb.w, lb.h, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = p.ink; ctx.fillText(lb.text, lb.x + 6, lb.y + lb.h / 2 + 0.5);
  }
}

function drawFloorSlab(
  ctx: CanvasRenderingContext2D, floor: number, w: number, d: number, pr: Proj,
  p: OfficePalette, tileA: string, tileB: string, tagText: string, hasCutout = false
) {
  if (!hasCutout) {
    drawIsoBox(ctx, 0, 0, w, d, -14, 14, floor, pr, tileA, p.slabEdgeLeft, p.slabEdgeRight, 'rgba(0,0,0,0.08)');
  } else {
    drawIsoBox(ctx, 0, d - 0.08, w, 0.08, -14, 14, floor, pr, tileA, p.slabEdgeLeft, p.slabEdgeRight);
    drawIsoBox(ctx, w - 0.08, 0, 0.08, d, -14, 14, floor, pr, tileA, p.slabEdgeLeft, p.slabEdgeRight);
  }
  for (let gx = 0; gx < w; gx++) {
    for (let gy = 0; gy < d; gy++) {
      if (hasCutout && gx === 6 && gy >= 2 && gy <= 4) continue;
      poly(ctx, [project(gx, gy, floor, pr), project(gx + 1, gy, floor, pr), project(gx + 1, gy + 1, floor, pr), project(gx, gy + 1, floor, pr)], (gx + gy) % 2 === 0 ? tileA : tileB, 'rgba(100,116,139,0.11)', 0.55);
    }
  }
  if (hasCutout) {
    poly(ctx, [project(6, 2, floor, pr), project(7, 2, floor, pr), project(7, 5, floor, pr), project(6, 5, floor, pr)], undefined, p.metal, 1.5);
    drawIsoBox(ctx, 5.96, 2.0, 0.05, 2.95, 0, 18, floor, pr, p.glassEdge, p.glassFill, p.glassFill, p.glassEdge);
    drawIsoBox(ctx, 6.96, 2.0, 0.05, 2.95, 0, 18, floor, pr, p.glassEdge, p.glassFill, p.glassFill, p.glassEdge);
  }
  drawIsoBox(ctx, 0, 0, w, 0.14, 0, 74, floor, pr, p.wallTrim, p.wallLeft, p.wallRight);
  drawIsoBox(ctx, 0, 0, 0.14, d, 0, 74, floor, pr, p.wallTrim, p.wallRight, p.wallLeft);
  for (let wx = 0.8; wx < w - 1.2; wx += 2.2) {
    if (floor === 1 && wx > 2.6 && wx < 5.6) continue;
    if (floor === 0 && wx > 4.6 && wx < 6.8) continue;
    drawIsoBox(ctx, wx, 0.02, 1.55, 0.13, 18, 42, floor, pr, p.wallTrim, p.windowSky, p.windowSkyLow, p.glassEdge);
    poly(ctx, [project(wx + 0.15, 0.16, floor + 56 / FLOOR_HEIGHT_PX, pr), project(wx + 0.55, 0.16, floor + 56 / FLOOR_HEIGHT_PX, pr), project(wx + 0.25, 0.16, floor + 22 / FLOOR_HEIGHT_PX, pr)], 'rgba(255,255,255,0.28)');
  }
  const [cornerX, cornerY] = project(0, d, floor, pr);
  ctx.font = '700 9.5px system-ui, -apple-system, sans-serif';
  const tw = ctx.measureText(tagText).width + 14;
  const tx = Math.max(10, cornerX - tw - 20); const ty = cornerY - 11;
  ctx.strokeStyle = p.accent; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(tx + tw, ty + 8.5); ctx.lineTo(cornerX - 2, cornerY - 3); ctx.stroke();
  ctx.fillStyle = p.pillBg; ctx.beginPath(); ctx.roundRect(tx, ty, tw, 17, 8.5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = p.accent; ctx.textBaseline = 'middle'; ctx.fillText(tagText, tx + 7, ty + 8.8);
}

export function renderVirtualOffice(
  ctx: CanvasRenderingContext2D, width: number, height: number,
  palette: OfficePalette, characters: OfficeCharacter[], floorFilter: FloorFilter,
  timeSec: number, selectedId: string | null
): void {
  drawBackdrop(ctx, width, height, palette, timeSec);
  const sc = floorFilter === 'both'
    ? Math.min(width / 860, height / 515)
    : Math.min(width / 760, height / 410);
  const pr: Proj = {
    sc, tw: BASE_TILE_W * sc, th: BASE_TILE_H * sc, fh: FLOOR_HEIGHT_PX * sc,
    ox: floorFilter === 'f2' ? width * 0.49 : width * 0.44,
    oy: floorFilter === 'both' ? height * 0.52 : floorFilter === 'f2' ? height * 0.65 : height * 0.25,
  };

  const showF1 = floorFilter === 'both' || floorFilter === 'f1';
  const showF2 = floorFilter === 'both' || floorFilter === 'f2';
  const labels: PendingLabel[] = [];

  if (showF1) {
    drawExteriorBase(ctx, pr, palette);
    drawFloorSlab(ctx, 0, GRID_W, GRID_D, pr, palette, palette.f1FloorA, palette.f1FloorB, 'F1 · DEV, QA & LOUNGE');
    drawWallBoard(ctx, 5.85, 0.12, 1.35, 0, pr, palette, false, timeSec);
    drawWallClock(ctx, 2.55, 0.15, 0, pr, palette, timeSec);
    for (const k of F1_DESKS) drawDeskWithMonitors(ctx, k.x, k.y, k.w, k.d, 0, pr, palette, timeSec, k.lamp);
    drawIsoBox(ctx, F1_RACK.x, F1_RACK.y, F1_RACK.w, F1_RACK.d, 0, 62, 0, pr, '#334155', '#0f172a', '#1e293b', '#475569');
    for (let r = 0; r < 6; r++) {
      const [lx, ly] = project(F1_RACK.x + 0.15, F1_RACK.y + 0.59, (8 + r * 8.5) / FLOOR_HEIGHT_PX, pr);
      ctx.fillStyle = Math.sin(timeSec * 5 + r * 1.9) > -0.25 ? (r === 2 ? '#f59e0b' : r === 4 ? '#38bdf8' : '#10b981') : '#334155';
      ctx.fillRect(lx, ly, 4 * sc, 2.6 * sc); ctx.fillRect(lx + 7 * sc, ly, 4 * sc, 2.6 * sc);
    }
    drawIsoBox(ctx, F1_PRINTER.x, F1_PRINTER.y, F1_PRINTER.w, F1_PRINTER.d, 0, 18, 0, pr, palette.deskTop, palette.deskSide, palette.deskDark);
    drawIsoBox(ctx, F1_PRINTER.x + 0.08, F1_PRINTER.y + 0.08, 0.62, 0.4, 18, 13, 0, pr, '#f8fafc', '#cbd5e1', '#94a3b8');
    drawIsoBox(ctx, F1_COOLER.x, F1_COOLER.y, F1_COOLER.w, F1_COOLER.d, 0, 24, 0, pr, '#e2e8f0', '#cbd5e1', '#94a3b8');
    drawIsoBox(ctx, F1_COOLER.x + 0.06, F1_COOLER.y + 0.06, 0.3, 0.3, 24, 14, 0, pr, '#bae6fd', '#38bdf8', '#0284c7');
    drawIsoBox(ctx, F1_BAR.x, F1_BAR.y, F1_BAR.w, F1_BAR.d, 0, 22, 0, pr, '#f1f5f9', palette.deskSide, palette.deskDark, 'rgba(0,0,0,0.12)');
    drawIsoBox(ctx, F1_BAR.x + 0.25, F1_BAR.y + 0.12, 0.48, 0.36, 22, 16, 0, pr, '#cbd5e1', '#dc2626', '#991b1b');
    drawIsoBox(ctx, F1_BAR.x + 1.25, F1_BAR.y + 0.12, 0.44, 0.42, 22, 24, 0, pr, '#e2e8f0', '#cbd5e1', '#94a3b8');
    const [sx, sy] = project(F1_BAR.x + 0.92, F1_BAR.y + 0.32, 26 / FLOOR_HEIGHT_PX, pr);
    ctx.strokeStyle = palette.id === 'midnight-studio' ? 'rgba(226,232,240,0.5)' : 'rgba(100,116,139,0.42)';
    ctx.lineWidth = 1.4 * sc;
    for (let i = 0; i < 2; i++) {
      const dr = ((timeSec * 14 + i * 10) % 18) * sc;
      ctx.beginPath(); ctx.moveTo(sx + i * 6 * sc, sy - dr); ctx.quadraticCurveTo(sx + (i * 6 + 3) * sc, sy - dr - 5 * sc, sx + (i * 6 - 1) * sc, sy - dr - 10 * sc); ctx.stroke();
    }
    poly(ctx, [project(F1_SOFA.x - 0.3, F1_SOFA.y - 0.2, 0, pr), project(F1_SOFA.x + 2.2, F1_SOFA.y - 0.2, 0, pr), project(F1_SOFA.x + 2.2, F1_SOFA.y + 1.75, 0, pr), project(F1_SOFA.x - 0.3, F1_SOFA.y + 1.75, 0, pr)], palette.rugF1, palette.rugF1Trim, 1.1);
    drawIsoBox(ctx, F1_SOFA.x, F1_SOFA.y, F1_SOFA.w, F1_SOFA.d, 0, 11, 0, pr, palette.sofa, palette.sofaShade, '#0f172a');
    drawIsoBox(ctx, F1_SOFA.x, F1_SOFA.y, F1_SOFA.w, 0.2, 11, 13, 0, pr, palette.sofa, palette.sofaShade, '#0f172a');
    drawIsoBox(ctx, F1_SOFA.x + 0.25, F1_SOFA.y + 0.22, 0.28, 0.18, 11, 8, 0, pr, palette.pillow, palette.pillow, '#d97706');
    drawIsoBox(ctx, F1_TABLE.x, F1_TABLE.y, F1_TABLE.w, F1_TABLE.d, 0, 9.5, 0, pr, palette.deskTop, palette.deskSide, palette.deskDark);
    drawPlant(ctx, 0.55, 6.2, 0, pr, palette, timeSec);
    drawPlant(ctx, 9.45, 6.25, 0, pr, palette, timeSec);
    characters.filter((c) => c.floor < 0.5).sort((a, b) => a.x + a.y - (b.x + b.y)).forEach((c) => drawCharacter(ctx, c, pr, palette, timeSec, c.id === selectedId, labels));
    drawDoors(ctx, pr, palette);
    drawExteriorForeground(ctx, pr, palette, timeSec);
  }

  if (floorFilter === 'both') {
    drawStaircase(ctx, pr, palette);
    drawIsoBox(ctx, 0.2, 5.85, 0.16, 0.16, 0, FLOOR_HEIGHT_PX - 14, 0, pr, palette.metal, palette.metal, '#0f172a');
    drawIsoBox(ctx, 9.6, 0.3, 0.16, 0.16, 0, FLOOR_HEIGHT_PX - 14, 0, pr, palette.metal, palette.metal, '#0f172a');
  }

  if (showF2) {
    drawFloorSlab(ctx, 1, GRID_W, GRID_D - 1.0, pr, palette, palette.f2FloorA, palette.f2FloorB, 'F2 · CEO, BOARDROOM & GROWTH', floorFilter === 'both');
    poly(ctx, [project(1.7, 2.7, 1, pr), project(5.05, 2.7, 1, pr), project(5.05, 5.2, 1, pr), project(1.7, 5.2, 1, pr)], palette.rugF2, palette.rugF2Trim, 1.1);
    drawWallBoard(ctx, 3.35, 0.12, 1.85, 1, pr, palette, true, timeSec);
    drawBookshelf(ctx, 1, pr, palette);
    drawDeskWithMonitors(ctx, F2_CEO.x, F2_CEO.y, F2_CEO.w, F2_CEO.d, 1, pr, palette, timeSec, F2_CEO.lamp);
    drawDeskWithMonitors(ctx, F2_GROWTH.x, F2_GROWTH.y, F2_GROWTH.w, F2_GROWTH.d, 1, pr, palette, timeSec, F2_GROWTH.lamp);
    drawConferenceTable(ctx, 1, pr, palette, timeSec);
    drawPlant(ctx, 0.55, 5.3, 1, pr, palette, timeSec);
    drawPlant(ctx, 9.25, 4.9, 1, pr, palette, timeSec);
    characters.filter((c) => c.floor >= 0.5).sort((a, b) => a.x + a.y - (b.x + b.y)).forEach((c) => drawCharacter(ctx, c, pr, palette, timeSec, c.id === selectedId, labels));
    drawIsoBox(ctx, 0, GRID_D - 1.08, 10.0, 0.07, 0, 20, 1, pr, palette.glassEdge, palette.glassFill, palette.glassFill, palette.glassEdge);
  }

  drawResolvedLabels(ctx, labels, palette, width);
  drawSpeechBubbles(ctx, characters, pr, palette, width, floorFilter);
}
