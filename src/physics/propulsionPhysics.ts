import { AircraftParameters, MotorSpec } from '../types/aircraft';
import { MotorRuntimeState } from '../types/physics';

export function computeDiskArea(diameterM: number): number {
  const r = Math.max(0.1, diameterM) * 0.5;
  return Math.PI * r * r;
}

/**
 * Evaluates a single motor/propeller unit using momentum theory for static/axial inflow
 * and propulsive work for forward flight, avoiding zero-division or invalid P = T*V at hover.
 */
export function evaluateMotorUnit(
  spec: MotorSpec,
  commandedThrustN: number,
  forwardAirspeedMs: number,
  tiltDeg: number,
  healthFactor: number,
  powerLimitFactor: number,
  params: AircraftParameters,
  verticalVelocityMs = 0
): MotorRuntimeState {
  const effectiveMaxThrust = Math.max(
    0,
    spec.maxThrustN * Math.max(0, healthFactor) * Math.max(0.1, powerLimitFactor)
  );
  const thrustN = Math.max(0, Math.min(effectiveMaxThrust, commandedThrustN));
  const diskArea = computeDiskArea(spec.propDiameter);
  const rho = Math.max(0.2, params.airDensityKgM3);

  // Disk loading DL = T / A (N/m^2)
  const diskLoadingNm2 = thrustN / diskArea;

  // Decompose freestream velocity into axial (along thrust axis) and edgewise (in rotor plane)
  const tiltRad = (tiltDeg * Math.PI) / 180;
  const sinT = Math.sin(tiltRad);
  const cosT = Math.cos(tiltRad);
  const vAxial = forwardAirspeedMs * sinT + verticalVelocityMs * cosT;
  const vEdge = Math.abs(forwardAirspeedMs * cosT - verticalVelocityMs * sinT);

  let powerInducedW = 0;
  let powerPropulsiveW = 0;

  if (thrustN > 0.05) {
    const vi0Sq = thrustN / (2 * rho * diskArea);
    const vi0 = Math.sqrt(vi0Sq);

    // Unified Glauert momentum theory (continuous through hover, climb, and forward flight):
    // In hover/climb (vAxial >= 0), solve vi = vi0^2 / sqrt(vEdge^2 + (vAxial + vi)^2) via 4 fast fixed-point iterations
    let vi = vi0;
    const vAxEff = vAxial >= 0 ? vAxial : Math.max(-1.6 * vi0, vAxial);
    if (vAxial < -0.1 * vi0 && vEdge < 0.8 * vi0) {
      // Empirical descent/VRS region smoothing avoiding momentum-theory singularity
      const r = vAxial / vi0;
      const kVrs = 1 + Math.max(0, Math.min(0.45, -r * 0.28));
      vi = vi0 * kVrs;
    } else {
      for (let k = 0; k < 5; k++) {
        const denom = Math.sqrt(vEdge * vEdge + (vAxEff + vi) * (vAxEff + vi));
        const nextVi = vi0Sq / Math.max(0.2, denom);
        vi = 0.55 * nextVi + 0.45 * vi;
      }
    }

    // Ideal shaft power is continuous: P_i = T * v_i, P_prop = T * max(0, v_axial)
    powerInducedW = thrustN * vi;
    const propEta = Math.max(0.45, params.propulsiveEfficiency);
    // Smoothly apply propulsive loss factor only on useful axial power (no step discontinuity at 1.5 m/s)
    powerPropulsiveW = vAxial > 0 ? (thrustN * vAxial) / propEta - thrustN * vAxial * 0.15 : 0;
    powerPropulsiveW = Math.max(0, powerPropulsiveW);
  }

  // Profile power (~14% of hover induced power + idle bearing drag when spinning)
  const thrustRatio = spec.maxThrustN > 0 ? thrustN / spec.maxThrustN : 0;
  const rpm =
    thrustN > 0.1
      ? Math.min(spec.maxRpm, spec.maxRpm * (0.22 + 0.78 * Math.sqrt(thrustRatio)))
      : 0;

  const profilePowerW = powerInducedW * 0.14 + (rpm > 0 ? 35 : 0);
  const shaftPowerW = powerInducedW + powerPropulsiveW + profilePowerW;
  const motorEta = Math.max(0.4, spec.efficiency || params.motorEfficiency);
  const powerElectricalW = shaftPowerW / motorEta;

  return {
    id: spec.id,
    label: spec.label,
    role: spec.role,
    thrustN,
    maxThrustN: spec.maxThrustN,
    rpm,
    maxRpm: spec.maxRpm,
    powerInducedW,
    powerElectricalW,
    diskLoadingNm2,
    tiltDeg,
    healthFactor,
    spinDirection: spec.spinDirection,
  };
}
