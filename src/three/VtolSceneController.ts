import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { AircraftParameters } from '../types/aircraft';
import { PhysicsOutput } from '../types/physics';
import { CameraPreset, VisualizationToggles } from '../types/simulation';
import { createAircraftModel } from './AircraftFactory';
import { BuiltAircraftModel } from './aircraftModelTypes';
import { EngineeringVisualizers } from './buildVisualizers';
import { FlightEnvironment } from './environment';

const ALT_SCALE = 0.32; // world units per metre of altitude (visual compression)
const DIST_SCALE = 0.3; // world units per metre travelled
const BASE_HEIGHT = 0.52; // root height when wheels touch ground

export class VtolSceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private envMap: THREE.Texture;
  private pmrem: THREE.PMREMGenerator;

  private aircraftModel: BuiltAircraftModel | null = null;
  private visualizers: EngineeringVisualizers;
  private environment: FlightEnvironment;
  private sun: THREE.DirectionalLight;

  private shadowGroundRing: THREE.Mesh;
  private crashMarker: THREE.Mesh;

  private activePreset: CameraPreset = 'chase';
  private contextLostCallback?: (lost: boolean) => void;
  private disposed = false;
  private clockTime = 0;
  private lookOffset = new THREE.Vector3(0, 0.55, 0);
  private activeCgOffsetM = 0.04;

  constructor(container: HTMLElement, onContextChange?: (lost: boolean) => void) {
    this.container = container;
    this.contextLostCallback = onContextChange;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#cdd6df');
    this.scene.fog = new THREE.Fog('#cdd6df', 50, 360);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 2000);
    this.camera.position.set(-5.5, 6.5, 5.5);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    // Image-based lighting for glossy paint & glass reflections
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMap = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.45;

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 1.8;
    this.controls.maxDistance = 60;
    this.controls.maxPolarAngle = Math.PI * 0.495;

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    // ---------- Lighting ----------
    const hemi = new THREE.HemisphereLight('#cfe0fa', '#b8a98f', 0.75);
    this.scene.add(hemi);

    this.sun = new THREE.DirectionalLight('#fff1d6', 2.3);
    this.sun.position.set(30, 45, 20);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 140;
    const d = 14;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    const fill = new THREE.DirectionalLight('#b9d4ff', 0.5);
    fill.position.set(-20, 12, -18);
    this.scene.add(fill);

    // ---------- Environment ----------
    this.environment = new FlightEnvironment();
    this.scene.add(this.environment.group);

    this.shadowGroundRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.02, 48),
      new THREE.MeshBasicMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })
    );
    this.shadowGroundRing.rotation.x = -Math.PI / 2;
    this.shadowGroundRing.position.y = 0.05;
    this.scene.add(this.shadowGroundRing);

    this.crashMarker = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 2.2, 40),
      new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false })
    );
    this.crashMarker.rotation.x = -Math.PI / 2;
    this.crashMarker.position.y = 0.06;
    this.crashMarker.visible = false;
    this.scene.add(this.crashMarker);

    this.visualizers = new EngineeringVisualizers();
    this.scene.add(this.visualizers.group);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLostCallback?.(true);
  };

  private handleContextRestored = () => {
    this.contextLostCallback?.(false);
  };

  public switchAircraft(params: AircraftParameters): void {
    this.activeCgOffsetM = params.cgOffsetM;
    if (this.aircraftModel) {
      this.scene.remove(this.aircraftModel.root);
      this.aircraftModel.dispose();
      this.aircraftModel = null;
    }
    const built = createAircraftModel(params);
    built.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        const mat = mesh.material as THREE.Material;
        const isOverlay = (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial;
        mesh.castShadow = !isOverlay;
        mesh.receiveShadow = !isOverlay;
      }
    });
    built.root.position.set(0, BASE_HEIGHT + 18 * ALT_SCALE, 0);
    this.aircraftModel = built;
    this.scene.add(built.root);
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.activePreset = preset;
    const target = this.aircraftModel ? this.aircraftModel.root.position.clone().add(this.lookOffset) : new THREE.Vector3(0, 6, 0);
    const offsets: Record<CameraPreset, THREE.Vector3> = {
      chase: new THREE.Vector3(-6.4, 0.5, 4.3),
      side: new THREE.Vector3(0.2, 0.3, 7.6),
      top: new THREE.Vector3(-0.3, 8.5, 0.3),
      front: new THREE.Vector3(6.6, 1.2, 1.4),
      closeup: new THREE.Vector3(2.0, 1.3, 2.8),
      orbit: new THREE.Vector3(-5.0, 1.4, 5.8),
    };
    this.camera.position.copy(target).add(offsets[preset]);
    this.controls.target.copy(target);
    this.controls.update();
  }

  public getActivePreset(): CameraPreset {
    return this.activePreset;
  }

  public resize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public renderFrame(
    dt: number,
    physics: PhysicsOutput,
    toggles: VisualizationToggles,
    cgOffsetM?: number
  ): void {
    if (this.disposed || !this.aircraftModel) return;
    if (cgOffsetM !== undefined) this.activeCgOffsetM = cgOffsetM;
    this.clockTime += dt;

    const model = this.aircraftModel;
    const visualAlt = Math.max(BASE_HEIGHT, Math.min(48, BASE_HEIGHT + physics.altitudeM * ALT_SCALE));
    const prevY = model.root.position.y;
    model.root.position.set(0, visualAlt, 0);

    const pitchRad = (physics.pitchDeg * Math.PI) / 180;
    const rollRad = (physics.rollDeg * Math.PI) / 180;
    const yawRad = (-physics.yawDeg * Math.PI) / 180;
    model.root.rotation.set(rollRad, yawRad, pitchRad, 'YXZ');

    // ---------- Transition mechanisms ----------
    if (physics.configId === 'tilt-rotor') {
      if (model.leftNacelleGroup) model.leftNacelleGroup.rotation.z = (-physics.leftNacelleAngleDeg * Math.PI) / 180;
      if (model.rightNacelleGroup) model.rightNacelleGroup.rotation.z = (-physics.rightNacelleAngleDeg * Math.PI) / 180;
    } else if (physics.configId === 'tilt-wing') {
      if (model.wingTiltGroup) model.wingTiltGroup.rotation.z = (-physics.wingAngleDeg * Math.PI) / 180;
      if (model.leftWingPanelTiltGroup && model.rightWingPanelTiltGroup) {
        model.leftWingPanelTiltGroup.rotation.z = (-(physics.leftNacelleAngleDeg - physics.wingAngleDeg) * Math.PI) / 180;
        model.rightWingPanelTiltGroup.rotation.z = (-(physics.rightNacelleAngleDeg - physics.wingAngleDeg) * Math.PI) / 180;
      }
    }

    // ---------- Propellers driven by calculated RPM ----------
    model.propellers.forEach((pRef) => {
      const mState = physics.motors[pRef.motorIndex];
      if (!mState) return;
      const radPerSec = (mState.rpm * 2 * Math.PI) / 60;
      const visualSpin = Math.min(46, radPerSec * 0.14);
      pRef.group.rotation.y += visualSpin * dt * pRef.spinDirection;

      if (pRef.blurDisc) {
        const mat = pRef.blurDisc.material as THREE.MeshBasicMaterial;
        mat.opacity = mState.rpm > 100 ? Math.min(0.22, (mState.rpm / Math.max(1, mState.maxRpm)) * 0.22) : 0;
      }
      if (pRef.ledRing) {
        const mat = pRef.ledRing.material as THREE.MeshBasicMaterial;
        if (mState.healthFactor < 0.35) mat.color.set('#ef4444');
        else if (mState.healthFactor < 0.85) mat.color.set('#f59e0b');
        else if (mState.thrustN < 2) mat.color.set('#475569');
        else mat.color.set(mState.role === 'cruise' ? '#22d3ee' : '#10b981');
      }
    });

    // ---------- Control surfaces ----------
    if (toggles.controlSurfaces) {
      const ca = physics.controlAuthority;
      const ail = (ca.aileronDeflectionDeg * Math.PI) / 180;
      const elev = (ca.elevatorDeflectionDeg * Math.PI) / 180;
      const rud = (ca.rudderDeflectionDeg * Math.PI) / 180;
      const cs = model.controlSurfaces;
      if (cs.leftAileron) cs.leftAileron.rotation.z = ail;
      if (cs.rightAileron) cs.rightAileron.rotation.z = -ail;
      if (cs.elevator) cs.elevator.rotation.z = elev;
      if (cs.rudder) cs.rudder.rotation.y = rud;
      if (cs.rudder2) cs.rudder2.rotation.y = rud;
    }

    // ---------- Nav strobes ----------
    const phase = this.clockTime % 1.3;
    model.navStrobes.forEach((s, i) => {
      const offset = i * 0.18;
      s.visible = phase > offset && phase < offset + 0.08;
    });

    // ---------- Environment & sun ----------
    this.environment.update(physics.forwardDistanceM * DIST_SCALE, this.camera, physics.simTimeSec);
    this.sun.position.set(model.root.position.x + 30, model.root.position.y + 45, 20);
    this.sun.target.position.copy(model.root.position);

    const ringScale = 0.8 + Math.min(2.5, (visualAlt - BASE_HEIGHT) * 0.08);
    this.shadowGroundRing.scale.set(ringScale, ringScale, 1);
    (this.shadowGroundRing.material as THREE.MeshBasicMaterial).opacity =
      physics.altitudeM > 0.3 ? 0.45 : 0.0;

    this.crashMarker.visible = physics.crashed;
    if (physics.crashed) {
      const pulse = 1 + 0.15 * Math.sin(physics.simTimeSec * 12);
      this.crashMarker.scale.set(pulse, pulse, 1);
    }

    this.visualizers.update(physics, model, toggles, physics.simTimeSec, this.activeCgOffsetM);

    // ---------- Camera follow ----------
    const deltaY = model.root.position.y - prevY;
    this.camera.position.y += deltaY;
    this.controls.target.copy(model.root.position).add(this.lookOffset);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.disposed = true;
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    if (this.aircraftModel) this.aircraftModel.dispose();
    this.visualizers.dispose();
    this.environment.dispose();
    this.envMap.dispose();
    this.pmrem.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
