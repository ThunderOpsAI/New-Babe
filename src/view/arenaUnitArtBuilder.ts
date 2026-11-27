import * as THREE from 'three';
import { BankShotMaterials } from './bankShotMaterialLibrary';
import { MeshBuilder, Vec2Tuple, createRegularPolygon } from './proceduralMeshUtility';

function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

export function createPlayerVisual(materials: BankShotMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = 'PlayerUnitVisual';

  const bodyBuilder = new MeshBuilder();
  const chevron: Vec2Tuple[] = [
    { x: 0, y: 0.75 },
    { x: 0.48, y: -0.35 },
    { x: 0, y: -0.12 },
    { x: -0.48, y: -0.35 },
  ];
  bodyBuilder.addPrism(chevron, 0, 0.42, 0.75);
  bodyBuilder.addBox(new THREE.Vector3(-0.38, 0.2, -0.36), new THREE.Vector3(0.1, 0.26, 0.32));
  bodyBuilder.addBox(new THREE.Vector3(0.38, 0.2, -0.36), new THREE.Vector3(0.1, 0.26, 0.32));
  const bodyMesh = new THREE.Mesh(
    bodyBuilder.toBufferGeometry('BankShot_Unit_Player_Body'),
    materials.player,
  );
  group.add(bodyMesh);

  const accentBuilder = new MeshBuilder();
  accentBuilder.addBox(new THREE.Vector3(0, 0.46, -0.05), new THREE.Vector3(0.12, 0.16, 0.45));
  accentBuilder.addCylinder(new THREE.Vector3(-0.2, 0.16, -0.32), 0.11, 0.18, 8);
  accentBuilder.addCylinder(new THREE.Vector3(0.2, 0.16, -0.32), 0.11, 0.18, 8);
  const accentMesh = new THREE.Mesh(
    accentBuilder.toBufferGeometry('BankShot_Unit_Player_Accent'),
    materials.playerAccent,
  );
  group.add(accentMesh);

  enableShadows(group);
  return group;
}

export function createGruntVisual(materials: BankShotMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Unit_Grunt';

  const bodyBuilder = new MeshBuilder();
  const hex = createRegularPolygon(6, 0.42, Math.PI / 6);
  bodyBuilder.addPrism(hex, 0, 0.55, 0.8);
  const bodyMesh = new THREE.Mesh(
    bodyBuilder.toBufferGeometry('BankShot_Unit_Grunt_Body'),
    materials.grunt,
  );
  group.add(bodyMesh);

  const trimBuilder = new MeshBuilder();
  const ringOuter = createRegularPolygon(6, 0.48, Math.PI / 6);
  trimBuilder.addPrism(ringOuter, 0.2, 0.36, 1.0);
  trimBuilder.addCylinder(new THREE.Vector3(0, 0.62, 0), 0.12, 0.16, 8);
  const trimMesh = new THREE.Mesh(
    trimBuilder.toBufferGeometry('BankShot_Unit_Grunt_Trim'),
    materials.demolisherMetal,
  );
  group.add(trimMesh);

  enableShadows(group);
  return group;
}

export function createFrontShieldKnightVisual(materials: BankShotMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Unit_FrontShieldKnight';

  const coreBuilder = new MeshBuilder();
  const oct = createRegularPolygon(8, 0.45);
  coreBuilder.addPrism(oct, 0, 0.72, 0.88);
  coreBuilder.addBox(new THREE.Vector3(-0.46, 0.42, 0.35), new THREE.Vector3(0.18, 0.48, 0.24));
  coreBuilder.addBox(new THREE.Vector3(0.46, 0.42, 0.35), new THREE.Vector3(0.18, 0.48, 0.24));
  coreBuilder.addBox(new THREE.Vector3(0, 0.68, 0.5), new THREE.Vector3(0.36, 0.16, 0.22));
  const coreMesh = new THREE.Mesh(
    coreBuilder.toBufferGeometry('BankShot_Unit_Knight_Core'),
    materials.knight,
  );
  group.add(coreMesh);

  const shieldBuilder = new MeshBuilder();
  const arcSegments = 6;
  const radius = 0.68;
  const thickness = 0.16;
  const startAngle = (-65 * Math.PI) / 180;
  const endAngle = (65 * Math.PI) / 180;

  for (let i = 0; i < arcSegments; i++) {
    const a0 = startAngle + ((endAngle - startAngle) * i) / arcSegments;
    const a1 = startAngle + ((endAngle - startAngle) * (i + 1)) / arcSegments;
    const seg: Vec2Tuple[] = [
      { x: Math.sin(a0) * (radius - thickness), y: Math.cos(a0) * (radius - thickness) },
      { x: Math.sin(a0) * radius, y: Math.cos(a0) * radius },
      { x: Math.sin(a1) * radius, y: Math.cos(a1) * radius },
      { x: Math.sin(a1) * (radius - thickness), y: Math.cos(a1) * (radius - thickness) },
    ];
    shieldBuilder.addPrism(seg, 0.04, 0.82, 0.95);
  }
  const shieldMesh = new THREE.Mesh(
    shieldBuilder.toBufferGeometry('BankShot_Unit_Knight_Shield'),
    materials.knightShield,
  );
  group.add(shieldMesh);

  enableShadows(group);
  return group;
}

