import { useCallback, useEffect, useRef, useState } from 'react';
import { VtolAudioEngine } from './audio/vtolAudio';
import { AircraftParameterEditor } from './components/AircraftParameterEditor';
import { ConfigurationComparison } from './components/ConfigurationComparison';
import { ConfigurationSelector } from './components/ConfigurationSelector';
import { ControlDock } from './components/ControlDock';
import { EngineeringGuide } from './components/EngineeringGuide';
import { LiftCurveChart } from './components/LiftCurveChart';
import { TelemetryPanel } from './components/TelemetryPanel';
import { CompactHud, MiniDock } from './components/layout/FlightHud';
import { ResizeHandle } from './components/layout/ResizeHandle';
import { ViewportToolbar } from './components/layout/ViewportToolbar';
import { AIRCRAFT_CONFIGURATIONS } from './data/aircraftConfigurations';
import { stepAircraftPhysics } from './physics/flightDynamics';
import {
  createDefaultFailureState,
  createInitialDynamicState,
  SimulationDynamicState,
} from './physics/sharedPhysics';
import { VtolSceneController } from './three/VtolSceneController';
import { AircraftConfigId, AircraftParameters, FlightMode } from './types/aircraft';
import { FailureInjectionState, FlightControlInputs, PhysicsOutput } from './types/physics';
import {
  BlackBoxEntry,
  BlackBoxSummary,
  CameraPreset,
  ScenarioDefinition,
  VisualizationToggles,
} from './types/simulation';

const INITIAL_CONTROLS: FlightControlInputs = {
  targetAirspeedMs: 0,
  angleOfAttackDeg: 3.5,
  verticalThrottle: 1.0,
  cruiseThrottle: 0.0,
  tiltAngleDeg: 0,
  rollInput: 0,
  pitchInput: 0,
  yawInput: 0,
  autoCoordinator: true,
  requestedMode: 'AUTO',
};

const INITIAL_VISUALS: VisualizationToggles = {
  weightVector: true,
  totalLiftVector: false,
  wingLiftVector: true,
  dragVector: true,
  thrustVectors: true,
  accelerationVectors: false,
  cgAndCpMarkers: true,
  airflowStreamlines: true,
  downwash: true,
  stallAndTurbulence: true,
  gyroscopicMoments: true,
  controlSurfaces: true,
  wingAxisAndMoments: true,
};

interface LayoutState {
  chartVisible: boolean;
  telemetryVisible: boolean;
  dockVisible: boolean;
  chartHeight: number;
  telemetryWidth: number;
  telemetrySide: 'left' | 'right';
}

const LAYOUT_KEY = 'aero-vtol-layout-v2';

function loadLayout(): LayoutState {
  const narrow = typeof window !== 'undefined' && window.innerWidth < 900;
  const defaults: LayoutState = {
    chartVisible: true,
    telemetryVisible: !narrow,
    dockVisible: true,
    chartHeight: 210,
    telemetryWidth: 330,
    telemetrySide: 'right',
  };
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (raw) return { ...defaults, ...(JSON.parse(raw) as Partial<LayoutState>) };
  } catch {
    /* ignore */
  }
  return defaults;
}

function createEmptyBlackBox(configId: AircraftConfigId): BlackBoxSummary {
  return {
    configId,
    durationSec: 0,
    maxAirspeedKmh: 0,
    minAltitudeM: 18,
    maxAltitudeM: 18,
    maxSinkRateMs: 0,
    maxImbalanceN: 0,
    stallDurationSec: 0,
    peakElectricalPowerKw: 0,
    crashCause: null,
    entries: [],
  };
}

