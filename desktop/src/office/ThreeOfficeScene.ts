import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { AdaptiveQualityMonitor, type QualityTier } from './AdaptiveQualityMonitor';
import { createHumanoidRig, type HumanoidPoseState, type HumanoidRigHandle } from './HumanoidRig';

export type OfficeCameraPreset = 'overview' | 'floor1' | 'floor2' | 'follow' | 'reset';

export interface OfficeAgentInput {
  id: string;
  name: string;
  role: string;
  provider?: string;
  coordinator?: boolean;
  status: 'idle' | 'running' | 'working' | 'blocked' | 'error' | 'sleeping';
  recentLine?: string;
  accentHex?: string;
}

export interface OfficeTelemetryEvent {
  id: string;
  timestamp: number;
  kind: 'mcp' | 'tool' | 'mail' | 'handoff' | 'milestone' | 'report' | 'blocked' | 'pty';
  agentId: string | null;
  agentName: string;
  targetAgentName?: string;
  label: string;
}

export interface ThreeOfficeStats {
  activeAgents: number;
  totalAgents: number;
  qualityTier: QualityTier;
  fps: number;
  milestonesCount: number;
  backlogCount: number;
  connectedToolsCount: number;
}

export interface ThreeOfficeHandle {
  updateAgents(agents: OfficeAgentInput[], metrics?: { milestonesCount?: number; backlogCount?: number; connectedToolsCount?: number }): void;
  pushTelemetry(event: OfficeTelemetryEvent): void;
  setTheme(theme: 'light' | 'dark'): void;
  setCameraPreset(preset: OfficeCameraPreset, agentId?: string): void;
  getStats(): ThreeOfficeStats;
  dispose(): void;
}

interface DeskSlot {
  id: string;
  floor: 1 | 2;
  deskPos: THREE.Vector3;
  chairPos: THREE.Vector3;
  facingYaw: number;
  screenCanvas: HTMLCanvasElement;
  screenCtx: CanvasRenderingContext2D | null;
  screenTexture: THREE.CanvasTexture;
}

interface AgentActor {
  id: string;
  name: string;
  role: string;
  floor: 1 | 2;
  homeSlot: DeskSlot;
  rig: HumanoidRigHandle;
  position: THREE.Vector3;
  waypoints: THREE.Vector3[];
  poseState: HumanoidPoseState;
  status: OfficeAgentInput['status'];
  recentLine: string;
  talkUntilMs: number;
  bubbleEl: HTMLDivElement | null;
  bubbleExpiresAt: number;
}

const ROLE_ACCENTS: Record<string, string> = {
  coordinator: '#D9411E',
  ceo: '#D9411E',
  lead: '#D9411E',
  frontend: '#2563EB',
  backend: '#0F766E',
  qa: '#157A4C',
  security: '#B91C1C',
  ops: '#4338CA',
  design: '#B45309',
  growth: '#BE123C',
};

function pickAccent(role: string, explicit?: string): string {
  if (explicit && /^#[0-9a-fA-F]{6}$/.test(explicit)) return explicit;
  const lower = String(role || '').toLowerCase();
  for (const [k, hex] of Object.entries(ROLE_ACCENTS)) {
    if (lower.includes(k)) return hex;
  }
  return '#3B4252';
}

// Collision-free 3D staircase waypoints connecting Floor 1 (y=0) <-> Floor 2 (y=3.6)
const STAIR_BOTTOM = new THREE.Vector3(8.2, 0, -2.5);
const STAIR_MID = new THREE.Vector3(8.2, 1.8, -5.2);
const STAIR_TOP = new THREE.Vector3(8.2, 3.6, -7.8);

function buildPathWaypoints(fromPos: THREE.Vector3, fromFloor: 1 | 2, toPos: THREE.Vector3, toFloor: 1 | 2): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  const aisleZ = fromFloor === 1 ? 0.4 : -2.0;
  pts.push(new THREE.Vector3(fromPos.x, fromFloor === 1 ? 0 : 3.6, aisleZ));
  if (fromFloor !== toFloor) {
    if (fromFloor === 1) {
      pts.push(STAIR_BOTTOM.clone(), STAIR_MID.clone(), STAIR_TOP.clone());
    } else {
      pts.push(STAIR_TOP.clone(), STAIR_MID.clone(), STAIR_BOTTOM.clone());
    }
  }
  const destAisleZ = toFloor === 1 ? 0.4 : -2.0;
  pts.push(new THREE.Vector3(toPos.x, toFloor === 1 ? 0 : 3.6, destAisleZ));
  pts.push(toPos.clone());
  return pts;
}

