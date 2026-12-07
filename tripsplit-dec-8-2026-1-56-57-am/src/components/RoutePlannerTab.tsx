import React, {useMemo, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bike,
  Bus,
  Car,
  Clock,
  Edit3,
  Footprints,
  Leaf,
  MapPin,
  Navigation,
  Plane,
  Plus,
  Train,
  Trash2,
} from 'lucide-react';
import {generateId} from '../services/tripRepository';
import {TravelMode, TripBundle, TripStop} from '../types/trip';
import {
  estimateRouteLegs,
  formatMinutesAsDuration,
  resolveCityCoordinates,
} from '../utils/routeEstimator';

interface RoutePlannerTabProps {
  bundle: TripBundle;
  onSaveStops: (stops: TripStop[]) => Promise<void>;
}

const TRAVEL_MODES: TravelMode[] = [
  'Train',
  'Cab',
  'Car',
  'Bus',
  'Flight',
  'Bike/Two-wheeler',
  'Walking',
];

function ModeIcon({
  mode,
  className = 'w-4 h-4',
}: {
  mode: TravelMode;
  className?: string;
}) {
  switch (mode) {
    case 'Train':
      return <Train className={className} />;
    case 'Cab':
    case 'Car':
      return <Car className={className} />;
    case 'Bus':
      return <Bus className={className} />;
    case 'Flight':
      return <Plane className={className} />;
    case 'Bike/Two-wheeler':
      return <Bike className={className} />;
    case 'Walking':
      return <Footprints className={className} />;
  }
}

