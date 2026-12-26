import * as THREE from 'three';
import { PhysicsOutput } from '../types/physics';
import { VisualizationToggles } from '../types/simulation';
import { BuiltAircraftModel, disposeGroupResources } from './aircraftModelTypes';

function makeArrow(color: string): THREE.ArrowHelper {
  return new THREE.ArrowHelper(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, 0, 0),
    1.0,
    color,
    0.26,
    0.14
  );
}

export class EngineeringVisualizers {
  public readonly group = new THREE.Group();

  private weightArrow = makeArrow('#f59e0b'); // Amber
  private totalLiftArrow = makeArrow('#34d399'); // Bright Green
  private wingLiftArrow = makeArrow('#22c55e'); // Green
  private dragArrow = makeArrow('#ef4444'); // Red
  private vertAccelArrow = makeArrow('#38bdf8'); // Cyan-Blue
  private fwdAccelArrow = makeArrow('#06b6d4'); // Cyan

  private motorThrustArrows: THREE.ArrowHelper[] = [];
  private decomposedVertArrows: THREE.ArrowHelper[] = [];
  private decomposedFwdArrows: THREE.ArrowHelper[] = [];

  private cgMarker: THREE.Mesh;
  private cpMarker: THREE.Mesh;
  private momentArmLine: THREE.Line;

  private gyroRing: THREE.Mesh;
  private wingAxisLine: THREE.Line;
  private stallAura: THREE.Mesh;

  private streamlineLines: { line: THREE.Line; baseOffsetY: number; baseOffsetZ: number; phase: number }[] = [];
  private downwashRings: { mesh: THREE.Mesh; phase: number }[] = [];

  private tmpVec = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();
  private tmpPos = new THREE.Vector3();

