import { AircraftParameters } from '../types/aircraft';
import { BuiltAircraftModel } from './aircraftModelTypes';
import { buildLiftCruiseAircraft } from './buildLiftCruiseAircraft';
import { buildQuadplaneAircraft } from './buildQuadplaneAircraft';
import { buildTiltRotorAircraft } from './buildTiltRotorAircraft';
import { buildTiltWingAircraft } from './buildTiltWingAircraft';

export function createAircraftModel(params: AircraftParameters): BuiltAircraftModel {
  switch (params.configId) {
    case 'lift-cruise':
      return buildLiftCruiseAircraft(params);
    case 'quadplane':
      return buildQuadplaneAircraft(params);
    case 'tilt-rotor':
      return buildTiltRotorAircraft(params);
    case 'tilt-wing':
      return buildTiltWingAircraft(params);
  }
}
