import { AircraftParameters, FlightMode } from '../types/aircraft';
import {
  ControlAuthorityState,
  FailureInjectionState,
  FlightControlInputs,
  MotorRuntimeState,
  PhysicsOutput,
} from '../types/physics';
import { AeroEvaluation, computeDynamicStallSpeedKmh } from './aerodynamicModels';

export interface SimulationDynamicState {
  simTimeSec: number;
  altitudeM: number;
  forwardDistanceM: number;
  airspeedMs: number;
  verticalVelocityMs: number;
  pitchDeg: number;
  rollDeg: number;
  yawDeg: number;
  pitchRateDegS: number;
  rollRateDegS: number;
  yawRateDegS: number;
  nacelleAngleDeg: number;
  leftNacelleAngleDeg: number;
  rightNacelleAngleDeg: number;
  wingAngleDeg: number;
  wingAngularVelDegS: number;
  batteryUsedWh: number;
  crashed: boolean;
  crashReason: string | null;
  oscillationPhaseRad: number;
  lastLeftThrustN: number;
  lastRightThrustN: number;
}

export function createInitialDynamicState(
  configId: AircraftParameters['configId'],
  initialAltitudeM = 18,
  initialAirspeedMs = 0
): SimulationDynamicState {
  const isCruiseStart = initialAirspeedMs > 30;
  return {
    simTimeSec: 0,
    altitudeM: initialAltitudeM,
    forwardDistanceM: 0,
    airspeedMs: initialAirspeedMs,
    verticalVelocityMs: 0,
    pitchDeg: 0,
    rollDeg: 0,
    yawDeg: 0,
    pitchRateDegS: 0,
    rollRateDegS: 0,
    yawRateDegS: 0,
    nacelleAngleDeg: configId === 'tilt-rotor' ? (isCruiseStart ? 90 : 0) : 0,
    leftNacelleAngleDeg: configId === 'tilt-rotor' ? (isCruiseStart ? 90 : 0) : 0,
    rightNacelleAngleDeg: configId === 'tilt-rotor' ? (isCruiseStart ? 90 : 0) : 0,
    wingAngleDeg: configId === 'tilt-wing' ? (isCruiseStart ? 90 : 0) : 90,
    wingAngularVelDegS: 0,
    batteryUsedWh: 0,
    crashed: false,
    crashReason: null,
    oscillationPhaseRad: 0,
    lastLeftThrustN: 0,
    lastRightThrustN: 0,
  };
}

export function createDefaultFailureState(): FailureInjectionState {
  return {
    activeScenarioId: null,
    liftMotorHealth: [1, 1, 1, 1],
    cruiseMotorHealth: 1,
    leftTiltAngleOffsetDeg: 0,
    rightTiltAngleOffsetDeg: 0,
    wingMechanismLocked: false,
    lockedTiltAngleDeg: null,
    oscillationGain: 0,
    downwashGroundFactor: 1,
    gyroscopicMultiplier: 1,
    propWingInterferenceLoss: 0,
    powerLimitFactor: 1,
  };
}

/**
 * Computes control authority blending factor beta(v) in [0, 1].
 * u = (1 - beta(v)) * u_RPM + beta(v) * u_Aero
 */
export function computeControlAuthority(
  airspeedMs: number,
  params: AircraftParameters,
  inputs: FlightControlInputs,
  differentialThrustNm: number,
  gyroscopicCompensationNm: number,
  oscillationAlert: boolean
): ControlAuthorityState {
  const stallKmh = computeDynamicStallSpeedKmh(params);
  const blendRefMs = (stallKmh / 3.6) * 1.1;
  const ratio = Math.min(1, Math.max(0, airspeedMs / Math.max(8, blendRefMs)));
  // Smooth S-curve blending
  const beta = ratio * ratio * (3 - 2 * ratio);
  const aeroPct = Math.round(beta * 100);
  const propPct = 100 - aeroPct;

  const aileronDeflectionDeg = beta * inputs.rollInput * 18;
  const elevatorDeflectionDeg = beta * inputs.pitchInput * 16;
  const rudderDeflectionDeg = beta * inputs.yawInput * 20;

  return {
    propulsionAuthorityPct: propPct,
    aerodynamicAuthorityPct: aeroPct,
    aileronDeflectionDeg,
    elevatorDeflectionDeg,
    rudderDeflectionDeg,
    differentialThrustNm,
    gyroscopicCompensationNm,
    controlOscillationAlert: oscillationAlert,
  };
}

