import * as THREE from 'three';

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export interface BankShotMaterials {
  floor: THREE.ShaderMaterial;
  rail: THREE.MeshStandardMaterial;
  pedestal: THREE.MeshStandardMaterial;
  pocketCup: THREE.MeshStandardMaterial;
  neonLead: THREE.ShaderMaterial;
  neonInk: THREE.ShaderMaterial;
  damagedLead: THREE.ShaderMaterial;
  damagedInk: THREE.ShaderMaterial;
  gateLocked: THREE.ShaderMaterial;
  switchLocked: THREE.ShaderMaterial;
  switchActive: THREE.ShaderMaterial;
  goalLocked: THREE.MeshStandardMaterial;
  goalActive: THREE.ShaderMaterial;
  player: THREE.MeshStandardMaterial;
  playerAccent: THREE.MeshStandardMaterial;
  grunt: THREE.MeshStandardMaterial;
  knight: THREE.MeshStandardMaterial;
  knightShield: THREE.ShaderMaterial;
  demolisher: THREE.MeshStandardMaterial;
  demolisherMetal: THREE.MeshStandardMaterial;
  crownBoss: THREE.MeshStandardMaterial;
  crownFinial: THREE.ShaderMaterial;
  textures: THREE.Texture[];
  animatedShaders: THREE.ShaderMaterial[];
  dispose: () => void;
}

