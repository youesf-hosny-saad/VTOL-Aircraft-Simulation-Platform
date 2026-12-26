import * as THREE from 'three';
import { MotorSpec } from '../types/aircraft';
import {
  createCarbonWeaveTexture,
  createGlowTexture,
  createLiveryTexture,
} from './proceduralTextures';

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */

export interface AircraftMaterials {
  fuselage: THREE.MeshPhysicalMaterial;
  paint: THREE.MeshPhysicalMaterial;
  accent: THREE.MeshPhysicalMaterial;
  control: THREE.MeshPhysicalMaterial;
  carbon: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  darkMetal: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  rubber: THREE.MeshStandardMaterial;
  blade: THREE.MeshStandardMaterial;
  spinner: THREE.MeshPhysicalMaterial;
  glowTex: THREE.Texture;
}

export function createAircraftMaterials(accent: string, secondary: string): AircraftMaterials {
  return {
    fuselage: new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: createLiveryTexture(accent, secondary),
      roughness: 0.3,
      metalness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    }),
    paint: new THREE.MeshPhysicalMaterial({
      color: '#f1f3f6',
      roughness: 0.3,
      metalness: 0.05,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      side: THREE.DoubleSide,
    }),
    accent: new THREE.MeshPhysicalMaterial({
      color: accent,
      roughness: 0.28,
      metalness: 0.15,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      side: THREE.DoubleSide,
    }),
    control: new THREE.MeshPhysicalMaterial({
      color: '#dfe4ea',
      roughness: 0.38,
      metalness: 0.08,
      clearcoat: 0.6,
      side: THREE.DoubleSide,
    }),
    carbon: new THREE.MeshStandardMaterial({
      color: '#59626e',
      map: createCarbonWeaveTexture(),
      roughness: 0.4,
      metalness: 0.4,
    }),
    metal: new THREE.MeshStandardMaterial({ color: '#c6cdd5', roughness: 0.2, metalness: 0.95 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: '#454d57', roughness: 0.32, metalness: 0.85 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#0f2236',
      roughness: 0.03,
      metalness: 0.15,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.9,
    }),
    rubber: new THREE.MeshStandardMaterial({ color: '#191b1e', roughness: 0.92 }),
    blade: new THREE.MeshStandardMaterial({
      color: '#23272d',
      roughness: 0.36,
      metalness: 0.3,
      side: THREE.DoubleSide,
    }),
    spinner: new THREE.MeshPhysicalMaterial({
      color: accent,
      roughness: 0.22,
      metalness: 0.35,
      clearcoat: 1,
    }),
    glowTex: createGlowTexture(),
  };
}

/* ------------------------------------------------------------------ */
/* Lathe bodies                                                        */
/* ------------------------------------------------------------------ */

/** Smooth body of revolution along +X. control = [axialX, radius][] from aft to nose. */
export function createLatheAlongX(
  control: [number, number][],
  samples = 56,
  radial = 40
): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve(control.map(([x, r]) => new THREE.Vector2(x, r)));
  const pts = curve
    .getPoints(samples)
    .map((p) => new THREE.Vector2(Math.max(0.002, p.y), p.x));
  const geo = new THREE.LatheGeometry(pts, radial);
  geo.rotateZ(-Math.PI / 2);
  return geo;
}

/** Smooth body of revolution along +Y. control = [axialY, radius][] from bottom to top. */
export function createLatheAlongY(
  control: [number, number][],
  samples = 32,
  radial = 28
): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve(control.map(([y, r]) => new THREE.Vector2(y, r)));
  const pts = curve
    .getPoints(samples)
    .map((p) => new THREE.Vector2(Math.max(0.002, p.y), p.x));
  return new THREE.LatheGeometry(pts, radial);
}

/* ------------------------------------------------------------------ */
/* Lofted airfoil surfaces (NACA 4-digit)                              */
/* ------------------------------------------------------------------ */

export interface SurfaceOptions {
  span: number; // full span if symmetric, otherwise half-panel length
  rootChord: number;
  tipChord: number;
  sweep?: number; // LE moves aft by this much at the tip (m)
  thickness?: number; // t/c
  camber?: number; // max camber fraction
  dihedralDeg?: number;
  symmetric?: boolean;
  side?: 1 | -1; // half-panel direction (+Z starboard / -Z port)
  leX?: number; // LE x at root
  rootZ?: number; // half-panel inboard offset
  sections?: number;
}

