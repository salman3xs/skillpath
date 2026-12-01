ALTER TABLE "jd_raw" ADD COLUMN "skills_extracted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "jd_skills" ADD COLUMN "level" "skill_level";--> statement-breakpoint
ALTER TABLE "research_runs" ADD COLUMN "stage" text;--> statement-breakpoint
ALTER TABLE "research_runs" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "role_skills" ADD COLUMN "reason" text;