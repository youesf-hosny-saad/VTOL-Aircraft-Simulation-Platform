import React, { useState } from 'react';
import {
  Camera,
  Eye,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AircraftParameters, FlightMode } from '../types/aircraft';
import { FlightControlInputs } from '../types/physics';
import { CameraPreset, VisualizationToggles } from '../types/simulation';

interface ControlDockProps {
  params: AircraftParameters;
  controls: FlightControlInputs;
  onUpdateControls: (patch: Partial<FlightControlInputs>) => void;
  onTriggerFlightMode: (mode: FlightMode) => void;
  isRunning: boolean;
  onToggleRun: () => void;
  onReset: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  cameraPreset: CameraPreset;
  onSelectCamera: (preset: CameraPreset) => void;
  toggles: VisualizationToggles;
  onToggleVisual: (key: keyof VisualizationToggles) => void;
}

const CAMERA_PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'chase', label: '3/4 Chase' },
  { id: 'side', label: 'Side' },
  { id: 'top', label: 'Top' },
  { id: 'front', label: 'Front' },
  { id: 'closeup', label: 'Mechanism' },
  { id: 'orbit', label: 'Free Orbit' },
];

const VISUAL_ITEMS: {
  key: keyof VisualizationToggles;
  label: string;
  colorDot: string;
}[] = [
  { key: 'thrustVectors', label: 'Thrust Vectors', colorDot: 'bg-cyan-400' },
  { key: 'wingLiftVector', label: 'Wing Lift', colorDot: 'bg-emerald-500' },
  { key: 'totalLiftVector', label: 'Total Lift', colorDot: 'bg-emerald-300' },
  { key: 'weightVector', label: 'Weight', colorDot: 'bg-amber-400' },
  { key: 'dragVector', label: 'Drag', colorDot: 'bg-red-500' },
  { key: 'accelerationVectors', label: 'Acceleration', colorDot: 'bg-sky-400' },
  { key: 'cgAndCpMarkers', label: 'CG / CP', colorDot: 'bg-purple-500' },
  { key: 'airflowStreamlines', label: 'Airflow', colorDot: 'bg-sky-300' },
  { key: 'downwash', label: 'Downwash', colorDot: 'bg-cyan-300' },
  { key: 'stallAndTurbulence', label: 'Stall / Turb', colorDot: 'bg-red-400' },
  { key: 'gyroscopicMoments', label: 'Gyro Torque', colorDot: 'bg-amber-300' },
  { key: 'wingAxisAndMoments', label: 'Wing Axis', colorDot: 'bg-amber-500' },
  { key: 'controlSurfaces', label: 'Ctrl Surfaces', colorDot: 'bg-slate-300' },
];

