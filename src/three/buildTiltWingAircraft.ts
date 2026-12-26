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

export function buildTiltWingAircraft(params: AircraftParameters): BuiltAircraftModel {
  const root = new THREE.Group();
  const m = createAircraftMaterials('#047857', '#facc15');
  const navStrobes: THREE.Object3D[] = [];

  // ---------- Fuselage ----------
  const fus = new THREE.Mesh(
    createLatheAlongX([
      [-2.5, 0.002],
      [-2.35, 0.07],
      [-1.7, 0.18],
      [-0.9, 0.3],
      [0.1, 0.34],
      [0.9, 0.32],
      [1.35, 0.25],
      [1.62, 0.13],
      [1.74, 0.002],
    ]),
    m.fuselage
  );
  fus.scale.set(1, 1.05, 0.92);
  root.add(fus);

  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.27, 32, 20), m.glass);
  cockpit.scale.set(1.75, 0.72, 0.85);
  cockpit.position.set(1.02, 0.17, 0);
  root.add(cockpit);
  [-1, 1].forEach((s) => {
    for (let k = 0; k < 3; k++) {
      const win = new THREE.Mesh(new THREE.SphereGeometry(0.065, 16, 10), m.glass);
      win.scale.set(1.25, 0.8, 0.25);
      win.position.set(0.45 - k * 0.26, 0.06, s * 0.31);
      root.add(win);
    }
  });

  // ---------- Central wing-tilt trunnion & actuator ----------
  const pivotX = 0.1;
  const pivotY = 0.46;
  const saddle = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 14), m.paint);
  saddle.scale.set(1.7, 0.55, 0.95);
  saddle.position.set(pivotX - 0.05, 0.28, 0);
  root.add(saddle);
  [-1, 1].forEach((s) => {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.05), m.darkMetal);
    bracket.position.set(pivotX, pivotY - 0.08, s * 0.3);
    root.add(bracket);
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.1, 0.022, 10, 26),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.7, roughness: 0.3 })
    );
    collar.position.set(pivotX, pivotY, s * 0.34);
    root.add(collar);
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.82, 18), m.metal);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(pivotX, pivotY, 0);
  root.add(shaft);
  // Linear actuator (jack screw)
  const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 10), m.metal);
  jack.position.set(pivotX - 0.32, 0.36, 0);
  jack.rotation.z = -0.9;
  root.add(jack);
  const jackBody = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 12), m.darkMetal);
  jackBody.position.set(pivotX - 0.42, 0.3, 0);
  jackBody.rotation.z = -0.9;
  root.add(jackBody);

  // ---------- High T-tail ----------
  const fin = new THREE.Mesh(
    createFinGeometry({ span: 0.95, rootChord: 0.62, tipChord: 0.42, sweep: 0.32, thickness: 0.11, leX: -1.88 }),
    m.paint
  );
  fin.position.y = 0.12;
  root.add(fin);
  const rudderSurf = createHingedSurface(0.7, 0.15, m.control, 0.08);
  rudderSurf.rotation.x = -Math.PI / 2;
  const rudder = new THREE.Group();
  rudder.position.set(-2.5, 0.2, 0);
  rudder.add(rudderSurf);
  root.add(rudder);

  const stabY = 1.06;
  const hStab = new THREE.Mesh(
    createSurfaceGeometry({
      span: 2.1,
      rootChord: 0.46,
      tipChord: 0.32,
      sweep: 0.12,
      thickness: 0.1,
      symmetric: true,
      leX: -2.18,
      sections: 4,
    }),
    m.paint
  );
  hStab.position.y = stabY;
  root.add(hStab);
  const elevator = createHingedSurface(1.7, 0.13, m.control, 0.08);
  elevator.position.set(-2.62, stabY, 0);
  root.add(elevator);

  // Pitch-control tail fan (as used on historic tilt-wings for hover pitch trim)
  const fanDuct = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 10, 28), m.darkMetal);
  fanDuct.rotation.x = Math.PI / 2;
  fanDuct.position.set(-2.35, 0.06, 0);
  root.add(fanDuct);

  const tailStrobe = createNavLight('#ffffff', m.glowTex, 0.03);
  tailStrobe.position.set(-2.45, stabY + 0.05, 0);
  root.add(tailStrobe);
  navStrobes.push(tailStrobe);

  // ---------- Landing gear ----------
  const nose = createGearUnit(0.2, 0.075, m);
  nose.position.set(1.22, -0.22, 0);
  root.add(nose);
  [-1, 1].forEach((s) => {
    const sponson = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 12), m.paint);
    sponson.scale.set(1.9, 0.55, 0.6);
    sponson.position.set(-0.2, -0.24, s * 0.34);
    root.add(sponson);
    const g = createGearUnit(0.16, 0.095, m);
    g.position.set(-0.2, -0.28, s * 0.42);
    root.add(g);
  });

  // ---------- ROTATING WING ASSEMBLY ----------
  // Local frame at rotation.z = 0: chord vertical, leading edge (& thrust axis) pointing +Y (hover).
  // rotation.z = -PI/2 rotates leading edge to +X (cruise).
  const wingTiltGroup = new THREE.Group();
  wingTiltGroup.position.set(pivotX, pivotY, 0);
  root.add(wingTiltGroup);

  const leftWingPanelTiltGroup = new THREE.Group();
  const rightWingPanelTiltGroup = new THREE.Group();
  wingTiltGroup.add(leftWingPanelTiltGroup, rightWingPanelTiltGroup);

  const rootZ = 0.36;
  const panelSpan = params.wingspanM / 2 - rootZ;
  const chord = 0.66;
  const leX = 0.18; // pivot near quarter chord

  const buildPanel = (side: 1 | -1, parent: THREE.Group) => {
    const geo = createSurfaceGeometry({
      span: panelSpan,
      rootChord: chord,
      tipChord: chord * 0.9,
      thickness: 0.15,
      camber: 0.035,
      symmetric: false,
      side,
      rootZ,
      leX,
      sections: 8,
    });
    geo.rotateZ(Math.PI / 2); // LE (+X) -> +Y
    parent.add(new THREE.Mesh(geo, m.paint));

    // Root rib/cap ring accent
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 18), m.accent);
    rib.rotation.x = Math.PI / 2;
    rib.position.set(0, 0, side * rootZ);
    parent.add(rib);

    // Flaperon at trailing edge (local -Y), hinge axis along Z
    const flap = createHingedSurface(panelSpan * 0.55, 0.16, m.control, 0.08);
    const hinge = new THREE.Group();
    hinge.position.set(0, leX - chord - 0.0, side * (rootZ + panelSpan * 0.6));
    hinge.rotation.z = Math.PI / 2; // fixed orientation; `flap` itself is animated
    hinge.add(flap);
    parent.add(hinge);

    // Wingtip nav light
    const nav = createNavLight(side < 0 ? '#ff3b3b' : '#22ff6a', m.glowTex);
    nav.position.set(0, leX - 0.1, side * (rootZ + panelSpan + 0.02));
    parent.add(nav);
    return flap;
  };

  const leftAileron = buildPanel(-1, leftWingPanelTiltGroup);
  const rightAileron = buildPanel(1, rightWingPanelTiltGroup);

  const wingRootMarker = new THREE.Object3D();
  wingTiltGroup.add(wingRootMarker);

  // Wing-mounted propulsion (rigidly attached to rotating panels)
  const propellers: AnimatedPropellerRef[] = [];
  const motorWorldOrigins: THREE.Object3D[] = [];
  const downwashEmitters: THREE.Object3D[] = [];

  params.motors.forEach((spec, idx) => {
    const my = spec.positionBody[1];
    const panel = my < 0 ? leftWingPanelTiltGroup : rightWingPanelTiltGroup;
    const outer = Math.abs(my) > 1.6;
    const axialOffset = outer ? 0.14 : 0;

    const nacelle = new THREE.Group();
    nacelle.position.set(0, leX, my);

    const pod = new THREE.Mesh(
      createLatheAlongY([
        [-0.5, 0.002],
        [-0.42, 0.06],
        [-0.15, 0.095],
        [0.2 + axialOffset, 0.1],
        [0.36 + axialOffset, 0.085],
      ]),
      m.fuselage
    );
    pod.position.y = 0.05;
    nacelle.add(pod);

    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.07, 22), m.darkMetal);
    can.position.y = 0.45 + axialOffset;
    nacelle.add(can);

    const ledRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.01, 8, 28),
      new THREE.MeshBasicMaterial({ color: '#10b981' })
    );
    ledRing.rotation.x = Math.PI / 2;
    ledRing.position.y = 0.41 + axialOffset;
    nacelle.add(ledRing);

    const prop = createPropeller(spec.propDiameter, 3, m, spec.spinDirection);
    prop.position.y = 0.52 + axialOffset;
    nacelle.add(prop);

    const anchor = new THREE.Object3D();
    anchor.position.y = 0.52 + axialOffset;
    nacelle.add(anchor);
    motorWorldOrigins.push(anchor);

    const dw = new THREE.Object3D();
    dw.position.y = -0.2;
    nacelle.add(dw);
    downwashEmitters.push(dw);

    panel.add(nacelle);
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
    wingTiltGroup,
    leftWingPanelTiltGroup,
    rightWingPanelTiltGroup,
    controlSurfaces: { leftAileron, rightAileron, elevator, rudder },
    motorWorldOrigins,
    downwashEmitters,
    wingRootMarker,
    navStrobes,
    dispose: () => disposeGroupResources(root),
  };
}
