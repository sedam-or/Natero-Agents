import * as THREE from 'three';

export type HumanoidPoseState =
  | 'sleeping_at_desk'
  | 'sit_working'
  | 'sit_tool_call'
  | 'walk_handoff'
  | 'climb_stairs'
  | 'talk_interact'
  | 'alert_blocked';

export interface HumanoidRigConfig {
  id: string;
  name: string;
  role: string;
  accentHex: string;
}

export interface HumanoidRigHandle {
  root: THREE.Group;
  setPoseState(state: HumanoidPoseState, nowMs: number): void;
  update(nowMs: number, deltaSec: number, velocity: { x: number; y: number; z: number }): void;
  getHeadWorldPosition(target: THREE.Vector3): THREE.Vector3;
  dispose(): void;
}

const POSE_BLEND_MS = 160;
const TURN_MS = 180;

export function shortestAngleDifference(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export function createHumanoidRig(config: HumanoidRigConfig): HumanoidRigHandle {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const g = <T extends THREE.BufferGeometry>(geo: T): T => {
    geos.push(geo);
    return geo;
  };
  const m = <T extends THREE.Material>(mat: T): T => {
    mats.push(mat);
    return mat;
  };

  const skinMat = m(new THREE.MeshStandardMaterial({ color: 0xe6c3a5, roughness: 0.72 }));
  const shirtMat = m(new THREE.MeshStandardMaterial({ color: new THREE.Color(config.accentHex || '#3B4252'), roughness: 0.65 }));
  const pantsMat = m(new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.82 }));
  const shoeMat = m(new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.7 }));
  const hairMat = m(new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.85 }));
  const eyeMat = m(new THREE.MeshBasicMaterial({ color: 0x111318 }));
  const alertMat = m(new THREE.MeshBasicMaterial({ color: 0xf87171 }));

  const root = new THREE.Group();
  root.name = `humanoid-${config.id}`;

  // 12+ Articulated Bone Group Hierarchy
  const hips = new THREE.Group();
  hips.position.set(0, 0.92, 0);
  const pelvisMesh = new THREE.Mesh(g(new THREE.BoxGeometry(0.32, 0.14, 0.2)), pantsMat);
  pelvisMesh.castShadow = true;
  hips.add(pelvisMesh);
  root.add(hips);

  const spine = new THREE.Group();
  spine.position.set(0, 0.08, 0);
  hips.add(spine);

  const chest = new THREE.Group();
  chest.position.set(0, 0.18, 0);
  const torsoMesh = new THREE.Mesh(g(new THREE.BoxGeometry(0.36, 0.42, 0.22)), shirtMat);
  torsoMesh.position.y = 0.12;
  torsoMesh.castShadow = true;
  chest.add(torsoMesh);
  spine.add(chest);

  const neck = new THREE.Group();
  neck.position.set(0, 0.35, 0);
  const neckMesh = new THREE.Mesh(g(new THREE.CylinderGeometry(0.055, 0.06, 0.08, 10)), skinMat);
  neckMesh.position.y = 0.04;
  neck.add(neckMesh);
  chest.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.09, 0);
  const headMesh = new THREE.Mesh(g(new THREE.BoxGeometry(0.24, 0.25, 0.24)), skinMat);
  headMesh.position.y = 0.12;
  headMesh.castShadow = true;
  const hairCap = new THREE.Mesh(g(new THREE.BoxGeometry(0.255, 0.09, 0.255)), hairMat);
  hairCap.position.set(0, 0.23, -0.008);
  const eyeL = new THREE.Mesh(g(new THREE.BoxGeometry(0.032, 0.032, 0.02)), eyeMat);
  eyeL.position.set(-0.055, 0.13, 0.122);
  const eyeR = new THREE.Mesh(g(new THREE.BoxGeometry(0.032, 0.032, 0.02)), eyeMat);
  eyeR.position.set(0.055, 0.13, 0.122);
  head.add(headMesh, hairCap, eyeL, eyeR);

  // Distinct role accessories
  const lowerRole = `${config.role} ${config.name}`.toLowerCase();
  if (/qa|test|support/.test(lowerRole)) {
    const band = new THREE.Mesh(g(new THREE.BoxGeometry(0.28, 0.03, 0.04)), shoeMat);
    band.position.set(0, 0.27, 0);
    const cupL = new THREE.Mesh(g(new THREE.BoxGeometry(0.04, 0.09, 0.09)), shoeMat);
    cupL.position.set(-0.14, 0.13, 0);
    const cupR = new THREE.Mesh(g(new THREE.BoxGeometry(0.04, 0.09, 0.09)), shoeMat);
    cupR.position.set(0.14, 0.13, 0);
    head.add(band, cupL, cupR);
  } else if (/design|brand|ui|3d/.test(lowerRole)) {
    const beanie = new THREE.Mesh(g(new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)), shirtMat);
    beanie.position.set(0, 0.2, 0);
    head.add(beanie);
  } else if (/sec|ops|sre/.test(lowerRole)) {
    const visor = new THREE.Mesh(
      g(new THREE.BoxGeometry(0.22, 0.055, 0.03)),
      m(new THREE.MeshBasicMaterial({ color: 0x3dd68c, transparent: true, opacity: 0.75 }))
    );
    visor.position.set(0, 0.135, 0.125);
    head.add(visor);
  } else if (/ceo|lead|coord|arch/.test(lowerRole)) {
    const collar = new THREE.Mesh(g(new THREE.BoxGeometry(0.39, 0.08, 0.24)), shoeMat);
    collar.position.set(0, 0.31, 0);
    chest.add(collar);
  }
  neck.add(head);

  // Alert beacon (hidden unless alert_blocked)
  const alertBeacon = new THREE.Mesh(g(new THREE.OctahedronGeometry(0.09)), alertMat);
  alertBeacon.position.set(0, 0.48, 0);
  alertBeacon.visible = false;
  head.add(alertBeacon);

  // Arms (shoulder -> upperArm -> lowerArm -> hand)
  const makeArm = (side: -1 | 1) => {
    const upper = new THREE.Group();
    upper.position.set(side * 0.23, 0.28, 0);
    const uMesh = new THREE.Mesh(g(new THREE.BoxGeometry(0.1, 0.26, 0.1)), shirtMat);
    uMesh.position.y = -0.12;
    uMesh.castShadow = true;
    upper.add(uMesh);

    const lower = new THREE.Group();
    lower.position.set(0, -0.25, 0);
    const lMesh = new THREE.Mesh(g(new THREE.BoxGeometry(0.085, 0.24, 0.085)), skinMat);
    lMesh.position.y = -0.11;
    lower.add(lMesh);

    const hand = new THREE.Group();
    hand.position.set(0, -0.23, 0);
    const hMesh = new THREE.Mesh(g(new THREE.BoxGeometry(0.08, 0.08, 0.09)), skinMat);
    hand.add(hMesh);

    lower.add(hand);
    upper.add(lower);
    chest.add(upper);
    return { upper, lower, hand };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Legs (hip -> upperLeg -> lowerLeg -> foot)
  const makeLeg = (side: -1 | 1) => {
    const upper = new THREE.Group();
    upper.position.set(side * 0.1, -0.06, 0);
    const uMesh = new THREE.Mesh(g(new THREE.BoxGeometry(0.13, 0.42, 0.13)), pantsMat);
    uMesh.position.y = -0.2;
    uMesh.castShadow = true;
    upper.add(uMesh);

    const lower = new THREE.Group();
    lower.position.set(0, -0.41, 0);
    const lMesh = new THREE.Mesh(g(new THREE.BoxGeometry(0.11, 0.4, 0.11)), pantsMat);
    lMesh.position.y = -0.19;
    lower.add(lMesh);

    const foot = new THREE.Group();
    foot.position.set(0, -0.39, 0.04);
    const fMesh = new THREE.Mesh(g(new THREE.BoxGeometry(0.12, 0.07, 0.2)), shoeMat);
    foot.add(fMesh);

    lower.add(foot);
    upper.add(lower);
    hips.add(upper);
    return { upper, lower, foot };
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  const bones = [
    hips,
    spine,
    chest,
    neck,
    head,
    armL.upper,
    armL.lower,
    armL.hand,
    armR.upper,
    armR.lower,
    armR.hand,
    legL.upper,
    legL.lower,
    legL.foot,
    legR.upper,
    legR.lower,
    legR.foot,
  ];

  let currentState: HumanoidPoseState = 'sleeping_at_desk';
  let transitionStartMs = 0;
  let fromQuats: THREE.Quaternion[] | null = null;
  let gaitPhase = 0;
  let yaw = root.rotation.y;
  let targetYaw = root.rotation.y;
  let turnStartMs = -Infinity;
  let turnFromYaw = root.rotation.y;
  const phaseSeed = (config.id.charCodeAt(0) || 1) * 0.73;

  const targetQuat = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'XYZ');

  const setEuler = (bone: THREE.Object3D, x: number, y: number, z: number) => {
    euler.set(x, y, z, 'XYZ');
    bone.quaternion.setFromEuler(euler);
  };

  const setPoseState = (next: HumanoidPoseState, nowMs: number) => {
    if (next === currentState) return;
    fromQuats = bones.map((b) => b.quaternion.clone());
    transitionStartMs = nowMs;
    currentState = next;
    alertBeacon.visible = next === 'alert_blocked';
  };

  const update = (nowMs: number, deltaSec: number, velocity: { x: number; y: number; z: number }) => {
    const t = nowMs / 1000 + phaseSeed;
    const speed = Math.hypot(velocity.x, velocity.z);

    // Smooth yaw turn when walking
    if (speed > 0.08) {
      const desired = Math.atan2(velocity.x, velocity.z);
      if (Math.abs(shortestAngleDifference(targetYaw, desired)) > 0.02) {
        turnFromYaw = yaw;
        targetYaw = desired;
        turnStartMs = nowMs;
      }
      const turnP = Math.min(1, Math.max(0, (nowMs - turnStartMs) / TURN_MS));
      const easedTurn = turnP * turnP * (3 - 2 * turnP);
      yaw = turnFromYaw + shortestAngleDifference(turnFromYaw, targetYaw) * easedTurn;
      root.rotation.y = yaw;
      gaitPhase += speed * deltaSec * 2.9;
    }

    // Reset all bone rotations cleanly before composing state pose
    for (const b of bones) b.quaternion.identity();

    const isSeated = currentState === 'sit_working' || currentState === 'sit_tool_call' || currentState === 'sleeping_at_desk';
    hips.position.y = isSeated ? 0.49 : 0.92 + (speed > 0.08 ? Math.abs(Math.sin(gaitPhase)) * 0.035 : 0);

    if (currentState === 'sit_working' || currentState === 'sit_tool_call') {
      const activeMul = currentState === 'sit_tool_call' ? 1.55 : 1.0;
      // Seated thighs bent forward (-90deg), shins bent down (+90deg)
      setEuler(legL.upper, -1.52, 0.06, 0);
      setEuler(legL.lower, 1.52, 0, 0);
      setEuler(legR.upper, -1.52, -0.06, 0);
      setEuler(legR.lower, 1.52, 0, 0);

      // Subtle breathing & slight forward lean when inspecting tools
      setEuler(spine, currentState === 'sit_tool_call' ? 0.14 : 0.05 + Math.sin(t * 1.4) * 0.015, 0, 0);
      // Head scans dual monitors naturally
      setEuler(head, 0.08 + Math.sin(t * 0.9) * 0.03, Math.sin(t * 0.55) * 0.22, 0);

      // LEFT ARM: typing rhythmically on keyboard
      const typeTap = Math.sin(t * 9.5 * activeMul) * 0.06;
      setEuler(armL.upper, -0.72, 0.18, -0.08);
      setEuler(armL.lower, -0.82 + typeTap, 0.1, 0);
      setEuler(armL.hand, typeTap * 1.4, 0, 0);

      // RIGHT ARM: gripping & gently sliding mouse on mousepad
      const mouseX = Math.sin(t * 1.8 * activeMul) * 0.12;
      const mouseZ = Math.cos(t * 2.4 * activeMul) * 0.06;
      setEuler(armR.upper, -0.68 + mouseZ, -0.2 + mouseX, 0.1);
      setEuler(armR.lower, -0.84, -0.08 + mouseX * 0.6, 0);
      setEuler(armR.hand, 0.05, 0, 0);
    } else if (currentState === 'sleeping_at_desk') {
      setEuler(legL.upper, -1.52, 0.08, 0);
      setEuler(legL.lower, 1.52, 0, 0);
      setEuler(legR.upper, -1.52, -0.08, 0);
      setEuler(legR.lower, 1.52, 0, 0);
      setEuler(spine, -0.06 + Math.sin(t * 0.8) * 0.018, 0, 0);
      setEuler(head, 0.12, Math.sin(t * 0.3) * 0.08, 0.04);
      setEuler(armL.upper, -0.25, 0.1, -0.1);
      setEuler(armL.lower, -0.45, 0, 0);
      setEuler(armR.upper, -0.25, -0.1, 0.1);
      setEuler(armR.lower, -0.45, 0, 0);
    } else if (currentState === 'walk_handoff' || currentState === 'climb_stairs') {
      const stairBoost = currentState === 'climb_stairs' ? 1.45 : 1.0;
      const swing = Math.sin(gaitPhase) * 0.52 * stairBoost;
      const kneeL = Math.max(0, -Math.sin(gaitPhase)) * 0.72 * stairBoost;
      const kneeR = Math.max(0, Math.sin(gaitPhase)) * 0.72 * stairBoost;
      setEuler(spine, currentState === 'climb_stairs' ? 0.14 : 0.06, 0, 0);
      setEuler(legL.upper, swing, 0, 0);
      setEuler(legL.lower, kneeL, 0, 0);
      setEuler(legR.upper, -swing, 0, 0);
      setEuler(legR.lower, kneeR, 0, 0);
      setEuler(armL.upper, -swing * 0.65, 0, -0.06);
      setEuler(armL.lower, -0.24, 0, 0);
      setEuler(armR.upper, swing * 0.65, 0, 0.06);
      setEuler(armR.lower, -0.24, 0, 0);
    } else if (currentState === 'talk_interact') {
      const env = Math.sin(((t * 1.4) % 1) * Math.PI) ** 2;
      setEuler(spine, 0.03, Math.sin(t * 0.8) * 0.05, 0);
      setEuler(head, Math.sin(t * 2.5) * 0.08, Math.sin(t * 1.1) * 0.12, 0);
      setEuler(armR.upper, -0.58 * env - 0.15, -0.2, 0.12);
      setEuler(armR.lower, -0.68 * env - 0.2, 0, 0);
      setEuler(armL.upper, -0.28 * env - 0.1, 0.15, -0.1);
      setEuler(armL.lower, -0.4 * env - 0.15, 0, 0);
    } else if (currentState === 'alert_blocked') {
      const wave = Math.sin(t * 6.0) * 0.25;
      setEuler(spine, -0.05, 0, 0);
      setEuler(armR.upper, -2.55, 0, 0.25 + wave);
      setEuler(armR.lower, -0.35, 0, 0);
      setEuler(armL.upper, -0.3, 0, -0.18);
      alertBeacon.rotation.y = t * 3.0;
    }

    // Smooth 160ms Quaternion Slerp pose blending between states
    if (fromQuats) {
      const frac = Math.min(1, Math.max(0, (nowMs - transitionStartMs) / POSE_BLEND_MS));
      const eased = frac * frac * (3 - 2 * frac);
      for (let i = 0; i < bones.length; i += 1) {
        targetQuat.copy(bones[i].quaternion);
        bones[i].quaternion.slerpQuaternions(fromQuats[i], targetQuat, eased);
      }
      if (frac >= 1) fromQuats = null;
    }
  };

  return {
    root,
    setPoseState,
    update,
    getHeadWorldPosition: (target: THREE.Vector3) => head.getWorldPosition(target),
    dispose: () => {
      geos.forEach((geo) => geo.dispose());
      mats.forEach((mat) => mat.dispose());
    },
  };
}
