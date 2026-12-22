CREATE TABLE "blobs" (
	"key" text PRIMARY KEY NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "mail_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"local_part" text NOT NULL,
	"domain" text NOT NULL,
	"address" text NOT NULL,
	"transport" text DEFAULT 'internal' NOT NULL,
	"is_primary" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "user_avatars" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"mime_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"birth_date" date NOT NULL,
	"country" text NOT NULL,
	"language" text NOT NULL,
	"phone" text NOT NULL,
	"phone_verified_at" timestamp with time zone,
	"password_hash" text NOT NULL,
	"password_changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"failed_login_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"avatar_version" integer DEFAULT 0 NOT NULL,
	"passcode_hash" text,
	"passcode_set_at" timestamp with time zone,
	"passcode_failed_count" integer DEFAULT 0 NOT NULL,
	"passcode_locked_until" timestamp with time zone,
	"passcode_setup_required" boolean DEFAULT false NOT NULL,
	"auto_lock_minutes" integer DEFAULT 5 NOT NULL,
	"last_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "vibex_activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"type" text NOT NULL,
	"post_id" uuid,
	"conversation_id" uuid,
	"story_id" uuid,
	"comment_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone
);

CREATE TABLE "vibex_avatars" (
	"profile_id" uuid PRIMARY KEY NOT NULL,
	"mime_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "vibex_bookmarks" (
	"post_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vibex_bookmarks_post_id_user_id_pk" PRIMARY KEY("post_id","user_id")
);

CREATE TABLE "vibex_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"text" text NOT NULL,
	"root_id" uuid,
	"reply_to_id" uuid,
	"reply_to_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);

CREATE TABLE "vibex_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text DEFAULT 'direct' NOT NULL,
	"direct_key" text,
	"title" text,
	"avatar_file_id" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
	"pinned_message_id" uuid
);

CREATE TABLE "vibex_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"message_id" uuid,
	"post_id" uuid,
	"position" integer DEFAULT 0 NOT NULL,
	"filename" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"storage_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "vibex_follows" (
	"follower_id" uuid NOT NULL,
	"followee_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vibex_follows_pk" PRIMARY KEY("follower_id","followee_id")
);

CREATE TABLE "vibex_hidden_posts" (
	"user_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vibex_hidden_posts_pk" PRIMARY KEY("user_id","post_id")
);

CREATE TABLE "vibex_likes" (
	"post_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vibex_likes_post_id_user_id_pk" PRIMARY KEY("post_id","user_id")
);

CREATE TABLE "vibex_members" (
	"conversation_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"last_read_at" timestamp with time zone,
	"pinned_position" integer,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"muted" boolean DEFAULT false NOT NULL,
	"cleared_at" timestamp with time zone,
	"hidden" boolean DEFAULT false NOT NULL,
	CONSTRAINT "vibex_members_conversation_id_user_id_pk" PRIMARY KEY("conversation_id","user_id")
);

CREATE TABLE "vibex_message_hides" (
	"message_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vibex_message_hides_pk" PRIMARY KEY("message_id","user_id")
);

CREATE TABLE "vibex_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"sender_id" uuid NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"shared_post_id" uuid,
	"shared_post" boolean DEFAULT false NOT NULL,
	"kind" text DEFAULT 'text' NOT NULL,
	"duration_ms" integer,
	"reply_to_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"notes_card" jsonb,
	"edited_at" timestamp with time zone,
	"forwarded_from_id" uuid,
	"story_id" uuid
);

CREATE TABLE "vibex_pins" (
	"conversation_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"pinned_by" uuid,
	"pinned_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vibex_pins_conversation_id_message_id_pk" PRIMARY KEY("conversation_id","message_id")
);

CREATE TABLE "vibex_post_views" (
	"post_id" uuid NOT NULL,
	"viewer_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vibex_post_views_pk" PRIMARY KEY("post_id","viewer_id")
);

CREATE TABLE "vibex_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"author_id" uuid NOT NULL,
	"kind" text DEFAULT 'post' NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"repost_of_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edited_at" timestamp with time zone,
	"deleted_at" timestamp with time zone
);

CREATE TABLE "vibex_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"activated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"first_name" text,
	"last_name" text,
	"avatar_version" integer DEFAULT 0 NOT NULL,
	"bio" text DEFAULT '' NOT NULL,
	"website" text DEFAULT '' NOT NULL,
	"city" text DEFAULT '' NOT NULL,
	"cover_key" text,
	"cover_mime" text,
	"cover_version" integer DEFAULT 0 NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL
);

CREATE TABLE "vibex_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"reason" text DEFAULT 'other' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "vibex_stories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone
);

