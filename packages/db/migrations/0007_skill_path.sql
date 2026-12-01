ALTER TABLE "user_subtopic_progress" ADD COLUMN "learned_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_subtopic_progress" ADD COLUMN "quiz_rounds" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user_subtopic_progress" ADD COLUMN "needs_learning" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user_targets" ADD COLUMN "research_run_id" uuid;--> statement-breakpoint
ALTER TABLE "user_targets" ADD CONSTRAINT "user_targets_research_run_id_research_runs_id_fk" FOREIGN KEY ("research_run_id") REFERENCES "public"."research_runs"("id") ON DELETE set null ON UPDATE no action;