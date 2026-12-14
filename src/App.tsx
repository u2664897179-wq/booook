import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Compass,
  FolderPlus,
  Menu,
  Play,
  Search,
  Settings as SettingsIcon,
  Upload,
  User,
  X,
} from 'lucide-react';
import { AdventureWorkspace } from './components/AdventureWorkspace';
import { CharacterCreator } from './components/CharacterCreator';
import { BookCoverArtwork } from './components/IllustratedVisuals';
import { MyLibraryView } from './components/MyLibraryView';
import { SettingsView } from './components/SettingsView';
import { StoryJournalView } from './components/StoryJournalView';
import {
  AdventureSave,
  BookDefinition,
  GameSettings,
  InventoryItem,
  ItemCategory,
  NPCRelationshipState,
  PlayerCharacter,
  RelationshipType,
  StoryEntry,
} from './types/game';
import { safeFetchJson } from './utils/api';
import {
  deleteAdventureById,
  getActiveAdventureId,
  loadAdventures,
  loadAllBooks,
  loadCustomBooks,
  loadPlayerProfile,
  loadSettings,
  saveAdventures,
  saveCustomBooks,
  savePlayerProfile,
  saveSettings,
  setActiveAdventureId,
  upsertAdventure,
} from './utils/storage';

type AppView =
  | 'menu'
  | 'library'
  | 'character'
  | 'play'
  | 'journal'
  | 'settings';

const VALID_CATEGORIES: ItemCategory[] = [
  'Item',
  'Tool',
  'Equipment',
  'Quest Object',
  'Special Object',
];

const VALID_RELATIONSHIPS: RelationshipType[] = [
  'Friendship',
  'Trust',
  'Respect',
  'Rivalry',
  'Dislike',
  'Neutrality',
];

