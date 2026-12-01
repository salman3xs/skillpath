CREATE TYPE "public"."content_status" AS ENUM('draft', 'live', 'retired');--> statement-breakpoint
CREATE TYPE "public"."evidence_kind" AS ENUM('jd', 'model');--> statement-breakpoint
CREATE TYPE "public"."path_item_kind" AS ENUM('new', 'review');--> statement-breakpoint
CREATE TYPE "public"."path_item_status" AS ENUM('planned', 'served', 'completed', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."path_skill_origin" AS ENUM('recommended', 'user');--> statement-breakpoint
CREATE TYPE "public"."path_skill_status" AS ENUM('queued', 'learning', 'done', 'known', 'removed');--> statement-breakpoint
CREATE TYPE "public"."research_status" AS ENUM('queued', 'running', 'done', 'failed');--> statement-breakpoint
CREATE TYPE "public"."resume_status" AS ENUM('pending', 'parsed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."role_status" AS ENUM('researching', 'active', 'failed', 'merged', 'hidden');--> statement-breakpoint
CREATE TYPE "public"."session_event_kind" AS ENUM('view', 'like', 'dislike', 'skip', 'answer');--> statement-breakpoint
CREATE TYPE "public"."skill_level" AS ENUM('beginner', 'intermediate', 'advanced');--> statement-breakpoint
CREATE TYPE "public"."skill_status" AS ENUM('stub', 'researching', 'active', 'failed', 'merged', 'hidden');--> statement-breakpoint
CREATE TYPE "public"."subtopic_status" AS ENUM('active', 'retired');--> statement-breakpoint
CREATE TYPE "public"."user_plan" AS ENUM('free', 'pro');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('user', 'admin');--> statement-breakpoint
CREATE TYPE "public"."user_skill_source" AS ENUM('resume', 'quiz', 'self');--> statement-breakpoint
CREATE TYPE "public"."volatility" AS ENUM('stable', 'moderate', 'fast');--> statement-breakpoint
CREATE TABLE "accounts" (
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"provider" text NOT NULL,
	"provider_account_id" text NOT NULL,
	"refresh_token" text,
	"access_token" text,
	"expires_at" integer,
	"token_type" text,
	"scope" text,
	"id_token" text,
	"session_state" text,
	CONSTRAINT "accounts_provider_provider_account_id_pk" PRIMARY KEY("provider","provider_account_id")
);
--> statement-breakpoint
CREATE TABLE "content_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subtopic_id" uuid NOT NULL,
	"level" "skill_level" NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"takeaway" text NOT NULL,
	"sources" jsonb,
	"variant_no" integer NOT NULL,
	"generated_by" text NOT NULL,
	"prompt_version" text NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"status" "content_status" DEFAULT 'draft' NOT NULL,
	"quality_score" real DEFAULT 0.5 NOT NULL,
	"view_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "content_items_subtopic_id_level_variant_no_unique" UNIQUE("subtopic_id","level","variant_no")
);
--> statement-breakpoint
CREATE TABLE "jd_raw" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_source_id" uuid,
	"source" text NOT NULL,
	"external_id" text,
	"title" text NOT NULL,
	"title_embedding" vector(1536),
	"company" text,
	"location" text,
	"country" text,
	"text" text NOT NULL,
	"url" text,
	"posted_at" timestamp with time zone,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"hash" text NOT NULL,
	CONSTRAINT "jd_raw_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
CREATE TABLE "jd_skills" (
	"jd_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"required" boolean NOT NULL,
	"raw_term" text NOT NULL,
	"confidence" real,
	CONSTRAINT "jd_skills_jd_id_skill_id_pk" PRIMARY KEY("jd_id","skill_id")
);
--> statement-breakpoint
CREATE TABLE "job_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adapter" text NOT NULL,
	"company_slug" text NOT NULL,
	"company_name" text NOT NULL,
	"country" text,
	"active" boolean DEFAULT true NOT NULL,
	"last_crawled_at" timestamp with time zone,
	"failure_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "job_sources_adapter_company_slug_unique" UNIQUE("adapter","company_slug")
);
--> statement-breakpoint
CREATE TABLE "learning_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"date" date NOT NULL,
	"slot" smallint NOT NULL,
	"path_item_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"content_item_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"question_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"notified_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	CONSTRAINT "learning_sessions_user_id_date_slot_unique" UNIQUE("user_id","date","slot"),
	CONSTRAINT "learning_sessions_slot" CHECK ("learning_sessions"."slot" in (1, 2))
);
--> statement-breakpoint
CREATE TABLE "path_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_id" uuid NOT NULL,
	"prompted_at" timestamp with time zone,
	"checked_at" timestamp with time zone,
	"research_run_id" uuid,
	"changes" jsonb,
	"decisions" jsonb
);
--> statement-breakpoint
CREATE TABLE "path_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"target_id" uuid NOT NULL,
	"subtopic_id" uuid NOT NULL,
	"level" "skill_level" NOT NULL,
	"kind" "path_item_kind" DEFAULT 'new' NOT NULL,
	"planned_date" date NOT NULL,
	"reason" text,
	"status" "path_item_status" DEFAULT 'planned' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"endpoint" text NOT NULL,
	"keys" jsonb NOT NULL,
	"failure_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "push_subscriptions_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
