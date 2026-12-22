import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  bigserial,
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { NotesCardDto, NotesDocKind, NotesRole, Preferences } from "@voidex/shared";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => ts("created_at").notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    birthDate: date("birth_date", { mode: "string" }).notNull(),
    country: text("country").notNull(),
    language: text("language").notNull(),
    phone: text("phone").notNull(), // E.164
    phoneVerifiedAt: ts("phone_verified_at"),
    passwordHash: text("password_hash").notNull(),
    passwordChangedAt: ts("password_changed_at").notNull().defaultNow(),
    status: text("status", { enum: ["active", "locked", "deleted"] }).notNull().default("active"),
    failedLoginCount: integer("failed_login_count").notNull().default(0),
    lockedUntil: ts("locked_until"),
    avatarVersion: integer("avatar_version").notNull().default(0),
    /** Step 2.4: 6-digit code-password (scrypt hash), its lockout counter and window. */
    passcodeHash: text("passcode_hash"),
    passcodeSetAt: ts("passcode_set_at"),
    passcodeFailedCount: integer("passcode_failed_count").notNull().default(0),
    passcodeLockedUntil: ts("passcode_locked_until"),
    /** Registered from Step 2.4 on: the first setup asks for a passcode before the desktop. */
    passcodeSetupRequired: boolean("passcode_setup_required").notNull().default(false),
    /** Auto-lock after this many minutes without activity (0 = only on start / manually). */
    autoLockMinutes: integer("auto_lock_minutes").notNull().default(5),
    /** Update 2 · C3: when the account's last device went offline (presence; shown only as its privacy allows). */
    lastSeenAt: ts("last_seen_at"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_phone_uq").on(t.phone)],
);
export const userAvatars = pgTable("user_avatars", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  mimeType: text("mime_type").notNull(),
  data: bytea("data").notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});