  constructor() {
    this.group.add(
      this.weightArrow,
      this.totalLiftArrow,
      this.wingLiftArrow,
      this.dragArrow,
      this.vertAccelArrow,
      this.fwdAccelArrow
    );

    // Pre-allocate up to 6 motor arrows + decomposition arrows
    for (let i = 0; i < 6; i++) {
      const ma = makeArrow('#22d3ee');
      const va = makeArrow('#67e8f9');
      const fa = makeArrow('#0891b2');
      this.motorThrustArrows.push(ma);
      this.decomposedVertArrows.push(va);
      this.decomposedFwdArrows.push(fa);
      this.group.add(ma, va, fa);
    }

    // CG & CP Violet Markers
    const sphereGeo = new THREE.SphereGeometry(0.11, 16, 12);
    this.cgMarker = new THREE.Mesh(
      sphereGeo,
      new THREE.MeshBasicMaterial({ color: '#a855f7', depthTest: false, transparent: true })
    );
    this.cgMarker.renderOrder = 20;
    this.cpMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 16, 12),
      new THREE.MeshBasicMaterial({ color: '#c084fc', wireframe: true, depthTest: false, transparent: true })
    );
    const armGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(0.2, 0, 0),
    ]);
    this.momentArmLine = new THREE.Line(
      armGeo,
      new THREE.LineBasicMaterial({ color: '#a855f7' })
    );
    this.group.add(this.cgMarker, this.cpMarker, this.momentArmLine);

    // Gyroscopic & Wing Moment Ring (Amber)
    this.gyroRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.025, 8, 32, Math.PI * 1.45),
      new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.85 })
    );
    this.group.add(this.gyroRing);

    // Tilt-Wing rotation axis indicator (Amber)
    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0.1, 0.46, -3.2),
      new THREE.Vector3(0.1, 0.46, 3.2),
    ]);
    this.wingAxisLine = new THREE.Line(
      axisGeo,
      new THREE.LineDashedMaterial({ color: '#f59e0b', dashSize: 0.18, gapSize: 0.1 })
    );
    this.wingAxisLine.computeLineDistances();
    this.group.add(this.wingAxisLine);

    // Stall turbulence aura (Red)
    this.stallAura = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.32, 5.4),
      new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.0,
        wireframe: true,
      })
    );
    this.stallAura.position.set(0.05, 0.28, 0);
    this.group.add(this.stallAura);

    // Airflow streamlines (10 horizontal flow ribbons around wing)
    for (let i = 0; i < 10; i++) {
      const z = -2.4 + (i / 9) * 4.8;
      const y = i % 2 === 0 ? 0.38 : 0.15;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k < 14; k++) {
        pts.push(new THREE.Vector3(2.5 - k * 0.42, y, z));
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(
        lineGeo,
        new THREE.LineBasicMaterial({ color: '#0369a1', transparent: true, opacity: 0.6 })
      );
      this.group.add(line);
      this.streamlineLines.push({ line, baseOffsetY: y, baseOffsetZ: z, phase: i * 0.6 });
    }

    // Downwash vortex rings (up to 8 animated rings)
    for (let i = 0; i < 8; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.35, 0.42, 24),
        new THREE.MeshBasicMaterial({
          color: '#0891b2',
          transparent: true,
          opacity: 0.35,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = Math.PI / 2;
      this.group.add(ring);
      this.downwashRings.push({ mesh: ring, phase: (i % 2) * 0.5 });
    }
  }

  public update(
    physics: PhysicsOutput,
    aircraftModel: BuiltAircraftModel,
    toggles: VisualizationToggles,
    timeSec: number,
    cgOffsetM = 0.04
  ): void {
    const forceScale = 1 / 480; // 1200 N => ~2.5 m arrow

    // Position group at aircraft world origin (but un-rotated for world-vertical vectors!)
    // Actually we attach world-frame vectors directly to aircraft position in world space:
    this.group.position.copy(aircraftModel.root.position);

    // 1. Weight Vector (Amber, straight down -Y)
    this.weightArrow.visible = toggles.weightVector;
    if (toggles.weightVector) {
      this.weightArrow.position.set(0, 0, 0);
      this.weightArrow.setDirection(new THREE.Vector3(0, -1, 0));
      this.weightArrow.setLength(Math.max(0.4, physics.weightN * forceScale), 0.25, 0.13);
    }

    // 2. Total Vertical Lift Vector (Green, straight up +Y)
    this.totalLiftArrow.visible = toggles.totalLiftVector && physics.totalVerticalForceN > 10;
    if (this.totalLiftArrow.visible) {
      this.totalLiftArrow.position.set(-0.18, 0.35, 0);
      this.totalLiftArrow.setDirection(new THREE.Vector3(0, 1, 0));
      this.totalLiftArrow.setLength(
        Math.max(0.3, physics.totalVerticalForceN * forceScale),
        0.26,
        0.14
      );
    }

    // 3. Wing Aerodynamic Lift Vector (Green, up +Y at wing root)
    this.wingLiftArrow.visible = toggles.wingLiftVector && physics.wingLiftN > 8;
    if (this.wingLiftArrow.visible) {
      this.wingLiftArrow.position.set(0.15, 0.35, 0);
      this.wingLiftArrow.setDirection(new THREE.Vector3(0, 1, 0));
      this.wingLiftArrow.setLength(Math.max(0.25, physics.wingLiftN * forceScale), 0.24, 0.12);
    }

    // 4. Aerodynamic Drag Vector (Red, aft -X)
    this.dragArrow.visible = toggles.dragVector && physics.aerodynamicDragN > 4;
    if (this.dragArrow.visible) {
      this.dragArrow.position.set(-0.4, 0.1, 0);
      this.dragArrow.setDirection(new THREE.Vector3(-1, 0, 0));
      this.dragArrow.setLength(Math.max(0.3, physics.aerodynamicDragN * forceScale * 1.4), 0.22, 0.11);
    }

    // 5. Acceleration Vectors (Cyan)
    this.vertAccelArrow.visible =
      toggles.accelerationVectors && Math.abs(physics.verticalAccelMs2) > 0.15;
    if (this.vertAccelArrow.visible) {
      const dirY = physics.verticalAccelMs2 >= 0 ? 1 : -1;
      this.vertAccelArrow.position.set(0.55, 0.2, 0);
      this.vertAccelArrow.setDirection(new THREE.Vector3(0, dirY, 0));
      this.vertAccelArrow.setLength(Math.min(2.8, 0.25 + Math.abs(physics.verticalAccelMs2) * 0.25), 0.2, 0.1);
    }

    this.fwdAccelArrow.visible =
      toggles.accelerationVectors && Math.abs(physics.horizontalAccelMs2) > 0.15;
    if (this.fwdAccelArrow.visible) {
      const dirX = physics.horizontalAccelMs2 >= 0 ? 1 : -1;
      this.fwdAccelArrow.position.set(0.55, 0.2, 0);
      this.fwdAccelArrow.setDirection(new THREE.Vector3(dirX, 0, 0));
      this.fwdAccelArrow.setLength(Math.min(2.8, 0.25 + Math.abs(physics.horizontalAccelMs2) * 0.25), 0.2, 0.1);
    }

    // 6. Individual Motor Thrust Vectors + Tilt Decomposition
    aircraftModel.root.updateMatrixWorld(true);
    this.motorThrustArrows.forEach((arr, idx) => {
      const m = physics.motors[idx];
      const anchor = aircraftModel.motorWorldOrigins[idx];
      if (!toggles.thrustVectors || !m || !anchor || m.thrustN < 2) {
        arr.visible = false;
        this.decomposedVertArrows[idx].visible = false;
        this.decomposedFwdArrows[idx].visible = false;
        return;
      }

      anchor.getWorldPosition(this.tmpPos);
      anchor.getWorldQuaternion(this.tmpQuat);
      this.tmpPos.sub(aircraftModel.root.position);

      // Local motor thrust direction: cruise fixed at +X, vertical/tilt points along +Y in anchor's rotated frame
      // Wait: for Lift+Cruise & Quadplane cruise prop, anchor is in motorGroup (not rotated), so use tiltDeg!
      const tiltRad = (m.tiltDeg * Math.PI) / 180;
      const bodyDir = new THREE.Vector3(Math.sin(tiltRad), Math.cos(tiltRad), 0);
      bodyDir.applyQuaternion(aircraftModel.root.quaternion).normalize();

      arr.visible = true;
      arr.position.copy(this.tmpPos);
      arr.setDirection(bodyDir);
      arr.setLength(Math.max(0.3, m.thrustN * forceScale), 0.2, 0.1);

      // Show decomposed Ty / Tx for tilting architectures during transition (5°..85°)
      const showDecomp =
        (physics.configId === 'tilt-rotor' || physics.configId === 'tilt-wing') &&
        m.tiltDeg > 5 &&
        m.tiltDeg < 85;
      const vArr = this.decomposedVertArrows[idx];
      const fArr = this.decomposedFwdArrows[idx];
      if (showDecomp) {
        const ty = m.thrustN * Math.cos(tiltRad);
        const tx = m.thrustN * Math.sin(tiltRad);
        vArr.visible = ty > 5;
        vArr.position.copy(this.tmpPos);
        vArr.setDirection(new THREE.Vector3(0, 1, 0));
        vArr.setLength(Math.max(0.2, ty * forceScale), 0.15, 0.08);

        fArr.visible = tx > 5;
        fArr.position.copy(this.tmpPos);
        fArr.setDirection(new THREE.Vector3(1, 0, 0));
        fArr.setLength(Math.max(0.2, tx * forceScale), 0.15, 0.08);
      } else {
        vArr.visible = false;
        fArr.visible = false;
      }
    });

    // 7. CG & CP Markers (Violet)
    const showCgCp = toggles.cgAndCpMarkers;
    this.cgMarker.visible = showCgCp;
    this.cpMarker.visible = showCgCp;
    this.momentArmLine.visible = showCgCp;
    if (showCgCp) {
      this.cgMarker.position.set(cgOffsetM * 2.5, 0.05, 0).applyQuaternion(aircraftModel.root.quaternion);
      this.cpMarker.position
        .set(physics.cpOffsetM * 2.5, 0.26, 0)
        .applyQuaternion(aircraftModel.root.quaternion);
      const posAttr = this.momentArmLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, this.cgMarker.position.x, this.cgMarker.position.y, this.cgMarker.position.z);
      posAttr.setXYZ(1, this.cpMarker.position.x, this.cpMarker.position.y, this.cpMarker.position.z);
      posAttr.needsUpdate = true;
    }

    // 8. Gyroscopic Torque Ring & Wing Axis
    this.gyroRing.visible =
      toggles.gyroscopicMoments && Math.abs(physics.gyroscopicMomentNm) > 5;
    if (this.gyroRing.visible) {
      this.gyroRing.rotation.z = timeSec * 4.5 * Math.sign(physics.gyroscopicMomentNm);
      const s = 0.7 + Math.min(0.8, Math.abs(physics.gyroscopicMomentNm) / 80);
      this.gyroRing.scale.set(s, s, s);
    }

    this.wingAxisLine.visible =
      toggles.wingAxisAndMoments && physics.configId === 'tilt-wing';

    // 9. Stall Turbulence Aura (Red)
    this.stallAura.visible = toggles.stallAndTurbulence && (physics.isStalled || physics.stallMarginDeg < 2.5);
    if (this.stallAura.visible) {
      const mat = this.stallAura.material as THREE.MeshBasicMaterial;
      const pulse = 0.25 + 0.25 * Math.sin(timeSec * 14);
      mat.opacity = physics.isStalled ? 0.35 + pulse : 0.15;
      this.stallAura.quaternion.copy(aircraftModel.root.quaternion);
    }

    // 10. Airflow Streamlines
    const showFlow = toggles.airflowStreamlines && physics.airspeedMs > 2;
    this.streamlineLines.forEach((sl) => {
      sl.line.visible = showFlow;
      if (!showFlow) return;
      const attr = sl.line.geometry.getAttribute('position') as THREE.BufferAttribute;
      const speedFactor = Math.min(3.5, physics.airspeedMs / 18);
      const stallWave = physics.isStalled ? 0.14 : 0.025;
      for (let k = 0; k < attr.count; k++) {
        const rawX = 2.6 - ((k * 0.42 + timeSec * speedFactor * 3.2 + sl.phase) % 5.4);
        const deflection =
          rawX < 0.3 && rawX > -1.2
            ? -Math.sin((0.3 - rawX) * 2.0) * 0.12 * (physics.cl / 1.2)
            : 0;
        const turb =
          rawX < 0 && physics.isStalled
            ? Math.sin(timeSec * 18 + k + sl.phase) * stallWave
            : 0;
        this.tmpVec.set(rawX, sl.baseOffsetY + deflection + turb, sl.baseOffsetZ);
        this.tmpVec.applyQuaternion(aircraftModel.root.quaternion);
        attr.setXYZ(k, this.tmpVec.x, this.tmpVec.y, this.tmpVec.z);
      }
      attr.needsUpdate = true;
    });

    // 11. Rotor Downwash Rings (propagated along each rotor's actual tilted thrust axis)
    const emitters = aircraftModel.downwashEmitters;
    const showDw = toggles.downwash && physics.downwashIntensity > 0.05 && emitters.length > 0;
    this.downwashRings.forEach((dw, idx) => {
      const mIdx = idx % Math.max(1, emitters.length);
      const emitter = emitters[mIdx];
      const motor = physics.motors[mIdx];
      if (!showDw || !emitter) {
        dw.mesh.visible = false;
        return;
      }
      dw.mesh.visible = true;
      emitter.getWorldPosition(this.tmpPos);
      this.tmpPos.sub(aircraftModel.root.position);
      const tiltRad = motor ? (motor.tiltDeg * Math.PI) / 180 : 0;
      // Slipstream travels opposite thrust axis: (-sin(tilt), -cos(tilt), 0)
      this.tmpVec.set(-Math.sin(tiltRad), -Math.cos(tiltRad), 0).applyQuaternion(aircraftModel.root.quaternion).normalize();
      const cycle = (timeSec * (1.2 + physics.downwashIntensity) + dw.phase + idx * 0.25) % 1;
      const dropDist = cycle * 2.6;
      dw.mesh.position.copy(this.tmpPos).addScaledVector(this.tmpVec, dropDist);
      // Orient ring plane perpendicular to slipstream direction (RingGeometry normal is +Z)
      dw.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.tmpVec);
      const scale = 0.7 + cycle * 1.1;
      dw.mesh.scale.set(scale, scale, scale);
      (dw.mesh.material as THREE.MeshBasicMaterial).opacity =
        (1 - cycle) * 0.45 * physics.downwashIntensity;
    });
  }

  public dispose(): void {
    disposeGroupResources(this.group);
  }
}
