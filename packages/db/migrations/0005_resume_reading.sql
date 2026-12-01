ALTER TABLE "resumes" ADD COLUMN "file_data" text;--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "file_type" text;--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "error" text;--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "confirmed_at" timestamp with time zone;