export default function App() {
  const [activeConfig, setActiveConfig] = useState<AircraftConfigId>('tilt-rotor');
  const [allParams, setAllParams] = useState<Record<AircraftConfigId, AircraftParameters>>(() =>
    structuredClone(AIRCRAFT_CONFIGURATIONS)
  );
  const [modifiedKeys, setModifiedKeys] = useState<Record<AircraftConfigId, Set<string>>>({
    'lift-cruise': new Set(),
    quadplane: new Set(),
    'tilt-rotor': new Set(),
    'tilt-wing': new Set(),
  });

  const [controls, setControls] = useState<FlightControlInputs>(INITIAL_CONTROLS);
  const [failures, setFailures] = useState<FailureInjectionState>(createDefaultFailureState);
  const [activeScenarioTitle, setActiveScenarioTitle] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('chase');
  const [toggles, setToggles] = useState<VisualizationToggles>(INITIAL_VISUALS);
  const [webglLost, setWebglLost] = useState(false);

  // Modals / Drawers
  const [showComparison, setShowComparison] = useState(false);
  const [showParamEditor, setShowParamEditor] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const currentParams = allParams[activeConfig];

  // Mutable simulation refs for smooth 60fps loop without React re-render jitter
  const dynRef = useRef<SimulationDynamicState>(createInitialDynamicState('tilt-rotor', 18, 0));
  const controlsRef = useRef<FlightControlInputs>(controls);
  const failuresRef = useRef<FailureInjectionState>(failures);
  const paramsRef = useRef<AircraftParameters>(currentParams);
  const togglesRef = useRef<VisualizationToggles>(toggles);
  const runningRef = useRef<boolean>(isRunning);

  controlsRef.current = controls;
  failuresRef.current = failures;
  paramsRef.current = currentParams;
  togglesRef.current = toggles;
  runningRef.current = isRunning;

  // Initial synchronous physics evaluation
  const [physics, setPhysics] = useState<PhysicsOutput>(() => {
    const res = stepAircraftPhysics(
      0.016,
      dynRef.current,
      AIRCRAFT_CONFIGURATIONS['tilt-rotor'],
      INITIAL_CONTROLS,
      createDefaultFailureState()
    );
    dynRef.current = res.nextDyn;
    return res.output;
  });
  const latestPhysicsRef = useRef<PhysicsOutput>(physics);
  const blackBoxRef = useRef<BlackBoxSummary>(createEmptyBlackBox('tilt-rotor'));
  const [blackBox, setBlackBox] = useState<BlackBoxSummary>(blackBoxRef.current);
  const prevModeRef = useRef<FlightMode>(physics.flightMode);
  const prevStallRef = useRef<boolean>(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const sceneCtrlRef = useRef<VtolSceneController | null>(null);
  const audioRef = useRef<VtolAudioEngine | null>(null);

  // Initialize Three.js Scene & Audio once
  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    const ctrl = new VtolSceneController(container, (lost) => setWebglLost(lost));
    ctrl.switchAircraft(paramsRef.current);
    ctrl.setCameraPreset('chase');
    sceneCtrlRef.current = ctrl;

    const audio = new VtolAudioEngine();
    audioRef.current = audio;

    const ro = new ResizeObserver(() => ctrl.resize());
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let uiFlushTimer = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.004, rawDt));

      if (runningRef.current) {
        const res = stepAircraftPhysics(
          dt,
          dynRef.current,
          paramsRef.current,
          controlsRef.current,
          failuresRef.current
        );
        dynRef.current = res.nextDyn;
        latestPhysicsRef.current = res.output;

        // Update Black Box metrics
        const out = res.output;
        const bb = blackBoxRef.current;
        bb.durationSec = out.simTimeSec;
        bb.maxAirspeedKmh = Math.max(bb.maxAirspeedKmh, out.airspeedKmh);
        bb.minAltitudeM = Math.min(bb.minAltitudeM, out.altitudeM);
        bb.maxAltitudeM = Math.max(bb.maxAltitudeM, out.altitudeM);
        bb.maxSinkRateMs = Math.max(bb.maxSinkRateMs, -out.verticalVelocityMs);
        bb.maxImbalanceN = Math.max(bb.maxImbalanceN, Math.abs(out.verticalForceImbalanceN));
        if (out.isStalled) bb.stallDurationSec += dt;
        bb.peakElectricalPowerKw = Math.max(bb.peakElectricalPowerKw, out.totalElectricalPowerW / 1000);

        const pushLog = (event: string, severity: BlackBoxEntry['severity']) => {
          if (bb.entries.length > 80) bb.entries.shift();
          bb.entries.push({
            timeSec: out.simTimeSec,
            configId: out.configId,
            flightMode: out.flightMode,
            airspeedKmh: out.airspeedKmh,
            altitudeM: out.altitudeM,
            verticalForceImbalanceN: out.verticalForceImbalanceN,
            stallMarginDeg: out.stallMarginDeg,
            event,
            severity,
          });
        };

        if (out.flightMode !== prevModeRef.current) {
          pushLog(`Mode transition → ${out.flightMode.replace(/_/g, ' ')}`, 'info');
          prevModeRef.current = out.flightMode;
        }
        if (out.isStalled && !prevStallRef.current) {
          pushLog(`Aerodynamic stall entered (AoA ${out.effectiveAoADeg.toFixed(1)}°)`, 'critical');
        }
        prevStallRef.current = out.isStalled;
        if (out.crashed && !bb.crashCause) {
          bb.crashCause = out.crashReason ?? 'Ground impact';
          pushLog(`IMPACT: ${bb.crashCause}`, 'critical');
        }
      }

      ctrl.renderFrame(
        runningRef.current ? dt : 0,
        latestPhysicsRef.current,
        togglesRef.current,
        paramsRef.current.cgOffsetM
      );
      audio.update(latestPhysicsRef.current, runningRef.current);

      uiFlushTimer += dt;
      if (uiFlushTimer >= 0.05) {
        uiFlushTimer = 0;
        setPhysics(latestPhysicsRef.current);
        setBlackBox({ ...blackBoxRef.current, entries: [...blackBoxRef.current.entries] });
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      ctrl.dispose();
      audio.dispose();
    };
  }, []);

  const resetSimulation = useCallback(
    (
      configId: AircraftConfigId = activeConfig,
      customControls?: FlightControlInputs,
      customFailures?: FailureInjectionState,
      initAlt = 18,
      initSpeedMs = 0
    ) => {
      const nextControls = customControls ?? INITIAL_CONTROLS;
      const nextFailures = customFailures ?? createDefaultFailureState();
      const nextDyn = createInitialDynamicState(configId, initAlt, initSpeedMs);

      dynRef.current = nextDyn;
      controlsRef.current = nextControls;
      failuresRef.current = nextFailures;

      setControls(nextControls);
      setFailures(nextFailures);
      if (!customFailures?.activeScenarioId) {
        setActiveScenarioTitle(null);
      }

      const res = stepAircraftPhysics(
        0.016,
        nextDyn,
        allParams[configId],
        nextControls,
        nextFailures
      );
      dynRef.current = res.nextDyn;
      latestPhysicsRef.current = res.output;
      setPhysics(res.output);

      const freshBB = createEmptyBlackBox(configId);
      blackBoxRef.current = freshBB;
      setBlackBox(freshBB);
      prevModeRef.current = res.output.flightMode;
      prevStallRef.current = false;
    },
    [activeConfig, allParams]
  );

  const handleSelectConfig = useCallback(
    (newConfig: AircraftConfigId) => {
      setActiveConfig(newConfig);
      const nextParams = allParams[newConfig];
      paramsRef.current = nextParams;
      sceneCtrlRef.current?.switchAircraft(nextParams);
      sceneCtrlRef.current?.setCameraPreset(cameraPreset);
      setActiveScenarioTitle(null);
      resetSimulation(newConfig, INITIAL_CONTROLS, createDefaultFailureState(), 18, 0);
      setIsRunning(true);
    },
    [allParams, cameraPreset, resetSimulation]
  );

  const handleUpdateControls = useCallback((patch: Partial<FlightControlInputs>) => {
    setControls((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleTriggerFlightMode = useCallback(
    (mode: FlightMode) => {
      const p = paramsRef.current;
      const cruiseMs = p.cruiseSpeedKmh / 3.6;
      const midMs = (p.referenceStallSpeedKmh / 3.6) * 0.85;

      switch (mode) {
        case 'HOVER':
          setControls((prev) => ({
            ...prev,
            autoCoordinator: true,
            requestedMode: 'HOVER',
            targetAirspeedMs: 0,
            verticalThrottle: 1.0,
            cruiseThrottle: 0,
            tiltAngleDeg: 0,
            angleOfAttackDeg: 2.0,
          }));
          break;
        case 'VERTICAL_CLIMB':
          setControls((prev) => ({
            ...prev,
            autoCoordinator: false,
            requestedMode: 'VERTICAL_CLIMB',
            targetAirspeedMs: 0,
            verticalThrottle: 1.25,
            cruiseThrottle: 0,
            tiltAngleDeg: 0,
            angleOfAttackDeg: 2.0,
          }));
          break;
        case 'FORWARD_ACCEL':
          setControls((prev) => ({
            ...prev,
            autoCoordinator: true,
            requestedMode: 'FORWARD_ACCEL',
            targetAirspeedMs: midMs,
            verticalThrottle: 1.0,
            tiltAngleDeg: 35,
            angleOfAttackDeg: 4.5,
          }));
          break;
        case 'TRANSITION_FWD':
          setControls((prev) => ({
            ...prev,
            autoCoordinator: true,
            requestedMode: 'TRANSITION_FWD',
            targetAirspeedMs: cruiseMs * 0.85,
            verticalThrottle: 1.0,
            tiltAngleDeg: 65,
            angleOfAttackDeg: 4.0,
          }));
          break;
        case 'CRUISE':
          setControls((prev) => ({
            ...prev,
            autoCoordinator: true,
            requestedMode: 'CRUISE',
            targetAirspeedMs: cruiseMs,
            verticalThrottle: 1.0,
            tiltAngleDeg: 90,
            angleOfAttackDeg: 2.5,
          }));
          break;
        case 'TRANSITION_REV':
          setControls((prev) => ({
            ...prev,
            autoCoordinator: true,
            requestedMode: 'TRANSITION_REV',
            targetAirspeedMs: 6,
            verticalThrottle: 1.0,
            tiltAngleDeg: 25,
            angleOfAttackDeg: 4.5,
          }));
          break;
        case 'LANDING':
          setControls((prev) => ({
            ...prev,
            autoCoordinator: false,
            requestedMode: 'LANDING',
            targetAirspeedMs: 0,
            verticalThrottle: 0.90,
            cruiseThrottle: 0,
            tiltAngleDeg: 0,
            angleOfAttackDeg: 2.0,
          }));
          break;
        default:
          break;
      }
    },
    []
  );

  const handleLaunchScenario = useCallback(
    (sc: ScenarioDefinition) => {
      const mergedControls: FlightControlInputs = {
        ...INITIAL_CONTROLS,
        ...sc.presetControls,
      };
      const mergedFailures: FailureInjectionState = {
        ...createDefaultFailureState(),
        ...sc.failureState,
        activeScenarioId: sc.id,
      };
      setActiveScenarioTitle(sc.title);
      resetSimulation(
        sc.configId,
        mergedControls,
        mergedFailures,
        sc.initialAltitudeM ?? 24,
        sc.initialAirspeedMs ?? 0
      );
      setIsRunning(true);
    },
    [resetSimulation]
  );

  const handleClearFailures = useCallback(() => {
    setActiveScenarioTitle(null);
    setFailures(createDefaultFailureState());
    setControls((prev) => ({ ...prev, autoCoordinator: true, requestedMode: 'AUTO' }));
  }, []);

  const handleUpdateParam = useCallback(
    (key: keyof AircraftParameters, value: number) => {
      setAllParams((prev) => {
        const current = prev[activeConfig];
        const updatedMotors = current.motors.map((m) => {
          const nextM = { ...m };
          if (m.role !== 'cruise') {
            if (key === 'liftPropDiameterM') nextM.propDiameter = value;
            if (key === 'liftMotorMaxThrustN') nextM.maxThrustN = value;
            if (key === 'liftMotorMaxRpm') nextM.maxRpm = value;
            if (key === 'motorEfficiency') nextM.efficiency = value;
          } else {
            if (key === 'cruisePropDiameterM') nextM.propDiameter = value;
            if (key === 'cruiseMotorMaxThrustN') nextM.maxThrustN = value;
            if (key === 'cruiseMotorMaxRpm') nextM.maxRpm = value;
            if (key === 'motorEfficiency') nextM.efficiency = value;
          }
          return nextM;
        });

        const updated: AircraftParameters = {
          ...current,
          [key]: value,
          motors: updatedMotors,
        };
        if (key === 'wingspanM' || key === 'liftPropDiameterM' || key === 'cruisePropDiameterM') {
          sceneCtrlRef.current?.switchAircraft(updated);
        }
        return { ...prev, [activeConfig]: updated };
      });

      setModifiedKeys((prev) => {
        const nextSet = new Set(prev[activeConfig]);
        nextSet.add(key);
        return { ...prev, [activeConfig]: nextSet };
      });
    },
    [activeConfig]
  );

  const handleResetParamDefaults = useCallback(() => {
    const def = structuredClone(AIRCRAFT_CONFIGURATIONS[activeConfig]);
    setAllParams((prev) => ({ ...prev, [activeConfig]: def }));
    setModifiedKeys((prev) => ({ ...prev, [activeConfig]: new Set() }));
    sceneCtrlRef.current?.switchAircraft(def);
  }, [activeConfig]);

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      audioRef.current?.toggle(next);
      return next;
    });
  }, []);

  const handleSelectCamera = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    sceneCtrlRef.current?.setCameraPreset(preset);
  }, []);

  const handleToggleVisual = useCallback((key: keyof VisualizationToggles) => {
    setToggles((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  // Keyboard shortcuts (Space = Play/Pause, R = Reset, M = Audio, 1-4 = Configs, Arrows = Speed)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsRunning((r) => !r);
      } else if (e.key === 'r' || e.key === 'R') {
        resetSimulation();
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleAudio();
      } else if (e.key === '1') {
        handleSelectConfig('lift-cruise');
      } else if (e.key === '2') {
        handleSelectConfig('quadplane');
      } else if (e.key === '3') {
        handleSelectConfig('tilt-rotor');
      } else if (e.key === '4') {
        handleSelectConfig('tilt-wing');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setControls((prev) => ({
          ...prev,
          targetAirspeedMs: Math.min(
            paramsRef.current.maxAirspeedKmh / 3.6,
            prev.targetAirspeedMs + 2
          ),
        }));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setControls((prev) => ({
          ...prev,
          targetAirspeedMs: Math.max(0, prev.targetAirspeedMs - 2),
        }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectConfig, handleToggleAudio, resetSimulation]);


  // ---------- Resizable / collapsible / movable layout ----------
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [layout, setLayout] = useState<LayoutState>(loadLayout);
  const savedLayoutRef = useRef<LayoutState | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
    } catch {
      /* storage unavailable */
    }
  }, [layout]);

  const focusMode = !layout.chartVisible && !layout.telemetryVisible && !layout.dockVisible;

  const toggleFocus = useCallback(() => {
    setLayout((prev) => {
      const isFocus = !prev.chartVisible && !prev.telemetryVisible && !prev.dockVisible;
      if (isFocus) {
        const s = savedLayoutRef.current;
        const sWasFocus = !s || (!s.chartVisible && !s.telemetryVisible && !s.dockVisible);
        return sWasFocus
          ? { ...prev, chartVisible: true, telemetryVisible: true, dockVisible: true }
          : { ...prev, chartVisible: s!.chartVisible, telemetryVisible: s!.telemetryVisible, dockVisible: s!.dockVisible };
      }
      savedLayoutRef.current = prev;
      return { ...prev, chartVisible: false, telemetryVisible: false, dockVisible: false };
    });
  }, []);

  const toggleLayoutKey = useCallback((key: 'chartVisible' | 'telemetryVisible' | 'dockVisible') => {
    setLayout((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void rootRef.current?.requestFullscreen?.();
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (k === 'f') toggleFocus();
      else if (k === 'c') toggleLayoutKey('chartVisible');
      else if (k === 't') toggleLayoutKey('telemetryVisible');
      else if (k === 'd') toggleLayoutKey('dockVisible');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleFocus, toggleLayoutKey]);

  const telemetryOnLeft = layout.telemetrySide === 'left';

  return (
    <div ref={rootRef} className="flex h-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* Top Aerospace Header + Configuration Selector */}
      <ConfigurationSelector
        activeConfig={activeConfig}
        onSelectConfig={handleSelectConfig}
        flightMode={physics.flightMode}
        isRunning={isRunning}
        crashed={physics.crashed}
        isStalled={physics.isStalled}
        warningCount={physics.warnings.length}
        activeScenarioTitle={activeScenarioTitle}
        onOpenComparison={() => setShowComparison(true)}
        onOpenParams={() => setShowParamEditor(true)}
        onOpenGuide={() => setShowGuide(true)}
      />

      {/* Main Content: viewport (+chart) and movable telemetry panel */}
      <div className={`flex min-h-0 flex-1 ${telemetryOnLeft ? 'flex-row-reverse' : 'flex-row'}`}>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* 3D WebGL Flight Test Viewport */}
          <div className="relative min-h-[220px] flex-1 overflow-hidden bg-slate-300">
            <div ref={viewportRef} className="absolute inset-0" />

            {/* Top-left aircraft card */}
            <div className="pointer-events-none absolute left-3 top-3 flex max-w-[50%] flex-col gap-1.5">
              <div className="rounded-xl bg-slate-950/65 px-3 py-2 shadow-lg ring-1 ring-white/10 backdrop-blur-md">
                <div className="text-sm font-bold text-cyan-300">{currentParams.name}</div>
                <div className="text-[11px] text-slate-300">{currentParams.tagline}</div>
              </div>
              <span className="w-fit rounded-md bg-slate-950/55 px-2 py-0.5 text-[10px] font-medium text-slate-200 ring-1 ring-white/10 backdrop-blur-md">
                Drag orbit · Scroll zoom · 1–4 config · Space pause · R reset · F maximize · C/T/D panels
              </span>
            </div>

            {/* Top-right layout toolbar */}
            <div className="absolute right-3 top-3 z-20 max-w-[60%]">
              <ViewportToolbar
                focusMode={focusMode}
                chartVisible={layout.chartVisible}
                telemetryVisible={layout.telemetryVisible}
                dockVisible={layout.dockVisible}
                onToggleFocus={toggleFocus}
                onToggleChart={() => toggleLayoutKey('chartVisible')}
                onToggleTelemetry={() => toggleLayoutKey('telemetryVisible')}
                onToggleDock={() => toggleLayoutKey('dockVisible')}
                onSwapSide={() =>
                  setLayout((p) => ({ ...p, telemetrySide: p.telemetrySide === 'left' ? 'right' : 'left' }))
                }
                onFullscreen={handleFullscreen}
              />
            </div>

            {/* Compact HUD when telemetry panel hidden */}
            {!layout.telemetryVisible && (
              <div className={`absolute bottom-3 z-10 ${telemetryOnLeft ? 'left-3' : 'right-3'}`}>
                <CompactHud physics={physics} />
              </div>
            )}

            {/* Floating mini dock when control dock hidden */}
            {!layout.dockVisible && (
              <div className="absolute bottom-3 left-3 z-10 max-w-[calc(100%-300px)]">
                <MiniDock
                  params={currentParams}
                  controls={controls}
                  isRunning={isRunning}
                  onToggleRun={() => setIsRunning((r) => !r)}
                  onReset={() => resetSimulation()}
                  onUpdateControls={handleUpdateControls}
                  onTriggerFlightMode={handleTriggerFlightMode}
                  onShowDock={() => toggleLayoutKey('dockVisible')}
                />
              </div>
            )}

            {/* WebGL Context Lost Banner */}
            {webglLost && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/90 p-6 text-center">
                <div className="rounded-xl border border-amber-500/40 bg-slate-900 p-5">
                  <p className="text-sm font-bold text-amber-300">WebGL Context Interrupted</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Waiting for GPU context restoration... Physics engine remains intact.
                  </p>
                </div>
              </div>
            )}

            {/* Crash / Ground Impact Overlay */}
            {physics.crashed && (
              <div className="absolute inset-x-4 top-20 z-20 mx-auto max-w-lg rounded-xl border border-red-500/50 bg-red-950/90 p-3.5 shadow-2xl backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-red-300">
                      Flight Termination — Ground Impact
                    </div>
                    <p className="text-xs text-red-100">{physics.crashReason}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowGuide(true)}
                      className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-cyan-300 ring-1 ring-cyan-500/40 hover:bg-slate-800"
                    >
                      Black Box Report
                    </button>
                    <button
                      type="button"
                      onClick={() => resetSimulation()}
                      className="rounded-lg bg-red-500/30 px-2.5 py-1.5 text-xs font-semibold text-white ring-1 ring-red-400/50 hover:bg-red-500/40"
                    >
                      Reset Aircraft
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Resizable Lift & Force Transition Chart */}
          {layout.chartVisible && (
            <>
              <ResizeHandle
                direction="horizontal"
                title="Drag to resize chart · double-click to hide"
                onDelta={(dy) =>
                  setLayout((p) => ({
                    ...p,
                    chartHeight: Math.min(Math.max(130, p.chartHeight - dy), Math.round(window.innerHeight * 0.65)),
                  }))
                }
                onDoubleClick={() => toggleLayoutKey('chartVisible')}
              />
              <div className="shrink-0 bg-slate-950/95 p-1.5" style={{ height: layout.chartHeight }}>
                <LiftCurveChart
                  params={currentParams}
                  physics={physics}
                  aoaDeg={controls.angleOfAttackDeg}
                  height={layout.chartHeight - 12}
                  onChangeTargetSpeedMs={(speedMs) =>
                    setControls((prev) => ({
                      ...prev,
                      autoCoordinator: true,
                      targetAirspeedMs: speedMs,
                    }))
                  }
                />
              </div>
            </>
          )}
        </div>

        {/* Movable / resizable Telemetry Panel */}
        {layout.telemetryVisible && (
          <>
            <ResizeHandle
              direction="vertical"
              title="Drag to resize telemetry · double-click to hide"
              onDelta={(dx) =>
                setLayout((p) => ({
                  ...p,
                  telemetryWidth: Math.min(600, Math.max(250, p.telemetryWidth + (telemetryOnLeft ? dx : -dx))),
                }))
              }
              onDoubleClick={() => toggleLayoutKey('telemetryVisible')}
            />
            <div className="min-h-0 shrink-0 bg-slate-950/90" style={{ width: layout.telemetryWidth }}>
              <TelemetryPanel physics={physics} params={currentParams} />
            </div>
          </>
        )}
      </div>

      {/* Bottom Control Dock */}
      {layout.dockVisible && (
        <ControlDock
          params={currentParams}
          controls={controls}
          onUpdateControls={handleUpdateControls}
          onTriggerFlightMode={handleTriggerFlightMode}
          isRunning={isRunning}
          onToggleRun={() => setIsRunning((r) => !r)}
          onReset={() => resetSimulation()}
          audioEnabled={audioEnabled}
          onToggleAudio={handleToggleAudio}
          cameraPreset={cameraPreset}
          onSelectCamera={handleSelectCamera}
          toggles={toggles}
          onToggleVisual={handleToggleVisual}
        />
      )}

      {/* Drawers & Modals */}
      <EngineeringGuide
        open={showGuide}
        onClose={() => setShowGuide(false)}
        params={currentParams}
        physics={physics}
        activeScenarioId={failures.activeScenarioId}
        onLaunchScenario={handleLaunchScenario}
        onClearFailures={handleClearFailures}
        blackBox={blackBox}
      />

      <ConfigurationComparison
        open={showComparison}
        onClose={() => setShowComparison(false)}
        allParams={allParams}
        activeConfig={activeConfig}
        onSelectConfig={handleSelectConfig}
      />

      <AircraftParameterEditor
        open={showParamEditor}
        onClose={() => setShowParamEditor(false)}
        params={currentParams}
        modifiedKeys={modifiedKeys[activeConfig]}
        onUpdateParam={handleUpdateParam}
        onResetDefaults={handleResetParamDefaults}
      />
    </div>
  );
}