export function classifyFlightMode(
  dyn: SimulationDynamicState,
  inputs: FlightControlInputs,
  aero: AeroEvaluation,
  transitionProgressPct: number,
  totalVerticalThrustN: number,
  weightN: number
): FlightMode {
  if (dyn.crashed) return 'CRASHED';
  if (aero.isStalled && dyn.airspeedMs > 10) return 'STALL_RECOVERY';

  if (inputs.requestedMode !== 'AUTO') {
    return inputs.requestedMode;
  }

  const speedKmh = dyn.airspeedMs * 3.6;
  if (dyn.altitudeM <= 1.2 && dyn.verticalVelocityMs < -0.2 && speedKmh < 20) {
    return 'LANDING';
  }
  if (speedKmh < 12) {
    if (dyn.verticalVelocityMs > 0.6 || totalVerticalThrustN > weightN * 1.06) {
      return 'VERTICAL_CLIMB';
    }
    if (dyn.verticalVelocityMs < -0.6) {
      return 'VERTICAL_DESCENT';
    }
    return 'HOVER';
  }
  if (transitionProgressPct >= 88 && aero.wingLiftN >= weightN * 0.85) {
    return 'CRUISE';
  }
  if (inputs.targetAirspeedMs < dyn.airspeedMs - 4 && transitionProgressPct < 88) {
    return 'TRANSITION_REV';
  }
  if (speedKmh >= 12 && transitionProgressPct < 25) {
    return 'FORWARD_ACCEL';
  }
  return 'TRANSITION_FWD';
}

export interface IntegrationResult {
  nextDyn: SimulationDynamicState;
  output: PhysicsOutput;
}

