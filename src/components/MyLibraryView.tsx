import React, { useState } from 'react';
import {
  BookOpen,
  Compass,
  Edit3,
  FileText,
  FolderPlus,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AdventureSave,
  BookCharacterSeed,
  BookDefinition,
  DifficultyRating,
  RelationshipType,
} from '../types/game';
import { BookCoverArtwork } from './IllustratedVisuals';
import { safeFetchJson } from '../utils/api';

interface MyLibraryViewProps {
  books: BookDefinition[];
  adventures: AdventureSave[];
  initialTab?: 'shelf' | 'search' | 'upload' | 'create';
  onSelectBookToPlay: (book: BookDefinition) => void;
  onContinueAdventure: (adventureId: string) => void;
  onRenameAdventure: (adventureId: string, newName: string) => void;
  onDeleteAdventure: (adventureId: string) => void;
  onSaveBook: (book: BookDefinition) => void;
  onDeleteBook: (bookId: string) => void;
}

interface SearchBookResult {
  googleId: string;
  title: string;
  author: string;
  description: string;
  publicationInfo: string;
  categories: string[];
  coverUrl: string;
}

const DIFFICULTIES: DifficultyRating[] = [
  'Gentle',
  'Balanced',
  'Challenging',
  'Perilous',
];

const RELATIONSHIP_TYPES: RelationshipType[] = [
  'Neutrality',
  'Friendship',
  'Trust',
  'Respect',
  'Rivalry',
  'Dislike',
];

