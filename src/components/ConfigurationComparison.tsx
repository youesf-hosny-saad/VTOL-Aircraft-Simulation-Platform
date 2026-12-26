import React, { useMemo, useState } from 'react';
import { GitCompare, X } from 'lucide-react';
import { computeComparisonMetrics } from '../physics/flightDynamics';
import { AircraftConfigId, AircraftParameters } from '../types/aircraft';

interface ConfigurationComparisonProps {
  open: boolean;
  onClose: () => void;
  allParams: Record<AircraftConfigId, AircraftParameters>;
  activeConfig: AircraftConfigId;
  onSelectConfig: (id: AircraftConfigId) => void;
}

const ORDER: AircraftConfigId[] = ['lift-cruise', 'quadplane', 'tilt-rotor', 'tilt-wing'];

export const ConfigurationComparison: React.FC<ConfigurationComparisonProps> = ({
  open,
  onClose,
  allParams,
  activeConfig,
  onSelectConfig,
}) => {
  const [normalizeWeight, setNormalizeWeight] = useState(false);

  const metrics = useMemo(() => {
    return ORDER.map((id) => {
      const base = allParams[id];
      const p = normalizeWeight
        ? { ...base, massKg: 122.32 } // 1,200 N reference weight normalization
        : base;
      return computeComparisonMetrics(p);
    });
  }, [allParams, normalizeWeight]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <GitCompare className="h-5 w-5 text-cyan-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                VTOL Architecture Comparison Matrix
              </h2>
              <p className="text-[11px] text-slate-400">
                Momentum-theory hover power, cruise drag, disk loading, and transition complexity across all four architectures
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg bg-slate-950 px-3 py-1.5 text-xs text-slate-300 ring-1 ring-slate-800">
              <input
                type="checkbox"
                checked={normalizeWeight}
                onChange={(e) => setNormalizeWeight(e.target.checked)}
                className="accent-cyan-400"
              />
              <span>Normalize to 1,200 N Reference Weight</span>
            </label>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Comparison Table */}
        <div className="flex-1 overflow-auto p-4">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-4">Engineering Metric</th>
                {metrics.map((m) => (
                  <th key={m.configId} className="px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={m.configId === activeConfig ? 'text-cyan-300 font-bold' : 'text-slate-200 font-bold'}>
                        {m.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectConfig(m.configId);
                          onClose();
                        }}
                        className="rounded bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-300 ring-1 ring-cyan-500/35 hover:bg-cyan-500/25"
                      >
                        {m.configId === activeConfig ? 'Active' : 'Load'}
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 tabular-nums">
              <tr>
                <td className="py-2 pr-4 font-medium text-slate-300">Propulsion Architecture</td>
                {metrics.map((m) => (
                  <td key={m.configId} className="px-3 py-2 text-slate-200">{m.motorLayout}</td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-medium text-slate-300">Transition Mechanism</td>
                {metrics.map((m) => (
                  <td key={m.configId} className="px-3 py-2 text-slate-200">{m.transitionMechanism}</td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-medium text-slate-300">Aircraft Weight (W)</td>
                {metrics.map((m) => (
                  <td key={m.configId} className="px-3 py-2 font-semibold text-amber-300">{m.weightN.toFixed(0)} N</td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-medium text-slate-300">Wing Area / Wing Loading</td>
                {metrics.map((m) => (
                  <td key={m.configId} className="px-3 py-2 text-slate-200">
                    {m.wingAreaM2.toFixed(2)} m² · {m.wingLoadingNm2.toFixed(0)} N/m²
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-medium text-slate-300">Hover Disk Loading (DL)</td>
                {metrics.map((m) => (
                  <td key={m.configId} className="px-3 py-2 font-semibold text-cyan-300">
                    {m.diskLoadingHoverNm2.toFixed(0)} N/m²
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-medium text-slate-300">Hover Induced Power (Est.)</td>
                {metrics.map((m) => (
                  <td key={m.configId} className="px-3 py-2 text-cyan-200">
                    {m.hoverInducedPowerKw.toFixed(2)} kW
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-medium text-slate-300">Hover Electrical Power (Est.)</td>
                {metrics.map((m) => (
                  <td key={m.configId} className="px-3 py-2 font-semibold text-amber-300">
                    {m.hoverElectricalPowerKw.toFixed(2)} kW
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-medium text-slate-300">Design Cruise Speed</td>
                {metrics.map((m) => (
                  <td key={m.configId} className="px-3 py-2 font-semibold text-emerald-300">
                    {m.cruiseSpeedKmh} km/h
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-medium text-slate-300">Cruise Drag / Cruise Elec Power</td>
                {metrics.map((m) => (
                  <td key={m.configId} className="px-3 py-2 text-slate-200">
                    {m.cruiseDragN.toFixed(0)} N · <span className="text-emerald-300">{m.cruiseElectricalPowerKw.toFixed(2)} kW</span>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-medium text-slate-300">Reference Stall Speed</td>
                {metrics.map((m) => (
                  <td key={m.configId} className="px-3 py-2 text-slate-200">{m.stallSpeedKmh} km/h</td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-medium text-slate-300">Transition Complexity</td>
                {metrics.map((m) => (
                  <td key={m.configId} className="px-3 py-2 text-slate-300">{m.transitionComplexity}</td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-medium text-slate-300">Control-System Complexity</td>
                {metrics.map((m) => (
                  <td key={m.configId} className="px-3 py-2 text-slate-300">{m.controlComplexity}</td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-medium text-slate-300">Aerodynamic Characteristics</td>
                {metrics.map((m) => (
                  <td key={m.configId} className="px-3 py-2 text-[11px] text-slate-400">{m.aerodynamicSummary}</td>
                ))}
              </tr>
            </tbody>
          </table>

          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-[11px] text-slate-400">
            <strong className="text-slate-200">Methodology Note:</strong> Hover induced power is calculated via momentum theory{' '}
            <code className="text-cyan-300">P_i = N · (W/N)^(3/2) / √(2ρA)</code>, demonstrating why large-diameter Tilt-Rotor proprotors achieve lower disk loading and lower hover power than compact multirotor lift props, whereas Tilt-Wing eliminates stopped-rotor cruise drag and delays transition stall through blown-wing slipstream.
          </div>
        </div>
      </div>
    </div>
  );
};
