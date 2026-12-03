import darkGreekMathBg from '../assets/images/greek_math_dark_bg_1796261056470.jpg';
import lightGreekMathBg from '../assets/images/greek_math_light_bg_1796261055964.jpg';

interface HellenicBackdropProps {
  /** 'hero' reveals more of the Greek architectural artwork (e.g. login screen); 'workspace' softens center contrast for data tables & charts. */
  intensity?: 'workspace' | 'hero';
}

export function HellenicBackdrop({ intensity = 'workspace' }: HellenicBackdropProps) {
  const isHero = intensity === 'hero';

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[#F4F7FA] dark:bg-[#090D16]"
      aria-hidden="true"
    >
      {/* Dark Mode: Nocturnal Aegean Marble, Doric Columns & Golden Euclidean Geometry */}
      <img
        src={darkGreekMathBg}
        alt=""
        referrerPolicy="no-referrer"
        className={`hidden dark:block h-full w-full object-cover object-center transition-opacity duration-500 ${
          isHero ? 'opacity-85' : 'opacity-60'
        }`}
      />

      {/* Light Mode: Pentelic Alabaster Marble, Classical Columns & Brushed Gold Geometry */}
      <img
        src={lightGreekMathBg}
        alt=""
        referrerPolicy="no-referrer"
        className={`block dark:hidden h-full w-full object-cover object-center transition-opacity duration-500 ${
          isHero ? 'opacity-65' : 'opacity-45'
        }`}
      />

      {/* Precision Euclidean Golden-Ratio & Compass Hairline Overlay (scales crisply on all screens) */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.14] dark:opacity-[0.16]"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <radialGradient id="hellenic-gold-glow" cx="50%" cy="20%" r="65%">
            <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.22" />
            <stop offset="65%" stopColor="#38BDF8" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#090D16" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1440" height="900" fill="url(#hellenic-gold-glow)" />
        {/* Large compass construction arcs */}
        <circle
          cx="1260"
          cy="140"
          r="260"
          stroke="currentColor"
          strokeWidth="0.75"
          strokeDasharray="4 6"
          className="text-amber-700 dark:text-amber-300/70"
        />
        <circle
          cx="1260"
          cy="140"
          r="161"
          stroke="currentColor"
          strokeWidth="0.75"
          className="text-amber-700/80 dark:text-amber-300/60"
        />
        {/* Golden ratio rectangle & tangent lines */}
        <path
          d="M 80 760 L 340 760 L 340 600 L 80 600 Z M 240 760 L 240 600 M 240 662 L 340 662"
          stroke="currentColor"
          strokeWidth="0.75"
          className="text-amber-800/70 dark:text-amber-300/50"
        />
        <path
          d="M 80 760 A 160 160 0 0 1 240 600 A 100 100 0 0 1 340 700"
          stroke="currentColor"
          strokeWidth="0.9"
          className="text-amber-700 dark:text-amber-400/70"
        />
      </svg>

      {/* Measured Contrast Scrim: preserves columns & math details on the flanks while keeping center data WCAG AA legible */}
      <div
        className={`absolute inset-0 ${
          isHero
            ? 'bg-gradient-to-b from-[#F4F7FA]/55 via-[#F4F7FA]/45 to-[#F4F7FA]/75 dark:from-[#090D16]/45 dark:via-[#090D16]/35 dark:to-[#090D16]/70'
            : 'bg-gradient-to-b from-[#F4F7FA]/72 via-[#F4F7FA]/64 to-[#F4F7FA]/82 dark:from-[#090D16]/62 dark:via-[#090D16]/56 dark:to-[#090D16]/78'
        }`}
      />
    </div>
  );
}

/** Subtle architectural Greek Key (Meander) hairline accent strip */
export function HellenicMeanderBorder({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`h-[5px] w-full overflow-hidden opacity-55 dark:opacity-50 ${className}`}
      style={{
        backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='10' viewBox='0 0 24 10' fill='none'%3E%3Cpath d='M0 8.5H9.5V2.5H4.5V6H7V4.5H6M12 8.5H21.5V2.5H16.5V6H19V4.5H18M9.5 8.5H12M21.5 8.5H24' stroke='%23D4AF37' stroke-width='1.1' stroke-linecap='square'/%3E%3C/svg%3E")`,
        backgroundRepeat: 'repeat-x',
        backgroundPosition: 'left center',
      }}
    />
  );
}