export function createDemolisherVisual(materials: BankShotMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Unit_Demolisher';

  const hullBuilder = new MeshBuilder();
  hullBuilder.addBox(new THREE.Vector3(0, 0.35, -0.08), new THREE.Vector3(1.15, 0.7, 0.95));
  hullBuilder.addBox(new THREE.Vector3(-0.42, 0.8, -0.2), new THREE.Vector3(0.22, 0.25, 0.22));
  hullBuilder.addBox(new THREE.Vector3(0.42, 0.8, -0.2), new THREE.Vector3(0.22, 0.25, 0.22));
  hullBuilder.addBox(new THREE.Vector3(-0.62, 0.22, -0.05), new THREE.Vector3(0.12, 0.35, 0.8));
  hullBuilder.addBox(new THREE.Vector3(0.62, 0.22, -0.05), new THREE.Vector3(0.12, 0.35, 0.8));
  const hullMesh = new THREE.Mesh(
    hullBuilder.toBufferGeometry('BankShot_Unit_Demolisher_Hull'),
    materials.demolisher,
  );
  group.add(hullMesh);

  const ramBuilder = new MeshBuilder();
  ramBuilder.addBox(new THREE.Vector3(0, 0.25, 0.52), new THREE.Vector3(1.25, 0.45, 0.28));
  ramBuilder.addCylinder(new THREE.Vector3(-0.45, 0.32, 0.3), 0.1, 0.36, 8);
  ramBuilder.addCylinder(new THREE.Vector3(0.45, 0.32, 0.3), 0.1, 0.36, 8);
  const ramMesh = new THREE.Mesh(
    ramBuilder.toBufferGeometry('BankShot_Unit_Demolisher_Ram'),
    materials.demolisherMetal,
  );
  group.add(ramMesh);

  enableShadows(group);
  return group;
}

export function createCrownBossVisual(materials: BankShotMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Unit_CrownBoss';

  const fortressBuilder = new MeshBuilder();
  fortressBuilder.addPrism(createRegularPolygon(8, 0.82), 0, 0.55, 0.88);
  fortressBuilder.addPrism(createRegularPolygon(8, 0.6, Math.PI / 8), 0.55, 1.15, 0.8);
  fortressBuilder.addPrism(createRegularPolygon(8, 0.42), 1.15, 1.55, 0.75);
  const spireCount = 6;
  const spireRadius = 0.38;
  for (let i = 0; i < spireCount; i++) {
    const angle = (i * Math.PI * 2) / spireCount;
    fortressBuilder.addBox(
      new THREE.Vector3(Math.cos(angle) * spireRadius, 1.62, Math.sin(angle) * spireRadius),
      new THREE.Vector3(0.12, 0.42, 0.12),
    );
  }
  const fortressMesh = new THREE.Mesh(
    fortressBuilder.toBufferGeometry('BankShot_Unit_CrownBoss_Fortress'),
    materials.crownBoss,
  );
  group.add(fortressMesh);

  const finialBuilder = new MeshBuilder();
  for (let i = 0; i < spireCount; i++) {
    const angle = (i * Math.PI * 2) / spireCount;
    finialBuilder.addCylinder(
      new THREE.Vector3(Math.cos(angle) * spireRadius, 1.88, Math.sin(angle) * spireRadius),
      0.08,
      0.12,
      6,
    );
  }
  finialBuilder.addCylinder(new THREE.Vector3(0, 1.75, 0), 0.15, 0.35, 8);
  const finialMesh = new THREE.Mesh(
    finialBuilder.toBufferGeometry('BankShot_Unit_CrownBoss_Finials'),
    materials.crownFinial,
  );
  group.add(finialMesh);

  enableShadows(group);
  return group;
}

