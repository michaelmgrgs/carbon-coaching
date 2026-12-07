CREATE TYPE "public"."block_type" AS ENUM('warmup', 'strength', 'skill', 'conditioning', 'accessory', 'core', 'cooldown');--> statement-breakpoint
CREATE TYPE "public"."delivery" AS ENUM('online', 'onground');--> statement-breakpoint
CREATE TYPE "public"."load_type" AS ENUM('none', 'kg', 'percent_1rm', 'rpe', 'bodyweight');--> statement-breakpoint
CREATE TYPE "public"."program_status" AS ENUM('draft', 'active', 'completed', 'archived');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('coach', 'athlete');--> statement-breakpoint
CREATE TYPE "public"."score_type" AS ENUM('none', 'time', 'rounds_reps', 'reps', 'load', 'distance', 'calories');--> statement-breakpoint
CREATE TABLE "api_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"coach_id" uuid NOT NULL,
	"name" text NOT NULL,
	"prefix" text NOT NULL,
	"key_hash" text NOT NULL,
	"last_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_keys_key_hash_unique" UNIQUE("key_hash")
);
--> statement-breakpoint
CREATE TABLE "athlete_milestones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"athlete_id" uuid NOT NULL,
	"code" text NOT NULL,
	"scope" text DEFAULT '' NOT NULL,
	"unlocked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"seen" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "athlete_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"goal" text,
	"delivery" "delivery" DEFAULT 'online' NOT NULL,
	"bodyweight_kg" numeric,
	"injuries" text,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "block_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"block_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"movement_id" uuid NOT NULL,
	"sets" integer,
	"reps" text,
	"load_type" "load_type" DEFAULT 'none' NOT NULL,
	"load_value" numeric,
	"rest_sec" integer,
	"tempo" text,
	"scale" text,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "block_scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workout_log_id" uuid NOT NULL,
	"block_id" uuid NOT NULL,
	"score" text NOT NULL,
	"scaled" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"category" text,
	"video_url" text,
	"cues" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "movements_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "personal_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"athlete_id" uuid NOT NULL,
	"movement_id" uuid NOT NULL,
	"reps" integer NOT NULL,
	"weight_kg" numeric NOT NULL,
	"is_baseline" boolean DEFAULT false NOT NULL,
	"set_log_id" uuid,
	"achieved_on" date NOT NULL
);
--> statement-breakpoint
CREATE TABLE "programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"athlete_id" uuid NOT NULL,
	"coach_id" uuid NOT NULL,
	"title" text NOT NULL,
	"goal" text,
	"delivery" "delivery" DEFAULT 'online' NOT NULL,
	"start_date" date NOT NULL,
	"weeks" integer DEFAULT 4 NOT NULL,
	"status" "program_status" DEFAULT 'draft' NOT NULL,
	"notes" text,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "set_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workout_log_id" uuid NOT NULL,
	"block_item_id" uuid NOT NULL,
	"set_number" integer NOT NULL,
	"weight_kg" numeric,
	"reps" integer
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" "role" NOT NULL,
	"coach_id" uuid,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "workout_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workout_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"label" text,
	"title" text NOT NULL,
	"type" "block_type" DEFAULT 'strength' NOT NULL,
	"format" text,
	"time_cap_min" integer,
	"score_type" "score_type" DEFAULT 'none' NOT NULL,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "workout_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"athlete_id" uuid NOT NULL,
	"workout_id" uuid NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"trained_on" date NOT NULL,
	"rpe" integer,
	"duration_min" integer,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "workouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_id" uuid NOT NULL,
	"week" integer NOT NULL,
	"day" integer NOT NULL,
	"title" text NOT NULL,
	"notes" text,
	"est_minutes" integer
);
--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_coach_id_users_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_milestones" ADD CONSTRAINT "athlete_milestones_athlete_id_users_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_profiles" ADD CONSTRAINT "athlete_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "block_items" ADD CONSTRAINT "block_items_block_id_workout_blocks_id_fk" FOREIGN KEY ("block_id") REFERENCES "public"."workout_blocks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "block_items" ADD CONSTRAINT "block_items_movement_id_movements_id_fk" FOREIGN KEY ("movement_id") REFERENCES "public"."movements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "block_scores" ADD CONSTRAINT "block_scores_workout_log_id_workout_logs_id_fk" FOREIGN KEY ("workout_log_id") REFERENCES "public"."workout_logs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "block_scores" ADD CONSTRAINT "block_scores_block_id_workout_blocks_id_fk" FOREIGN KEY ("block_id") REFERENCES "public"."workout_blocks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_records" ADD CONSTRAINT "personal_records_athlete_id_users_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_records" ADD CONSTRAINT "personal_records_movement_id_movements_id_fk" FOREIGN KEY ("movement_id") REFERENCES "public"."movements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_records" ADD CONSTRAINT "personal_records_set_log_id_set_logs_id_fk" FOREIGN KEY ("set_log_id") REFERENCES "public"."set_logs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_athlete_id_users_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_coach_id_users_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "set_logs" ADD CONSTRAINT "set_logs_workout_log_id_workout_logs_id_fk" FOREIGN KEY ("workout_log_id") REFERENCES "public"."workout_logs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "set_logs" ADD CONSTRAINT "set_logs_block_item_id_block_items_id_fk" FOREIGN KEY ("block_item_id") REFERENCES "public"."block_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_blocks" ADD CONSTRAINT "workout_blocks_workout_id_workouts_id_fk" FOREIGN KEY ("workout_id") REFERENCES "public"."workouts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_logs" ADD CONSTRAINT "workout_logs_athlete_id_users_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_logs" ADD CONSTRAINT "workout_logs_workout_id_workouts_id_fk" FOREIGN KEY ("workout_id") REFERENCES "public"."workouts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workouts" ADD CONSTRAINT "workouts_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "milestones_unique" ON "athlete_milestones" USING btree ("athlete_id","code","scope");--> statement-breakpoint
CREATE INDEX "items_block_idx" ON "block_items" USING btree ("block_id");--> statement-breakpoint
CREATE UNIQUE INDEX "scores_log_block" ON "block_scores" USING btree ("workout_log_id","block_id");--> statement-breakpoint
CREATE INDEX "prs_athlete_movement" ON "personal_records" USING btree ("athlete_id","movement_id","reps");--> statement-breakpoint
CREATE INDEX "programs_athlete_idx" ON "programs" USING btree ("athlete_id");--> statement-breakpoint
CREATE INDEX "sets_log_idx" ON "set_logs" USING btree ("workout_log_id");--> statement-breakpoint
CREATE INDEX "blocks_workout_idx" ON "workout_blocks" USING btree ("workout_id");--> statement-breakpoint
CREATE UNIQUE INDEX "logs_athlete_workout" ON "workout_logs" USING btree ("athlete_id","workout_id");--> statement-breakpoint
CREATE INDEX "logs_athlete_idx" ON "workout_logs" USING btree ("athlete_id","trained_on");--> statement-breakpoint
CREATE UNIQUE INDEX "workouts_program_week_day" ON "workouts" USING btree ("program_id","week","day");