import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Compass,
  HelpCircle,
  Users,
} from 'lucide-react';
import { AdventureSave } from '../types/game';
import { CharacterPortrait } from './IllustratedVisuals';

interface StoryJournalViewProps {
  adventure: AdventureSave | null;
  onReturnToAdventure?: () => void;
  onChooseBook?: () => void;
}

export const StoryJournalView: React.FC<StoryJournalViewProps> = ({
  adventure,
  onReturnToAdventure,
  onChooseBook,
}) => {
  const [selectedChapter, setSelectedChapter] = useState<number>(
    adventure?.currentChapter ?? 1
  );

  if (!adventure) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-16 text-center">
        <BookOpen className="mx-auto h-10 w-10 text-[#C99A3B]" />
        <h1 className="font-display mt-4 text-3xl font-semibold text-[#F4ECE0]">
          Your Story Journal Is Empty
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#A39887]">
          Begin or continue an adventure to chronicle your chapters, character relationships, mysteries, and pivotal decisions.
        </p>
        {onChooseBook && (
          <button
            type="button"
            onClick={onChooseBook}
            className="mt-6 rounded-lg bg-[#C99A3B] px-5 py-2.5 text-sm font-semibold text-[#11100E] hover:bg-[#D9AC4F]"
          >
            Choose a Book
          </button>
        )}
      </div>
    );
  }

  const chapterEntries = adventure.entries.filter(
    (e) => e.chapterNumber === selectedChapter
  );
  const activeChapterObj = adventure.chapters.find(
    (c) => c.number === selectedChapter
  );

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2C2822] pb-6">
        <div>
          {onReturnToAdventure && (
            <button
              type="button"
              onClick={onReturnToAdventure}
              className="mb-3 inline-flex items-center gap-2 text-xs font-medium text-[#B5AB99] hover:text-[#ECE4D5]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Return to Active Scene
            </button>
          )}
          <h1 className="font-display text-3xl font-semibold text-[#F4ECE0] sm:text-4xl">
            Story Journal — {adventure.bookSnapshot.title}
          </h1>
          <p className="mt-1 text-sm text-[#A39887]">
            Chronicle of {adventure.player.firstName} · Currently in Chapter{' '}
            {adventure.currentChapter}: {adventure.chapterTitle}
            {adventure.worldFlags.godlyParent &&
              ` · Godly Parent: ${adventure.worldFlags.godlyParent}`}
          </p>
        </div>

        {onReturnToAdventure && (
          <button
            type="button"
            onClick={onReturnToAdventure}
            className="inline-flex items-center gap-2 rounded-lg bg-[#C99A3B] px-4 py-2 text-xs font-semibold text-[#11100E] hover:bg-[#D9AC4F]"
          >
            <Compass className="h-3.5 w-3.5" />
            Resume Adventure
          </button>
        )}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Chapters & Chronicle */}
        <div className="space-y-8 lg:col-span-7">
          <section className="rounded-xl border border-[#2C2822] bg-[#171512] p-6">
            <h2 className="font-display text-2xl font-semibold text-[#F4ECE0]">
              Chapters & Transcript
            </h2>

            <div className="mt-4 flex flex-wrap gap-2">
              {adventure.chapters.map((ch) => (
                <button
                  key={ch.number}
                  type="button"
                  onClick={() => setSelectedChapter(ch.number)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedChapter === ch.number
                      ? 'border-[#C99A3B] bg-[#C99A3B]/15 text-[#F4ECE0]'
                      : 'border-[#2E2A24] bg-[#11100E] text-[#9E9484] hover:border-[#4A4338]'
                  }`}
                >
                  Chapter {ch.number}
                </button>
              ))}
            </div>

            {activeChapterObj && (
              <div className="mt-5 border-t border-[#26221D] pt-4">
                <h3 className="font-display text-xl font-semibold text-[#E0B85C]">
                  Chapter {activeChapterObj.number}: {activeChapterObj.title}
                </h3>
                {activeChapterObj.summary && (
                  <p className="mt-1.5 text-sm leading-relaxed text-[#CFC6B6]">
                    {activeChapterObj.summary}
                  </p>
                )}
              </div>
            )}

            <div className="mt-5 max-h-[420px] space-y-3 overflow-y-auto pr-2">
              {chapterEntries.length === 0 ? (
                <p className="text-xs text-[#8E8473]">
                  No recorded entries in this chapter yet.
                </p>
              ) : (
                chapterEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-lg border p-3.5 text-sm leading-relaxed ${
                      entry.type === 'player'
                        ? 'border-[#3A3327] bg-[#1E1B16] text-[#E9DFCD]'
                        : entry.type === 'dialogue'
                          ? 'border-[#343028] bg-[#141210] text-[#DED5C5]'
                          : 'border-[#26221D] bg-[#12100E] text-[#CFC6B6]'
                    }`}
                  >
                    {entry.type === 'player' && (
                      <p className="mb-1 text-xs font-semibold text-[#C99A3B]">
                        {adventure.player.firstName}
                      </p>
                    )}
                    {entry.type === 'dialogue' && entry.speaker && (
                      <p className="mb-1 text-xs font-semibold text-[#E0B85C]">
                        {entry.speaker}
                      </p>
                    )}
                    <p>{entry.text}</p>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Important Decisions */}
          <section className="rounded-xl border border-[#2C2822] bg-[#171512] p-6">
            <h2 className="font-display text-2xl font-semibold text-[#F4ECE0]">
              Pivotal Decisions & Consequences
            </h2>
            {adventure.importantDecisions.length === 0 ? (
              <p className="mt-3 text-sm text-[#8E8473]">
                Major turning points you shape will be recorded here.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5 text-sm text-[#DED5C5]">
                {adventure.importantDecisions.map((dec, i) => (
                  <li
                    key={i}
                    className="rounded-lg border border-[#28241E] bg-[#12100E] px-4 py-2.5"
                  >
                    {dec}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Right: Objectives, Mysteries & Relationships */}
        <div className="space-y-6 lg:col-span-5">
          {/* Objectives & Quests */}
          <section className="rounded-xl border border-[#2C2822] bg-[#171512] p-6">
            <h2 className="font-display text-xl font-semibold text-[#F4ECE0]">
              Current Objectives
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-[#DED5C5]">
              {adventure.objectives.length === 0 ? (
                <li className="text-xs text-[#8E8473]">No active objectives.</li>
              ) : (
                adventure.objectives.map((obj, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <Compass className="mt-0.5 h-4 w-4 shrink-0 text-[#C99A3B]" />
                    <span>{obj}</span>
                  </li>
                ))
              )}
            </ul>

            {adventure.completedQuests.length > 0 && (
              <div className="mt-5 border-t border-[#26221D] pt-4">
                <h3 className="text-xs font-semibold tracking-wider text-[#9E9484] uppercase">
                  Completed Quests
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs text-[#A9BFA8]">
                  {adventure.completedQuests.map((q, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-5 border-t border-[#26221D] pt-4">
              <h3 className="text-xs font-semibold tracking-wider text-[#9E9484] uppercase">
                Unresolved Mysteries
              </h3>
              <ul className="mt-2 space-y-2 text-xs text-[#CFC6B6]">
                {adventure.mysteries.length === 0 ? (
                  <li className="text-[#8E8473]">No open mysteries logged.</li>
                ) : (
                  adventure.mysteries.map((m, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C99A3B]" />
                      <span>{m}</span>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </section>

          {/* Relationships Ledger */}
          <section className="rounded-xl border border-[#2C2822] bg-[#171512] p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-[#F4ECE0]">
                Character Relationships
              </h2>
              <Users className="h-4 w-4 text-[#C99A3B]" />
            </div>

            <div className="mt-4 space-y-3">
              {adventure.npcs.map((npc) => {
                const meterPct = Math.max(0, Math.min(100, (npc.affinity + 100) / 2));
                return (
                  <div
                    key={npc.id}
                    className="rounded-lg border border-[#28241E] bg-[#12100E] p-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <CharacterPortrait
                        name={npc.name}
                        accentColor={npc.accentColor}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-[#F4ECE0]">
                            {npc.name}
                          </p>
                          <span className="font-tabular text-xs font-medium text-[#E0B85C]">
                            {npc.relationshipType} ({npc.affinity >= 0 ? `+${npc.affinity}` : npc.affinity})
                          </span>
                        </div>
                        <p className="text-[11px] text-[#8E8473]">{npc.role}</p>
                      </div>
                    </div>

                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#24201B]">
                      <div
                        className="h-full bg-[#C99A3B] transition-all duration-300"
                        style={{ width: `${meterPct}%` }}
                      />
                    </div>

                    {npc.memories.length > 0 && (
                      <p className="mt-2 text-xs text-[#B5AB99]">
                        Memory: {npc.memories[npc.memories.length - 1]}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