export const ControlDock: React.FC<ControlDockProps> = ({
  params,
  controls,
  onUpdateControls,
  onTriggerFlightMode,
  isRunning,
  onToggleRun,
  onReset,
  audioEnabled,
  onToggleAudio,
  cameraPreset,
  onSelectCamera,
  toggles,
  onToggleVisual,
}) => {
  const [showVisualMenu, setShowVisualMenu] = useState(false);

  const hasSeparateCruise =
    params.configId === 'lift-cruise' || params.configId === 'quadplane';
  const hasTilt =
    params.configId === 'tilt-rotor' || params.configId === 'tilt-wing';

  const flightModeButtons: { mode: FlightMode; label: string }[] = [
    { mode: 'HOVER', label: 'Hover' },
    { mode: 'VERTICAL_CLIMB', label: 'Vert Climb' },
    { mode: 'FORWARD_ACCEL', label: 'Fwd Accel' },
    { mode: 'TRANSITION_FWD', label: 'Transition' },
    { mode: 'CRUISE', label: 'Cruise' },
    { mode: 'TRANSITION_REV', label: 'Rev Trans' },
    { mode: 'LANDING', label: 'Landing' },
  ];

  return (
    <div className="border-t border-slate-800/90 bg-slate-950/95 px-3 py-2.5 backdrop-blur-md">
      {/* Row 1: Playback, Flight Modes, Camera & Visuals */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        {/* Playback + Audio + Coordinator */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleRun}
            title="Play / Pause (Space)"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              isRunning
                ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/40 hover:bg-amber-500/30'
                : 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30'
            }`}
          >
            {isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isRunning ? 'Pause' : 'Play'}
          </button>

          <button
            type="button"
            onClick={onReset}
            title="Reset Simulation (R)"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 ring-1 ring-slate-700 hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>

          <button
            type="button"
            onClick={onToggleAudio}
            title="Toggle Rotor & Wind Audio (M)"
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ring-1 ${
              audioEnabled
                ? 'bg-cyan-500/15 text-cyan-300 ring-cyan-500/40'
                : 'bg-slate-900 text-slate-400 ring-slate-700 hover:text-slate-200'
            }`}
          >
            {audioEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">Audio</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateControls({ autoCoordinator: !controls.autoCoordinator })}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 transition ${
              controls.autoCoordinator
                ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/40'
                : 'bg-amber-500/15 text-amber-300 ring-amber-500/40'
            }`}
            title="Toggle Coordinated Flight Computer vs Direct Manual Propulsion/Tilt"
          >
            {controls.autoCoordinator ? 'Auto-Coordinator: ON' : 'Manual Direct Physics'}
          </button>
        </div>

        {/* Flight Mode Sequence Triggers */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-900/90 p-1 ring-1 ring-slate-800">
          {flightModeButtons.map((b) => (
            <button
              key={b.mode}
              type="button"
              onClick={() => onTriggerFlightMode(b.mode)}
              className={`rounded px-2 py-1 text-[11px] font-medium transition ${
                controls.requestedMode === b.mode
                  ? 'bg-cyan-500/25 text-cyan-200 ring-1 ring-cyan-400/50'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>

        {/* Camera + Visualization Layers */}
        <div className="relative flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 rounded-lg bg-slate-900 px-1.5 py-1 ring-1 ring-slate-800">
            <Camera className="h-3.5 w-3.5 text-slate-400" />
            {CAMERA_PRESETS.map((cp) => (
              <button
                key={cp.id}
                type="button"
                onClick={() => onSelectCamera(cp.id)}
                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                  cameraPreset === cp.id
                    ? 'bg-cyan-500/25 text-cyan-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cp.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowVisualMenu((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 ring-1 ring-slate-700 hover:bg-slate-800"
          >
            <Eye className="h-3.5 w-3.5 text-cyan-400" />
            Vectors & Flow
          </button>

          {showVisualMenu && (
            <div className="absolute bottom-10 right-0 z-30 w-64 rounded-xl border border-slate-700 bg-slate-900/95 p-3 shadow-2xl backdrop-blur-md">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-200">
                <span>Engineering Visualizations</span>
                <button
                  type="button"
                  onClick={() => setShowVisualMenu(false)}
                  className="text-slate-400 hover:text-white"
                >
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {VISUAL_ITEMS.map((item) => {
                  const active = toggles[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onToggleVisual(item.key)}
                      className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-left text-[10px] font-medium ring-1 transition ${
                        active
                          ? 'bg-slate-800 text-slate-100 ring-cyan-500/40'
                          : 'bg-slate-950/60 text-slate-500 ring-slate-800'
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${item.colorDot} ${active ? 'opacity-100' : 'opacity-30'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 border-t border-slate-800 pt-1.5 text-[9px] text-slate-400">
                Legend: Cyan Thrust · Green Lift · Amber Weight/Moments · Red Drag/Stall · Violet CG/CP
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Primary Sliders */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-6">
        {/* Target Airspeed */}
        <label className="flex flex-col gap-1">
          <div className="flex justify-between text-[10px] text-slate-300">
            <span>Target Airspeed</span>
            <span className="tabular-nums font-semibold text-cyan-300">
              {(controls.targetAirspeedMs * 3.6).toFixed(0)} km/h
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={params.maxAirspeedKmh}
            step={1}
            value={Math.round(controls.targetAirspeedMs * 3.6)}
            onChange={(e) =>
              onUpdateControls({ targetAirspeedMs: Number(e.target.value) / 3.6 })
            }
            className="aero-slider"
          />
        </label>

        {/* Angle of Attack */}
        <label className="flex flex-col gap-1">
          <div className="flex justify-between text-[10px] text-slate-300">
            <span>Angle of Attack (α)</span>
            <span
              className={`tabular-nums font-semibold ${
                controls.angleOfAttackDeg > params.stallAngleDeg
                  ? 'text-red-400'
                  : 'text-emerald-300'
              }`}
            >
              {controls.angleOfAttackDeg.toFixed(1)}°
            </span>
          </div>
          <input
            type="range"
            min={-4}
            max={24}
            step={0.5}
            value={controls.angleOfAttackDeg}
            onChange={(e) =>
              onUpdateControls({ angleOfAttackDeg: Number(e.target.value) })
            }
            className="aero-slider"
          />
        </label>

        {/* Vertical / Collective Throttle */}
        <label className="flex flex-col gap-1">
          <div className="flex justify-between text-[10px] text-slate-300">
            <span>Vertical / Collective</span>
            <span className="tabular-nums font-semibold text-cyan-300">
              {(controls.verticalThrottle * 100).toFixed(0)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={150}
            step={1}
            value={Math.round(controls.verticalThrottle * 100)}
            onChange={(e) =>
              onUpdateControls({ verticalThrottle: Number(e.target.value) / 100 })
            }
            className="aero-slider"
          />
        </label>

        {/* Configuration-Specific Mechanical / Cruise Control */}
        {hasTilt && (
          <label className="flex flex-col gap-1">
            <div className="flex justify-between text-[10px] text-slate-300">
              <span>{params.configId === 'tilt-wing' ? 'Wing Tilt Angle' : 'Nacelle Tilt Angle'}</span>
              <span className="tabular-nums font-semibold text-amber-300">
                {controls.tiltAngleDeg.toFixed(0)}°
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={90}
              step={1}
              value={controls.tiltAngleDeg}
              onChange={(e) =>
                onUpdateControls({
                  autoCoordinator: false,
                  tiltAngleDeg: Number(e.target.value),
                })
              }
              className="aero-slider"
            />
          </label>
        )}

        {hasSeparateCruise && (
          <label className="flex flex-col gap-1">
            <div className="flex justify-between text-[10px] text-slate-300">
              <span>Cruise Motor Throttle</span>
              <span className="tabular-nums font-semibold text-sky-300">
                {(controls.cruiseThrottle * 100).toFixed(0)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(controls.cruiseThrottle * 100)}
              onChange={(e) =>
                onUpdateControls({
                  autoCoordinator: false,
                  cruiseThrottle: Number(e.target.value) / 100,
                })
              }
              className="aero-slider"
            />
          </label>
        )}

        {/* Roll Trim / Differential Thrust Input */}
        <label className="flex flex-col gap-1">
          <div className="flex justify-between text-[10px] text-slate-300">
            <span>Roll Input (Diff/Ail)</span>
            <span className="tabular-nums font-semibold text-slate-200">
              {(controls.rollInput * 100).toFixed(0)}%
            </span>
          </div>
          <input
            type="range"
            min={-100}
            max={100}
            step={5}
            value={Math.round(controls.rollInput * 100)}
            onChange={(e) =>
              onUpdateControls({ rollInput: Number(e.target.value) / 100 })
            }
            className="aero-slider"
          />
        </label>

        {/* Pitch Trim / Differential Pitch Input */}
        <label className="flex flex-col gap-1">
          <div className="flex justify-between text-[10px] text-slate-300">
            <span>Pitch Input (Diff/Elev)</span>
            <span className="tabular-nums font-semibold text-slate-200">
              {(controls.pitchInput * 100).toFixed(0)}%
            </span>
          </div>
          <input
            type="range"
            min={-100}
            max={100}
            step={5}
            value={Math.round(controls.pitchInput * 100)}
            onChange={(e) =>
              onUpdateControls({ pitchInput: Number(e.target.value) / 100 })
            }
            className="aero-slider"
          />
        </label>
      </div>
    </div>
  );
};