export function createThreeOfficeScene(
  container: HTMLElement,
  options: {
    theme: 'light' | 'dark';
    onSelectAgent?: (agentId: string) => void;
    onQualityChange?: (tier: QualityTier) => void;
    onContextLost?: () => void;
  }
): ThreeOfficeHandle {
  const scene = new THREE.Scene();
  let currentTheme = options.theme;

  const width = Math.max(320, container.clientWidth || 960);
  const height = Math.max(240, container.clientHeight || 560);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 140);
  camera.position.set(17, 15, 20);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.innerHTML = '';
  container.style.position = 'relative';
  container.appendChild(renderer.domElement);

  // Overlay layer for real-time telemetry speech bubbles (ZERO hardcoded dialogue!)
  const overlayLayer = document.createElement('div');
  overlayLayer.className = 'office3d-overlay';
  overlayLayer.style.position = 'absolute';
  overlayLayer.style.inset = '0';
  overlayLayer.style.pointerEvents = 'none';
  overlayLayer.style.overflow = 'hidden';
  container.appendChild(overlayLayer);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI / 2.15;
  controls.minPolarAngle = 0.25;
  controls.minDistance = 6;
  controls.maxDistance = 44;
  controls.target.set(0, 1.8, -1.2);

  // Lighting
  const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.95);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
  dirLight.position.set(14, 22, 16);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 60;
  const d = 18;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  scene.add(dirLight);

  const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.35);
  fillLight.position.set(-14, 10, -10);
  scene.add(fillLight);

  // Track static geometries/materials/textures for strict disposal
  const trackedGeos: THREE.BufferGeometry[] = [];
  const trackedMats: THREE.Material[] = [];
  const trackedTextures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    trackedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    trackedMats.push(m);
    return m;
  };

  // Architectural Materials
  const courtyardMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3f6246, roughness: 0.95 }));
  const roadMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c303a, roughness: 0.9 }));
  const floor1Mat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9cbb8, roughness: 0.72 }));
  const floor2Mat = trackMat(new THREE.MeshStandardMaterial({ color: 0xbfc4cc, roughness: 0.65 }));
  const wallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.85 }));
  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94b8d8, transparent: true, opacity: 0.24, roughness: 0.15, metalness: 0.1 })
  );
  const frameMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.45, metalness: 0.5 }));
  const deskWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb99872, roughness: 0.6 }));
  const chairMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x222630, roughness: 0.75 }));
  const hardwareMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x171a21, roughness: 0.4, metalness: 0.4 }));
  const mousePadMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x272c38, roughness: 0.85 }));
  const accentMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9411e, roughness: 0.45 }));

  // Exterior courtyard & EV parking bay
  const lawn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(36, 0.2, 28)), courtyardMat);
  lawn.position.set(0, -0.22, 0);
  lawn.receiveShadow = true;
  scene.add(lawn);

  const driveway = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.5, 0.08, 7.5)), roadMat);
  driveway.position.set(-7.5, -0.09, 10.6);
  driveway.receiveShadow = true;
  scene.add(driveway);

  // Stylized EV parked cleanly outside
  const evGroup = new THREE.Group();
  const evBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.62, 1.35)), trackMat(new THREE.MeshStandardMaterial({ color: 0x2d3748, roughness: 0.35, metalness: 0.5 })));
  evBody.position.y = 0.42;
  evBody.castShadow = true;
  const evCabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.44, 1.15)), glassMat);
  evCabin.position.set(-0.1, 0.9, 0);
  evGroup.add(evBody, evCabin);
  evGroup.position.set(-7.8, 0, 10.5);
  scene.add(evGroup);

  // Wide 24x16 Floor 1 slab
  const floor1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24, 0.2, 16)), floor1Mat);
  floor1.position.set(0, -0.1, -1);
  floor1.receiveShadow = true;
  scene.add(floor1);

  // Back & side architectural walls with glass frames
  const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24, 7.4, 0.25)), wallMat);
  backWall.position.set(0, 3.6, -9);
  backWall.receiveShadow = true;
  scene.add(backWall);

  const leftWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.25, 7.4, 16)), wallMat);
  leftWall.position.set(-12, 3.6, -1);
  leftWall.receiveShadow = true;
  scene.add(leftWall);

  // Glass front entrance & sliding doors
  const frontGlassL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.5, 3.2, 0.1)), glassMat);
  frontGlassL.position.set(-7.6, 1.6, 7);
  const frontGlassR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.5, 3.2, 0.1)), glassMat);
  frontGlassR.position.set(7.6, 1.6, 7);
  const doorFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 0.14, 0.2)), frameMat);
  doorFrame.position.set(0, 3.15, 7);
  scene.add(frontGlassL, frontGlassR, doorFrame);

  // Floor 2 Mezzanine (Executive & Telemetry War Room, y = 3.6)
  const floor2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22.5, 0.24, 8.2)), floor2Mat);
  floor2.position.set(-0.6, 3.48, -4.9);
  floor2.receiveShadow = true;
  floor2.castShadow = true;
  scene.add(floor2);

  // Glass balcony railing overlooking Floor 1
  const railGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.2, 1.0, 0.08)), glassMat);
  railGlass.position.set(-3.2, 4.1, -0.82);
  const railBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.2, 0.07, 0.12)), frameMat);
  railBar.position.set(-3.2, 4.62, -0.82);
  scene.add(railGlass, railBar);

  // Physical Open Staircase (14 steps from y=0..3.6 along x=8.2, z=-2.2 -> -7.8)
  const stepCount = 14;
  for (let i = 0; i < stepCount; i += 1) {
    const t = (i + 0.5) / stepCount;
    const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.16, 0.44)), deskWoodMat);
    step.position.set(8.2, t * 3.55, -2.2 - t * 5.6);
    step.castShadow = true;
    step.receiveShadow = true;
    scene.add(step);
  }

  // Server Rack (Floor 1 left-back) with live status LED strip
  const rack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 2.4, 0.9)), hardwareMat);
  rack.position.set(-10.8, 1.2, -7.2);
  rack.castShadow = true;
  const rackLed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 1.8, 0.08)), trackMat(new THREE.MeshBasicMaterial({ color: 0x3dd68c })));
  rackLed.position.set(-10.22, 1.2, -6.9);
  scene.add(rack, rackLed);

  // Coffee Lounge (Floor 1 right-front)
  const counter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.95, 0.9)), deskWoodMat);
  counter.position.set(8.4, 0.48, 4.5);
  counter.castShadow = true;
  const sofa = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.65, 1.0)), trackMat(new THREE.MeshStandardMaterial({ color: 0x3a4354, roughness: 0.9 })));
  sofa.position.set(4.5, 0.32, 4.7);
  sofa.castShadow = true;
  scene.add(counter, sofa);

  // Giant Wall Telemetry Screen on Floor 2 Back Wall (live CanvasTexture!)
  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = 768;
  wallCanvas.height = 256;
  const wallCtx = wallCanvas.getContext('2d');
  const wallTex = new THREE.CanvasTexture(wallCanvas);
  trackedTextures.push(wallTex);
  const wallScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(7.6, 2.5)),
    trackMat(new THREE.MeshBasicMaterial({ map: wallTex }))
  );
  wallScreen.position.set(-2.5, 5.45, -8.82);
  const wallBezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.85, 2.75, 0.12)), hardwareMat);
  wallBezel.position.set(-2.5, 5.45, -8.88);
  scene.add(wallBezel, wallScreen);

  // Build 10 Dual-Monitor Workstations (8 on Floor 1, 2 Executive on Floor 2)
  const deskSlots: DeskSlot[] = [];
  const createWorkstation = (id: string, floor: 1 | 2, x: number, z: number, facingYaw: number): DeskSlot => {
    const baseY = floor === 1 ? 0 : 3.6;
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = facingYaw;

    // Desk top + legs
    const top = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.08, 1.0)), deskWoodMat);
    top.position.set(0, 0.74, 0);
    top.castShadow = true;
    top.receiveShadow = true;
    const legL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.74, 0.85)), frameMat);
    legL.position.set(-0.96, 0.37, 0);
    const legR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.74, 0.85)), frameMat);
    legR.position.set(0.96, 0.37, 0);

    // Dynamic monitor texture
    const screenCanvas = document.createElement('canvas');
    screenCanvas.width = 256;
    screenCanvas.height = 128;
    const screenCtx = screenCanvas.getContext('2d');
    const screenTexture = new THREE.CanvasTexture(screenCanvas);
    trackedTextures.push(screenTexture);
    const screenMat = trackMat(new THREE.MeshBasicMaterial({ map: screenTexture }));

    // Dual monitors angled slightly toward seated agent
    const monL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.76, 0.44, 0.05)), hardwareMat);
    monL.position.set(-0.4, 1.12, -0.26);
    monL.rotation.y = 0.12;
    const screenL = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.7, 0.38)), screenMat);
    screenL.position.set(0, 0, 0.028);
    monL.add(screenL);

    const monR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.76, 0.44, 0.05)), hardwareMat);
    monR.position.set(0.4, 1.12, -0.26);
    monR.rotation.y = -0.12;
    const screenR = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.7, 0.38)), screenMat);
    screenR.position.set(0, 0, 0.028);
    monR.add(screenR);

    // Mechanical keyboard + Mousepad + 3D Mouse (aligned with agent's seated hands!)
    const keyboard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.54, 0.03, 0.18)), hardwareMat);
    keyboard.position.set(-0.14, 0.795, 0.14);
    const mousepad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.01, 0.26)), mousePadMat);
    mousepad.position.set(0.44, 0.785, 0.16);
    const mouse3d = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.035, 0.12)), accentMat);
    mouse3d.position.set(0.44, 0.805, 0.16);

    // Ergonomic swivel chair
    const chairSeat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.08, 0.54)), chairMat);
    chairSeat.position.set(0, 0.46, 0.74);
    const chairBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.52, 0.62, 0.08)), chairMat);
    chairBack.position.set(0, 0.8, 0.99);
    const chairStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.44, 8)), frameMat);
    chairStem.position.set(0, 0.22, 0.74);

    group.add(top, legL, legR, monL, monR, keyboard, mousepad, mouse3d, chairSeat, chairBack, chairStem);
    scene.add(group);

    // Compute world chair position
    const localChair = new THREE.Vector3(0, 0, 0.72).applyAxisAngle(new THREE.Vector3(0, 1, 0), facingYaw);
    const chairPos = new THREE.Vector3(x + localChair.x, baseY, z + localChair.z);
    return {
      id,
      floor,
      deskPos: new THREE.Vector3(x, baseY, z),
      chairPos,
      facingYaw: facingYaw + Math.PI, // face monitor (-z in desk local space)
      screenCanvas,
      screenCtx,
      screenTexture,
    };
  };

  // Floor 1: 8 roomy workstations in 2 clean rows
  const f1Coords: Array<[number, number, number]> = [
    [-8.2, -4.6, 0],
    [-4.6, -4.6, 0],
    [-1.0, -4.6, 0],
    [2.6, -4.6, 0],
    [-8.2, 2.8, Math.PI],
    [-4.6, 2.8, Math.PI],
    [-1.0, 2.8, Math.PI],
    [2.6, 2.8, Math.PI],
  ];
  f1Coords.forEach(([x, z, yaw], idx) => deskSlots.push(createWorkstation(`f1-desk-${idx}`, 1, x, z, yaw)));

  // Floor 2: 2 Executive / Coordinator workstations
  deskSlots.push(createWorkstation('f2-ceo-0', 2, -6.4, -4.4, 0));
  deskSlots.push(createWorkstation('f2-lead-1', 2, 1.8, -4.4, 0));

  let statsData = { milestonesCount: 0, backlogCount: 0, connectedToolsCount: 0 };
  const actors = new Map<string, AgentActor>();
  const qualityMonitor = new AdaptiveQualityMonitor();
  let lastFps = 60;
  let disposed = false;
  let rafId = 0;
  let followAgentId: string | null = null;
  let desiredCamPos: THREE.Vector3 | null = null;
  let desiredTarget: THREE.Vector3 | null = null;

  const paintMonitor = (slot: DeskSlot, name: string, status: string, line: string) => {
    const ctx = slot.screenCtx;
    if (!ctx) return;
    ctx.fillStyle = currentTheme === 'dark' ? '#0B0C0E' : '#14171D';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = status === 'running' || status === 'working' ? '#3DD68C' : status === 'blocked' || status === 'error' ? '#F87171' : '#7E8696';
    ctx.fillRect(0, 0, 256, 6);
    ctx.fillStyle = '#F2F3F5';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(name.slice(0, 18), 10, 28);
    ctx.fillStyle = '#9CA3AF';
    ctx.font = '11px monospace';
    ctx.fillText(`STATE: ${status.toUpperCase()}`, 10, 48);
    ctx.fillStyle = '#CBD5E1';
    const cleanLine = String(line || 'Ready · awaiting task').slice(0, 30);
    ctx.fillText(`> ${cleanLine}`, 10, 78);
    slot.screenTexture.needsUpdate = true;
  };

  const paintWallTelemetry = () => {
    if (!wallCtx) return;
    wallCtx.fillStyle = '#0B0C0E';
    wallCtx.fillRect(0, 0, 768, 256);
    wallCtx.strokeStyle = '#262B34';
    wallCtx.lineWidth = 4;
    wallCtx.strokeRect(4, 4, 760, 248);

    wallCtx.fillStyle = '#FF5733';
    wallCtx.fillRect(24, 24, 14, 14);
    wallCtx.fillStyle = '#F2F3F5';
    wallCtx.font = 'bold 24px sans-serif';
    wallCtx.fillText('NATERO LIVE TELEMETRY', 50, 39);

    const activeCount = [...actors.values()].filter((a) => a.status === 'running' || a.status === 'working').length;
    const boxes = [
      { label: 'ACTIVE AGENTS', val: `${activeCount}/${actors.size}` },
      { label: 'MILESTONES', val: String(statsData.milestonesCount) },
      { label: 'BACKLOG', val: String(statsData.backlogCount) },
      { label: 'TOOLS CONNECTED', val: String(statsData.connectedToolsCount) },
    ];
    boxes.forEach((b, i) => {
      const bx = 24 + i * 182;
      wallCtx.fillStyle = '#14171D';
      wallCtx.fillRect(bx, 74, 168, 144);
      wallCtx.fillStyle = '#7E8696';
      wallCtx.font = 'bold 13px monospace';
      wallCtx.fillText(b.label, bx + 14, 106);
      wallCtx.fillStyle = '#F2F3F5';
      wallCtx.font = 'bold 46px monospace';
      wallCtx.fillText(b.val, bx + 14, 176);
    });
    wallTex.needsUpdate = true;
  };

  const applyThemeColors = (theme: 'light' | 'dark') => {
    currentTheme = theme;
    scene.background = new THREE.Color(theme === 'dark' ? 0x0b0c0e : 0xe9eae5);
    scene.fog = new THREE.Fog(theme === 'dark' ? 0x0b0c0e : 0xe9eae5, 34, 82);
    wallMat.color.setHex(theme === 'dark' ? 0x1a1e26 : 0xe8e8e4);
    floor1Mat.color.setHex(theme === 'dark' ? 0x222630 : 0xd9cbb8);
    floor2Mat.color.setHex(theme === 'dark' ? 0x1b2029 : 0xcbd0d8);
    hemiLight.intensity = theme === 'dark' ? 0.65 : 0.98;
    paintWallTelemetry();
  };
  applyThemeColors(options.theme);

  const showBubble = (actor: AgentActor, text: string, tone: 'normal' | 'alert' = 'normal') => {
    const clean = String(text || '').trim().slice(0, 72);
    if (!clean) return;
    if (!actor.bubbleEl) {
      const el = document.createElement('div');
      el.className = 'office3d-bubble';
      overlayLayer.appendChild(el);
      actor.bubbleEl = el;
    }
    actor.bubbleEl.textContent = `${actor.name}: ${clean}`;
    actor.bubbleEl.dataset.tone = tone;
    actor.bubbleEl.style.opacity = '1';
    actor.bubbleExpiresAt = performance.now() + 4500;
  };

  const updateAgents: ThreeOfficeHandle['updateAgents'] = (inputAgents, metrics) => {
    if (metrics) {
      statsData = {
        milestonesCount: metrics.milestonesCount ?? statsData.milestonesCount,
        backlogCount: metrics.backlogCount ?? statsData.backlogCount,
        connectedToolsCount: metrics.connectedToolsCount ?? statsData.connectedToolsCount,
      };
    }

    const incomingIds = new Set(inputAgents.map((a) => a.id));
    for (const [id, actor] of actors.entries()) {
      if (!incomingIds.has(id)) {
        scene.remove(actor.rig.root);
        actor.rig.dispose();
        actor.bubbleEl?.remove();
        actors.delete(id);
      }
    }

    const f2Slots = deskSlots.filter((s) => s.floor === 2);
    const f1Slots = deskSlots.filter((s) => s.floor === 1);
    let f2Idx = 0;
    let f1Idx = 0;

    inputAgents.forEach((ag) => {
      let actor = actors.get(ag.id);
      if (!actor) {
        const isExec = Boolean(ag.coordinator) || /ceo|lead|architect/i.test(ag.role || ag.name);
        const slot =
          isExec && f2Idx < f2Slots.length
            ? f2Slots[f2Idx++]
            : f1Slots[f1Idx++ % f1Slots.length];
        const rig = createHumanoidRig({
          id: ag.id,
          name: ag.name,
          role: ag.role,
          accentHex: pickAccent(ag.role, ag.accentHex),
        });
        rig.root.position.copy(slot.chairPos);
        rig.root.rotation.y = slot.facingYaw;
        rig.root.userData.agentId = ag.id;
        scene.add(rig.root);

        actor = {
          id: ag.id,
          name: ag.name,
          role: ag.role,
          floor: slot.floor,
          homeSlot: slot,
          rig,
          position: slot.chairPos.clone(),
          waypoints: [],
          poseState: ag.status === 'running' || ag.status === 'working' ? 'sit_working' : 'sleeping_at_desk',
          status: ag.status,
          recentLine: ag.recentLine || '',
          talkUntilMs: 0,
          bubbleEl: null,
          bubbleExpiresAt: 0,
        };
        actor.rig.setPoseState(actor.poseState, performance.now());
        actors.set(ag.id, actor);
      } else {
        actor.name = ag.name;
        actor.status = ag.status;
        actor.recentLine = ag.recentLine || actor.recentLine;
        if (actor.waypoints.length === 0 && performance.now() > actor.talkUntilMs) {
          const desired: HumanoidPoseState =
            ag.status === 'blocked' || ag.status === 'error'
              ? 'alert_blocked'
              : ag.status === 'running' || ag.status === 'working'
              ? 'sit_working'
              : 'sleeping_at_desk';
          if (actor.poseState !== desired) {
            actor.poseState = desired;
            actor.rig.setPoseState(desired, performance.now());
          }
        }
      }
      paintMonitor(actor.homeSlot, actor.name, actor.status, actor.recentLine);
    });

    paintWallTelemetry();
  };

  const pushTelemetry: ThreeOfficeHandle['pushTelemetry'] = (ev) => {
    const actor =
      (ev.agentId && actors.get(ev.agentId)) ||
      [...actors.values()].find((a) => a.name.toLowerCase() === String(ev.agentName || '').toLowerCase()) ||
      [...actors.values()][0];
    if (!actor) return;

    const now = performance.now();
    if (ev.kind === 'blocked') {
      actor.poseState = 'alert_blocked';
      actor.rig.setPoseState('alert_blocked', now);
      showBubble(actor, ev.label, 'alert');
      return;
    }

    if (ev.kind === 'handoff' || ev.kind === 'mail') {
      const target =
        (ev.targetAgentName &&
          [...actors.values()].find((a) => a.name.toLowerCase() === ev.targetAgentName!.toLowerCase())) ||
        [...actors.values()].find((a) => a.id !== actor.id);
      if (target) {
        const meetPos = target.homeSlot.chairPos.clone().add(new THREE.Vector3(0.95, 0, 0.35));
        actor.waypoints = buildPathWaypoints(actor.position, actor.floor, meetPos, target.floor);
        actor.talkUntilMs = now + 4200;
        actor.poseState = 'walk_handoff';
        actor.rig.setPoseState('walk_handoff', now);
      }
      showBubble(actor, ev.label, 'normal');
      return;
    }

    // MCP / Tool / Milestone / Report -> active monitor inspection + real bubble
    actor.poseState = 'sit_tool_call';
    actor.rig.setPoseState('sit_tool_call', now);
    showBubble(actor, ev.label, 'normal');
    paintMonitor(actor.homeSlot, actor.name, 'running', ev.label);
    paintWallTelemetry();
  };

  const setCameraPreset: ThreeOfficeHandle['setCameraPreset'] = (preset, agentId) => {
    followAgentId = preset === 'follow' ? agentId || [...actors.keys()][0] || null : null;
    if (preset === 'overview' || preset === 'reset') {
      desiredCamPos = new THREE.Vector3(17, 15, 20);
      desiredTarget = new THREE.Vector3(0, 1.8, -1.2);
    } else if (preset === 'floor1') {
      desiredCamPos = new THREE.Vector3(0, 9.5, 16);
      desiredTarget = new THREE.Vector3(-2, 1.0, -1.0);
    } else if (preset === 'floor2') {
      desiredCamPos = new THREE.Vector3(-2, 10.2, 7.5);
      desiredTarget = new THREE.Vector3(-2.5, 4.5, -5.2);
    }
  };

  // Click raycasting to select an agent
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const onPointerDown = (e: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const roots = [...actors.values()].map((a) => a.rig.root);
    const hits = raycaster.intersectObjects(roots, true);
    if (hits.length > 0) {
      let obj: THREE.Object3D | null = hits[0].object;
      while (obj) {
        if (obj.userData && obj.userData.agentId) {
          options.onSelectAgent?.(String(obj.userData.agentId));
          break;
        }
        obj = obj.parent;
      }
    }
  };
  renderer.domElement.addEventListener('pointerdown', onPointerDown);

  const onContextLost = (e: Event) => {
    e.preventDefault();
    options.onContextLost?.();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);

  const ro = new ResizeObserver(() => {
    if (disposed) return;
    const w = Math.max(320, container.clientWidth);
    const h = Math.max(240, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
  ro.observe(container);

  // Main animation loop with AdaptiveQualityMonitor
  let prevTime = performance.now();
  const headVec = new THREE.Vector3();
  const velVec = { x: 0, y: 0, z: 0 };

  const tick = (now: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    const dtMs = Math.min(100, Math.max(1, now - prevTime));
    prevTime = now;
    const dtSec = dtMs / 1000;
    lastFps = Math.round(lastFps * 0.9 + (1000 / dtMs) * 0.1);

    const prevTier = qualityMonitor.tier;
    const nextTier = qualityMonitor.recordFrame(dtMs);
    if (nextTier !== prevTier && nextTier === 'low') {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
      options.onQualityChange?.('low');
    }

    // Smooth camera preset / follow lerp
    if (followAgentId && actors.has(followAgentId)) {
      const a = actors.get(followAgentId)!;
      const t = a.position.clone().add(new THREE.Vector3(0, 1.4, 0));
      controls.target.lerp(t, 0.08);
      camera.position.lerp(t.clone().add(new THREE.Vector3(5.5, 4.2, 6.5)), 0.05);
    } else if (desiredCamPos && desiredTarget) {
      camera.position.lerp(desiredCamPos, 0.08);
      controls.target.lerp(desiredTarget, 0.08);
      if (camera.position.distanceTo(desiredCamPos) < 0.15) {
        desiredCamPos = null;
        desiredTarget = null;
      }
    }
    controls.update();

    // Update articulated agents & project real telemetry bubbles
    const cw = renderer.domElement.clientWidth || width;
    const ch = renderer.domElement.clientHeight || height;

    for (const actor of actors.values()) {
      velVec.x = 0;
      velVec.y = 0;
      velVec.z = 0;

      if (actor.waypoints.length > 0) {
        const nextWp = actor.waypoints[0];
        const dx = nextWp.x - actor.position.x;
        const dy = nextWp.y - actor.position.y;
        const dz = nextWp.z - actor.position.z;
        const dist = Math.hypot(dx, dy, dz);
        const speed = 2.6;
        if (dist < 0.12) {
          actor.position.copy(nextWp);
          actor.waypoints.shift();
          if (actor.waypoints.length === 0) {
            const backHome = actor.position.distanceTo(actor.homeSlot.chairPos) < 0.4;
            if (backHome) {
              actor.rig.root.rotation.y = actor.homeSlot.facingYaw;
              actor.poseState = actor.status === 'running' || actor.status === 'working' ? 'sit_working' : 'sleeping_at_desk';
              actor.rig.setPoseState(actor.poseState, now);
            } else {
              actor.poseState = 'talk_interact';
              actor.rig.setPoseState('talk_interact', now);
            }
          }
        } else {
          const step = Math.min(dist, speed * dtSec);
          velVec.x = (dx / dist) * speed;
          velVec.y = (dy / dist) * speed;
          velVec.z = (dz / dist) * speed;
          actor.position.x += (dx / dist) * step;
          actor.position.y += (dy / dist) * step;
          actor.position.z += (dz / dist) * step;
          const nextPose: HumanoidPoseState = Math.abs(velVec.y) > 0.2 ? 'climb_stairs' : 'walk_handoff';
          if (actor.poseState !== nextPose) {
            actor.poseState = nextPose;
            actor.rig.setPoseState(nextPose, now);
          }
        }
        actor.rig.root.position.copy(actor.position);
      } else if (actor.poseState === 'talk_interact' && now > actor.talkUntilMs) {
        const currentFloor: 1 | 2 = actor.position.y > 1.8 ? 2 : 1;
        actor.waypoints = buildPathWaypoints(actor.position, currentFloor, actor.homeSlot.chairPos, actor.homeSlot.floor);
        actor.poseState = 'walk_handoff';
        actor.rig.setPoseState('walk_handoff', now);
      }

      actor.rig.update(now, dtSec, velVec);

      // Project real-time speech bubble (ONLY when active telemetry exists)
      if (actor.bubbleEl) {
        if (now > actor.bubbleExpiresAt) {
          actor.bubbleEl.style.opacity = '0';
        } else {
          actor.rig.getHeadWorldPosition(headVec);
          headVec.y += 0.42;
          headVec.project(camera);
          const sx = (headVec.x * 0.5 + 0.5) * cw;
          const sy = (-headVec.y * 0.5 + 0.5) * ch;
          actor.bubbleEl.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
        }
      }
    }

    renderer.render(scene, camera);
  };

  rafId = requestAnimationFrame(tick);

  return {
    updateAgents,
    pushTelemetry,
    setTheme: applyThemeColors,
    setCameraPreset,
    getStats: () => ({
      activeAgents: [...actors.values()].filter((a) => a.status === 'running' || a.status === 'working').length,
      totalAgents: actors.size,
      qualityTier: qualityMonitor.tier,
      fps: lastFps,
      milestonesCount: statsData.milestonesCount,
      backlogCount: statsData.backlogCount,
      connectedToolsCount: statsData.connectedToolsCount,
    }),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      for (const actor of actors.values()) {
        actor.rig.dispose();
        actor.bubbleEl?.remove();
      }
      actors.clear();
      trackedTextures.forEach((t) => t.dispose());
      trackedMats.forEach((m) => m.dispose());
      trackedGeos.forEach((g) => g.dispose());
      renderer.dispose();
      overlayLayer.remove();
      renderer.domElement.remove();
    },
  };
}
