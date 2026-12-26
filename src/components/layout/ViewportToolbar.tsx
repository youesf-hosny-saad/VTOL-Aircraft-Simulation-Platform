import React from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Expand,
  Maximize2,
  Minimize2,
  PanelRight,
  SlidersHorizontal,
} from 'lucide-react';

interface ViewportToolbarProps {
  focusMode: boolean;
  chartVisible: boolean;
  telemetryVisible: boolean;
  dockVisible: boolean;
  onToggleFocus: () => void;
  onToggleChart: () => void;
  onToggleTelemetry: () => void;
  onToggleDock: () => void;
  onSwapSide: () => void;
  onFullscreen: () => void;
}

function ToolBtn({
  active,
  onClick,
  title,
  children,
}: {
  active?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11px] font-semibold backdrop-blur-md transition ${
        active
          ? 'bg-cyan-500/85 text-slate-950 shadow shadow-cyan-500/30'
          : 'bg-slate-950/70 text-slate-200 ring-1 ring-white/10 hover:bg-slate-900/90'
      }`}
    >
      {children}
    </button>
  );
}

export const ViewportToolbar: React.FC<ViewportToolbarProps> = (p) => (
  <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
    <ToolBtn active={p.focusMode} onClick={p.onToggleFocus} title="Maximize 3D view — hide all panels (F)">
      {p.focusMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
      <span className="hidden sm:inline">{p.focusMode ? 'Restore Panels' : 'Maximize 3D'}</span>
    </ToolBtn>
    <ToolBtn active={p.chartVisible} onClick={p.onToggleChart} title="Show / hide lift chart (C)">
      <BarChart3 className="h-4 w-4" />
    </ToolBtn>
    <ToolBtn active={p.telemetryVisible} onClick={p.onToggleTelemetry} title="Show / hide telemetry panel (T)">
      <PanelRight className="h-4 w-4" />
    </ToolBtn>
    <ToolBtn active={p.dockVisible} onClick={p.onToggleDock} title="Show / hide control dock (D)">
      <SlidersHorizontal className="h-4 w-4" />
    </ToolBtn>
    <ToolBtn onClick={p.onSwapSide} title="Move telemetry panel to the other side">
      <ArrowLeftRight className="h-4 w-4" />
    </ToolBtn>
    <ToolBtn onClick={p.onFullscreen} title="Browser fullscreen">
      <Expand className="h-4 w-4" />
    </ToolBtn>
  </div>
);
