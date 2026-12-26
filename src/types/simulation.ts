import { AircraftConfigId, FlightMode } from './aircraft';
import { FailureInjectionState, FlightControlInputs } from './physics';

export type CameraPreset =
  | 'chase'
  | 'side'
  | 'top'
  | 'front'
  | 'closeup'
  | 'orbit';

export interface VisualizationToggles {
  weightVector: boolean;
  totalLiftVector: boolean;
  wingLiftVector: boolean;
  dragVector: boolean;
  thrustVectors: boolean;
  accelerationVectors: boolean;
  cgAndCpMarkers: boolean;
  airflowStreamlines: boolean;
  downwash: boolean;
  stallAndTurbulence: boolean;
  gyroscopicMoments: boolean;
  controlSurfaces: boolean;
  wingAxisAndMoments: boolean;
}

export interface ScenarioDefinition {
  id: string;
  configId: AircraftConfigId;
  title: string;
  severity: 'nominal' | 'caution' | 'critical';
  summary: string;
  engineeringTakeaway: string;
  presetControls: Partial<FlightControlInputs>;
  failureState: Partial<FailureInjectionState>;
  initialAltitudeM?: number;
  initialAirspeedMs?: number;
}

export interface BlackBoxEntry {
  timeSec: number;
  configId: AircraftConfigId;
  flightMode: FlightMode;
  airspeedKmh: number;
  altitudeM: number;
  verticalForceImbalanceN: number;
  stallMarginDeg: number;
  event: string;
  severity: 'info' | 'warn' | 'critical';
}

export interface BlackBoxSummary {
  configId: AircraftConfigId;
  durationSec: number;
  maxAirspeedKmh: number;
  minAltitudeM: number;
  maxAltitudeM: number;
  maxSinkRateMs: number;
  maxImbalanceN: number;
  stallDurationSec: number;
  peakElectricalPowerKw: number;
  crashCause: string | null;
  entries: BlackBoxEntry[];
}
