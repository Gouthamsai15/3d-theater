import React, { useMemo, useState } from 'react';
import { Accessibility, ArrowLeft, ArrowRight, Award, Check, Lock, Sparkles } from 'lucide-react';
import { useCinemaStore } from '../../store/cinemaStore';
import { StepProgressBar } from '../../components/common/StepProgressBar';
import { SeatData } from '../../types/cinema';
import { findBestSeatForTheater } from '../../config/seating/seatRecommendation';
import { isFourSeatPodBreakAfter } from '../../config/seating/seatGenerator';
import {
  VIOLET_WAVE_ROWS,
  VIOLET_WAVE_SECTIONS,
} from '../../config/seating/violetWaveLayout';
import {
  getTriadRowSpecs,
  getTriadSections,
  isMultiplexTriadId,
} from '../../config/seating/multiplexTriadLayout';
import { getPortalLayoutMetrics } from '../../three/models/corridorThemes';

export const SeatSelectionPage: React.FC = () => {
  const {
    selectedTheaterConfig,
    theaterSeats,
    selectedSeatId,
    selectedSeat,
    selectSeat,
    navigate,
  } = useCinemaStore();

  const [hoveredSeat, setHoveredSeat] = useState<SeatData | null>(null);

  const rowsGrouped = useMemo(() => {
    const map = new Map<number, { rowLabel: string; seats: SeatData[] }>();
    theaterSeats.forEach((seat) => {
      if (!map.has(seat.rowIndex)) {
        map.set(seat.rowIndex, { rowLabel: seat.rowLabel, seats: [] });
      }
      map.get(seat.rowIndex)!.seats.push(seat);
    });
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [theaterSeats]);

  const bestRecommendation = useMemo(() => {
    if (!selectedTheaterConfig || theaterSeats.length === 0) return null;
    return findBestSeatForTheater(selectedTheaterConfig, theaterSeats);
  }, [selectedTheaterConfig, theaterSeats]);

  const theaterSections = useMemo(() => {
    if (!selectedTheaterConfig) return [];
    const descRows = [...rowsGrouped].reverse();
    const groups: {
      id: string;
      label: string;
      rows: [number, { rowLabel: string; seats: SeatData[] }][];
    }[] = [];

    descRows.forEach((entry) => {
      const [rowIdx] = entry;
      const isPrem = selectedTheaterConfig.premiumRows.includes(rowIdx);
      const last = groups[groups.length - 1];
      if (last && last.id.startsWith(isPrem ? 'prem-' : 'std-')) {
        last.rows.push(entry);
      } else {
        const prefix = isPrem ? 'prem' : 'std';
        let label = isPrem ? 'PREMIUM ROWS' : 'CLASSIC ROWS';
        if (selectedTheaterConfig.categoryId === 'private_luxury') {
          label = isPrem ? 'ROYAL LOUNGER ROWS' : 'SALON ROWS';
        } else if (selectedTheaterConfig.categoryId === 'beach') {
          label = isPrem ? 'ELEVATED LOUNGER ROWS' : 'SHORELINE ROWS';
        } else if (selectedTheaterConfig.premiumRows.length === 0) {
          label = 'SEATING ROWS';
        }
        groups.push({
          id: `${prefix}-${groups.length}`,
          label,
          rows: [entry],
        });
      }
    });

    // Disambiguate when premium rows sit in the middle (rear standard vs front standard)
    const stdGroups = groups.filter((g) => g.id.startsWith('std-'));
    if (stdGroups.length > 1) {
      stdGroups[0].label = 'REAR CLASSIC ROWS';
      stdGroups[stdGroups.length - 1].label = 'FRONT CLASSIC ROWS';
    }
    return groups;
  }, [rowsGrouped, selectedTheaterConfig]);

  if (!selectedTheaterConfig) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center bg-[#070709] p-6 text-center">
        <p className="font-display text-3xl text-[#F4F1EA]">Select a Theater First</p>
        <button
          type="button"
          onClick={() => navigate('theaters')}
          className="mt-6 rounded-md bg-[#D4AF37] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#070709] cursor-pointer"
        >
          Browse Theaters
        </button>
      </div>
    );
  }

  const config = selectedTheaterConfig;
  const bestSeatId = bestRecommendation?.seat.id ?? null;

  const portalMetrics = getPortalLayoutMetrics(config);
  const entranceHint =
    config.categoryId === 'beach'
      ? { align: 'justify-center', text: '↓ Pier Entry Walkway' }
      : portalMetrics.portalX < -0.5
        ? { align: 'justify-start', text: '↓ Rear Left Entrance' }
        : portalMetrics.portalX > 0.5
          ? { align: 'justify-end', text: '↓ Rear Right Entrance' }
          : { align: 'justify-center', text: '↓ Rear Entrance' };

  const handleSeatClick = (seat: SeatData) => {
    if (seat.status === 'unavailable') return;
    if (selectedSeatId === seat.id) {
      selectSeat(null);
    } else {
      selectSeat(seat.id);
    }
  };

  const renderSeatButton = (seat: SeatData, sizeClass: string) => {
    const isSelected = selectedSeatId === seat.id;
    const isBestSeat = bestSeatId === seat.id;
    const isUnavailable = seat.status === 'unavailable';
    const isAccessible = seat.status === 'accessible';
    const isPremium = seat.status === 'premium';
    let seatClasses =
      'bg-emerald-600/85 border-emerald-400/80 text-white hover:bg-emerald-500';
    if (isUnavailable) {
      seatClasses =
        'bg-[#4B5565] border-[#7D899E] text-[#E2E8F0] cursor-not-allowed';
    } else if (isSelected) {
      seatClasses = isBestSeat
        ? 'bg-red-600 border-sky-200 text-white ring-2 ring-sky-300 scale-105'
        : 'bg-red-600 border-red-300 text-white ring-2 ring-red-400/70 scale-105';
    } else if (isBestSeat) {
      seatClasses =
        'bg-sky-500 border-sky-200 text-white ring-2 ring-sky-300/85 hover:bg-sky-400 scale-105';
    } else if (isPremium) {
      seatClasses =
        'bg-[#D4AF37]/90 border-[#F5D97E] text-[#1C1606] hover:bg-[#E5C158]';
    } else if (isAccessible) {
      seatClasses =
        'bg-teal-600/85 border-teal-300 text-white hover:bg-teal-500';
    }

    return (
      <button
        key={seat.id}
        type="button"
        disabled={isUnavailable}
        onClick={() => handleSeatClick(seat)}
        onMouseEnter={() => setHoveredSeat(seat)}
        onMouseLeave={() => setHoveredSeat(null)}
        aria-label={`Row ${seat.rowLabel} Seat ${seat.seatNumber} (${
          isSelected ? 'Selected' : isBestSeat ? 'Best Seat' : seat.status
        })`}
        title={
          isBestSeat
            ? `Best Seat (${seat.id}) — Optimal View & Atmos Audio`
            : `Row ${seat.rowLabel} · Seat ${seat.seatNumber}`
        }
        className={`relative flex ${sizeClass} items-center justify-center rounded-t-sm sm:rounded-t-md rounded-b-xs sm:rounded-b-sm border font-mono-tabular font-semibold transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${seatClasses}`}
      >
        {isAccessible ? (
          <Accessibility className="h-2.5 w-2.5 sm:h-3.5 sm:w-3.5" />
        ) : (
          String(seat.seatNumber).padStart(2, '0')
        )}
      </button>
    );
  };

  return (
    <div className="min-h-[calc(100vh-56px)] sm:min-h-[calc(100vh-73px)] bg-[#070709] text-[#F4F1EA]">
      <StepProgressBar />

      <div className="mx-auto max-w-[1440px] px-3.5 py-4 sm:px-6 sm:py-10 lg:px-10">
        <div className="flex flex-col gap-2.5 sm:gap-4 md:flex-row md:items-end md:justify-between border-b border-white/[0.08] pb-4 sm:pb-6">
          <div className="space-y-1 sm:space-y-2">
            <button
              type="button"
              onClick={() => navigate('theater_details')}
              className="inline-flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-medium text-neutral-400 hover:text-[#F4F1EA] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to {config.theaterName}</span>
            </button>
            <h1 className="font-display text-xl sm:text-4xl font-semibold text-[#F4F1EA] leading-tight">
              Select Seat — {config.theaterName}
            </h1>
          </div>

          {/* Seat Legend (No black seats anywhere; distinct non-black slate for unavailable seats) */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:gap-5 text-[10px] sm:text-xs text-neutral-300">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="inline-flex h-3 w-3 sm:h-4 sm:w-4 items-center justify-center rounded bg-emerald-600/85 border border-emerald-400" />
              <span>Available</span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="inline-flex h-3 w-3 sm:h-4 sm:w-4 items-center justify-center rounded bg-sky-500 border border-sky-200">
                <Award className="h-2 w-2 sm:h-2.5 sm:w-2.5 text-white" />
              </span>
              <span>Best Seat</span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="inline-flex h-3 w-3 sm:h-4 sm:w-4 items-center justify-center rounded bg-[#D4AF37]/90 border border-[#F3D578]">
                <Sparkles className="h-2 w-2 sm:h-2.5 sm:w-2.5 text-[#1A1405]" />
              </span>
              <span>Premium</span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="inline-flex h-3 w-3 sm:h-4 sm:w-4 items-center justify-center rounded bg-red-600 border border-red-300">
                <Check className="h-2 w-2 sm:h-2.5 sm:w-2.5 text-white" />
              </span>
              <span>Selected</span>
            </div>
            {theaterSeats.some((s) => s.status === 'unavailable') && (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="inline-flex h-3 w-3 sm:h-4 sm:w-4 items-center justify-center rounded bg-[#4B5565] border border-[#7D899E]">
                  <Lock className="h-2 w-2 sm:h-2.5 sm:w-2.5 text-[#DCE3EE]" />
                </span>
                <span>Unavailable</span>
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 sm:mt-8 grid grid-cols-1 gap-4 sm:gap-8 lg:grid-cols-12 lg:items-start">
          {/* Interactive 2D Seating Map */}
          <div className="lg:col-span-8 rounded-lg sm:rounded-xl border border-white/[0.08] bg-[#0B0C10] p-2.5 sm:p-8 overflow-x-auto">
            {/* Seat Grid Rows — Unified Back-to-Front Multiplex Map for ALL Theaters (Screen at Bottom) */}
            {config.theaterId === 'standard_2d_violet_wave' || config.theaterId === 'dolby_crimson_wave' ? (
              <div className="min-w-max mx-auto flex flex-col gap-5 sm:gap-7">

                {VIOLET_WAVE_SECTIONS.map((section) => {
                  const sectionRows = section.rowIndices
                    .map((idx) => ({
                      spec: VIOLET_WAVE_ROWS.find((r) => r.rowIndex === idx)!,
                      seats: rowsGrouped.find(([rIdx]) => rIdx === idx)?.[1].seats ?? [],
                    }))
                    .filter((entry) => entry.spec && entry.seats.length > 0);
                  const vwSize = 'h-[19px] w-[19px] sm:h-7 sm:w-7 text-[7.5px] sm:text-[9.5px]';
                  return (
                    <div key={section.id} className="flex flex-col gap-2 sm:gap-2.5">
                      <div className="flex items-center justify-between border-b border-white/[0.1] pb-1.5 px-1">
                        <span className="text-[11px] sm:text-xs font-semibold tracking-[0.14em] text-[#F4F1EA]/90">
                          {section.label}
                        </span>
                        <span className="font-mono-tabular text-[10px] sm:text-[11px] text-neutral-400">
                          {section.id === 'prime'
                            ? 'Rows G–O · Includes 3-seat right wing (22–24)'
                            : 'Rows A–F · Front-right ENTRANCE promenade'}
                        </span>
                      </div>
                      <div className="flex flex-col gap-1.5 sm:gap-2">
                        {sectionRows.map(({ spec, seats }) => {
                          const leftSeats = seats.filter((s) => s.seatNumber <= 12);
                          const centerRight = seats.filter((s) => s.seatNumber >= 13 && s.seatNumber <= 21);
                          const rightWing = seats.filter((s) => s.seatNumber >= 22);
                          return (
                            <div key={spec.rowLabel} className="flex items-center gap-1.5 sm:gap-3">
                              <span className="font-mono-tabular w-4 sm:w-6 text-right text-[10px] sm:text-xs font-medium text-neutral-400">
                                {spec.rowLabel}
                              </span>
                              {/* Left Block (12 seats) */}
                              <div className="flex items-center gap-1 sm:gap-1.5">
                                {leftSeats.map((s) => renderSeatButton(s, vwSize))}
                              </div>
                              {/* Center Blue-Violet Stepped Aisle */}
                              <div className="w-3 sm:w-7 flex items-center justify-center text-[8px] sm:text-[10px] text-violet-300/75 select-none">
                                ·
                              </div>
                              {/* Center-Right Block (9 seats) */}
                              <div className="flex items-center gap-1 sm:gap-1.5">
                                {centerRight.map((s) => renderSeatButton(s, vwSize))}
                              </div>
                              {/* Wide Right Blue-Violet Main Stepped Aisle */}
                              <div className="w-4 sm:w-10 flex items-center justify-center text-[8px] sm:text-[10px] text-violet-300/85 select-none">
                                {spec.rowIndex === 9 ? '↑↓' : '·'}
                              </div>
                              {/* Upper-Right 3-Seat Wing (G-O) or Front-Right ENTRANCE Alcove Marker (F) */}
                              <div className="flex items-center gap-1 sm:gap-1.5 w-[65px] sm:w-[96px] justify-center">
                                {rightWing.length > 0 ? (
                                  rightWing.map((s) => renderSeatButton(s, vwSize))
                                ) : spec.rowIndex === 5 ? (
                                  <span className="text-[7px] sm:text-[9px] font-bold tracking-wider text-amber-300 bg-amber-950/80 border border-amber-500/50 rounded px-1.5 py-0.5 whitespace-nowrap">
                                    ENTRANCE ↓
                                  </span>
                                ) : null}
                              </div>
                              <span className="font-mono-tabular w-4 sm:w-6 text-left text-[10px] sm:text-xs font-medium text-neutral-400">
                                {spec.rowLabel}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                <div className="mx-auto mt-3 sm:mt-5 max-w-lg w-full text-center">
                  <div className="mx-auto h-2.5 sm:h-3.5 w-full rounded-b-sm border border-[#c4b5fd]/45 bg-gradient-to-t from-[#8b5cf6]/30 to-transparent" />
                  <p className="mt-1.5 text-[11px] sm:text-xs font-medium text-neutral-400">
                    All eyes this way please — Screen
                  </p>
                </div>
              </div>
            ) : isMultiplexTriadId(config.theaterId) ? (
              (() => {
                const triadSpecs = getTriadRowSpecs(config.theaterId);
                const triadSections = getTriadSections(config.theaterId);
                const isAmber = config.theaterId === 'standard_2d_amber_702';
                const isAzure = config.theaterId === 'standard_2d_azure_702';
                const seatSizeClass = isAmber || isAzure
                  ? 'h-[16px] w-[16px] sm:h-[22px] sm:w-[22px] text-[6.5px] sm:text-[8px]'
                  : 'h-[19px] w-[19px] sm:h-7 sm:w-7 text-[7.5px] sm:text-[9.5px]';
                const screenBorderClass = isAmber
                  ? 'border-amber-300/45 from-amber-500/25'
                  : isAzure
                    ? 'border-cyan-300/45 from-cyan-400/25'
                    : 'border-emerald-300/45 from-emerald-500/25';
                const aisleDotClass = isAmber
                  ? 'text-amber-300/60'
                  : isAzure
                    ? 'text-cyan-300/65'
                    : 'text-emerald-300/60';
                const screenLabel = isAzure
                  ? 'All eyes this way please — 2.39:1 Scope Screen (Infinity Vision Passive 3D)'
                  : 'All eyes this way please — 2.39:1 Scope Screen';

                return (
                  <div className="min-w-max mx-auto flex flex-col gap-5 sm:gap-7">
                    {triadSections.map((section) => {
                      const sectionRows = section.rowIndices
                        .map((idx) => ({
                          spec: triadSpecs.find((r) => r.rowIndex === idx)!,
                          seats: rowsGrouped.find(([rIdx]) => rIdx === idx)?.[1].seats ?? [],
                        }))
                        .filter((entry) => entry.spec && entry.seats.length > 0);

                      return (
                        <React.Fragment key={section.id}>
                          <div className="flex flex-col gap-2 sm:gap-2.5">
                            <div className="flex items-center justify-between gap-4 border-b border-white/[0.1] pb-1.5 px-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className="inline-block h-2.5 w-2.5 rounded-xs border border-white/25 shrink-0"
                                  style={{ backgroundColor: section.colorHex }}
                                />
                                <span className="text-[11px] sm:text-xs font-semibold tracking-[0.14em] text-[#F4F1EA]/90">
                                  {section.label}
                                </span>
                                <span className="font-mono-tabular text-[10px] sm:text-[11px] text-neutral-400">
                                  ({section.count})
                                </span>
                              </div>
                              <span className="font-mono-tabular text-[10px] sm:text-[11px] text-neutral-400">
                                {section.subtitle}
                              </span>
                            </div>

                            <div className="flex flex-col items-center gap-1.5 sm:gap-2">
                              {sectionRows.map(({ spec, seats }) => {
                                const blocks: SeatData[][] = [];
                                let offset = 0;
                                for (const count of spec.blocks) {
                                  blocks.push(seats.slice(offset, offset + count));
                                  offset += count;
                                }

                                return (
                                  <div
                                    key={spec.rowLabel}
                                    className="flex items-center gap-1.5 sm:gap-3"
                                  >
                                    <span className="font-mono-tabular w-4 sm:w-6 text-right text-[10px] sm:text-xs font-medium text-neutral-400">
                                      {spec.rowLabel}
                                    </span>

                                    <div className="flex items-center gap-1 sm:gap-1.5">
                                      {blocks.map((blockSeats, bIdx) => (
                                        <React.Fragment key={`${spec.rowLabel}-b${bIdx}`}>
                                          <div className="flex items-center gap-0.5 sm:gap-1">
                                            {blockSeats.map((s) => renderSeatButton(s, seatSizeClass))}
                                          </div>
                                          {bIdx < blocks.length - 1 && (
                                            <div
                                              className={`w-2.5 sm:w-6 flex items-center justify-center text-[8px] sm:text-[10px] select-none ${aisleDotClass}`}
                                              aria-hidden="true"
                                            >
                                              ·
                                            </div>
                                          )}
                                        </React.Fragment>
                                      ))}
                                    </div>

                                    <span className="font-mono-tabular w-4 sm:w-6 text-left text-[10px] sm:text-xs font-medium text-neutral-400">
                                      {spec.rowLabel}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Cross-aisle concourse banners matching physical 3D risers & entrances */}
                          {isAmber && section.id === 'exec_plus' && (
                            <div className="flex items-center justify-between border-y border-dashed border-amber-400/40 bg-amber-950/20 py-2 px-3 rounded-sm text-[9px] sm:text-[11px] font-semibold tracking-wider text-amber-200">
                              <span>← LEFT ENTRANCE</span>
                              <span className="text-amber-300/80 font-mono-tabular">
                                WIDE CROSS-AISLE CONCOURSE (BETWEEN N &amp; O)
                              </span>
                              <span>RIGHT ENTRANCE →</span>
                            </div>
                          )}

                          {isAzure && section.id === 'exec_plus' && (
                            <div className="flex items-center justify-center border-y border-dashed border-cyan-400/40 bg-cyan-950/20 py-2 px-3 rounded-sm text-[9px] sm:text-[11px] font-semibold tracking-wider text-cyan-200">
                              <span className="font-mono-tabular">
                                SWEEPING CENTRAL CONCOURSE (BETWEEN L &amp; M)
                              </span>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}

                    {/* Front entrance placement callout matching physical 3D portals */}
                    {isAzure && (
                      <div className="flex items-center justify-start px-2 pt-1">
                        <span className="text-[8px] sm:text-[10px] font-bold tracking-wider text-cyan-200 bg-cyan-950/75 border border-cyan-400/45 rounded px-2 py-0.5 whitespace-nowrap">
                          ← Front-Left ENTRANCE Promenade
                        </span>
                      </div>
                    )}

                    {!isAmber && !isAzure && (
                      <div className="flex items-center justify-start px-2 pt-1">
                        <span className="text-[8px] sm:text-[10px] font-bold tracking-wider text-emerald-200 bg-emerald-950/75 border border-emerald-400/45 rounded px-2 py-0.5 whitespace-nowrap">
                          ← Front-Left ENTRANCE Alcove
                        </span>
                      </div>
                    )}

                    <div className="mx-auto mt-2 sm:mt-4 max-w-xl w-full text-center">
                      <div
                        className={`mx-auto h-2.5 sm:h-3.5 w-full rounded-b-sm border bg-gradient-to-t to-transparent ${screenBorderClass}`}
                      />
                      <p className="mt-1.5 text-[11px] sm:text-xs font-medium text-neutral-400">
                        {screenLabel}
                      </p>
                    </div>
                  </div>
                );
              })()
            ) : (
            <div className="min-w-max mx-auto flex flex-col gap-5 sm:gap-7">
                {/* Entrance Position Indicator Aligned to Real Auditorium Door */}
                <div
                  className={`flex items-center ${entranceHint.align} border-b border-dashed border-[#f4b860]/30 pb-2 px-1 text-[10px] sm:text-[11px] text-[#f4b860]/90`}
                >
                  <span className="font-semibold">{entranceHint.text}</span>
                </div>

                {theaterSections.map((section) => {
                  const mediumCompactSeat = config.seatsPerRow >= 14 && config.seatsPerRow < 20;
                  const compactSeat = config.seatsPerRow >= 20 && config.seatsPerRow < 27;
                  const ultraCompactSeat = config.seatsPerRow >= 27;
                  const sizeClass = ultraCompactSeat
                    ? 'h-[17px] w-[17px] sm:h-6 sm:w-6 text-[7px] sm:text-[9px]'
                    : compactSeat
                      ? 'h-[19px] w-[19px] sm:h-7 sm:w-7 text-[7.5px] sm:text-[9.5px]'
                      : mediumCompactSeat
                        ? 'h-[20px] w-[20px] sm:h-8 sm:w-8 text-[7.5px] sm:text-[10px]'
                        : 'h-[22px] w-[22px] sm:h-8 sm:w-8 text-[8px] sm:text-[10px]';

                  return (
                    <div key={section.id} className="flex flex-col gap-2 sm:gap-2.5">
                      <div className="flex items-center justify-between border-b border-white/[0.1] pb-1.5 px-1">
                        <span className="text-[11px] sm:text-xs font-semibold tracking-[0.14em] text-[#F4F1EA]/90">
                          {section.label}
                        </span>
                        <span className="font-mono-tabular text-[10px] sm:text-[11px] text-neutral-500">
                          {section.rows.length === 1
                            ? `Row ${section.rows[0][1].rowLabel}`
                            : `Rows ${section.rows[section.rows.length - 1][1].rowLabel}–${section.rows[0][1].rowLabel}`}
                        </span>
                      </div>

                      <div className="flex flex-col items-center gap-1.5 sm:gap-2">
                        {section.rows.map(([rowIdx, group]) => {
                          const staggerClass =
                            config.seatPattern === 'staggered'
                              ? rowIdx % 2 === 1
                                ? 'translate-x-1 sm:translate-x-2.5'
                                : '-translate-x-0.5 sm:-translate-x-1.5'
                              : '';
                          return (
                            <div
                              key={group.rowLabel}
                              className={`flex items-center gap-1.5 sm:gap-3 ${staggerClass}`}
                            >
                              {/* Left Row Label */}
                              <span className="font-mono-tabular w-4 sm:w-6 text-right text-[10px] sm:text-xs font-medium text-neutral-400">
                                {group.rowLabel}
                              </span>

                              <div className="flex items-center gap-1 sm:gap-1.5">
                                {group.seats.map((seat) => {
                                  const hasAisleAfter = config.aisleAfterSeats.includes(seat.seatNumber);
                                  const hasPodGapAfter =
                                    !hasAisleAfter &&
                                    ((config.seatPattern === 'twin_pods' && seat.seatNumber % 2 === 0) ||
                                      (config.seatPattern === 'four_seat_pods' &&
                                        isFourSeatPodBreakAfter(seat.seatNumber, config))) &&
                                    seat.seatNumber < config.seatsPerRow;

                                  return (
                                    <React.Fragment key={seat.id}>
                                      {renderSeatButton(seat, sizeClass)}
                                      {hasPodGapAfter && <div className="w-1.5 sm:w-3.5" aria-hidden="true" />}
                                      {hasAisleAfter && (
                                        <div
                                          className="w-2.5 sm:w-7 flex items-center justify-center text-[8px] sm:text-[10px] text-[#f4b860]/50 select-none"
                                          aria-hidden="true"
                                        >
                                          ·
                                        </div>
                                      )}
                                    </React.Fragment>
                                  );
                                })}
                              </div>

                              {/* Right Row Label */}
                              <span className="font-mono-tabular w-4 sm:w-6 text-left text-[10px] sm:text-xs font-medium text-neutral-400">
                                {group.rowLabel}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Bottom Screen Direction Graphic (Unified Across All Theaters) */}
                <div className="mx-auto mt-3 sm:mt-5 max-w-lg w-full text-center">
                  <div
                    className={`mx-auto h-2.5 sm:h-3.5 w-full rounded-b-sm border border-[#7dd3fc]/35 bg-gradient-to-t from-[#38bdf8]/25 to-transparent ${
                      config.screenCurvature > 0.15 ? 'scale-y-125' : ''
                    }`}
                  />
                  <p className="mt-1.5 text-[11px] sm:text-xs font-medium text-neutral-400">
                    All eyes this way please — Screen
                  </p>
                </div>
              </div>
            )}

            {config.seatsPerRow >= 20 && (
              <p className="sm:hidden mt-2.5 text-center text-[10px] text-neutral-500">
                Swipe horizontally across the map to view all {config.seatsPerRow} seats per row
              </p>
            )}

            {hoveredSeat && (
              <div className="mt-4 sm:mt-6 border-t border-white/[0.06] pt-2.5 sm:pt-3 text-[11px] sm:text-xs text-neutral-400">
                Row {hoveredSeat.rowLabel} · Seat {hoveredSeat.seatNumber}
                {hoveredSeat.id === bestSeatId ? ' · Recommended Best Seat' : ''}
              </div>
            )}
          </div>

          {/* Right Sidebar: Best Seat Suggestion + Selected Seat Details */}
          <div className="lg:col-span-4 space-y-3.5 sm:space-y-6">
            {bestRecommendation && (
              <section className="rounded-lg sm:rounded-xl border border-sky-400/30 bg-[#0E131B] p-3.5 sm:p-6 space-y-2.5 sm:space-y-4">
                <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-2.5 sm:pb-4">
                  <div className="space-y-0.5 sm:space-y-1">
                    <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                      Recommended Best Seat
                    </p>
                    <h2 className="font-display text-lg sm:text-2xl font-semibold text-[#F4F1EA]">
                      Seat {bestRecommendation.seat.id}
                    </h2>
                    <p className="font-mono-tabular text-[11px] sm:text-xs text-neutral-300">
                      {bestRecommendation.overallHeadline} · {bestRecommendation.seat.status}
                    </p>
                  </div>
                  <Award className="h-4 w-4 sm:h-5 sm:w-5 text-sky-300 shrink-0 mt-0.5 sm:mt-1" />
                </div>

                <div className="space-y-1.5 sm:space-y-3 text-[11px] sm:text-xs leading-relaxed text-neutral-300">
                  <div>
                    <span className="font-semibold text-[#F4F1EA]">View &amp; Sightline: </span>
                    <span className="font-mono-tabular">{bestRecommendation.viewSummary}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#F4F1EA]">Audio Sweet Spot: </span>
                    <span>{bestRecommendation.audioSummary}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#F4F1EA]">Theatrical Experience: </span>
                    <span>{bestRecommendation.experienceSummary}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => selectSeat(bestRecommendation.seat.id)}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-md px-3.5 py-2.5 sm:px-4 sm:py-3 text-[11px] sm:text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                    selectedSeatId === bestRecommendation.seat.id
                      ? 'border border-sky-300/60 bg-sky-500/20 text-sky-200'
                      : 'bg-sky-500 text-white hover:bg-sky-400'
                  }`}
                >
                  {selectedSeatId === bestRecommendation.seat.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      <span>Best Seat Selected</span>
                    </>
                  ) : (
                    <span>Select Best Seat ({bestRecommendation.seat.id})</span>
                  )}
                </button>
              </section>
            )}

            <div className="rounded-lg sm:rounded-xl border border-white/[0.08] bg-[#0E0F13] p-3.5 sm:p-6 space-y-3.5 sm:space-y-6">
              <div className="border-b border-white/[0.08] pb-2.5 sm:pb-4">
                <h2 className="font-display text-lg sm:text-2xl font-semibold text-[#F4F1EA]">
                  {selectedSeat ? `Seat ${selectedSeat.id}` : 'No Seat Selected'}
                </h2>
              </div>

              {selectedSeat ? (
                <div className="space-y-2 sm:space-y-3 text-xs sm:text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="text-neutral-400">Theater</span>
                    <span className="text-[#F4F1EA] font-medium text-right">{config.shortName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-neutral-400">Row &amp; Seat</span>
                    <span className="font-mono-tabular text-[#F4F1EA] font-medium text-right">
                      Row {selectedSeat.rowLabel} · Seat {selectedSeat.seatNumber}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-neutral-400">Tier</span>
                    <span className="capitalize text-[#E5C158] font-medium text-right">
                      {selectedSeat.status}
                      {selectedSeat.id === bestSeatId ? ' · Best Seat' : ''}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs sm:text-sm text-neutral-400">
                  Choose an available seat or pick the recommended best seat above.
                </p>
              )}

              <button
                type="button"
                disabled={!selectedSeat}
                onClick={() => navigate('video_upload')}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-md px-5 py-3 sm:px-6 sm:py-4 text-[11px] sm:text-xs font-semibold uppercase tracking-wider transition-colors ${
                  selectedSeat
                    ? 'bg-[#D4AF37] text-[#070709] hover:bg-[#E5C158] cursor-pointer'
                    : 'bg-slate-700 text-slate-300 cursor-not-allowed'
                }`}
              >
                <span>Continue</span>
                <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
