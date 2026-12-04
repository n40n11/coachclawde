export type DayOfWeek = 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';
export type SessionType = 'weights' | 'cardio' | 'active-recovery';
export type Intensity = 'easy' | 'moderate' | 'hard';
export type Rating = 1 | 2 | 3 | 4 | 5;
export type CardioType = 'run' | 'row' | 'bike' | 'swim' | 'other';

export type ProgramGoal = 'get-fit' | 'get-strong' | 'look-great';
export type ProgramExerciseType = 'weights' | 'cardio' | 'mobility';
export type ProgramFacility = 'yoga-mat' | 'weights-at-home' | 'full-gym';
export type CoachingStyle = 'supportive' | 'balanced' | 'intense';
export type PushUpBand = '0' | '1-5' | '6-15' | '16-30' | '30+';
export type ExperienceLevel = 'beginner' | 'returning' | 'intermediate' | 'advanced';

export interface ProgramConfig {
  goals: ProgramGoal[];
  exerciseTypes: ProgramExerciseType[];
  facilities: ProgramFacility[];
  sports: string[];
  coachingStyle: CoachingStyle;
  lengthWeeks?: number;
  startDate?: string;
  daysPerWeek?: number;
  muscleProfile?: MuscleProfilePrefs;
  aiProvider?: AiProvider;
}

export type AiProvider = 'claude' | 'chatgpt';

export type AnatomyModel = 'male' | 'female';
export type RecoverySpeed = 'faster' | 'typical' | 'slower';

export interface MuscleProfilePrefs {
  model?: AnatomyModel;
  recoverySpeed?: RecoverySpeed;
  baselineFrom?: string;
}


export type Pursuit = 'event' | 'fitness' | 'physique' | 'strength' | 'sport' | 'tracker';
export type EventKind = '5k' | '10k' | 'half' | 'marathon' | 'trail' | 'tri' | 'sportive' | 'hyrox' | 'other';
export type HealthFlag = 'injury' | 'condition' | 'pregnancy' | 'cardiac';
export type RunsWith = 'phone' | 'watch' | 'track' | 'treadmill';
export type DeferredId = 'runs-with' | 'coaching-tone' | 'nutrition' | 'focus-areas' | 'long-run-day';
export type InjuryStatus = 'active' | 'improving' | 'worse';

export interface FixedDay {
  day: DayOfWeek;
  kind: 'training' | 'match';
}

export interface RecentResult {
  meters: number;
  seconds: number;
  date?: string;
}

export interface GoalProfile {
  version: 1;
  origin: 'onboarding' | 'legacy';
  pursuit: Pursuit;
  statement: string;
  event?: {
    kind: EventKind;
    name?: string;
    date?: string;
    aim: 'get-round' | 'finish-strong' | 'time';
    targetSeconds?: number;
  };
  physique?: { change: 'lose-fat' | 'build-muscle' | 'recomp'; byDate?: string };
  strength?: {
    kind: 'all-round' | 'lifts' | 'bodyweight' | 'job-or-sport';
    lifts?: { name: string; kg: number; reps: number }[];
  };
  sport?: { name: string; season: 'off' | 'pre' | 'in' | 'none'; fixed: FixedDay[]; wants: string[] };
  tracker?: { source: 'coach' | 'app-or-book' | 'self'; intake: 'convert' | 'log'; involvement: 'silent' | 'light' | 'check-ins' };
  starting: {
    level: ExperienceLevel;
    activity?: 'sitting' | 'light' | '1-2x' | '3x+';
    runKmPerWeek?: [number, number];
    trainingHoursPerWeek?: [number, number];
    lifting?: 'none' | 'on-off' | 'under-1y' | '1y+';
    pushUps?: PushUpBand;
    recentResult?: RecentResult;
  };
  constraints: {
    daysPerWeek: number;
    sessionMinutes: number;
    facilities: ProgramFacility[];
    strengthWork?: boolean;
    runsWith?: RunsWith[];
    longRunDay?: DayOfWeek;
  };
  health: {
    flags: HealthFlag[];
    conservative?: boolean;
    cleared?: boolean;
    injuryStatus?: Record<string, InjuryStatus>;
    pastInjuries?: string[];
  };
  deferred: DeferredId[];
  askedDeferred?: DeferredId[];
  zoneOffsetPct?: number;
  checkInsOff?: boolean;
  migrated?: boolean;
  answers?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  name: string;
  sex: 'male' | 'female' | 'other';
  heightCm: number;
  weightKg: number;
  birthDate?: string;
  programWeek: number;
  injuries: string[];
  goals: string[];
  fitnessBackground: string;
  gymAccess: boolean;
  dietaryNotes: string[];
  program?: ProgramConfig;
  experienceLevel?: ExperienceLevel;
  goal?: GoalProfile;
  onboarded?: boolean;
  pilotParticipantId?: string;
  updatedAt: string;
}

