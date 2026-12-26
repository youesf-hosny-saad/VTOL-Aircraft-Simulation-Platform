import { AircraftParameters } from '../types/aircraft';
import { FailureInjectionState, FlightControlInputs, MotorRuntimeState } from '../types/physics';
import { evaluateFixedWingAero, computeDynamicStallSpeedKmh } from './aerodynamicModels';
import { evaluateMotorUnit } from './propulsionPhysics';
import {
  computeControlAuthority,
  integrateAndBuildOutput,
  IntegrationResult,
  SimulationDynamicState,
} from './sharedPhysics';

export function stepLiftCruisePhysics(
  dt: number,
  dyn: SimulationDynamicState,
  params: AircraftParameters,
  inputs: FlightControlInputs,
  failures: FailureInjectionState
): IntegrationResult {
  const next = { ...dyn };
  // Lift+Cruise has zero nacelle/wing tilt
  next.nacelleAngleDeg = 0;
  next.leftNacelleAngleDeg = 0;
  next.rightNacelleAngleDeg = 0;
  next.wingAngleDeg = 90;
  next.wingAngularVelDegS = 0;

  const weightN = params.massKg * params.gravityMs2;
  const stallKmh = computeDynamicStallSpeedKmh(params);

  // Evaluate aerodynamics (include small drag from stopped vertical propellers in forward flight)
  const aero = evaluateFixedWingAero(
    dyn.airspeedMs,
    dyn.verticalVelocityMs,
    inputs.angleOfAttackDeg,
    dyn.pitchDeg,
    params,
    0.045, // stopped lift rotor & boom interference area
    failures.propWingInterferenceLoss
  );

  // Control blending factor beta(v) using dynamic physical stall speed
  const blendRefMs = (stallKmh / 3.6) * 1.08;
  const betaRatio = Math.min(1, Math.max(0, dyn.airspeedMs / Math.max(8, blendRefMs)));
  const beta = betaRatio * betaRatio * (3 - 2 * betaRatio);

  // Determine vertical lift thrust demand & forward pusher cruise thrust demand
  let totalVertDemandN = weightN * inputs.verticalThrottle;
  let cruiseDemandN = params.cruiseMotorMaxThrustN * inputs.cruiseThrottle;

  if (inputs.autoCoordinator) {
    // 1. Forward propulsion regulates target airspeed
    const speedErr = inputs.targetAirspeedMs - dyn.airspeedMs;
    cruiseDemandN = Math.max(
      0,
      Math.min(
        params.cruiseMotorMaxThrustN,
        aero.aerodynamicDragN + speedErr * params.massKg * 0.85
      )
    );
    if (inputs.targetAirspeedMs < 1.5 && dyn.airspeedMs < 2.0) {
      cruiseDemandN = 0;
    }

    // 2. Vertical lift motors carry remaining weight not supported by the wing (W - L)
    const wingSupportRatio = aero.wingLiftN / weightN;
    if (wingSupportRatio >= 0.99 && dyn.airspeedMs * 3.6 > stallKmh * 1.05) {
      // Pure fixed-wing cruise: shut down vertical lift motors
      totalVertDemandN = 0;
    } else {
      const climbAssist = -dyn.verticalVelocityMs * 42;
      totalVertDemandN = Math.max(0, (weightN - aero.wingLiftN) * inputs.verticalThrottle + climbAssist);
    }
  }

  // Control oscillation if injected
  next.oscillationPhaseRad += dt * 10.5;
  const oscActive = failures.oscillationGain > 0.05;
  const oscSignal = oscActive ? Math.sin(next.oscillationPhaseRad) * failures.oscillationGain : 0;
  const rollCmd = inputs.rollInput + oscSignal * 0.45;
  const pitchCmd = inputs.pitchInput + oscSignal * 0.35;

  // Differential vertical motor thrust for hover roll/pitch/yaw (fades smoothly with beta and lift demand)
  const hoverScale = Math.min(1, totalVertDemandN / 60) * (1 - beta);
  const diffRollN = hoverScale * rollCmd * 55;
  const diffPitchN = hoverScale * pitchCmd * 55;
  const diffYawN = hoverScale * inputs.yawInput * 35;

  const liftSpecs = params.motors.filter((m) => m.role === 'vertical');
  const cruiseSpec = params.motors.find((m) => m.role === 'cruise') ?? params.motors[params.motors.length - 1];

  const basePerLift = liftSpecs.length > 0 ? totalVertDemandN / liftSpecs.length : 0;
  const motors: MotorRuntimeState[] = [];

  liftSpecs.forEach((spec, idx) => {
    // Position sign: x > 0 is forward, y > 0 is right
    const fwdSign = spec.positionBody[0] >= 0 ? 1 : -1;
    const rightSign = spec.positionBody[1] >= 0 ? 1 : -1;
    const motorCmd = Math.max(
      0,
      basePerLift - rightSign * diffRollN + fwdSign * diffPitchN + spec.spinDirection * diffYawN
    );

    const m = evaluateMotorUnit(
      spec,
      motorCmd,
      dyn.airspeedMs, // edgewise flow gives realistic translational lift
      0, // fixed 0 deg vertical
      failures.liftMotorHealth[idx] ?? 1,
      failures.powerLimitFactor,
      params,
      dyn.verticalVelocityMs
    );
    motors.push(m);
  });

  const cruiseMotor = evaluateMotorUnit(
    cruiseSpec,
    cruiseDemandN,
    dyn.airspeedMs,
    90, // fixed 90 deg forward
    failures.cruiseMotorHealth,
    failures.powerLimitFactor,
    params,
    dyn.verticalVelocityMs
  );
  motors.push(cruiseMotor);

  const totalVerticalThrustN = motors
    .filter((m) => m.role === 'vertical')
    .reduce((s, m) => s + m.thrustN, 0);
  const totalForwardThrustN = cruiseMotor.thrustN;

  // Compute physical moments from actual motor thrust positions & reaction torque
  let propRollNm = 0;
  let propPitchNm = 0;
  let propYawNm = 0;
  const torqueArmK = 0.14;
  motors.forEach((m, i) => {
    if (m.role !== 'vertical') return;
    const pos = liftSpecs[i].positionBody;
    propRollNm += -pos[1] * m.thrustN;
    propPitchNm += pos[0] * m.thrustN;
    propYawNm += m.spinDirection * m.thrustN * torqueArmK;
  });

  const aeroRollNm = aero.dynamicPressurePa * params.wingAreaM2 * 0.10 * beta * rollCmd;
  const aeroPitchNm = aero.wingPitchingMomentNm + aero.dynamicPressurePa * params.wingAreaM2 * 0.12 * beta * pitchCmd;
  const aeroYawNm = aero.dynamicPressurePa * params.wingAreaM2 * 0.06 * beta * inputs.yawInput;

  const rollMomentNm = propRollNm + aeroRollNm;
  const pitchMomentNm = propPitchNm + aeroPitchNm;
  const yawMomentNm = propYawNm + aeroYawNm;

  const liftTransferPct = Math.min(100, Math.max(0, (aero.wingLiftN / weightN) * 100));
  const transitionProgressPct =
    totalVerticalThrustN < 10 && aero.wingLiftN > weightN * 0.9
      ? 100
      : Math.max(0, Math.min(100, liftTransferPct));

  const controlAuthority = computeControlAuthority(
    dyn.airspeedMs,
    params,
    { ...inputs, rollInput: rollCmd, pitchInput: pitchCmd },
    Math.abs(propRollNm) + Math.abs(propPitchNm),
    0,
    oscActive
  );

  const extraWarnings: string[] = [];
  const failedLiftCount = failures.liftMotorHealth.filter((h) => h < 0.5).length;
  if (failedLiftCount > 0 && totalVerticalThrustN > 5) {
    extraWarnings.push(`LIFT MOTOR LOSS: ${failedLiftCount} vertical rotor(s) degraded`);
  }
  if (failures.cruiseMotorHealth < 0.5) {
    extraWarnings.push('CRUISE PUSHER FAILURE: Forward propulsion lost');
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
    0,
    transitionProgressPct,
    controlAuthority,
    extraWarnings
  );
}