function airfoilProfile(t: number, m: number, count = 30): [number, number][] {
  const p = 0.4;
  const half = count / 2;
  const camberAt = (x: number) =>
    m <= 0 ? 0 : x < p ? (m / (p * p)) * (2 * p * x - x * x) : (m / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * x - x * x);
  const thickAt = (x: number) =>
    5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1036 * x * x * x * x);

  const pts: [number, number][] = [];
  for (let i = 0; i <= half; i++) {
    const xc = 0.5 * (1 + Math.cos((Math.PI * i) / half)); // TE -> LE
    pts.push([xc, camberAt(xc) + thickAt(xc)]);
  }
  for (let i = half - 1; i > 0; i--) {
    const xc = 0.5 * (1 + Math.cos((Math.PI * i) / half)); // LE -> TE
    pts.push([xc, camberAt(xc) - thickAt(xc)]);
  }
  return pts;
}

/**
 * Lofted wing/tail surface. Span along Z, chord along -X from leading edge (leX), thickness along Y.
 */
export function createSurfaceGeometry(o: SurfaceOptions): THREE.BufferGeometry {
  const t = o.thickness ?? 0.12;
  const camber = o.camber ?? 0;
  const sweep = o.sweep ?? 0;
  const leX = o.leX ?? 0;
  const dihedral = ((o.dihedralDeg ?? 0) * Math.PI) / 180;
  const N = o.sections ?? 10;
  const side = o.side ?? 1;
  const rootZ = o.rootZ ?? 0;
  const profile = airfoilProfile(t, camber);
  const M = profile.length;

  const stations: number[] = [];
  if (o.symmetric) {
    for (let k = -N; k <= N; k++) stations.push(k / N);
  } else {
    for (let k = 0; k <= N; k++) stations.push(k / N);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const sectionPoints: THREE.Vector3[][] = [];

  stations.forEach((st) => {
    const s = Math.abs(st);
    const chord = o.rootChord + (o.tipChord - o.rootChord) * s;
    const le = leX - sweep * s;
    const z = o.symmetric ? (st * o.span) / 2 : side * (rootZ + s * o.span);
    const yOff = Math.abs(o.symmetric ? z : s * o.span) * Math.tan(dihedral);
    const ring: THREE.Vector3[] = [];
    profile.forEach(([xc, yc]) => {
      const v = new THREE.Vector3(le - xc * chord, yOff + yc * chord, z);
      ring.push(v);
      positions.push(v.x, v.y, v.z);
      uvs.push(xc, s);
    });
    sectionPoints.push(ring);
  });

  const zIncreasing = sectionPoints.length > 1 && sectionPoints[1][0].z > sectionPoints[0][0].z;
  for (let j = 0; j < stations.length - 1; j++) {
    for (let i = 0; i < M; i++) {
      const a = j * M + i;
      const b = j * M + ((i + 1) % M);
      const c = (j + 1) * M + i;
      const d = (j + 1) * M + ((i + 1) % M);
      if (zIncreasing) {
        indices.push(a, c, b, b, c, d);
      } else {
        indices.push(a, b, c, b, d, c);
      }
    }
  }

  // End caps (duplicated vertices for crisp normals)
  const addCap = (ring: THREE.Vector3[], outwardPlusZ: boolean) => {
    const start = positions.length / 3;
    const center = new THREE.Vector3();
    ring.forEach((p) => center.add(p));
    center.divideScalar(ring.length);
    positions.push(center.x, center.y, center.z);
    uvs.push(0.5, 1);
    ring.forEach((p) => {
      positions.push(p.x, p.y, p.z);
      uvs.push(0.5, 1);
    });
    for (let i = 0; i < M; i++) {
      const p0 = start + 1 + i;
      const p1 = start + 1 + ((i + 1) % M);
      if (outwardPlusZ) indices.push(start, p1, p0);
      else indices.push(start, p0, p1);
    }
  };
  const first = sectionPoints[0];
  const last = sectionPoints[sectionPoints.length - 1];
  addCap(first, first[0].z > last[0].z);
  addCap(last, last[0].z > first[0].z);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Vertical fin: half surface rotated so span points +Y. */
export function createFinGeometry(o: Omit<SurfaceOptions, 'symmetric' | 'side'>): THREE.BufferGeometry {
  const geo = createSurfaceGeometry({ ...o, symmetric: false, side: 1, camber: 0 });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/* ------------------------------------------------------------------ */
/* Propellers                                                          */
/* ------------------------------------------------------------------ */

export function createPropeller(
  diameter: number,
  blades: number,
  m: AircraftMaterials,
  spinDirection: 1 | -1 = 1
): THREE.Group {
  const R = diameter / 2;
  const r0 = Math.max(0.05, R * 0.1);
  const cmax = 0.14 * R + 0.025;
  const group = new THREE.Group();

  // Planform shape (x radial, y chord)
  const shape = new THREE.Shape();
  const steps = 14;
  const chordAt = (f: number) => cmax * (0.55 + 1.6 * f * (1 - f)) * (1 - 0.55 * Math.pow(f, 4));
  shape.moveTo(r0, -chordAt(0) * 0.6);
  for (let k = 1; k <= steps; k++) {
    const f = k / steps;
    shape.lineTo(r0 + (R - r0) * f, -chordAt(f) * 0.6);
  }
  shape.quadraticCurveTo(R + chordAt(1) * 0.35, 0, R, chordAt(1) * 0.4);
  for (let k = steps - 1; k >= 0; k--) {
    const f = k / steps;
    shape.lineTo(r0 + (R - r0) * f, chordAt(f) * 0.4);
  }
  shape.closePath();

  const thick = Math.max(0.008, R * 0.018);
  const bladeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: true,
    bevelThickness: thick * 0.35,
    bevelSize: thick * 0.35,
    bevelSegments: 1,
    curveSegments: 6,
  });
  bladeGeo.translate(0, 0, -thick / 2);
  bladeGeo.rotateX(Math.PI / 2); // blade lies in XZ plane, thin along Y

  // Aerodynamic twist (high pitch at root, low at tip)
  const pos = bladeGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const f = Math.min(1, Math.max(0, (x - r0) / (R - r0)));
    const ang = -spinDirection * (0.55 * (1 - f) + 0.14 * f);
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    pos.setXYZ(i, x, y * c - z * s, y * s + z * c);
  }
  bladeGeo.computeVertexNormals();

  for (let i = 0; i < blades; i++) {
    const blade = new THREE.Mesh(bladeGeo, m.blade);
    blade.rotation.y = (i * Math.PI * 2) / blades;
    group.add(blade);
  }

  // Hub & ogive spinner
  const sr = 0.05 + R * 0.06;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(sr * 1.05, sr * 1.1, sr * 0.7, 20), m.darkMetal);
  group.add(hub);
  const spinner = new THREE.Mesh(
    createLatheAlongY([
      [-sr * 0.3, sr * 1.05],
      [sr * 0.4, sr * 0.95],
      [sr * 1.2, sr * 0.6],
      [sr * 1.8, 0.002],
    ]),
    m.spinner
  );
  group.add(spinner);

  // Rotor blur disc (opacity driven by RPM)
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, 0.006, 48, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const discFace = new THREE.Mesh(
    new THREE.CircleGeometry(R, 48),
    new THREE.MeshBasicMaterial({
      color: '#94a3b8',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  discFace.rotation.x = -Math.PI / 2;
  discFace.name = 'blurDisc';
  group.add(disc);
  group.add(discFace);
  disc.visible = false;

  return group;
}

/* ------------------------------------------------------------------ */
/* Small components                                                    */
/* ------------------------------------------------------------------ */

export function createNavLight(color: string, glowTex: THREE.Texture, size = 0.035): THREE.Group {
  const g = new THREE.Group();
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(size, 10, 8),
    new THREE.MeshBasicMaterial({ color })
  );
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  sprite.scale.setScalar(size * 6);
  g.add(bulb, sprite);
  return g;
}

/** Wheel with axle along Z. */
export function createWheel(radius: number, width: number, m: AircraftMaterials): THREE.Group {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.7, radius * 0.3, 12, 24), m.rubber);
  tire.scale.z = width / (radius * 0.6);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.46, radius * 0.46, width * 0.92, 18), m.metal);
  hub.rotation.x = Math.PI / 2;
  g.add(tire, hub);
  return g;
}

