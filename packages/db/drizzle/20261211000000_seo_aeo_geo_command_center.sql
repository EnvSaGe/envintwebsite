-- SEO, Links, AEO & GEO Command Center — Additive Schema Migration
-- Safe & idempotent: adds nullable / default columns and new tables without modifying existing data.

ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "aeo_summary" text;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "aeo_faqs" jsonb DEFAULT '[]'::jsonb;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "schema_overrides" jsonb;

ALTER TABLE "insights" ADD COLUMN IF NOT EXISTS "aeo_summary" text;
ALTER TABLE "insights" ADD COLUMN IF NOT EXISTS "aeo_faqs" jsonb DEFAULT '[]'::jsonb;
ALTER TABLE "insights" ADD COLUMN IF NOT EXISTS "schema_overrides" jsonb;

ALTER TABLE "impact_case_studies" ADD COLUMN IF NOT EXISTS "aeo_summary" text;
ALTER TABLE "impact_case_studies" ADD COLUMN IF NOT EXISTS "aeo_faqs" jsonb DEFAULT '[]'::jsonb;
ALTER TABLE "impact_case_studies" ADD COLUMN IF NOT EXISTS "schema_overrides" jsonb;

CREATE TABLE IF NOT EXISTS "redirects" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_path" varchar(500) NOT NULL UNIQUE,
  "destination_path" varchar(1000) DEFAULT '' NOT NULL,
  "status_code" integer DEFAULT 301 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "hit_count" integer DEFAULT 0 NOT NULL,
  "last_hit_at" timestamp with time zone,
  "note" varchar(500),
  "created_by_clerk_id" varchar(255),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_redirects_active_source" ON "redirects" ("is_active", "source_path");

CREATE TABLE IF NOT EXISTS "not_found_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "path" varchar(500) NOT NULL UNIQUE,
  "sample_referrer" text,
  "sample_user_agent" varchar(300),
  "is_bot" boolean DEFAULT false NOT NULL,
  "hit_count" integer DEFAULT 1 NOT NULL,
  "status" varchar(20) DEFAULT 'OPEN' NOT NULL,
  "resolved_redirect_id" uuid REFERENCES "redirects"("id") ON DELETE SET NULL,
  "first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_not_found_logs_status_hits" ON "not_found_logs" ("status", "hit_count" DESC);

CREATE TABLE IF NOT EXISTS "audit_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "trigger_type" varchar(30) DEFAULT 'manual' NOT NULL,
  "triggered_by_clerk_id" varchar(255),
  "status" varchar(20) DEFAULT 'COMPLETED' NOT NULL,
  "overall_score" integer NOT NULL,
  "seo_score" integer NOT NULL,
  "links_score" integer NOT NULL,
  "aeo_score" integer NOT NULL,
  "geo_score" integer NOT NULL,
  "technical_score" integer NOT NULL,
  "summary_json" jsonb NOT NULL,
  "report_json" jsonb NOT NULL,
  "duration_ms" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_audit_runs_created_at" ON "audit_runs" ("created_at" DESC);
