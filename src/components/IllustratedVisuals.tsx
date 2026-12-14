import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { DiceRollRecord } from '../types/game';

interface BookCoverArtworkProps {
  src?: string;
  title: string;
  author: string;
  genre?: string;
  className?: string;
}

export const BookCoverArtwork: React.FC<BookCoverArtworkProps> = ({
  src,
  title,
  author,
  genre,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (src && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#1A1815] ${className}`}>
        <img
          src={src}
          alt={`Cover artwork for ${title}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/10" />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden border border-[#C99A3B]/25 bg-gradient-to-br from-[#231F1A] via-[#171512] to-[#12100E] p-5 text-[#ECE4D5] ${className}`}
    >
      <div className="flex items-center justify-between border-b border-[#C99A3B]/20 pb-2 text-[11px] tracking-widest text-[#C99A3B] uppercase">
        <span className="truncate">{genre || 'Literary Edition'}</span>
        <BookOpen className="h-3.5 w-3.5 shrink-0" />
      </div>

      <div className="my-auto py-4">
        <div className="mb-3 h-px w-10 bg-[#C99A3B]/50" />
        <h4 className="font-display text-xl leading-snug font-semibold text-[#F4ECE0] line-clamp-3">
          {title}
        </h4>
        <p className="mt-2 text-xs text-[#B5AB99]">{author}</p>
      </div>

      <div className="border-t border-[#C99A3B]/20 pt-2 text-[10px] tracking-wider text-[#8E8473] uppercase">
        Bookbound Folio
      </div>
    </div>
  );
};

interface CharacterPortraitProps {
  name: string;
  accentColor?: string;
  cloakColor?: string;
  size?: 'sm' | 'md' | 'lg';
  isPlayer?: boolean;
}

export const CharacterPortrait: React.FC<CharacterPortraitProps> = ({
  name,
  accentColor = '#C99A3B',
  cloakColor,
  size = 'md',
  isPlayer = false,
}) => {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const sizeClass =
    size === 'sm'
      ? 'h-9 w-9 text-xs'
      : size === 'lg'
        ? 'h-16 w-16 text-lg'
        : 'h-12 w-12 text-sm';

  const bgTone = cloakColor || accentColor;

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#C99A3B]/35 shadow-inner ${sizeClass}`}
      style={{
        background: `radial-gradient(circle at 35% 25%, ${bgTone}55, #181613 78%)`,
      }}
      aria-label={`${name} portrait`}
    >
      <svg
        viewBox="0 0 64 64"
        className="absolute inset-0 h-full w-full opacity-35"
        aria-hidden="true"
      >
        <circle cx="32" cy="23" r="10" fill={accentColor} />
        <path
          d="M14 56 C14 41, 50 41, 50 56 Z"
          fill={accentColor}
        />
        <circle
          cx="32"
          cy="32"
          r="29"
          fill="none"
          stroke="#C99A3B"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
      </svg>
      <span className="relative z-10 font-display font-bold tracking-wider text-[#F7F1E5]">
        {initials || '?'}
      </span>
      {isPlayer && (
        <span
          className="absolute right-0.5 bottom-0.5 h-2 w-2 rounded-full bg-[#C99A3B]"
          title="Your Character"
        />
      )}
    </div>
  );
};

interface DiceRollerDisplayProps {
  rolling: boolean;
  lastRoll: DiceRollRecord | null;
}

export const DiceRollerDisplay: React.FC<DiceRollerDisplayProps> = ({
  rolling,
  lastRoll,
}) => {
  return (
    <div className="flex items-center gap-4 rounded-lg border border-[#322D26] bg-[#181613] px-4 py-3">
      <div
        className={`relative flex h-14 w-14 shrink-0 items-center justify-center transition-transform duration-500 ${
          rolling ? 'animate-spin scale-110' : ''
        }`}
      >
        <svg viewBox="0 0 100 100" className="h-full w-full drop-shadow">
          <polygon
            points="50,5 93,28 93,72 50,95 7,72 7,28"
            fill="#1D1A16"
            stroke="#C99A3B"
            strokeWidth="3"
          />
          <polygon
            points="50,12 85,32 50,88 15,32"
            fill="none"
            stroke="#C99A3B"
            strokeOpacity="0.45"
            strokeWidth="1.5"
          />
          <line
            x1="7"
            y1="28"
            x2="93"
            y2="28"
            stroke="#C99A3B"
            strokeOpacity="0.35"
            strokeWidth="1.2"
          />
        </svg>
        <span className="font-tabular absolute text-sm font-semibold text-[#F4ECE0]">
          {rolling ? '...' : lastRoll ? lastRoll.roll : '20'}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        {rolling ? (
          <div>
            <p className="font-display text-base font-semibold text-[#E0B85C]">
              Casting Fate Die...
            </p>
            <p className="text-xs text-[#A39887]">
              Weighing skill, circumstance, and character reactions
            </p>
          </div>
        ) : lastRoll ? (
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#A39887]">
              <span className="font-semibold text-[#ECE4D5]">{lastRoll.skill} Check</span>
              <span aria-hidden="true">·</span>
              <span className="font-tabular">
                d20 ({lastRoll.roll}) + {lastRoll.modifier} = {lastRoll.total} vs DC {lastRoll.dc}
              </span>
            </div>
            <p
              className={`mt-0.5 font-display text-base font-semibold ${
                lastRoll.outcome === 'Critical Success'
                  ? 'text-[#E0B85C]'
                  : lastRoll.outcome === 'Success'
                    ? 'text-[#7DB38A]'
                    : lastRoll.outcome === 'Partial Success'
                      ? 'text-[#D39E54]'
                      : 'text-[#C96B61]'
              }`}
            >
              {lastRoll.outcome}
            </p>
          </div>
        ) : (
          <div>
            <p className="font-display text-base font-semibold text-[#ECE4D5]">
              Polyhedral Fate Die Ready
            </p>
            <p className="text-xs text-[#9E9484]">
              Challenges automatically roll d20 + your character skill rank
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
