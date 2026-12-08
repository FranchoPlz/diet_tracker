export type AppTab = 'home' | 'diet' | 'training' | 'shopping' | 'settings';

export interface DietPlan {
  name: string;
  intro: string;
  meals: Meal[];
}

export interface Meal {
  type: MealType;
  options: MealOption[];
}

export const MEAL_TYPES = ['DESAYUNO', 'ALMUERZO', 'COMIDA', 'MERIENDA', 'CENA'] as const;
export type MealType = typeof MEAL_TYPES[number];

export interface MealOption {
  name: string;
  description: string | null;
  ingredient_lines: IngredientLine[];
}

export interface IngredientLine {
  items: IngredientItem[];
  is_alternatives: boolean;
  is_combination: boolean;
}

export interface IngredientItem {
  name: string;
  quantity: number | null;
  unit: string | null;
  note: string | null;
  is_combination?: boolean;
  sub_items?: IngredientItem[];
}

export interface ParseResult {
  diets: DietPlan[];
  training?: TrainingPlan;
}

export interface TrainingPlan {
  tips: string[];
  defaultRestSeconds: number | null;
  days: TrainingDay[];
  templateDays?: TrainingDay[];
}

export type TrainingDayType = 'leg' | 'upper' | 'cardio' | 'rest' | 'custom';
export type ExerciseType = 'strength' | 'cardio' | 'warmup' | 'other';

export interface TrainingDay {
  id?: string;
  days: number[];
  title: string;
  activeRest: boolean;
  details: string;
  exercises: ExerciseRow[];
  type?: TrainingDayType;
}

export interface ExerciseRow {
  id?: string;
  exercise: string;
  series: string;
  repetitions: string;
  details: string;
  supersetExercises?: string[];
  type?: ExerciseType;
  duration?: string;
  notes?: string;
  userAdded?: boolean;
}

export interface CardioEntry {
  activity: string;
  duration: string;
  distance: string;
  intensity: string;
  calories: string;
  notes: string;
}

/**
 * Global defaults for a single diet (DIETA 1 or DIETA 2).
 * These apply to ALL days that use this diet unless a per-day exception exists.
 */
export interface DietDefaults {
  /** Which option is selected for each meal type. key: MealType, value: option index */
  mealOptionIndexes: Record<MealType, number>;
  /** Alternative ingredient choices. key: "mealIndex-optionIndex-lineIndex", value: selected item index */
  alternativeChoices: Record<string, number>;
}

export interface WeekConfig {
  days: DaySelection[];
  /** Global defaults per diet name. All days of that diet type share these selections. */
  dietDefaults: Record<string, DietDefaults>;
  /** Per-day exceptions that override the global defaults. key: day index (0-based) */
  dayExceptions: Record<number, DayException>;
}

export interface DaySelection {
  day: number;
  diet: 'DIETA 1' | 'DIETA 2';
}

/**
 * Per-day overrides. Only the fields present here override the global defaults.
 */
interface DayException {
  /** Override meal option indexes for specific meal types */
  mealOptionIndexes?: Partial<Record<MealType, number>>;
  /** Override alternative choices for specific keys */
  alternativeChoices?: Record<string, number>;
}

/** A shopping item as calculated or imported; `normalizeShoppingItem` fills the optional fields. */
export interface ShoppingItem {
  id?: string;
  name: string;
  quantity: number | null;
  unit: string | null;
  count: number;
  category?: ShoppingCategory;
  checked?: boolean;
  custom?: boolean;
}

export type ShoppingListItem = Required<ShoppingItem>;

export type ShoppingCategory = 'Fruta y verdura' | 'Carne y pescado' | 'Lácteos y huevos' | 'Panadería' | 'Despensa' | 'Congelados' | 'Bebidas' | 'Otros';

export interface SavedShoppingList {
  id: string;
  schemaVersion: 1;
  name: string;
  createdAt: string;
  updatedAt: string;
  items: ShoppingListItem[];
}

export interface WeekTracker {
  startedAt: string;
  activeDayIndex: number;
  /** Local date (YYYY-MM-DD) on which automatic tracking last moved to today. */
  autoDayDate?: string;
  weekNumber: number;
  trainingWeights: Record<string, string[]>;
  trainingRepetitions?: Record<string, string[]>;
  exerciseNotes?: Record<string, string>;
  cardioByDay?: Record<string, CardioEntry>;
  stepsByDay?: Record<string, string>;
}

/** A finished week, kept so it can be reviewed or reopened if it was closed by mistake. */
export interface ClosedWeek extends WeekTracker {
  closedAt: string;
  /** Set when this week was set aside to reopen the one before it; it cannot be reopened. */
  undone?: boolean;
}

export interface SavedPlan {
  id: string;
  schemaVersion: 1 | 2 | 3 | 4 | 5;
  configured?: boolean;
  name: string;
  createdAt: string;
  updatedAt: string;
  parsedData: ParseResult;
  weekConfig: WeekConfig;
  weekTracker?: WeekTracker;
  /** Closed weeks, most recent first. */
  weekHistory?: ClosedWeek[];
  shoppingListId?: string;
}