/** Oleo strut + wheel. Origin at attach point; wheel center at y = -height. */
export function createGearUnit(height: number, wheelR: number, m: AircraftMaterials, twin = false): THREE.Group {
  const g = new THREE.Group();
  const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, height * 0.55, 10), m.darkMetal);
  upper.position.y = -height * 0.27;
  const oleo = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, height * 0.5, 10), m.metal);
  oleo.position.y = -height * 0.72;
  const link = new THREE.Mesh(new THREE.BoxGeometry(0.02, height * 0.3, 0.05), m.darkMetal);
  link.position.set(0.035, -height * 0.62, 0);
  link.rotation.z = 0.35;
  g.add(upper, oleo, link);
  const offsets = twin ? [-wheelR * 0.6, wheelR * 0.6] : [0];
  offsets.forEach((oz) => {
    const w = createWheel(wheelR, wheelR * 0.7, m);
    w.position.set(0, -height, oz);
    g.add(w);
  });
  if (twin) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, wheelR * 1.4, 8), m.metal);
    axle.rotation.x = Math.PI / 2;
    axle.position.y = -height;
    g.add(axle);
  }
  return g;
}

/** Streamlined tube along X centred on origin. */
export function createBoom(length: number, radius: number, mat: THREE.Material): THREE.Mesh {
  const L = length / 2;
  return new THREE.Mesh(
    createLatheAlongX(
      [
        [-L, 0.002],
        [-L + 0.06, radius * 0.75],
        [-L + 0.25, radius],
        [L - 0.25, radius],
        [L - 0.05, radius * 0.8],
        [L, 0.002],
      ],
      40,
      18
    ),
    mat
  );
}

