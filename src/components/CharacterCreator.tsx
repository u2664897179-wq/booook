import React, { useState } from 'react';
import { ArrowLeft, Compass, Minus, Plus, Shield, Sparkles } from 'lucide-react';
import {
  BookDefinition,
  PlayerCharacter,
  PreferredApproach,
} from '../types/game';
import { CharacterPortrait } from './IllustratedVisuals';

interface CharacterCreatorProps {
  initialProfile: PlayerCharacter;
  targetBook?: BookDefinition | null;
  onSaveProfile: (profile: PlayerCharacter) => void;
  onStartAdventure?: (book: BookDefinition, character: PlayerCharacter) => void;
  onBack?: () => void;
  isStarting?: boolean;
}

const APPROACHES: { value: PreferredApproach; summary: string }[] = [
  {
    value: 'Diplomacy',
    summary: 'Calm tensions through persuasion, empathy, and careful alliances.',
  },
  {
    value: 'Courageous Action',
    summary: 'Step forward first when danger strikes and inspire others by example.',
  },
  {
    value: 'Observation & Strategy',
    summary: 'Notice details others miss and plan two steps ahead.',
  },
  {
    value: 'Resourcefulness',
    summary: 'Improvise tools, shelter, and clever solutions from whatever is at hand.',
  },
  {
    value: 'Empathy',
    summary: 'Listen closely to hidden fears and earn enduring personal trust.',
  },
];

const SUGGESTED_STRENGTHS = [
  'Keen observer',
  'Calm mediator',
  'Quick thinker',
  'Steady nerve',
  'Nimble climber',
  'Natural storyteller',
  'Loyal friend',
  'Sharp memory',
];

const SUGGESTED_WEAKNESSES = [
  'Overthinks tough choices',
  'Stubborn once decided',
  'Too quick to trust',
  'Impatient with bullies',
  'Restless in quiet moments',
  'Carries heavy self-doubt',
];

const CLOAK_TONES = [
  { label: 'Forest Moss', hex: '#4A5D4E' },
  { label: 'Deep Lapis', hex: '#2D4D6B' },
  { label: 'Burnished Amber', hex: '#9A6E2A' },
  { label: 'Crimson Clay', hex: '#7F3C37' },
  { label: 'Charcoal Slate', hex: '#474645' },
];

const SKILL_NAMES = [
  'Survival',
  'Persuasion',
  'Athletics',
  'Perception',
  'Lore',
  'Craftiness',
];

const MAX_SKILL_POINTS = 18;

