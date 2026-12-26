import React from 'react';
import { Pause, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { AircraftParameters, FlightMode } from '../../types/aircraft';
import { FlightControlInputs, PhysicsOutput } from '../../types/physics';

interface CompactHudProps {
  physics: PhysicsOutput;
}

/** Compact glass HUD overlay shown when the telemetry panel is hidden. */
export const CompactHud: React.FC<CompactHudProps> = ({ physics }) => {
  const items = [
    { label: 'IAS', value: physics.airspeedKmh.toFixed(0), unit: 'km/h', color: 'text-cyan-300' },
    { label: 'ALT', value: physics.altitudeM.toFixed(1), unit: 'm', color: 'text-slate-100' },
    {
      label: 'V/S',
      value: `${physics.verticalVelocityMs >= 0 ? '+' : ''}${physics.verticalVelocityMs.toFixed(1)}`,
      unit: 'm/s',
      color: physics.verticalVelocityMs < -2.5 ? 'text-amber-300' : 'text-slate-100',
    },
    { label: 'TWR', value: physics.thrustToWeightRatio.toFixed(2), unit: '', color: 'text-cyan-200' },
    {
      label: 'STALL MGN',
      value: physics.stallMarginDeg.toFixed(1),
      unit: '°',
      color: physics.isStalled ? 'text-red-400' : physics.stallMarginDeg < 3 ? 'text-amber-300' : 'text-emerald-300',
    },
  ];
  const total = Math.max(1, physics.weightN);
  const liftPct = Math.min(100, Math.max(0, (physics.wingLiftN / total) * 100));
  const thrustPct = Math.min(100 - liftPct, Math.max(0, (physics.totalVerticalThrustN / total) * 100));

  return (
    <div className="pointer-events-none w-[260px] rounded-xl bg-slate-950/65 p-2.5 text-white shadow-xl ring-1 ring-white/10 backdrop-blur-md">
      <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider">
        <span className="text-cyan-300">{physics.flightMode.replace(/_/g, ' ')}</span>
        <span className="text-slate-400">T+{physics.simTimeSec.toFixed(0)}s</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5 tabular-nums">
        {items.map((it) => (
          <div key={it.label} className="rounded-md bg-white/5 px-1.5 py-1">
            <div className="text-[9px] text-slate-400">{it.label}</div>
            <div className={`text-sm font-bold leading-tight ${it.color}`}>
              {it.value}
              <span className="ml-0.5 text-[9px] font-normal text-slate-400">{it.unit}</span>
            </div>
          </div>
        ))}
        <div className="rounded-md bg-white/5 px-1.5 py-1">
          <div className="text-[9px] text-slate-400">TRANS</div>
          <div className="text-sm font-bold leading-tight text-emerald-300">{physics.transitionProgressPct.toFixed(0)}%</div>
        </div>
      </div>
      <div className="mt-2">
        <div className="mb-0.5 flex justify-between text-[9px] text-slate-400">
          <span>Weight support: wing / rotors</span>
          <span className="tabular-nums">
            {liftPct.toFixed(0)}% / {thrustPct.toFixed(0)}%
          </span>
        </div>
        <div className="flex h-1.5 overflow-hidden rounded-full bg-slate-800">
          <div className="bg-emerald-400" style={{ width: `${liftPct}%` }} />
          <div className="bg-cyan-400" style={{ width: `${thrustPct}%` }} />
        </div>
      </div>
      {physics.warnings[0] && (
        <div className="mt-2 rounded-md bg-red-500/20 px-2 py-1 text-[10px] font-semibold text-red-200 ring-1 ring-red-500/40">
          {physics.warnings[0]}
        </div>
      )}
    </div>
  );
};

interface MiniDockProps {
  params: AircraftParameters;
  controls: FlightControlInputs;
  isRunning: boolean;
  onToggleRun: () => void;
  onReset: () => void;
  onUpdateControls: (patch: Partial<FlightControlInputs>) => void;
  onTriggerFlightMode: (mode: FlightMode) => void;
  onShowDock: () => void;
}

const QUICK_MODES: { mode: FlightMode; label: string }[] = [
  { mode: 'HOVER', label: 'Hover' },
  { mode: 'TRANSITION_FWD', label: 'Transition' },
  { mode: 'CRUISE', label: 'Cruise' },
  { mode: 'TRANSITION_REV', label: 'Rev' },
  { mode: 'LANDING', label: 'Land' },
];

/** Floating mini control bar shown when the full control dock is hidden. */
export const MiniDock: React.FC<MiniDockProps> = ({
  params,
  controls,
  isRunning,
  onToggleRun,
  onReset,
  onUpdateControls,
  onTriggerFlightMode,
  onShowDock,
}) => (
  <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl bg-slate-950/70 px-3 py-2 text-white shadow-2xl ring-1 ring-white/10 backdrop-blur-md">
    <button
      type="button"
      onClick={onToggleRun}
      className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/85 text-slate-950 hover:bg-cyan-400"
      title="Play / Pause (Space)"
    >
      {isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
    </button>
    <button
      type="button"
      onClick={onReset}
      className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
      title="Reset (R)"
    >
      <RotateCcw className="h-4 w-4" />
    </button>
    <div className="flex items-center gap-1">
      {QUICK_MODES.map((q) => (
        <button
          key={q.mode}
          type="button"
          onClick={() => onTriggerFlightMode(q.mode)}
          className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
            controls.requestedMode === q.mode ? 'bg-cyan-500/30 text-cyan-100 ring-1 ring-cyan-400/60' : 'text-slate-300 hover:bg-white/10'
          }`}
        >
          {q.label}
        </button>
      ))}
    </div>
    <label className="flex items-center gap-2 text-[11px] text-slate-300">
      <span>Speed</span>
      <input
        type="range"
        min={0}
        max={params.maxAirspeedKmh}
        value={Math.round(controls.targetAirspeedMs * 3.6)}
        onChange={(e) => onUpdateControls({ autoCoordinator: true, targetAirspeedMs: Number(e.target.value) / 3.6 })}
        className="aero-slider w-28"
      />
      <span className="w-14 tabular-nums font-semibold text-cyan-300">{(controls.targetAirspeedMs * 3.6).toFixed(0)} km/h</span>
    </label>
    <button
      type="button"
      onClick={onShowDock}
      className="flex h-8 items-center gap-1 rounded-lg bg-white/10 px-2 text-[11px] font-semibold hover:bg-white/20"
      title="Show full control dock (D)"
    >
      <SlidersHorizontal className="h-4 w-4" />
      Controls
    </button>
  </div>
);
