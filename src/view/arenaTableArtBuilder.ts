import * as THREE from 'three';
import { MeshBuilder, Vec2Tuple } from './proceduralMeshUtility';

/**
 * Port of ArenaTableArtBuilder.cs:
 * Recessed tactical floor, outer beveled rails, table apron with corner pocket cups
 * and architectural pedestal columns, and interior deflector wedges.
 */
export function buildTacticalFloorGeometry(
  width = 16,
  depth = 20,
  recessDepth = 0.25,
): THREE.BufferGeometry {
  const mb = new MeshBuilder();
  const hw = width * 0.5;
  const hd = depth * 0.5;

  // Main recessed floor plane at y = -recessDepth (upward +Y normal)
  mb.addQuad(
    new THREE.Vector3(-hw, -recessDepth, -hd),
    new THREE.Vector3(-hw, -recessDepth, hd),
    new THREE.Vector3(hw, -recessDepth, hd),
    new THREE.Vector3(hw, -recessDepth, -hd),
  );

  // Inner recessed lip walls
  mb.addQuad(
    new THREE.Vector3(-hw, -recessDepth, hd),
    new THREE.Vector3(-hw, 0, hd),
    new THREE.Vector3(hw, 0, hd),
    new THREE.Vector3(hw, -recessDepth, hd),
  );
  mb.addQuad(
    new THREE.Vector3(hw, -recessDepth, -hd),
    new THREE.Vector3(hw, 0, -hd),
    new THREE.Vector3(-hw, 0, -hd),
    new THREE.Vector3(-hw, -recessDepth, -hd),
  );
  mb.addQuad(
    new THREE.Vector3(-hw, -recessDepth, -hd),
    new THREE.Vector3(-hw, 0, -hd),
    new THREE.Vector3(-hw, 0, hd),
    new THREE.Vector3(-hw, -recessDepth, hd),
  );
  mb.addQuad(
    new THREE.Vector3(hw, -recessDepth, hd),
    new THREE.Vector3(hw, 0, hd),
    new THREE.Vector3(hw, 0, -hd),
    new THREE.Vector3(hw, -recessDepth, -hd),
  );

  // Underbelly seal
  mb.addQuad(
    new THREE.Vector3(-hw, -recessDepth - 0.1, hd),
    new THREE.Vector3(-hw, -recessDepth - 0.1, -hd),
    new THREE.Vector3(hw, -recessDepth - 0.1, -hd),
    new THREE.Vector3(hw, -recessDepth - 0.1, hd),
  );

  return mb.toBufferGeometry('BankShot_TacticalFloor');
}

function addBeveledRail(
  mb: MeshBuilder,
  center: THREE.Vector3,
  size: THREE.Vector3,
  bevel: number,
): void {
  const lowerH = Math.max(0.1, size.y - bevel);
  mb.addBox(
    new THREE.Vector3(center.x, center.y - bevel * 0.5, center.z),
    new THREE.Vector3(size.x, lowerH, size.z),
  );
  mb.addBox(
    new THREE.Vector3(center.x, center.y + lowerH * 0.5, center.z),
    new THREE.Vector3(size.x - bevel * 2, bevel, size.z - bevel * 2),
  );
}

export function buildOuterBeveledRailsGeometry(
  width = 16,
  depth = 20,
  railThickness = 0.9,
  railHeight = 0.85,
): THREE.BufferGeometry {
  const mb = new MeshBuilder();
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const bevel = railThickness * 0.25;

  // North & South rails
  addBeveledRail(
    mb,
    new THREE.Vector3(0, railHeight * 0.5, hd + railThickness * 0.5),
    new THREE.Vector3(width + railThickness * 2, railHeight, railThickness),
    bevel,
  );
  addBeveledRail(
    mb,
    new THREE.Vector3(0, railHeight * 0.5, -hd - railThickness * 0.5),
    new THREE.Vector3(width + railThickness * 2, railHeight, railThickness),
    bevel,
  );

  // East & West rails
  addBeveledRail(
    mb,
    new THREE.Vector3(hw + railThickness * 0.5, railHeight * 0.5, 0),
    new THREE.Vector3(railThickness, railHeight, depth),
    bevel,
  );
  addBeveledRail(
    mb,
    new THREE.Vector3(-hw - railThickness * 0.5, railHeight * 0.5, 0),
    new THREE.Vector3(railThickness, railHeight, depth),
    bevel,
  );

  return mb.toBufferGeometry('BankShot_OuterBeveledRails');
}