export default function App() {
  const [books, setBooks] = useState<BookDefinition[]>(() => loadAllBooks());
  const [adventures, setAdventures] = useState<AdventureSave[]>(() =>
    loadAdventures()
  );
  const [activeAdventureId, setActiveAdvIdState] = useState<string | null>(() =>
    getActiveAdventureId()
  );
  const [playerProfile, setPlayerProfile] = useState<PlayerCharacter>(() =>
    loadPlayerProfile()
  );
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());

  const [view, setView] = useState<AppView>('menu');
  const [libraryTab, setLibraryTab] = useState<
    'shelf' | 'search' | 'upload' | 'create'
  >('shelf');
  const [targetBookForSetup, setTargetBookForSetup] =
    useState<BookDefinition | null>(null);
  const [startingAdventure, setStartingAdventure] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const activeAdventure = useMemo(() => {
    if (adventures.length === 0) return null;
    return (
      adventures.find((a) => a.id === activeAdventureId) || adventures[0] || null
    );
  }, [adventures, activeAdventureId]);

  const handleSaveBook = (book: BookDefinition) => {
    const existingCustom = loadCustomBooks();
    const idx = existingCustom.findIndex((b) => b.id === book.id);
    const updatedCustom =
      idx >= 0
        ? existingCustom.map((b) => (b.id === book.id ? book : b))
        : [book, ...existingCustom];
    saveCustomBooks(updatedCustom);
    setBooks(loadAllBooks());
  };

  const handleDeleteBook = (bookId: string) => {
    const updatedCustom = loadCustomBooks().filter((b) => b.id !== bookId);
    saveCustomBooks(updatedCustom);
    setBooks(loadAllBooks());
  };

  const handleSavePlayerProfile = (profile: PlayerCharacter) => {
    savePlayerProfile(profile);
    setPlayerProfile(profile);
  };

  const handleUpdateSettings = (next: GameSettings) => {
    saveSettings(next);
    setSettings(next);
  };

  const handleSelectBookToPlay = (book: BookDefinition) => {
    setStartError(null);
    setTargetBookForSetup(book);
    setView('character');
  };

  const handleStartAdventure = async (
    book: BookDefinition,
    character: PlayerCharacter
  ) => {
    setStartingAdventure(true);
    setStartError(null);
    try {
      const compactBook: BookDefinition = {
        ...book,
        userChapters: book.userChapters?.slice(0, 3).map((c) => ({
          title: c.title,
          content: c.content.slice(0, 2000),
        })),
      };
      const data = await safeFetchJson<{ opening?: Record<string, unknown> }>(
        '/api/gm/start',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ book: compactBook, player: character, settings }),
        }
      );

      const op = (data.opening || {}) as Record<string, unknown>;
      const nowIso = new Date().toISOString();
      const chapterTitle =
        typeof op.chapterTitle === 'string' && op.chapterTitle.trim()
          ? op.chapterTitle.trim()
          : 'Arrival';
      const startingLocation =
        typeof op.startingLocation === 'string' && op.startingLocation.trim()
          ? op.startingLocation.trim()
          : book.locations?.[0]?.name || 'Opening Scene';

      const illustrationKey =
        book.locations?.find((l) => l.name === startingLocation)?.illustrationKey ||
        book.locations?.[0]?.illustrationKey ||
        'library_sanctuary';

      const entries: StoryEntry[] = [
        {
          id: `entry-ch1-${Date.now()}`,
          type: 'chapter',
          text: `Chapter 1: ${chapterTitle}`,
          chapterNumber: 1,
          timestamp: nowIso,
        },
        {
          id: `entry-open-${Date.now() + 1}`,
          type: 'narration',
          text:
            (typeof op.openingNarration === 'string' && op.openingNarration.trim()) ||
            `You step into the world of ${book.title}, ready to forge your own path.`,
          chapterNumber: 1,
          timestamp: nowIso,
        },
      ];

      if (Array.isArray(op.dialogueLines)) {
        op.dialogueLines.forEach((rawLine: unknown, idx: number) => {
          if (!rawLine || typeof rawLine !== 'object') return;
          const dl = rawLine as { speaker?: unknown; text?: unknown };
          const speaker = typeof dl.speaker === 'string' ? dl.speaker.trim() : '';
          const text = typeof dl.text === 'string' ? dl.text.trim() : '';
          if (speaker && text) {
            entries.push({
              id: `entry-opd-${Date.now() + 10 + idx}`,
              type: 'dialogue',
              speaker,
              text,
              chapterNumber: 1,
              timestamp: nowIso,
            });
          }
        });
      }

      const presentSet = new Set(
        (Array.isArray(op.presentNpcIds) ? op.presentNpcIds : [])
          .filter((id): id is string => typeof id === 'string')
          .map((id) => id.toLowerCase())
      );

      const npcs: NPCRelationshipState[] = (book.characters || []).map((c) => ({
        id: c.id,
        name: c.name,
        role: c.role,
        personality: c.personality,
        opinions: c.opinions,
        goals: c.goals,
        motivations: c.motivations,
        relationshipType: VALID_RELATIONSHIPS.includes(c.initialRelationship)
          ? c.initialRelationship
          : 'Neutrality',
        affinity: Number.isFinite(c.initialAffinity) ? c.initialAffinity : 0,
        memories: c.initialMemory ? [c.initialMemory] : [],
        lastReaction: c.initialMemory || '',
        isPresent:
          presentSet.size === 0 ||
          presentSet.has(c.id.toLowerCase()) ||
          presentSet.has(c.name.toLowerCase()),
        accentColor: c.accentColor || '#C99A3B',
      }));

      const inventory: InventoryItem[] = (
        Array.isArray(op.starterInventory) ? op.starterInventory : []
      )
        .map((rawItem: unknown, idx: number): InventoryItem | null => {
          if (!rawItem || typeof rawItem !== 'object') return null;
          const it = rawItem as Record<string, unknown>;
          const itemName = typeof it.name === 'string' ? it.name.trim() : '';
          if (!itemName) return null;
          const catStr = typeof it.category === 'string' ? it.category.trim() : '';
          return {
            id: `item-start-${Date.now()}-${idx}`,
            name: itemName,
            category: VALID_CATEGORIES.includes(catStr as ItemCategory)
              ? (catStr as ItemCategory)
              : 'Item',
            description:
              typeof it.description === 'string' && it.description.trim()
                ? it.description.trim()
                : 'A useful keepsake.',
            useHint:
              typeof it.useHint === 'string' && it.useHint.trim()
                ? it.useHint.trim()
                : 'Use during scenes.',
            quantity: 1,
          };
        })
        .filter((x): x is InventoryItem => x !== null);

      const newSave: AdventureSave = {
        id: `adv-${Date.now()}`,
        adventureName: `${character.firstName} in ${book.title}`,
        bookId: book.id,
        bookSnapshot: book,
        player: character,
        currentChapter: 1,
        chapterTitle,
        currentLocation: startingLocation,
        sceneIllustrationKey: illustrationKey,
        chapters: [
          {
            number: 1,
            title: chapterTitle,
            summary: '',
            keyDecisions: [],
            completed: false,
          },
        ],
        entries,
        npcs,
        inventory,
        objectives: Array.isArray(op.objectives)
          ? op.objectives.filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
          : [],
        completedQuests: [],
        mysteries: Array.isArray(op.mysteries)
          ? op.mysteries.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
          : [],
        importantDecisions: [],
        worldFlags:
          book.id === 'book-percy-jackson'
            ? { godlyParent: 'Undetermined' }
            : {},
        suggestedActions: Array.isArray(op.suggestedActions)
          ? (op.suggestedActions as AdventureSave['suggestedActions'])
          : [],
        updatedAt: nowIso,
      };

      const nextList = upsertAdventure(newSave);
      setAdventures(nextList);
      setActiveAdvIdState(newSave.id);
      setTargetBookForSetup(null);
      setView('play');
    } catch (err) {
      setStartError(
        err instanceof Error ? err.message : 'Unable to start the adventure.'
      );
    } finally {
      setStartingAdventure(false);
    }
  };

  const handleUpdateActiveAdventure = (updated: AdventureSave) => {
    const nextList = upsertAdventure(updated);
    setAdventures(nextList);
    setActiveAdvIdState(updated.id);
  };

  const handleContinueAdventure = (id: string) => {
    setActiveAdventureId(id);
    setActiveAdvIdState(id);
    setView('play');
  };

  const handleRenameAdventure = (id: string, newName: string) => {
    const next = adventures.map((a) =>
      a.id === id ? { ...a, adventureName: newName } : a
    );
    saveAdventures(next);
    setAdventures(loadAdventures());
  };

  const handleDeleteAdventure = (id: string) => {
    const next = deleteAdventureById(id);
    setAdventures(next);
    setActiveAdvIdState(getActiveAdventureId());
  };

  const navigate = (nextView: AppView, tab?: 'shelf' | 'search' | 'upload' | 'create') => {
    if (tab) setLibraryTab(tab);
    if (nextView === 'character' && view !== 'character') {
      setTargetBookForSetup(null);
    }
    setView(nextView);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#11100E] text-[#ECE4D5]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#27231D] bg-[#11100E]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('menu')}
            className="font-display text-2xl font-bold tracking-tight text-[#F7F1E5] whitespace-nowrap shrink-0"
          >
            Bookbound
          </button>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden items-center gap-7 text-sm font-medium text-[#B5AB99] md:flex">
            <button
              type="button"
              onClick={() => navigate('menu')}
              className={`transition-colors hover:text-[#F7F1E5] whitespace-nowrap shrink-0 ${
                view === 'menu' ? 'text-[#E0B85C] underline underline-offset-8' : ''
              }`}
            >
              Main Menu
            </button>
            <button
              type="button"
              onClick={() => navigate('library', 'shelf')}
              className={`transition-colors hover:text-[#F7F1E5] whitespace-nowrap shrink-0 ${
                view === 'library' ? 'text-[#E0B85C] underline underline-offset-8' : ''
              }`}
            >
              My Library
            </button>
            <button
              type="button"
              onClick={() => navigate('character')}
              className={`transition-colors hover:text-[#F7F1E5] whitespace-nowrap shrink-0 ${
                view === 'character' ? 'text-[#E0B85C] underline underline-offset-8' : ''
              }`}
            >
              Character
            </button>
            <button
              type="button"
              onClick={() => navigate('journal')}
              className={`transition-colors hover:text-[#F7F1E5] whitespace-nowrap shrink-0 ${
                view === 'journal' ? 'text-[#E0B85C] underline underline-offset-8' : ''
              }`}
            >
              Story Journal
            </button>
            <button
              type="button"
              onClick={() => navigate('settings')}
              className={`transition-colors hover:text-[#F7F1E5] whitespace-nowrap shrink-0 ${
                view === 'settings' ? 'text-[#E0B85C] underline underline-offset-8' : ''
              }`}
            >
              Settings
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (activeAdventure) {
                  setView('play');
                } else {
                  navigate('library', 'shelf');
                }
              }}
              className="rounded-lg bg-[#C99A3B] px-4 py-2 text-xs font-semibold text-[#11100E] transition-colors hover:bg-[#D9AC4F] whitespace-nowrap shrink-0"
            >
              {activeAdventure ? 'Continue Story' : 'Start Adventure'}
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((o) => !o)}
              aria-label="Toggle menu"
              className="rounded-lg border border-[#322D26] p-2 text-[#ECE4D5] md:hidden"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="border-t border-[#27231D] bg-[#171512] px-6 py-3 md:hidden">
            <div className="flex flex-col gap-2 text-sm">
              <button
                type="button"
                onClick={() => navigate('menu')}
                className="py-1.5 text-left text-[#ECE4D5]"
              >
                Main Menu
              </button>
              <button
                type="button"
                onClick={() => navigate('library', 'shelf')}
                className="py-1.5 text-left text-[#ECE4D5]"
              >
                My Library
              </button>
              <button
                type="button"
                onClick={() => navigate('character')}
                className="py-1.5 text-left text-[#ECE4D5]"
              >
                Character Profile
              </button>
              <button
                type="button"
                onClick={() => navigate('journal')}
                className="py-1.5 text-left text-[#ECE4D5]"
              >
                Story Journal
              </button>
              <button
                type="button"
                onClick={() => navigate('settings')}
                className="py-1.5 text-left text-[#ECE4D5]"
              >
                Settings
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Error banner for adventure start */}
      {startError && (
        <div className="mx-auto mt-4 max-w-4xl px-6">
          <div className="rounded-lg border border-[#6E3B35] bg-[#241615] px-4 py-3 text-sm text-[#F0B4AC]">
            {startError}
          </div>
        </div>
      )}

      {/* VIEW: MAIN MENU */}
      {view === 'menu' && (
        <main className="mx-auto max-w-6xl px-6 py-10 space-y-16">
          {/* Hero Sanctuary & Main Menu */}
          <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-between rounded-xl border border-[#2C2822] bg-[#171512] p-8 lg:col-span-6">
              <div>
                <p className="text-xs tracking-widest text-[#C99A3B] uppercase">
                  Bookbound: Your Story
                </p>
                <h1 className="font-display mt-3 text-4xl leading-tight font-semibold text-[#F7F1E5] sm:text-5xl text-balance">
                  Step Inside the Book. Shape Every Chapter.
                </h1>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-[#CFC6B6]">
                  An interactive tabletop literary adventure where you become a central character inside classic novels, uploaded editions, or worlds of your own making.
                </p>
              </div>

              {/* Complete Main Menu Grid */}
              <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => navigate('library', 'shelf')}
                  className="flex items-center justify-between rounded-lg bg-[#C99A3B] px-4 py-3 text-sm font-semibold text-[#11100E] hover:bg-[#D9AC4F]"
                >
                  <span className="flex items-center gap-2.5">
                    <Compass className="h-4 w-4" />
                    Start Adventure
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!activeAdventure}
                  onClick={() => activeAdventure && setView('play')}
                  className="flex items-center justify-between rounded-lg border border-[#3B352C] bg-[#11100E] px-4 py-3 text-sm font-medium text-[#F4ECE0] hover:border-[#C99A3B] disabled:opacity-40"
                >
                  <span className="flex items-center gap-2.5">
                    <Play className="h-4 w-4 text-[#C99A3B]" />
                    Continue Adventure
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('library', 'shelf')}
                  className="flex items-center gap-2.5 rounded-lg border border-[#2E2A24] bg-[#11100E] px-4 py-2.5 text-sm text-[#DED5C5] hover:border-[#C99A3B]"
                >
                  <BookOpen className="h-4 w-4 text-[#C99A3B]" />
                  Choose Book
                </button>

                <button
                  type="button"
                  onClick={() => navigate('character')}
                  className="flex items-center gap-2.5 rounded-lg border border-[#2E2A24] bg-[#11100E] px-4 py-2.5 text-sm text-[#DED5C5] hover:border-[#C99A3B]"
                >
                  <User className="h-4 w-4 text-[#C99A3B]" />
                  Character Profile
                </button>

                <button
                  type="button"
                  onClick={() => navigate('journal')}
                  className="flex items-center gap-2.5 rounded-lg border border-[#2E2A24] bg-[#11100E] px-4 py-2.5 text-sm text-[#DED5C5] hover:border-[#C99A3B]"
                >
                  <BookOpen className="h-4 w-4 text-[#C99A3B]" />
                  Story Journal
                </button>

                <button
                  type="button"
                  onClick={() => navigate('settings')}
                  className="flex items-center gap-2.5 rounded-lg border border-[#2E2A24] bg-[#11100E] px-4 py-2.5 text-sm text-[#DED5C5] hover:border-[#C99A3B]"
                >
                  <SettingsIcon className="h-4 w-4 text-[#C99A3B]" />
                  Settings
                </button>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-xl border border-[#2C2822] bg-[#171512] lg:col-span-6">
              <img
                src="/src/assets/images/scene_library_sanctuary_1796663960834.jpg"
                alt="Candlelit Bookbound Sanctuary Library"
                referrerPolicy="no-referrer"
                className="h-full min-h-[340px] w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#11100E] via-[#11100E]/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-6">
                <div>
                  <p className="font-display text-2xl font-semibold text-[#F7F1E5]">
                    Living Characters, Consequence & Fate
                  </p>
                  <p className="mt-1 text-xs text-[#CFC6B6]">
                    Speak freely with characters, build trust or rivalry, roll d20 skill checks, and record your chronicle.
                  </p>
                </div>
                <img
                  src="/src/assets/images/emblem_polyhedral_dice_1796663960570.jpg"
                  alt="Polyhedral Brass Die"
                  referrerPolicy="no-referrer"
                  className="hidden h-16 w-16 shrink-0 rounded-lg border border-[#C99A3B]/45 object-cover sm:block"
                />
              </div>
            </div>
          </section>

          {/* Featured Playable Books */}
          <section>
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl font-semibold text-[#F4ECE0]">
                  Choose a Book to Enter
                </h2>
                <p className="mt-1 text-sm text-[#A39887]">
                  Begin with two handcrafted worlds or expand your shelf in My Library.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('library', 'shelf')}
                className="text-sm font-medium text-[#E0B85C] hover:underline"
              >
                Open Full Library →
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {books.slice(0, 4).map((book) => (
                <article
                  key={book.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[#2C2822] bg-[#171512] sm:flex-row"
                >
                  <BookCoverArtwork
                    src={book.coverUrl}
                    title={book.title}
                    author={book.author}
                    genre={book.genre}
                    className="aspect-[3/4] w-full shrink-0 sm:w-48"
                  />
                  <div className="flex flex-1 flex-col justify-between p-6">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#9E9484]">
                        <span>{book.genre}</span>
                        <span aria-hidden="true">·</span>
                        <span>Difficulty: {book.difficulty}</span>
                      </div>
                      <h3 className="font-display mt-2 text-2xl font-semibold text-[#F4ECE0]">
                        {book.title}
                      </h3>
                      <p className="text-xs text-[#A39887]">by {book.author}</p>
                      <p className="mt-3 text-sm leading-relaxed text-[#CFC6B6] line-clamp-3">
                        {book.description}
                      </p>
                      <p className="mt-3 text-xs text-[#8E8473]">
                        Setting: {book.setting}
                      </p>
                    </div>

                    <div className="mt-5 border-t border-[#26221D] pt-4">
                      <button
                        type="button"
                        onClick={() => handleSelectBookToPlay(book)}
                        className="rounded-lg bg-[#C99A3B] px-4 py-2 text-xs font-semibold text-[#11100E] hover:bg-[#D9AC4F]"
                      >
                        Enter This World
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Three Custom Book Ways (Accessible directly from Main Menu) */}
          <section className="border-t border-[#26221D] pt-12">
            <div className="mb-6">
              <h2 className="font-display text-3xl font-semibold text-[#F4ECE0]">
                Expand Your Library
              </h2>
              <p className="mt-1 text-sm text-[#A39887]">
                Turn any book—published, uploaded privately, or written by you—into a living RPG.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <button
                type="button"
                onClick={() => navigate('library', 'search')}
                className="rounded-xl border border-[#2C2822] bg-[#171512] p-6 text-left transition-colors hover:border-[#C99A3B]"
              >
                <Search className="h-6 w-6 text-[#C99A3B]" />
                <h3 className="font-display mt-4 text-2xl font-semibold text-[#F4ECE0]">
                  Search for a Book
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#A39887]">
                  Look up any title, author, or series in the book catalog and launch an adventure inspired by its premise.
                </p>
              </button>

              <button
                type="button"
                onClick={() => navigate('library', 'upload')}
                className="rounded-xl border border-[#2C2822] bg-[#171512] p-6 text-left transition-colors hover:border-[#C99A3B]"
              >
                <Upload className="h-6 w-6 text-[#C99A3B]" />
                <h3 className="font-display mt-4 text-2xl font-semibold text-[#F4ECE0]">
                  Upload a Book
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#A39887]">
                  Privately analyze PDF, TXT, EPUB, or DOCX files to extract characters, locations, and story structure.
                </p>
              </button>

              <button
                type="button"
                onClick={() => navigate('library', 'create')}
                className="rounded-xl border border-[#2C2822] bg-[#171512] p-6 text-left transition-colors hover:border-[#C99A3B]"
              >
                <FolderPlus className="h-6 w-6 text-[#C99A3B]" />
                <h3 className="font-display mt-4 text-2xl font-semibold text-[#F4ECE0]">
                  Create Your Own Book
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#A39887]">
                  Write your own chapters, craft characters, factions, and relics, and step inside your original creation.
                </p>
              </button>
            </div>
          </section>
        </main>
      )}

      {/* VIEW: MY LIBRARY */}
      {view === 'library' && (
        <MyLibraryView
          key={libraryTab}
          books={books}
          adventures={adventures}
          initialTab={libraryTab}
          onSelectBookToPlay={handleSelectBookToPlay}
          onContinueAdventure={handleContinueAdventure}
          onRenameAdventure={handleRenameAdventure}
          onDeleteAdventure={handleDeleteAdventure}
          onSaveBook={handleSaveBook}
          onDeleteBook={handleDeleteBook}
        />
      )}

      {/* VIEW: CHARACTER CREATION / PROFILE */}
      {view === 'character' && (
        <CharacterCreator
          initialProfile={playerProfile}
          targetBook={targetBookForSetup}
          onSaveProfile={handleSavePlayerProfile}
          onStartAdventure={handleStartAdventure}
          onBack={
            targetBookForSetup
              ? () => {
                  setTargetBookForSetup(null);
                  setView('library');
                }
              : undefined
          }
          isStarting={startingAdventure}
        />
      )}

      {/* VIEW: ACTIVE ADVENTURE WORKSPACE */}
      {view === 'play' && activeAdventure && (
        <AdventureWorkspace
          key={activeAdventure.id}
          adventure={activeAdventure}
          settings={settings}
          onUpdateAdventure={handleUpdateActiveAdventure}
          onOpenJournal={() => setView('journal')}
          onOpenLibrary={() => navigate('library', 'shelf')}
        />
      )}

      {view === 'play' && !activeAdventure && (
        <div className="mx-auto max-w-2xl px-6 py-16 text-center">
          <h2 className="font-display text-3xl font-semibold text-[#F4ECE0]">
            No Active Adventure Selected
          </h2>
          <p className="mt-2 text-sm text-[#A39887]">
            Choose a book from My Library to begin your adventure.
          </p>
          <button
            type="button"
            onClick={() => navigate('library', 'shelf')}
            className="mt-6 rounded-lg bg-[#C99A3B] px-5 py-2.5 text-sm font-semibold text-[#11100E]"
          >
            Browse Books
          </button>
        </div>
      )}

      {/* VIEW: STORY JOURNAL */}
      {view === 'journal' && (
        <StoryJournalView
          adventure={activeAdventure}
          onReturnToAdventure={
            activeAdventure ? () => setView('play') : undefined
          }
          onChooseBook={() => navigate('library', 'shelf')}
        />
      )}

      {/* VIEW: SETTINGS */}
      {view === 'settings' && (
        <SettingsView
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
        />
      )}
    </div>
  );
}