CREATE TABLE "vibex_story_views" (
	"story_id" uuid NOT NULL,
	"viewer_id" uuid NOT NULL,
	"viewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reaction" text,
	"reacted_at" timestamp with time zone,
	CONSTRAINT "vibex_story_views_pk" PRIMARY KEY("story_id","viewer_id")
);

ALTER TABLE "blobs" ADD CONSTRAINT "blobs_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "mail_accounts" ADD CONSTRAINT "mail_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "user_avatars" ADD CONSTRAINT "user_avatars_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_activity" ADD CONSTRAINT "vibex_activity_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_activity" ADD CONSTRAINT "vibex_activity_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_activity" ADD CONSTRAINT "vibex_activity_post_id_vibex_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."vibex_posts"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_activity" ADD CONSTRAINT "vibex_activity_conversation_id_vibex_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."vibex_conversations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_activity" ADD CONSTRAINT "vibex_activity_story_id_vibex_stories_id_fk" FOREIGN KEY ("story_id") REFERENCES "public"."vibex_stories"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_avatars" ADD CONSTRAINT "vibex_avatars_profile_id_users_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_bookmarks" ADD CONSTRAINT "vibex_bookmarks_post_id_vibex_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."vibex_posts"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_bookmarks" ADD CONSTRAINT "vibex_bookmarks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_comments" ADD CONSTRAINT "vibex_comments_post_id_vibex_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."vibex_posts"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_comments" ADD CONSTRAINT "vibex_comments_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_comments" ADD CONSTRAINT "vibex_comments_root_id_vibex_comments_id_fk" FOREIGN KEY ("root_id") REFERENCES "public"."vibex_comments"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_comments" ADD CONSTRAINT "vibex_comments_reply_to_id_vibex_comments_id_fk" FOREIGN KEY ("reply_to_id") REFERENCES "public"."vibex_comments"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "vibex_comments" ADD CONSTRAINT "vibex_comments_reply_to_user_id_users_id_fk" FOREIGN KEY ("reply_to_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "vibex_conversations" ADD CONSTRAINT "vibex_conversations_avatar_file_id_vibex_files_id_fk" FOREIGN KEY ("avatar_file_id") REFERENCES "public"."vibex_files"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "vibex_conversations" ADD CONSTRAINT "vibex_conversations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "vibex_conversations" ADD CONSTRAINT "vibex_conversations_pinned_message_id_vibex_messages_id_fk" FOREIGN KEY ("pinned_message_id") REFERENCES "public"."vibex_messages"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "vibex_files" ADD CONSTRAINT "vibex_files_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_files" ADD CONSTRAINT "vibex_files_message_id_vibex_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."vibex_messages"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_files" ADD CONSTRAINT "vibex_files_post_id_vibex_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."vibex_posts"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_follows" ADD CONSTRAINT "vibex_follows_follower_id_users_id_fk" FOREIGN KEY ("follower_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_follows" ADD CONSTRAINT "vibex_follows_followee_id_users_id_fk" FOREIGN KEY ("followee_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_hidden_posts" ADD CONSTRAINT "vibex_hidden_posts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_hidden_posts" ADD CONSTRAINT "vibex_hidden_posts_post_id_vibex_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."vibex_posts"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_likes" ADD CONSTRAINT "vibex_likes_post_id_vibex_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."vibex_posts"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_likes" ADD CONSTRAINT "vibex_likes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_members" ADD CONSTRAINT "vibex_members_conversation_id_vibex_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."vibex_conversations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_members" ADD CONSTRAINT "vibex_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_message_hides" ADD CONSTRAINT "vibex_message_hides_message_id_vibex_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."vibex_messages"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_message_hides" ADD CONSTRAINT "vibex_message_hides_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_messages" ADD CONSTRAINT "vibex_messages_conversation_id_vibex_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."vibex_conversations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_messages" ADD CONSTRAINT "vibex_messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_messages" ADD CONSTRAINT "vibex_messages_shared_post_id_vibex_posts_id_fk" FOREIGN KEY ("shared_post_id") REFERENCES "public"."vibex_posts"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "vibex_messages" ADD CONSTRAINT "vibex_messages_reply_to_id_vibex_messages_id_fk" FOREIGN KEY ("reply_to_id") REFERENCES "public"."vibex_messages"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "vibex_messages" ADD CONSTRAINT "vibex_messages_forwarded_from_id_users_id_fk" FOREIGN KEY ("forwarded_from_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "vibex_messages" ADD CONSTRAINT "vibex_messages_story_id_vibex_stories_id_fk" FOREIGN KEY ("story_id") REFERENCES "public"."vibex_stories"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "vibex_pins" ADD CONSTRAINT "vibex_pins_conversation_id_vibex_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."vibex_conversations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_pins" ADD CONSTRAINT "vibex_pins_message_id_vibex_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."vibex_messages"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_pins" ADD CONSTRAINT "vibex_pins_pinned_by_users_id_fk" FOREIGN KEY ("pinned_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "vibex_post_views" ADD CONSTRAINT "vibex_post_views_post_id_vibex_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."vibex_posts"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_post_views" ADD CONSTRAINT "vibex_post_views_viewer_id_users_id_fk" FOREIGN KEY ("viewer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_posts" ADD CONSTRAINT "vibex_posts_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_posts" ADD CONSTRAINT "vibex_posts_repost_of_id_vibex_posts_id_fk" FOREIGN KEY ("repost_of_id") REFERENCES "public"."vibex_posts"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "vibex_profiles" ADD CONSTRAINT "vibex_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_reports" ADD CONSTRAINT "vibex_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_reports" ADD CONSTRAINT "vibex_reports_post_id_vibex_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."vibex_posts"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_stories" ADD CONSTRAINT "vibex_stories_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_stories" ADD CONSTRAINT "vibex_stories_file_id_vibex_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."vibex_files"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_story_views" ADD CONSTRAINT "vibex_story_views_story_id_vibex_stories_id_fk" FOREIGN KEY ("story_id") REFERENCES "public"."vibex_stories"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "vibex_story_views" ADD CONSTRAINT "vibex_story_views_viewer_id_users_id_fk" FOREIGN KEY ("viewer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
CREATE INDEX "blobs_owner_idx" ON "blobs" USING btree ("owner_user_id","purpose");
CREATE UNIQUE INDEX "mail_accounts_address_uq" ON "mail_accounts" USING btree ("address");
CREATE UNIQUE INDEX "mail_accounts_local_uq" ON "mail_accounts" USING btree ("local_part","domain");
CREATE INDEX "mail_accounts_user_idx" ON "mail_accounts" USING btree ("user_id");
CREATE UNIQUE INDEX "users_phone_uq" ON "users" USING btree ("phone");
CREATE INDEX "vibex_activity_user_idx" ON "vibex_activity" USING btree ("user_id","created_at");
CREATE INDEX "vibex_bookmarks_user_idx" ON "vibex_bookmarks" USING btree ("user_id","created_at");
CREATE INDEX "vibex_comments_post_idx" ON "vibex_comments" USING btree ("post_id","created_at");
CREATE INDEX "vibex_comments_root_idx" ON "vibex_comments" USING btree ("root_id","created_at");
CREATE UNIQUE INDEX "vibex_conversations_direct_uq" ON "vibex_conversations" USING btree ("direct_key");
CREATE INDEX "vibex_files_message_idx" ON "vibex_files" USING btree ("message_id");
CREATE INDEX "vibex_files_post_idx" ON "vibex_files" USING btree ("post_id");
CREATE INDEX "vibex_files_owner_idx" ON "vibex_files" USING btree ("owner_id","created_at");
CREATE INDEX "vibex_follows_followee_idx" ON "vibex_follows" USING btree ("followee_id","created_at");
CREATE INDEX "vibex_likes_user_idx" ON "vibex_likes" USING btree ("user_id","created_at");
CREATE INDEX "vibex_members_user_idx" ON "vibex_members" USING btree ("user_id");
CREATE INDEX "vibex_message_hides_user_idx" ON "vibex_message_hides" USING btree ("user_id");
CREATE INDEX "vibex_messages_conversation_idx" ON "vibex_messages" USING btree ("conversation_id","created_at");
CREATE INDEX "vibex_posts_created_idx" ON "vibex_posts" USING btree ("created_at");
CREATE INDEX "vibex_posts_author_idx" ON "vibex_posts" USING btree ("author_id","created_at");
CREATE INDEX "vibex_posts_repost_of_idx" ON "vibex_posts" USING btree ("repost_of_id");
CREATE UNIQUE INDEX "vibex_posts_one_repost_uq" ON "vibex_posts" USING btree ("author_id","repost_of_id") WHERE kind = 'repost' AND deleted_at IS NULL;
CREATE UNIQUE INDEX "vibex_reports_once_uq" ON "vibex_reports" USING btree ("reporter_id","post_id");
CREATE INDEX "vibex_stories_owner_idx" ON "vibex_stories" USING btree ("owner_id","created_at");
CREATE INDEX "vibex_stories_expires_idx" ON "vibex_stories" USING btree ("expires_at");
CREATE UNIQUE INDEX "vibex_stories_file_uq" ON "vibex_stories" USING btree ("file_id");
CREATE INDEX "vibex_story_views_viewer_idx" ON "vibex_story_views" USING btree ("viewer_id");

CREATE TABLE demo_sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), browser text NOT NULL, profile uuid REFERENCES users(id), expires timestamptz DEFAULT now()+interval '30 days');
