CREATE TABLE "mistake_dismissals" (
  "student_id" text NOT NULL,
  "problem_id" text NOT NULL,
  "revision" text NOT NULL,
  CONSTRAINT "mistake_dismissals_student_id_problem_id_pk" PRIMARY KEY("student_id","problem_id")
);
--> statement-breakpoint
ALTER TABLE "mistake_dismissals" ADD CONSTRAINT "mistake_dismissals_student_id_users_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "mistake_dismissals" ADD CONSTRAINT "mistake_dismissals_problem_id_problems_id_fk" FOREIGN KEY ("problem_id") REFERENCES "public"."problems"("id") ON DELETE cascade ON UPDATE no action;