export const mailAccounts = pgTable(
  "mail_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    localPart: text("local_part").notNull(),
    domain: text("domain").notNull(),
    address: text("address").notNull(),
    transport: text("transport", { enum: ["internal"] }).notNull().default("internal"),
    isPrimary: boolean("is_primary").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("mail_accounts_address_uq").on(t.address),
    uniqueIndex("mail_accounts_local_uq").on(t.localPart, t.domain),
    index("mail_accounts_user_idx").on(t.userId),
  ],
);
export const blobs = pgTable(
  "blobs",
  {
    key: text("key").primaryKey(),
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** What the blob is for: "mail" attachment content or the "wallpaper". */
    purpose: text("purpose", { enum: ["mail", "wallpaper", "lock-wallpaper", "vibex", "notes", "user-wallpaper", "forma"] }).notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    data: bytea("data").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("blobs_owner_idx").on(t.ownerUserId, t.purpose)],
);
export const vibexConversations = pgTable(
  "vibex_conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind", { enum: ["direct", "group"] }).notNull().default("direct"),
    /** "<smaller user id>:<larger user id>" — one direct chat per pair. */
    directKey: text("direct_key"),
    /** Step 2.4 groups: name, picture (a Vibex file), who created it. */
    title: text("title"),
    avatarFileId: uuid("avatar_file_id").references((): AnyPgColumn => vibexFiles.id, { onDelete: "set null" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    lastMessageAt: ts("last_message_at").notNull().defaultNow(),
    /** Step 2.10: the message pinned at the top of the chat (for everyone in it). */
    pinnedMessageId: uuid("pinned_message_id").references((): AnyPgColumn => vibexMessages.id, { onDelete: "set null" }),
  },
  (t) => [uniqueIndex("vibex_conversations_direct_uq").on(t.directKey)],
);
export const vibexPins = pgTable(
  "vibex_pins",
  {
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => vibexConversations.id, { onDelete: "cascade" }),
    messageId: uuid("message_id")
      .notNull()
      .references((): AnyPgColumn => vibexMessages.id, { onDelete: "cascade" }),
    pinnedBy: uuid("pinned_by").references(() => users.id, { onDelete: "set null" }),
    pinnedAt: ts("pinned_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.conversationId, t.messageId] })],
);
export const vibexMembers = pgTable(
  "vibex_members",
  {
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => vibexConversations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Everything up to here is read (null: nothing yet). */
    lastReadAt: ts("last_read_at"),
    /** Position among this member's pinned chats; null = not pinned. */
    pinnedPosition: integer("pinned_position"),
    joinedAt: ts("joined_at").notNull().defaultNow(),
    /** Groups: the creator is "owner" (renames, adds and removes people). */
    role: text("role", { enum: ["owner", "member"] }).notNull().default("member"),
    /** Step 2.9: this member turned the chat's notifications off. */
    muted: boolean("muted").notNull().default(false),
    /** Step 2.9 "delete for me": history up to here is gone for this member (the others keep it). */
    clearedAt: ts("cleared_at"),
    /** Step 2.9: removed from this member's list until a new message arrives. */
    hidden: boolean("hidden").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.conversationId, t.userId] }), index("vibex_members_user_idx").on(t.userId)],
);
export const vibexPosts = pgTable(
  "vibex_posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["post", "repost"] }).notNull().default("post"),
    text: text("text").notNull().default(""),
    repostOfId: uuid("repost_of_id").references((): AnyPgColumn => vibexPosts.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    /** Step 2.2: the author edited the text. */
    editedAt: ts("edited_at"),
    deletedAt: ts("deleted_at"),
  },
  (t) => [
    index("vibex_posts_created_idx").on(t.createdAt),
    index("vibex_posts_author_idx").on(t.authorId, t.createdAt),
    index("vibex_posts_repost_of_idx").on(t.repostOfId),
    uniqueIndex("vibex_posts_one_repost_uq").on(t.authorId, t.repostOfId).where(sql`kind = 'repost' AND deleted_at IS NULL`),
  ],
);
export const vibexMessages = pgTable(
  "vibex_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => vibexConversations.id, { onDelete: "cascade" }),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    text: text("text").notNull().default(""),
    /** A post shared into the chat ("Share → send in a message"). */
    sharedPostId: uuid("shared_post_id").references(() => vibexPosts.id, { onDelete: "set null" }),
    sharedPost: boolean("shared_post").notNull().default(false),
    /** Step 2.3: text (with optional files), a voice message or a video circle. */
    kind: text("kind", { enum: ["text", "voice", "circle"] }).notNull().default("text"),
    durationMs: integer("duration_ms"),
    replyToId: uuid("reply_to_id").references((): AnyPgColumn => vibexMessages.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    /** Step 2.5: the sender deleted it; text and files are gone, a placeholder stays (replies keep their target). */
    deletedAt: ts("deleted_at"),
    /** Step 2.6: a Voidex Notes share card (link to a note / presentation / project). */
    notesCard: jsonb("notes_card").$type<NotesCardDto>(),
    /** Step 2.10: the sender changed the text (when). */
    editedAt: ts("edited_at"),
    /** Step 2.10: a forwarded copy: who wrote the original. */
    forwardedFromId: uuid("forwarded_from_id").references(() => users.id, { onDelete: "set null" }),
    /** Step 2.11: a reply to a story (the story it answers; null once the story is gone). */
    storyId: uuid("story_id").references((): AnyPgColumn => vibexStories.id, { onDelete: "set null" }),
  },
  (t) => [index("vibex_messages_conversation_idx").on(t.conversationId, t.createdAt)],
);
export const vibexMessageHides = pgTable(
  "vibex_message_hides",
  {
    messageId: uuid("message_id")
      .notNull()
      .references(() => vibexMessages.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ name: "vibex_message_hides_pk", columns: [t.messageId, t.userId] }), index("vibex_message_hides_user_idx").on(t.userId)],
);
export const vibexFiles = pgTable(
  "vibex_files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Step 2.9: "story" (a story's photo / video) and "postfile" (a Files attachment on a post). */
    purpose: text("purpose", { enum: ["message", "post", "voice", "circle", "group", "story", "postfile"] }).notNull(),
    /** Set when the message / post is sent; until then only the owner sees it. */
    messageId: uuid("message_id").references(() => vibexMessages.id, { onDelete: "cascade" }),
    postId: uuid("post_id").references(() => vibexPosts.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    storageKey: text("storage_key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("vibex_files_message_idx").on(t.messageId),
    index("vibex_files_post_idx").on(t.postId),
    index("vibex_files_owner_idx").on(t.ownerId, t.createdAt),
  ],
);
export const vibexLikes = pgTable(
  "vibex_likes",
  {
    postId: uuid("post_id")
      .notNull()
      .references(() => vibexPosts.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] }), index("vibex_likes_user_idx").on(t.userId, t.createdAt)],
);
export const vibexBookmarks = pgTable(
  "vibex_bookmarks",
  {
    postId: uuid("post_id")
      .notNull()
      .references(() => vibexPosts.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] }), index("vibex_bookmarks_user_idx").on(t.userId, t.createdAt)],
);
export const vibexStories = pgTable(
  "vibex_stories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    fileId: uuid("file_id")
      .notNull()
      .references(() => vibexFiles.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["photo", "video"] }).notNull(),
    createdAt: createdAt(),
    expiresAt: ts("expires_at").notNull(),
    deletedAt: ts("deleted_at"),
  },
  (t) => [index("vibex_stories_owner_idx").on(t.ownerId, t.createdAt), index("vibex_stories_expires_idx").on(t.expiresAt), uniqueIndex("vibex_stories_file_uq").on(t.fileId)],
);
export const vibexStoryViews = pgTable(
  "vibex_story_views",
  {
    storyId: uuid("story_id")
      .notNull()
      .references(() => vibexStories.id, { onDelete: "cascade" }),
    viewerId: uuid("viewer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    viewedAt: ts("viewed_at").notNull().defaultNow(),
    /** Step 2.11: this person's reaction to the story (one, replaceable; null: none). */
    reaction: text("reaction"),
    reactedAt: ts("reacted_at"),
  },
  (t) => [primaryKey({ name: "vibex_story_views_pk", columns: [t.storyId, t.viewerId] }), index("vibex_story_views_viewer_idx").on(t.viewerId)],
);
export const vibexProfiles = pgTable("vibex_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** Step 2.3: created automatically the first time the account uses Vibex (no separate sign-in). */
  activatedAt: ts("activated_at").notNull().defaultNow(),
  /** Update 6: the profile's own name and photo version (edited in Vibex, apart from the VOIDEX account). */
  firstName: text("first_name"),
  lastName: text("last_name"),
  avatarVersion: integer("avatar_version").notNull().default(0),
  bio: text("bio").notNull().default(""),
  website: text("website").notNull().default(""),
  city: text("city").notNull().default(""),
  /** Profile cover (blob key); `coverVersion` changes with every new picture. */
  coverKey: text("cover_key"),
  coverMime: text("cover_mime"),
  coverVersion: integer("cover_version").notNull().default(0),
  /** Privacy / notification / media settings (VibexSettings, defaults filled in by the service). */
  settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
});
export const vibexFollows = pgTable(
  "vibex_follows",
  {
    followerId: uuid("follower_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    followeeId: uuid("followee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ name: "vibex_follows_pk", columns: [t.followerId, t.followeeId] }), index("vibex_follows_followee_idx").on(t.followeeId, t.createdAt)],
);
export const vibexComments = pgTable(
  "vibex_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    postId: uuid("post_id")
      .notNull()
      .references(() => vibexPosts.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    /** Step 2.3 threads: the top-level comment a reply belongs to (null: it is top-level). */
    rootId: uuid("root_id").references((): AnyPgColumn => vibexComments.id, { onDelete: "cascade" }),
    /** The comment (root or reply) this one answers, and its author (for "@name"). */
    replyToId: uuid("reply_to_id").references((): AnyPgColumn => vibexComments.id, { onDelete: "set null" }),
    replyToUserId: uuid("reply_to_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    deletedAt: ts("deleted_at"),
  },
  (t) => [index("vibex_comments_post_idx").on(t.postId, t.createdAt), index("vibex_comments_root_idx").on(t.rootId, t.createdAt)],
);
export const vibexHiddenPosts = pgTable(
  "vibex_hidden_posts",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    postId: uuid("post_id")
      .notNull()
      .references(() => vibexPosts.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ name: "vibex_hidden_posts_pk", columns: [t.userId, t.postId] })],
);
export const vibexReports = pgTable(
  "vibex_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    postId: uuid("post_id")
      .notNull()
      .references(() => vibexPosts.id, { onDelete: "cascade" }),
    reason: text("reason", { enum: ["spam", "abuse", "other"] }).notNull().default("other"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("vibex_reports_once_uq").on(t.reporterId, t.postId)],
);
export const vibexPostViews = pgTable(
  "vibex_post_views",
  {
    postId: uuid("post_id")
      .notNull()
      .references(() => vibexPosts.id, { onDelete: "cascade" }),
    viewerId: uuid("viewer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ name: "vibex_post_views_pk", columns: [t.postId, t.viewerId] })],
);
export const vibexActivity = pgTable(
  "vibex_activity",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type", { enum: ["follow", "like", "repost", "comment", "reply", "group", "post", "story"] }).notNull(),
    postId: uuid("post_id").references(() => vibexPosts.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id").references(() => vibexConversations.id, { onDelete: "cascade" }),
    storyId: uuid("story_id").references(() => vibexStories.id, { onDelete: "cascade" }),
    commentId: uuid("comment_id"),
    createdAt: createdAt(),
    readAt: ts("read_at"),
  },
  (t) => [index("vibex_activity_user_idx").on(t.userId, t.createdAt)],
);
export const vibexAvatars = pgTable("vibex_avatars", {
  profileId: uuid("profile_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  mimeType: text("mime_type").notNull(),
  data: bytea("data").notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});
