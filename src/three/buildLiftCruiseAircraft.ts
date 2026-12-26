import * as THREE from 'three';
import { AircraftParameters } from '../types/aircraft';
import { AnimatedPropellerRef, BuiltAircraftModel, disposeGroupResources } from './aircraftModelTypes';
import {
  createAircraftMaterials,
  createBoom,
  createCruiseMotorUnit,
  createFinGeometry,
  createGearUnit,
  createHingedSurface,
  createLatheAlongX,
  createLiftMotorUnit,
  createNavLight,
  createSurfaceGeometry,
} from './aircraftParts';

export function buildLiftCruiseAircraft(params: AircraftParameters): BuiltAircraftModel {
  const root = new THREE.Group();
  const m = createAircraftMaterials('#0369a1', '#f59e0b');
  const navStrobes: THREE.Object3D[] = [];

  // ---------- Fuselage ----------
  const fus = new THREE.Mesh(
    createLatheAlongX([
      [-1.95, 0.002],
      [-1.8, 0.07],
      [-1.25, 0.17],
      [-0.55, 0.29],
      [0.25, 0.34],
      [0.95, 0.32],
      [1.38, 0.25],
      [1.64, 0.13],
      [1.78, 0.002],
    ]),
    m.fuselage
  );
  fus.scale.set(1, 1.06, 0.92);
  root.add(fus);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.26, 32, 20), m.glass);
  canopy.scale.set(1.9, 0.72, 0.82);
  canopy.position.set(0.88, 0.2, 0);
  root.add(canopy);
  const canopyFrame = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 8, 32, Math.PI), m.darkMetal);
  canopyFrame.rotation.y = Math.PI / 2;
  canopyFrame.position.set(0.82, 0.2, 0);
  canopyFrame.scale.set(1, 1, 1);
  root.add(canopyFrame);

  [-1, 1].forEach((s) => {
    for (let k = 0; k < 3; k++) {
      const win = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 10), m.glass);
      win.scale.set(1.3, 0.75, 0.25);
      win.position.set(0.45 - k * 0.24, 0.1, s * 0.305);
      root.add(win);
    }
  });

  // Ventral fairing & antenna
  const antenna = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.01), m.darkMetal);
  antenna.position.set(-0.6, 0.38, 0);
  root.add(antenna);

  // ---------- Wing ----------
  const span = params.wingspanM;
  const half = span / 2;
  const wingY = 0.33;
  const dihedral = 2.5;
  const wing = new THREE.Mesh(
    createSurfaceGeometry({
      span,
      rootChord: 0.74,
      tipChord: 0.46,
      sweep: 0.1,
      thickness: 0.14,
      camber: 0.03,
      dihedralDeg: dihedral,
      symmetric: true,
      leX: 0.45,
      sections: 12,
    }),
    m.paint
  );
  wing.position.y = wingY;
  root.add(wing);

  const fairing = new THREE.Mesh(new THREE.SphereGeometry(0.4, 24, 14), m.paint);
  fairing.scale.set(1.5, 0.28, 0.55);
  fairing.position.set(0.08, wingY - 0.02, 0);
  root.add(fairing);

  const tipY = wingY + half * Math.tan((dihedral * Math.PI) / 180);
  [-1, 1].forEach((s) => {
    const winglet = new THREE.Mesh(
      createFinGeometry({ span: 0.3, rootChord: 0.44, tipChord: 0.2, sweep: 0.18, thickness: 0.1, leX: 0.36 }),
      m.accent
    );
    winglet.position.set(0, tipY - 0.01, s * half);
    winglet.rotation.x = s * -0.22;
    root.add(winglet);
    const nav = createNavLight(s < 0 ? '#ff3b3b' : '#22ff6a', m.glowTex);
    nav.position.set(0.3, tipY, s * (half + 0.02));
    root.add(nav);
  });

  // Ailerons (hinge at trailing edge)
  const sMid = 0.7;
  const teX = -0.29 + 0.18 * sMid;
  const ailY = wingY + sMid * half * Math.tan((dihedral * Math.PI) / 180);
  const leftAileron = createHingedSurface(half * 0.42, 0.15, m.control, 0.08);
  leftAileron.position.set(teX + 0.01, ailY, -sMid * half);
  const rightAileron = createHingedSurface(half * 0.42, 0.15, m.control, 0.08);
  rightAileron.position.set(teX + 0.01, ailY, sMid * half);
  root.add(leftAileron, rightAileron);

  const wingRootMarker = new THREE.Object3D();
  wingRootMarker.position.set(0.12, wingY, 0);
  root.add(wingRootMarker);

  // ---------- Booms & H-tail ----------
  const boomZ = 1.35;
  const boomY = 0.25;
  let rudder: THREE.Group | undefined;
  let rudder2: THREE.Group | undefined;
  [-1, 1].forEach((s) => {
    const boom = createBoom(3.4, 0.058, m.carbon);
    boom.position.set(-0.25, boomY, s * boomZ);
    root.add(boom);

    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.05), m.paint);
    pylon.position.set(0.05, boomY + 0.05, s * boomZ);
    root.add(pylon);

    const fin = new THREE.Mesh(
      createFinGeometry({ span: 0.58, rootChord: 0.5, tipChord: 0.32, sweep: 0.2, thickness: 0.1, leX: -1.42 }),
      m.paint
    );
    fin.position.set(0, boomY, s * boomZ);
    root.add(fin);

    const r = createHingedSurface(0.42, 0.13, m.control, 0.08);
    r.rotation.x = -Math.PI / 2;
    const hingeGroup = new THREE.Group();
    hingeGroup.position.set(-1.88, boomY + 0.3, s * boomZ);
    hingeGroup.add(r);
    root.add(hingeGroup);
    if (s < 0) rudder = hingeGroup;
    else rudder2 = hingeGroup;
  });

  const stabY = boomY + 0.6;
  const hStab = new THREE.Mesh(
    createSurfaceGeometry({
      span: boomZ * 2 + 0.12,
      rootChord: 0.42,
      tipChord: 0.42,
      thickness: 0.1,
      symmetric: true,
      leX: -1.48,
      sections: 4,
    }),
    m.paint
  );
  hStab.position.y = stabY;
  root.add(hStab);

  const elevator = createHingedSurface(boomZ * 1.85, 0.13, m.control, 0.08);
  elevator.position.set(-1.9, stabY, 0);
  root.add(elevator);

  const tailStrobe = createNavLight('#ffffff', m.glowTex, 0.03);
  tailStrobe.position.set(-1.7, stabY + 0.04, 0);
  root.add(tailStrobe);
  navStrobes.push(tailStrobe);
  const bellyBeacon = createNavLight('#ff2d2d', m.glowTex, 0.03);
  bellyBeacon.position.set(-0.2, -0.34, 0);
  root.add(bellyBeacon);
  navStrobes.push(bellyBeacon);

  // ---------- Landing gear ----------
  const nose = createGearUnit(0.2, 0.075, m);
  nose.position.set(1.22, -0.22, 0);
  root.add(nose);
  [-1, 1].forEach((s) => {
    const sponson = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 12), m.paint);
    sponson.scale.set(1.8, 0.55, 0.6);
    sponson.position.set(-0.25, -0.24, s * 0.36);
    root.add(sponson);
    const g = createGearUnit(0.16, 0.09, m);
    g.position.set(-0.25, -0.28, s * 0.42);
    root.add(g);
  });

  // ---------- Propulsion ----------
  const propellers: AnimatedPropellerRef[] = [];
  const motorWorldOrigins: THREE.Object3D[] = [];
  const downwashEmitters: THREE.Object3D[] = [];

  params.motors.forEach((spec, idx) => {
    const [mx, my] = spec.positionBody;
    const unit =
      spec.role === 'cruise'
        ? createCruiseMotorUnit(spec, m, 'pusher')
        : createLiftMotorUnit(spec, m, '#10b981');
    if (spec.role === 'cruise') {
      unit.group.position.set(-1.93, 0.02, 0);
    } else {
      unit.group.position.set(mx, boomY + 0.08, my);
    }
    root.add(unit.group);
    motorWorldOrigins.push(unit.anchor);
    if (unit.downwash) downwashEmitters.push(unit.downwash);
    propellers.push({
      motorIndex: idx,
      group: unit.prop,
      blurDisc: unit.prop.getObjectByName('blurDisc') as THREE.Mesh | null,
      ledRing: unit.ledRing,
      spinDirection: spec.spinDirection,
    });
  });

  return {
    root,
    propellers,
    controlSurfaces: { leftAileron, rightAileron, elevator, rudder, rudder2 },
    motorWorldOrigins,
    downwashEmitters,
    wingRootMarker,
    navStrobes,
    dispose: () => disposeGroupResources(root),
  };
}