export function createPaintedBumperVisual(
  materials: BankShotMaterials,
  radius = 0.48,
  isInkAccent = false,
): THREE.Group {
  const group = new THREE.Group();
  const scale = radius / 0.45;

  const baseBuilder = new MeshBuilder();
  baseBuilder.addPrism(createRegularPolygon(12, 0.48 * scale), 0, 0.22, 0.92);
  const baseMesh = new THREE.Mesh(
    baseBuilder.toBufferGeometry('BankShot_Bumper_Base'),
    materials.rail,
  );
  group.add(baseMesh);

  const coreBuilder = new MeshBuilder();
  coreBuilder.addPrism(createRegularPolygon(12, 0.34 * scale), 0.22, 0.5, 0.85);
  const coreMesh = new THREE.Mesh(
    coreBuilder.toBufferGeometry('BankShot_Bumper_Core'),
    isInkAccent ? materials.neonInk : materials.neonLead,
  );
  group.add(coreMesh);

  enableShadows(group);
  return group;
}

export function createChargedBumperVisual(
  materials: BankShotMaterials,
  radius = 0.48,
  isEntry = false,
): THREE.Group {
  const group = new THREE.Group();
  const scale = radius / 0.45;

  const mb = new MeshBuilder();
  mb.addPrism(createRegularPolygon(12, 0.5 * scale), 0, 0.24, 0.94);
  mb.addPrism(createRegularPolygon(12, 0.32 * scale), 0.24, 0.54, 0.82);

  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI * 0.5;
    const cx = Math.cos(angle) * 0.42 * scale;
    const cz = Math.sin(angle) * 0.42 * scale;
    mb.addCylinder(new THREE.Vector3(cx, 0.34, cz), 0.1 * scale, 0.34, 8);
    mb.addBox(
      new THREE.Vector3(cx, 0.53, cz),
      new THREE.Vector3(0.16 * scale, 0.08, 0.16 * scale),
    );
  }
  mb.addCylinder(new THREE.Vector3(0, 0.64, 0), 0.14 * scale, 0.2, 10);

  const mesh = new THREE.Mesh(
    mb.toBufferGeometry('BankShot_ChargedBumper'),
    isEntry ? materials.neonInk : materials.neonLead,
  );
  group.add(mesh);

  enableShadows(group);
  return group;
}

/**
 * Energy Gate laser barrier between Inner Chamber and Outer Corridor.
 */
export function createEnergyGateVisual(
  materials: BankShotMaterials,
  length: number,
): THREE.Group {
  const group = new THREE.Group();
  const half = Math.max(0.4, length * 0.5);

  const pylonBuilder = new MeshBuilder();
  pylonBuilder.addCylinder(new THREE.Vector3(-half, 0.45, 0), 0.22, 0.9, 8);
  pylonBuilder.addCylinder(new THREE.Vector3(half, 0.45, 0), 0.22, 0.9, 8);
  const pylons = new THREE.Mesh(
    pylonBuilder.toBufferGeometry('BankShot_Gate_Pylons'),
    materials.demolisherMetal,
  );
  group.add(pylons);

  const beamsBuilder = new MeshBuilder();
  beamsBuilder.addBox(new THREE.Vector3(0, 0.22, 0), new THREE.Vector3(length, 0.1, 0.12));
  beamsBuilder.addBox(new THREE.Vector3(0, 0.46, 0), new THREE.Vector3(length, 0.12, 0.14));
  beamsBuilder.addBox(new THREE.Vector3(0, 0.7, 0), new THREE.Vector3(length, 0.1, 0.12));
  const beams = new THREE.Mesh(
    beamsBuilder.toBufferGeometry('BankShot_Gate_Beams'),
    materials.gateLocked,
  );
  group.add(beams);

  enableShadows(group);
  return group;
}

/**
 * Bank-Lock Switch pylon (must be hit with a banked shot to open inner gates).
 */
