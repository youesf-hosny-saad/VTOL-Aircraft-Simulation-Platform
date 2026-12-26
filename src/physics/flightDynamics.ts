import { AircraftParameters } from '../types/aircraft';
import { FailureInjectionState, FlightControlInputs } from '../types/physics';
import {
  computeDynamicStallSpeedKmh,
  evaluateFixedWingAero,
  evaluateTiltWingAero,
} from './aerodynamicModels';
import { stepLiftCruisePhysics } from './liftCruisePhysics';
import { computeDiskArea } from './propulsionPhysics';
import { stepQuadplanePhysics } from './quadplanePhysics';
import { IntegrationResult, SimulationDynamicState } from './sharedPhysics';
import { stepTiltRotorPhysics } from './tiltRotorPhysics';
import { stepTiltWingPhysics } from './tiltWingPhysics';

export function stepAircraftPhysics(
  dt: number,
  dyn: SimulationDynamicState,
  params: AircraftParameters,
  inputs: FlightControlInputs,
  failures: FailureInjectionState
): IntegrationResult {
  // Clamp dt and sub-step if needed for numerical stability
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));
  const subSteps = clampedDt > 0.02 ? 2 : 1;
  const stepDt = clampedDt / subSteps;

  let currentDyn = dyn;
  let lastResult: IntegrationResult | null = null;

  for (let i = 0; i < subSteps; i++) {
    switch (params.configId) {
      case 'lift-cruise':
        lastResult = stepLiftCruisePhysics(stepDt, currentDyn, params, inputs, failures);
        break;
      case 'quadplane':
        lastResult = stepQuadplanePhysics(stepDt, currentDyn, params, inputs, failures);
        break;
      case 'tilt-rotor':
        lastResult = stepTiltRotorPhysics(stepDt, currentDyn, params, inputs, failures);
        break;
      case 'tilt-wing':
        lastResult = stepTiltWingPhysics(stepDt, currentDyn, params, inputs, failures);
        break;
    }
    currentDyn = lastResult.nextDyn;
  }

  return lastResult!;
}

export interface TransitionCurvePoint {
  speedKmh: number;
  speedMs: number;
  wingLiftN: number;
  verticalThrustN: number;
  totalVerticalForceN: number;
  weightN: number;
  dragN: number;
  forwardThrustN: number;
  tiltAngleDeg: number;
}

/**
 * Computes configuration-accurate quasi-steady transition curves across 0..maxAirspeedKmh
 * for the interactive Lift & Force Transition Chart.
 */
