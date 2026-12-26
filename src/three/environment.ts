import * as THREE from 'three';
import { disposeGroupResources } from './aircraftModelTypes';
import {
  createHelipadTexture,
  createRunwayTexture,
  createThresholdTexture,
} from './proceduralTextures';

const TERRAIN_PERIOD = 240; // world units, terrain repeats seamlessly along X
const RUNWAY_SECTION = 48; // world units per runway texture repeat
const POST_SPACING = 16;

function hash2(ix: number, iz: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

/** Value noise, periodic in X with `cellsX` cells across TERRAIN_PERIOD. */
function periodicNoise(x: number, z: number, cellsX: number, seed: number): number {
  const cell = TERRAIN_PERIOD / cellsX;
  const gx = x / cell;
  const gz = z / cell;
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const wrap = (i: number) => ((i % cellsX) + cellsX) % cellsX;
  const a = hash2(wrap(ix), iz, seed);
  const b = hash2(wrap(ix + 1), iz, seed);
  const c = hash2(wrap(ix), iz + 1, seed);
  const d = hash2(wrap(ix + 1), iz + 1, seed);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function terrainHeight(localX: number, z: number): number {
  const x = localX + TERRAIN_PERIOD / 2;
  const az = Math.abs(z);
  const n1 = periodicNoise(x, z, 6, 11);
  const n2 = periodicNoise(x, z, 12, 23);
  const n3 = periodicNoise(x, z, 24, 37);
  const fbm = n1 * 0.6 + n2 * 0.28 + n3 * 0.12;
  const corridor = smoothstep(45, 150, az);
  const distant = 0.45 + 0.55 * smoothstep(140, 260, az);
  const mountains = corridor * distant * (4 + 62 * Math.pow(fbm, 1.8));
  const dunes = smoothstep(13, 32, az) * (n3 - 0.5) * 1.6 + smoothstep(16, 60, az) * (n2 - 0.4) * 3;
  return Math.max(-0.2, mountains + dunes);
}

export class FlightEnvironment {
  public readonly group = new THREE.Group();
  private sky: THREE.Mesh;
  private terrainGroup = new THREE.Group();
  private runwayTex: THREE.CanvasTexture;
  private helipad: THREE.Mesh;
  private threshold: THREE.Mesh;
  private posts: THREE.InstancedMesh;
  private postsGroup = new THREE.Group();
  private clouds: { group: THREE.Group; baseX: number }[] = [];
  private cloudGroup = new THREE.Group();

  constructor() {
    // ---------- Sky dome ----------
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color('#34558a') },
        midColor: { value: new THREE.Color('#7397c2') },
        horizonColor: { value: new THREE.Color('#cdd6df') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.22, h));
          col = mix(col, topColor, smoothstep(0.22, 0.85, h));
          if (h < 0.0) col = horizonColor;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.group.add(this.sky);

    // ---------- Far ground ----------
    const farGround = new THREE.Mesh(
      new THREE.PlaneGeometry(4000, 4000),
      new THREE.MeshStandardMaterial({ color: '#c9bea9', roughness: 1 })
    );
    farGround.rotation.x = -Math.PI / 2;
    farGround.position.y = -0.35;
    farGround.receiveShadow = true;
    this.group.add(farGround);

    // ---------- Low-poly terrain tiles (shared geometry) ----------
    const terrainGeo = new THREE.PlaneGeometry(TERRAIN_PERIOD, 620, 60, 150);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors: number[] = [];
    const sand = new THREE.Color('#cdc2ae');
    const ridge = new THREE.Color('#e9e5de');
    const shade = new THREE.Color('#b3a68f');
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = terrainHeight(x, z);
      pos.setY(i, h);
      const n = periodicNoise(x + TERRAIN_PERIOD / 2, z, 24, 91);
      tmp.copy(sand).lerp(ridge, smoothstep(8, 45, h)).lerp(shade, (1 - n) * 0.25);
      colors.push(tmp.r, tmp.g, tmp.b);
    }
    terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.95,
      metalness: 0,
    });
    for (let k = -1; k <= 2; k++) {
      const tile = new THREE.Mesh(terrainGeo, terrainMat);
      tile.position.x = k * TERRAIN_PERIOD;
      tile.receiveShadow = true;
      this.terrainGroup.add(tile);
    }
    this.group.add(this.terrainGroup);

    // ---------- Runway ----------
    this.runwayTex = createRunwayTexture();
    this.runwayTex.repeat.set(1600 / RUNWAY_SECTION, 1);
    const runway = new THREE.Mesh(
      new THREE.PlaneGeometry(1600, 16),
      new THREE.MeshStandardMaterial({ map: this.runwayTex, roughness: 0.85, metalness: 0.02 })
    );
    runway.rotation.x = -Math.PI / 2;
    runway.position.y = 0.02;
    runway.receiveShadow = true;
    this.group.add(runway);

    // Shoulders
    [-1, 1].forEach((s) => {
      const shoulder = new THREE.Mesh(
        new THREE.PlaneGeometry(1600, 2.2),
        new THREE.MeshStandardMaterial({ color: '#c2b8a6', roughness: 1 })
      );
      shoulder.rotation.x = -Math.PI / 2;
      shoulder.position.set(0, 0.012, s * 9.1);
      shoulder.receiveShadow = true;
      this.group.add(shoulder);
    });

    // Helipad decal at the takeoff point
    this.helipad = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 13),
      new THREE.MeshStandardMaterial({
        map: createHelipadTexture(),
        transparent: true,
        roughness: 0.8,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    this.helipad.rotation.x = -Math.PI / 2;
    this.helipad.position.y = 0.035;
    this.helipad.receiveShadow = true;
    this.group.add(this.helipad);

    this.threshold = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 14),
      new THREE.MeshStandardMaterial({
        map: createThresholdTexture(),
        transparent: true,
        roughness: 0.8,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    this.threshold.rotation.x = -Math.PI / 2;
    this.threshold.position.y = 0.035;
    this.group.add(this.threshold);

    // ---------- Marker posts (instanced) ----------
    const postGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.7, 10);
    postGeo.translate(0, 0.85, 0);
    const postMat = new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.5 });
    const perSide = 50;
    this.posts = new THREE.InstancedMesh(postGeo, postMat, perSide * 2);
    const mtx = new THREE.Matrix4();
    let idx = 0;
    [-1, 1].forEach((s) => {
      for (let i = 0; i < perSide; i++) {
        mtx.makeTranslation((i - perSide / 2) * POST_SPACING, 0, s * 12);
        this.posts.setMatrixAt(idx++, mtx);
      }
    });
    this.posts.castShadow = true;
    this.postsGroup.add(this.posts);
    this.group.add(this.postsGroup);

    // ---------- Low-poly clouds ----------
    const puffGeo = new THREE.IcosahedronGeometry(1, 1);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#f4f7fb',
      flatShading: true,
      roughness: 1,
      transparent: true,
      opacity: 0.94,
      emissive: '#9fb2c8',
      emissiveIntensity: 0.25,
    });
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let c = 0; c < 16; c++) {
      const cg = new THREE.Group();
      const puffs = 5 + Math.floor(rnd() * 5);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        const s = 4 + rnd() * 7;
        puff.scale.set(s * (1.3 + rnd() * 0.6), s * (0.45 + rnd() * 0.25), s * (0.9 + rnd() * 0.4));
        puff.position.set((p - puffs / 2) * 6 + rnd() * 4, rnd() * 3, (rnd() - 0.5) * 8);
        puff.rotation.y = rnd() * Math.PI;
        cg.add(puff);
      }
      const baseX = -500 + rnd() * 1000;
      const side = rnd() > 0.5 ? 1 : -1;
      cg.position.set(baseX, 55 + rnd() * 50, side * (40 + rnd() * 240));
      this.cloudGroup.add(cg);
      this.clouds.push({ group: cg, baseX });
    }
    this.group.add(this.cloudGroup);
  }

  /** distanceUnits = forward distance traveled in world units. */
  public update(distanceUnits: number, camera: THREE.Camera, timeSec: number): void {
    this.sky.position.copy(camera.position);

    const d = Math.max(0, distanceUnits);
    this.terrainGroup.position.x = -(d % TERRAIN_PERIOD);
    this.runwayTex.offset.x = (d / RUNWAY_SECTION) % 1;
    this.postsGroup.position.x = -(d % POST_SPACING);

    this.helipad.position.x = -d;
    this.helipad.visible = d < 700;
    this.threshold.position.x = -d + 26;
    this.threshold.visible = d < 700;

    this.clouds.forEach((c) => {
      let x = c.baseX - d * 0.35 + timeSec * 0.6;
      x = ((((x + 550) % 1100) + 1100) % 1100) - 550;
      c.group.position.x = x;
    });
  }

  public dispose(): void {
    disposeGroupResources(this.group);
  }
}