export const MyLibraryView: React.FC<MyLibraryViewProps> = ({
  books,
  adventures,
  initialTab = 'shelf',
  onSelectBookToPlay,
  onContinueAdventure,
  onRenameAdventure,
  onDeleteAdventure,
  onSaveBook,
  onDeleteBook,
}) => {
  const [activeTab, setActiveTab] = useState<'shelf' | 'search' | 'upload' | 'create'>(
    initialTab
  );

  // Shelf editing states
  const [editingBook, setEditingBook] = useState<BookDefinition | null>(null);
  const [renamingAdvId, setRenamingAdvId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  // Option A: Google Books Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchBookResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);

  // Option B: Upload Book
  const [uploadProgress, setUploadProgress] = useState<
    'idle' | 'extracting' | 'analyzing' | 'review' | 'error'
  >('idle');
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [extractedBookDraft, setExtractedBookDraft] = useState<BookDefinition | null>(
    null
  );

  // Option C: Create Your Own Book
  const [createTitle, setCreateTitle] = useState('');
  const [createAuthor, setCreateAuthor] = useState('');
  const [createGenre, setCreateGenre] = useState('Literary Fantasy');
  const [createSetting, setCreateSetting] = useState('');
  const [createMainChar, setCreateMainChar] = useState('');
  const [createSupportingChars, setCreateSupportingChars] = useState('');
  const [createConflict, setCreateConflict] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createDifficulty, setCreateDifficulty] =
    useState<DifficultyRating>('Balanced');
  const [createChapters, setCreateChapters] = useState<
    { title: string; content: string }[]
  >([{ title: 'Chapter 1: Opening', content: '' }]);
  const [createCharacters, setCreateCharacters] = useState<BookCharacterSeed[]>([]);
  const [createLocations, setCreateLocations] = useState<
    { id: string; name: string; description: string; illustrationKey: string }[]
  >([]);
  const [createOrganisations, setCreateOrganisations] = useState<
    { name: string; description: string }[]
  >([]);
  const [createObjects, setCreateObjects] = useState<
    { name: string; description: string }[]
  >([]);
  const [createAbilities, setCreateAbilities] = useState<string[]>([]);
  const [createEvents, setCreateEvents] = useState<string[]>([]);
  const [createRules, setCreateRules] = useState<string[]>([]);
  const [organizingAi, setOrganizingAi] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Quick input helpers for Option C entities
  const [newCharName, setNewCharName] = useState('');
  const [newCharRole, setNewCharRole] = useState('');
  const [newCharPersonality, setNewCharPersonality] = useState('');
  const [newLocName, setNewLocName] = useState('');
  const [newLocDesc, setNewLocDesc] = useState('');
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgDesc, setNewOrgDesc] = useState('');
  const [newObjName, setNewObjName] = useState('');
  const [newObjDesc, setNewObjDesc] = useState('');
  const [newAbility, setNewAbility] = useState('');
  const [newEvent, setNewEvent] = useState('');
  const [newRule, setNewRule] = useState('');

  const handleSearchBooks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      const data = await safeFetchJson<{ books?: SearchBookResult[] }>(
        `/api/books/search?q=${encodeURIComponent(searchQuery.trim())}`
      );
      const list = Array.isArray(data.books) ? data.books : [];
      setSearchResults(list);
      if (list.length === 0) {
        setSearchError('No matching books were found. Try another title or author.');
      }
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Unable to search books right now.'
      );
    } finally {
      setSearching(false);
    }
  };

  const handleImportSearchBook = async (
    item: SearchBookResult,
    enterImmediately: boolean
  ) => {
    setImportingId(item.googleId);
    setSearchError(null);
    try {
      const data = await safeFetchJson<{ blueprint?: Record<string, unknown> }>(
        '/api/books/from-metadata',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: item.title,
            author: item.author,
            description: item.description,
            categories: item.categories,
            publicationInfo: item.publicationInfo,
          }),
        }
      );
      const bp = (data.blueprint || {}) as Record<string, unknown>;
      const rawLocations = Array.isArray(bp.locations) ? bp.locations : [];
      const rawCharacters = Array.isArray(bp.characters) ? bp.characters : [];
      const newBook: BookDefinition = {
        id: `book-search-${Date.now()}`,
        title: item.title,
        author: item.author,
        sourceType: 'searched',
        coverUrl: item.coverUrl,
        description: item.description,
        setting:
          (typeof bp.setting === 'string' && bp.setting) ||
          `World inspired by ${item.title}`,
        difficulty: DIFFICULTIES.includes(bp.difficulty as DifficultyRating)
          ? (bp.difficulty as DifficultyRating)
          : 'Balanced',
        genre:
          (typeof bp.genre === 'string' && bp.genre) ||
          item.categories?.[0] ||
          'Literary Adventure',
        themes: Array.isArray(bp.themes)
          ? bp.themes.filter((t): t is string => typeof t === 'string')
          : ['Discovery', 'Choice'],
        mainConflict:
          (typeof bp.mainConflict === 'string' && bp.mainConflict) ||
          item.description,
        publicationInfo: item.publicationInfo,
        metadataOnlyNote:
          'Prepared from catalog title and synopsis metadata only (full book text was not imported).',
        locations: rawLocations.map(
          (l: { name?: string; description?: string }, idx: number) => ({
            id: `loc-${Date.now()}-${idx}`,
            name: l?.name || `Location ${idx + 1}`,
            description: l?.description || 'Key area of the story.',
            illustrationKey: 'library_sanctuary',
          })
        ),
        characters: rawCharacters.map(
          (c: Partial<BookCharacterSeed>, idx: number) => ({
            id: `npc-${Date.now()}-${idx}`,
            name: c?.name || `Character ${idx + 1}`,
            role: c?.role || 'Character',
            personality: c?.personality || 'Guarded and observant.',
            opinions: c?.opinions || 'Holds personal views on events.',
            goals: c?.goals || 'Pursues their own aims.',
            motivations: c?.motivations || 'Personal stakes.',
            initialRelationship: RELATIONSHIP_TYPES.includes(
              c?.initialRelationship as RelationshipType
            )
              ? (c.initialRelationship as RelationshipType)
              : 'Neutrality',
            initialAffinity: Number.isFinite(Number(c?.initialAffinity))
              ? Number(c?.initialAffinity)
              : 0,
            initialMemory: c?.initialMemory || 'Just met you.',
            accentColor: c?.accentColor || '#C99A3B',
          })
        ),
        keyObjects: Array.isArray(bp.keyObjects) ? bp.keyObjects : [],
        storyRules: Array.isArray(bp.storyRules) ? bp.storyRules : [],
        createdAt: new Date().toISOString(),
      };

      onSaveBook(newBook);
      if (enterImmediately) {
        onSelectBookToPlay(newBook);
      } else {
        setActiveTab('shelf');
      }
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Unable to import this book.'
      );
    } finally {
      setImportingId(null);
    }
  };

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    setExtractedBookDraft(null);

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['pdf', 'txt', 'epub', 'docx'].includes(ext)) {
      setUploadProgress('error');
      setUploadError(
        `Unsupported format ".${ext}". Please upload a PDF, TXT, EPUB, or DOCX file.`
      );
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setUploadProgress('error');
      setUploadError('File exceeds the 20 MB limit. Please upload a smaller edition.');
      return;
    }

    try {
      setUploadProgress('extracting');
      setUploadStatusText(`Extracting readable text from ${file.name} locally...`);

      const formData = new FormData();
      formData.append('bookFile', file);

      const extractData = await safeFetchJson<{
        wordCount: number;
        format: string;
        sampledText: string;
        detectedTitle?: string;
        detectedAuthor?: string;
      }>('/api/books/extract', {
        method: 'POST',
        body: formData,
      });

      setUploadProgress('analyzing');
      setUploadStatusText(
        `Read ${extractData.wordCount.toLocaleString()} words (${extractData.format}). Analyzing characters, locations, and story structure...`
      );

      const analyzeData = await safeFetchJson<{ analysis?: Record<string, unknown> }>(
        '/api/books/analyze',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sampledText: extractData.sampledText,
            fallbackTitle:
              extractData.detectedTitle || file.name.replace(/\.[^.]+$/, ''),
            fallbackAuthor: extractData.detectedAuthor || 'Unknown Author',
          }),
        }
      );

      const a = (analyzeData.analysis || {}) as Record<string, unknown>;
      const rawLocations = Array.isArray(a.locations) ? a.locations : [];
      const rawCharacters = Array.isArray(a.characters) ? a.characters : [];
      const draft: BookDefinition = {
        id: `book-upload-${Date.now()}`,
        title:
          (typeof a.title === 'string' && a.title) ||
          extractData.detectedTitle ||
          file.name.replace(/\.[^.]+$/, ''),
        author:
          (typeof a.author === 'string' && a.author) ||
          extractData.detectedAuthor ||
          'Unknown Author',
        sourceType: 'uploaded',
        coverUrl: '',
        description:
          (typeof a.description === 'string' && a.description) ||
          'Privately imported book adventure.',
        setting:
          (typeof a.setting === 'string' && a.setting) ||
          'Story world extracted from uploaded book.',
        difficulty: DIFFICULTIES.includes(a.difficulty as DifficultyRating)
          ? (a.difficulty as DifficultyRating)
          : 'Balanced',
        genre: (typeof a.genre === 'string' && a.genre) || 'Literary Adventure',
        themes: Array.isArray(a.themes)
          ? a.themes.filter((t): t is string => typeof t === 'string')
          : [],
        mainConflict: (typeof a.mainConflict === 'string' && a.mainConflict) || '',
        locations: rawLocations.map(
          (l: { name?: string; description?: string }, idx: number) => ({
            id: `loc-up-${Date.now()}-${idx}`,
            name: l?.name || `Location ${idx + 1}`,
            description: l?.description || 'Location from the story.',
            illustrationKey: 'library_sanctuary',
          })
        ),
        characters: rawCharacters.map(
          (c: Partial<BookCharacterSeed>, idx: number) => ({
            id: `npc-up-${Date.now()}-${idx}`,
            name: c?.name || `Character ${idx + 1}`,
            role: c?.role || 'Character',
            personality: c?.personality || 'Distinct and independent.',
            opinions: c?.opinions || 'Has personal views on the situation.',
            goals: c?.goals || 'Follows their own motivation.',
            motivations: c?.motivations || 'Personal stakes.',
            initialRelationship: RELATIONSHIP_TYPES.includes(
              c?.initialRelationship as RelationshipType
            )
              ? (c.initialRelationship as RelationshipType)
              : 'Neutrality',
            initialAffinity: Number.isFinite(Number(c?.initialAffinity))
              ? Number(c?.initialAffinity)
              : 0,
            initialMemory: c?.initialMemory || 'Just encountered you.',
            accentColor: c?.accentColor || '#C99A3B',
          })
        ),
        importantEvents: Array.isArray(a.importantEvents) ? a.importantEvents : [],
        keyObjects: Array.isArray(a.keyObjects) ? a.keyObjects : [],
        storyRules: [
          ...(Array.isArray(a.storyRules) ? a.storyRules : []),
          'Respect copyright: never reproduce full chapters or substantial verbatim passages.',
        ],
        createdAt: new Date().toISOString(),
      };

      setExtractedBookDraft(draft);
      setUploadProgress('review');
    } catch (err) {
      setUploadProgress('error');
      setUploadError(
        err instanceof Error ? err.message : 'File upload analysis failed.'
      );
    }
  };

  const handleOrganizeCustomWithAi = async () => {
    setOrganizingAi(true);
    setCreateError(null);
    try {
      const draft: Partial<BookDefinition> = {
        title: createTitle,
        author: createAuthor || 'Original Author',
        genre: createGenre,
        setting: createSetting,
        mainConflict: createConflict,
        description: `${createDescription}\nMain character notes: ${createMainChar}\nSupporting characters: ${createSupportingChars}`,
        userChapters: createChapters,
      };
      const data = await safeFetchJson<{ organized?: Record<string, unknown> }>(
        '/api/books/organize',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ draft }),
        }
      );
      const org = (data.organized || {}) as Record<string, unknown>;
      if (Array.isArray(org.characters) && org.characters.length > 0) {
        setCreateCharacters((prev) => [
          ...prev,
          ...(org.characters as BookCharacterSeed[]).map((c, idx) => ({
            ...c,
            id: `npc-org-${Date.now()}-${idx}`,
          })),
        ]);
      }
      if (Array.isArray(org.locations) && org.locations.length > 0) {
        setCreateLocations((prev) => [
          ...prev,
          ...(org.locations as { name: string; description: string }[]).map(
            (l, idx) => ({
              id: `loc-org-${Date.now()}-${idx}`,
              name: l.name,
              description: l.description,
              illustrationKey: 'library_sanctuary',
            })
          ),
        ]);
      }
      if (Array.isArray(org.keyObjects)) {
        setCreateObjects((prev) => [
          ...prev,
          ...(org.keyObjects as { name: string; description: string }[]),
        ]);
      }
      if (Array.isArray(org.importantEvents)) {
        setCreateEvents((prev) => [...prev, ...(org.importantEvents as string[])]);
      }
      if (Array.isArray(org.storyRules)) {
        setCreateRules((prev) => [...prev, ...(org.storyRules as string[])]);
      }
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'AI organization failed.'
      );
    } finally {
      setOrganizingAi(false);
    }
  };

  const buildCustomBookObject = (): BookDefinition => {
    const characters: BookCharacterSeed[] = [...createCharacters];
    if (characters.length === 0 && createMainChar.trim()) {
      characters.push({
        id: `npc-main-${Date.now()}`,
        name: createMainChar.trim().split(/[-:,(]/)[0].trim() || 'Companion',
        role: 'Central Character',
        personality: createMainChar.trim(),
        opinions: 'Shaped by the unfolding conflict.',
        goals: createConflict || 'Navigate the main story conflict.',
        motivations: 'Personal stakes in the world.',
        initialRelationship: 'Neutrality',
        initialAffinity: 5,
        initialMemory: 'Met you as the story began.',
        accentColor: '#C99A3B',
      });
    }

    const locations =
      createLocations.length > 0
        ? createLocations
        : [
            {
              id: `loc-custom-${Date.now()}`,
              name: createSetting.split(',')[0]?.trim() || 'Opening Scene',
              description: createSetting || 'The world of your original story.',
              illustrationKey: 'library_sanctuary',
            },
          ];

    return {
      id: `book-custom-${Date.now()}`,
      title: createTitle.trim(),
      author: createAuthor.trim() || 'Original Author',
      sourceType: 'created',
      coverUrl: '',
      description:
        createDescription.trim() ||
        createConflict.trim() ||
        'An original interactive story world.',
      setting: createSetting.trim() || 'Original Story Setting',
      difficulty: createDifficulty,
      genre: createGenre.trim() || 'Original Fiction',
      themes: ['Original Creation', 'Player Agency'],
      mainConflict: createConflict.trim(),
      locations,
      characters,
      organisations: createOrganisations,
      keyObjects: createObjects,
      specialAbilities: createAbilities,
      importantEvents: createEvents,
      storyRules: createRules,
      userChapters: createChapters.filter((c) => c.content.trim() || c.title.trim()),
      createdAt: new Date().toISOString(),
    };
  };

  const handleSaveCustomBook = (enterImmediately: boolean) => {
    if (!createTitle.trim()) {
      setCreateError('Please enter a book title before saving.');
      return;
    }
    const book = buildCustomBookObject();
    onSaveBook(book);
    if (enterImmediately) {
      onSelectBookToPlay(book);
    } else {
      setActiveTab('shelf');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2C2822] pb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#F4ECE0] sm:text-4xl">
            My Library
          </h1>
          <p className="mt-1.5 text-sm text-[#A39887]">
            Browse your collection, continue saved adventures, search public catalogs, upload private books, or write an original world.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#2C2822] bg-[#171512] p-1">
          {(
            [
              { id: 'shelf', label: 'My Shelf', icon: BookOpen },
              { id: 'search', label: 'Search Books', icon: Search },
              { id: 'upload', label: 'Upload Book', icon: Upload },
              { id: 'create', label: 'Create Your Own', icon: FolderPlus },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#C99A3B] text-[#11100E]'
                    : 'text-[#B5AB99] hover:text-[#ECE4D5]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: SHELF & SAVED ADVENTURES */}
      {activeTab === 'shelf' && (
        <div className="mt-8 space-y-12">
          {/* Saved & In-Progress Adventures */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[#F4ECE0]">
                Saved & In-Progress Adventures
              </h2>
              <span className="font-tabular text-xs text-[#8E8473]">
                {adventures.length} saved
              </span>
            </div>

            {adventures.length === 0 ? (
              <div className="rounded-xl border border-[#2C2822] bg-[#171512] p-8 text-center">
                <p className="text-sm text-[#A39887]">
                  You have not begun an adventure yet. Choose any book below and enter its world.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {adventures.map((adv) => (
                  <div
                    key={adv.id}
                    className="flex flex-col justify-between rounded-xl border border-[#2E2A24] bg-[#171512] p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          {renamingAdvId === adv.id ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={renameText}
                                onChange={(e) => setRenameText(e.target.value)}
                                className="min-w-0 flex-1 rounded border border-[#C99A3B] bg-[#11100E] px-2.5 py-1 text-sm text-[#F4ECE0] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (renameText.trim()) {
                                    onRenameAdventure(adv.id, renameText.trim());
                                  }
                                  setRenamingAdvId(null);
                                }}
                                className="rounded bg-[#C99A3B] px-2.5 py-1 text-xs font-semibold text-[#11100E]"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <h3 className="font-display truncate text-xl font-semibold text-[#F4ECE0]">
                              {adv.adventureName}
                            </h3>
                          )}
                          <p className="mt-0.5 text-xs text-[#9E9484]">
                            {adv.bookSnapshot.title} · Chapter {adv.currentChapter}: {adv.chapterTitle}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingAdvId(adv.id);
                              setRenameText(adv.adventureName);
                            }}
                            title="Rename adventure"
                            className="rounded p-1.5 text-[#9E9484] hover:bg-[#23201B] hover:text-[#ECE4D5]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAdventure(adv.id)}
                            title="Delete adventure"
                            className="rounded p-1.5 text-[#9E9484] hover:bg-[#2A1C1B] hover:text-[#E07A6E]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="mt-3 text-xs text-[#B5AB99]">
                        Playing as {adv.player.firstName} · Location: {adv.currentLocation}
                        {adv.isEnded ? ` · Ending: ${adv.endingTitle}` : ''}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#26221D] pt-3">
                      <span className="font-tabular text-[11px] text-[#7F7668]">
                        Updated {new Date(adv.updatedAt).toLocaleDateString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => onContinueAdventure(adv.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#C99A3B] px-3.5 py-1.5 text-xs font-semibold text-[#11100E] hover:bg-[#D9AC4F] whitespace-nowrap shrink-0"
                      >
                        <Compass className="h-3.5 w-3.5" />
                        Continue Adventure
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Books Collection */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[#F4ECE0]">
                Books in Your Library
              </h2>
              <span className="font-tabular text-xs text-[#8E8473]">
                {books.length} volumes
              </span>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {books.map((book) => {
                const isCustom = book.sourceType !== 'builtin';
                return (
                  <article
                    key={book.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-[#2C2822] bg-[#171512]"
                  >
                    <BookCoverArtwork
                      src={book.coverUrl}
                      title={book.title}
                      author={book.author}
                      genre={book.genre}
                      className="aspect-[4/3] w-full"
                    />
                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex items-center gap-2 text-[11px] text-[#9E9484]">
                          <span>{book.genre}</span>
                          <span aria-hidden="true">·</span>
                          <span>{book.difficulty}</span>
                          {isCustom && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#C99A3B] capitalize">
                                {book.sourceType}
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="font-display mt-1.5 text-2xl font-semibold text-[#F4ECE0]">
                          {book.title}
                        </h3>
                        <p className="text-xs text-[#A39887]">by {book.author}</p>
                        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[#CFC6B6]">
                          {book.description}
                        </p>
                        <p className="mt-2.5 text-xs text-[#8E8473] line-clamp-2">
                          Setting: {book.setting}
                        </p>
                      </div>

                      <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#26221D] pt-4">
                        {isCustom ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingBook({ ...book })}
                              className="rounded-md border border-[#322D26] px-2.5 py-1.5 text-xs text-[#CFC6B6] hover:border-[#C99A3B]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteBook(book.id)}
                              className="rounded-md border border-[#322D26] px-2.5 py-1.5 text-xs text-[#B86A5A] hover:border-[#B86A5A]"
                            >
                              Delete
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#8E8473]">Featured Classic</span>
                        )}

                        <button
                          type="button"
                          onClick={() => onSelectBookToPlay(book)}
                          className="rounded-lg bg-[#C99A3B] px-4 py-2 text-xs font-semibold text-[#11100E] hover:bg-[#D9AC4F] whitespace-nowrap shrink-0"
                        >
                          Enter This World
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Inline Book Info Editor Modal */}
          {editingBook && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
              <div className="w-full max-w-lg rounded-xl border border-[#3A342C] bg-[#171512] p-6">
                <h3 className="font-display text-2xl font-semibold text-[#F4ECE0]">
                  Edit Book Information
                </h3>
                <div className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs text-[#A39887]">Title</label>
                    <input
                      type="text"
                      value={editingBook.title}
                      onChange={(e) =>
                        setEditingBook({ ...editingBook, title: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3 py-2 text-sm text-[#ECE4D5]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A39887]">Author</label>
                    <input
                      type="text"
                      value={editingBook.author}
                      onChange={(e) =>
                        setEditingBook({ ...editingBook, author: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3 py-2 text-sm text-[#ECE4D5]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A39887]">Setting</label>
                    <input
                      type="text"
                      value={editingBook.setting}
                      onChange={(e) =>
                        setEditingBook({ ...editingBook, setting: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3 py-2 text-sm text-[#ECE4D5]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A39887]">Description</label>
                    <textarea
                      rows={3}
                      value={editingBook.description}
                      onChange={(e) =>
                        setEditingBook({ ...editingBook, description: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3 py-2 text-sm text-[#ECE4D5]"
                    />
                  </div>
                </div>
                <div className="mt-6 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setEditingBook(null)}
                    className="rounded-lg border border-[#322D26] px-4 py-2 text-xs text-[#CFC6B6]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveBook(editingBook);
                      setEditingBook(null);
                    }}
                    className="rounded-lg bg-[#C99A3B] px-4 py-2 text-xs font-semibold text-[#11100E]"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: OPTION A — SEARCH FOR A BOOK */}
      {activeTab === 'search' && (
        <div className="mt-8 space-y-6">
          <div className="rounded-xl border border-[#2C2822] bg-[#171512] p-6">
            <h2 className="font-display text-2xl font-semibold text-[#F4ECE0]">
              Search Public Book Catalog
            </h2>
            <p className="mt-1 text-sm text-[#A39887]">
              Find a book by title, author, or series. We import its available catalog metadata and prepare an adventure inspired by its premise—without pretending to have read unseen chapters.
            </p>
            <form onSubmit={handleSearchBooks} className="mt-4 flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by book title, author, or series (e.g. The Hobbit, Anne of Green Gables)..."
                className="min-w-0 flex-1 rounded-lg border border-[#322D26] bg-[#11100E] px-4 py-2.5 text-sm text-[#ECE4D5] placeholder:text-[#6D6558] focus:border-[#C99A3B] focus:outline-none"
              />
              <button
                type="submit"
                disabled={searching || !searchQuery.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#C99A3B] px-5 py-2.5 text-sm font-semibold text-[#11100E] hover:bg-[#D9AC4F] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {searching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                Search Catalog
              </button>
            </form>
            {searchError && (
              <p className="mt-3 text-sm text-[#E07A6E]">{searchError}</p>
            )}
          </div>

          {searchResults.length > 0 && (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {searchResults.map((item) => (
                <div
                  key={item.googleId}
                  className="flex gap-4 rounded-xl border border-[#2C2822] bg-[#171512] p-5"
                >
                  <BookCoverArtwork
                    src={item.coverUrl}
                    title={item.title}
                    author={item.author}
                    genre={item.categories?.[0]}
                    className="h-40 w-28 shrink-0 rounded-md"
                  />
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <h3 className="font-display text-xl font-semibold text-[#F4ECE0] line-clamp-2">
                        {item.title}
                      </h3>
                      <p className="text-xs text-[#A39887]">{item.author}</p>
                      {item.publicationInfo && (
                        <p className="mt-1 text-[11px] text-[#7F7668]">
                          {item.publicationInfo}
                        </p>
                      )}
                      <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[#CFC6B6]">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={importingId === item.googleId}
                        onClick={() => handleImportSearchBook(item, false)}
                        className="rounded-md border border-[#3B352C] px-3 py-1.5 text-xs font-medium text-[#ECE4D5] hover:border-[#C99A3B] disabled:opacity-50"
                      >
                        Add to Library
                      </button>
                      <button
                        type="button"
                        disabled={importingId === item.googleId}
                        onClick={() => handleImportSearchBook(item, true)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#C99A3B] px-3 py-1.5 text-xs font-semibold text-[#11100E] hover:bg-[#D9AC4F] disabled:opacity-50"
                      >
                        {importingId === item.googleId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Compass className="h-3.5 w-3.5" />
                        )}
                        Enter This World
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: OPTION B — UPLOAD A BOOK */}
      {activeTab === 'upload' && (
        <div className="mt-8 space-y-6">
          <div className="rounded-xl border border-[#2C2822] bg-[#171512] p-6">
            <h2 className="font-display text-2xl font-semibold text-[#F4ECE0]">
              Upload a Private Book File
            </h2>
            <p className="mt-1 text-sm text-[#A39887]">
              Supports PDF, TXT, EPUB, and DOCX (up to 20 MB). Your file is processed privately in memory, saved only to your local library, and never shared publicly or reproduced verbatim.
            </p>

            <label className="mt-5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#4A4338] bg-[#12100E] px-6 py-10 text-center transition-colors hover:border-[#C99A3B]">
              <FileText className="h-8 w-8 text-[#C99A3B]" />
              <span className="mt-3 text-sm font-medium text-[#ECE4D5]">
                Select a PDF, TXT, EPUB, or DOCX file
              </span>
              <span className="mt-1 text-xs text-[#8E8473]">
                We extract readable text and let you verify every character & location before starting.
              </span>
              <input
                type="file"
                accept=".pdf,.txt,.epub,.docx"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileUpload(f);
                  e.target.value = '';
                }}
              />
            </label>

            {(uploadProgress === 'extracting' || uploadProgress === 'analyzing') && (
              <div className="mt-5 rounded-lg border border-[#322D26] bg-[#12100E] p-4">
                <div className="flex items-center gap-3">
                  <Loader2 className="h-4 w-4 animate-spin text-[#C99A3B]" />
                  <p className="text-sm text-[#ECE4D5]">{uploadStatusText}</p>
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#24201B]">
                  <div
                    className={`h-full bg-[#C99A3B] transition-all duration-500 ${
                      uploadProgress === 'extracting' ? 'w-2/5' : 'w-4/5'
                    }`}
                  />
                </div>
              </div>
            )}

            {uploadProgress === 'error' && uploadError && (
              <div className="mt-5 rounded-lg border border-[#6E3B35] bg-[#241615] p-4 text-sm text-[#F0B4AC]">
                {uploadError}
              </div>
            )}
          </div>

          {/* Book Analysis Review & Editing before entering world */}
          {uploadProgress === 'review' && extractedBookDraft && (
            <div className="rounded-xl border border-[#3A342C] bg-[#171512] p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2C2822] pb-4">
                <div>
                  <p className="text-xs tracking-wider text-[#C99A3B] uppercase">
                    Book Analysis Complete — Review & Correct Details
                  </p>
                  <h3 className="font-display text-2xl font-semibold text-[#F4ECE0]">
                    {extractedBookDraft.title}
                  </h3>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveBook(extractedBookDraft);
                      setActiveTab('shelf');
                    }}
                    className="rounded-lg border border-[#3B352C] px-4 py-2 text-xs font-medium text-[#ECE4D5] hover:border-[#C99A3B]"
                  >
                    Save to Library
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveBook(extractedBookDraft);
                      onSelectBookToPlay(extractedBookDraft);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#C99A3B] px-5 py-2 text-xs font-semibold text-[#11100E] hover:bg-[#D9AC4F]"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    Enter This World
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-[#A39887]">Book Title</label>
                  <input
                    type="text"
                    value={extractedBookDraft.title}
                    onChange={(e) =>
                      setExtractedBookDraft({ ...extractedBookDraft, title: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3 py-2 text-sm text-[#ECE4D5]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A39887]">Author</label>
                  <input
                    type="text"
                    value={extractedBookDraft.author}
                    onChange={(e) =>
                      setExtractedBookDraft({ ...extractedBookDraft, author: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3 py-2 text-sm text-[#ECE4D5]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-[#A39887]">Setting</label>
                  <input
                    type="text"
                    value={extractedBookDraft.setting}
                    onChange={(e) =>
                      setExtractedBookDraft({ ...extractedBookDraft, setting: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3 py-2 text-sm text-[#ECE4D5]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-[#A39887]">Summary & Main Conflict</label>
                  <textarea
                    rows={3}
                    value={extractedBookDraft.description}
                    onChange={(e) =>
                      setExtractedBookDraft({
                        ...extractedBookDraft,
                        description: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3 py-2 text-sm text-[#ECE4D5]"
                  />
                </div>
              </div>

              <div>
                <h4 className="font-display text-lg font-semibold text-[#F4ECE0]">
                  Extracted Characters (Editable)
                </h4>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {extractedBookDraft.characters.map((c, idx) => (
                    <div
                      key={c.id}
                      className="space-y-2 rounded-lg border border-[#2C2822] bg-[#11100E] p-3.5"
                    >
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={c.name}
                          onChange={(e) => {
                            const next = [...extractedBookDraft.characters];
                            next[idx] = { ...c, name: e.target.value };
                            setExtractedBookDraft({
                              ...extractedBookDraft,
                              characters: next,
                            });
                          }}
                          className="min-w-0 flex-1 rounded border border-[#2C2822] bg-[#171512] px-2.5 py-1 text-sm font-medium text-[#F4ECE0]"
                        />
                        <input
                          type="text"
                          value={c.role}
                          onChange={(e) => {
                            const next = [...extractedBookDraft.characters];
                            next[idx] = { ...c, role: e.target.value };
                            setExtractedBookDraft({
                              ...extractedBookDraft,
                              characters: next,
                            });
                          }}
                          className="w-36 rounded border border-[#2C2822] bg-[#171512] px-2.5 py-1 text-xs text-[#C99A3B]"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={c.personality}
                        onChange={(e) => {
                          const next = [...extractedBookDraft.characters];
                          next[idx] = { ...c, personality: e.target.value };
                          setExtractedBookDraft({
                            ...extractedBookDraft,
                            characters: next,
                          });
                        }}
                        className="w-full rounded border border-[#2C2822] bg-[#171512] px-2.5 py-1.5 text-xs text-[#CFC6B6]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="font-display text-lg font-semibold text-[#F4ECE0]">
                  Extracted Locations (Editable)
                </h4>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {extractedBookDraft.locations.map((loc, idx) => (
                    <div
                      key={loc.id}
                      className="space-y-2 rounded-lg border border-[#2C2822] bg-[#11100E] p-3.5"
                    >
                      <input
                        type="text"
                        value={loc.name}
                        onChange={(e) => {
                          const next = [...extractedBookDraft.locations];
                          next[idx] = { ...loc, name: e.target.value };
                          setExtractedBookDraft({
                            ...extractedBookDraft,
                            locations: next,
                          });
                        }}
                        className="w-full rounded border border-[#2C2822] bg-[#171512] px-2.5 py-1 text-sm font-medium text-[#F4ECE0]"
                      />
                      <textarea
                        rows={2}
                        value={loc.description}
                        onChange={(e) => {
                          const next = [...extractedBookDraft.locations];
                          next[idx] = { ...loc, description: e.target.value };
                          setExtractedBookDraft({
                            ...extractedBookDraft,
                            locations: next,
                          });
                        }}
                        className="w-full rounded border border-[#2C2822] bg-[#171512] px-2.5 py-1.5 text-xs text-[#CFC6B6]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: OPTION C — CREATE YOUR OWN BOOK */}
      {activeTab === 'create' && (
        <div className="mt-8 space-y-8">
          <div className="rounded-xl border border-[#2C2822] bg-[#171512] p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2C2822] pb-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#F4ECE0]">
                  Create Your Own Book
                </h2>
                <p className="text-sm text-[#A39887]">
                  Author your own story, world bible, and chapters. Use the AI editor anytime to organize notes without surrendering creative control.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={organizingAi}
                  onClick={handleOrganizeCustomWithAi}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#C99A3B]/50 bg-[#1F1C16] px-4 py-2 text-xs font-medium text-[#E0B85C] hover:bg-[#2A251D] disabled:opacity-50"
                >
                  {organizingAi ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Organize Notes with AI
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveCustomBook(false)}
                  className="rounded-lg border border-[#3B352C] px-4 py-2 text-xs font-medium text-[#ECE4D5] hover:border-[#C99A3B]"
                >
                  Save to Library
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveCustomBook(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#C99A3B] px-5 py-2 text-xs font-semibold text-[#11100E] hover:bg-[#D9AC4F]"
                >
                  <Compass className="h-3.5 w-3.5" />
                  Enter This World
                </button>
              </div>
            </div>

            {createError && (
              <p className="mt-4 text-sm text-[#E07A6E]">{createError}</p>
            )}

            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
              <div>
                <label className="block text-xs text-[#B5AB99]">Book Title</label>
                <input
                  type="text"
                  value={createTitle}
                  onChange={(e) => setCreateTitle(e.target.value)}
                  placeholder="e.g. The Clockmaker of Ambergris"
                  className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2 text-sm text-[#ECE4D5]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B5AB99]">
                  Author Name / Pen Name
                </label>
                <input
                  type="text"
                  value={createAuthor}
                  onChange={(e) => setCreateAuthor(e.target.value)}
                  placeholder="Your name or pen name"
                  className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2 text-sm text-[#ECE4D5]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B5AB99]">Genre</label>
                <input
                  type="text"
                  value={createGenre}
                  onChange={(e) => setCreateGenre(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2 text-sm text-[#ECE4D5]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B5AB99]">Difficulty</label>
                <select
                  value={createDifficulty}
                  onChange={(e) =>
                    setCreateDifficulty(e.target.value as DifficultyRating)
                  }
                  className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2 text-sm text-[#ECE4D5]"
                >
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs text-[#B5AB99]">Setting</label>
                <input
                  type="text"
                  value={createSetting}
                  onChange={(e) => setCreateSetting(e.target.value)}
                  placeholder="Describe the time period, geography, and atmosphere..."
                  className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2 text-sm text-[#ECE4D5]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B5AB99]">Main Character Notes</label>
                <input
                  type="text"
                  value={createMainChar}
                  onChange={(e) => setCreateMainChar(e.target.value)}
                  placeholder="Who leads or anchors this story?"
                  className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2 text-sm text-[#ECE4D5]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B5AB99]">
                  Supporting Characters Notes
                </label>
                <input
                  type="text"
                  value={createSupportingChars}
                  onChange={(e) => setCreateSupportingChars(e.target.value)}
                  placeholder="Allies, rivals, mentors..."
                  className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2 text-sm text-[#ECE4D5]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs text-[#B5AB99]">Main Conflict</label>
                <input
                  type="text"
                  value={createConflict}
                  onChange={(e) => setCreateConflict(e.target.value)}
                  placeholder="What central tension drives the adventure?"
                  className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2 text-sm text-[#ECE4D5]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs text-[#B5AB99]">Story Description</label>
                <textarea
                  rows={3}
                  value={createDescription}
                  onChange={(e) => setCreateDescription(e.target.value)}
                  placeholder="Write a compelling summary for your book..."
                  className="mt-1 w-full rounded-lg border border-[#322D26] bg-[#11100E] px-3.5 py-2 text-sm text-[#ECE4D5]"
                />
              </div>
            </div>
          </div>

          {/* Large Chapter Writing Area */}
          <div className="rounded-xl border border-[#2C2822] bg-[#171512] p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold text-[#F4ECE0]">
                Manuscript & Chapters
              </h3>
              <button
                type="button"
                onClick={() =>
                  setCreateChapters((prev) => [
                    ...prev,
                    { title: `Chapter ${prev.length + 1}`, content: '' },
                  ])
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-[#3B352C] px-3 py-1.5 text-xs text-[#ECE4D5] hover:border-[#C99A3B]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Chapter
              </button>
            </div>

            <div className="mt-4 space-y-5">
              {createChapters.map((chap, idx) => (
                <div key={idx} className="space-y-2 rounded-lg border border-[#2C2822] bg-[#11100E] p-4">
                  <input
                    type="text"
                    value={chap.title}
                    onChange={(e) => {
                      const next = [...createChapters];
                      next[idx] = { ...chap, title: e.target.value };
                      setCreateChapters(next);
                    }}
                    className="w-full border-b border-[#2C2822] bg-transparent pb-2 font-display text-lg font-semibold text-[#F4ECE0] focus:border-[#C99A3B] focus:outline-none"
                  />
                  <textarea
                    rows={8}
                    value={chap.content}
                    onChange={(e) => {
                      const next = [...createChapters];
                      next[idx] = { ...chap, content: e.target.value };
                      setCreateChapters(next);
                    }}
                    placeholder="Write your chapter prose, scenes, or dialogue here..."
                    className="w-full resize-y bg-transparent pt-2 text-sm leading-relaxed text-[#DED5C5] placeholder:text-[#665F54] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* World Elements Builder */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Characters */}
            <div className="rounded-xl border border-[#2C2822] bg-[#171512] p-5">
              <h4 className="font-display text-lg font-semibold text-[#F4ECE0]">
                Characters ({createCharacters.length})
              </h4>
              <div className="mt-3 space-y-2">
                {createCharacters.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start justify-between rounded-md border border-[#2C2822] bg-[#11100E] p-2.5 text-xs"
                  >
                    <div>
                      <p className="font-medium text-[#F4ECE0]">
                        {c.name} · <span className="text-[#C99A3B]">{c.role}</span>
                      </p>
                      <p className="text-[#9E9484]">{c.personality}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCreateCharacters((prev) => prev.filter((x) => x.id !== c.id))
                      }
                      className="text-[#8E8473] hover:text-[#E07A6E]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-3 space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Name"
                    value={newCharName}
                    onChange={(e) => setNewCharName(e.target.value)}
                    className="min-w-0 flex-1 rounded border border-[#322D26] bg-[#11100E] px-2.5 py-1.5 text-xs text-[#ECE4D5]"
                  />
                  <input
                    type="text"
                    placeholder="Role"
                    value={newCharRole}
                    onChange={(e) => setNewCharRole(e.target.value)}
                    className="w-28 rounded border border-[#322D26] bg-[#11100E] px-2.5 py-1.5 text-xs text-[#ECE4D5]"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Personality & goals"
                    value={newCharPersonality}
                    onChange={(e) => setNewCharPersonality(e.target.value)}
                    className="min-w-0 flex-1 rounded border border-[#322D26] bg-[#11100E] px-2.5 py-1.5 text-xs text-[#ECE4D5]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCharName.trim()) return;
                      setCreateCharacters((prev) => [
                        ...prev,
                        {
                          id: `npc-c-${Date.now()}`,
                          name: newCharName.trim(),
                          role: newCharRole.trim() || 'Character',
                          personality: newCharPersonality.trim() || 'Distinct and guarded',
                          opinions: 'Has personal views on events.',
                          goals: 'Follows their own story motivations.',
                          motivations: 'Personal stakes.',
                          initialRelationship: 'Neutrality',
                          initialAffinity: 0,
                          initialMemory: 'Just crossed paths with you.',
                          accentColor: '#C99A3B',
                        },
                      ]);
                      setNewCharName('');
                      setNewCharRole('');
                      setNewCharPersonality('');
                    }}
                    className="rounded border border-[#3B352C] px-3 py-1.5 text-xs text-[#ECE4D5] hover:border-[#C99A3B]"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {/* Locations */}
            <div className="rounded-xl border border-[#2C2822] bg-[#171512] p-5">
              <h4 className="font-display text-lg font-semibold text-[#F4ECE0]">
                Locations ({createLocations.length})
              </h4>
              <div className="mt-3 space-y-2">
                {createLocations.map((loc) => (
                  <div
                    key={loc.id}
                    className="flex items-start justify-between rounded-md border border-[#2C2822] bg-[#11100E] p-2.5 text-xs"
                  >
                    <div>
                      <p className="font-medium text-[#F4ECE0]">{loc.name}</p>
                      <p className="text-[#9E9484]">{loc.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCreateLocations((prev) => prev.filter((x) => x.id !== loc.id))
                      }
                      className="text-[#8E8473] hover:text-[#E07A6E]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-3 space-y-2">
                <input
                  type="text"
                  placeholder="Location name"
                  value={newLocName}
                  onChange={(e) => setNewLocName(e.target.value)}
                  className="w-full rounded border border-[#322D26] bg-[#11100E] px-2.5 py-1.5 text-xs text-[#ECE4D5]"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Description"
                    value={newLocDesc}
                    onChange={(e) => setNewLocDesc(e.target.value)}
                    className="min-w-0 flex-1 rounded border border-[#322D26] bg-[#11100E] px-2.5 py-1.5 text-xs text-[#ECE4D5]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newLocName.trim()) return;
                      setCreateLocations((prev) => [
                        ...prev,
                        {
                          id: `loc-c-${Date.now()}`,
                          name: newLocName.trim(),
                          description: newLocDesc.trim() || 'Key location.',
                          illustrationKey: 'library_sanctuary',
                        },
                      ]);
                      setNewLocName('');
                      setNewLocDesc('');
                    }}
                    className="rounded border border-[#3B352C] px-3 py-1.5 text-xs text-[#ECE4D5] hover:border-[#C99A3B]"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {/* Organisations & Key Objects */}
            <div className="rounded-xl border border-[#2C2822] bg-[#171512] p-5 space-y-5">
              <div>
                <h4 className="font-display text-lg font-semibold text-[#F4ECE0]">
                  Organisations & Factions ({createOrganisations.length})
                </h4>
                <div className="mt-2 space-y-1.5">
                  {createOrganisations.map((o, i) => (
                    <div key={i} className="text-xs text-[#CFC6B6]">
                      <span className="font-medium text-[#F4ECE0]">{o.name}</span> — {o.description}
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    placeholder="Organisation"
                    value={newOrgName}
                    onChange={(e) => setNewOrgName(e.target.value)}
                    className="w-32 rounded border border-[#322D26] bg-[#11100E] px-2.5 py-1.5 text-xs text-[#ECE4D5]"
                  />
                  <input
                    type="text"
                    placeholder="Purpose"
                    value={newOrgDesc}
                    onChange={(e) => setNewOrgDesc(e.target.value)}
                    className="min-w-0 flex-1 rounded border border-[#322D26] bg-[#11100E] px-2.5 py-1.5 text-xs text-[#ECE4D5]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newOrgName.trim()) return;
                      setCreateOrganisations((p) => [
                        ...p,
                        { name: newOrgName.trim(), description: newOrgDesc.trim() },
                      ]);
                      setNewOrgName('');
                      setNewOrgDesc('');
                    }}
                    className="rounded border border-[#3B352C] px-3 py-1.5 text-xs text-[#ECE4D5]"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div>
                <h4 className="font-display text-lg font-semibold text-[#F4ECE0]">
                  Objects & Relics ({createObjects.length})
                </h4>
                <div className="mt-2 space-y-1.5">
                  {createObjects.map((o, i) => (
                    <div key={i} className="text-xs text-[#CFC6B6]">
                      <span className="font-medium text-[#F4ECE0]">{o.name}</span> — {o.description}
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    placeholder="Object name"
                    value={newObjName}
                    onChange={(e) => setNewObjName(e.target.value)}
                    className="w-32 rounded border border-[#322D26] bg-[#11100E] px-2.5 py-1.5 text-xs text-[#ECE4D5]"
                  />
                  <input
                    type="text"
                    placeholder="Description"
                    value={newObjDesc}
                    onChange={(e) => setNewObjDesc(e.target.value)}
                    className="min-w-0 flex-1 rounded border border-[#322D26] bg-[#11100E] px-2.5 py-1.5 text-xs text-[#ECE4D5]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newObjName.trim()) return;
                      setCreateObjects((p) => [
                        ...p,
                        { name: newObjName.trim(), description: newObjDesc.trim() },
                      ]);
                      setNewObjName('');
                      setNewObjDesc('');
                    }}
                    className="rounded border border-[#3B352C] px-3 py-1.5 text-xs text-[#ECE4D5]"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {/* Abilities, Events & Story Rules */}
            <div className="rounded-xl border border-[#2C2822] bg-[#171512] p-5 space-y-4">
              <div>
                <h4 className="font-display text-lg font-semibold text-[#F4ECE0]">
                  Special Abilities, Key Events & Story Rules
                </h4>
                <div className="mt-2 space-y-1 text-xs text-[#CFC6B6]">
                  {createAbilities.map((a, i) => (
                    <div key={`ab-${i}`}>Ability: {a}</div>
                  ))}
                  {createEvents.map((ev, i) => (
                    <div key={`ev-${i}`}>Event: {ev}</div>
                  ))}
                  {createRules.map((r, i) => (
                    <div key={`rl-${i}`}>Rule: {r}</div>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Add special ability..."
                  value={newAbility}
                  onChange={(e) => setNewAbility(e.target.value)}
                  className="min-w-0 flex-1 rounded border border-[#322D26] bg-[#11100E] px-2.5 py-1.5 text-xs text-[#ECE4D5]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newAbility.trim()) return;
                    setCreateAbilities((p) => [...p, newAbility.trim()]);
                    setNewAbility('');
                  }}
                  className="rounded border border-[#3B352C] px-3 py-1.5 text-xs text-[#ECE4D5]"
                >
                  Add
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Add important event..."
                  value={newEvent}
                  onChange={(e) => setNewEvent(e.target.value)}
                  className="min-w-0 flex-1 rounded border border-[#322D26] bg-[#11100E] px-2.5 py-1.5 text-xs text-[#ECE4D5]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newEvent.trim()) return;
                    setCreateEvents((p) => [...p, newEvent.trim()]);
                    setNewEvent('');
                  }}
                  className="rounded border border-[#3B352C] px-3 py-1.5 text-xs text-[#ECE4D5]"
                >
                  Add
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Add world or story rule..."
                  value={newRule}
                  onChange={(e) => setNewRule(e.target.value)}
                  className="min-w-0 flex-1 rounded border border-[#322D26] bg-[#11100E] px-2.5 py-1.5 text-xs text-[#ECE4D5]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newRule.trim()) return;
                    setCreateRules((p) => [...p, newRule.trim()]);
                    setNewRule('');
                  }}
                  className="rounded border border-[#3B352C] px-3 py-1.5 text-xs text-[#ECE4D5]"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
