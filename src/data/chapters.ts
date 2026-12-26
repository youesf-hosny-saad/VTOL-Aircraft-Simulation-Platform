import { AircraftConfigId } from '../types/aircraft';

export interface EngineeringChapter {
  configId: AircraftConfigId;
  overview: string;
  architectureNotes: string[];
  propulsionArrangement: string;
  transitionMechanism: string;
  equations: { title: string; formula: string; notes: string }[];
  flightModesGuide: { mode: string; behavior: string }[];
}

export const ENGINEERING_CHAPTERS: Record<AircraftConfigId, EngineeringChapter> = {
  'lift-cruise': {
    configId: 'lift-cruise',
    overview:
      'The Lift + Cruise VTOL separates vertical hover propulsion from forward cruise propulsion. Four fixed boom-mounted lift rotors provide vertical thrust without any mechanical tilt actuators, while a dedicated rear pusher propeller drives forward acceleration and cruise.',
    architectureNotes: [
      'Conventional fixed high wing with ailerons and H-tail (elevator + dual rudders).',
      'Twin longitudinal wing booms carry 4 vertically oriented lift motors (0° fixed axis).',
      'Rear fuselage houses a dedicated horizontal pusher cruise propeller (90° fixed axis).',
      'Zero nacelle or wing-rotation actuators — higher mechanical simplicity at the cost of carrying dead-weight lift rotors in cruise.',
    ],
    propulsionArrangement:
      '4 × Vertical Lift Motors (1.15 m props) + 1 × Rear Pusher Cruise Motor (1.30 m prop).',
    transitionMechanism:
      'Thrust-schedule handoff: Pusher motor accelerates airspeed V; as wing lift L = ½ρV²SCL grows toward W, vertical motors progressively throttle down and stop at cruise.',
    equations: [
      {
        title: 'Vertical Force Balance',
        formula: 'ΣFz = ΣT_vertical,i + L - W',
        notes: 'Four independent vertical motors support W - L until V > V_stall.',
      },
      {
        title: 'Horizontal Force Balance',
        formula: 'ΣFx = T_cruise - D',
        notes: 'Pusher thrust overcomes total drag D (including stopped lift booms).',
      },
      {
        title: 'Aerodynamic Wing Lift',
        formula: 'L = 0.5 × ρ × V² × S × CL(α)',
        notes: 'Fixed wing operates at aircraft AoA; no slipstream deflection from tilt.',
      },
      {
        title: 'Hover Induced Power',
        formula: 'P_induced = Σ [ T_i^(3/2) / √(2 × ρ × A_i) ]',
        notes: 'Computed via momentum theory per vertical disk; forward P = T·V/η.',
      },
    ],
    flightModesGuide: [
      { mode: 'Vertical Hover / Climb', behavior: '4 lift motors support 100% weight (T_v ≥ W); pusher off.' },
      { mode: 'Forward Acceleration', behavior: 'Pusher engages; lift motors maintain ΣFz ≈ 0 while q builds.' },
      { mode: 'Transition', behavior: 'Lift motors shed load proportionally to wing lift L(V).' },
      { mode: 'Cruise', behavior: 'Lift motors shut down (0 RPM); wing supports 100% weight; pusher offsets drag.' },
      { mode: 'Vertical Landing', behavior: 'Pusher cuts off, V drops, lift motors spool up to catch W.' },
    ],
  },

  quadplane: {
    configId: 'quadplane',
    overview:
      'The Quadplane VTOL combines a classic fixed-wing airframe (nose tractor propeller + V-tail) with an independent Quad-X multirotor lift grid. Each of the four vertical lift motors is controlled individually via a Quad-X mixing matrix for roll, pitch, yaw, and heave.',
    architectureNotes: [
      'Sleek composite fuselage with a front-mounted tractor cruise propeller.',
      'Quad-X vertical lift layout (M1 FL CW, M2 FR CCW, M3 RL CCW, M4 RR CW).',
      'V-tail with ruddervators and wing ailerons provide aerodynamic control in cruise.',
      'Independent motor thrust calculations reveal realistic roll/pitch/yaw disturbances during motor imbalance.',
    ],
    propulsionArrangement:
      '4 × Quad-X Vertical Lift Motors (1.05 m props) + 1 × Nose Tractor Cruise Motor (1.22 m prop).',
    transitionMechanism:
      'Multirotor-to-Wing handoff: Nose tractor accelerates airspeed while the Quad-X flight controller blends attitude authority from differential motor RPM to V-tail/ailerons.',
    equations: [
      {
        title: 'Ideal Hover Equilibrium',
        formula: 'T1 + T2 + T3 + T4 = W',
        notes: 'In symmetric hover each motor carries W/4; control mixing perturbs individual Ti.',
      },
      {
        title: 'Differential Moments',
        formula: 'M_roll = Σ(-y_i · T_i),  M_pitch = Σ(x_i · T_i)',
        notes: 'Asymmetric motor thrust directly creates roll and pitch accelerations.',
      },
      {
        title: 'Yaw Reaction Torque',
        formula: 'M_yaw = Σ(s_i · k_Q · T_i)',
        notes: 'CW (+1) and CCW (-1) rotor pairs cancel net torque in balanced hover.',
      },
      {
        title: 'Control Blending',
        formula: 'u = (1 - β(v))·u_QuadMix + β(v)·u_Aero',
        notes: 'Smooth handoff from Quad-X RPM mixing to aileron/ruddervator surfaces.',
      },
    ],
    flightModesGuide: [
      { mode: 'Hover & Climb', behavior: 'Quad-X motors balance weight and regulate roll/pitch/yaw via RPM.' },
      { mode: 'Forward Transition', behavior: 'Nose tractor accelerates; Quad-X rotors unload as wing lift builds.' },
      { mode: 'Forward Cruise', behavior: 'All 4 quad rotors stopped (0 RPM); tractor prop + wing sustain flight.' },
      { mode: 'Reverse Transition & Landing', behavior: 'Tractor idles, speed bleeds, Quad-X spools up for vertical touchdown.' },
    ],
  },

  'tilt-rotor': {
    configId: 'tilt-rotor',
    overview:
      'The Reference Tilt-Rotor VTOL uses two large wingtip-mounted proprotors that tilt mechanically from 0° (vertical hover) to 90° (horizontal cruise) while the main wing remains fixed to the fuselage. Preserves all 1,200 N reference dynamics, 210 km/h cruise, 92 km/h stall boundary, and 7 classic flight-test scenarios.',
    architectureNotes: [
      'Reference mass 122.32 kg (Weight = 1,200 N), cruise 210 km/h, max 220 km/h.',
      'Fixed high wing with critical stall AoA ≈ 14.5° and 38–128 km/h transition stall corridor.',
      'Dual wingtip nacelles tilt between 0° vertical and 90° forward with counter-rotating 3-blade proprotors.',
      'Includes gyroscopic precession torque τ = I_r × Ω × ω_tilt and ground/wing downwash physics.',
    ],
    propulsionArrangement:
      '2 × Wingtip Tilting Proprotors (1.65 m diameter, counter-rotating CW/CCW).',
    transitionMechanism:
      'Continuous nacelle vectoring (0° → 90°): Thrust decomposes into vertical Ty = T·cos(θ) and forward Tx = T·sin(θ) while wing lift grows to match 1,200 N.',
    equations: [
      {
        title: 'Vertical Force Balance',
        formula: 'Ty + L = W  ⇒  T·cos(θ) + 0.5·ρ·V²·S·CL(α) = 1,200 N',
        notes: 'Premature tilt drops cos(θ) before wing lift L compensates.',
      },
      {
        title: 'Forward Force Balance',
        formula: 'ΣFx = T·sin(θ) - D',
        notes: 'As θ increases, forward thrust accelerates airspeed past 92 km/h.',
      },
      {
        title: 'Control Authority Blending',
        formula: 'u = (1 - β(v))·u_RPM + β(v)·u_Aero',
        notes: 'Differential rotor RPM & cyclic blend into ailerons/elevator/rudder.',
      },
      {
        title: 'Gyroscopic Precession',
        formula: 'τ_gyro = I_r · (Ω_L - Ω_R) · ω_tilt',
        notes: 'Pitch/yaw coupling induced when tilting high-inertia spinning proprotors.',
      },
    ],
    flightModesGuide: [
      { mode: 'Hover (θ = 0°)', behavior: '100% thrust directed vertically; low disk loading due to 1.65 m proprotors.' },
      { mode: 'Transition (0° < θ < 90°)', behavior: 'Nacelles vector forward; monitor 38–128 km/h corridor and 14.5° stall margin.' },
      { mode: 'Wing-Borne Cruise (θ = 90°)', behavior: 'Proprotors act as efficient cruise propellers at ~210 km/h.' },
      { mode: 'Reverse Transition', behavior: 'Nacelles tilt back toward 0° while reducing airspeed for vertical descent.' },
    ],
  },

  'tilt-wing': {
    configId: 'tilt-wing',
    overview:
      'Unlike the Tilt-Rotor (where only wingtip nacelles tilt), the Tilt-Wing VTOL rotates the ENTIRE wing assembly — spars, airfoil, flaperons, and all four wing-mounted propellers — around a central fuselage mechanical pivot between 0° and 90°.',
    architectureNotes: [
      'Central mechanical wing-tilt trunnion rotates the entire wing + 4 propulsion pods together.',
      'High T-tail keeps horizontal stabilizer clear of turbulent wing wake during transition.',
      'Propeller slipstream blows continuously over the wing chord, energizing the boundary layer and delaying stall.',
      'Wing aerodynamic lift and drag change continuously with wing rotation angle θ_wing.',
    ],
    propulsionArrangement:
      '4 × Wing-Mounted Distributed Propellers (1.18 m diameter) rigidly attached to rotating wing.',
    transitionMechanism:
      'Full-wing mechanical rotation (0° → 90°): Thrust stays aligned with the wing chord; propeller slipstream prevents vertical-hover wing stall.',
    equations: [
      {
        title: 'Wing-Axis Thrust Decomposition',
        formula: 'T_vert = T·cos(θ_wing),  T_fwd = T·sin(θ_wing)',
        notes: 'θ_wing = 0° directs thrust & wing chord vertically; 90° is horizontal cruise.',
      },
      {
        title: 'Blown-Wing Effective Flow',
        formula: 'V_eff = V_freestream + V_slipstream(T, A)',
        notes: 'Induced slipstream v_i = √(T / 2ρA) keeps local chord AoA below stall in hover.',
      },
      {
        title: 'Wing Rotation Dynamics',
        formula: 'M_wing = L_wing·(x_cp - x_cg) - k·dθ_wing/dt',
        notes: 'Rapid wing rotation induces transient pitching moments and gyroscopic torque.',
      },
      {
        title: 'Clean Cruise Drag',
        formula: 'CD = CD0 + CL² / (π·AR·e)',
        notes: 'No stopped lift rotors in cruise, yielding lowest cruise parasite drag.',
      },
    ],
    flightModesGuide: [
      { mode: 'Vertical Hover (θ_wing = 0°)', behavior: 'Wing stands vertically; propellers blow slipstream cleanly down the chord.' },
      { mode: 'Blown-Wing Transition', behavior: 'Wing tilts forward; slipstream + rising airspeed transition load smoothly.' },
      { mode: 'Horizontal Cruise (θ_wing = 90°)', behavior: 'Wing locks horizontal; highest L/D and 215 km/h cruise efficiency.' },
      { mode: 'Reverse Transition', behavior: 'Wing pitches back toward 0° while props maintain T_vert + L = W.' },
    ],
  },
};
