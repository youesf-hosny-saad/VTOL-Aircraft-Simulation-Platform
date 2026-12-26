# AERO-VTOL Lab

**Multi-Configuration 3D VTOL Aircraft Simulation Platform**

An interactive, physics-driven aerospace engineering sandbox for exploring, comparing, and stress-testing four distinct electric VTOL aircraft architectures in real time using Three.js, React, and TypeScript.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.188-000000?logo=three.js&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)

---

## Overview

**AERO-VTOL Lab** models the hover, forward transition, wing-borne cruise, reverse transition, and landing flight regimes across four real-world VTOL layouts. Unlike simplified visual demos, each aircraft runs its own dedicated physics loop driven by continuous airfoil polars, Glauert momentum-theory propulsion, attitude-coupled force vectors, gyroscopic precession, control-authority blending, and fault injection.

Use it to:
- **Compare** Lift + Cruise, Quadplane, Tilt-Rotor, and Tilt-Wing trade-offs side by side (wing loading, disk loading, hover/cruise power, stall speed, and transition complexity).
- **Visualize** live 3D force vectors, thrust decomposition ($T_y / T_x$), CG/CP moment arms, airflow streamlines, tilted rotor downwash rings, stall turbulence, and control surface deflections.
- **Test** 29 curated nominal and failure-injection flight scenarios—from asymmetric nacelle locks and blown-wing interference to single-motor failure and deep aerodynamic stall.
- **Tune** aircraft mass, wing geometry, CG offset, air density, stall angle, rotor dimensions, thrust limits, efficiency, and battery specs live in the parameter editor.

---

## Supported VTOL Configurations

| Configuration | Propulsion Layout | Transition Mechanism | Mass / Weight | Cruise / Max Speed | Theoretical $V_{\text{stall}}$* | Key Engineering Characteristics |
|---|---|---|---|---|---|---|
| **Lift + Cruise** | 4 fixed vertical lift rotors (1.15 m) + 1 rear pusher (1.30 m) | Thrust-schedule handoff (no tilt actuators) | 132.0 kg / 1,295 N | 188 / 205 km/h | 72.8 km/h | Cleanly decoupled lift & cruise loops; pays parasite drag penalty from stopped lift rotors and booms. |
| **Quadplane** | 4 Quad-X vertical rotors (1.05 m) + 1 nose tractor (1.22 m) | Multirotor-to-wing handoff | 118.0 kg / 1,158 N | 176 / 195 km/h | 74.2 km/h | Crisp Quad-X roll/pitch/yaw hover mixing; zero redundancy on single vertical motor loss. |
| **Tilt-Rotor** | 2 wingtip tilting proprotors (1.65 m, counter-rotating) | Dual nacelle tilt ($0^\circ \rightarrow 90^\circ$) | 122.32 kg / 1,200 N | 210 / 220 km/h | 73.8 km/h | Lowest hover disk loading & power; exhibits hover wing download and roll/yaw gyroscopic precession when asymmetric. |
| **Tilt-Wing** | 4 wing-mounted distributed props (1.18 m) | Full-wing mechanical pivot ($0^\circ \rightarrow 90^\circ$) | 126.0 kg / 1,236 N | 215 / 230 km/h | 70.5 km/h | Blown-wing slipstream delays stall; zero stopped-rotor cruise drag; split-panel lift/drag coupling on unequal tilt or prop failure. |

*\*Computed dynamically from $V_s = \sqrt{2W / (\rho S C_{L,\max})}$ whenever aircraft parameters are modified.*

---

## Key Features

### Real-Time Physics & Flight Dynamics
- **Continuous Airfoil Polar**: Smooth linear, peak-stall rounding, and post-stall flat-plate separation curve with symmetric negative-AoA stall margin tracking ($\alpha_{\text{crit}} - |\alpha|$).
- **World-Frame Force Coupling**: Body-frame propulsion and wing lift vectors rotate with aircraft pitch and roll; aerodynamic forces resolve in the resultant wind frame (accounting for flight-path angle $\gamma$ and vertical download losses).
- **Glauert Momentum-Theory Propulsion**: Continuous inflow modeling across hover, vertical climb/descent (including VRS smoothing), edgewise translational lift, and forward cruise—no abrupt thrust-power discontinuities.
- **Dynamic Control Blending**: Smooth S-curve handoff from differential motor RPM authority to aerodynamic surfaces (ailerons, elevator/ruddervators, rudder) governed by $u = (1 - \beta(v))\,u_{\text{RPM}} + \beta(v)\,u_{\text{Aero}}$.
- **True Gyroscopic Precession**: Computes $\vec{\tau} = \vec{\omega}_{\text{tilt}} \times \vec{L}_{\text{rotor}}$ for tilting propulsion units, producing roll torque in hover transitioning smoothly to yaw torque in cruise under asymmetric tilt rate or RPM imbalance.
- **Configuration-Specific Mechanics**:
  - *Tilt-Rotor*: Fixed-wing hover download loss, airspeed-tracking nacelle tilt schedule with smooth $74^\circ\text{–}88^\circ$ thrust blending, and dual-nacelle mismatch alerts.
  - *Tilt-Wing*: Split left/right wing-panel aerodynamics driven by actual previous-step motor thrust (so motor loss degrades blown-wing lift on that side), pitch transition moments, and hover tail pitch-fan power draw.
  - *Lift + Cruise & Quadplane*: Independent vertical/cruise loops with full differential roll, pitch, and motor reaction yaw torque.