export function sampleConfigurationTransitionCurve(
  params: AircraftParameters,
  aoaDeg: number,
  stepKmh = 5
): TransitionCurvePoint[] {
  const points: TransitionCurvePoint[] = [];
  const weightN = params.massKg * params.gravityMs2;
  const maxKmh = params.maxAirspeedKmh;
  const stallKmh = computeDynamicStallSpeedKmh(params);

  const totalTiltWingDisk = params.motors.reduce(
    (s, m) => s + computeDiskArea(m.propDiameter),
    0
  );

  for (let vKmh = 0; vKmh <= maxKmh + 0.01; vKmh += stepKmh) {
    const vMs = vKmh / 3.6;

    if (params.configId === 'tilt-rotor') {
      const ratio = Math.min(1, Math.max(0, vKmh / Math.max(20, stallKmh * 1.18)));
      const tiltDeg = vKmh < 5 ? 0 : Math.min(90, 14 + 76 * Math.pow(ratio, 1.3));
      const cosT = Math.cos((tiltDeg * Math.PI) / 180);
      const sinT = Math.sin((tiltDeg * Math.PI) / 180);
      const hoverDownload =
        weightN * 0.065 * cosT * cosT * Math.max(0, 1 - vMs / 22);
      const aero = evaluateFixedWingAero(vMs, 0, aoaDeg, 0, params, 0, 0, hoverDownload);
      const wingLiftN = Math.max(0, aero.wingLiftN);
      const vertNeeded = Math.max(0, weightN + aero.verticalDownloadN - wingLiftN);

      const tBlend = Math.min(1, Math.max(0, (tiltDeg - 74) / 14));
      const cruiseBlend = tBlend * tBlend * (3 - 2 * tBlend);
      const vertT = Math.min(
        params.liftMotorCount * params.liftMotorMaxThrustN,
        vertNeeded / Math.max(0.25, cosT)
      );
      const fwdT = sinT > 0.08 ? aero.aerodynamicDragN / sinT : 0;
      const totalRotorT = Math.max(vertT, fwdT) * (1 - cruiseBlend) + fwdT * cruiseBlend;

      const verticalThrustN = totalRotorT * cosT;
      const forwardThrustN = Math.max(aero.aerodynamicDragN, totalRotorT * sinT);

      points.push({
        speedKmh: vKmh,
        speedMs: vMs,
        wingLiftN,
        verticalThrustN,
        totalVerticalForceN: wingLiftN + verticalThrustN - aero.verticalDownloadN,
        weightN,
        dragN: aero.aerodynamicDragN,
        forwardThrustN,
        tiltAngleDeg: tiltDeg,
      });
    } else if (params.configId === 'tilt-wing') {
      const ratio = Math.min(1, Math.max(0, vKmh / Math.max(20, stallKmh * 1.12)));
      const wingTiltDeg = vKmh < 5 ? 0 : Math.min(90, 12 + 78 * Math.pow(ratio, 1.25));
      const cosW = Math.cos((wingTiltDeg * Math.PI) / 180);
      const sinW = Math.sin((wingTiltDeg * Math.PI) / 180);
      const approxT = Math.max(50, weightN * cosW + 120 * sinW);

      const aero = evaluateTiltWingAero(
        vMs,
        0,
        aoaDeg,
        0,
        wingTiltDeg,
        approxT,
        totalTiltWingDisk,
        params,
        0
      );
      const wingLiftN = Math.max(0, aero.wingLiftN);
      const vertNeeded = Math.max(0, weightN + aero.verticalDownloadN - wingLiftN);

      const tBlend = Math.min(1, Math.max(0, (wingTiltDeg - 74) / 14));
      const cruiseBlend = tBlend * tBlend * (3 - 2 * tBlend);
      const vertT = Math.min(
        params.liftMotorCount * params.liftMotorMaxThrustN,
        vertNeeded / Math.max(0.25, cosW)
      );
      const fwdT = sinW > 0.08 ? aero.aerodynamicDragN / sinW : 0;
      const totalPropT = Math.max(vertT, fwdT) * (1 - cruiseBlend) + fwdT * cruiseBlend;

      const verticalThrustN = totalPropT * cosW;
      const forwardThrustN = Math.max(aero.aerodynamicDragN, totalPropT * sinW);

      points.push({
        speedKmh: vKmh,
        speedMs: vMs,
        wingLiftN,
        verticalThrustN,
        totalVerticalForceN: wingLiftN + verticalThrustN - aero.verticalDownloadN,
        weightN,
        dragN: aero.aerodynamicDragN,
        forwardThrustN,
        tiltAngleDeg: wingTiltDeg,
      });
    } else {
      // Lift + Cruise & Quadplane: independent vertical lift motors & forward cruise motor
      const extraDragArea = params.configId === 'quadplane' ? 0.052 : 0.045;
      const aero = evaluateFixedWingAero(vMs, 0, aoaDeg, 0, params, extraDragArea, 0);
      const wingLiftN = Math.max(0, aero.wingLiftN);
      const verticalThrustN =
        wingLiftN >= weightN * 0.99 && vKmh > stallKmh ? 0 : Math.max(0, weightN - wingLiftN);
      const forwardThrustN =
        vKmh < 3 ? 0 : Math.min(params.cruiseMotorMaxThrustN, aero.aerodynamicDragN + 40 * Math.max(0, 1 - wingLiftN / weightN));

      points.push({
        speedKmh: vKmh,
        speedMs: vMs,
        wingLiftN,
        verticalThrustN,
        totalVerticalForceN: wingLiftN + verticalThrustN,
        weightN,
        dragN: aero.aerodynamicDragN,
        forwardThrustN,
        tiltAngleDeg: 0,
      });
    }
  }

  return points;
}

export interface ConfigComparisonMetrics {
  configId: AircraftParameters['configId'];
  name: string;
  motorLayout: string;
  transitionMechanism: string;
  weightN: number;
  wingAreaM2: number;
  wingLoadingNm2: number;
  diskLoadingHoverNm2: number;
  hoverThrustReqN: number;
  hoverInducedPowerKw: number;
  hoverElectricalPowerKw: number;
  cruiseSpeedKmh: number;
  cruiseDragN: number;
  cruiseElectricalPowerKw: number;
  stallSpeedKmh: number;
  transitionComplexity: string;
  controlComplexity: string;
  aerodynamicSummary: string;
}

