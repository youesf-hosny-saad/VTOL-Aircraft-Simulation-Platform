import { AircraftParameters } from '../types/aircraft';
import { FailureInjectionState, FlightControlInputs } from '../types/physics';
import { computeDynamicStallSpeedKmh, evaluateFixedWingAero } from './aerodynamicModels';
import { evaluateMotorUnit } from './propulsionPhysics';
import {
  computeControlAuthority,
  integrateAndBuildOutput,
  IntegrationResult,
  SimulationDynamicState,
} from './sharedPhysics';

export function stepTiltRotorPhysics(
  dt: number,
  dyn: SimulationDynamicState,
  params: AircraftParameters,
  inputs: FlightControlInputs,
  failures: FailureInjectionState
): IntegrationResult {
  const next = { ...dyn };
  const weightN = params.massKg * params.gravityMs2;
  const stallKmh = computeDynamicStallSpeedKmh(params);

  // Target nacelle tilt angle (0 = vertical hover, 90 = horizontal cruise)
  let targetTiltDeg = inputs.tiltAngleDeg;
  if (inputs.autoCoordinator) {
    const speedKmh = dyn.airspeedMs * 3.6;
    const targetSpeedKmh = inputs.targetAirspeedMs * 3.6;
    const speedRatio = Math.min(1, Math.max(0, speedKmh / Math.max(15, stallKmh * 1.18)));
    if (targetSpeedKmh < 4 && speedKmh < 4) {
      targetTiltDeg = 0;
    } else if (targetSpeedKmh < speedKmh - 2.5) {
      // Deceleration / reverse transition: tilt back toward vertical as speed drops
      targetTiltDeg = Math.max(0, 75 * Math.pow(speedRatio, 1.25) - 18);
    } else {
      // Follow actual airspeed with small initial forward tilt bias when accelerating out of hover
      const accelBias = speedKmh < targetSpeedKmh - 1.5 ? 14 * (1 - speedRatio) : 0;
      targetTiltDeg = Math.min(90, accelBias + 90 * Math.pow(speedRatio, 1.3));
    }
  }

  if (failures.wingMechanismLocked && failures.lockedTiltAngleDeg !== null) {
    targetTiltDeg = failures.lockedTiltAngleDeg;
  }

  // Slew nacelle angle with rate limit
  const maxStep = params.maxTiltRateDegPerSec * dt;
  const tiltError = targetTiltDeg - dyn.nacelleAngleDeg;
  const actualTiltStep = Math.max(-maxStep, Math.min(maxStep, tiltError));
  next.nacelleAngleDeg = Math.max(0, Math.min(90, dyn.nacelleAngleDeg + actualTiltStep));
  next.leftNacelleAngleDeg = Math.max(0, Math.min(90, next.nacelleAngleDeg + failures.leftTiltAngleOffsetDeg));
  next.rightNacelleAngleDeg = Math.max(0, Math.min(90, next.nacelleAngleDeg + failures.rightTiltAngleOffsetDeg));

  const nacelleRateRadS = (actualTiltStep / Math.max(1e-4, dt)) * (Math.PI / 180);

  // Realistic Tilt-Rotor hover wing download (rotor downwash impinging on the fixed wing at low nacelle angles)
  const cosNacHover = Math.cos((next.nacelleAngleDeg * Math.PI) / 180);
  const prevHoverThrust = dyn.simTimeSec > 0 ? dyn.lastLeftThrustN + dyn.lastRightThrustN : weightN;
  const hoverWingDownloadN =
    prevHoverThrust * 0.065 * cosNacHover * cosNacHover * Math.max(0, 1 - dyn.airspeedMs / 22);

  // Evaluate fixed-wing aerodynamics
  const aero = evaluateFixedWingAero(
    dyn.airspeedMs,
    dyn.verticalVelocityMs,
    inputs.angleOfAttackDeg,
    dyn.pitchDeg,
    params,
    0,
    failures.propWingInterferenceLoss,
    hoverWingDownloadN
  );

  // Collective thrust demand
  let collectiveThrustDemand = weightN * inputs.verticalThrottle;
  if (inputs.autoCoordinator) {
    const speedError = inputs.targetAirspeedMs - dyn.airspeedMs;
    const desiredVertNeeded = Math.max(
      0,
      weightN + aero.verticalDownloadN - aero.wingLiftN - dyn.verticalVelocityMs * 38
    );
    const cosAvg = Math.cos((next.nacelleAngleDeg * Math.PI) / 180);
    const sinAvg = Math.sin((next.nacelleAngleDeg * Math.PI) / 180);

    // Clamp divisor smoothly to avoid 1/cos(80°) thrust explosion during small descents
    const vertReqT = desiredVertNeeded / Math.max(0.25, cosAvg);
    const dragPlusAccel = aero.aerodynamicDragN + speedError * params.massKg * 0.65;
    const forwardReqT = sinAvg > 0.08 ? Math.max(0, dragPlusAccel / sinAvg) : 0;

    // Smoothly blend vertical-hold to cruise forward-thrust over 74°..88° (no hard jump at 82°)
    const tBlend = Math.min(1, Math.max(0, (next.nacelleAngleDeg - 74) / 14));
    const cruiseBlend = tBlend * tBlend * (3 - 2 * tBlend);
    const mixedT = Math.max(vertReqT * inputs.verticalThrottle, forwardReqT);
    collectiveThrustDemand = mixedT * (1 - cruiseBlend) + forwardReqT * cruiseBlend;
  }

  // Control oscillation injection if active
  next.oscillationPhaseRad += dt * 11.5;
  const oscActive = failures.oscillationGain > 0.05;
  const oscSignal = oscActive ? Math.sin(next.oscillationPhaseRad) * failures.oscillationGain : 0;

  // Differential roll via rotor RPM in hover (1 - beta) + aerodynamic ailerons in cruise (beta)
  const blendRefMs = (stallKmh / 3.6) * 1.1;
  const betaRatio = Math.min(1, Math.max(0, dyn.airspeedMs / Math.max(8, blendRefMs)));
  const beta = betaRatio * betaRatio * (3 - 2 * betaRatio);

  const rollCmd = inputs.rollInput + oscSignal * 0.55;
  const pitchCmd = inputs.pitchInput + oscSignal * 0.35;
  const diffRollN = (1 - beta) * rollCmd * 140;

  const perMotorBase = collectiveThrustDemand * 0.5;
  const leftSpec = params.motors[0];
  const rightSpec = params.motors[1];

  const leftMotor = evaluateMotorUnit(
    leftSpec,
    perMotorBase + diffRollN,
    dyn.airspeedMs,
    next.leftNacelleAngleDeg,
    failures.liftMotorHealth[0] ?? 1,
    failures.powerLimitFactor,
    params,
    dyn.verticalVelocityMs
  );
  const rightMotor = evaluateMotorUnit(
    rightSpec,
    perMotorBase - diffRollN,
    dyn.airspeedMs,
    next.rightNacelleAngleDeg,
    failures.liftMotorHealth[1] ?? 1,
    failures.powerLimitFactor,
    params,
    dyn.verticalVelocityMs
  );

  next.lastLeftThrustN = leftMotor.thrustN;
  next.lastRightThrustN = rightMotor.thrustN;

  // Decompose forces: Ty = T * cos(theta), Tx = T * sin(theta)
  const leftRad = (next.leftNacelleAngleDeg * Math.PI) / 180;
  const rightRad = (next.rightNacelleAngleDeg * Math.PI) / 180;

  const leftTy = leftMotor.thrustN * Math.cos(leftRad);
  const leftTx = leftMotor.thrustN * Math.sin(leftRad);
  const rightTy = rightMotor.thrustN * Math.cos(rightRad);
  const rightTx = rightMotor.thrustN * Math.sin(rightRad);

  const totalVerticalThrustN = leftTy + rightTy;
  const totalForwardThrustN = leftTx + rightTx;

  // True gyroscopic precession: tau = omega_tilt x L_rotor
  // Rotor angular momentum L_i = s_i * I_r * Omega_i * (sin(theta_i), 0, cos(theta_i))
  // Tilt about Y axis (0, dtheta/dt, 0) yields:
  //   Roll torque (X):  +s_i * I_r * Omega_i * dtheta/dt * cos(theta_i)   [dominant in hover]
  //   Yaw torque  (Z):  -s_i * I_r * Omega_i * dtheta/dt * sin(theta_i)   [dominant in cruise]
  const omegaLeft = (leftMotor.rpm * 2 * Math.PI) / 60;
  const omegaRight = (rightMotor.rpm * 2 * Math.PI) / 60;
  const tiltRateLeft = nacelleRateRadS;
  const tiltRateRight =
    failures.gyroscopicMultiplier > 1.2 ? nacelleRateRadS * 0.55 : nacelleRateRadS;

  const gScale = failures.gyroscopicMultiplier;
  const gyroRollNm =
    gScale *
    params.rotorInertiaKgM2 *
    (leftSpec.spinDirection * omegaLeft * tiltRateLeft * Math.cos(leftRad) +
      rightSpec.spinDirection * omegaRight * tiltRateRight * Math.cos(rightRad));
  const gyroYawNm =
    gScale *
    params.rotorInertiaKgM2 *
    (-leftSpec.spinDirection * omegaLeft * tiltRateLeft * Math.sin(leftRad) -
      rightSpec.spinDirection * omegaRight * tiltRateRight * Math.sin(rightRad));
  const gyroscopicMomentNm = Math.hypot(gyroRollNm, gyroYawNm) * (gyroRollNm + gyroYawNm >= 0 ? 1 : -1);

  // Moments: Roll from differential vertical thrust + gyroscopic roll precession + ailerons
  const armY = Math.abs(leftSpec.positionBody[1]);
  const thrustRollNm = (leftTy - rightTy) * armY;
  const aeroRollNm = aero.dynamicPressurePa * params.wingAreaM2 * 0.09 * beta * rollCmd;
  const rollMomentNm = thrustRollNm + aeroRollNm + gyroRollNm;

  const aeroPitchNm = aero.wingPitchingMomentNm + aero.dynamicPressurePa * params.wingAreaM2 * 0.11 * beta * pitchCmd;
  const cyclicHoverPitchNm = (1 - beta) * pitchCmd * 65;
  const pitchMomentNm = aeroPitchNm + cyclicHoverPitchNm;

  // Yaw from differential forward thrust + gyroscopic yaw precession + rudder
  const thrustYawNm = (leftTx - rightTx) * armY;
  const aeroYawNm = aero.dynamicPressurePa * params.wingAreaM2 * 0.06 * beta * inputs.yawInput;
  const yawMomentNm = thrustYawNm + aeroYawNm + gyroYawNm;

  const transitionProgressPct = Math.max(0, Math.min(100, (next.nacelleAngleDeg / 90) * 100));

  const controlAuthority = computeControlAuthority(
    dyn.airspeedMs,
    params,
    { ...inputs, rollInput: rollCmd, pitchInput: pitchCmd },
    thrustRollNm,
    gyroscopicMomentNm,
    oscActive
  );

  const extraWarnings: string[] = [];
  if (Math.abs(next.leftNacelleAngleDeg - next.rightNacelleAngleDeg) > 4) {
    extraWarnings.push(
      `ASYMMETRIC NACELLE TILT: L ${next.leftNacelleAngleDeg.toFixed(0)}° vs R ${next.rightNacelleAngleDeg.toFixed(0)}°`
    );
  }
  if (next.nacelleAngleDeg > 60 && dyn.airspeedMs * 3.6 < stallKmh * 0.85) {
    extraWarnings.push('EARLY NACELLE TILT: Insufficient airspeed for wing-borne flight');
  }

  return integrateAndBuildOutput(
    dt,
    next,
    params,
    inputs,
    failures,
    aero,
    [leftMotor, rightMotor],
    totalVerticalThrustN,
    totalForwardThrustN,
    rollMomentNm,
    pitchMomentNm,
    yawMomentNm,
    gyroscopicMomentNm,
    transitionProgressPct,
    controlAuthority,
    extraWarnings
  );
}