CREATE TABLE "quiz_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subtopic_id" uuid NOT NULL,
	"level" "skill_level" NOT NULL,
	"question" text NOT NULL,
	"options" jsonb NOT NULL,
	"correct_index" integer NOT NULL,
	"explanation" text NOT NULL,
	"prompt_version" text NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"status" "content_status" DEFAULT 'draft' NOT NULL,
	"times_answered" integer DEFAULT 0 NOT NULL,
	"times_correct" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "quiz_questions_correct_index" CHECK ("quiz_questions"."correct_index" between 0 and 3)
);
--> statement-breakpoint
CREATE TABLE "research_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"skill_id" uuid,
	"role_id" uuid,
	"status" "research_status" DEFAULT 'queued' NOT NULL,
	"query" text NOT NULL,
	"country" text NOT NULL,
	"jds_found" integer DEFAULT 0 NOT NULL,
	"jds_relevant" integer DEFAULT 0 NOT NULL,
	"error" text,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	CONSTRAINT "research_runs_one_target" CHECK (num_nonnulls("research_runs"."skill_id", "research_runs"."role_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "resumes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"file_path" text,
	"raw_text" text,
	"keep_text_consent" boolean DEFAULT false NOT NULL,
	"parsed_json" jsonb,
	"status" "resume_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "role_skill_snapshots" (
	"research_run_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"weight" real NOT NULL,
	"required_level" "skill_level" NOT NULL,
	CONSTRAINT "role_skill_snapshots_research_run_id_skill_id_pk" PRIMARY KEY("research_run_id","skill_id")
);
--> statement-breakpoint
CREATE TABLE "role_skills" (
	"role_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"required_level" "skill_level" NOT NULL,
	"weight" real NOT NULL,
	"position" integer NOT NULL,
	"jd_count" integer DEFAULT 0 NOT NULL,
	"evidence" "evidence_kind" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "role_skills_role_id_skill_id_pk" PRIMARY KEY("role_id","skill_id")
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"embedding" vector(1536),
	"status" "role_status" DEFAULT 'researching' NOT NULL,
	"merged_into" uuid,
	"last_researched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roles_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "session_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"content_item_id" uuid,
	"quiz_question_id" uuid,
	"event" "session_event_kind" NOT NULL,
	"payload" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"session_token" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"category" text,
	"volatility" "volatility" DEFAULT 'moderate' NOT NULL,
	"aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"embedding" vector(1536),
	"status" "skill_status" DEFAULT 'stub' NOT NULL,
	"merged_into" uuid,
	"created_by" uuid,
	"research_version" integer DEFAULT 0 NOT NULL,
	"last_researched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "skills_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "subtopic_evidence" (
	"subtopic_id" uuid NOT NULL,
	"jd_id" uuid NOT NULL,
	"snippet" text,
	CONSTRAINT "subtopic_evidence_subtopic_id_jd_id_pk" PRIMARY KEY("subtopic_id","jd_id")
);
--> statement-breakpoint
CREATE TABLE "subtopics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"skill_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"level" "skill_level" NOT NULL,
	"order_index" integer NOT NULL,
	"prerequisites" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"demand_share" real DEFAULT 0 NOT NULL,
	"evidence" "evidence_kind" NOT NULL,
	"ttl_days" integer,
	"status" "subtopic_status" DEFAULT 'active' NOT NULL,
	"missed_refreshes" integer DEFAULT 0 NOT NULL,
	"embedding" vector(1536),
	CONSTRAINT "subtopics_skill_id_slug_unique" UNIQUE("skill_id","slug")
);
--> statement-breakpoint
CREATE TABLE "user_path_skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"origin" "path_skill_origin" NOT NULL,
	"status" "path_skill_status" DEFAULT 'queued' NOT NULL,
	CONSTRAINT "user_path_skills_target_id_skill_id_unique" UNIQUE("target_id","skill_id")
);
--> statement-breakpoint
CREATE TABLE "user_skills" (
	"user_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"level" "skill_level" NOT NULL,
	"source" "user_skill_source" NOT NULL,
	"confidence" real,
	CONSTRAINT "user_skills_user_id_skill_id_pk" PRIMARY KEY("user_id","skill_id")
);
--> statement-breakpoint
CREATE TABLE "user_subtopic_progress" (
	"user_id" uuid NOT NULL,
	"subtopic_id" uuid NOT NULL,
	"mastery" real DEFAULT 0 NOT NULL,
	"times_seen" integer DEFAULT 0 NOT NULL,
	"review_stage" integer DEFAULT 0 NOT NULL,
	"last_seen_at" timestamp with time zone,
	"next_review_at" timestamp with time zone,
	CONSTRAINT "user_subtopic_progress_user_id_subtopic_id_pk" PRIMARY KEY("user_id","subtopic_id"),
	CONSTRAINT "user_subtopic_progress_mastery" CHECK ("user_subtopic_progress"."mastery" between 0 and 1)
);
--> statement-breakpoint
CREATE TABLE "user_targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"confirmed_at" timestamp with time zone,
	"next_check_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_targets_user_id_role_id_unique" UNIQUE("user_id","role_id")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"email_verified" timestamp with time zone,
	"name" text,
	"image" text,
	"timezone" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"country" text DEFAULT 'IN' NOT NULL,
	"role" "user_role" DEFAULT 'user' NOT NULL,
	"plan" "user_plan" DEFAULT 'free' NOT NULL,
	"notify_times" time[] DEFAULT '{09:00,20:00}'::time[] NOT NULL,
	"daily_minutes" integer DEFAULT 5 NOT NULL,
	"notify_paused_at" timestamp with time zone,
	"ignored_streak" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification_tokens" (
	"identifier" text NOT NULL,
	"token" text NOT NULL,
	"expires" timestamp with time zone NOT NULL,
	CONSTRAINT "verification_tokens_identifier_token_pk" PRIMARY KEY("identifier","token")
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_items" ADD CONSTRAINT "content_items_subtopic_id_subtopics_id_fk" FOREIGN KEY ("subtopic_id") REFERENCES "public"."subtopics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jd_raw" ADD CONSTRAINT "jd_raw_job_source_id_job_sources_id_fk" FOREIGN KEY ("job_source_id") REFERENCES "public"."job_sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jd_skills" ADD CONSTRAINT "jd_skills_jd_id_jd_raw_id_fk" FOREIGN KEY ("jd_id") REFERENCES "public"."jd_raw"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jd_skills" ADD CONSTRAINT "jd_skills_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_sessions" ADD CONSTRAINT "learning_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "path_checks" ADD CONSTRAINT "path_checks_target_id_user_targets_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."user_targets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "path_checks" ADD CONSTRAINT "path_checks_research_run_id_research_runs_id_fk" FOREIGN KEY ("research_run_id") REFERENCES "public"."research_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "path_items" ADD CONSTRAINT "path_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "path_items" ADD CONSTRAINT "path_items_target_id_user_targets_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."user_targets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "path_items" ADD CONSTRAINT "path_items_subtopic_id_subtopics_id_fk" FOREIGN KEY ("subtopic_id") REFERENCES "public"."subtopics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_questions" ADD CONSTRAINT "quiz_questions_subtopic_id_subtopics_id_fk" FOREIGN KEY ("subtopic_id") REFERENCES "public"."subtopics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_runs" ADD CONSTRAINT "research_runs_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_runs" ADD CONSTRAINT "research_runs_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resumes" ADD CONSTRAINT "resumes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_skill_snapshots" ADD CONSTRAINT "role_skill_snapshots_research_run_id_research_runs_id_fk" FOREIGN KEY ("research_run_id") REFERENCES "public"."research_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_skill_snapshots" ADD CONSTRAINT "role_skill_snapshots_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_skill_snapshots" ADD CONSTRAINT "role_skill_snapshots_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_skills" ADD CONSTRAINT "role_skills_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_skills" ADD CONSTRAINT "role_skills_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roles" ADD CONSTRAINT "roles_merged_into_roles_id_fk" FOREIGN KEY ("merged_into") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_events" ADD CONSTRAINT "session_events_session_id_learning_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."learning_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_events" ADD CONSTRAINT "session_events_content_item_id_content_items_id_fk" FOREIGN KEY ("content_item_id") REFERENCES "public"."content_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_events" ADD CONSTRAINT "session_events_quiz_question_id_quiz_questions_id_fk" FOREIGN KEY ("quiz_question_id") REFERENCES "public"."quiz_questions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_merged_into_skills_id_fk" FOREIGN KEY ("merged_into") REFERENCES "public"."skills"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subtopic_evidence" ADD CONSTRAINT "subtopic_evidence_subtopic_id_subtopics_id_fk" FOREIGN KEY ("subtopic_id") REFERENCES "public"."subtopics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subtopic_evidence" ADD CONSTRAINT "subtopic_evidence_jd_id_jd_raw_id_fk" FOREIGN KEY ("jd_id") REFERENCES "public"."jd_raw"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subtopics" ADD CONSTRAINT "subtopics_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_path_skills" ADD CONSTRAINT "user_path_skills_target_id_user_targets_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."user_targets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_path_skills" ADD CONSTRAINT "user_path_skills_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_skills" ADD CONSTRAINT "user_skills_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_skills" ADD CONSTRAINT "user_skills_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_subtopic_progress" ADD CONSTRAINT "user_subtopic_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_subtopic_progress" ADD CONSTRAINT "user_subtopic_progress_subtopic_id_subtopics_id_fk" FOREIGN KEY ("subtopic_id") REFERENCES "public"."subtopics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_targets" ADD CONSTRAINT "user_targets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_targets" ADD CONSTRAINT "user_targets_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "jd_raw_country_posted_at_index" ON "jd_raw" USING btree ("country","posted_at");--> statement-breakpoint
CREATE INDEX "jd_skills_skill_id_index" ON "jd_skills" USING btree ("skill_id");--> statement-breakpoint
CREATE INDEX "path_items_user_id_planned_date_index" ON "path_items" USING btree ("user_id","planned_date");--> statement-breakpoint
CREATE INDEX "path_items_status_planned_date_index" ON "path_items" USING btree ("status","planned_date");--> statement-breakpoint
CREATE INDEX "quiz_questions_subtopic_id_level_status_index" ON "quiz_questions" USING btree ("subtopic_id","level","status");--> statement-breakpoint
CREATE INDEX "session_events_session_id_index" ON "session_events" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "user_targets_next_check_at_index" ON "user_targets" USING btree ("next_check_at");