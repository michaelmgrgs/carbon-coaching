import {
  pgTable,
  uuid,
  text,
  integer,
  numeric,
  timestamp,
  date,
  boolean,
  pgEnum,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["coach", "athlete"]);
export const deliveryEnum = pgEnum("delivery", ["online", "onground"]);
export const programStatusEnum = pgEnum("program_status", [
  "draft",
  "active",
  "completed",
  "archived",
]);
export const blockTypeEnum = pgEnum("block_type", [
  "warmup",
  "strength",
  "skill",
  "conditioning",
  "accessory",
  "core",
  "cooldown",
]);
export const scoreTypeEnum = pgEnum("score_type", [
  "none",
  "time",
  "rounds_reps",
  "reps",
  "load",
  "distance",
  "calories",
]);
export const loadTypeEnum = pgEnum("load_type", [
  "none",
  "kg",
  "percent_1rm",
  "rpe",
  "bodyweight",
]);

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// ---------- People ----------

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull(),
  /** For athletes: the coach responsible for them. */
  coachId: uuid("coach_id"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const athleteProfiles = pgTable("athlete_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  goal: text("goal"),
  delivery: deliveryEnum("delivery").notNull().default("online"),
  bodyweightKg: numeric("bodyweight_kg", { mode: "number" }),
  injuries: text("injuries"),
  notes: text("notes"),
});

/** API keys let Claude (or scripts) push programs on a coach's behalf. */
export const apiKeys = pgTable("api_keys", {
  id: uuid("id").primaryKey().defaultRandom(),
  coachId: uuid("coach_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  prefix: text("prefix").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

// ---------- Movement library ----------

export const movements = pgTable("movements", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** Lower-cased name, used to match imports ("back squat" == "Back Squat"). */
  slug: text("slug").notNull().unique(),
  category: text("category"),
  videoUrl: text("video_url"),
  cues: text("cues"),
  createdAt: createdAt(),
});

// ---------- Programs ----------

export const programs = pgTable(
  "programs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    coachId: uuid("coach_id")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    goal: text("goal"),
    delivery: deliveryEnum("delivery").notNull().default("online"),
    startDate: date("start_date").notNull(),
    weeks: integer("weeks").notNull().default(4),
    status: programStatusEnum("status").notNull().default("draft"),
    notes: text("notes"),
    source: text("source").notNull().default("manual"),
    createdAt: createdAt(),
  },
  (t) => [index("programs_athlete_idx").on(t.athleteId)],
);

export const workouts = pgTable(
  "workouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    programId: uuid("program_id")
      .notNull()
      .references(() => programs.id, { onDelete: "cascade" }),
    week: integer("week").notNull(),
    /** 1–7: day of the program week (day 1 = the program's start date weekday). */
    day: integer("day").notNull(),
    title: text("title").notNull(),
    notes: text("notes"),
    estMinutes: integer("est_minutes"),
  },
  (t) => [uniqueIndex("workouts_program_week_day").on(t.programId, t.week, t.day)],
);

export const workoutBlocks = pgTable(
  "workout_blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workoutId: uuid("workout_id")
      .notNull()
      .references(() => workouts.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    label: text("label"),
    title: text("title").notNull(),
    type: blockTypeEnum("type").notNull().default("strength"),
    /** Free text such as "EMOM 12", "AMRAP 15", "5 rounds for time". */
    format: text("format"),
    timeCapMin: integer("time_cap_min"),
    scoreType: scoreTypeEnum("score_type").notNull().default("none"),
    notes: text("notes"),
  },
  (t) => [index("blocks_workout_idx").on(t.workoutId)],
);

export const blockItems = pgTable(
  "block_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    blockId: uuid("block_id")
      .notNull()
      .references(() => workoutBlocks.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    movementId: uuid("movement_id")
      .notNull()
      .references(() => movements.id),
    sets: integer("sets"),
    /** Text so it can hold "5", "8-10", "max", "400m", "20 cal". */
    reps: text("reps"),
    loadType: loadTypeEnum("load_type").notNull().default("none"),
    loadValue: numeric("load_value", { mode: "number" }),
    restSec: integer("rest_sec"),
    tempo: text("tempo"),
    scale: text("scale"),
    notes: text("notes"),
  },
  (t) => [index("items_block_idx").on(t.blockId)],
);

