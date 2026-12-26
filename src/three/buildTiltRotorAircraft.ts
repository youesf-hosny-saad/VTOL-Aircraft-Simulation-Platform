import * as THREE from 'three';
import { AircraftParameters } from '../types/aircraft';
import { AnimatedPropellerRef, BuiltAircraftModel, disposeGroupResources } from './aircraftModelTypes';
import {
  createAircraftMaterials,
  createFinGeometry,
  createGearUnit,
  createHingedSurface,
  createLatheAlongX,
  createLatheAlongY,
  createNavLight,
  createPropeller,
  createSurfaceGeometry,
} from './aircraftParts';

export function buildTiltRotorAircraft(params: AircraftParameters): BuiltAircraftModel {
  const root = new THREE.Group();
  const m = createAircraftMaterials('#d97706', '#1e3a8a');
  const navStrobes: THREE.Object3D[] = [];

  // ---------- Fuselage ----------
  const fus = new THREE.Mesh(
    createLatheAlongX([
      [-2.6, 0.002],
      [-2.45, 0.08],
      [-1.8, 0.2],
      [-1.0, 0.32],
      [0.0, 0.37],
      [0.85, 0.35],
      [1.3, 0.27],
      [1.58, 0.14],
      [1.7, 0.002],
    ]),
    m.fuselage
  );
  fus.scale.set(1, 1.04, 0.95);
  root.add(fus);

  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.29, 32, 20), m.glass);
  cockpit.scale.set(1.6, 0.7, 0.88);
  cockpit.position.set(1.02, 0.17, 0);
  root.add(cockpit);
  [-1, 1].forEach((s) => {
    for (let k = 0; k < 4; k++) {
      const win = new THREE.Mesh(new THREE.SphereGeometry(0.065, 16, 10), m.glass);
      win.scale.set(1.2, 0.8, 0.25);
      win.position.set(0.5 - k * 0.26, 0.08, s * 0.345);
      root.add(win);
    }
    // Landing gear sponsons
    const sponson = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 14), m.paint);
    sponson.scale.set(2.2, 0.55, 0.55);
    sponson.position.set(-0.1, -0.22, s * 0.36);
    root.add(sponson);
  });

  // Refuel probe & dorsal fairing
  const probe = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.55, 8), m.metal);
  probe.rotation.z = Math.PI / 2 - 0.08;
  probe.position.set(1.6, 0.05, 0.24);
  root.add(probe);
  const dorsal = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 12), m.paint);
  dorsal.scale.set(2.4, 0.3, 0.5);
  dorsal.position.set(0.0, 0.32, 0);
  root.add(dorsal);

  // ---------- Fixed wing (straight, slight forward sweep like V-22) ----------
  const nacZ = 2.55;
  const wingY = 0.4;
  const wing = new THREE.Mesh(
    createSurfaceGeometry({
      span: (nacZ - 0.12) * 2,
      rootChord: 0.72,
      tipChord: 0.66,
      sweep: -0.06,
      thickness: 0.18,
      camber: 0.03,
      dihedralDeg: 0,
      symmetric: true,
      leX: 0.4,
      sections: 10,
    }),
    m.paint
  );
  wing.position.y = wingY;
  root.add(wing);

  const leftAileron = createHingedSurface(1.15, 0.17, m.control, 0.08);
  leftAileron.position.set(-0.32, wingY, -1.6);
  const rightAileron = createHingedSurface(1.15, 0.17, m.control, 0.08);
  rightAileron.position.set(-0.32, wingY, 1.6);
  root.add(leftAileron, rightAileron);

  // Inboard flaps (static)
  [-1, 1].forEach((s) => {
    const flap = createHingedSurface(0.7, 0.17, m.control, 0.08);
    flap.position.set(-0.32, wingY, s * 0.7);
    flap.rotation.z = -0.08;
    root.add(flap);
  });

  const wingRootMarker = new THREE.Object3D();
  wingRootMarker.position.set(0.05, wingY, 0);
  root.add(wingRootMarker);

  // ---------- Empennage: H-tail with twin fins ----------
  const stabY = 0.2;
  const hStab = new THREE.Mesh(
    createSurfaceGeometry({
      span: 2.0,
      rootChord: 0.5,
      tipChord: 0.44,
      sweep: 0.06,
      thickness: 0.1,
      symmetric: true,
      leX: -1.95,
      sections: 4,
    }),
    m.paint
  );
  hStab.position.y = stabY;
  root.add(hStab);
  const elevator = createHingedSurface(1.7, 0.15, m.control, 0.08);
  elevator.position.set(-2.46, stabY, 0);
  root.add(elevator);

  let rudder: THREE.Group | undefined;
  let rudder2: THREE.Group | undefined;
  [-1, 1].forEach((s) => {
    const fin = new THREE.Mesh(
      createFinGeometry({ span: 0.7, rootChord: 0.52, tipChord: 0.34, sweep: 0.2, thickness: 0.1, leX: -1.98 }),
      m.paint
    );
    fin.position.set(0, stabY - 0.25, s * 1.0);
    root.add(fin);
    const finTip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), m.accent);
    finTip.scale.set(3.4, 0.5, 0.6);
    finTip.position.set(-2.33, stabY + 0.45, s * 1.0);
    root.add(finTip);
    const r = createHingedSurface(0.5, 0.13, m.control, 0.08);
    r.rotation.x = -Math.PI / 2;
    const hinge = new THREE.Group();
    hinge.position.set(-2.46, stabY + 0.05, s * 1.0);
    hinge.add(r);
    root.add(hinge);
    if (s < 0) rudder = hinge;
    else rudder2 = hinge;
  });

  const tailStrobe = createNavLight('#ffffff', m.glowTex, 0.03);
  tailStrobe.position.set(-2.62, 0.02, 0);
  root.add(tailStrobe);
  navStrobes.push(tailStrobe);
  const beacon = createNavLight('#ff2d2d', m.glowTex, 0.03);
  beacon.position.set(-0.4, 0.44, 0);
  root.add(beacon);
  navStrobes.push(beacon);

  // ---------- Landing gear ----------
  const nose = createGearUnit(0.2, 0.08, m, true);
  nose.position.set(1.2, -0.22, 0);
  root.add(nose);
  [-1, 1].forEach((s) => {
    const g = createGearUnit(0.18, 0.1, m);
    g.position.set(-0.15, -0.26, s * 0.42);
    root.add(g);
  });

  // ---------- Tilting wingtip nacelles ----------
  const propellers: AnimatedPropellerRef[] = [];
  const motorWorldOrigins: THREE.Object3D[] = [];
  const downwashEmitters: THREE.Object3D[] = [];
  const nacelleGroups: THREE.Group[] = [];

  params.motors.forEach((spec, idx) => {
    const [mx, my] = spec.positionBody;
    const side = my < 0 ? -1 : 1;

    // Fixed wingtip gearbox fairing & pivot spindle
    const fixedFairing = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), m.paint);
    fixedFairing.scale.set(2.2, 0.9, 0.85);
    fixedFairing.position.set(0.05, wingY, my);
    root.add(fixedFairing);
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.36, 16), m.metal);
    spindle.rotation.x = Math.PI / 2;
    spindle.position.set(mx, wingY + 0.02, my - side * 0.05);
    root.add(spindle);

    const pivot = new THREE.Group();
    pivot.position.set(mx, wingY + 0.02, my);

    const nacelle = new THREE.Mesh(
      createLatheAlongY([
        [-0.5, 0.002],
        [-0.44, 0.09],
        [-0.25, 0.165],
        [0.15, 0.17],
        [0.4, 0.15],
        [0.52, 0.12],
      ]),
      m.fuselage
    );
    pivot.add(nacelle);

    // Intake & exhaust details
    const intake = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 16), m.darkMetal);
    intake.position.set(0.15, 0.25, side * 0.0);
    intake.rotation.y = Math.PI / 2;
    pivot.add(intake);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.12, 14, 1, true), m.darkMetal);
    exhaust.position.set(-0.1, -0.42, 0);
    pivot.add(exhaust);

    const swash = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.08, 20), m.darkMetal);
    swash.position.y = 0.56;
    pivot.add(swash);

    const ledRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.125, 0.011, 8, 28),
      new THREE.MeshBasicMaterial({ color: '#22d3ee' })
    );
    ledRing.rotation.x = Math.PI / 2;
    ledRing.position.y = 0.52;
    pivot.add(ledRing);

    const prop = createPropeller(spec.propDiameter, 3, m, spec.spinDirection);
    prop.position.y = 0.64;
    pivot.add(prop);

    const anchor = new THREE.Object3D();
    anchor.position.y = 0.64;
    pivot.add(anchor);
    motorWorldOrigins.push(anchor);

    const dw = new THREE.Object3D();
    dw.position.y = 0.2;
    pivot.add(dw);
    downwashEmitters.push(dw);

    const nav = createNavLight(side < 0 ? '#ff3b3b' : '#22ff6a', m.glowTex);
    nav.position.set(0.0, -0.1, side * 0.18);
    pivot.add(nav);

    root.add(pivot);
    nacelleGroups.push(pivot);
    propellers.push({
      motorIndex: idx,
      group: prop,
      blurDisc: prop.getObjectByName('blurDisc') as THREE.Mesh | null,
      ledRing,
      spinDirection: spec.spinDirection,
    });
  });

  return {
    root,
    propellers,
    leftNacelleGroup: nacelleGroups[0],
    rightNacelleGroup: nacelleGroups[1],
    controlSurfaces: { leftAileron, rightAileron, elevator, rudder, rudder2 },
    motorWorldOrigins,
    downwashEmitters,
    wingRootMarker,
    navStrobes,
    dispose: () => disposeGroupResources(root),
  };
}
