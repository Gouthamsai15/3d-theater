import React, { useRef, useState } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import {
  HERO_CINEMA_IMAGE,
  THEATER_CATEGORIES,
  getTheatersByCategory,
} from '../../config/theaters/theaterConfigs';
import { TheaterCategoryId, TheaterId } from '../../types/cinema';
import { useCinemaStore } from '../../store/cinemaStore';

interface HomePageProps {
  aboutSectionRef: React.RefObject<HTMLElement | null>;
}

const HOW_IT_WORKS_STEPS = [
  { number: '01', title: 'Choose Theater' },
  { number: '02', title: 'Select Seat' },
  { number: '03', title: 'Upload Video' },
  { number: '04', title: 'Watch in 3D' },
];

export const HomePage: React.FC<HomePageProps> = ({ aboutSectionRef }) => {
  const { selectTheater, navigate } = useCinemaStore();
  const theatersSectionRef = useRef<HTMLElement>(null);
  const [activeAmbienceByCat, setActiveAmbienceByCat] = useState<
    Record<TheaterCategoryId, TheaterId>
  >({
    standard_2d: 'standard_2d',
    imax: 'imax',
    '4dx': '4dx',
    dolby: 'dolby',
    ice: 'ice',
    private_luxury: 'private_luxury',
    screenx: 'screenx',
    beach: 'beach',
    infinity_vision: 'infinity_vision_lumiere',
  });

  const scrollToTheaters = () => {
    theatersSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="bg-[#070709] text-[#F4F1EA]">
      {/* Full-Width Immersive Hero Section */}
      <section className="relative min-h-[62vh] sm:min-h-[84vh] w-full overflow-hidden flex items-end">
        <div className="absolute inset-0 overflow-hidden">
          <img
            src={HERO_CINEMA_IMAGE}
            alt="Luxury virtual cinema auditorium interior"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover hero-ken-burns"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070709] via-[#070709]/65 to-[#070709]/35" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070709]/90 via-[#070709]/45 to-transparent" />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 pb-10 pt-20 sm:px-6 sm:pb-16 sm:pt-28 lg:px-10 lg:pb-24">
          <div className="max-w-3xl space-y-4 sm:space-y-6">
            <h1
              className="font-display font-semibold tracking-tight text-[#F4F1EA] leading-[1.03]"
              style={{ fontSize: 'clamp(1.9rem, 5vw, 4.5rem)', textWrap: 'balance' }}
            >
              YOUR CINEMA. YOUR SEAT. YOUR EXPERIENCE.
            </h1>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 pt-1 sm:pt-2">
              <button
                type="button"
                onClick={() => navigate('theaters')}
                className="inline-flex items-center gap-2 rounded-md bg-[#D4AF37] px-4 py-2.5 sm:px-7 sm:py-3.5 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#070709] cursor-pointer transition-colors hover:bg-[#E5C158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
              >
                <span>Enter Cinema</span>
                <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
              <button
                type="button"
                onClick={scrollToTheaters}
                className="inline-flex items-center gap-2 rounded-md border border-white/20 bg-black/40 px-4 py-2.5 sm:px-7 sm:py-3.5 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#F4F1EA] cursor-pointer transition-colors hover:border-[#D4AF37]/60 hover:bg-white/5"
              >
                <span>Explore Theaters</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Theater Categories × Ambiences Exploration Section (2 per row on mobile) */}
      <section
        ref={theatersSectionRef}
        id="explore-theaters"
        className="mx-auto max-w-[1440px] px-3.5 py-10 sm:px-6 sm:py-20 lg:px-10 lg:py-24"
      >
        <div className="flex items-end justify-between gap-4 border-b border-white/[0.08] pb-3.5 sm:pb-6">
          <h2 className="font-display text-2xl sm:text-4xl font-semibold text-[#F4F1EA]">
            Theaters
          </h2>
          <button
            type="button"
            onClick={() => navigate('theaters')}
            className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#D4AF37] hover:text-[#E5C158] cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>View All</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-5 sm:mt-12 grid grid-cols-2 gap-2.5 sm:gap-6 lg:grid-cols-3 lg:gap-8">
          {THEATER_CATEGORIES.map((category) => {
            const variants = getTheatersByCategory(category.categoryId);
            const activeId = activeAmbienceByCat[category.categoryId];
            const theater =
              variants.find((v) => v.theaterId === activeId) || variants[0];
            const totalSeats = theater.seatingRows * theater.seatsPerRow;

            return (
              <article
                key={category.categoryId}
                className="group flex flex-col justify-between overflow-hidden rounded-lg sm:rounded-xl border border-white/[0.08] bg-[#0E0F13] transition-colors hover:border-[#D4AF37]/45"
              >
                <div>
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#14161D]">
                    <img
                      src={theater.previewImage}
                      alt={theater.theaterName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div
                      className="pointer-events-none absolute inset-0 opacity-35 mix-blend-color"
                      style={{
                        background: `linear-gradient(135deg, ${theater.ambienceSwatches[0]}, ${theater.ambienceSwatches[1]})`,
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0E0F13] via-transparent to-black/30 opacity-90" />
                    <div className="absolute top-2 left-2 sm:top-3 sm:left-3 max-w-[calc(100%-16px)] truncate rounded bg-black/75 px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-[#D4AF37]">
                      {category.name}
                    </div>
                  </div>

                  <div className="p-2.5 sm:p-6 space-y-1.5 sm:space-y-3">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] sm:text-xs text-[#D4AF37]">
                      <span className="truncate max-w-full">{theater.ambienceName}</span>
                      <span aria-hidden="true" className="hidden sm:inline">·</span>
                      <span className="font-mono-tabular">{totalSeats} Seats</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{theater.screenWidth}m</span>
                    </div>

                    <h3 className="font-display text-sm sm:text-2xl font-semibold text-[#F4F1EA] leading-tight line-clamp-2">
                      {theater.theaterName}
                    </h3>

                    {/* Ambience Switcher */}
                    <div className="pt-0.5 sm:pt-1">
                      <div
                        className={`grid gap-1 sm:gap-1.5 ${
                          variants.length === 1
                            ? 'grid-cols-1'
                            : variants.length === 2
                              ? 'grid-cols-2'
                              : 'grid-cols-3'
                        }`}
                      >
                        {variants.map((v) => {
                          const selected = v.theaterId === theater.theaterId;
                          return (
                            <button
                              key={v.theaterId}
                              type="button"
                              onClick={() =>
                                setActiveAmbienceByCat((prev) => ({
                                  ...prev,
                                  [category.categoryId]: v.theaterId,
                                }))
                              }
                              className={`flex flex-col items-start gap-0.5 sm:gap-1 rounded border px-1 py-1 sm:px-2 sm:py-1.5 text-left transition-colors cursor-pointer min-w-0 ${
                                selected
                                  ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F4F1EA]'
                                  : 'border-white/10 bg-white/[0.02] text-neutral-400 hover:border-white/25 hover:text-neutral-200'
                              }`}
                            >
                              <div className="flex items-center gap-0.5 sm:gap-1">
                                {v.ambienceSwatches.map((hex, idx) => (
                                  <span
                                    key={idx}
                                    className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-xs border border-white/25"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </div>
                              <span className="w-full truncate text-[8.5px] sm:text-[10px] font-medium">
                                {v.shortName}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-2.5 pb-2.5 pt-1 sm:px-6 sm:pb-6 sm:pt-2">
                  <button
                    type="button"
                    onClick={() => selectTheater(theater.theaterId, 'theater_details')}
                    className="inline-flex w-full items-center justify-between gap-1.5 rounded-md sm:rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 sm:px-4 sm:py-3 text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#F4F1EA] cursor-pointer transition-colors group-hover:border-[#D4AF37]/60 group-hover:bg-[#D4AF37] group-hover:text-[#070709]"
                  >
                    <span className="truncate">Explore {theater.shortName}</span>
                    <ArrowRight className="h-3 w-3 sm:h-4 sm:w-4 shrink-0" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Quick Steps Strip */}
      <section className="border-t border-white/[0.08] bg-[#0B0C10]">
        <div className="mx-auto max-w-[1440px] px-3.5 py-8 sm:px-6 sm:py-12 lg:px-10">
          <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
            {HOW_IT_WORKS_STEPS.map((step) => (
              <div key={step.number} className="border-t border-white/[0.1] pt-3 sm:pt-4 space-y-1 sm:space-y-1.5">
                <span className="font-mono-tabular text-[11px] sm:text-xs font-medium text-[#D4AF37]">
                  {step.number}
                </span>
                <h3 className="text-xs sm:text-base font-semibold text-[#F4F1EA]">{step.title}</h3>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Local Privacy Strip */}
      <section
        ref={aboutSectionRef}
        id="about-experience"
        className="border-t border-white/[0.08] bg-[#070709]"
      >
        <div className="mx-auto flex max-w-[1440px] items-center gap-2.5 sm:gap-3 px-3.5 py-6 sm:px-6 sm:py-10 lg:px-10">
          <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5 text-[#D4AF37] shrink-0" />
          <p className="text-xs sm:text-sm text-neutral-300">
            Private local playback — your videos stay on your device.
          </p>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-white/[0.08] bg-[#050507]">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 sm:gap-4 px-3.5 py-6 sm:px-6 sm:py-8 sm:flex-row sm:items-center sm:justify-between lg:px-10">
          <p className="font-display text-base sm:text-lg font-semibold text-[#F4F1EA]">Aurelia Cinema</p>

          <div className="flex flex-wrap items-center gap-5 sm:gap-6 text-xs text-neutral-400">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="hover:text-[#F4F1EA] cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => navigate('theaters')}
              className="hover:text-[#F4F1EA] cursor-pointer"
            >
              Theaters
            </button>
            <button
              type="button"
              onClick={() => aboutSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="hover:text-[#F4F1EA] cursor-pointer"
            >
              Privacy
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
