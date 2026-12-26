import React, { useEffect, useMemo, useRef, useState } from 'react';
import { sampleConfigurationTransitionCurve } from '../physics/flightDynamics';
import { AircraftParameters } from '../types/aircraft';
import { PhysicsOutput } from '../types/physics';

interface LiftCurveChartProps {
  params: AircraftParameters;
  physics: PhysicsOutput;
  aoaDeg: number;
  height: number; // total pixel height available for the panel
  onChangeTargetSpeedMs: (speedMs: number) => void;
}

const LEGEND = [
  { label: 'Wing Lift', color: '#22c55e' },
  { label: 'Vert Thrust', color: '#22d3ee' },
  { label: 'Total Support', color: '#6ee7b7' },
  { label: 'Weight', color: '#f59e0b' },
  { label: 'Drag', color: '#ef4444' },
  { label: 'Fwd Thrust', color: '#38bdf8' },
];

export const LiftCurveChart: React.FC<LiftCurveChartProps> = ({
  params,
  physics,
  aoaDeg,
  height,
  onChangeTargetSpeedMs,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [width, setWidth] = useState(600);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 600;
      setWidth(Math.max(240, Math.floor(w)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const curve = useMemo(() => sampleConfigurationTransitionCurve(params, aoaDeg, 4), [params, aoaDeg]);

  const W = width;
  const H = Math.max(90, height - 46);
  const padL = 46;
  const padR = 14;
  const padT = 12;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxKmh = params.maxAirspeedKmh;
  const curveMax = Math.max(...curve.map((p) => Math.max(p.totalVerticalForceN, p.verticalThrustN)));
  const maxForceN = Math.max(physics.weightN * 1.5, Math.min(curveMax, physics.weightN * 2.2));

  const toX = (kmh: number) => padL + (Math.min(maxKmh, Math.max(0, kmh)) / maxKmh) * plotW;
  const toY = (f: number) => padT + plotH - (Math.min(maxForceN, Math.max(0, f)) / maxForceN) * plotH;
  const path = (get: (p: (typeof curve)[number]) => number) =>
    curve.map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.speedKmh).toFixed(1)},${toY(get(p)).toFixed(1)}`).join(' ');

  const handlePointer = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const norm = Math.min(1, Math.max(0, (clientX - rect.left - padL) / plotW));
    onChangeTargetSpeedMs((norm * maxKmh) / 3.6);
  };

  const [cMin, cMax] = params.stallCorridorKmh;
  const liveX = toX(physics.airspeedKmh);
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div ref={wrapRef} className="flex h-full flex-col rounded-xl border border-slate-800 bg-slate-900/80 px-2.5 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <h3 className="truncate text-xs font-semibold text-slate-200">
            Lift & Force Transition Curve — <span className="text-cyan-300">{params.shortName}</span>
          </h3>
          <p className="text-[10px] text-slate-400">Click / drag to set target airspeed · AoA {aoaDeg.toFixed(1)}°</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          {LEGEND.map((l) => (
            <span key={l.label} className="flex items-center gap-1" style={{ color: l.color }}>
              <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
              {l.label}
            </span>
          ))}
        </div>
      </div>

      <svg
        ref={svgRef}
        width={W}
        height={H}
        className="mt-1 block cursor-crosshair select-none touch-none"
        onPointerDown={(e) => {
          setDragging(true);
          e.currentTarget.setPointerCapture(e.pointerId);
          handlePointer(e.clientX);
        }}
        onPointerMove={(e) => dragging && handlePointer(e.clientX)}
        onPointerUp={(e) => {
          setDragging(false);
          e.currentTarget.releasePointerCapture(e.pointerId);
        }}
      >
        <rect x={toX(cMin)} y={padT} width={Math.max(2, toX(cMax) - toX(cMin))} height={plotH} fill="rgba(245,158,11,0.08)" />
        <text x={toX(cMin) + 4} y={padT + 11} fill="#fbbf24" fontSize="10" opacity="0.85">
          Transition corridor {cMin}–{cMax} km/h
        </text>

        {ticks.map((f) => {
          const y = padT + plotH * (1 - f);
          return (
            <g key={`y${f}`}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(148,163,184,0.14)" />
              <text x={padL - 6} y={y + 3} textAnchor="end" fill="#64748b" fontSize="10">
                {Math.round(maxForceN * f)}
              </text>
            </g>
          );
        })}
        {ticks.map((f) => {
          const kmh = Math.round(maxKmh * f);
          const x = toX(kmh);
          return (
            <g key={`x${f}`}>
              <line x1={x} y1={padT} x2={x} y2={padT + plotH} stroke="rgba(148,163,184,0.1)" />
              <text x={x} y={H - 6} textAnchor="middle" fill="#64748b" fontSize="10">
                {kmh} km/h
              </text>
            </g>
          );
        })}

        <line
          x1={toX(params.referenceStallSpeedKmh)}
          y1={padT}
          x2={toX(params.referenceStallSpeedKmh)}
          y2={padT + plotH}
          stroke="#f59e0b"
          strokeDasharray="3 3"
          opacity="0.6"
        />
        <line x1={padL} y1={toY(physics.weightN)} x2={W - padR} y2={toY(physics.weightN)} stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="6 3" />

        <path d={path((p) => p.totalVerticalForceN)} fill="none" stroke="#6ee7b7" strokeWidth="1.3" strokeDasharray="2 2" opacity="0.8" />
        <path d={path((p) => p.forwardThrustN)} fill="none" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="5 2" />
        <path d={path((p) => p.dragN)} fill="none" stroke="#ef4444" strokeWidth="1.6" />
        <path d={path((p) => p.verticalThrustN)} fill="none" stroke="#22d3ee" strokeWidth="2.2" />
        <path d={path((p) => p.wingLiftN)} fill="none" stroke="#22c55e" strokeWidth="2.2" />

        <line x1={liveX} y1={padT} x2={liveX} y2={padT + plotH} stroke="#e2e8f0" opacity="0.55" />
        <circle cx={liveX} cy={toY(physics.wingLiftN)} r="4.5" fill="#22c55e" stroke="#020617" strokeWidth="1.5" />
        <circle cx={liveX} cy={toY(physics.totalVerticalThrustN)} r="4.5" fill="#22d3ee" stroke="#020617" strokeWidth="1.5" />
        <circle cx={liveX} cy={toY(physics.aerodynamicDragN)} r="3.5" fill="#ef4444" stroke="#020617" strokeWidth="1.2" />
      </svg>
    </div>
  );
};
