import { AircraftParameters } from '../types/aircraft';

export interface AeroEvaluation {
  dynamicPressurePa: number;
  effectiveAoADeg: number;
  cl: number;
  cd: number;
  wingLiftN: number;
  aerodynamicDragN: number;
  verticalDownloadN: number; // Downward aero force from rotor downwash on wing / hover slipstream drag
  liftToDragRatio: number;
  isStalled: boolean;
  stallSeverity: number; // 0..1
  stallMarginDeg: number;
  wingPitchingMomentNm: number;
  cpOffsetM: number;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Computes physical wing-borne stall speed from mass, wing area, air density, and CL_max:
 * V_s = sqrt(2 * W / (rho * S * CL_max))
 */
export function computeDynamicStallSpeedKmh(params: AircraftParameters): number {
  const weightN = params.massKg * params.gravityMs2;
  const denom = Math.max(0.1, params.airDensityKgM3 * params.wingAreaM2 * params.clMax);
  const vsMs = Math.sqrt((2 * weightN) / denom);
  return Math.max(25, vsMs * 3.6);
}

/**
 * Computes realistic, C0-continuous pre-stall and post-stall airfoil lift & drag coefficients.
 */
export function evaluateAirfoilPolar(
  aoaDeg: number,
  params: AircraftParameters,
  propWingInterferenceLoss = 0
): { cl: number; cd: number; isStalled: boolean; stallSeverity: number; stallMarginDeg: number } {
  const stallDeg = params.stallAngleDeg;
  const absAoa = Math.abs(aoaDeg);
  const sign = aoaDeg >= 0 ? 1 : -1;

  // Symmetric margin check so negative-AoA stalls never report a false positive safe margin
  const stallMarginDeg = stallDeg - absAoa;
  const aspectRatio = (params.wingspanM * params.wingspanM) / Math.max(0.5, params.wingAreaM2);
  const inducedFactor = 1 / (Math.PI * aspectRatio * params.oswaldEfficiency);

  const shoulderWidthDeg = 2.0;
  const shoulderStartDeg = Math.max(1, stallDeg - shoulderWidthDeg);
  const linearAtShoulder = params.cl0 + params.clAlphaPerRad * (sign * shoulderStartDeg * DEG_TO_RAD);
  const clShoulder = Math.max(-params.clMax, Math.min(params.clMax, linearAtShoulder));
  const peakTargetMag = Math.min(params.clMax, Math.abs(clShoulder) + 0.08);
  const clPeak = (clShoulder >= 0 ? 1 : -1) * peakTargetMag;

  let cl = 0;
  let cdStall = 0;
  let isStalled = false;
  let stallSeverity = 0;

  if (absAoa <= shoulderStartDeg) {
    // Linear pre-stall region
    cl = params.cl0 + params.clAlphaPerRad * (aoaDeg * DEG_TO_RAD);
    cl = Math.max(-params.clMax, Math.min(params.clMax, cl));
  } else if (absAoa <= stallDeg) {
    // Smooth rounding into peak CL right at critical stall AoA
    const t = (absAoa - shoulderStartDeg) / shoulderWidthDeg;
    const blend = Math.sin((t * Math.PI) / 2);
    cl = clShoulder + (clPeak - clShoulder) * blend;
  } else {
    // Continuous post-stall boundary-layer separation: smooth decay from clPeak to flat-plate lift
    isStalled = true;
    const excessDeg = absAoa - stallDeg;
    stallSeverity = Math.min(1, excessDeg / 10.0);
    const postStallDecay = Math.exp(-excessDeg / 6.5);
    const flatPlateCl = sign * 0.95 * Math.sin(2 * absAoa * DEG_TO_RAD);
    cl = clPeak * postStallDecay + flatPlateCl * (1 - postStallDecay);
    const stallDragRamp = 1 - Math.exp(-excessDeg / 2.5);
    cdStall = stallDragRamp * 0.72 * Math.pow(Math.sin(absAoa * DEG_TO_RAD), 1.8);
  }

  // Apply propeller-wing aerodynamic interference penalty if injected
  if (propWingInterferenceLoss > 0) {
    cl *= 1 - propWingInterferenceLoss;
    cdStall += propWingInterferenceLoss * 0.18;
  }

  const cdInduced = cl * cl * inducedFactor;
  const cd = params.cd0 + cdInduced + cdStall;

  return { cl, cd, isStalled, stallSeverity, stallMarginDeg };
}

/**
 * Evaluates wing aerodynamics for fixed-wing architectures (Lift+Cruise, Quadplane, Tilt-Rotor).
 */
export function evaluateFixedWingAero(
  airspeedMs: number,
  verticalVelMs: number,
  aoaInputDeg: number,
  pitchDeg: number,
  params: AircraftParameters,
  stoppedLiftRotorDragArea = 0,
  propWingInterferenceLoss = 0,
  hoverWingDownloadN = 0
): AeroEvaluation {
  const q = 0.5 * params.airDensityKgM3 * airspeedMs * airspeedMs;

  // True aerodynamic flight-path angle gamma = atan2(V_z, V_x)
  const gammaRad = airspeedMs > 2.5 ? Math.atan2(verticalVelMs, airspeedMs) : 0;
  const flightPathDeg = gammaRad * RAD_TO_DEG;
  const effectiveAoADeg = aoaInputDeg + pitchDeg - flightPathDeg;

  const polar = evaluateAirfoilPolar(effectiveAoADeg, params, propWingInterferenceLoss);

  // Fade aerodynamic authority smoothly near zero airspeed
  const aeroBlend = Math.min(1, airspeedMs / 6.0);
  const liftRawN = q * params.wingAreaM2 * polar.cl;
  const parasiteExtra = q * stoppedLiftRotorDragArea;
  const dragRawN = q * params.wingAreaM2 * polar.cd + parasiteExtra;

  // Project wind-frame lift and drag to world vertical / horizontal axes
  const cosG = Math.cos(gammaRad);
  const sinG = Math.sin(gammaRad);
  const wingLiftN = liftRawN * cosG;
  const dragVertLossN = Math.max(0, dragRawN * sinG);
  const aerodynamicDragN = Math.max(0, dragRawN * cosG + liftRawN * sinG);

  // Stall only meaningfully impacts flight when airflow exists (> 18 km/h)
  const effectiveStalled = polar.isStalled && airspeedMs > 5.0;
  const effectiveStallSeverity = airspeedMs > 5.0 ? polar.stallSeverity : 0;

  const liftToDragRatio =
    dragRawN > 0.5 ? liftRawN / dragRawN : 0;

  // Center of pressure shifts aft on stall, forward slightly with higher AoA pre-stall
  const cpShift = effectiveStalled
    ? -0.08 * effectiveStallSeverity
    : 0.02 * Math.sin(effectiveAoADeg * DEG_TO_RAD);
  const cpOffsetM = params.cpOffsetBaseM + cpShift;

  // Aerodynamic pitching moment about CG: M = L * (cpOffset - cgOffset) + Cm0*q*S*c
  const cm0 = -0.04;
  const wingPitchingMomentNm =
    aeroBlend *
    (liftRawN * (cpOffsetM - params.cgOffsetM) +
      cm0 * q * params.wingAreaM2 * params.macM);

  return {
    dynamicPressurePa: q,
    effectiveAoADeg,
    cl: polar.cl,
    cd: polar.cd,
    wingLiftN,
    aerodynamicDragN,
    verticalDownloadN: hoverWingDownloadN + dragVertLossN,
    liftToDragRatio,
    isStalled: effectiveStalled,
    stallSeverity: effectiveStallSeverity,
    stallMarginDeg: polar.stallMarginDeg,
    wingPitchingMomentNm,
    cpOffsetM,
  };
}

/**
 * Evaluates Tilt-Wing aerodynamics where the ENTIRE wing rotates by wingAngleDeg
 * (0 deg = wing chord vertical for hover, 90 deg = wing chord horizontal for cruise)
 * and actual propeller slipstream energizes the wing chord.
 */
export function evaluateTiltWingAero(
  airspeedMs: number,
  verticalVelMs: number,
  aoaInputDeg: number,
  pitchDeg: number,
  wingAngleDeg: number,
  totalPropThrustN: number,
  totalDiskAreaM2: number,
  params: AircraftParameters,
  propWingInterferenceLoss = 0
): AeroEvaluation {
  const wingTiltRad = wingAngleDeg * DEG_TO_RAD;
  const chordDirX = Math.sin(wingTiltRad);
  const chordDirZ = Math.cos(wingTiltRad);
  const normalDirX = -Math.cos(wingTiltRad);
  const normalDirZ = Math.sin(wingTiltRad);

  // Induced slipstream velocity over wing from axial momentum theory:
  // v_i = -v_ax/2 + sqrt((v_ax/2)^2 + T/(2*rho*A))
  // Gives full blown-wing velocity in hover and realistic small slipstream increment in high-speed cruise.
  const vFreestreamAxial = Math.max(0, airspeedMs * chordDirX + verticalVelMs * chordDirZ);
  const vi0Sq =
    totalPropThrustN > 1
      ? totalPropThrustN / (2 * params.airDensityKgM3 * Math.max(0.2, totalDiskAreaM2))
      : 0;
  const vInduced =
    vi0Sq > 0
      ? -0.5 * vFreestreamAxial + Math.sqrt(0.25 * vFreestreamAxial * vFreestreamAxial + vi0Sq)
      : 0;
  // Fully developed slipstream downstream of disk approaches ~1.55 * v_i
  const slipstreamVel = 1.55 * vInduced;

  // Incoming air velocity vector in body frame (freestream opposite aircraft velocity + slipstream along -chordDir)
  const vAirX = -airspeedMs - slipstreamVel * chordDirX;
  const vAirZ = -verticalVelMs - slipstreamVel * chordDirZ;

  // Resolve into wing chord (LE->TE) and normal (lower surface -> +AoA)
  const vChord = -(vAirX * chordDirX + vAirZ * chordDirZ);
  const vNormal = vAirX * normalDirX + vAirZ * normalDirZ;

  const vResultantSq = vChord * vChord + vNormal * vNormal;
  const vResultant = Math.sqrt(vResultantSq);
  const qEff = 0.5 * params.airDensityKgM3 * vResultantSq;

  // Geometric wing AoA from resultant wind + body pitch/commanded trim projected along wing horizontal component
  const flowAoADeg = vResultant > 0.5 ? Math.atan2(vNormal, Math.max(0.5, vChord)) * RAD_TO_DEG : 0;
  const effectiveAoADeg = flowAoADeg + (aoaInputDeg + pitchDeg) * chordDirX;

  const polar = evaluateAirfoilPolar(effectiveAoADeg, params, propWingInterferenceLoss);

  // Wing forces in resultant wind frame (drag along uFlow, lift perpendicular to uFlow)
  const liftMag = qEff * params.wingAreaM2 * polar.cl;
  const dragMag = qEff * params.wingAreaM2 * polar.cd;

  const uFlowX = vResultant > 0.5 ? vAirX / vResultant : -1;
  const uFlowZ = vResultant > 0.5 ? vAirZ / vResultant : 0;

  // Perpendicular CCW from incoming wind (-1,0) -> (0,+1): liftDir = (uFlowZ, -uFlowX)
  const liftVertComp = -liftMag * uFlowX;
  const dragVertComp = dragMag * uFlowZ; // negative in hover slipstream & climb -> download loss
  const fwdScaleForCamber = Math.min(1, airspeedMs / 3.0);
  const dragHorizResist = -dragMag * uFlowX;
  const liftHorizInduced = -liftMag * uFlowZ * fwdScaleForCamber;

  const wingLiftN = liftVertComp;
  const verticalDownloadN = Math.max(0, -dragVertComp);
  const aerodynamicDragN = Math.max(0, dragHorizResist + liftHorizInduced);

  const effectiveStalled = polar.isStalled && airspeedMs > 4.0 && wingAngleDeg > 12;
  const effectiveStallSeverity = effectiveStalled ? polar.stallSeverity : 0;

  const liftToDragRatio = dragMag > 0.5 ? liftMag / dragMag : 0;
  const cpOffsetM = params.cpOffsetBaseM + (effectiveStalled ? -0.09 * effectiveStallSeverity : 0.015 * chordDirZ);

  // Transition-induced wing pitching moment due to wing rotation & lift offset
  const wingPitchingMomentNm =
    wingLiftN * (cpOffsetM - params.cgOffsetM) - 0.05 * qEff * params.wingAreaM2 * params.macM * chordDirX;

  return {
    dynamicPressurePa: 0.5 * params.airDensityKgM3 * airspeedMs * airspeedMs,
    effectiveAoADeg,
    cl: polar.cl,
    cd: polar.cd,
    wingLiftN,
    aerodynamicDragN,
    verticalDownloadN,
    liftToDragRatio,
    isStalled: effectiveStalled,
    stallSeverity: effectiveStallSeverity,
    stallMarginDeg: polar.stallMarginDeg,
    wingPitchingMomentNm,
    cpOffsetM,
  };
}