export function integrateAndBuildOutput(
  dt: number,
  dyn: SimulationDynamicState,
  params: AircraftParameters,
  inputs: FlightControlInputs,
  failures: FailureInjectionState,
  aero: AeroEvaluation,
  motors: MotorRuntimeState[],
  totalVerticalThrustN: number,
  totalForwardThrustN: number,
  rollMomentNm: number,
  pitchMomentNm: number,
  yawMomentNm: number,
  gyroscopicMomentNm: number,
  transitionProgressPct: number,
  controlAuthority: ControlAuthorityState,
  extraWarnings: string[],
  extraElectricalPowerW = 0
): IntegrationResult {
  const next = { ...dyn };
  const weightN = params.massKg * params.gravityMs2;

  // Downwash ground effect near ground (< 2.5 * rotor diameter)
  const heightRatio = Math.max(0.15, dyn.altitudeM / Math.max(0.8, params.liftPropDiameterM * 2.2));
  const groundEffectBoost =
    heightRatio < 1.0 && failures.downwashGroundFactor <= 1.05
      ? 1 + 0.08 * (1 - heightRatio)
      : 1.0;
  // Downwash turbulence/recirculation penalty when scenario boosts downwashGroundFactor
  const downwashLoss =
    failures.downwashGroundFactor > 1.05 && dyn.altitudeM < 8.0
      ? Math.min(0.28, (failures.downwashGroundFactor - 1.0) * 0.14 * (1 - dyn.altitudeM / 8.0))
      : 0;

  const effectiveVerticalThrustN = totalVerticalThrustN * groundEffectBoost * (1 - downwashLoss);

  // Rotate body-frame propulsion & wing lift into world vertical/horizontal axes via aircraft pitch & roll
  const pitchRad = (dyn.pitchDeg * Math.PI) / 180;
  const rollRad = (dyn.rollDeg * Math.PI) / 180;
  const cosP = Math.cos(pitchRad);
  const sinP = Math.sin(pitchRad);
  const cosR = Math.cos(rollRad);

  const worldPropVertN = effectiveVerticalThrustN * cosP * cosR + totalForwardThrustN * sinP;
  const worldPropFwdN = totalForwardThrustN * cosP - effectiveVerticalThrustN * sinP;
  const worldWingLiftN = aero.wingLiftN * cosR;

  const totalVerticalForceN = worldPropVertN + worldWingLiftN - aero.verticalDownloadN;
  const verticalForceImbalanceN = totalVerticalForceN - weightN;
  const netHorizontalForceN = worldPropFwdN - aero.aerodynamicDragN;

  const verticalAccelMs2 = verticalForceImbalanceN / params.massKg;
  const horizontalAccelMs2 = netHorizontalForceN / params.massKg;

  if (!next.crashed) {
    next.simTimeSec += dt;

    // Translational integration
    next.verticalVelocityMs += verticalAccelMs2 * dt;
    next.verticalVelocityMs = Math.max(-45, Math.min(35, next.verticalVelocityMs));
    next.altitudeM += next.verticalVelocityMs * dt;

    next.airspeedMs += horizontalAccelMs2 * dt;
    const maxMs = (params.maxAirspeedKmh / 3.6) * 1.15;
    next.airspeedMs = Math.max(0, Math.min(maxMs, next.airspeedMs));
    next.forwardDistanceM += next.airspeedMs * dt;

    // Rotational integration with aerodynamic & rate damping
    const rollDamping = -next.rollRateDegS * (1.8 + 0.04 * next.airspeedMs);
    const pitchDamping = -next.pitchRateDegS * (2.2 + 0.05 * next.airspeedMs);
    const yawDamping = -next.yawRateDegS * (1.6 + 0.03 * next.airspeedMs);

    // Natural aerodynamic tail pitch/roll stability + coordinated SAS trim
    const sasGain = inputs.autoCoordinator && !aero.isStalled && failures.oscillationGain < 0.1 ? 1.0 : 0.35;
    const rollRestore = -next.rollDeg * (1.8 + 2.2 * sasGain);
    const pitchRestore = -next.pitchDeg * (2.4 + 3.2 * sasGain);
    // Horizontal tail trims steady wing Cm0 in coordinated non-stalled flight while preserving stall CP upsets
    const trimmedPitchMomentNm =
      inputs.autoCoordinator && !aero.isStalled
        ? pitchMomentNm - aero.wingPitchingMomentNm * 0.92
        : pitchMomentNm;

    const rollAccelDegS2 = ((rollMomentNm + rollRestore + rollDamping) / params.inertiaRoll) * (180 / Math.PI);
    const pitchAccelDegS2 = ((trimmedPitchMomentNm + pitchRestore + pitchDamping) / params.inertiaPitch) * (180 / Math.PI);
    const yawAccelDegS2 = ((yawMomentNm + yawDamping) / params.inertiaYaw) * (180 / Math.PI);

    next.rollRateDegS = Math.max(-180, Math.min(180, next.rollRateDegS + rollAccelDegS2 * dt));
    next.pitchRateDegS = Math.max(-180, Math.min(180, next.pitchRateDegS + pitchAccelDegS2 * dt));
    next.yawRateDegS = Math.max(-120, Math.min(120, next.yawRateDegS + yawAccelDegS2 * dt));

    next.rollDeg += next.rollRateDegS * dt;
    next.pitchDeg += next.pitchRateDegS * dt;
    // True positive modulo wrap into [-180, 180)
    next.yawDeg = ((((next.yawDeg + next.yawRateDegS * dt + 180) % 360) + 360) % 360) - 180;

    // Clamp extreme attitudes unless crashing
    next.rollDeg = Math.max(-85, Math.min(85, next.rollDeg));
    next.pitchDeg = Math.max(-65, Math.min(65, next.pitchDeg));

    // Ground contact & crash detection
    if (next.altitudeM <= 0) {
      const hardImpact =
        next.verticalVelocityMs < -4.2 ||
        Math.abs(next.rollDeg) > 25 ||
        Math.abs(next.pitchDeg) > 28;
      if (hardImpact) {
        next.altitudeM = 0;
        next.crashed = true;
        next.crashReason = aero.isStalled
          ? `Ground impact after aerodynamic stall (${next.verticalVelocityMs.toFixed(1)} m/s sink rate)`
          : Math.abs(next.rollDeg) > 25
            ? `Uncontrolled roll impact (${next.rollDeg.toFixed(0)}° bank)`
            : `Hard vertical impact (${next.verticalVelocityMs.toFixed(1)} m/s sink rate)`;
        next.verticalVelocityMs = 0;
        next.airspeedMs *= 0.25;
      } else {
        next.altitudeM = 0;
        next.verticalVelocityMs = Math.max(0, next.verticalVelocityMs);
        next.rollDeg *= 0.85;
        next.pitchDeg *= 0.85;
      }
    }
  }

  // Power & Battery aggregation
  const totalInducedPowerW = motors.reduce((s, m) => s + m.powerInducedW, 0);
  const totalElectricalPowerW = motors.reduce((s, m) => s + m.powerElectricalW, 0) + extraElectricalPowerW;
  const totalPropulsivePowerW = totalForwardThrustN * next.airspeedMs;
  next.batteryUsedWh += (totalElectricalPowerW * dt) / 3600;
  const totalBatteryWh = params.batteryVoltageV * params.batteryCapacityAh;
  const batteryRemainingPct = Math.max(0, Math.min(100, 100 * (1 - next.batteryUsedWh / Math.max(100, totalBatteryWh))));
  const batteryCurrentA = totalElectricalPowerW / Math.max(50, params.batteryVoltageV);

  const liftMotors = motors.filter((m) => m.role !== 'cruise');
  const cruiseMotors = motors.filter((m) => m.role === 'cruise');
  const avgLiftRpm =
    liftMotors.length > 0
      ? liftMotors.reduce((s, m) => s + m.rpm, 0) / liftMotors.length
      : 0;
  const cruiseRpm =
    cruiseMotors.length > 0
      ? cruiseMotors.reduce((s, m) => s + m.rpm, 0) / cruiseMotors.length
      : 0;
  const activeLiftMotors = liftMotors.filter((m) => m.thrustN > 1);
  const avgDiskLoadingNm2 =
    activeLiftMotors.length > 0
      ? activeLiftMotors.reduce((s, m) => s + m.diskLoadingNm2, 0) / activeLiftMotors.length
      : 0;

  const totalPropulsionThrustN = motors.reduce((s, m) => s + m.thrustN, 0);
  const thrustToWeightRatio = totalVerticalForceN / weightN;
  const liftTransferPct = Math.max(0, Math.min(120, (aero.wingLiftN / weightN) * 100));

  const downwashIntensity =
    liftMotors.length > 0
      ? Math.min(1, effectiveVerticalThrustN / Math.max(100, weightN * 1.1))
      : 0;

  // Stability index [0..100]
  const imbalancePenalty = Math.min(45, (Math.abs(verticalForceImbalanceN) / weightN) * 60);
  const attitudePenalty = Math.min(35, Math.abs(next.rollDeg) * 0.9 + Math.abs(next.pitchDeg) * 0.8);
  const stallPenalty = aero.isStalled ? 40 * aero.stallSeverity + 15 : 0;
  const oscPenalty = controlAuthority.controlOscillationAlert ? 20 : 0;
  const transitionStabilityIndex = Math.max(
    0,
    Math.round(100 - imbalancePenalty - attitudePenalty - stallPenalty - oscPenalty)
  );

  const flightMode = classifyFlightMode(
    next,
    inputs,
    aero,
    transitionProgressPct,
    effectiveVerticalThrustN,
    weightN
  );

  // Warnings
  const warnings = [...extraWarnings];
  if (aero.isStalled) {
    warnings.push(`WING STALL: Effective AoA ${aero.effectiveAoADeg.toFixed(1)}° > ${params.stallAngleDeg.toFixed(1)}°`);
  } else if (aero.stallMarginDeg < 3.0 && next.airspeedMs > 12) {
    warnings.push(`LOW STALL MARGIN: ${aero.stallMarginDeg.toFixed(1)}° remaining`);
  }
  if (verticalForceImbalanceN < -weightN * 0.12 && next.altitudeM > 0.5) {
    warnings.push(`VERTICAL LIFT DEFICIT: ${verticalForceImbalanceN.toFixed(0)} N`);
  }
  if (next.verticalVelocityMs < -3.0 && next.altitudeM < 15) {
    warnings.push(`HIGH SINK RATE: ${next.verticalVelocityMs.toFixed(1)} m/s`);
  }
  if (Math.abs(gyroscopicMomentNm) > 25) {
    warnings.push(`GYROSCOPIC PRECESSION TORQUE: ${gyroscopicMomentNm.toFixed(1)} N·m`);
  }
  if (controlAuthority.controlOscillationAlert) {
    warnings.push('CONTROL AUTHORITY OSCILLATION DETECTED');
  }
  if (next.crashed && next.crashReason) {
    warnings.unshift(`CRASH: ${next.crashReason}`);
  }

  const speedKmh = next.airspeedMs * 3.6;

  return {
    nextDyn: next,
    output: {
      configId: params.configId,
      simTimeSec: next.simTimeSec,
      flightMode,
      altitudeM: next.altitudeM,
      forwardDistanceM: next.forwardDistanceM,
      airspeedMs: next.airspeedMs,
      airspeedKmh: speedKmh,
      verticalVelocityMs: next.verticalVelocityMs,
      horizontalAccelMs2,
      verticalAccelMs2,
      pitchDeg: next.pitchDeg,
      rollDeg: next.rollDeg,
      yawDeg: next.yawDeg,
      pitchRateDegS: next.pitchRateDegS,
      rollRateDegS: next.rollRateDegS,
      yawRateDegS: next.yawRateDegS,
      effectiveAoADeg: aero.effectiveAoADeg,
      nacelleAngleDeg: next.nacelleAngleDeg,
      leftNacelleAngleDeg: next.leftNacelleAngleDeg,
      rightNacelleAngleDeg: next.rightNacelleAngleDeg,
      wingAngleDeg: next.wingAngleDeg,
      wingAngularVelDegS: next.wingAngularVelDegS,
      weightN,
      dynamicPressurePa: aero.dynamicPressurePa,
      cl: aero.cl,
      cd: aero.cd,
      wingLiftN: aero.wingLiftN,
      aerodynamicDragN: aero.aerodynamicDragN,
      liftToDragRatio: aero.liftToDragRatio,
      isStalled: aero.isStalled,
      stallSeverity: aero.stallSeverity,
      stallMarginDeg: aero.stallMarginDeg,
      wingPitchingMomentNm: aero.wingPitchingMomentNm,
      cpOffsetM: aero.cpOffsetM,
      motors,
      totalVerticalThrustN: effectiveVerticalThrustN,
      totalForwardThrustN,
      totalPropulsionThrustN,
      totalVerticalForceN,
      verticalForceImbalanceN,
      netHorizontalForceN,
      requiredHoverThrustN: weightN,
      requiredCruiseThrustN: aero.aerodynamicDragN,
      thrustToWeightRatio,
      rollMomentNm,
      pitchMomentNm,
      yawMomentNm,
      gyroscopicMomentNm,
      avgLiftRpm,
      cruiseRpm,
      totalInducedPowerW,
      totalPropulsivePowerW,
      totalElectricalPowerW,
      avgDiskLoadingNm2,
      batteryCurrentA,
      batteryRemainingPct,
      transitionProgressPct,
      liftTransferPct,
      downwashIntensity,
      transitionStabilityIndex,
      controlAuthority,
      warnings,
      crashed: next.crashed,
      crashReason: next.crashReason,
    },
  };
}