export interface MotorUnit {
  group: THREE.Group;
  prop: THREE.Group;
  ledRing: THREE.Mesh;
  anchor: THREE.Object3D;
  downwash: THREE.Object3D | null;
}

/** Vertical lift motor: streamlined pod + motor can + upward-facing propeller. */
export function createLiftMotorUnit(spec: MotorSpec, m: AircraftMaterials, ledColor: string): MotorUnit {
  const group = new THREE.Group();
  const pod = new THREE.Mesh(
    createLatheAlongY([
      [-0.16, 0.002],
      [-0.12, 0.05],
      [-0.04, 0.075],
      [0.06, 0.072],
      [0.1, 0.062],
    ]),
    m.carbon
  );
  group.add(pod);

  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.07, 24), m.darkMetal);
  can.position.y = 0.135;
  group.add(can);
  const fins = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.018, 24, 1, true), m.metal);
  fins.position.y = 0.12;
  group.add(fins);

  const ledRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.074, 0.008, 8, 28),
    new THREE.MeshBasicMaterial({ color: ledColor })
  );
  ledRing.rotation.x = Math.PI / 2;
  ledRing.position.y = 0.1;
  group.add(ledRing);

  const prop = createPropeller(spec.propDiameter, 2, m, spec.spinDirection);
  prop.position.y = 0.19;
  group.add(prop);

  const anchor = new THREE.Object3D();
  anchor.position.y = 0.19;
  group.add(anchor);

  const downwash = new THREE.Object3D();
  downwash.position.y = -0.1;
  group.add(downwash);

  return { group, prop, ledRing, anchor, downwash };
}

/** Horizontal cruise motor. 'pusher' faces aft, 'tractor' faces forward. Thrust is always +X. */
export function createCruiseMotorUnit(
  spec: MotorSpec,
  m: AircraftMaterials,
  mode: 'pusher' | 'tractor'
): MotorUnit {
  const group = new THREE.Group();
  const dir = mode === 'pusher' ? -1 : 1;

  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.12, 24), m.darkMetal);
  can.rotation.z = Math.PI / 2;
  can.position.x = dir * 0.04;
  group.add(can);

  const ledRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.1, 0.01, 8, 28),
    new THREE.MeshBasicMaterial({ color: '#22d3ee' })
  );
  ledRing.rotation.y = Math.PI / 2;
  ledRing.position.x = dir * 0.02;
  group.add(ledRing);

  const prop = createPropeller(spec.propDiameter, 3, m, spec.spinDirection);
  prop.rotation.z = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
  prop.position.x = dir * 0.12;
  group.add(prop);

  const anchor = new THREE.Object3D();
  anchor.position.x = dir * 0.12;
  group.add(anchor);

  return { group, prop, ledRing, anchor, downwash: null };
}

/** Control surface hinge: group at hinge line, surface extends aft (-X). */
export function createHingedSurface(
  span: number,
  chord: number,
  mat: THREE.Material,
  thickness = 0.1
): THREE.Group {
  const hinge = new THREE.Group();
  const surf = new THREE.Mesh(
    createSurfaceGeometry({
      span,
      rootChord: chord,
      tipChord: chord * 0.9,
      thickness,
      symmetric: true,
      leX: 0.005,
      sections: 2,
    }),
    mat
  );
  hinge.add(surf);
  return hinge;
}
