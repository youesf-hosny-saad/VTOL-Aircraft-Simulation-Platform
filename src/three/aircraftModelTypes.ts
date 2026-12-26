import * as THREE from 'three';

export interface AnimatedPropellerRef {
  motorIndex: number;
  group: THREE.Group;
  blurDisc: THREE.Mesh | null;
  ledRing: THREE.Mesh | null;
  spinDirection: 1 | -1;
}

export interface ControlSurfaceRefs {
  leftAileron?: THREE.Object3D;
  rightAileron?: THREE.Object3D;
  elevator?: THREE.Object3D;
  rudder?: THREE.Object3D;
  rudder2?: THREE.Object3D;
}

export interface BuiltAircraftModel {
  root: THREE.Group;
  propellers: AnimatedPropellerRef[];
  // Tilt-Rotor nacelles
  leftNacelleGroup?: THREE.Group;
  rightNacelleGroup?: THREE.Group;
  // Tilt-Wing full rotating wing assembly
  wingTiltGroup?: THREE.Group;
  leftWingPanelTiltGroup?: THREE.Group;
  rightWingPanelTiltGroup?: THREE.Group;
  controlSurfaces: ControlSurfaceRefs;
  motorWorldOrigins: THREE.Object3D[]; // 3D anchor nodes for thrust vector arrows
  downwashEmitters: THREE.Object3D[];
  wingRootMarker: THREE.Object3D;
  navStrobes: THREE.Object3D[];
  dispose: () => void;
}

export function disposeGroupResources(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const isSprite = (obj as THREE.Sprite).isSprite === true;
    const mesh = obj as THREE.Mesh;
    // Sprites share a module-level geometry inside three.js — never dispose it
    if (mesh.geometry && !isSprite) {
      geometries.add(mesh.geometry);
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        materials.add(m);
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) textures.add(std.map);
      });
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
}