export interface PlannedSet {
  reps: string;
  rpe?: number;
  restSeconds: number;
  suggestedWeightKg?: number;
  durationSeconds?: number;
}

export interface PlannedExercise {
  id: string;
  name: string;
  sets: PlannedSet[];
  coachNotes?: string;
  shoulderSafe?: boolean;
}


export type Effort = 'recovery' | 'easy' | 'steady' | 'marathon' | 'threshold' | 'interval' | 'repetition' | 'sprint';
export type StepRole = 'warmup' | 'work' | 'recover' | 'steady' | 'cooldown';
export type StepEnd =
  | { by: 'time'; seconds: number }
  | { by: 'distance'; meters: number }
  | { by: 'lap' };

export interface WorkoutStep {
  kind: 'step';
  role: StepRole;
  end: StepEnd;
  effort: Effort;
  target?: string;
  recovery?: 'stand' | 'walk' | 'jog';
  cue?: string;
  label?: string;
}

export interface RepeatBlock {
  kind: 'repeat';
  times: number;
  steps: WorkoutItem[];
  everySeconds?: number;
  skipLastRecovery?: boolean;
}

export type WorkoutItem = WorkoutStep | RepeatBlock;

export interface PlannedInterval {
  label: string;
  repeats: number;
  targetPace?: string;
  targetDuration?: string;
  targetDistance?: string;
  restSeconds: number;
  notes?: string;
}

export interface RoutineItem {
  name: string;
  prescription?: string;
  notes?: string;
}

export interface PlannedSession {
  id: string;
  date: string;
  dayOfWeek: DayOfWeek;
  type: SessionType;
  title: string;
  focus: string;
  estimatedMinutes: number;
  intensity: Intensity;
  exercises?: PlannedExercise[];
  intervals?: PlannedInterval[];
  workout?: WorkoutItem[];
  cardioOptions?: CardioType[];
  warmup?: string;
  cooldown?: string;
  warmupExercises?: RoutineItem[];
  cooldownExercises?: RoutineItem[];
}

export interface WeekPlan {
  id: string;
  weekStartDate: string;
  availableDays: DayOfWeek[];
  userNotes: string;
  sessions: PlannedSession[];
  createdAt: string;
  isLastWeek?: boolean;
}

export interface LoggedSet {
  setIndex: number;
  targetReps: string;
  actualReps?: number;
  weightKg?: number;
  plannedWeightKg?: number;
  engineWeightKg?: number;
  actualSeconds?: number;
  completed: boolean;
  skipped: boolean;
  restCompletedAt?: string;
  workSeconds?: number;
  unconfirmed?: boolean;
}

export interface LoggedExercise {
  plannedExerciseId: string;
  name: string;
  sets: LoggedSet[];
  feel?: Rating;
}

export interface LoggedInterval {
  label: string;
  repeatIndex: number;
  targetPace?: string;
  targetDuration?: string;
  actualTime?: string;
  actualDistanceMeters?: number;
  actualSeconds?: number;
  completed: boolean;
  stepPath?: string;
}

export interface LoggedStep {
  path: string;
  role: StepRole;
  startedAt: string;
  seconds: number;
  meters?: number;
  endedBy: 'time' | 'lap' | 'skip';
}

export interface WeekReflection {
  energyLevel: Rating;
  overallNotes: string;
  nextWeekFocus: string;
}

export interface WorkoutCompanions {
  friends: { id: string; name: string }[];
  others: string;
}

export interface LoggedSession {
  id: string;
  plannedSessionId: string;
  weekPlanId: string;
  date: string;
  type: SessionType;
  title: string;
  focus: string;
  startedAt: string;
  completedAt?: string;
  status: 'in-progress' | 'complete' | 'skipped';
  cardioType?: CardioType;
  loggedExercises?: LoggedExercise[];
  loggedIntervals?: LoggedInterval[];
  feelings?: Rating;
  exertion?: Rating;
  painNotes?: string;
  generalNotes?: string;
  companions?: WorkoutCompanions;
  feedPost?: { authorName: string; title: string; durationSeconds: number | null; caption: string; showDetails?: boolean };
  weekReflection?: WeekReflection;
  rpe?: number;
  outcome?: SessionOutcome;
  substitute?: SubstituteActivity;
  loggedSteps?: LoggedStep[];
}

export type SessionOutcome = 'as-planned' | 'modified' | 'substituted';

export interface SubstituteActivity {
  activity: string;
  minutes: number;
  distanceMeters?: number;
  notes?: string;
}

export interface TimerState {
  isActive: boolean;
  endTime: number | null;
  durationSeconds: number;
  label: string;
  sessionId?: string;
  nextExerciseId?: string;
}

export interface SetClock {
  sessionId: string;
  startedAt: number;
}

export interface AppState {
  profile: UserProfile;
  weekPlans: WeekPlan[];
  loggedSessions: LoggedSession[];
  activeSessionId: string | null;
  timer: TimerState;
}