### Interactive 3D Viewport & Engineering Visualizers
- Procedural Three.js aircraft models for all 4 configurations with animated propellers, blur discs, LED motor-health rings, hinged control surfaces, nav strobes, landing gear, and PBR environment lighting.
- Toggleable real-time overlays:
  - Weight, wing lift, total vertical lift, aerodynamic drag, and acceleration vectors
  - Per-motor thrust vectors with live $T_y / T_x$ decomposition during transition
  - Live CG & CP markers (tracked directly to editable CG offset) and moment arm
  - Airflow streamlines, stall turbulence aura, gyroscopic torque ring, tilt-wing pivot axis, and rotor-axis-aligned downwash vortex rings
- 6 camera presets (`chase`, `side`, `top`, `front`, `closeup`, `orbit`) with orbit/zoom controls.
- Synthesized Web Audio rotor/propeller sound engine driven by live RPM and thrust.

### Telemetry, Charts & Lab Tools
- **Live Telemetry Panel**: Attitude, rates, airspeed, altitude, sink rate, effective AoA, stall margin, force imbalance, motor RPM/thrust/disk loading, battery SOC/current, control authority split, stability index, and flight warnings.
- **Lift & Force Transition Chart**: Interactive quasi-steady curve across $0 \rightarrow V_{\max}$ plotting wing lift, vertical thrust, drag, and weight with a live operating point.
- **Side-by-Side Configuration Comparison**: Compare all 4 VTOL architectures simultaneously with live-calculated metrics.
- **Aircraft Parameter Editor**: Adjust mass, wing area, span, MAC, CG offset, air density, stall angle, max airspeed, prop diameters, motor thrust/RPM limits, efficiency, tilt rates, and battery specs with source provenance tags (`reference`, `assumed`, `estimated`, `user-defined`).
- **Built-in Engineering Guide**: Configuration-specific chapters documenting equations, propulsion arrangements, transition mechanisms, and flight-mode guides.
- **Black Box Flight Recorder**: Tracks peak speed, altitude extremes, max sink rate, stall duration, peak electrical power, mode transitions, and crash cause.
- **Flexible Workspace**: Resizable, collapsible, and dockable panels with persistent layout storage and Focus Mode.

---

## Flight-Test Scenarios (29 Total)

| Configuration | Count | Included Scenarios |
|---|---|---|
| **Tilt-Rotor** | 7 | Balanced Transition, Early Drop, Wing Stall, Control Oscillation, Downwash, Gyroscope, Stall Crash |
| **Lift + Cruise** | 7 | Nominal Lift-to-Cruise, Premature Lift Motor Shutdown, Forward Motor Failure, Asymmetric Lift Motor Thrust, Wing Stall, Insufficient Transition Speed, Vertical Motor Power Limitation |
| **Quadplane** | 7 | Nominal Quadplane Transition, Single Lift Motor Failure, Two-Motor Thrust Imbalance, Premature Vertical Motor Shutdown, Forward Motor Failure, Asymmetric Wing Stall, Insufficient Transition Speed |
| **Tilt-Wing** | 8 | Nominal Blown-Wing Transition, Unequal Wing Rotation, Wing Rotation Mechanism Failure, Premature Thrust Reorientation, Propeller-Wing Aerodynamic Interference, Wing Stall, Excessive Transition Rate, Asymmetric Propulsion |

---

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `Space` | Play / Pause simulation |
| `R` | Reset simulation |
| `M` | Toggle Web Audio engine |
| `1` | Switch to **Lift + Cruise** |
| `2` | Switch to **Quadplane** |
| `3` | Switch to **Tilt-Rotor** |
| `4` | Switch to **Tilt-Wing** |
| `↑` / `↓` | Increase / decrease target airspeed ($\pm 2\text{ m/s}$) |

---

## Getting Started

### Prerequisites
- **Node.js** 18+ (Node.js 22 recommended)
- **npm**

### Installation & Local Development

```bash
# 1. Clone the repository
git clone https://github.com/youesf-hosny-saad/vtol-enhanced-version-0.02.0.git
cd vtol-enhanced-version-0.02.0

# 2. Install dependencies
npm install

# 3. Start the development server
npm run dev
```

Open `http://localhost:3000` in your browser.