export function createLockSwitchVisual(
  materials: BankShotMaterials,
  radius: number,
  activated: boolean,
): THREE.Group {
  const group = new THREE.Group();
  const s = radius / 0.58;

  const baseBuilder = new MeshBuilder();
  baseBuilder.addPrism(createRegularPolygon(8, 0.58 * s), 0, 0.2, 0.88);
  const baseMesh = new THREE.Mesh(
    baseBuilder.toBufferGeometry('BankShot_Switch_Base'),
    materials.demolisherMetal,
  );
  group.add(baseMesh);

  const crystalGeo = new THREE.OctahedronGeometry(0.36 * s, 0);
  const crystalMesh = new THREE.Mesh(
    crystalGeo,
    activated ? materials.switchActive : materials.switchLocked,
  );
  crystalMesh.position.y = 0.68;
  crystalMesh.name = 'SwitchCrystal';
  group.add(crystalMesh);

  enableShadows(group);
  return group;
}

/**
 * Floating Ammo Canister pickup (Lead or Ink).
 */
export function createAmmoPickupVisual(
  materials: BankShotMaterials,
  isBumperInk: boolean,
): THREE.Group {
  const group = new THREE.Group();

  const bodyGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.54, 6);
  const body = new THREE.Mesh(
    bodyGeo,
    isBumperInk ? materials.neonInk : materials.neonLead,
  );
  body.position.y = 0.42;
  body.rotation.z = 0.35;
  group.add(body);

  const capGeo = new THREE.TorusGeometry(0.34, 0.04, 6, 16);
  capGeo.rotateX(Math.PI / 2);
  const ring = new THREE.Mesh(capGeo, materials.playerAccent);
  ring.position.y = 0.12;
  group.add(ring);

  enableShadows(group, false, true);
  return group;
}

/**
 * Outer Corridor Extraction Goal Pad.
 */
export function createGoalPadVisual(
  materials: BankShotMaterials,
  radius: number,
  unlocked: boolean,
): THREE.Group {
  const group = new THREE.Group();

  const padBuilder = new MeshBuilder();
  padBuilder.addPrism(createRegularPolygon(8, radius), 0, 0.14, 0.94);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    padBuilder.addCylinder(
      new THREE.Vector3(Math.cos(a) * radius * 0.82, 0.38, Math.sin(a) * radius * 0.82),
      0.11,
      0.56,
      6,
    );
  }
  const padBase = new THREE.Mesh(
    padBuilder.toBufferGeometry('BankShot_Goal_Base'),
    materials.rail,
  );
  group.add(padBase);

  const coreGeo = new THREE.CylinderGeometry(radius * 0.72, radius * 0.76, 0.08, 16);
  const core = new THREE.Mesh(
    coreGeo,
    unlocked ? materials.goalActive : materials.goalLocked,
  );
  core.position.y = 0.16;
  group.add(core);

  if (unlocked) {
    const beaconGeo = new THREE.TorusGeometry(radius * 0.74, 0.08, 8, 24);
    beaconGeo.rotateX(Math.PI / 2);
    const beacon = new THREE.Mesh(beaconGeo, materials.goalActive);
    beacon.position.y = 0.65;
    beacon.name = 'GoalBeaconRing';
    group.add(beacon);
  }

  enableShadows(group, false, true);
  return group;
}

