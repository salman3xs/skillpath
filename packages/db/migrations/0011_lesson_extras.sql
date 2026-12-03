CREATE TABLE "lesson_feedback" (
	"user_id" uuid NOT NULL,
	"content_item_id" uuid NOT NULL,
	"helpful" boolean,
	"report" text,
	"reported_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_feedback_user_id_content_item_id_pk" PRIMARY KEY("user_id","content_item_id")
);
--> statement-breakpoint
ALTER TABLE "content_items" ADD COLUMN "extras" jsonb;--> statement-breakpoint
ALTER TABLE "path_items" ADD COLUMN "tried" boolean;--> statement-breakpoint
ALTER TABLE "path_items" ADD COLUMN "own_words" text;--> statement-breakpoint
ALTER TABLE "path_items" ADD COLUMN "own_words_feedback" text;--> statement-breakpoint
ALTER TABLE "path_items" ADD COLUMN "job_title" text;--> statement-breakpoint
ALTER TABLE "path_items" ADD COLUMN "job_example" text;--> statement-breakpoint
ALTER TABLE "path_items" ADD COLUMN "coach_calls" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "path_items" ADD COLUMN "coached_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "weekly_goal" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "lesson_feedback" ADD CONSTRAINT "lesson_feedback_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_feedback" ADD CONSTRAINT "lesson_feedback_content_item_id_content_items_id_fk" FOREIGN KEY ("content_item_id") REFERENCES "public"."content_items"("id") ON DELETE cascade ON UPDATE no action;