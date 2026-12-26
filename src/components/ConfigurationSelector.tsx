import React from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  GitCompare,
  Sliders,
  XCircle,
} from 'lucide-react';
import { AIRCRAFT_CONFIGURATIONS } from '../data/aircraftConfigurations';
import { AircraftConfigId, FlightMode } from '../types/aircraft';

interface ConfigurationSelectorProps {
  activeConfig: AircraftConfigId;
  onSelectConfig: (id: AircraftConfigId) => void;
  flightMode: FlightMode;
  isRunning: boolean;
  crashed: boolean;
  isStalled: boolean;
  warningCount: number;
  activeScenarioTitle: string | null;
  onOpenComparison: () => void;
  onOpenParams: () => void;
  onOpenGuide: () => void;
}

const CONFIG_ORDER: AircraftConfigId[] = [
  'lift-cruise',
  'quadplane',
  'tilt-rotor',
  'tilt-wing',
];

function ConfigMiniIcon({ id }: { id: AircraftConfigId }) {
  switch (id) {
    case 'lift-cruise':
      return (
        <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
          <line x1="3" y1="10" x2="24" y2="10" />
          <line x1="12" y1="3" x2="12" y2="17" />
          <circle cx="8" cy="5" r="2" />
          <circle cx="16" cy="5" r="2" />
          <circle cx="8" cy="15" r="2" />
          <circle cx="16" cy="15" r="2" />
          <line x1="25" y1="7" x2="25" y2="13" strokeWidth="2" />
        </svg>
      );
    case 'quadplane':
      return (
        <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
          <line x1="4" y1="10" x2="23" y2="10" />
          <line x1="14" y1="3" x2="14" y2="17" />
          <circle cx="7" cy="4.5" r="2.2" />
          <circle cx="20" cy="4.5" r="2.2" />
          <circle cx="7" cy="15.5" r="2.2" />
          <circle cx="20" cy="15.5" r="2.2" />
          <line x1="3" y1="7" x2="3" y2="13" strokeWidth="2" />
        </svg>
      );
    case 'tilt-rotor':
      return (
        <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
          <line x1="5" y1="10" x2="23" y2="10" />
          <line x1="14" y1="4" x2="14" y2="16" />
          <rect x="3" y="2.5" width="4" height="3" rx="1" />
          <rect x="3" y="14.5" width="4" height="3" rx="1" />
          <path d="M5 1.5v5M5 13.5v5" />
        </svg>
      );
    case 'tilt-wing':
      return (
        <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
          <line x1="4" y1="10" x2="24" y2="10" />
          <path d="M11 4 L17 16" strokeWidth="2.4" />
          <circle cx="11.5" cy="5" r="1.8" />
          <circle cx="16.5" cy="15" r="1.8" />
          <circle cx="14" cy="10" r="1.6" fill="currentColor" />
        </svg>
      );
  }
}

export const ConfigurationSelector: React.FC<ConfigurationSelectorProps> = ({
  activeConfig,
  onSelectConfig,
  flightMode,
  isRunning,
  crashed,
  isStalled,
  warningCount,
  activeScenarioTitle,
  onOpenComparison,
  onOpenParams,
  onOpenGuide,
}) => {
  const modeLabel = flightMode.replace(/_/g, ' ');

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-950/95 px-3 py-2 backdrop-blur-md">
      {/* Brand + Status */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/35">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-wide text-slate-100">
              AERO-VTOL <span className="text-cyan-400">SIM</span>
            </h1>
            <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Multi-Configuration Flight Lab
            </p>
          </div>
        </div>

        {/* Status Pill */}
        <div className="hidden items-center gap-1.5 sm:flex">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${
              crashed
                ? 'bg-red-500/20 text-red-300 ring-1 ring-red-500/40'
                : isStalled
                  ? 'bg-red-500/20 text-red-300 ring-1 ring-red-500/40 animate-pulse'
                  : warningCount > 0
                    ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                    : isRunning
                      ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35'
                      : 'bg-slate-800 text-slate-300 ring-1 ring-slate-700'
            }`}
          >
            {crashed ? (
              <XCircle className="h-3 w-3" />
            ) : isStalled || warningCount > 0 ? (
              <AlertTriangle className="h-3 w-3" />
            ) : (
              <span className={`h-1.5 w-1.5 rounded-full ${isRunning ? 'bg-emerald-400' : 'bg-slate-400'}`} />
            )}
            {crashed ? 'CRASHED' : !isRunning ? 'PAUSED' : modeLabel}
          </span>

          {activeScenarioTitle && (
            <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300 ring-1 ring-amber-500/30">
              Scenario: {activeScenarioTitle}
            </span>
          )}
        </div>
      </div>

      {/* 4-Configuration Architecture Switcher */}
      <nav aria-label="Aircraft Configuration Selector" className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-900/90 p-1 ring-1 ring-slate-800">
        {CONFIG_ORDER.map((id) => {
          const cfg = AIRCRAFT_CONFIGURATIONS[id];
          const active = id === activeConfig;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectConfig(id)}
              title={cfg.tagline}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                active
                  ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/60 shadow-sm shadow-cyan-500/20'
                  : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
              }`}
            >
              <ConfigMiniIcon id={id} />
              <span>{cfg.shortName}</span>
            </button>
          );
        })}
      </nav>

      {/* Engineering Modals / Drawers */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenComparison}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 ring-1 ring-slate-700 hover:bg-slate-800 hover:ring-cyan-500/40"
        >
          <GitCompare className="h-3.5 w-3.5 text-cyan-400" />
          <span className="hidden md:inline">Compare</span>
        </button>

        <button
          type="button"
          onClick={onOpenParams}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 ring-1 ring-slate-700 hover:bg-slate-800 hover:ring-cyan-500/40"
        >
          <Sliders className="h-3.5 w-3.5 text-emerald-400" />
          <span className="hidden md:inline">Parameters</span>
        </button>

        <button
          type="button"
          onClick={onOpenGuide}
          className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600/20 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 ring-1 ring-cyan-500/45 hover:bg-cyan-600/30"
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>Guide & Scenarios</span>
        </button>
      </div>
    </header>
  );
};