function createSlateAlbedoTexture(size: number, maxAnisotropy: number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grain = valueNoise2D(x * 0.18, y * 0.18);
      const fine = valueNoise2D(x * 0.55 + 13.7, y * 0.55 + 7.3);
      const v = 0.72 + grain * 0.18 + fine * 0.1;
      const idx = (y * size + x) * 4;
      data[idx] = Math.min(255, Math.round(v * 0.85 * 255));
      data[idx + 1] = Math.min(255, Math.round(v * 0.95 * 255));
      data[idx + 2] = Math.min(255, Math.round(v * 255));
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createBrushedNormalTexture(size: number, maxAnisotropy: number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = valueNoise2D((x - 1) * 0.25, y * 0.25);
      const hR = valueNoise2D((x + 1) * 0.25, y * 0.25);
      const hD = valueNoise2D(x * 0.25, (y - 1) * 0.25);
      const hU = valueNoise2D(x * 0.25, (y + 1) * 0.25);

      const nx = (hL - hR) * 1.5;
      const ny = (hD - hU) * 1.5;
      const nz = 1.0;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createRoughnessTexture(
  size: number,
  baseSmoothness: number,
  maxAnisotropy: number,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = valueNoise2D(x * 0.2 + 31.1, y * 0.2 + 19.4);
      const smooth = Math.max(0, Math.min(1, baseSmoothness + (n - 0.5) * 0.25));
      const rough = Math.round((1 - smooth) * 255);
      const idx = (y * size + x) * 4;
      data[idx] = rough;
      data[idx + 1] = rough;
      data[idx + 2] = rough;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createTacticalFloorShader(slateTex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: new THREE.Color(0.06, 0.09, 0.1) },
      uAccentColor: { value: new THREE.Color(0.04, 0.14, 0.12) },
      uGridColor: { value: new THREE.Color(0.12, 0.36, 0.3) },
      uGridAlpha: { value: 0.85 },
      uSubGridColor: { value: new THREE.Color(0.08, 0.2, 0.18) },
      uSubGridAlpha: { value: 0.45 },
      uGridScale: { value: 1.0 },
      uSubGridDivisions: { value: 2.0 },
      uGridThickness: { value: 0.025 },
      uVignetteStrength: { value: 0.45 },
      uDetailStrength: { value: 0.28 },
      uMainTex: { value: slateTex },
      uFogColor: { value: new THREE.Color(0.05, 0.08, 0.1) },
      uFogDensity: { value: 0.0085 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vFogDepth;

      void main() {
        vUv = uv;
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        vec4 mvPosition = viewMatrix * worldPosition;
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform vec3 uAccentColor;
      uniform vec3 uGridColor;
      uniform float uGridAlpha;
      uniform vec3 uSubGridColor;
      uniform float uSubGridAlpha;
      uniform float uGridScale;
      uniform float uSubGridDivisions;
      uniform float uGridThickness;
      uniform float uVignetteStrength;
      uniform float uDetailStrength;
      uniform sampler2D uMainTex;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vFogDepth;

      float gridMask(vec2 coord, float thickness) {
        vec2 fw = max(fwidth(coord), vec2(0.0005));
        vec2 grid = abs(fract(coord - 0.5) - 0.5) / fw;
        float lineDist = min(grid.x, grid.y);
        return 1.0 - clamp(lineDist - thickness * 10.0, 0.0, 1.0);
      }

      void main() {
        vec2 worldXZ = vWorldPos.xz * max(uGridScale, 0.001);
        float majorMask = gridMask(worldXZ, uGridThickness);
        float minorMask = gridMask(worldXZ * max(uSubGridDivisions, 1.0), uGridThickness * 0.65);

        vec4 detailSample = texture2D(uMainTex, vWorldPos.xz * 0.35);
        vec3 baseCol = mix(uBaseColor, uAccentColor, clamp(detailSample.r * uDetailStrength + 0.18, 0.0, 1.0));

        vec3 col = mix(baseCol, uSubGridColor, minorMask * uSubGridAlpha);
        col = mix(col, uGridColor, majorMask * uGridAlpha);

        vec2 centeredUV = vUv * 2.0 - 1.0;
        float vignette = 1.0 - clamp(dot(centeredUV, centeredUV) * 0.34 * uVignetteStrength, 0.0, 0.78);
        col *= vignette;

        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createNeonEnergyShader(params: {
  baseColor: THREE.Color;
  emissionColor: THREE.Color;
  pulseSpeed: number;
  pulseIntensity: number;
  rimIntensity: number;
  coreBrightness?: number;
  hitFlashColor?: THREE.Color;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: params.baseColor },
      uEmissionColor: { value: params.emissionColor },
      uFresnelPower: { value: 2.4 },
      uPulseSpeed: { value: params.pulseSpeed },
      uPulseIntensity: { value: params.pulseIntensity },
      uCoreBrightness: { value: params.coreBrightness ?? 1.15 },
      uRimIntensity: { value: params.rimIntensity },
      uHitFlash: { value: 0.0 },
      uHitFlashColor: { value: params.hitFlashColor ?? new THREE.Color(1, 1, 1) },
      uFogColor: { value: new THREE.Color(0.05, 0.08, 0.1) },
      uFogDensity: { value: 0.0085 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFogDepth;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uBaseColor;
      uniform vec3 uEmissionColor;
      uniform float uFresnelPower;
      uniform float uPulseSpeed;
      uniform float uPulseIntensity;
      uniform float uCoreBrightness;
      uniform float uRimIntensity;
      uniform float uHitFlash;
      uniform vec3 uHitFlashColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFogDepth;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 n = normalize(vWorldNormal);
        float ndotv = clamp(abs(dot(n, viewDir)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, uFresnelPower);

        float pulse = 1.0 + sin(uTime * uPulseSpeed) * uPulseIntensity;
        vec3 emission = uEmissionColor * (fresnel * uRimIntensity + 0.30) * pulse * uCoreBrightness;
        vec3 col = uBaseColor + emission;
        col = mix(col, uHitFlashColor, clamp(uHitFlash, 0.0, 1.0));

        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function createBankShotMaterials(maxAnisotropy: number): BankShotMaterials {
  const slateTex = createSlateAlbedoTexture(128, maxAnisotropy);
  const normalTex = createBrushedNormalTexture(128, maxAnisotropy);
  const railRoughTex = createRoughnessTexture(128, 0.68, maxAnisotropy);

  const floor = createTacticalFloorShader(slateTex);

  const rail = new THREE.MeshStandardMaterial({
    name: 'Mat_TableRail',
    color: new THREE.Color(0.14, 0.18, 0.22),
    normalMap: normalTex,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: railRoughTex,
    metalness: 0.62,
    roughness: 0.34,
  });

  const pedestal = new THREE.MeshStandardMaterial({
    name: 'Mat_TablePedestal',
    color: new THREE.Color(0.05, 0.07, 0.09),
    normalMap: normalTex,
    normalScale: new THREE.Vector2(0.35, 0.35),
    metalness: 0.72,
    roughness: 0.55,
  });

  const pocketCup = new THREE.MeshStandardMaterial({
    name: 'Mat_PocketCup',
    color: new THREE.Color(0.02, 0.02, 0.03),
    metalness: 0.2,
    roughness: 0.7,
  });

  const neonLead = createNeonEnergyShader({
    baseColor: new THREE.Color(0.18, 0.14, 0.08),
    emissionColor: new THREE.Color(1.0, 0.62, 0.15),
    pulseSpeed: 2.2,
    pulseIntensity: 0.3,
    rimIntensity: 1.4,
    hitFlashColor: new THREE.Color(1.0, 0.9, 0.7),
  });

  const neonInk = createNeonEnergyShader({
    baseColor: new THREE.Color(0.05, 0.18, 0.22),
    emissionColor: new THREE.Color(0.0, 0.95, 0.85),
    pulseSpeed: 4.0,
    pulseIntensity: 0.45,
    rimIntensity: 1.8,
    hitFlashColor: new THREE.Color(1, 1, 1),
  });

  const damagedLead = createNeonEnergyShader({
    baseColor: new THREE.Color(0.12, 0.09, 0.05),
    emissionColor: new THREE.Color(0.95, 0.32, 0.1),
    pulseSpeed: 7.0,
    pulseIntensity: 0.65,
    rimIntensity: 1.9,
    hitFlashColor: new THREE.Color(1.0, 0.4, 0.2),
  });

  const damagedInk = createNeonEnergyShader({
    baseColor: new THREE.Color(0.12, 0.08, 0.08),
    emissionColor: new THREE.Color(0.98, 0.22, 0.18),
    pulseSpeed: 8.5,
    pulseIntensity: 0.75,
    rimIntensity: 2.1,
    hitFlashColor: new THREE.Color(1.0, 0.3, 0.2),
  });

  const gateLocked = createNeonEnergyShader({
    baseColor: new THREE.Color(0.24, 0.04, 0.06),
    emissionColor: new THREE.Color(1.0, 0.2, 0.32),
    pulseSpeed: 5.5,
    pulseIntensity: 0.4,
    rimIntensity: 2.0,
    coreBrightness: 1.25,
  });

  const switchLocked = createNeonEnergyShader({
    baseColor: new THREE.Color(0.24, 0.06, 0.26),
    emissionColor: new THREE.Color(1.0, 0.28, 0.88),
    pulseSpeed: 4.5,
    pulseIntensity: 0.42,
    rimIntensity: 1.9,
    coreBrightness: 1.3,
  });

  const switchActive = createNeonEnergyShader({
    baseColor: new THREE.Color(0.04, 0.22, 0.14),
    emissionColor: new THREE.Color(0.18, 1.0, 0.56),
    pulseSpeed: 2.4,
    pulseIntensity: 0.22,
    rimIntensity: 1.6,
    coreBrightness: 1.2,
  });

  const goalLocked = new THREE.MeshStandardMaterial({
    name: 'Mat_GoalLocked',
    color: new THREE.Color(0.16, 0.22, 0.28),
    emissive: new THREE.Color(0.06, 0.09, 0.14),
    metalness: 0.7,
    roughness: 0.45,
  });

  const goalActive = createNeonEnergyShader({
    baseColor: new THREE.Color(0.04, 0.25, 0.2),
    emissionColor: new THREE.Color(0.15, 1.0, 0.65),
    pulseSpeed: 3.6,
    pulseIntensity: 0.38,
    rimIntensity: 2.2,
    coreBrightness: 1.35,
  });

  const player = new THREE.MeshStandardMaterial({
    name: 'Mat_Player',
    color: new THREE.Color(0.18, 0.88, 1.0),
    emissive: new THREE.Color(0.04, 0.25, 0.32),
    metalness: 0.45,
    roughness: 0.32,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(0.25, 0.25),
  });

  const playerAccent = new THREE.MeshStandardMaterial({
    name: 'Mat_PlayerAccent',
    color: new THREE.Color(0.85, 0.97, 1.0),
    emissive: new THREE.Color(0.15, 0.65, 0.8),
    metalness: 0.85,
    roughness: 0.18,
  });

  const grunt = new THREE.MeshStandardMaterial({
    name: 'Mat_Grunt',
    color: new THREE.Color(0.95, 0.28, 0.22),
    emissive: new THREE.Color(0.22, 0.04, 0.03),
    metalness: 0.38,
    roughness: 0.42,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(0.3, 0.3),
  });

  const knight = new THREE.MeshStandardMaterial({
    name: 'Mat_Knight',
    color: new THREE.Color(1.0, 0.62, 0.15),
    emissive: new THREE.Color(0.18, 0.09, 0.01),
    metalness: 0.55,
    roughness: 0.36,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(0.3, 0.3),
  });

  const knightShield = createNeonEnergyShader({
    baseColor: new THREE.Color(0.25, 0.14, 0.04),
    emissionColor: new THREE.Color(1.0, 0.78, 0.22),
    pulseSpeed: 3.0,
    pulseIntensity: 0.25,
    rimIntensity: 1.7,
    coreBrightness: 1.05,
  });

  const demolisher = new THREE.MeshStandardMaterial({
    name: 'Mat_Demolisher',
    color: new THREE.Color(0.78, 0.35, 0.85),
    emissive: new THREE.Color(0.16, 0.05, 0.2),
    metalness: 0.48,
    roughness: 0.44,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });

  const demolisherMetal = new THREE.MeshStandardMaterial({
    name: 'Mat_DemolisherMetal',
    color: new THREE.Color(0.22, 0.22, 0.28),
    metalness: 0.85,
    roughness: 0.22,
  });

  const crownBoss = new THREE.MeshStandardMaterial({
    name: 'Mat_CrownBoss',
    color: new THREE.Color(1.0, 0.84, 0.18),
    emissive: new THREE.Color(0.26, 0.18, 0.02),
    metalness: 0.72,
    roughness: 0.26,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(0.3, 0.3),
  });

  const crownFinial = createNeonEnergyShader({
    baseColor: new THREE.Color(0.28, 0.2, 0.02),
    emissionColor: new THREE.Color(1.0, 0.88, 0.28),
    pulseSpeed: 3.6,
    pulseIntensity: 0.35,
    rimIntensity: 2.0,
    coreBrightness: 1.25,
  });

  const animatedShaders = [
    neonLead,
    neonInk,
    damagedLead,
    damagedInk,
    gateLocked,
    switchLocked,
    switchActive,
    goalActive,
    knightShield,
    crownFinial,
  ];
  const textures = [slateTex, normalTex, railRoughTex];
  const allMaterials: THREE.Material[] = [
    floor,
    rail,
    pedestal,
    pocketCup,
    neonLead,
    neonInk,
    damagedLead,
    damagedInk,
    gateLocked,
    switchLocked,
    switchActive,
    goalLocked,
    goalActive,
    player,
    playerAccent,
    grunt,
    knight,
    knightShield,
    demolisher,
    demolisherMetal,
    crownBoss,
    crownFinial,
  ];

  return {
    floor,
    rail,
    pedestal,
    pocketCup,
    neonLead,
    neonInk,
    damagedLead,
    damagedInk,
    gateLocked,
    switchLocked,
    switchActive,
    goalLocked,
    goalActive,
    player,
    playerAccent,
    grunt,
    knight,
    knightShield,
    demolisher,
    demolisherMetal,
    crownBoss,
    crownFinial,
    textures,
    animatedShaders,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
