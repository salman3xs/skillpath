ALTER TABLE "push_subscriptions" DROP CONSTRAINT "push_subscriptions_endpoint_unique";--> statement-breakpoint
ALTER TABLE "push_subscriptions" DROP COLUMN "endpoint";--> statement-breakpoint
ALTER TABLE "push_subscriptions" DROP COLUMN "keys";