export function buildTableApronAndPedestalGeometry(
  width = 16,
  depth = 20,
  recessDepth = 0.25,
  apronDepth = 1.2,
  pedestalHeight = 2.4,
): THREE.BufferGeometry {
  const mb = new MeshBuilder();
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const outerHw = hw + 1.2;
  const outerHd = hd + 1.2;

  const apronTopY = -recessDepth;
  const apronBottomY = apronTopY - apronDepth;
  const apronCenterY = (apronTopY + apronBottomY) * 0.5;

  mb.addBox(
    new THREE.Vector3(0, apronCenterY, outerHd - 0.25),
    new THREE.Vector3(outerHw * 2, apronDepth, 0.5),
  );
  mb.addBox(
    new THREE.Vector3(0, apronCenterY, -outerHd + 0.25),
    new THREE.Vector3(outerHw * 2, apronDepth, 0.5),
  );
  mb.addBox(
    new THREE.Vector3(outerHw - 0.25, apronCenterY, 0),
    new THREE.Vector3(0.5, apronDepth, outerHd * 2 - 1.0),
  );
  mb.addBox(
    new THREE.Vector3(-outerHw + 0.25, apronCenterY, 0),
    new THREE.Vector3(0.5, apronDepth, outerHd * 2 - 1.0),
  );

  // Underbelly plate
  mb.addQuad(
    new THREE.Vector3(-outerHw, apronBottomY, outerHd),
    new THREE.Vector3(-outerHw, apronBottomY, -outerHd),
    new THREE.Vector3(outerHw, apronBottomY, -outerHd),
    new THREE.Vector3(outerHw, apronBottomY, outerHd),
  );

  // Corner pocket cutout cups
  const pocketOffset = 0.75;
  const pocketPositions = [
    new THREE.Vector3(-hw + pocketOffset, -recessDepth - 0.15, hd - pocketOffset),
    new THREE.Vector3(hw - pocketOffset, -recessDepth - 0.15, hd - pocketOffset),
    new THREE.Vector3(-hw + pocketOffset, -recessDepth - 0.15, -hd + pocketOffset),
    new THREE.Vector3(hw - pocketOffset, -recessDepth - 0.15, -hd + pocketOffset),
  ];

  for (const pos of pocketPositions) {
    mb.addCylinder(
      new THREE.Vector3(pos.x, pos.y + 0.08, pos.z),
      0.72,
      0.14,
      12,
    );
    mb.addCylinder(
      new THREE.Vector3(pos.x, pos.y - 0.25, pos.z),
      0.58,
      0.5,
      10,
    );
  }

  // Dual pedestal columns and ground plinth
  const plinthBaseY = apronBottomY - pedestalHeight;
  const columnHeight = pedestalHeight - 0.35;
  const columnCenterY = apronBottomY - columnHeight * 0.5;

  mb.addBox(
    new THREE.Vector3(0, columnCenterY, hd * 0.45),
    new THREE.Vector3(width * 0.65, columnHeight, 2.2),
  );
  mb.addBox(
    new THREE.Vector3(0, columnCenterY, -hd * 0.45),
    new THREE.Vector3(width * 0.65, columnHeight, 2.2),
  );
  mb.addBox(
    new THREE.Vector3(0, columnCenterY - 0.2, 0),
    new THREE.Vector3(2.0, 0.6, depth * 0.65),
  );
  mb.addBox(
    new THREE.Vector3(0, plinthBaseY + 0.175, 0),
    new THREE.Vector3(width * 0.85, 0.35, depth * 0.85),
  );

  return mb.toBufferGeometry('BankShot_TableApronAndPedestal');
}

export function buildWallBarGeometry(
  length: number,
  thickness = 0.26,
  height = 0.6,
): THREE.BufferGeometry {
  const mb = new MeshBuilder();
  const bevel = 0.08;
  // Main structural wall block along X axis
  mb.addBox(
    new THREE.Vector3(0, height * 0.44, 0),
    new THREE.Vector3(length, height * 0.88, thickness),
  );
  // Top beveled cap
  mb.addBox(
    new THREE.Vector3(0, height * 0.92, 0),
    new THREE.Vector3(Math.max(0.1, length - bevel), height * 0.16, thickness * 0.72),
  );
  // End anchor posts
  const postOffset = Math.max(0, length * 0.5 - 0.08);
  mb.addCylinder(new THREE.Vector3(-postOffset, height * 0.5, 0), thickness * 0.68, height * 1.06, 8);
  mb.addCylinder(new THREE.Vector3(postOffset, height * 0.5, 0), thickness * 0.68, height * 1.06, 8);

  return mb.toBufferGeometry('BankShot_StaticWallBar');
}

export function buildDeflectorWedgeGeometry(
  length = 2.6,
  width = 0.5,
  height = 0.62,
): THREE.BufferGeometry {
  const mb = new MeshBuilder();
  const wedgePoly: Vec2Tuple[] = [
    { x: -length * 0.5, y: -width * 0.5 },
    { x: length * 0.5, y: -width * 0.5 },
    { x: length * 0.42, y: width * 0.5 },
    { x: -length * 0.42, y: width * 0.5 },
  ];
  mb.addPrism(wedgePoly, 0, height, 0.86);
  return mb.toBufferGeometry('BankShot_DeflectorWedge');
}