export const RoutePlannerTab: React.FC<RoutePlannerTabProps> = ({
  bundle,
  onSaveStops,
}) => {
  const stops = useMemo(
    () => [...bundle.stops].sort((a, b) => a.position - b.position),
    [bundle.stops],
  );

  const estimation = useMemo(() => estimateRouteLegs(stops), [stops]);

  const [selectedStopId, setSelectedStopId] = useState<string | null>(
    stops[0]?.id ?? null,
  );
  const [editingStopId, setEditingStopId] = useState<string | null>(null);
  const [insertAfterIndex, setInsertAfterIndex] = useState<number | null>(null);

  // Form state for editing or inserting a stop
  const [stopName, setStopName] = useState('');
  const [arrivalDt, setArrivalDt] = useState('');
  const [departureDt, setDepartureDt] = useState('');
  const [stayDuration, setStayDuration] = useState('');
  const [stopNotes, setStopNotes] = useState('');
  const [modeToNext, setModeToNext] = useState<TravelMode>('Cab');
  const [legDuration, setLegDuration] = useState('');
  const [legDistance, setLegDistance] = useState('');
  const [legNotes, setLegNotes] = useState('');

  // Project stop coordinates onto SVG viewport [60..740] x [45..185]
  const mapPoints = useMemo(() => {
    if (stops.length === 0) return [];
    const raw = stops.map((s) => ({
      stop: s,
      ...resolveCityCoordinates(s.name),
    }));
    const lats = raw.map((r) => r.coord.lat);
    const lngs = raw.map((r) => r.coord.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latSpan = Math.max(0.5, maxLat - minLat);
    const lngSpan = Math.max(0.5, maxLng - minLng);

    return raw.map((item, idx) => {
      // Blend geographic projection with horizontal sequence so close or custom stops never collide
      const geoX = 75 + ((item.coord.lng - minLng) / lngSpan) * 650;
      const seqX =
        stops.length > 1 ? 75 + (idx / (stops.length - 1)) * 650 : 400;
      const x = Math.round(geoX * 0.6 + seqX * 0.4);
      const y = Math.round(180 - ((item.coord.lat - minLat) / latSpan) * 125);
      return {
        stop: item.stop,
        x,
        y,
        isKnown: item.isKnown,
      };
    });
  }, [stops]);

  const openEditStop = (stop: TripStop) => {
    setInsertAfterIndex(null);
    setEditingStopId(stop.id);
    setStopName(stop.name);
    setArrivalDt(stop.arrival_datetime ? stop.arrival_datetime.slice(0, 16) : '');
    setDepartureDt(
      stop.departure_datetime ? stop.departure_datetime.slice(0, 16) : '',
    );
    setStayDuration(stop.stay_duration ?? '');
    setStopNotes(stop.notes ?? '');
    setModeToNext(stop.mode_to_next ?? 'Cab');
    setLegDuration(stop.leg_duration ?? '');
    setLegDistance(
      stop.leg_distance_km ? String(stop.leg_distance_km) : '',
    );
    setLegNotes(stop.leg_notes ?? '');
  };

  const openInsertAfter = (index: number) => {
    setEditingStopId(null);
    setInsertAfterIndex(index);
    setStopName('');
    setArrivalDt(`${bundle.trip.start_date}T10:00`);
    setDepartureDt(`${bundle.trip.start_date}T15:00`);
    setStayDuration('4h');
    setStopNotes('');
    setModeToNext('Cab');
    setLegDuration('');
    setLegDistance('');
    setLegNotes('');
  };

  const handleSaveStopForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stopName.trim()) return;
    const parsedDist = Number(legDistance);
    const cleanDist =
      Number.isFinite(parsedDist) && parsedDist > 0 ? parsedDist : null;

    if (editingStopId) {
      const nextStops = stops.map((s) =>
        s.id === editingStopId
          ? {
              ...s,
              name: stopName.trim(),
              arrival_datetime: arrivalDt || null,
              departure_datetime: departureDt || null,
              stay_duration: stayDuration.trim() || null,
              notes: stopNotes.trim() || null,
              mode_to_next: modeToNext,
              leg_duration: legDuration.trim() || null,
              leg_distance_km: cleanDist,
              leg_notes: legNotes.trim() || null,
            }
          : s,
      );
      await onSaveStops(nextStops);
      setEditingStopId(null);
      return;
    }

    if (insertAfterIndex !== null) {
      const newStop: TripStop = {
        id: generateId(),
        trip_id: bundle.trip.id,
        position: insertAfterIndex + 1,
        name: stopName.trim(),
        stop_type: 'stop',
        arrival_datetime: arrivalDt || null,
        departure_datetime: departureDt || null,
        stay_duration: stayDuration.trim() || null,
        notes: stopNotes.trim() || null,
        mode_to_next: modeToNext,
        leg_duration: legDuration.trim() || null,
        leg_distance_km: cleanDist,
        leg_notes: legNotes.trim() || null,
        created_at: new Date().toISOString(),
      };
      const nextStops = [...stops];
      nextStops.splice(insertAfterIndex + 1, 0, newStop);
      await onSaveStops(nextStops);
      setSelectedStopId(newStop.id);
      setInsertAfterIndex(null);
    }
  };

  const handleDeleteStop = async (stopId: string) => {
    if (stops.length <= 2) return;
    const nextStops = stops.filter((s) => s.id !== stopId);
    await onSaveStops(nextStops);
  };

  const handleMoveStop = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= stops.length) return;
    const nextStops = [...stops];
    const [moved] = nextStops.splice(index, 1);
    nextStops.splice(target, 0, moved);
    await onSaveStops(nextStops);
  };

  const handleQuickModeChange = async (
    stopId: string,
    mode: TravelMode,
  ) => {
    const nextStops = stops.map((s) =>
      s.id === stopId ? {...s, mode_to_next: mode} : s,
    );
    await onSaveStops(nextStops);
  };

  const selectedStop = stops.find((s) => s.id === selectedStopId) ?? stops[0];

  return (
    <div className="space-y-6">
      {/* Interactive Visual Route Map & CO2 Estimator */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Interactive Route Map & CO₂ Estimator
            </h2>
            <p className="text-sm text-slate-600">
              Click any stop pin to inspect schedule and travel leg estimates.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm font-mono tabular-nums">
            <div>
              <span className="text-xs font-sans text-slate-500 block">
                Total Distance
              </span>
              <span className="font-bold text-slate-900">
                {estimation.totalDistanceKm.toLocaleString()} km
              </span>
            </div>
            <div className="h-7 w-px bg-slate-200" />
            <div>
              <span className="text-xs font-sans text-slate-500 block">
                Transit Time
              </span>
              <span className="font-bold text-slate-900">
                {formatMinutesAsDuration(estimation.totalMinutes)}
              </span>
            </div>
            <div className="h-7 w-px bg-slate-200" />
            <div>
              <span className="text-xs font-sans text-slate-500 block">
                Est. Footprint
              </span>
              <span className="font-bold text-emerald-700 inline-flex items-center gap-1">
                <Leaf className="w-3.5 h-3.5" />
                {estimation.totalCo2Kg} kg CO₂
              </span>
            </div>
          </div>
        </div>

        {/* Schematic Interactive SVG Map */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
          <svg
            viewBox="0 0 800 230"
            className="w-full h-48 sm:h-56 select-none"
            role="img"
            aria-label="Interactive multi-stop route schematic"
          >
            {/* Subtle cartographic grid */}
            <defs>
              <pattern
                id="routeGrid"
                width="40"
                height="40"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 40 0 L 0 0 0 40"
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="0.8"
                />
              </pattern>
            </defs>
            <rect width="800" height="230" fill="url(#routeGrid)" />

            {/* Connector lines between stops */}
            {mapPoints.map((pt, i) => {
              if (i === mapPoints.length - 1) return null;
              const next = mapPoints[i + 1];
              const leg = estimation.legs[i];
              const isFlight = leg?.mode === 'Flight';
              const isTrain = leg?.mode === 'Train';
              const midX = (pt.x + next.x) / 2;
              const midY = (pt.y + next.y) / 2 - 14;
              return (
                <g key={`edge-${pt.stop.id}`}>
                  <path
                    d={`M ${pt.x} ${pt.y} Q ${midX} ${midY} ${next.x} ${next.y}`}
                    fill="none"
                    stroke={
                      isFlight
                        ? '#7c3aed'
                        : isTrain
                          ? '#0f172a'
                          : '#1d4ed8'
                    }
                    strokeWidth={isTrain ? 3 : 2.5}
                    strokeDasharray={isFlight ? '6 5' : undefined}
                    strokeLinecap="round"
                  />
                  {leg && (
                    <g transform={`translate(${midX}, ${midY + 6})`}>
                      <rect
                        x="-38"
                        y="-10"
                        width="76"
                        height="20"
                        rx="6"
                        fill="#ffffff"
                        stroke="#cbd5e1"
                        strokeWidth="1"
                      />
                      <text
                        textAnchor="middle"
                        y="4"
                        className="fill-slate-700 text-[10px] font-mono font-medium"
                      >
                        {leg.mode} · {leg.distanceKm}km
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Stop Nodes */}
            {mapPoints.map((pt, idx) => {
              const isSelected = selectedStop?.id === pt.stop.id;
              const isEndpoint = idx === 0 || idx === mapPoints.length - 1;
              return (
                <g
                  key={pt.stop.id}
                  onClick={() => setSelectedStopId(pt.stop.id)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? 11 : 8}
                    fill={
                      isSelected
                        ? '#1d4ed8'
                        : isEndpoint
                          ? '#0f172a'
                          : '#ffffff'
                    }
                    stroke={isSelected ? '#bfdbfe' : '#1d4ed8'}
                    strokeWidth={isSelected ? 4 : 2.5}
                  />
                  <text
                    x={pt.x}
                    y={pt.y - 16}
                    textAnchor="middle"
                    className="fill-slate-900 text-[12px] font-semibold"
                  >
                    {idx + 1}. {pt.stop.name}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Mode Summary + Selected Stop Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 flex flex-wrap gap-3 items-center">
            {estimation.byMode.map((m) => (
              <div
                key={m.mode}
                className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-xs"
              >
                <ModeIcon mode={m.mode} className="w-4 h-4 text-indigo-700" />
                <div>
                  <span className="font-semibold text-slate-900">{m.mode}</span>
                  <span className="text-slate-500 font-mono tabular-nums ml-1.5">
                    {m.distanceKm} km · {formatMinutesAsDuration(m.minutes)} ·{' '}
                    {m.co2Kg} kg CO₂
                  </span>
                </div>
              </div>
            ))}
          </div>

          {selectedStop && (
            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-sm">
                  {selectedStop.name}
                </span>
                <span className="text-slate-500 capitalize">
                  {selectedStop.stop_type}
                </span>
              </div>
              <p className="text-slate-600">
                {selectedStop.notes || 'No stop notes recorded.'}
              </p>
              {selectedStop.stay_duration && (
                <p className="text-slate-500 font-mono">
                  Stay: {selectedStop.stay_duration}
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Vertical Multi-Stop Route Timeline */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Multi-Stop Route Timeline
            </h2>
            <p className="text-sm text-slate-600">
              Reorder stops, switch travel modes, or insert a new stop between any two destinations.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openInsertAfter(Math.max(0, stops.length - 2))}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Intermediate Stop</span>
          </button>
        </div>

        <div className="space-y-2">
          {stops.map((stop, idx) => {
            const leg = estimation.legs[idx];
            const isLast = idx === stops.length - 1;
            const roleLabel =
              idx === 0 ? 'Origin' : isLast ? 'Destination' : `Stop ${idx}`;

            return (
              <React.Fragment key={stop.id}>
                {/* Stop Row */}
                <div
                  className={`rounded-xl border p-4 transition-colors ${
                    selectedStop?.id === stop.id
                      ? 'border-indigo-300 bg-indigo-50/30'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-indigo-700">
                            {roleLabel}
                          </span>
                          {stop.stay_duration && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {stop.stay_duration}
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                          <span>{stop.name}</span>
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-500 tabular-nums">
                          {stop.arrival_datetime && (
                            <span>
                              Arr: {stop.arrival_datetime.replace('T', ' ')}
                            </span>
                          )}
                          {stop.departure_datetime && (
                            <span>
                              Dep: {stop.departure_datetime.replace('T', ' ')}
                            </span>
                          )}
                        </div>
                        {stop.notes && (
                          <p className="text-sm text-slate-600 pt-0.5">
                            {stop.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Stop Action Controls */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label={`Move ${stop.name} up`}
                        disabled={idx === 0}
                        onClick={() => handleMoveStop(idx, -1)}
                        className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 inline-flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${stop.name} down`}
                        disabled={isLast}
                        onClick={() => handleMoveStop(idx, 1)}
                        className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 inline-flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Edit ${stop.name}`}
                        onClick={() => openEditStop(stop)}
                        className="min-h-[44px] px-3 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      {stops.length > 2 && (
                        <button
                          type="button"
                          aria-label={`Delete ${stop.name}`}
                          onClick={() => handleDeleteStop(stop.id)}
                          className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Connector Leg & Insert-Between Trigger */}
                {!isLast && leg && (
                  <div className="pl-5 sm:pl-7 py-1.5">
                    <div className="border-l-2 border-dashed border-slate-300 pl-4 py-2 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="inline-flex items-center gap-1.5">
                          <ModeIcon
                            mode={leg.mode}
                            className="w-4 h-4 text-indigo-700"
                          />
                          <select
                            aria-label={`Travel mode from ${stop.name} to ${leg.toStop.name}`}
                            value={leg.mode}
                            onChange={(e) =>
                              handleQuickModeChange(
                                stop.id,
                                e.target.value as TravelMode,
                              )
                            }
                            className="min-h-[40px] px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 cursor-pointer"
                          >
                            {TRAVEL_MODES.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="text-xs text-slate-600 font-mono tabular-nums flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1">
                            <Navigation className="w-3 h-3 text-slate-400" />
                            {leg.distanceKm} km
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{leg.durationLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700">
                            {leg.co2Kg} kg CO₂
                          </span>
                        </div>

                        {stop.leg_notes && (
                          <span className="text-xs text-slate-500">
                            {stop.leg_notes}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openInsertAfter(idx)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg border border-dashed border-indigo-300 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Insert stop here</span>
                      </button>
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </section>

      {/* Edit or Insert Stop Modal */}
      {(editingStopId || insertAfterIndex !== null) && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingStopId
                  ? 'Edit Stop & Transit Leg'
                  : `Insert Stop After ${stops[insertAfterIndex!]?.name ?? ''}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingStopId(null);
                  setInsertAfterIndex(null);
                }}
                className="min-h-[44px] px-3 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleSaveStopForm} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Stop / City Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ajmer"
                  value={stopName}
                  onChange={(e) => setStopName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Arrival Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    value={arrivalDt}
                    onChange={(e) => setArrivalDt(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Departure Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    value={departureDt}
                    onChange={(e) => setDepartureDt(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Stay Duration
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 2 nights or 4h"
                    value={stayDuration}
                    onChange={(e) => setStayDuration(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Travel Mode to Next Stop
                  </label>
                  <select
                    value={modeToNext}
                    onChange={(e) =>
                      setModeToNext(e.target.value as TravelMode)
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
                  >
                    {TRAVEL_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Next Leg Distance (km, optional)
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Auto-estimated if blank"
                    value={legDistance}
                    onChange={(e) => setLegDistance(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Next Leg Duration (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 2h 15m"
                    value={legDuration}
                    onChange={(e) => setLegDuration(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Stop Notes
                </label>
                <input
                  type="text"
                  placeholder="Hotels, sights, or meetup spot"
                  value={stopNotes}
                  onChange={(e) => setStopNotes(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Transit Leg Notes
                </label>
                <input
                  type="text"
                  placeholder="Train number, cab details, or highway notes"
                  value={legNotes}
                  onChange={(e) => setLegNotes(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setEditingStopId(null);
                    setInsertAfterIndex(null);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-semibold cursor-pointer"
                >
                  {editingStopId ? 'Save Changes' : 'Insert Stop'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
