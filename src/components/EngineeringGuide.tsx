import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  FileText,
  Flame,
  PlayCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ENGINEERING_CHAPTERS } from '../data/chapters';
import { SCENARIOS } from '../data/scenarios';
import { AircraftParameters } from '../types/aircraft';
import { PhysicsOutput } from '../types/physics';
import { BlackBoxSummary, ScenarioDefinition } from '../types/simulation';

interface EngineeringGuideProps {
  open: boolean;
  onClose: () => void;
  params: AircraftParameters;
  physics: PhysicsOutput;
  activeScenarioId: string | null;
  onLaunchScenario: (scenario: ScenarioDefinition) => void;
  onClearFailures: () => void;
  blackBox: BlackBoxSummary;
}

export const EngineeringGuide: React.FC<EngineeringGuideProps> = ({
  open,
  onClose,
  params,
  physics,
  activeScenarioId,
  onLaunchScenario,
  onClearFailures,
  blackBox,
}) => {
  const [tab, setTab] = useState<'guide' | 'scenarios' | 'blackbox'>('scenarios');

  if (!open) return null;

  const chapter = ENGINEERING_CHAPTERS[params.configId];
  const configScenarios = SCENARIOS.filter((s) => s.configId === params.configId);

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-lg flex-col border-l border-slate-800 bg-slate-950/98 shadow-2xl backdrop-blur-lg">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div>
          <h2 className="text-sm font-bold text-slate-100">
            Engineering Lab — <span className="text-cyan-400">{params.name}</span>
          </h2>
          <p className="text-[11px] text-slate-400">{params.tagline}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-1 border-b border-slate-800 bg-slate-900/60 p-1.5">
        <button
          type="button"
          onClick={() => setTab('scenarios')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold ${
            tab === 'scenarios'
              ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Flame className="h-3.5 w-3.5" />
          Scenarios ({configScenarios.length})
        </button>

        <button
          type="button"
          onClick={() => setTab('guide')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold ${
            tab === 'guide'
              ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          Engineering Guide
        </button>

        <button
          type="button"
          onClick={() => setTab('blackbox')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold ${
            tab === 'blackbox'
              ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <FileText className="h-3.5 w-3.5" />
          Black Box
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 text-xs">
        {tab === 'scenarios' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg bg-slate-900/90 p-2.5 ring-1 ring-slate-800">
              <span className="text-[11px] text-slate-300">
                {activeScenarioId
                  ? 'Failure / Test Scenario Active'
                  : 'Nominal Flight Envelope (No Injected Faults)'}
              </span>
              {activeScenarioId && (
                <button
                  type="button"
                  onClick={onClearFailures}
                  className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-1 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Clear Faults
                </button>
              )}
            </div>

            {configScenarios.map((sc) => {
              const isActive = sc.id === activeScenarioId;
              const sevStyle =
                sc.severity === 'critical'
                  ? 'bg-red-500/15 text-red-300 ring-red-500/35'
                  : sc.severity === 'caution'
                    ? 'bg-amber-500/15 text-amber-300 ring-amber-500/35'
                    : 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/35';

              return (
                <div
                  key={sc.id}
                  className={`rounded-xl border p-3 transition ${
                    isActive
                      ? 'border-cyan-400/60 bg-cyan-950/25'
                      : 'border-slate-800 bg-slate-900/65 hover:border-slate-700'
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-100">{sc.title}</h3>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ring-1 ${sevStyle}`}>
                      {sc.severity}
                    </span>
                  </div>
                  <p className="mb-1.5 text-[11px] text-slate-300">{sc.summary}</p>
                  <p className="mb-2.5 rounded-lg bg-slate-950/70 p-2 text-[10.5px] text-slate-400">
                    <strong className="text-cyan-300">Engineering Insight:</strong> {sc.engineeringTakeaway}
                  </p>
                  <button
                    type="button"
                    onClick={() => onLaunchScenario(sc)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-500/20 py-1.5 text-xs font-semibold text-cyan-200 ring-1 ring-cyan-500/40 hover:bg-cyan-500/30"
                  >
                    <PlayCircle className="h-3.5 w-3.5" />
                    Run Scenario in 3D Simulator
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'guide' && (
          <div className="space-y-4">
            <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
                Architecture Overview
              </h3>
              <p className="mb-2.5 leading-relaxed text-slate-300">{chapter.overview}</p>
              <ul className="space-y-1 pl-4 list-disc text-[11px] text-slate-300">
                {chapter.architectureNotes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </section>

            <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                Propulsion & Transition Mechanism
              </h3>
              <div className="space-y-2 text-[11px]">
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <span className="font-semibold text-slate-200">Propulsion Layout: </span>
                  <span className="text-slate-300">{chapter.propulsionArrangement}</span>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <span className="font-semibold text-slate-200">Transition Logic: </span>
                  <span className="text-slate-300">{chapter.transitionMechanism}</span>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                Governing Equations & Live Values
              </h3>
              <div className="space-y-2">
                {chapter.equations.map((eq, i) => (
                  <div key={i} className="rounded-lg bg-slate-950/80 p-2.5 ring-1 ring-slate-800">
                    <div className="text-[11px] font-semibold text-slate-200">{eq.title}</div>
                    <div className="my-1 font-mono text-xs font-bold text-cyan-300">{eq.formula}</div>
                    <div className="text-[10.5px] text-slate-400">{eq.notes}</div>
                  </div>
                ))}
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-1.5 tabular-nums text-[10.5px]">
                <div className="rounded bg-slate-950 p-1.5 text-slate-300">
                  Weight: <strong className="text-amber-300">{physics.weightN.toFixed(0)} N</strong>
                </div>
                <div className="rounded bg-slate-950 p-1.5 text-slate-300">
                  Dynamic Press q: <strong className="text-cyan-300">{physics.dynamicPressurePa.toFixed(0)} Pa</strong>
                </div>
                <div className="rounded bg-slate-950 p-1.5 text-slate-300">
                  Wing Lift L: <strong className="text-emerald-300">{physics.wingLiftN.toFixed(0)} N</strong>
                </div>
                <div className="rounded bg-slate-950 p-1.5 text-slate-300">
                  Hover Req Thrust: <strong className="text-cyan-300">{physics.requiredHoverThrustN.toFixed(0)} N</strong>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                Flight Operating Modes
              </h3>
              <div className="space-y-1.5">
                {chapter.flightModesGuide.map((fm, i) => (
                  <div key={i} className="rounded-lg bg-slate-950/70 p-2 text-[11px]">
                    <span className="font-semibold text-cyan-300">{fm.mode}: </span>
                    <span className="text-slate-300">{fm.behavior}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === 'blackbox' && (
          <div className="space-y-3">
            {blackBox.crashCause && (
              <div className="rounded-xl border border-red-500/50 bg-red-950/40 p-3 text-red-200">
                <div className="mb-1 flex items-center gap-1.5 font-bold text-red-300">
                  <AlertTriangle className="h-4 w-4" />
                  BLACK BOX CRASH INVESTIGATION REPORT
                </div>
                <p className="text-xs">{blackBox.crashCause}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 tabular-nums">
              <div className="rounded-lg bg-slate-900 p-2.5 ring-1 ring-slate-800">
                <div className="text-[10px] text-slate-400">Flight Duration</div>
                <div className="text-sm font-bold text-slate-100">{blackBox.durationSec.toFixed(1)} s</div>
              </div>
              <div className="rounded-lg bg-slate-900 p-2.5 ring-1 ring-slate-800">
                <div className="text-[10px] text-slate-400">Max Airspeed</div>
                <div className="text-sm font-bold text-cyan-300">{blackBox.maxAirspeedKmh.toFixed(1)} km/h</div>
              </div>
              <div className="rounded-lg bg-slate-900 p-2.5 ring-1 ring-slate-800">
                <div className="text-[10px] text-slate-400">Max Sink Rate</div>
                <div className="text-sm font-bold text-amber-300">{blackBox.maxSinkRateMs.toFixed(2)} m/s</div>
              </div>
              <div className="rounded-lg bg-slate-900 p-2.5 ring-1 ring-slate-800">
                <div className="text-[10px] text-slate-400">Peak Vertical Deficit</div>
                <div className="text-sm font-bold text-red-300">{blackBox.maxImbalanceN.toFixed(0)} N</div>
              </div>
              <div className="rounded-lg bg-slate-900 p-2.5 ring-1 ring-slate-800">
                <div className="text-[10px] text-slate-400">Time in Stall</div>
                <div className="text-sm font-bold text-red-400">{blackBox.stallDurationSec.toFixed(1)} s</div>
              </div>
              <div className="rounded-lg bg-slate-900 p-2.5 ring-1 ring-slate-800">
                <div className="text-[10px] text-slate-400">Peak Electrical Power</div>
                <div className="text-sm font-bold text-emerald-300">{blackBox.peakElectricalPowerKw.toFixed(2)} kW</div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Flight Event Recorder ({blackBox.entries.length})
              </div>
              <div className="max-h-72 space-y-1 overflow-y-auto tabular-nums">
                {blackBox.entries.length === 0 ? (
                  <p className="text-[11px] text-slate-500">No notable flight events logged yet.</p>
                ) : (
                  blackBox.entries
                    .slice()
                    .reverse()
                    .map((entry, idx) => (
                      <div
                        key={idx}
                        className={`rounded-md px-2 py-1.5 text-[10.5px] ${
                          entry.severity === 'critical'
                            ? 'bg-red-950/40 text-red-200'
                            : entry.severity === 'warn'
                              ? 'bg-amber-950/35 text-amber-200'
                              : 'bg-slate-950/70 text-slate-300'
                        }`}
                      >
                        <div className="flex justify-between font-semibold">
                          <span>T+{entry.timeSec.toFixed(1)}s · {entry.flightMode}</span>
                          <span>{entry.airspeedKmh.toFixed(0)} km/h · {entry.altitudeM.toFixed(1)} m</span>
                        </div>
                        <div>{entry.event}</div>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
