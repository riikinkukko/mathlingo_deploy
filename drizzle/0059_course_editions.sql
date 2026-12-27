ALTER TABLE "problems" ADD COLUMN IF NOT EXISTS "course" jsonb;
--> statement-breakpoint
ALTER TABLE "problems" ADD COLUMN IF NOT EXISTS "previous_course" jsonb;
--> statement-breakpoint
ALTER TABLE "attempts" ADD COLUMN IF NOT EXISTS "course_revision" text;
