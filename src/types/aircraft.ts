export type AircraftConfigId = 'lift-cruise' | 'quadplane' | 'tilt-rotor' | 'tilt-wing';

export type ParameterSource = 'reference' | 'user-defined' | 'assumed' | 'estimated';

export type FlightMode =
  | 'HOVER'
  | 'VERTICAL_CLIMB'
  | 'FORWARD_ACCEL'
  | 'TRANSITION_FWD'
  | 'CRUISE'
  | 'TRANSITION_REV'
  | 'VERTICAL_DESCENT'
  | 'LANDING'
  | 'STALL_RECOVERY'
  | 'CRASHED';

export interface MotorSpec {
  id: string;
  label: string;
  role: 'vertical' | 'cruise' | 'tilt';
  positionBody: [number, number, number]; // [x_fwd, y_right, z_up] in meters relative to CG
  spinDirection: 1 | -1; // +1 CW, -1 CCW
  propDiameter: number; // m
  maxThrustN: number;
  maxRpm: number;
  efficiency: number;
}

export interface AircraftParameters {
  configId: AircraftConfigId;
  name: string;
  shortName: string;
  tagline: string;

  // Mass & Geometry
  massKg: number;
  wingAreaM2: number;
  wingspanM: number;
  macM: number; // Mean Aerodynamic Chord
  cgOffsetM: number; // longitudinal CG offset from wing AC (+ fwd, - aft)
  inertiaRoll: number; // Ixx kg*m^2
  inertiaPitch: number; // Iyy kg*m^2
  inertiaYaw: number; // Izz kg*m^2

  // Environment & Reference Envelope
  airDensityKgM3: number;
  gravityMs2: number;
  cruiseSpeedKmh: number;
  maxAirspeedKmh: number;
  referenceStallSpeedKmh: number;
  stallAngleDeg: number;
  stallCorridorKmh: [number, number];

  // Aerodynamics
  cl0: number;
  clAlphaPerRad: number;
  clMax: number;
  cd0: number;
  oswaldEfficiency: number;
  cpOffsetBaseM: number; // Center of pressure offset from CG

  // Propulsion Architecture
  liftMotorCount: number;
  cruiseMotorCount: number;
  liftPropDiameterM: number;
  cruisePropDiameterM: number;
  liftMotorMaxThrustN: number;
  cruiseMotorMaxThrustN: number;
  liftMotorMaxRpm: number;
  cruiseMotorMaxRpm: number;
  motorEfficiency: number;
  propulsiveEfficiency: number;
  batteryVoltageV: number;
  batteryCapacityAh: number;

  // Tilt / Mechanical Specifics
  supportsNacelleTilt: boolean;
  supportsWingTilt: boolean;
  maxTiltRateDegPerSec: number;
  rotorInertiaKgM2: number; // For gyroscopic precession

  // Motor layout
  motors: MotorSpec[];
}

export interface ParameterMeta {
  key: keyof AircraftParameters;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  source: ParameterSource;
  configs?: AircraftConfigId[]; // if undefined, shown for all
  description: string;
}