export function createSlugBarrierVisual(
  materials: BankShotMaterials,
  isBumperInk: boolean,
  length: number,
  damaged = false,
): THREE.Group {
  const group = new THREE.Group();
  const len = Math.max(0.85, length);
  const mb = new MeshBuilder();

  if (!damaged) {
    if (isBumperInk) {
      mb.addBox(new THREE.Vector3(0, 0.22, 0), new THREE.Vector3(len, 0.44, 0.32));
      mb.addBox(new THREE.Vector3(0, 0.52, 0), new THREE.Vector3(len * 0.88, 0.18, 0.15));
    } else {
      mb.addBox(new THREE.Vector3(0, 0.25, 0), new THREE.Vector3(len, 0.5, 0.36));
      mb.addBox(new THREE.Vector3(-len * 0.44, 0.3, 0), new THREE.Vector3(0.22, 0.6, 0.46));
      mb.addBox(new THREE.Vector3(len * 0.44, 0.3, 0), new THREE.Vector3(0.22, 0.6, 0.46));
    }
  } else {
    const halfLen = len * 0.5;
    if (isBumperInk) {
      const sideLen = len * 0.41;
      mb.addBox(new THREE.Vector3(-halfLen + sideLen * 0.5, 0.2, 0), new THREE.Vector3(sideLen, 0.4, 0.3));
      mb.addBox(new THREE.Vector3(halfLen - sideLen * 0.5, 0.2, 0), new THREE.Vector3(sideLen, 0.4, 0.3));
      mb.addBox(new THREE.Vector3(0.04, 0.12, 0.05), new THREE.Vector3(len * 0.14, 0.22, 0.22));
      mb.addCylinder(new THREE.Vector3(-0.02, 0.18, -0.04), 0.08, 0.32, 6);
    } else {
      const segLen = len * 0.43;
      mb.addBox(new THREE.Vector3(-halfLen + segLen * 0.5, 0.23, 0), new THREE.Vector3(segLen, 0.46, 0.34));
      mb.addBox(new THREE.Vector3(halfLen - segLen * 0.5, 0.23, 0), new THREE.Vector3(segLen, 0.46, 0.34));
      mb.addBox(new THREE.Vector3(0.02, 0.14, 0.06), new THREE.Vector3(len * 0.16, 0.28, 0.26));
      mb.addCylinder(new THREE.Vector3(0, 0.2, 0), 0.06, 0.42, 6);
    }
  }

  const mat = damaged
    ? isBumperInk
      ? materials.damagedInk
      : materials.damagedLead
    : isBumperInk
      ? materials.neonInk
      : materials.rail;

  const mesh = new THREE.Mesh(
    mb.toBufferGeometry(`BankShot_Slug_${isBumperInk ? 'Ink' : 'Lead'}_${damaged ? 'Dmg' : 'Ok'}`),
    mat,
  );
  group.add(mesh);

  if (!isBumperInk && !damaged) {
    const stripGeo = new THREE.BoxGeometry(len * 0.72, 0.06, 0.1);
    const stripMesh = new THREE.Mesh(stripGeo, materials.neonLead);
    stripMesh.position.set(0, 0.52, 0);
    group.add(stripMesh);
  }

  enableShadows(group);
  return group;
}

export interface TacticalPingVisual {
  group: THREE.Group;
  outerReticle: THREE.Group;
  beacon: THREE.Mesh;
  materials: THREE.MeshBasicMaterial[];
  baseOpacities: number[];
}

/**
 * Composite holographic 3D Tactical Ping marker (ground reticle, rotating compass brackets,
 * vertical translucent holo-column, and hovering diamond beacon).
 */
export function createTacticalPingVisual(): TacticalPingVisual {
  const group = new THREE.Group();
  group.name = 'TacticalPingHologram';

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const accentMat = new THREE.MeshBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });

  // 1. Inner ground reticle ring (sits above floor with offset to prevent Z-fighting)
  const innerRingGeo = new THREE.RingGeometry(0.24, 0.34, 24);
  innerRingGeo.rotateX(-Math.PI / 2);
  const innerRing = new THREE.Mesh(innerRingGeo, accentMat);
  innerRing.position.y = 0.05;
  group.add(innerRing);

  // 2. Rotating outer segmented compass reticle (4 brackets + outer hairline ring)
  const outerReticle = new THREE.Group();
  outerReticle.position.y = 0.06;
  const outerRingGeo = new THREE.RingGeometry(0.56, 0.63, 28);
  outerRingGeo.rotateX(-Math.PI / 2);
  outerReticle.add(new THREE.Mesh(outerRingGeo, ringMat));

  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const tickGeo = new THREE.PlaneGeometry(0.24, 0.075);
    tickGeo.rotateX(-Math.PI / 2);
    const tick = new THREE.Mesh(tickGeo, accentMat);
    tick.position.set(Math.cos(angle) * 0.72, 0.005, Math.sin(angle) * 0.72);
    tick.rotation.y = -angle;
    outerReticle.add(tick);
  }
  group.add(outerReticle);

  // 3. Translucent vertical holographic beam column
  const beamGeo = new THREE.CylinderGeometry(0.09, 0.24, 2.2, 12, 1, true);
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 1.15;
  group.add(beam);

  // 4. Hovering diamond holographic beacon + inner bright core
  const beaconGeo = new THREE.OctahedronGeometry(0.26, 0);
  const beacon = new THREE.Mesh(beaconGeo, accentMat);
  beacon.scale.set(0.85, 1.35, 0.85);
  beacon.position.y = 1.35;

  const coreGeo = new THREE.OctahedronGeometry(0.12, 0);
  const core = new THREE.Mesh(coreGeo, coreMat);
  beacon.add(core);
  group.add(beacon);

  const materials = [ringMat, accentMat, beamMat, coreMat];
  const baseOpacities = [0.88, 0.92, 0.22, 0.95];

  return { group, outerReticle, beacon, materials, baseOpacities };
}