### Production Build & Type Check

```bash
# Type-check with TypeScript strict mode
npx tsc --noEmit

# Build optimized production bundle
npm run build

# Preview production build locally
npm run preview
```

---

## Project Structure

```text
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── App.tsx                         # Main app shell, 60fps loop, shortcuts & layout state
    ├── index.css                       # Tailwind CSS v4 styles & custom aerospace controls
    ├── audio/
    │   └── vtolAudio.ts                # Procedural Web Audio propulsion sound engine
    ├── components/
    │   ├── AircraftParameterEditor.tsx # Live aircraft geometry, mass, aero & motor tuning
    │   ├── ConfigurationComparison.tsx # Side-by-side 4-VTOL engineering comparison modal
    │   ├── ConfigurationSelector.tsx   # Aircraft switcher tabs
    │   ├── ControlDock.tsx             # Flight mode controls, throttle/tilt/attitude & scenarios
    │   ├── EngineeringGuide.tsx        # Equations & flight-mode documentation drawer
    │   ├── LiftCurveChart.tsx          # Quasi-steady force & transition curve visualization
    │   ├── TelemetryPanel.tsx          # Real-time telemetry, motor cards, warnings & black box
    │   └── layout/                     # FlightHud, ResizeHandle, ViewportToolbar
    ├── data/
    │   ├── aircraftConfigurations.ts   # Reference specs & parameter metadata for all 4 VTOLs
    │   ├── chapters.ts                 # Engineering guide content & formulas
    │   └── scenarios.ts                # 29 nominal & failure-injection flight scenarios
    ├── physics/
    │   ├── aerodynamicModels.ts        # Continuous airfoil polar, fixed-wing & blown-wing aero
    │   ├── propulsionPhysics.ts        # Unified Glauert momentum theory per motor/propeller
    │   ├── sharedPhysics.ts            # Attitude force rotation, integration, SAS & telemetry
    │   ├── liftCruisePhysics.ts        # Lift + Cruise flight dynamics
    │   ├── quadplanePhysics.ts         # Quadplane Quad-X mixing & dynamics
    │   ├── tiltRotorPhysics.ts         # Tilt-Rotor nacelle scheduling, download & gyro coupling
    │   ├── tiltWingPhysics.ts          # Tilt-Wing split-panel blown-wing & pivot dynamics
    │   └── flightDynamics.ts           # Sub-stepped solver, transition curves & comparisons
    ├── three/
    │   ├── AircraftFactory.ts          # Factory dispatching 3D model builders
    │   ├── VtolSceneController.ts      # Scene, lighting, camera presets & frame sync
    │   ├── buildLiftCruiseAircraft.ts  # Lift + Cruise procedural 3D model
    │   ├── buildQuadplaneAircraft.ts   # Quadplane procedural 3D model
    │   ├── buildTiltRotorAircraft.ts   # Tilt-Rotor procedural 3D model
    │   ├── buildTiltWingAircraft.ts    # Tilt-Wing procedural 3D model
    │   ├── buildVisualizers.ts         # Force vectors, CG/CP, streamlines, stall & downwash
    │   ├── aircraftParts.ts            # Reusable wing, fuselage, gear & propeller builders
    │   ├── environment.ts              # Sky, terrain & scrolling flight environment
    │   └── proceduralTextures.ts       # Canvas-generated PBR textures
    └── types/
        ├── aircraft.ts                 # Aircraft config & parameter types
        ├── physics.ts                  # Control inputs, failures, motor & physics outputs
        └── simulation.ts               # Camera, visualizer toggles, scenarios & black box
```

---

## Tech Stack

- **UI & State**: React 19, TypeScript 5.9, Lucide Icons, Tailwind CSS 4
- **3D Rendering**: Three.js (`OrbitControls`, `RoomEnvironment`, `PCFSoftShadowMap`, ACES filmic tone mapping)
- **Audio**: Native Web Audio API (zero external audio assets)
- **Build Tooling**: Vite 7, `@vitejs/plugin-react`, `@tailwindcss/vite`, `vite-plugin-singlefile`

---

## Contributing

Contributions are welcome! To propose a change:
1. Fork the repository and create a feature branch (`git checkout -b feature/your-improvement`).
2. Make your changes and verify compilation and strict TypeScript checks:
   ```bash
   npx tsc --noEmit && npm run build
   ```
3. Open a pull request describing the aerodynamic, control, or UI improvement and how it was tested.

---

## Engineering Note

This platform is an **educational and conceptual aerospace simulation** intended to visualize core VTOL transition physics and configuration trade-offs. Representative mass, geometry, and aerodynamic parameters are labeled as `reference`, `assumed`, or `estimated` in the in-app parameter editor and are not certified for flight-control design or safety-critical use.

## License

This project is open source. Add a `LICENSE` file (such as MIT) if you plan to distribute or accept external contributions under specific terms.
