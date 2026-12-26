import * as THREE from 'three';
import { AircraftParameters } from '../types/aircraft';
import { AnimatedPropellerRef, BuiltAircraftModel, disposeGroupResources } from './aircraftModelTypes';
import {
  createAircraftMaterials,
  createBoom,
  createCruiseMotorUnit,
  createFinGeometry,
  createHingedSurface,
  createLatheAlongX,
  createLiftMotorUnit,
  createNavLight,
  createSurfaceGeometry,
} from './aircraftParts';

export function buildQuadplaneAircraft(params: AircraftParameters): BuiltAircraftModel {
  const root = new THREE.Group();
  const m = createAircraftMaterials('#6d28d9', '#22d3ee');
  const navStrobes: THREE.Object3D[] = [];

  // ---------- Slender UAV fuselage with nose motor cowling ----------
  const fus = new THREE.Mesh(
    createLatheAlongX([
      [-2.15, 0.002],
      [-2.0, 0.05],
      [-1.4, 0.1],
      [-0.6, 0.2],
      [0.3, 0.27],
      [1.1, 0.25],
      [1.6, 0.17],
      [1.82, 0.11],
      [1.86, 0.002],
    ]),
    m.fuselage
  );
  fus.scale.set(1, 1.1, 0.95);
  root.add(fus);

  // Sensor / payload dome and EO turret
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 28, 18), m.glass);
  dome.scale.set(2.0, 0.62, 0.78);
  dome.position.set(0.8, 0.18, 0);
  root.add(dome);
  const turretMount = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.06, 16), m.darkMetal);
  turretMount.position.set(0.9, -0.29, 0);
  root.add(turretMount);
  const turret = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), m.darkMetal);
  turret.position.set(0.9, -0.36, 0);
  root.add(turret);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), m.glass);
  lens.position.set(0.985, -0.36, 0);
  lens.rotation.y = Math.PI / 2;
  root.add(lens);

  // GPS / datalink antennas
  [0.2, -0.4].forEach((ax) => {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.025, 16), m.paint);
    ant.position.set(ax, 0.3, 0);
    root.add(ant);
  });

  // ---------- Mid-wing ----------
  const span = params.wingspanM;
  const half = span / 2;
  const wingY = 0.1;
  const dihedral = 3;
  const wing = new THREE.Mesh(
    createSurfaceGeometry({
      span,
      rootChord: 0.68,
      tipChord: 0.4,
      sweep: 0.12,
      thickness: 0.13,
      camber: 0.03,
      dihedralDeg: dihedral,
      symmetric: true,
      leX: 0.38,
      sections: 12,
    }),
    m.paint
  );
  wing.position.y = wingY;
  root.add(wing);

  const tipY = wingY + half * Math.tan((dihedral * Math.PI) / 180);
  [-1, 1].forEach((s) => {
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), m.accent);
    tip.scale.set(3.2, 0.5, 0.6);
    tip.position.set(0.18, tipY, s * half);
    root.add(tip);
    const nav = createNavLight(s < 0 ? '#ff3b3b' : '#22ff6a', m.glowTex);
    nav.position.set(0.36, tipY, s * (half + 0.02));
    root.add(nav);
  });

  const sMid = 0.72;
  const teX = 0.38 - 0.12 * sMid - (0.68 - 0.28 * sMid);
  const ailY = wingY + sMid * half * Math.tan((dihedral * Math.PI) / 180);
  const leftAileron = createHingedSurface(half * 0.4, 0.13, m.control, 0.08);
  leftAileron.position.set(teX + 0.01, ailY, -sMid * half);
  const rightAileron = createHingedSurface(half * 0.4, 0.13, m.control, 0.08);
  rightAileron.position.set(teX + 0.01, ailY, sMid * half);
  root.add(leftAileron, rightAileron);

  const wingRootMarker = new THREE.Object3D();
  wingRootMarker.position.set(0.05, wingY, 0);
  root.add(wingRootMarker);

  // ---------- V-tail with ruddervators ----------
  const vDihedral = 0.7;
  let elevator: THREE.Group | undefined;
  let rudder: THREE.Group | undefined;
  [-1, 1].forEach((s) => {
    const vGroup = new THREE.Group();
    vGroup.position.set(0, 0.08, 0);
    vGroup.rotation.x = s * -vDihedral;
    const surf = new THREE.Mesh(
      createSurfaceGeometry({
        span: 0.72,
        rootChord: 0.46,
        tipChord: 0.26,
        sweep: 0.22,
        thickness: 0.1,
        symmetric: false,
        side: s as 1 | -1,
        leX: -1.62,
        sections: 4,
      }),
      m.paint
    );
    vGroup.add(surf);
    const rv = createHingedSurface(0.5, 0.12, m.control, 0.08);
    rv.position.set(-2.12, 0, s * 0.38);
    vGroup.add(rv);
    root.add(vGroup);
    if (s < 0) elevator = rv;
    else rudder = rv;
  });

  // Ventral fin
  const ventral = new THREE.Mesh(
    createFinGeometry({ span: 0.18, rootChord: 0.3, tipChord: 0.18, sweep: 0.1, thickness: 0.1, leX: -1.75 }),
    m.accent
  );
  ventral.rotation.x = Math.PI;
  ventral.position.y = -0.05;
  root.add(ventral);

  const tailStrobe = createNavLight('#ffffff', m.glowTex, 0.03);
  tailStrobe.position.set(-2.16, 0.02, 0);
  root.add(tailStrobe);
  navStrobes.push(tailStrobe);
  const topBeacon = createNavLight('#ff2d2d', m.glowTex, 0.028);
  topBeacon.position.set(-0.1, 0.32, 0);
  root.add(topBeacon);
  navStrobes.push(topBeacon);

  // ---------- Quad-X lift booms ----------
  const boomZ = 1.25;
  const boomY = wingY - 0.06;
  [-1, 1].forEach((s) => {
    const boom = createBoom(2.75, 0.048, m.carbon);
    boom.position.set(0, boomY, s * boomZ);
    root.add(boom);
  });

  // ---------- Landing skids ----------
  [-1, 1].forEach((s) => {
    const skid = createBoom(1.7, 0.022, m.darkMetal);
    skid.position.set(0.15, -0.46, s * 0.46);
    root.add(skid);
    [-0.45, 0.65].forEach((sx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.34, 10), m.carbon);
      leg.position.set(sx, -0.31, s * 0.36);
      leg.rotation.x = s * 0.5;
      root.add(leg);
    });
  });

  // ---------- Propulsion ----------
  const propellers: AnimatedPropellerRef[] = [];
  const motorWorldOrigins: THREE.Object3D[] = [];
  const downwashEmitters: THREE.Object3D[] = [];

  params.motors.forEach((spec, idx) => {
    const [mx, my] = spec.positionBody;
    const unit =
      spec.role === 'cruise'
        ? createCruiseMotorUnit(spec, m, 'tractor')
        : createLiftMotorUnit(spec, m, spec.spinDirection > 0 ? '#10b981' : '#a78bfa');
    if (spec.role === 'cruise') {
      unit.group.position.set(1.84, 0.0, 0);
    } else {
      unit.group.position.set(mx, boomY + 0.07, my);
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
    controlSurfaces: { leftAileron, rightAileron, elevator, rudder },
    motorWorldOrigins,
    downwashEmitters,
    wingRootMarker,
    navStrobes,
    dispose: () => disposeGroupResources(root),
  };
}
