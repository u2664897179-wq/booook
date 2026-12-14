import React, { useEffect, useRef, useState } from 'react';
import {
  Backpack,
  BookOpen,
  Compass,
  Dices,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';
import { SCENE_ILLUSTRATIONS } from '../data/builtinBooks';
import {
  AdventureSave,
  DiceRollRecord,
  GameSettings,
  InventoryItem,
  ItemCategory,
  NPCRelationshipState,
  RelationshipType,
  StoryEntry,
  SuggestedAction,
} from '../types/game';
import { buildCompactAdventurePayload, safeFetchJson } from '../utils/api';
import { playChapterChime, playDiceRollSound } from '../utils/sound';
import { CharacterPortrait, DiceRollerDisplay } from './IllustratedVisuals';

interface AdventureWorkspaceProps {
  adventure: AdventureSave;
  settings: GameSettings;
  onUpdateAdventure: (next: AdventureSave) => void;
  onOpenJournal: () => void;
  onOpenLibrary: () => void;
}

const VALID_REL: RelationshipType[] = [
  'Friendship',
  'Trust',
  'Respect',
  'Rivalry',
  'Dislike',
  'Neutrality',
];

const VALID_CAT: ItemCategory[] = [
  'Item',
  'Tool',
  'Equipment',
  'Quest Object',
  'Special Object',
];

function findSkillRank(skills: Record<string, number>, skillName: string): number {
  const target = skillName.trim().toLowerCase();
  const entry = Object.entries(skills || {}).find(
    ([k]) => k.toLowerCase() === target
  );
  return entry ? entry[1] : 2;
}

function normalizeRelType(
  raw: unknown,
  fallback: RelationshipType
): RelationshipType {
  if (typeof raw !== 'string') return fallback;
  const match = VALID_REL.find((r) => r.toLowerCase() === raw.trim().toLowerCase());
  return match || fallback;
}

function normalizeItemCat(raw: unknown): ItemCategory {
  if (typeof raw !== 'string') return 'Item';
  const match = VALID_CAT.find((c) => c.toLowerCase() === raw.trim().toLowerCase());
  return match || 'Item';
}

function computeDiceOutcome(
  skill: string,
  modifier: number,
  dc: number
): DiceRollRecord {
  const roll = Math.floor(Math.random() * 20) + 1;
  const total = roll + modifier;
  let outcome: DiceRollRecord['outcome'] = 'Failure';
  if (roll === 20 || total >= dc + 5) {
    outcome = 'Critical Success';
  } else if (total >= dc) {
    outcome = 'Success';
  } else if (total >= dc - 2 && roll !== 1) {
    outcome = 'Partial Success';
  }
  return { skill, roll, modifier, total, dc, outcome };
}

export const AdventureWorkspace: React.FC<AdventureWorkspaceProps> = ({
  adventure,
  settings,
  onUpdateAdventure,
  onOpenJournal,
  onOpenLibrary,
}) => {
  const [sidebarTab, setSidebarTab] = useState<'characters' | 'inventory' | 'journal'>(
    'characters'
  );
  const [customInput, setCustomInput] = useState('');
  const [selectedSkillCheck, setSelectedSkillCheck] = useState<string>('');
  const [selectedItemToUse, setSelectedItemToUse] = useState<string>('');
  const [isProcessingTurn, setIsProcessingTurn] = useState(false);
  const [pendingActionDisplay, setPendingActionDisplay] = useState<string | null>(null);
  const [turnError, setTurnError] = useState<string | null>(null);

  // Dice state
  const [rollingDice, setRollingDice] = useState(false);
  const [lastRoll, setLastRoll] = useState<DiceRollRecord | null>(null);

  // Chapter transition banner
  const [chapterBanner, setChapterBanner] = useState<{
    number: number;
    title: string;
  } | null>(null);

  // Direct NPC Dialogue drawer state
  const [talkingToNpcId, setTalkingToNpcId] = useState<string | null>(
    adventure.npcs.find((n) => n.isPresent)?.id || adventure.npcs[0]?.id || null
  );
  const [dialogueMessage, setDialogueMessage] = useState('');
  const [sendingDialogue, setSendingDialogue] = useState(false);
  const [dialogueError, setDialogueError] = useState<string | null>(null);

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const chapterTimerRef = useRef<number | null>(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [adventure.entries.length, pendingActionDisplay]);

  useEffect(() => {
    return () => {
      if (chapterTimerRef.current) {
        window.clearTimeout(chapterTimerRef.current);
      }
    };
  }, []);

  const illustration =
    SCENE_ILLUSTRATIONS[adventure.sceneIllustrationKey] ||
    SCENE_ILLUSTRATIONS.library_sanctuary;

  const activeNpc =
    adventure.npcs.find((n) => n.id === talkingToNpcId) || adventure.npcs[0] || null;

  const executePlayerAction = async (
    actionText: string,
    skillCheck?: { skill: string; dc: number },
    isFromCustomInput = false
  ) => {
    const trimmed = actionText.trim();
    if (!trimmed || isProcessingTurn || adventure.isEnded) return;

    setTurnError(null);
    setIsProcessingTurn(true);
    const itemUsedNow = selectedItemToUse || undefined;
    const displayLine = itemUsedNow
      ? `${trimmed} [Using ${itemUsedNow}]`
      : trimmed;
    setPendingActionDisplay(displayLine);

    if (isFromCustomInput) {
      setCustomInput('');
    }

    let diceResult: DiceRollRecord | undefined;

    try {
      if (skillCheck && skillCheck.skill) {
        const mod = findSkillRank(adventure.player.skills, skillCheck.skill);
        const safeDc =
          Number.isFinite(skillCheck.dc) && skillCheck.dc > 0
            ? skillCheck.dc
            : 12;
        setRollingDice(true);
        playDiceRollSound(settings.diceSoundEnabled);
        await new Promise((r) => setTimeout(r, 600));
        diceResult = computeDiceOutcome(skillCheck.skill, mod, safeDc);
        setLastRoll(diceResult);
        setRollingDice(false);
      }

      const data = await safeFetchJson<{ outcome?: Record<string, unknown> }>(
        '/api/gm/turn',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            adventure: buildCompactAdventurePayload(adventure),
            playerAction: trimmed,
            diceRoll: diceResult,
            usedItemName: itemUsedNow,
            settings,
          }),
        }
      );

      const out = (data.outcome || {}) as Record<string, unknown>;
      const nowIso = new Date().toISOString();

      const appendedEntries: StoryEntry[] = [
        ...adventure.entries,
        {
          id: `entry-p-${Date.now()}`,
          type: 'player',
          text: displayLine,
          chapterNumber: adventure.currentChapter,
          timestamp: nowIso,
        },
      ];

      if (diceResult) {
        appendedEntries.push({
          id: `entry-d-${Date.now() + 1}`,
          type: 'dice',
          text: `${diceResult.skill} check: d20 (${diceResult.roll}) + ${diceResult.modifier} = ${diceResult.total} vs DC ${diceResult.dc} (${diceResult.outcome})`,
          diceRoll: diceResult,
          chapterNumber: adventure.currentChapter,
          timestamp: nowIso,
        });
      }

      let nextChapter = adventure.currentChapter;
      let nextChapterTitle = adventure.chapterTitle;
      const nextChapters = [...adventure.chapters];

      const chTrans = out.chapterTransition as
        | {
            advanceToChapter?: number;
            newChapterTitle?: string;
            previousChapterSummary?: string;
          }
        | undefined;

      if (
        chTrans &&
        typeof chTrans.advanceToChapter === 'number' &&
        chTrans.advanceToChapter > nextChapter
      ) {
        const prevIdx = nextChapters.findIndex((c) => c.number === nextChapter);
        if (prevIdx >= 0) {
          nextChapters[prevIdx] = {
            ...nextChapters[prevIdx],
            summary:
              (typeof chTrans.previousChapterSummary === 'string' &&
                chTrans.previousChapterSummary) ||
              nextChapters[prevIdx].summary,
            completed: true,
          };
        }
        nextChapter = chTrans.advanceToChapter;
        nextChapterTitle =
          (typeof chTrans.newChapterTitle === 'string' &&
            chTrans.newChapterTitle.trim()) ||
          `Chapter ${nextChapter}`;
        nextChapters.push({
          number: nextChapter,
          title: nextChapterTitle,
          summary: '',
          keyDecisions: [],
          completed: false,
        });
        appendedEntries.push({
          id: `entry-ch-${Date.now() + 2}`,
          type: 'chapter',
          text: `Chapter ${nextChapter}: ${nextChapterTitle}`,
          chapterNumber: nextChapter,
          timestamp: nowIso,
        });
        setChapterBanner({ number: nextChapter, title: nextChapterTitle });
        playChapterChime(settings.diceSoundEnabled);
        if (chapterTimerRef.current) window.clearTimeout(chapterTimerRef.current);
        chapterTimerRef.current = window.setTimeout(
          () => setChapterBanner(null),
          4500
        );
      }

      if (typeof out.narration === 'string' && out.narration.trim()) {
        appendedEntries.push({
          id: `entry-n-${Date.now() + 3}`,
          type: 'narration',
          text: out.narration.trim(),
          chapterNumber: nextChapter,
          timestamp: nowIso,
        });
      }

      if (Array.isArray(out.dialogueLines)) {
        out.dialogueLines.forEach((dl: unknown, idx: number) => {
          if (!dl || typeof dl !== 'object') return;
          const line = dl as { speaker?: unknown; text?: unknown };
          const speaker = typeof line.speaker === 'string' ? line.speaker.trim() : '';
          const text = typeof line.text === 'string' ? line.text.trim() : '';
          if (speaker && text) {
            appendedEntries.push({
              id: `entry-dlg-${Date.now() + 10 + idx}`,
              type: 'dialogue',
              speaker,
              text,
              chapterNumber: nextChapter,
              timestamp: nowIso,
            });
          }
        });
      }

      // Update NPCs safely
      const npcUpdatesList = Array.isArray(out.npcUpdates) ? out.npcUpdates : [];
      const nextNpcs: NPCRelationshipState[] = adventure.npcs.map((npc) => {
        const upd = npcUpdatesList.find((u: unknown) => {
          if (!u || typeof u !== 'object') return false;
          const idVal = (u as { id?: unknown }).id;
          if (typeof idVal !== 'string') return false;
          return (
            idVal === npc.id || idVal.toLowerCase() === npc.name.toLowerCase()
          );
        }) as Record<string, unknown> | undefined;

        if (!upd) return npc;

        const delta = Number(upd.affinityDelta);
        const clampedAffinity = Math.max(
          -100,
          Math.min(100, npc.affinity + (Number.isFinite(delta) ? delta : 0))
        );
        const newMemory =
          typeof upd.newMemory === 'string' ? upd.newMemory.trim() : '';

        return {
          ...npc,
          relationshipType: normalizeRelType(
            upd.relationshipType,
            npc.relationshipType
          ),
          affinity: clampedAffinity,
          memories: newMemory
            ? [...npc.memories.slice(-7), newMemory]
            : npc.memories,
          lastReaction:
            typeof upd.lastReaction === 'string' && upd.lastReaction.trim()
              ? upd.lastReaction.trim()
              : npc.lastReaction,
          isPresent:
            typeof upd.isPresent === 'boolean' ? upd.isPresent : npc.isPresent,
        };
      });

      // Update Inventory safely
      let nextInventory: InventoryItem[] = [...adventure.inventory];
      if (Array.isArray(out.inventoryRemovedNames)) {
        const removeSet = new Set(
          out.inventoryRemovedNames
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim().toLowerCase())
        );
        nextInventory = nextInventory.filter(
          (item) => !removeSet.has(item.name.toLowerCase())
        );
      }
      if (Array.isArray(out.inventoryAdded)) {
        out.inventoryAdded.forEach((rawAdded: unknown, idx: number) => {
          if (!rawAdded || typeof rawAdded !== 'object') return;
          const added = rawAdded as Record<string, unknown>;
          const itemName =
            typeof added.name === 'string' ? added.name.trim() : '';
          if (!itemName) return;

          const existingIdx = nextInventory.findIndex(
            (i) => i.name.toLowerCase() === itemName.toLowerCase()
          );
          if (existingIdx >= 0) {
            nextInventory[existingIdx] = {
              ...nextInventory[existingIdx],
              quantity: nextInventory[existingIdx].quantity + 1,
            };
          } else {
            nextInventory.push({
              id: `item-${Date.now()}-${idx}`,
              name: itemName,
              category: normalizeItemCat(added.category),
              description:
                typeof added.description === 'string' && added.description.trim()
                  ? added.description.trim()
                  : 'Found during your journey.',
              useHint:
                typeof added.useHint === 'string' && added.useHint.trim()
                  ? added.useHint.trim()
                  : 'Can be brought into play during a scene.',
              quantity: 1,
            });
          }
        });
      }

      // Skill improvements safely
      const nextSkills = { ...adventure.player.skills };
      if (Array.isArray(out.skillImprovements)) {
        out.skillImprovements.forEach((rawImp: unknown) => {
          if (!rawImp || typeof rawImp !== 'object') return;
          const imp = rawImp as Record<string, unknown>;
          const skillName = typeof imp.skill === 'string' ? imp.skill.trim() : '';
          const delta = Number(imp.delta);
          const reason =
            typeof imp.reason === 'string' ? imp.reason.trim() : 'Experience gained';
          if (skillName && Number.isFinite(delta) && delta > 0) {
            const matchedKey =
              Object.keys(nextSkills).find(
                (k) => k.toLowerCase() === skillName.toLowerCase()
              ) || skillName;
            const current = nextSkills[matchedKey] ?? 2;
            nextSkills[matchedKey] = Math.min(10, current + Math.round(delta));
            appendedEntries.push({
              id: `entry-sk-${Date.now()}-${matchedKey}`,
              type: 'system',
              text: `Skill Improved: ${matchedKey} (+${Math.round(delta)}) — ${reason}`,
              chapterNumber: nextChapter,
              timestamp: nowIso,
            });
          }
        });
      }

      // Quests, mysteries & decisions safely
      const completedFromTurn = Array.isArray(out.completedQuests)
        ? out.completedQuests.filter(
            (q): q is string => typeof q === 'string' && q.trim().length > 0
          )
        : [];
      const completedSet = new Set(completedFromTurn.map((q) => q.toLowerCase()));
      const nextObjectives = adventure.objectives.filter(
        (o) => !completedSet.has(o.toLowerCase())
      );
      if (Array.isArray(out.newObjectives)) {
        out.newObjectives.forEach((o: unknown) => {
          if (
            typeof o === 'string' &&
            o.trim() &&
            !nextObjectives.includes(o.trim())
          ) {
            nextObjectives.push(o.trim());
          }
        });
      }
      const nextCompleted = [
        ...adventure.completedQuests,
        ...completedFromTurn.filter(
          (q) => !adventure.completedQuests.includes(q)
        ),
      ];

      const resolvedFromTurn = Array.isArray(out.resolvedMysteries)
        ? out.resolvedMysteries.filter(
            (m): m is string => typeof m === 'string' && m.trim().length > 0
          )
        : [];
      const resolvedSet = new Set(resolvedFromTurn.map((m) => m.toLowerCase()));
      const nextMysteries = adventure.mysteries.filter(
        (m) => !resolvedSet.has(m.toLowerCase())
      );
      if (Array.isArray(out.newMysteries)) {
        out.newMysteries.forEach((m: unknown) => {
          if (
            typeof m === 'string' &&
            m.trim() &&
            !nextMysteries.includes(m.trim())
          ) {
            nextMysteries.push(m.trim());
          }
        });
      }

      const nextDecisions =
        typeof out.importantDecision === 'string' && out.importantDecision.trim()
          ? [...adventure.importantDecisions, out.importantDecision.trim()]
          : adventure.importantDecisions;

      const nextFlags = { ...adventure.worldFlags };
      if (Array.isArray(out.worldFlagUpdates)) {
        out.worldFlagUpdates.forEach((rawFlag: unknown) => {
          if (!rawFlag || typeof rawFlag !== 'object') return;
          const f = rawFlag as { key?: unknown; value?: unknown };
          if (typeof f.key === 'string' && f.key.trim() && f.value !== undefined) {
            nextFlags[f.key.trim()] = String(f.value);
          }
        });
      }

      const nextSuggested: SuggestedAction[] = Array.isArray(out.suggestedActions)
        ? out.suggestedActions
            .filter(
              (a): a is SuggestedAction =>
                Boolean(a) &&
                typeof a === 'object' &&
                typeof (a as SuggestedAction).text === 'string' &&
                (a as SuggestedAction).text.trim().length > 0
            )
            .slice(0, 4)
        : [];

      const endingObj = out.endingReached as
        | { title?: unknown; epilogue?: unknown }
        | undefined;
      const endingTitle =
        endingObj && typeof endingObj.title === 'string' && endingObj.title.trim()
          ? endingObj.title.trim()
          : '';
      const isEnded = Boolean(endingTitle);
      if (
        isEnded &&
        endingObj &&
        typeof endingObj.epilogue === 'string' &&
        endingObj.epilogue.trim()
      ) {
        appendedEntries.push({
          id: `entry-end-${Date.now()}`,
          type: 'chapter',
          text: `Ending Reached: ${endingTitle} — ${endingObj.epilogue.trim()}`,
          chapterNumber: nextChapter,
          timestamp: nowIso,
        });
      }

      setSelectedItemToUse('');
      setSelectedSkillCheck('');

      onUpdateAdventure({
        ...adventure,
        player: {
          ...adventure.player,
          skills: nextSkills,
        },
        currentChapter: nextChapter,
        chapterTitle: nextChapterTitle,
        currentLocation:
          typeof out.locationUpdate === 'string' && out.locationUpdate.trim()
            ? out.locationUpdate.trim()
            : adventure.currentLocation,
        chapters: nextChapters,
        entries: appendedEntries,
        npcs: nextNpcs,
        inventory: nextInventory,
        objectives: nextObjectives,
        completedQuests: nextCompleted,
        mysteries: nextMysteries,
        importantDecisions: nextDecisions,
        worldFlags: nextFlags,
        suggestedActions: nextSuggested,
        isEnded,
        endingTitle: endingTitle || adventure.endingTitle,
      });
    } catch (err) {
      setRollingDice(false);
      if (isFromCustomInput) {
        setCustomInput(trimmed);
      }
      setTurnError(
        err instanceof Error ? err.message : 'Unable to reach the Game Master.'
      );
    } finally {
      setPendingActionDisplay(null);
      setIsProcessingTurn(false);
    }
  };

  const handleSendDirectDialogue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNpc || !dialogueMessage.trim() || sendingDialogue) return;

    setDialogueError(null);
    setSendingDialogue(true);
    const spoken = dialogueMessage.trim();
    setDialogueMessage('');

    try {
      const data = await safeFetchJson<{
        dialogue?: {
          reply?: string;
          bodyLanguage?: string;
          relationshipType?: string;
          affinityDelta?: number;
          newMemory?: string;
          lastReaction?: string;
        };
      }>('/api/gm/dialogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adventure: buildCompactAdventurePayload(adventure),
          npcId: activeNpc.id,
          message: spoken,
        }),
      });

      const d = data.dialogue || {};
      const replyText =
        typeof d.reply === 'string' && d.reply.trim()
          ? d.reply.trim()
          : 'looks at you carefully before answering.';
      const bodyLanguage =
        typeof d.bodyLanguage === 'string' ? d.bodyLanguage.trim() : '';
      const nowIso = new Date().toISOString();

      const updatedEntries: StoryEntry[] = [
        ...adventure.entries,
        {
          id: `entry-dp-${Date.now()}`,
          type: 'player',
          text: `(To ${activeNpc.name}) "${spoken}"`,
          chapterNumber: adventure.currentChapter,
          timestamp: nowIso,
        },
        {
          id: `entry-dr-${Date.now() + 1}`,
          type: 'dialogue',
          speaker: activeNpc.name,
          text: bodyLanguage ? `${bodyLanguage} "${replyText}"` : `"${replyText}"`,
          chapterNumber: adventure.currentChapter,
          timestamp: nowIso,
        },
      ];

      const updatedNpcs = adventure.npcs.map((n) => {
        if (n.id !== activeNpc.id) return n;
        const delta = Number(d.affinityDelta);
        const nextAffinity = Math.max(
          -100,
          Math.min(100, n.affinity + (Number.isFinite(delta) ? delta : 0))
        );
        const memory =
          typeof d.newMemory === 'string' ? d.newMemory.trim() : '';
        return {
          ...n,
          relationshipType: normalizeRelType(
            d.relationshipType,
            n.relationshipType
          ),
          affinity: nextAffinity,
          memories: memory ? [...n.memories.slice(-7), memory] : n.memories,
          lastReaction:
            typeof d.lastReaction === 'string' && d.lastReaction.trim()
              ? d.lastReaction.trim()
              : n.lastReaction,
        };
      });

      onUpdateAdventure({
        ...adventure,
        entries: updatedEntries,
        npcs: updatedNpcs,
      });
    } catch (err) {
      setDialogueMessage(spoken);
      setDialogueError(
        err instanceof Error ? err.message : 'Unable to converse right now.'
      );
    } finally {
      setSendingDialogue(false);
    }
  };

  const textSizeClass =
    settings.readingTextSize === 'Large' ? 'text-[17px] leading-8' : 'text-[15px] leading-7';

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
      {/* Chapter Transition Overlay Banner */}
      {chapterBanner && (
        <div className="mb-6 rounded-xl border border-[#C99A3B]/60 bg-gradient-to-r from-[#1D1913] via-[#272118] to-[#1D1913] px-6 py-5 text-center shadow-lg transition-all duration-300">
          <p className="text-xs tracking-widest text-[#C99A3B] uppercase">
            New Chapter Begins
          </p>
          <h2 className="font-display mt-1 text-3xl font-semibold text-[#F7F1E5]">
            Chapter {chapterBanner.number}: {chapterBanner.title}
          </h2>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main Reading Folio & Action Console (8 cols) */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          {/* Illustrated Scene Header */}
          <div className="relative overflow-hidden rounded-xl border border-[#2C2822] bg-[#171512]">
            <div className="relative h-44 w-full sm:h-52">
              <img
                src={illustration.url}
                alt={adventure.currentLocation}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#11100E] via-[#11100E]/55 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-4 p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#D5CBB8]">
                    <span>{adventure.bookSnapshot.title}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-tabular">
                      Chapter {adventure.currentChapter}
                    </span>
                    {adventure.worldFlags.godlyParent && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#E0B85C]">
                          Child of {String(adventure.worldFlags.godlyParent)}
                        </span>
                      </>
                    )}
                  </div>
                  <h1 className="font-display mt-1 text-2xl font-semibold text-[#F7F1E5] sm:text-3xl">
                    {adventure.currentLocation}
                  </h1>
                  <p className="text-xs text-[#B5AB99]">{adventure.chapterTitle}</p>
                </div>

                <button
                  type="button"
                  onClick={onOpenJournal}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#C99A3B]/45 bg-[#171512]/90 px-3.5 py-2 text-xs font-medium text-[#F4ECE0] backdrop-blur-sm hover:border-[#C99A3B]"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#C99A3B]" />
                  Story Journal
                </button>
              </div>
            </div>
          </div>

          {/* Warm Parchment Story Folio */}
          <div className="parchment-sheet rounded-xl border border-[#C7B89A] p-6 shadow-xl sm:p-8">
            <div className="max-h-[540px] space-y-5 overflow-y-auto pr-2">
              {adventure.entries.map((entry, idx) => {
                if (entry.type === 'chapter') {
                  return (
                    <div
                      key={entry.id}
                      className="my-4 border-y border-[#B9A786] py-3 text-center"
                    >
                      <p className="font-display text-xl font-semibold text-[#5C4114]">
                        {entry.text}
                      </p>
                    </div>
                  );
                }

                if (entry.type === 'player') {
                  return (
                    <div
                      key={entry.id}
                      className="ml-auto max-w-[85%] rounded-lg border border-[#C9B99B] bg-[#E8DEC9] px-4 py-3 text-sm text-[#2A231B]"
                    >
                      <p className="text-[11px] font-semibold tracking-wider text-[#7A5920] uppercase">
                        {adventure.player.firstName}
                      </p>
                      <p className="mt-1 leading-relaxed">{entry.text}</p>
                    </div>
                  );
                }

                if (entry.type === 'dice') {
                  return (
                    <div
                      key={entry.id}
                      className="font-tabular rounded-md border border-[#CBBBA0] bg-[#EAE0CE] px-3.5 py-2 text-xs text-[#4C3F2F]"
                    >
                      {entry.text}
                    </div>
                  );
                }

                if (entry.type === 'dialogue') {
                  return (
                    <div
                      key={entry.id}
                      className="rounded-lg border border-[#D4C6AB] bg-[#FBF7EE] px-4 py-3 text-[#221C16]"
                    >
                      <p className="text-xs font-semibold text-[#7A5316]">
                        {entry.speaker}
                      </p>
                      <p className={`mt-1 ${textSizeClass}`}>{entry.text}</p>
                    </div>
                  );
                }

                if (entry.type === 'system') {
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center gap-2 text-xs font-medium text-[#5A4728]"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#8B621A]" />
                      <span>{entry.text}</span>
                    </div>
                  );
                }

                return (
                  <p
                    key={entry.id}
                    className={`font-book whitespace-pre-line text-[#1E1A16] ${textSizeClass} ${
                      idx === 0 ? 'parchment-dropcap' : ''
                    }`}
                  >
                    {entry.text}
                  </p>
                );
              })}

              {pendingActionDisplay && (
                <div className="ml-auto max-w-[85%] rounded-lg border border-[#C9B99B] bg-[#E8DEC9]/75 px-4 py-3 text-sm text-[#2A231B]">
                  <p className="text-[11px] font-semibold tracking-wider text-[#7A5920] uppercase">
                    {adventure.player.firstName}
                  </p>
                  <p className="mt-1 leading-relaxed">{pendingActionDisplay}</p>
                </div>
              )}

              {isProcessingTurn && (
                <div className="flex items-center gap-2.5 py-2 text-sm italic text-[#635440]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#8B621A]" />
                  <span>The Game Master weaves the next passage...</span>
                </div>
              )}
              <div ref={feedEndRef} />
            </div>
          </div>

          {/* Interactive Choices & Freeform Action Input */}
          <div className="rounded-xl border border-[#2C2822] bg-[#171512] p-5 space-y-4">
            {settings.showDiceDetails && (
              <DiceRollerDisplay rolling={rollingDice} lastRoll={lastRoll} />
            )}

            {turnError && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-[#6E3B35] bg-[#241615] px-4 py-2.5 text-xs text-[#F0B4AC]">
                <span>{turnError}</span>
                <button
                  type="button"
                  onClick={() => setTurnError(null)}
                  className="underline hover:text-white shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {adventure.isEnded ? (
              <div className="rounded-lg border border-[#C99A3B]/45 bg-[#1C1914] p-5 text-center">
                <p className="text-xs tracking-wider text-[#C99A3B] uppercase">
                  Story Complete
                </p>
                <h3 className="font-display mt-1 text-2xl font-semibold text-[#F4ECE0]">
                  {adventure.endingTitle || 'Adventure Concluded'}
                </h3>
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={onOpenJournal}
                    className="rounded-lg border border-[#3B352C] px-4 py-2 text-xs font-medium text-[#ECE4D5] hover:border-[#C99A3B]"
                  >
                    Review Chronicle
                  </button>
                  <button
                    type="button"
                    onClick={onOpenLibrary}
                    className="rounded-lg bg-[#C99A3B] px-4 py-2 text-xs font-semibold text-[#11100E] hover:bg-[#D9AC4F]"
                  >
                    Choose Another Book
                  </button>
                </div>
              </div>
            ) : (
              <>
                {adventure.suggestedActions.length > 0 && (
                  <div>
                    <p className="mb-2.5 text-xs font-medium text-[#A39887]">
                      Suggested Responses
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {adventure.suggestedActions.map((act, idx) => (
                        <button
                          key={`${act.label}-${idx}`}
                          type="button"
                          disabled={isProcessingTurn}
                          onClick={() =>
                            executePlayerAction(act.text, act.skillCheck, false)
                          }
                          className="group flex flex-col justify-between rounded-lg border border-[#322D26] bg-[#11100E] p-3.5 text-left transition-colors hover:border-[#C99A3B] disabled:opacity-50"
                        >
                          <div className="flex items-start gap-2.5">
                            <span className="font-tabular mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#3D372E] text-[11px] font-semibold text-[#E0B85C] group-hover:border-[#C99A3B]">
                              {act.label}
                            </span>
                            <span className="text-sm leading-snug text-[#ECE4D5]">
                              {act.text}
                            </span>
                          </div>
                          {act.skillCheck?.skill && (
                            <span className="font-tabular mt-2 pl-7 text-[11px] text-[#9E9484]">
                              Roll {act.skillCheck.skill} · DC {act.skillCheck.dc}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Freeform Custom Action Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const skillObj = selectedSkillCheck
                      ? { skill: selectedSkillCheck, dc: 12 }
                      : undefined;
                    executePlayerAction(customInput, skillObj, true);
                  }}
                  className="space-y-3 border-t border-[#26221D] pt-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9E9484]">
                    <span>Or write your own action, dialogue, or decision:</span>
                    <div className="flex flex-wrap items-center gap-2">
                      {adventure.inventory.length > 0 && (
                        <select
                          value={selectedItemToUse}
                          onChange={(e) => setSelectedItemToUse(e.target.value)}
                          className="rounded border border-[#322D26] bg-[#11100E] px-2.5 py-1 text-xs text-[#DED5C5]"
                        >
                          <option value="">No item selected</option>
                          {adventure.inventory.map((it) => (
                            <option key={it.id} value={it.name}>
                              Use: {it.name}
                            </option>
                          ))}
                        </select>
                      )}
                      <select
                        value={selectedSkillCheck}
                        onChange={(e) => setSelectedSkillCheck(e.target.value)}
                        className="rounded border border-[#322D26] bg-[#11100E] px-2.5 py-1 text-xs text-[#DED5C5]"
                      >
                        <option value="">No dice roll</option>
                        {Object.keys(adventure.player.skills || {}).map((sk) => (
                          <option key={sk} value={sk}>
                            Roll {sk} (+{adventure.player.skills[sk]})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex gap-2.5">
                    <input
                      type="text"
                      value={customInput}
                      disabled={isProcessingTurn}
                      onChange={(e) => setCustomInput(e.target.value)}
                      placeholder="Describe what you do or say next..."
                      className="min-w-0 flex-1 rounded-lg border border-[#322D26] bg-[#11100E] px-4 py-2.5 text-sm text-[#ECE4D5] placeholder:text-[#6D6558] focus:border-[#C99A3B] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isProcessingTurn || !customInput.trim()}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#C99A3B] px-4 py-2.5 text-sm font-semibold text-[#11100E] hover:bg-[#D9AC4F] disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {selectedSkillCheck ? (
                        <Dices className="h-4 w-4" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      Act
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>

        {/* Right Companion Sidebar (4 cols) */}
        <aside className="flex flex-col gap-4 lg:col-span-4">
          <div className="rounded-xl border border-[#2C2822] bg-[#171512] p-4">
            {/* Sidebar Navigation Tabs */}
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#26221D] bg-[#11100E] p-1">
              {(
                [
                  { id: 'characters', label: 'Characters', icon: Users },
                  { id: 'inventory', label: 'Pack & Skills', icon: Backpack },
                  { id: 'journal', label: 'Objectives', icon: Compass },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = sidebarTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSidebarTab(tab.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#C99A3B] text-[#11100E]'
                        : 'text-[#A39887] hover:text-[#ECE4D5]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: CHARACTERS & DIRECT CONVERSATION */}
            {sidebarTab === 'characters' && (
              <div className="mt-4 space-y-4">
                {adventure.npcs.length === 0 ? (
                  <p className="text-xs text-[#8E8473]">
                    No named companions are recorded in this scene yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {adventure.npcs.map((npc) => {
                      const selected = activeNpc?.id === npc.id;
                      return (
                        <button
                          key={npc.id}
                          type="button"
                          onClick={() => setTalkingToNpcId(npc.id)}
                          className={`flex w-full items-center gap-3 rounded-lg border p-2.5 text-left transition-colors ${
                            selected
                              ? 'border-[#C99A3B] bg-[#211D16]'
                              : 'border-[#26221D] bg-[#11100E] hover:border-[#3D372E]'
                          }`}
                        >
                          <CharacterPortrait
                            name={npc.name}
                            accentColor={npc.accentColor}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-sm font-semibold text-[#F4ECE0]">
                                {npc.name}
                              </span>
                              <span className="font-tabular text-[11px] text-[#C99A3B]">
                                {npc.relationshipType}
                              </span>
                            </div>
                            <p className="truncate text-[11px] text-[#8E8473]">
                              {npc.role}
                              {npc.isPresent ? ' · Nearby' : ''}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeNpc && (
                  <div className="rounded-lg border border-[#2C2822] bg-[#11100E] p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-display text-lg font-semibold text-[#F4ECE0]">
                          Speak with {activeNpc.name}
                        </h3>
                        <p className="text-[11px] text-[#9E9484]">
                          {activeNpc.personality}
                        </p>
                      </div>
                      <MessageSquare className="h-4 w-4 text-[#C99A3B]" />
                    </div>

                    <div className="mt-3 space-y-1.5 border-y border-[#231F1A] py-2.5 text-xs text-[#B5AB99]">
                      <p>
                        <span className="text-[#8E8473]">Current Stance:</span>{' '}
                        {activeNpc.relationshipType} (
                        <span className="font-tabular">
                          {activeNpc.affinity >= 0
                            ? `+${activeNpc.affinity}`
                            : activeNpc.affinity}
                        </span>
                        )
                      </p>
                      <p>
                        <span className="text-[#8E8473]">Goal:</span> {activeNpc.goals}
                      </p>
                      {activeNpc.memories.length > 0 && (
                        <p>
                          <span className="text-[#8E8473]">Remembers:</span>{' '}
                          {activeNpc.memories[activeNpc.memories.length - 1]}
                        </p>
                      )}
                    </div>

                    {dialogueError && (
                      <p className="mt-2 text-xs text-[#E07A6E]">{dialogueError}</p>
                    )}

                    <form onSubmit={handleSendDirectDialogue} className="mt-3 flex gap-2">
                      <input
                        type="text"
                        value={dialogueMessage}
                        disabled={sendingDialogue || adventure.isEnded}
                        onChange={(e) => setDialogueMessage(e.target.value)}
                        placeholder={`Ask or say something to ${activeNpc.name}...`}
                        className="min-w-0 flex-1 rounded-md border border-[#322D26] bg-[#171512] px-3 py-2 text-xs text-[#ECE4D5] placeholder:text-[#6D6558] focus:border-[#C99A3B] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={
                          sendingDialogue || !dialogueMessage.trim() || adventure.isEnded
                        }
                        className="rounded-md bg-[#C99A3B] px-3 py-2 text-xs font-semibold text-[#11100E] hover:bg-[#D9AC4F] disabled:opacity-50 whitespace-nowrap"
                      >
                        {sendingDialogue ? '...' : 'Talk'}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: INVENTORY & SKILLS */}
            {sidebarTab === 'inventory' && (
              <div className="mt-4 space-y-5">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#F4ECE0]">
                    Inventory ({adventure.inventory.length})
                  </h3>
                  {adventure.inventory.length === 0 ? (
                    <p className="mt-2 text-xs text-[#8E8473]">
                      Your pack is currently empty. Explore or earn items during the story.
                    </p>
                  ) : (
                    <div className="mt-2.5 space-y-2 max-h-60 overflow-y-auto pr-1">
                      {adventure.inventory.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-lg border border-[#28241E] bg-[#11100E] p-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-medium text-[#F4ECE0]">
                                {item.name}{' '}
                                {item.quantity > 1 && (
                                  <span className="font-tabular text-xs text-[#C99A3B]">
                                    ×{item.quantity}
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-[#8E8473]">
                                {item.category}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedItemToUse((prev) =>
                                  prev === item.name ? '' : item.name
                                )
                              }
                              className="rounded border border-[#3B352C] px-2 py-1 text-[11px] text-[#E0B85C] hover:border-[#C99A3B] whitespace-nowrap"
                            >
                              {selectedItemToUse === item.name ? 'Selected' : 'Prepare Use'}
                            </button>
                          </div>
                          <p className="mt-1.5 text-xs text-[#CFC6B6]">
                            {item.description}
                          </p>
                          <p className="mt-1 text-[11px] text-[#8E8473]">
                            Use: {item.useHint}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border-t border-[#26221D] pt-4">
                  <h3 className="font-display text-lg font-semibold text-[#F4ECE0]">
                    {adventure.player.firstName}’s Skills
                  </h3>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {Object.entries(adventure.player.skills || {}).map(([skill, rank]) => (
                      <div
                        key={skill}
                        className="flex items-center justify-between rounded-md border border-[#26221D] bg-[#11100E] px-3 py-2 text-xs"
                      >
                        <span className="text-[#CFC6B6]">{skill}</span>
                        <span className="font-tabular font-semibold text-[#E0B85C]">
                          +{rank}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: QUICK OBJECTIVES & MYSTERIES */}
            {sidebarTab === 'journal' && (
              <div className="mt-4 space-y-4">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#F4ECE0]">
                    Current Objectives
                  </h3>
                  <ul className="mt-2 space-y-2 text-xs text-[#DED5C5]">
                    {adventure.objectives.length === 0 ? (
                      <li className="text-[#8E8473]">No active objectives yet.</li>
                    ) : (
                      adventure.objectives.map((o, i) => (
                        <li
                          key={i}
                          className="rounded-md border border-[#26221D] bg-[#11100E] p-2.5"
                        >
                          {o}
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                <div>
                  <h3 className="font-display text-lg font-semibold text-[#F4ECE0]">
                    Unresolved Mysteries
                  </h3>
                  <ul className="mt-2 space-y-2 text-xs text-[#B5AB99]">
                    {adventure.mysteries.length === 0 ? (
                      <li className="text-[#8E8473]">No unresolved mysteries logged.</li>
                    ) : (
                      adventure.mysteries.map((m, i) => (
                        <li
                          key={i}
                          className="rounded-md border border-[#26221D] bg-[#11100E] p-2.5"
                        >
                          {m}
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={onOpenJournal}
                  className="w-full rounded-lg border border-[#C99A3B]/45 py-2 text-xs font-medium text-[#E0B85C] hover:bg-[#231E15]"
                >
                  Open Full Story Journal & Past Chapters
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