export function computeComparisonMetrics(params: AircraftParameters): ConfigComparisonMetrics {
  const weightN = params.massKg * params.gravityMs2;
  const wingLoadingNm2 = weightN / params.wingAreaM2;

  const liftMotors = params.motors.filter((m) => m.role !== 'cruise');
  const totalHoverDiskArea = liftMotors.reduce((s, m) => s + computeDiskArea(m.propDiameter), 0);
  const diskLoadingHoverNm2 = weightN / Math.max(0.2, totalHoverDiskArea);

  const perMotorHoverT = weightN / Math.max(1, liftMotors.length);
  const perMotorHoverArea = totalHoverDiskArea / Math.max(1, liftMotors.length);
  const hoverInducedW =
    liftMotors.length *
    (Math.pow(perMotorHoverT, 1.5) / Math.sqrt(2 * params.airDensityKgM3 * perMotorHoverArea));
  const hoverElecW = (hoverInducedW * 1.14) / params.motorEfficiency;

  const cruiseMs = params.cruiseSpeedKmh / 3.6;
  const extraDrag = params.configId === 'quadplane' ? 0.052 : params.configId === 'lift-cruise' ? 0.045 : 0;
  const cruiseAero =
    params.configId === 'tilt-wing'
      ? evaluateTiltWingAero(cruiseMs, 0, 2.5, 0, 90, 120, totalHoverDiskArea, params, 0)
      : evaluateFixedWingAero(cruiseMs, 0, 2.5, 0, params, extraDrag, 0);
  const cruisePropW = (cruiseAero.aerodynamicDragN * cruiseMs) / params.propulsiveEfficiency;
  const cruiseElecW = cruisePropW / params.motorEfficiency;

  const mapLabels: Record<
    AircraftParameters['configId'],
    {
      motorLayout: string;
      transitionMechanism: string;
      transitionComplexity: string;
      controlComplexity: string;
      aerodynamicSummary: string;
    }
  > = {
    'lift-cruise': {
      motorLayout: '4 Fixed Vertical + 1 Rear Pusher',
      transitionMechanism: 'Thrust schedule handoff (no tilt actuators)',
      transitionComplexity: 'Low — independent lift & cruise loops',
      controlComplexity: 'Moderate — separate hover & aero mixers',
      aerodynamicSummary: 'Clean separation, modest cruise parasite drag from stopped lift rotors',
    },
    quadplane: {
      motorLayout: '4 Quad-X Vertical + 1 Nose Tractor',
      transitionMechanism: 'Thrust schedule handoff (no tilt actuators)',
      transitionComplexity: 'Low — rapid hover-to-forward handoff',
      controlComplexity: 'Moderate-High — 4-motor roll/pitch/yaw mixing',
      aerodynamicSummary: 'High hover agility; exposed quad booms increase cruise drag',
    },
    'tilt-rotor': {
      motorLayout: '2 Wingtip Tilting Proprotors',
      transitionMechanism: 'Dual nacelle tilt (0° → 90°)',
      transitionComplexity: 'High — gyroscopic precession & stall corridor',
      controlComplexity: 'High — cyclic/RPM to aero surface blending',
      aerodynamicSummary: 'Large low-disk-loading rotors; clean high-speed cruise (210 km/h)',
    },
    'tilt-wing': {
      motorLayout: '4 Wing-Mounted Distributed Props',
      transitionMechanism: 'Full-wing mechanical pivot (0° → 90°)',
      transitionComplexity: 'High — blown-wing slipstream & wing pitch moments',
      controlComplexity: 'High — slipstream-coupled wing & tail surfaces',
      aerodynamicSummary: 'Slipstream delays stall; zero stopped-rotor cruise drag (215 km/h)',
    },
  };

  const info = mapLabels[params.configId];
  return {
    configId: params.configId,
    name: params.name,
    motorLayout: info.motorLayout,
    transitionMechanism: info.transitionMechanism,
    weightN,
    wingAreaM2: params.wingAreaM2,
    wingLoadingNm2,
    diskLoadingHoverNm2,
    hoverThrustReqN: weightN,
    hoverInducedPowerKw: hoverInducedW / 1000,
    hoverElectricalPowerKw: hoverElecW / 1000,
    cruiseSpeedKmh: params.cruiseSpeedKmh,
    cruiseDragN: cruiseAero.aerodynamicDragN,
    cruiseElectricalPowerKw: cruiseElecW / 1000,
    stallSpeedKmh: computeDynamicStallSpeedKmh(params),
    transitionComplexity: info.transitionComplexity,
    controlComplexity: info.controlComplexity,
    aerodynamicSummary: info.aerodynamicSummary,
  };
}
