import { AircraftConfigId, FlightMode } from './aircraft';

export interface FlightControlInputs {
  targetAirspeedMs: number;
  angleOfAttackDeg: number;
  verticalThrottle: number; // 0..1.5 (1.0 = nominal hover balance)
  cruiseThrottle: number; // 0..1.0
  tiltAngleDeg: number; // 0 = vertical thrust, 90 = forward cruise thrust
  rollInput: number; // -1..1
  pitchInput: number; // -1..1
  yawInput: number; // -1..1
  autoCoordinator: boolean; // coordinated transition & hover hold
  requestedMode: FlightMode | 'AUTO';
}

export interface MotorRuntimeState {
  id: string;
  label: string;
  role: 'vertical' | 'cruise' | 'tilt';
  thrustN: number;
  maxThrustN: number;
  rpm: number;
  maxRpm: number;
  powerInducedW: number;
  powerElectricalW: number;
  diskLoadingNm2: number;
  tiltDeg: number; // 0 = up, 90 = forward
  healthFactor: number; // 0..1 (1 = nominal, 0 = failed)
  spinDirection: 1 | -1;
}

export interface ControlAuthorityState {
  propulsionAuthorityPct: number; // 0..100 (1 - beta(v))
  aerodynamicAuthorityPct: number; // 0..100 beta(v)
  aileronDeflectionDeg: number;
  elevatorDeflectionDeg: number;
  rudderDeflectionDeg: number;
  differentialThrustNm: number;
  gyroscopicCompensationNm: number;
  controlOscillationAlert: boolean;
}

export interface FailureInjectionState {
  activeScenarioId: string | null;
  liftMotorHealth: number[]; // per lift/tilt motor 0..1
  cruiseMotorHealth: number; // 0..1
  leftTiltAngleOffsetDeg: number;
  rightTiltAngleOffsetDeg: number;
  wingMechanismLocked: boolean;
  lockedTiltAngleDeg: number | null;
  oscillationGain: number; // 0 = normal, >1 = oscillatory instability
  downwashGroundFactor: number; // extra downwash loss multiplier
  gyroscopicMultiplier: number; // 1 = normal, >1 = exaggerated precession demo
  propWingInterferenceLoss: number; // 0..0.5 stall/lift penalty
  powerLimitFactor: number; // 0..1 (1 = 100% power available)
}

export interface PhysicsOutput {
  configId: AircraftConfigId;
  simTimeSec: number;
  flightMode: FlightMode;

  // Kinematics & Position
  altitudeM: number;
  forwardDistanceM: number;
  airspeedMs: number;
  airspeedKmh: number;
  verticalVelocityMs: number;
  horizontalAccelMs2: number;
  verticalAccelMs2: number;

  // Attitude & Rates
  pitchDeg: number;
  rollDeg: number;
  yawDeg: number;
  pitchRateDegS: number;
  rollRateDegS: number;
  yawRateDegS: number;
  effectiveAoADeg: number;

  // Mechanical Angles
  nacelleAngleDeg: number; // Tilt-Rotor: 0 = vertical, 90 = horizontal
  leftNacelleAngleDeg: number;
  rightNacelleAngleDeg: number;
  wingAngleDeg: number; // Tilt-Wing: 0 = vertical, 90 = horizontal
  wingAngularVelDegS: number;

  // Weight & Environment
  weightN: number;
  dynamicPressurePa: number;

  // Aerodynamics
  cl: number;
  cd: number;
  wingLiftN: number;
  aerodynamicDragN: number;
  liftToDragRatio: number;
  isStalled: boolean;
  stallSeverity: number; // 0..1
  stallMarginDeg: number;
  wingPitchingMomentNm: number;
  cpOffsetM: number;

  // Propulsion & Forces
  motors: MotorRuntimeState[];
  totalVerticalThrustN: number;
  totalForwardThrustN: number;
  totalPropulsionThrustN: number;
  totalVerticalForceN: number; // T_vert + L
  verticalForceImbalanceN: number; // T_vert + L - W
  netHorizontalForceN: number; // T_fwd - D
  requiredHoverThrustN: number;
  requiredCruiseThrustN: number;
  thrustToWeightRatio: number;

  // Moments
  rollMomentNm: number;
  pitchMomentNm: number;
  yawMomentNm: number;
  gyroscopicMomentNm: number;

  // Power & Disk Loading
  avgLiftRpm: number;
  cruiseRpm: number;
  totalInducedPowerW: number;
  totalPropulsivePowerW: number;
  totalElectricalPowerW: number;
  avgDiskLoadingNm2: number;
  batteryCurrentA: number;
  batteryRemainingPct: number;

  // Transition & Stability
  transitionProgressPct: number; // 0 (pure hover) -> 100 (wing-borne cruise)
  liftTransferPct: number; // WingLift / Weight * 100 (clamped)
  downwashIntensity: number; // 0..1
  transitionStabilityIndex: number; // 0..100
  controlAuthority: ControlAuthorityState;

  // Status & Diagnostics
  warnings: string[];
  crashed: boolean;
  crashReason: string | null;
}
