import {TravelMode, TripStop} from '../types/trip';

interface CityCoord {
  lat: number;
  lng: number;
}

const KNOWN_CITIES: Record<string, CityCoord> = {
  delhi: {lat: 28.6139, lng: 77.209},
  'new delhi': {lat: 28.6139, lng: 77.209},
  jaipur: {lat: 26.9124, lng: 75.7873},
  ajmer: {lat: 26.4499, lng: 74.6399},
  pushkar: {lat: 26.4897, lng: 74.5511},
  udaipur: {lat: 24.5854, lng: 73.7125},
  jodhpur: {lat: 26.2389, lng: 73.0243},
  jaisalmer: {lat: 26.9157, lng: 70.9083},
  bikaner: {lat: 28.0229, lng: 73.3119},
  mountabu: {lat: 24.5926, lng: 72.7156},
  mumbai: {lat: 19.076, lng: 72.8777},
  pune: {lat: 18.5204, lng: 73.8567},
  goa: {lat: 15.2993, lng: 74.124},
  panaji: {lat: 15.4909, lng: 73.8278},
  bengaluru: {lat: 12.9716, lng: 77.5946},
  bangalore: {lat: 12.9716, lng: 77.5946},
  mysuru: {lat: 12.2958, lng: 76.6394},
  coorg: {lat: 12.3375, lng: 75.8069},
  kochi: {lat: 9.9312, lng: 76.2673},
  munnar: {lat: 10.0889, lng: 77.0595},
  alleppey: {lat: 9.4981, lng: 76.3388},
  chennai: {lat: 13.0827, lng: 80.2707},
  pondicherry: {lat: 11.9416, lng: 79.8083},
  hyderabad: {lat: 17.385, lng: 78.4867},
  kolkata: {lat: 22.5726, lng: 88.3639},
  darjeeling: {lat: 27.041, lng: 88.2663},
  gangtok: {lat: 27.3314, lng: 88.6138},
  manali: {lat: 32.2432, lng: 77.1892},
  shimla: {lat: 31.1048, lng: 77.1734},
  chandigarh: {lat: 30.7333, lng: 76.7794},
  rishikesh: {lat: 30.0869, lng: 78.2676},
  leh: {lat: 34.1526, lng: 77.5771},
  srinagar: {lat: 34.0837, lng: 74.7973},
  varanasi: {lat: 25.3176, lng: 82.9739},
  agra: {lat: 27.1767, lng: 78.0081},
  ahmedabad: {lat: 23.0225, lng: 72.5714},
  london: {lat: 51.5072, lng: -0.1276},
  paris: {lat: 48.8566, lng: 2.3522},
  tokyo: {lat: 35.6762, lng: 139.6503},
  kyoto: {lat: 35.0116, lng: 135.7681},
  osaka: {lat: 34.6937, lng: 135.5023},
  bangkok: {lat: 13.7563, lng: 100.5018},
  chiangmai: {lat: 18.7883, lng: 98.9853},
  phuket: {lat: 7.8804, lng: 98.3923},
  dubai: {lat: 25.2048, lng: 55.2708},
  singapore: {lat: 1.3521, lng: 103.8198},
  newyork: {lat: 40.7128, lng: -74.006},
};

export const MODE_SPECS: Record<
  TravelMode,
  {speedKmh: number; detourFactor: number; co2GramsPerKm: number}
> = {
  Car: {speedKmh: 58, detourFactor: 1.24, co2GramsPerKm: 171},
  Cab: {speedKmh: 54, detourFactor: 1.24, co2GramsPerKm: 180},
  Bus: {speedKmh: 45, detourFactor: 1.26, co2GramsPerKm: 68},
  Train: {speedKmh: 66, detourFactor: 1.18, co2GramsPerKm: 35},
  Flight: {speedKmh: 680, detourFactor: 1.05, co2GramsPerKm: 255},
  'Bike/Two-wheeler': {speedKmh: 42, detourFactor: 1.22, co2GramsPerKm: 82},
  Walking: {speedKmh: 4.8, detourFactor: 1.15, co2GramsPerKm: 0},
};

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function resolveCityCoordinates(name: string): {
  coord: CityCoord;
  isKnown: boolean;
} {
  const normalized = name.toLowerCase().replace(/[^a-z\s]/g, '').trim();
  const compact = normalized.replace(/\s+/g, '');

  if (KNOWN_CITIES[normalized]) {
    return {coord: KNOWN_CITIES[normalized], isKnown: true};
  }
  if (KNOWN_CITIES[compact]) {
    return {coord: KNOWN_CITIES[compact], isKnown: true};
  }
  for (const [key, val] of Object.entries(KNOWN_CITIES)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      if (normalized.length >= 3) return {coord: val, isKnown: true};
    }
  }

  // Deterministic pseudo-coordinates within India-scale bounding box when unknown
  const h = hashString(normalized || 'stop');
  const lat = 20 + ((h % 1200) / 100);
  const lng = 72 + (((h >> 6) % 1200) / 100);
  return {coord: {lat, lng}, isKnown: false};
}