// ---------- Athlete logs ----------

export const workoutLogs = pgTable(
  "workout_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    workoutId: uuid("workout_id")
      .notNull()
      .references(() => workouts.id, { onDelete: "cascade" }),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
    /** Local calendar day the athlete trained (YYYY-MM-DD). */
    trainedOn: date("trained_on").notNull(),
    rpe: integer("rpe"),
    durationMin: integer("duration_min"),
    notes: text("notes"),
  },
  (t) => [
    uniqueIndex("logs_athlete_workout").on(t.athleteId, t.workoutId),
    index("logs_athlete_idx").on(t.athleteId, t.trainedOn),
  ],
);

export const setLogs = pgTable(
  "set_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workoutLogId: uuid("workout_log_id")
      .notNull()
      .references(() => workoutLogs.id, { onDelete: "cascade" }),
    blockItemId: uuid("block_item_id")
      .notNull()
      .references(() => blockItems.id, { onDelete: "cascade" }),
    setNumber: integer("set_number").notNull(),
    weightKg: numeric("weight_kg", { mode: "number" }),
    reps: integer("reps"),
  },
  (t) => [index("sets_log_idx").on(t.workoutLogId)],
);

export const blockScores = pgTable(
  "block_scores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workoutLogId: uuid("workout_log_id")
      .notNull()
      .references(() => workoutLogs.id, { onDelete: "cascade" }),
    blockId: uuid("block_id")
      .notNull()
      .references(() => workoutBlocks.id, { onDelete: "cascade" }),
    score: text("score").notNull(),
    scaled: boolean("scaled").notNull().default(false),
  },
  (t) => [uniqueIndex("scores_log_block").on(t.workoutLogId, t.blockId)],
);

/** Best weight per movement per rep count. History is kept (one row per new best). */
export const personalRecords = pgTable(
  "personal_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    movementId: uuid("movement_id")
      .notNull()
      .references(() => movements.id, { onDelete: "cascade" }),
    reps: integer("reps").notNull(),
    weightKg: numeric("weight_kg", { mode: "number" }).notNull(),
    /** First time this lift was logged: a starting point, not a celebrated PR. */
    isBaseline: boolean("is_baseline").notNull().default(false),
    setLogId: uuid("set_log_id").references(() => setLogs.id, { onDelete: "cascade" }),
    achievedOn: date("achieved_on").notNull(),
  },
  (t) => [index("prs_athlete_movement").on(t.athleteId, t.movementId, t.reps)],
);

export const athleteMilestones = pgTable(
  "athlete_milestones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    /** "" for global badges, a program id for per-program badges. */
    scope: text("scope").notNull().default(""),
    unlockedAt: timestamp("unlocked_at", { withTimezone: true }).notNull().defaultNow(),
    seen: boolean("seen").notNull().default(false),
  },
  (t) => [uniqueIndex("milestones_unique").on(t.athleteId, t.code, t.scope)],
);

/** Comment thread under one block of one athlete's workout: athlete and coach messages, optional form video. */
export const blockComments = pgTable(
  "block_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    blockId: uuid("block_id")
      .notNull()
      .references(() => workoutBlocks.id, { onDelete: "cascade" }),
    /** Denormalised for quick per-workout queries (unread badges). */
    workoutId: uuid("workout_id")
      .notNull()
      .references(() => workouts.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body"),
    /** Object key in the form-video bucket. */
    videoKey: text("video_key"),
    /** The video was deleted by the 30-day cleanup. */
    videoExpired: boolean("video_expired").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Set when the other side (coach or athlete) has opened the session. */
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (t) => [index("comments_block_idx").on(t.blockId), index("comments_workout_idx").on(t.workoutId)],
);

export type User = typeof users.$inferSelect;
export type BlockComment = typeof blockComments.$inferSelect;
export type Program = typeof programs.$inferSelect;
export type Workout = typeof workouts.$inferSelect;
export type WorkoutBlock = typeof workoutBlocks.$inferSelect;
export type BlockItem = typeof blockItems.$inferSelect;
export type Movement = typeof movements.$inferSelect;