export const CharacterCreator: React.FC<CharacterCreatorProps> = ({
  initialProfile,
  targetBook,
  onSaveProfile,
  onStartAdventure,
  onBack,
  isStarting = false,
}) => {
  const [char, setChar] = useState<PlayerCharacter>(() => ({
    ...initialProfile,
    appearance: { ...initialProfile.appearance },
    strengths: [...initialProfile.strengths],
    weaknesses: [...initialProfile.weaknesses],
    skills: { ...initialProfile.skills },
  }));
  const [customStrength, setCustomStrength] = useState('');
  const [customWeakness, setCustomWeakness] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const totalPointsUsed = SKILL_NAMES.reduce(
    (sum, s) => sum + (char.skills[s] ?? 1),
    0
  );
  const pointsRemaining = MAX_SKILL_POINTS - totalPointsUsed;

  const adjustSkill = (skill: string, delta: number) => {
    const current = char.skills[skill] ?? 1;
    const next = current + delta;
    if (next < 1 || next > 7) return;
    if (delta > 0 && pointsRemaining <= 0) return;
    setChar((prev) => ({
      ...prev,
      skills: { ...prev.skills, [skill]: next },
    }));
  };

  const toggleTrait = (field: 'strengths' | 'weaknesses', trait: string) => {
    setChar((prev) => {
      const exists = prev[field].includes(trait);
      if (exists) {
        return { ...prev, [field]: prev[field].filter((t) => t !== trait) };
      }
      if (prev[field].length >= 4) return prev;
      return { ...prev, [field]: [...prev[field], trait] };
    });
  };

  const addCustomTrait = (
    field: 'strengths' | 'weaknesses',
    value: string,
    clear: () => void
  ) => {
    const trimmed = value.trim();
    if (!trimmed || char[field].includes(trimmed) || char[field].length >= 4) return;
    setChar((prev) => ({ ...prev, [field]: [...prev[field], trimmed] }));
    clear();
  };

  const handleSaveOnly = () => {
    onSaveProfile(char);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2400);
  };

  const handleEnterWorld = (e: React.FormEvent) => {
    e.preventDefault();
    if (!char.firstName.trim()) return;
    onSaveProfile(char);
    if (targetBook && onStartAdventure) {
      onStartAdventure(targetBook, char);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#2C2822] pb-6">
        <div>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="mb-3 inline-flex items-center gap-2 text-xs font-medium text-[#B5AB99] transition-colors hover:text-[#ECE4D5] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
          )}
          <h1 className="font-display text-3xl font-semibold text-[#F4ECE0] sm:text-4xl">
            {targetBook
              ? `Create Your Character for ${targetBook.title}`
              : 'Character Profile'}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#A89E8E]">
            {targetBook
              ? `Step into ${targetBook.title} as an original central character. Existing characters will remember your choices and judge you by your actions.`
              : 'Customize your default adventurer profile before entering any book world.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleSaveOnly}
            className="rounded-lg border border-[#3B352C] bg-[#1C1915] px-4 py-2 text-sm font-medium text-[#ECE4D5] transition-colors hover:border-[#C99A3B]/60 whitespace-nowrap shrink-0"
          >
            {savedNotice ? 'Profile Saved' : 'Save Profile'}
          </button>
          {targetBook && onStartAdventure && (
            <button
              type="button"
              disabled={isStarting || !char.firstName.trim()}
              onClick={handleEnterWorld}
              className="inline-flex items-center gap-2 rounded-lg bg-[#C99A3B] px-5 py-2.5 text-sm font-semibold text-[#11100E] transition-colors hover:bg-[#D9AC4F] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Compass className="h-4 w-4" />
              {isStarting ? 'Opening First Chapter...' : 'Enter This World'}
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleEnterWorld} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Form Column */}
        <div className="space-y-8 lg:col-span-8">
          {/* Identity & Appearance */}
          <section className="rounded-xl border border-[#2C2822] bg-[#171512] p-6">
            <h2 className="font-display text-xl font-semibold text-[#F4ECE0]">
              Identity & Appearance
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#B5AB99]">
                  First Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={char.firstName}
                  onChange={(e) => setChar({ ...char, firstName: e.target.value })}
                  placeholder="e.g. Rowan, Clara, Leo"
                  className="mt-1.5 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2.5 text-sm text-[#ECE4D5] placeholder:text-[#665F54] focus:border-[#C99A3B] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#B5AB99]">
                  Portrait Crest Tone
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {CLOAK_TONES.map((tone) => (
                    <button
                      key={tone.hex}
                      type="button"
                      onClick={() =>
                        setChar({
                          ...char,
                          appearance: { ...char.appearance, cloakColor: tone.hex },
                        })
                      }
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                        char.appearance.cloakColor === tone.hex
                          ? 'border-[#C99A3B] bg-[#24201A] text-[#F4ECE0]'
                          : 'border-[#2E2A24] bg-[#11100E] text-[#A39887] hover:border-[#4A4338]'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-sm"
                        style={{ backgroundColor: tone.hex }}
                      />
                      <span className="whitespace-nowrap">{tone.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#B5AB99]">Hair</label>
                <input
                  type="text"
                  value={char.appearance.hair}
                  onChange={(e) =>
                    setChar({
                      ...char,
                      appearance: { ...char.appearance, hair: e.target.value },
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2 text-sm text-[#ECE4D5] focus:border-[#C99A3B] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#B5AB99]">Eyes</label>
                <input
                  type="text"
                  value={char.appearance.eyes}
                  onChange={(e) =>
                    setChar({
                      ...char,
                      appearance: { ...char.appearance, eyes: e.target.value },
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2 text-sm text-[#ECE4D5] focus:border-[#C99A3B] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#B5AB99]">Build</label>
                <input
                  type="text"
                  value={char.appearance.build}
                  onChange={(e) =>
                    setChar({
                      ...char,
                      appearance: { ...char.appearance, build: e.target.value },
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2 text-sm text-[#ECE4D5] focus:border-[#C99A3B] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#B5AB99]">
                  Distinguishing Detail
                </label>
                <input
                  type="text"
                  value={char.appearance.distinguishingTrait}
                  onChange={(e) =>
                    setChar({
                      ...char,
                      appearance: {
                        ...char.appearance,
                        distinguishingTrait: e.target.value,
                      },
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2 text-sm text-[#ECE4D5] focus:border-[#C99A3B] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#B5AB99]">
                  Clothing & Travel Attire
                </label>
                <input
                  type="text"
                  value={char.clothing}
                  onChange={(e) => setChar({ ...char, clothing: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2 text-sm text-[#ECE4D5] focus:border-[#C99A3B] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Personality, Strengths & Weaknesses */}
          <section className="rounded-xl border border-[#2C2822] bg-[#171512] p-6">
            <h2 className="font-display text-xl font-semibold text-[#F4ECE0]">
              Personality & Temperament
            </h2>

            <div className="mt-4">
              <label className="block text-xs font-medium text-[#B5AB99]">
                Personality Description
              </label>
              <textarea
                rows={2}
                value={char.personality}
                onChange={(e) => setChar({ ...char, personality: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2.5 text-sm text-[#ECE4D5] focus:border-[#C99A3B] focus:outline-none"
              />
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#B5AB99]">
                    Strengths (up to 4)
                  </label>
                  <span className="font-tabular text-xs text-[#8E8473]">
                    {char.strengths.length}/4
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SUGGESTED_STRENGTHS.map((trait) => {
                    const active = char.strengths.includes(trait);
                    return (
                      <button
                        key={trait}
                        type="button"
                        onClick={() => toggleTrait('strengths', trait)}
                        className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                          active
                            ? 'border-[#C99A3B] bg-[#C99A3B]/15 text-[#F4ECE0]'
                            : 'border-[#2E2A24] bg-[#11100E] text-[#9E9484] hover:border-[#4A4338]'
                        }`}
                      >
                        {trait}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={customStrength}
                    onChange={(e) => setCustomStrength(e.target.value)}
                    placeholder="Add custom strength..."
                    className="min-w-0 flex-1 rounded-md border border-[#322D26] bg-[#11100E] px-3 py-1.5 text-xs text-[#ECE4D5] focus:border-[#C99A3B] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      addCustomTrait('strengths', customStrength, () =>
                        setCustomStrength('')
                      )
                    }
                    className="rounded-md border border-[#3B352C] px-3 py-1.5 text-xs text-[#ECE4D5] hover:border-[#C99A3B]"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#B5AB99]">
                    Weaknesses (up to 4)
                  </label>
                  <span className="font-tabular text-xs text-[#8E8473]">
                    {char.weaknesses.length}/4
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SUGGESTED_WEAKNESSES.map((trait) => {
                    const active = char.weaknesses.includes(trait);
                    return (
                      <button
                        key={trait}
                        type="button"
                        onClick={() => toggleTrait('weaknesses', trait)}
                        className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                          active
                            ? 'border-[#B86A5A] bg-[#B86A5A]/15 text-[#F4ECE0]'
                            : 'border-[#2E2A24] bg-[#11100E] text-[#9E9484] hover:border-[#4A4338]'
                        }`}
                      >
                        {trait}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={customWeakness}
                    onChange={(e) => setCustomWeakness(e.target.value)}
                    placeholder="Add custom flaw..."
                    className="min-w-0 flex-1 rounded-md border border-[#322D26] bg-[#11100E] px-3 py-1.5 text-xs text-[#ECE4D5] focus:border-[#C99A3B] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      addCustomTrait('weaknesses', customWeakness, () =>
                        setCustomWeakness('')
                      )
                    }
                    className="rounded-md border border-[#3B352C] px-3 py-1.5 text-xs text-[#ECE4D5] hover:border-[#C99A3B]"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {/* Preferred Approach */}
            <div className="mt-6">
              <label className="block text-xs font-medium text-[#B5AB99]">
                Preferred Approach to Challenges
              </label>
              <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {APPROACHES.map((app) => {
                  const selected = char.preferredApproach === app.value;
                  return (
                    <button
                      key={app.value}
                      type="button"
                      onClick={() =>
                        setChar({ ...char, preferredApproach: app.value })
                      }
                      className={`rounded-lg border p-3 text-left transition-colors ${
                        selected
                          ? 'border-[#C99A3B] bg-[#C99A3B]/10'
                          : 'border-[#2C2822] bg-[#11100E] hover:border-[#453E34]'
                      }`}
                    >
                      <p className="text-sm font-medium text-[#F4ECE0]">{app.value}</p>
                      <p className="mt-0.5 text-xs text-[#9E9484]">{app.summary}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Skills Allocation */}
          <section className="rounded-xl border border-[#2C2822] bg-[#171512] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#F4ECE0]">
                  Starting Skills
                </h2>
                <p className="text-xs text-[#9E9484]">
                  Skills improve further through trials and choices during your adventure.
                </p>
              </div>
              <div className="font-tabular text-sm font-medium text-[#E0B85C]">
                {pointsRemaining} points available
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SKILL_NAMES.map((skill) => {
                const rank = char.skills[skill] ?? 1;
                return (
                  <div
                    key={skill}
                    className="flex items-center justify-between rounded-lg border border-[#2C2822] bg-[#11100E] px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#ECE4D5]">{skill}</p>
                      <p className="font-tabular text-xs text-[#8E8473]">
                        +{rank} dice modifier
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => adjustSkill(skill, -1)}
                        disabled={rank <= 1}
                        aria-label={`Decrease ${skill}`}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-[#322D26] text-[#ECE4D5] hover:border-[#C99A3B] disabled:opacity-30"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="font-tabular w-6 text-center text-sm font-semibold text-[#F4ECE0]">
                        {rank}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustSkill(skill, 1)}
                        disabled={rank >= 7 || pointsRemaining <= 0}
                        aria-label={`Increase ${skill}`}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-[#322D26] text-[#ECE4D5] hover:border-[#C99A3B] disabled:opacity-30"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Folio Summary Card */}
        <aside className="lg:col-span-4">
          <div className="sticky top-6 rounded-xl border border-[#322D26] bg-[#191714] p-6">
            <div className="flex items-center gap-4 border-b border-[#2C2822] pb-5">
              <CharacterPortrait
                name={char.firstName || 'Hero'}
                cloakColor={char.appearance.cloakColor}
                size="lg"
                isPlayer
              />
              <div className="min-w-0">
                <p className="text-xs tracking-wider text-[#C99A3B] uppercase">
                  Protagonist Dossier
                </p>
                <h3 className="font-display truncate text-2xl font-semibold text-[#F4ECE0]">
                  {char.firstName || 'Unnamed Traveler'}
                </h3>
                <p className="text-xs text-[#9E9484]">{char.preferredApproach}</p>
              </div>
            </div>

            <dl className="mt-5 space-y-3 text-xs">
              <div>
                <dt className="text-[#8E8473]">Appearance</dt>
                <dd className="mt-0.5 text-[#DED5C5]">
                  {char.appearance.hair}, {char.appearance.eyes}, {char.appearance.build}.{' '}
                  {char.appearance.distinguishingTrait}.
                </dd>
              </div>
              <div>
                <dt className="text-[#8E8473]">Attire</dt>
                <dd className="mt-0.5 text-[#DED5C5]">{char.clothing}</dd>
              </div>
              <div>
                <dt className="text-[#8E8473]">Temperament</dt>
                <dd className="mt-0.5 text-[#DED5C5]">{char.personality}</dd>
              </div>
              <div>
                <dt className="text-[#8E8473]">Strengths & Flaws</dt>
                <dd className="mt-0.5 text-[#DED5C5]">
                  {char.strengths.join(' · ') || 'None chosen'}
                  {char.weaknesses.length > 0 && ` / Flaws: ${char.weaknesses.join(' · ')}`}
                </dd>
              </div>
            </dl>

            {targetBook ? (
              <div className="mt-6 border-t border-[#2C2822] pt-5">
                <p className="text-xs text-[#A39887]">Entering World</p>
                <p className="font-display mt-0.5 text-lg font-semibold text-[#F4ECE0]">
                  {targetBook.title}
                </p>
                <p className="text-xs text-[#8E8473]">by {targetBook.author}</p>

                <button
                  type="submit"
                  disabled={isStarting || !char.firstName.trim()}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#C99A3B] px-5 py-3 text-sm font-semibold text-[#11100E] transition-colors hover:bg-[#D9AC4F] disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  {isStarting ? 'Preparing Opening Scene...' : 'Enter This World'}
                </button>
              </div>
            ) : (
              <div className="mt-6 flex items-center gap-2 border-t border-[#2C2822] pt-4 text-xs text-[#9E9484]">
                <Shield className="h-4 w-4 text-[#C99A3B]" />
                <span>Saved as your ready adventurer for any book.</span>
              </div>
            )}
          </div>
        </aside>
      </form>
    </div>
  );
};
