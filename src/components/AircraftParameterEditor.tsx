import React, { useState } from 'react';
import { RotateCcw, Sliders, X } from 'lucide-react';
import { PARAMETER_METADATA } from '../data/aircraftConfigurations';
import { AircraftParameters, ParameterSource } from '../types/aircraft';

interface AircraftParameterEditorProps {
  open: boolean;
  onClose: () => void;
  params: AircraftParameters;
  modifiedKeys: Set<string>;
  onUpdateParam: (key: keyof AircraftParameters, value: number) => void;
  onResetDefaults: () => void;
}

const SOURCE_STYLE: Record<ParameterSource, string> = {
  reference: 'bg-cyan-500/15 text-cyan-300 ring-cyan-500/35',
  'user-defined': 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/35',
  assumed: 'bg-amber-500/15 text-amber-300 ring-amber-500/35',
  estimated: 'bg-purple-500/15 text-purple-300 ring-purple-500/35',
};

export const AircraftParameterEditor: React.FC<AircraftParameterEditorProps> = ({
  open,
  onClose,
  params,
  modifiedKeys,
  onUpdateParam,
  onResetDefaults,
}) => {
  const [filterText, setFilterText] = useState('');

  if (!open) return null;

  const visibleMeta = PARAMETER_METADATA.filter((m) => {
    if (m.configs && !m.configs.includes(params.configId)) return false;
    if (filterText.trim()) {
      return m.label.toLowerCase().includes(filterText.toLowerCase());
    }
    return true;
  });

  const weightN = params.massKg * params.gravityMs2;

  return (
    <div className="fixed inset-y-0 left-0 z-40 flex w-full max-w-md flex-col border-r border-slate-800 bg-slate-950/98 shadow-2xl backdrop-blur-lg">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-emerald-400" />
          <div>
            <h2 className="text-sm font-bold text-slate-100">
              Aircraft Parameters — <span className="text-cyan-300">{params.shortName}</span>
            </h2>
            <p className="text-[11px] text-slate-400">
              Live Weight: {(weightN).toFixed(0)} N · AR:{' '}
              {((params.wingspanM * params.wingspanM) / params.wingAreaM2).toFixed(1)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Filter + Reset */}
      <div className="flex items-center gap-2 border-b border-slate-800 bg-slate-900/60 px-4 py-2">
        <input
          type="text"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder="Filter parameters..."
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={onResetDefaults}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
        >
          <RotateCcw className="h-3 w-3" />
          Defaults
        </button>
      </div>

      {/* Parameter Controls */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-4 text-xs">
        {visibleMeta.map((meta, idx) => {
          const rawVal = params[meta.key];
          const numVal = typeof rawVal === 'number' ? rawVal : 0;
          const isModified = modifiedKeys.has(meta.key);
          const source: ParameterSource = isModified ? 'user-defined' : meta.source;

          return (
            <div
              key={`${meta.key}-${idx}`}
              className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5"
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-200">{meta.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold uppercase ring-1 ${SOURCE_STYLE[source]}`}
                >
                  {source}
                </span>
              </div>

              <p className="mb-2 text-[10.5px] text-slate-400">{meta.description}</p>

              <div className="flex items-center gap-2.5">
                <input
                  type="range"
                  min={meta.min}
                  max={meta.max}
                  step={meta.step}
                  value={numVal}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      onUpdateParam(meta.key, Math.min(meta.max, Math.max(meta.min, v)));
                    }
                  }}
                  className="aero-slider flex-1"
                />
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={meta.min}
                    max={meta.max}
                    step={meta.step}
                    value={Number(numVal.toFixed(3))}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) {
                        onUpdateParam(meta.key, Math.min(meta.max, Math.max(meta.min, v)));
                      }
                    }}
                    className="w-16 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-right tabular-nums text-xs font-semibold text-cyan-300 focus:border-cyan-500 focus:outline-none"
                  />
                  <span className="w-9 text-[10px] text-slate-400">{meta.unit}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