function haversineKm(a: CityCoord, b: CityCoord): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sLat1 = (a.lat * Math.PI) / 180;
  const sLat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(sLat1) * Math.cos(sLat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface RouteLegEstimate {
  fromStop: TripStop;
  toStop: TripStop;
  mode: TravelMode;
  distanceKm: number;
  durationMinutes: number;
  durationLabel: string;
  co2Kg: number;
  isCustomDistance: boolean;
}

export function formatMinutesAsDuration(totalMinutes: number): string {
  const mins = Math.max(1, Math.round(totalMinutes));
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs === 0) return `${rem}m`;
  if (rem === 0) return `${hrs}h`;
  return `${hrs}h ${rem}m`;
}

export function estimateRouteLegs(stops: TripStop[]): {
  legs: RouteLegEstimate[];
  totalDistanceKm: number;
  totalMinutes: number;
  totalCo2Kg: number;
  byMode: Array<{
    mode: TravelMode;
    distanceKm: number;
    minutes: number;
    co2Kg: number;
    legCount: number;
  }>;
} {
  const sorted = [...stops].sort((a, b) => a.position - b.position);
  const legs: RouteLegEstimate[] = [];
  const modeAgg = new Map<
    TravelMode,
    {distanceKm: number; minutes: number; co2Kg: number; legCount: number}
  >();

  for (let i = 0; i < sorted.length - 1; i++) {
    const fromStop = sorted[i];
    const toStop = sorted[i + 1];
    const mode: TravelMode = fromStop.mode_to_next ?? 'Cab';
    const spec = MODE_SPECS[mode];

    let distanceKm: number;
    let isCustomDistance = false;
    if (fromStop.leg_distance_km && fromStop.leg_distance_km > 0) {
      distanceKm = Math.round(fromStop.leg_distance_km);
      isCustomDistance = true;
    } else {
      const a = resolveCityCoordinates(fromStop.name).coord;
      const b = resolveCityCoordinates(toStop.name).coord;
      const crow = haversineKm(a, b);
      distanceKm = Math.max(8, Math.round(crow * spec.detourFactor));
    }

    const baseMinutes = (distanceKm / spec.speedKmh) * 60;
    const airportOverhead = mode === 'Flight' ? 95 : 0;
    const durationMinutes = Math.max(10, Math.round(baseMinutes + airportOverhead));
    const co2Kg = Number(((distanceKm * spec.co2GramsPerKm) / 1000).toFixed(1));

    legs.push({
      fromStop,
      toStop,
      mode,
      distanceKm,
      durationMinutes,
      durationLabel: fromStop.leg_duration || formatMinutesAsDuration(durationMinutes),
      co2Kg,
      isCustomDistance,
    });

    const cur = modeAgg.get(mode) ?? {
      distanceKm: 0,
      minutes: 0,
      co2Kg: 0,
      legCount: 0,
    };
    cur.distanceKm += distanceKm;
    cur.minutes += durationMinutes;
    cur.co2Kg = Number((cur.co2Kg + co2Kg).toFixed(1));
    cur.legCount += 1;
    modeAgg.set(mode, cur);
  }

  const totalDistanceKm = legs.reduce((s, l) => s + l.distanceKm, 0);
  const totalMinutes = legs.reduce((s, l) => s + l.durationMinutes, 0);
  const totalCo2Kg = Number(legs.reduce((s, l) => s + l.co2Kg, 0).toFixed(1));

  const byMode = Array.from(modeAgg.entries()).map(([mode, stats]) => ({
    mode,
    ...stats,
  }));

  return {legs, totalDistanceKm, totalMinutes, totalCo2Kg, byMode};
}
