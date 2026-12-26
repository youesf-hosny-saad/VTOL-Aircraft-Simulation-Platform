import React from 'react';
import { AlertOctagon, BatteryCharging, Gauge, Wind } from 'lucide-react';
import { AircraftParameters } from '../types/aircraft';
import { PhysicsOutput } from '../types/physics';

interface TelemetryPanelProps {
  physics: PhysicsOutput;
  params: AircraftParameters;
}

export const TelemetryPanel: React.FC<TelemetryPanelProps> = ({ physics, params }) => {
  const imbColor =
    Math.abs(physics.verticalForceImbalanceN) < physics.weightN * 0.05
      ? 'text-emerald-400'
      : physics.verticalForceImbalanceN < 0
        ? 'text-amber-400'
        : 'text-cyan-300';

  return (
    <aside className="flex h-full flex-col gap-2.5 overflow-y-auto p-3 text-xs">
      {/* Active Warnings Banner */}
      {physics.warnings.length > 0 && (
        <div className="rounded-lg border border-red-500/40 bg-red-950/50 p-2 text-[11px] text-red-200">
          <div className="mb-1 flex items-center gap-1.5 font-bold text-red-300">
            <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
            <span>FLIGHT ALERTS</span>
          </div>
          <ul className="space-y-0.5 pl-4 list-disc">
            {physics.warnings.slice(0, 3).map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Primary Flight Kinematics */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Gauge className="h-3.5 w-3.5 text-cyan-400" />
            Flight Kinematics
          </span>
          <span className="tabular-nums text-[11px] font-medium text-slate-400">
            T+ {physics.simTimeSec.toFixed(1)} s
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 tabular-nums">
          <div className="rounded-lg bg-slate-950/70 p-2 ring-1 ring-slate-800/80">
            <div className="text-[10px] text-slate-400">Airspeed</div>
            <div className="text-base font-bold text-cyan-300">
              {physics.airspeedKmh.toFixed(1)} <span className="text-[10px] font-normal text-slate-400">km/h</span>
            </div>
            <div className="text-[10px] text-slate-500">{physics.airspeedMs.toFixed(1)} m/s</div>
          </div>

          <div className="rounded-lg bg-slate-950/70 p-2 ring-1 ring-slate-800/80">
            <div className="text-[10px] text-slate-400">Altitude / VSI</div>
            <div className="text-base font-bold text-slate-100">
              {physics.altitudeM.toFixed(1)} <span className="text-[10px] font-normal text-slate-400">m</span>
            </div>
            <div
              className={`text-[10px] ${
                physics.verticalVelocityMs < -2.5 ? 'text-amber-400' : 'text-slate-400'
              }`}
            >
              Vz: {physics.verticalVelocityMs >= 0 ? '+' : ''}
              {physics.verticalVelocityMs.toFixed(2)} m/s
            </div>
          </div>

          <div className="rounded-lg bg-slate-950/70 p-1.5 ring-1 ring-slate-800/80">
            <div className="text-[10px] text-slate-400">Attitude (P / R / Y)</div>
            <div className="font-semibold text-slate-200">
              {physics.pitchDeg.toFixed(1)}° / {physics.rollDeg.toFixed(1)}° / {physics.yawDeg.toFixed(0)}°
            </div>
          </div>

          <div className="rounded-lg bg-slate-950/70 p-1.5 ring-1 ring-slate-800/80">
            <div className="text-[10px] text-slate-400">
              {physics.configId === 'tilt-wing'
                ? 'Wing Tilt Angle'
                : physics.configId === 'tilt-rotor'
                  ? 'Nacelle Tilt'
                  : 'Transition Mode'}
            </div>
            <div className="font-semibold text-amber-300">
              {physics.configId === 'tilt-wing'
                ? `${physics.wingAngleDeg.toFixed(1)}° (${physics.wingAngularVelDegS.toFixed(1)}°/s)`
                : physics.configId === 'tilt-rotor'
                  ? `${physics.nacelleAngleDeg.toFixed(1)}° (L:${physics.leftNacelleAngleDeg.toFixed(0)} R:${physics.rightNacelleAngleDeg.toFixed(0)})`
                  : `${physics.transitionProgressPct.toFixed(0)}% Wing-Borne`}
            </div>
          </div>
        </div>
      </section>

      {/* Force Equilibrium & Aerodynamics */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Wind className="h-3.5 w-3.5 text-emerald-400" />
            Force Balance & Aero
          </span>
          <span className="tabular-nums text-[11px] font-semibold text-cyan-300">
            TWR {physics.thrustToWeightRatio.toFixed(2)}
          </span>
        </div>

        <div className="space-y-1.5 tabular-nums">
          <div className="flex justify-between text-[11px]">
            <span className="text-amber-300">Aircraft Weight (W)</span>
            <span className="font-semibold text-slate-100">{physics.weightN.toFixed(0)} N</span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span className="text-emerald-400">Wing Lift (L)</span>
            <span className="font-semibold text-emerald-300">
              {physics.wingLiftN.toFixed(0)} N ({physics.liftTransferPct.toFixed(0)}%)
            </span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span className="text-cyan-300">Vertical Rotor Thrust (Tv)</span>
            <span className="font-semibold text-cyan-200">{physics.totalVerticalThrustN.toFixed(0)} N</span>
          </div>
          <div className="flex justify-between border-t border-slate-800 pt-1 text-[11px]">
            <span className="text-slate-300">Vertical Imbalance (ΣFz)</span>
            <span className={`font-bold ${imbColor}`}>
              {physics.verticalForceImbalanceN >= 0 ? '+' : ''}
              {physics.verticalForceImbalanceN.toFixed(0)} N
            </span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span className="text-sky-300">Forward Thrust / Drag</span>
            <span className="font-semibold text-slate-200">
              {physics.totalForwardThrustN.toFixed(0)} N / <span className="text-red-400">{physics.aerodynamicDragN.toFixed(0)} N</span>
            </span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-400">CL / CD / L:D</span>
            <span className="font-medium text-slate-200">
              {physics.cl.toFixed(2)} / {physics.cd.toFixed(3)} / {physics.liftToDragRatio.toFixed(1)}
            </span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-400">Eff. AoA / Stall Margin</span>
            <span
              className={`font-semibold ${
                physics.isStalled
                  ? 'text-red-400'
                  : physics.stallMarginDeg < 3.5
                    ? 'text-amber-400'
                    : 'text-emerald-300'
              }`}
            >
              {physics.effectiveAoADeg.toFixed(1)}° ({physics.stallMarginDeg >= 0 ? '+' : ''}
              {physics.stallMarginDeg.toFixed(1)}° margin)
            </span>
          </div>
        </div>

        {/* Transition Progress & Stability Bars */}
        <div className="mt-2.5 space-y-2">
          <div>
            <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
              <span>Transition Progress</span>
              <span className="tabular-nums font-semibold text-cyan-300">
                {physics.transitionProgressPct.toFixed(0)}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-100"
                style={{ width: `${Math.min(100, Math.max(0, physics.transitionProgressPct))}%` }}
              />
            </div>
          </div>

          <div>
            <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
              <span>Control Authority (Propulsion vs Aero)</span>
              <span className="tabular-nums font-semibold text-slate-200">
                {physics.controlAuthority.propulsionAuthorityPct}% / {physics.controlAuthority.aerodynamicAuthorityPct}%
              </span>
            </div>
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-cyan-400 transition-all duration-100"
                style={{ width: `${physics.controlAuthority.propulsionAuthorityPct}%` }}
                title="Propulsion RPM / Mixing Authority"
              />
              <div
                className="h-full bg-emerald-400 transition-all duration-100"
                style={{ width: `${physics.controlAuthority.aerodynamicAuthorityPct}%` }}
                title="Aerodynamic Control Surface Authority"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Power & Battery */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <BatteryCharging className="h-3.5 w-3.5 text-amber-400" />
            Propulsion Power
          </span>
          <span className="tabular-nums text-[11px] font-semibold text-emerald-300">
            SoC {physics.batteryRemainingPct.toFixed(1)}%
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 tabular-nums text-[11px]">
          <div className="rounded bg-slate-950/60 px-2 py-1">
            <div className="text-[10px] text-slate-400">Induced Power</div>
            <div className="font-semibold text-cyan-300">
              {(physics.totalInducedPowerW / 1000).toFixed(2)} kW
            </div>
          </div>
          <div className="rounded bg-slate-950/60 px-2 py-1">
            <div className="text-[10px] text-slate-400">Electrical Input</div>
            <div className="font-semibold text-amber-300">
              {(physics.totalElectricalPowerW / 1000).toFixed(2)} kW
            </div>
          </div>
          <div className="rounded bg-slate-950/60 px-2 py-1">
            <div className="text-[10px] text-slate-400">Disk Loading (Avg)</div>
            <div className="font-semibold text-slate-200">
              {physics.avgDiskLoadingNm2.toFixed(0)} N/m²
            </div>
          </div>
          <div className="rounded bg-slate-950/60 px-2 py-1">
            <div className="text-[10px] text-slate-400">Bus Current ({params.batteryVoltageV}V)</div>
            <div className="font-semibold text-slate-200">{physics.batteryCurrentA.toFixed(1)} A</div>
          </div>
        </div>
      </section>

      {/* Individual Motor Telemetry */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Individual Motor Units ({physics.motors.length})
          </span>
          <span className="text-[10px] text-slate-500">Stability {physics.transitionStabilityIndex}%</span>
        </div>

        <div className="space-y-1.5 tabular-nums">
          {physics.motors.map((m) => {
            const loadPct = m.maxThrustN > 0 ? Math.min(100, (m.thrustN / m.maxThrustN) * 100) : 0;
            const degraded = m.healthFactor < 0.85;
            return (
              <div
                key={m.id}
                className={`rounded-lg px-2 py-1.5 ring-1 ${
                  degraded
                    ? 'bg-red-950/35 ring-red-500/40'
                    : 'bg-slate-950/60 ring-slate-800/80'
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-200">
                    {m.label}{' '}
                    <span className="text-[9px] uppercase text-slate-500">
                      [{m.role === 'cruise' ? 'FWD' : m.tiltDeg > 5 ? `${m.tiltDeg.toFixed(0)}°` : 'VERT'}]
                    </span>
                  </span>
                  <span className={degraded ? 'font-bold text-red-400' : 'font-semibold text-cyan-300'}>
                    {m.thrustN.toFixed(0)} N · {m.rpm.toFixed(0)} RPM
                  </span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all duration-75 ${
                      degraded
                        ? 'bg-red-500'
                        : m.role === 'cruise'
                          ? 'bg-sky-400'
                          : 'bg-cyan-400'
                    }`}
                    style={{ width: `${loadPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </aside>
  );
};
