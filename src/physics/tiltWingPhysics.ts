import { AircraftParameters } from '../types/aircraft';
import { FailureInjectionState, FlightControlInputs, MotorRuntimeState } from '../types/physics';
import {
  AeroEvaluation,
  computeDynamicStallSpeedKmh,
  evaluateTiltWingAero,
} from './aerodynamicModels';
import { computeDiskArea, evaluateMotorUnit } from './propulsionPhysics';
import {
  computeControlAuthority,
  integrateAndBuildOutput,
  IntegrationResult,
  SimulationDynamicState,
} from './sharedPhysics';

export function stepTiltWingPhysics(
  dt: number,
  dyn: SimulationDynamicState,
  params: AircraftParameters,
  inputs: FlightControlInputs,
  failures: FailureInjectionState
): IntegrationResult {
  const next = { ...dyn };
  const weightN = params.massKg * params.gravityMs2;
  const stallKmh = computeDynamicStallSpeedKmh(params);

  // Tilt-Wing rotates the ENTIRE wing assembly (0 = vertical hover, 90 = horizontal cruise)
  let targetWingDeg = inputs.tiltAngleDeg;
  if (inputs.autoCoordinator) {
    const speedKmh = dyn.airspeedMs * 3.6;
    const targetKmh = inputs.targetAirspeedMs * 3.6;
    const ratio = Math.min(1, Math.max(0, speedKmh / Math.max(12, stallKmh * 1.12)));
    if (targetKmh < 4 && speedKmh < 4) {
      targetWingDeg = 0;
    } else if (targetKmh < speedKmh - 2.5) {
      targetWingDeg = Math.max(0, 72 * Math.pow(ratio, 1.2) - 18);
    } else {
      const accelBias = speedKmh < targetKmh - 1.5 ? 12 * (1 - ratio) : 0;
      targetWingDeg = Math.min(90, accelBias + 90 * Math.pow(ratio, 1.25));
    }
  }

  if (failures.wingMechanismLocked) {
    targetWingDeg = failures.lockedTiltAngleDeg ?? dyn.wingAngleDeg;
  }

  const maxStep = params.maxTiltRateDegPerSec * dt;
  const wingErr = targetWingDeg - dyn.wingAngleDeg;
  const actualStep = Math.max(-maxStep, Math.min(maxStep, wingErr));
  next.wingAngleDeg = Math.max(0, Math.min(90, dyn.wingAngleDeg + actualStep));
  next.wingAngularVelDegS = actualStep / Math.max(1e-4, dt);

  // For Tilt-Wing, nacelleAngleDeg mirrors wingAngleDeg visually & mechanically (no independent nacelle tilt)
  next.nacelleAngleDeg = next.wingAngleDeg;
  next.leftNacelleAngleDeg = Math.max(0, Math.min(90, next.wingAngleDeg + failures.leftTiltAngleOffsetDeg));
  next.rightNacelleAngleDeg = Math.max(0, Math.min(90, next.wingAngleDeg + failures.rightTiltAngleOffsetDeg));

  const wingRad = (next.wingAngleDeg * Math.PI) / 180;
  const cosWing = Math.cos(wingRad);
  const sinWing = Math.sin(wingRad);
  const wingRateRadS = next.wingAngularVelDegS * (Math.PI / 180);

  const propSpecs = params.motors;
  const totalDiskArea = propSpecs.reduce((s, m) => s + computeDiskArea(m.propDiameter), 0);

  // Use ACTUAL previous-step per-panel motor thrust to drive blown-wing slipstream
  // (so failed/throttled motors genuinely lose blown-wing lift on that wing panel)
  const halfInitThrust = weightN * inputs.verticalThrottle * 0.5;
  const leftSlipThrustN = dyn.simTimeSec > 0 ? dyn.lastLeftThrustN : halfInitThrust;
  const rightSlipThrustN = dyn.simTimeSec > 0 ? dyn.lastRightThrustN : halfInitThrust;

  const halfWingParams: AircraftParameters = { ...params, wingAreaM2: params.wingAreaM2 * 0.5 };
  const leftAero = evaluateTiltWingAero(
    dyn.airspeedMs,
    dyn.verticalVelocityMs,
    inputs.angleOfAttackDeg,
    dyn.pitchDeg,
    next.leftNacelleAngleDeg,
    leftSlipThrustN,
    totalDiskArea * 0.5,
    halfWingParams,
    failures.propWingInterferenceLoss
  );
  const rightAero = evaluateTiltWingAero(
    dyn.airspeedMs,
    dyn.verticalVelocityMs,
    inputs.angleOfAttackDeg,
    dyn.pitchDeg,
    next.rightNacelleAngleDeg,
    rightSlipThrustN,
    totalDiskArea * 0.5,
    halfWingParams,
    failures.propWingInterferenceLoss
  );

  const aero: AeroEvaluation = {
    dynamicPressurePa: leftAero.dynamicPressurePa,
    effectiveAoADeg: (leftAero.effectiveAoADeg + rightAero.effectiveAoADeg) * 0.5,
    cl: (leftAero.cl + rightAero.cl) * 0.5,
    cd: (leftAero.cd + rightAero.cd) * 0.5,
    wingLiftN: leftAero.wingLiftN + rightAero.wingLiftN,
    aerodynamicDragN: leftAero.aerodynamicDragN + rightAero.aerodynamicDragN,
    verticalDownloadN: leftAero.verticalDownloadN + rightAero.verticalDownloadN,
    liftToDragRatio:
      leftAero.aerodynamicDragN + rightAero.aerodynamicDragN > 0.5
        ? (leftAero.wingLiftN + rightAero.wingLiftN) /
          (leftAero.aerodynamicDragN + rightAero.aerodynamicDragN)
        : 0,
    isStalled: leftAero.isStalled || rightAero.isStalled,
    stallSeverity: Math.max(leftAero.stallSeverity, rightAero.stallSeverity),
    stallMarginDeg: Math.min(leftAero.stallMarginDeg, rightAero.stallMarginDeg),
    wingPitchingMomentNm: leftAero.wingPitchingMomentNm + rightAero.wingPitchingMomentNm,
    cpOffsetM: (leftAero.cpOffsetM + rightAero.cpOffsetM) * 0.5,
  };

  // Differential aerodynamic roll/yaw from unequal wing rotation or asymmetric blown-wing slipstream
  const panelArmY = params.wingspanM * 0.25;
  const asymWingRollNm = (leftAero.wingLiftN - rightAero.wingLiftN) * panelArmY;
  const asymWingYawNm = (rightAero.aerodynamicDragN - leftAero.aerodynamicDragN) * panelArmY;

  // Determine collective thrust demand along the tilted wing propulsion axis
  let collectiveDemandN = weightN * inputs.verticalThrottle;
  if (inputs.autoCoordinator) {
    const speedErr = inputs.targetAirspeedMs - dyn.airspeedMs;
    const desiredVertNeeded = Math.max(
      0,
      weightN + aero.verticalDownloadN - aero.wingLiftN - dyn.verticalVelocityMs * 38
    );
    const vertReqT = desiredVertNeeded / Math.max(0.25, cosWing);
    const dragPlusAccel = aero.aerodynamicDragN + speedErr * params.massKg * 0.7;
    const fwdReqT = sinWing > 0.08 ? Math.max(0, dragPlusAccel / sinWing) : 0;

    // Smooth blend over 74°..88° (no hard switch at 82°)
    const tBlend = Math.min(1, Math.max(0, (next.wingAngleDeg - 74) / 14));
    const cruiseBlend = tBlend * tBlend * (3 - 2 * tBlend);
    const mixedT = Math.max(vertReqT * inputs.verticalThrottle, fwdReqT);
    collectiveDemandN = mixedT * (1 - cruiseBlend) + fwdReqT * cruiseBlend;
  }

  // Control oscillation injection
  next.oscillationPhaseRad += dt * 10.8;
  const oscActive = failures.oscillationGain > 0.05;
  const oscSignal = oscActive ? Math.sin(next.oscillationPhaseRad) * failures.oscillationGain : 0;

  const blendRefMs = (stallKmh / 3.6) * 1.05;
  const betaRatio = Math.min(1, Math.max(0, dyn.airspeedMs / Math.max(8, blendRefMs)));
  const beta = betaRatio * betaRatio * (3 - 2 * betaRatio);

  const rollCmd = inputs.rollInput + oscSignal * 0.45;
  const pitchCmd = inputs.pitchInput + oscSignal * 0.35;

  const basePerProp = propSpecs.length > 0 ? collectiveDemandN / propSpecs.length : 0;
  const motors: MotorRuntimeState[] = [];

  propSpecs.forEach((spec, idx) => {
    const isLeft = spec.positionBody[1] < 0;
    const localWingTilt = isLeft ? next.leftNacelleAngleDeg : next.rightNacelleAngleDeg;
    const yArmNorm = -spec.positionBody[1] / 2.2;
    const diffRoll = (1 - beta) * rollCmd * 75 * yArmNorm;

    const m = evaluateMotorUnit(
      spec,
      Math.max(0, basePerProp + diffRoll),
      dyn.airspeedMs,
      localWingTilt,
      failures.liftMotorHealth[idx] ?? 1,
      failures.powerLimitFactor,
      params,
      dyn.verticalVelocityMs
    );
    motors.push(m);
  });

  // Decompose each wing-mounted propeller thrust by wing orientation & sum per-panel thrust for next step
  let totalVerticalThrustN = 0;
  let totalForwardThrustN = 0;
  let propRollNm = 0;
  let propYawNm = 0;
  let leftPanelThrustN = 0;
  let rightPanelThrustN = 0;
  let gyroRollNm = 0;
  let gyroYawNm = 0;

  motors.forEach((m, idx) => {
    const spec = propSpecs[idx];
    const isLeft = spec.positionBody[1] < 0;
    const localTiltRad = ((isLeft ? next.leftNacelleAngleDeg : next.rightNacelleAngleDeg) * Math.PI) / 180;
    const tv = m.thrustN * Math.cos(localTiltRad);
    const tf = m.thrustN * Math.sin(localTiltRad);
    totalVerticalThrustN += tv;
    totalForwardThrustN += tf;
    if (isLeft) leftPanelThrustN += m.thrustN;
    else rightPanelThrustN += m.thrustN;

    propRollNm += -spec.positionBody[1] * tv;
    propYawNm += -spec.positionBody[1] * tf * 0.5;

    // True gyroscopic precession per propeller: tau = omega_tilt x L_rotor
    const omega = (m.rpm * 2 * Math.PI) / 60;
    const localRate =
      failures.gyroscopicMultiplier > 1.2 && !isLeft ? wingRateRadS * 0.6 : wingRateRadS;
    gyroRollNm +=
      failures.gyroscopicMultiplier *
      spec.spinDirection *
      params.rotorInertiaKgM2 *
      omega *
      localRate *
      Math.cos(localTiltRad);
    gyroYawNm +=
      failures.gyroscopicMultiplier *
      -spec.spinDirection *
      params.rotorInertiaKgM2 *
      omega *
      localRate *
      Math.sin(localTiltRad);
  });

  next.lastLeftThrustN = leftPanelThrustN;
  next.lastRightThrustN = rightPanelThrustN;

  const gyroscopicMomentNm = Math.hypot(gyroRollNm, gyroYawNm) * (gyroRollNm + gyroYawNm >= 0 ? 1 : -1);

  // Wing-rotation inertial reaction & aerodynamic moment (true pitch-axis reaction)
  const wingTransitionMomentNm = -wingRateRadS * 28;
  const aeroRollNm = aero.dynamicPressurePa * params.wingAreaM2 * 0.11 * beta * rollCmd;
  const aeroPitchNm =
    aero.wingPitchingMomentNm +
    aero.dynamicPressurePa * params.wingAreaM2 * 0.12 * beta * pitchCmd +
    wingTransitionMomentNm;

  // Tail pitch-control fan (matches ducted tail fan on 3D model) + realistic electrical power draw
  const hoverPitchTailThrustNm = (1 - beta) * pitchCmd * 68;
  const tailFanThrustEstN = Math.abs(hoverPitchTailThrustNm) / 2.35;
  const tailFanPowerW =
    tailFanThrustEstN > 0.2 ? Math.pow(tailFanThrustEstN, 1.5) / Math.sqrt(2 * params.airDensityKgM3 * 0.12) / 0.85 : 0;

  const rollMomentNm = propRollNm + aeroRollNm + asymWingRollNm + gyroRollNm;
  const pitchMomentNm = aeroPitchNm + hoverPitchTailThrustNm;
  const yawMomentNm =
    propYawNm + asymWingYawNm + aero.dynamicPressurePa * params.wingAreaM2 * 0.06 * beta * inputs.yawInput + gyroYawNm;

  const transitionProgressPct = Math.max(0, Math.min(100, (next.wingAngleDeg / 90) * 100));

  const controlAuthority = computeControlAuthority(
    dyn.airspeedMs,
    params,
    { ...inputs, rollInput: rollCmd, pitchInput: pitchCmd },
    Math.abs(propRollNm),
    gyroscopicMomentNm,
    oscActive
  );

  const extraWarnings: string[] = [];
  if (failures.wingMechanismLocked) {
    extraWarnings.push(`WING PIVOT LOCKED AT ${next.wingAngleDeg.toFixed(0)}°`);
  }
  if (Math.abs(next.leftNacelleAngleDeg - next.rightNacelleAngleDeg) > 4) {
    extraWarnings.push('ASYMMETRIC WING PANEL TWIST / ROTATION');
  }
  if (Math.abs(next.wingAngularVelDegS) > params.maxTiltRateDegPerSec * 0.92 && dyn.airspeedMs * 3.6 < 45) {
    extraWarnings.push('HIGH WING ROTATION RATE — MONITOR PITCH TRIM');
  }

  return integrateAndBuildOutput(
    dt,
    next,
    params,
    inputs,
    failures,
    aero,
    motors,
    totalVerticalThrustN,
    totalForwardThrustN,
    rollMomentNm,
    pitchMomentNm,
    yawMomentNm,
    gyroscopicMomentNm,
    transitionProgressPct,
    controlAuthority,
    extraWarnings,
    tailFanPowerW
  );
}
