CREATE TABLE "performers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"display_name" text NOT NULL,
	"owner_email" text NOT NULL,
	"user_id" text,
	"bio" text DEFAULT '' NOT NULL,
	"tip_url" text,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"auto_close_hours" integer DEFAULT 8 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "performers_slug_unique" UNIQUE("slug"),
	CONSTRAINT "performers_owner_email_unique" UNIQUE("owner_email"),
	CONSTRAINT "performers_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "performers_owner_email_lowercase" CHECK ("performers"."owner_email" = lower("performers"."owner_email")),
	CONSTRAINT "performers_auto_close_hours_range" CHECK ("performers"."auto_close_hours" between 1 and 48)
);
