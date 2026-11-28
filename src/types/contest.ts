export type ContestPhase = 
  | 'CONFIGURACION' 
  | 'SORTEO' 
  | 'DEGUSTACION' 
  | 'VOTACION' 
  | 'GALA_TV' 
  | 'PODIO';

export type GalaStep = 'ESPERANDO' | 'REVELANDO_PUNTOS' | 'COMPLETO';

/**
 * How the admin reveals each jury's points during the gala:
 * - CLASICA:   every point one by one (up to the maximum), like before.
 * - DRAMATICA: the low points are delivered in one bulk click, then the top 3 are revealed one by one.
 * - MAXIMA:    the low points are delivered in one bulk click, then only the maximum is revealed.
 * - DIRECTA:   the whole vote of the juror is delivered in a single click.
 */
export type GalaMode = 'CLASICA' | 'DRAMATICA' | 'MAXIMA' | 'DIRECTA';

/** Who is a jury in the gala: every person, or every team with one combined vote. */
export type VoteMode = 'individual' | 'team';

/** Organizer setting. `auto` picks individual when all teams have the same size, team otherwise. */
export type VoteModeSetting = 'auto' | VoteMode;

/** Look of the TV screens: light (cream, the default) or dark (charcoal studio). */
export type TvTheme = 'light' | 'dark';

export type UserRole = 'superadmin' | 'participant' | 'tv';

export interface UserSession {
  role: UserRole;
  contestId: string;
  /** Member id (a person), not the team id. */
  participantId?: string;
  /**
   * Organizer sessions: contests opened by the PIN that was typed. Each contest obeys only its
   * own PIN, so the console never shows a contest whose PIN has not been entered.
   */
  adminContestIds?: string[];
}

/** A tapa cooked by a team of 1 to 3 members. It is the scoring unit. */
export interface Team {
  id: string;
  dishName: string;
  ingredients: string[];
  description: string;
  photoUrl?: string;
  tastingOrder: number; // Order drawn in the raffle (1, 2, 3...)
  tastingTime?: string; // Estimated time (e.g. "14:30")
  /**
   * The ficha belongs to the team, not to a person: any of its members can complete it. These two
   * fields remember who saved it last, so the others know the ficha is already being looked after.
   */
  lastEditedBy?: string;
  lastEditedAt?: string;
}

/** A person: cooks in a team, has a personal PIN and casts one vote. */
export interface Member {
  id: string;
  name: string;
  pin: string; // 4-digit code (e.g. "1001")
  teamId: string;
}

export interface VoteRecord {
  voterId: string; // Member id
  voterName: string;
  scores: Record<string, number>; // teamId -> points (e.g. 9 down to 1)
  submittedAt: string;
}

export interface ScoreboardItem {
  teamId: string;
  name: string; // Team label built from its members ("Marta y Luis")
  dishName: string;
  photoUrl?: string;
  totalPoints: number;
  rank: number;
  previousRank?: number;
  highestPointsBreakdown: number[]; // Sorted descending list of points received, used for tie-breaking
}

export interface GalaState {
  currentVoterIndex: number;
  step: GalaStep;
  revealedTapaIds: string[]; // Teams whose points from the current voter are currently visible
  lastAwardedTapaId?: string; // For visual pulsing animation
  lastAwardedPoints?: number;
  lastBatchIds?: string[]; // Teams revealed in the last bulk ("reparto rápido") click
  /**
   * Reveal history for the current voter: one entry per click, each entry with the team ids
   * revealed in that click. Lets the admin undo a reveal. Optional for legacy documents.
   */
  history?: string[][];
  /**
   * Members whose sealed ballot counts in this gala, frozen when the gala starts. A vote that was
   * queued offline and reaches the cloud later must not add a jury in the middle of the reveal.
   * Missing on legacy documents: then every vote counts.
   */
  voterIds?: string[];
}

export interface ContestState {
  id: string;
  title: string;
  code?: string; // Short human-friendly code, e.g. "TAPA26"
  phase: ContestPhase;
  adminPin: string;
  teams: Team[];
  members: Member[];
  votes: Record<string, VoteRecord>; // memberId -> VoteRecord
  /**
   * When the official serving order was fixed (ISO date). The draw happens well before the
   * contest day so teams can plan and rehearse; missing means the draw is still pending.
   */
  drawDoneAt?: string;
  activeTastingId?: string; // Team id shown in degustación mode
  /** Highest turn served so far in the tasting: phones only show tapas up to this turn. */
  tastingServedUpTo?: number;
  gala: GalaState;
  galaMode?: GalaMode; // Defaults to CLASICA when missing (legacy contests)
  tvTheme?: TvTheme; // Defaults to dark (studio) when missing
  voteMode?: VoteModeSetting; // Defaults to auto when missing
  /** True while the votes in this contest come from the test simulator, not from real ballots. */
  isSimulation?: boolean;
  createdAt?: string;
  updatedAt: string;
}

export interface MultiContestData {
  activeContestId: string;
  contests: Record<string, ContestState>;
}

/** Lightweight contest info stored in `app_meta/registry`, used to list contests before they are loaded. */
export interface RemoteContestSummary {
  id: string;
  title: string;
  code?: string;
  phase?: ContestPhase;
  participantsCount?: number; // Number of people (members)
  updatedAt?: string;
}
