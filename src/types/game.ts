export type BookSourceType = 'builtin' | 'searched' | 'uploaded' | 'created';

export type DifficultyRating = 'Gentle' | 'Balanced' | 'Challenging' | 'Perilous';

export type RelationshipType =
  | 'Friendship'
  | 'Trust'
  | 'Respect'
  | 'Rivalry'
  | 'Dislike'
  | 'Neutrality';

export type PreferredApproach =
  | 'Diplomacy'
  | 'Courageous Action'
  | 'Observation & Strategy'
  | 'Resourcefulness'
  | 'Empathy';

export interface BookCharacterSeed {
  id: string;
  name: string;
  role: string;
  personality: string;
  opinions: string;
  goals: string;
  motivations: string;
  initialRelationship: RelationshipType;
  initialAffinity: number;
  initialMemory: string;
  accentColor: string;
}

export interface BookLocationSeed {
  id: string;
  name: string;
  description: string;
  illustrationKey: string;
}

export interface BookDefinition {
  id: string;
  title: string;
  author: string;
  sourceType: BookSourceType;
  coverUrl: string;
  description: string;
  setting: string;
  difficulty: DifficultyRating;
  genre: string;
  themes: string[];
  locations: BookLocationSeed[];
  characters: BookCharacterSeed[];
  organisations?: { name: string; description: string }[];
  keyObjects?: { name: string; description: string }[];
  specialAbilities?: string[];
  importantEvents?: string[];
  storyRules?: string[];
  mainConflict?: string;
  userChapters?: { title: string; content: string }[];
  publicationInfo?: string;
  metadataOnlyNote?: string;
  createdAt: string;
}

export interface PlayerAppearance {
  hair: string;
  eyes: string;
  build: string;
  distinguishingTrait: string;
  cloakColor: string;
}

export interface PlayerCharacter {
  firstName: string;
  appearance: PlayerAppearance;
  clothing: string;
  personality: string;
  strengths: string[];
  weaknesses: string[];
  preferredApproach: PreferredApproach;
  skills: Record<string, number>;
}

export type ItemCategory =
  | 'Item'
  | 'Tool'
  | 'Equipment'
  | 'Quest Object'
  | 'Special Object';

export interface InventoryItem {
  id: string;
  name: string;
  category: ItemCategory;
  description: string;
  useHint: string;
  quantity: number;
}

export interface NPCRelationshipState {
  id: string;
  name: string;
  role: string;
  personality: string;
  opinions: string;
  goals: string;
  motivations: string;
  relationshipType: RelationshipType;
  affinity: number;
  memories: string[];
  lastReaction: string;
  isPresent: boolean;
  accentColor: string;
}

export interface DiceRollRecord {
  skill: string;
  roll: number;
  modifier: number;
  total: number;
  dc: number;
  outcome: 'Critical Success' | 'Success' | 'Partial Success' | 'Failure';
}

export interface StoryEntry {
  id: string;
  type: 'narration' | 'player' | 'dialogue' | 'dice' | 'chapter' | 'system';
  speaker?: string;
  text: string;
  diceRoll?: DiceRollRecord;
  chapterNumber: number;
  timestamp: string;
}

export interface ChapterRecord {
  number: number;
  title: string;
  summary: string;
  keyDecisions: string[];
  completed: boolean;
}

export interface SuggestedAction {
  label: string;
  text: string;
  skillCheck?: {
    skill: string;
    dc: number;
  };
}

export interface AdventureSave {
  id: string;
  adventureName: string;
  bookId: string;
  bookSnapshot: BookDefinition;
  player: PlayerCharacter;
  currentChapter: number;
  chapterTitle: string;
  currentLocation: string;
  sceneIllustrationKey: string;
  chapters: ChapterRecord[];
  entries: StoryEntry[];
  npcs: NPCRelationshipState[];
  inventory: InventoryItem[];
  objectives: string[];
  completedQuests: string[];
  mysteries: string[];
  importantDecisions: string[];
  worldFlags: Record<string, string | number | boolean>;
  suggestedActions: SuggestedAction[];
  isEnded?: boolean;
  endingTitle?: string;
  updatedAt: string;
}

export interface GameSettings {
  narrativeStyle: 'Balanced' | 'Atmospheric' | 'Concise';
  diceSoundEnabled: boolean;
  showDiceDetails: boolean;
  readingTextSize: 'Standard' | 'Large';
}
