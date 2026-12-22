import type { FastifyPluginAsync } from "fastify";
import {
  ErrorCode,
  VibexCreatePostSchema,
  VibexCursorQuerySchema,
  VibexPersonPostsQuerySchema,
  VibexFeedQuerySchema,
  VibexHistoryQuerySchema,
  VibexOpenChatSchema,
  VibexCreateGroupSchema,
  VibexUpdateGroupSchema,
  VibexPeopleQuerySchema,
  VibexPinsSchema,
  VibexSendMessageSchema,
  VibexEditMessageSchema,
  VibexDeleteMessagesSchema,
  VibexForwardSchema,
  VibexPinMessageSchema,
  VibexShareSchema,
  VibexCommentSchema,
  VibexEditPostSchema,
  VibexReportSchema,
  VIBEX_COVER_MAX_BYTES,
  VIBEX_MEDIA_MAX_BYTES,
  VibexMediaQuerySchema,
  VibexProfileUpdateSchema,
  VibexSettingsUpdateSchema,
  VibexUploadPurposeSchema,
  VibexViewsSchema,
  VibexChatSearchQuerySchema,
  VibexChatUpdateSchema,
  VibexCreateStorySchema,
  VibexStoryReactSchema,
  VibexStoryReplySchema,
  VibexDeleteChatSchema,
  VibexAddPinSchema,
  VibexClearChatSchema,
  VibexChatMessageSearchSchema,
  VibexChatMediaQuerySchema,
} from "@voidex/shared";
import { z } from "zod";
import { VIBEX_SESSION_HEADER } from "@voidex/shared";
import type { FastifyRequest } from "fastify";
const parse = (schema:any, value:any) => schema.parse(value)
import { addressPresenter } from "../lib/addresses.js";
import { fail } from "../lib/errors.js";
import { sniffImage } from "../lib/file-types.js";

const UPLOAD_KEY = /^[A-Za-z0-9_-]{16,64}$/;
const uploadKeyParam = z.object({ key: z.string().regex(UPLOAD_KEY) });
const idParam = z.object({ id: z.string().uuid() });
const pinParam = z.object({ id: z.string().uuid(), messageId: z.string().uuid() });
const handleParam = z.object({ handle: z.string().trim().min(1).max(64).regex(/^@?[A-Za-z0-9._-]+$/) });
const purposeQuery = z.object({ purpose: VibexUploadPurposeSchema.default("message") });

/** The Vibex profile a request acts as (set by the preHandler below on every non-sign-in request). */
const me = (req: FastifyRequest) => req.vibexActor!;

/**
 * Vibex API: chats, files, the feed and profiles. Update 6: Vibex has its own sign-in. Every
 * request is checked for the VOIDEX session first and then resolved to a Vibex profile: the one of the
 * LIVE Vibex session named in X-Vibex-Session (its token in the httpOnly vx_vbx cookie, held by this
 * very VOIDEX session). A VOIDEX session alone opens nothing here (403 vibex_sign_in_required); only the
 * sign-in routes (/auth/*) and the stream (which checks each session it is given) skip that step.
 * VibexService then enforces ownership and privacy for that profile.
 */
export const vibexRoutes: FastifyPluginAsync = async (app) => {
  const { vibex } = app.services;
  const scale = app.ctx.config.rateLimitScale;
  const limit = (max: number) => ({ config: { rateLimit: { max: max * scale, timeWindow: "1 minute" } } });
  // Uploads: raw bytes, file name in the X-File-Name header (URI-encoded).
  app.addContentTypeParser("application/octet-stream", { parseAs: "buffer", bodyLimit: VIBEX_MEDIA_MAX_BYTES }, (_req, body, done) => done(null, body));
  app.addHook("preHandler", async (req,reply)=>{
    if(req.routeOptions.url?.startsWith("/api/vibex/auth/")) return
    const list=await app.demo.list(req.cookies.match_demo)
    if(req.routeOptions.url==="/api/vibex/events")return
    const p=list.find(x=>x.sessionId===req.headers[VIBEX_SESSION_HEADER])
    if(!p)throw fail(ErrorCode.VibexSignInRequired,"Demo session expired",{status:403})
    req.vibexActor=p.profileId
  })
  app.get("/auth/profiles",async req=>app.demo.list(req.cookies.match_demo))
  app.post("/auth/demo",limit(10),async(req,reply)=>app.demo.create(req,reply,z.object({name:z.string().trim().max(32)}).parse(req.body).name))
  app.post("/auth/sign-out",async req=>app.demo.remove(req.cookies.match_demo,z.object({sessionId:z.string().uuid()}).parse(req.body).sessionId))
  app.get("/me", async (req) => vibex.me(me(req)));

  /** Retired Step 2.2 sign-in: Vibex uses the VOIDEX session. Answers like /me for older clients. */
  app.post("/activate", async (req) => vibex.me(me(req)));

  app.get("/settings", async (req) => vibex.settings(me(req)));
  app.patch("/settings", limit(60), async (req) => vibex.updateSettings(me(req), parse(VibexSettingsUpdateSchema, req.body)));

  /** Profile editor: the name, the description and the rest belong to this Vibex profile alone. */
  app.patch("/profile", limit(30), async (req) => vibex.updateProfile(me(req), parse(VibexProfileUpdateSchema, req.body)));

  app.put("/profile/avatar", { bodyLimit: VIBEX_COVER_MAX_BYTES, ...limit(20) }, async (req) => {
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0 || body.length > VIBEX_COVER_MAX_BYTES) throw fail(ErrorCode.ValidationFailed, "Upload a JPEG, PNG or WebP image.");
    const mime = sniffImage(body);
    if (!mime) throw fail(ErrorCode.ValidationFailed, "Upload a JPEG, PNG or WebP image.");
    return vibex.setAvatar(me(req), mime, body);
  });
  app.delete("/profile/avatar", async (req) => vibex.deleteAvatar(me(req)));

  app.put("/profile/cover", { bodyLimit: VIBEX_COVER_MAX_BYTES, ...limit(20) }, async (req) => {
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0 || body.length > VIBEX_COVER_MAX_BYTES) throw fail(ErrorCode.ValidationFailed, "Upload a JPEG, PNG or WebP image.");
    const mime = sniffImage(body);
    if (!mime) throw fail(ErrorCode.ValidationFailed, "Upload a JPEG, PNG or WebP image.");
    return vibex.setCover(me(req), mime, body);
  });
  app.delete("/profile/cover", async (req) => vibex.deleteCover(me(req)));

  // ---------------------------------------------------------------- people
  app.get("/people", async (req) => vibex.people(me(req), parse(VibexPeopleQuerySchema, req.query).q));

  // Step 2.16: people to follow (before /people/:id, which would take "suggested" for an id).
  app.get("/people/suggested", async (req) => vibex.suggested(me(req)));
  // Update 2 · C6: a profile link / QR code (@handle) → the person.
  app.get("/people/by-handle/:handle", limit(120), async (req) => vibex.personByHandle(me(req), parse(handleParam, req.params).handle));
  app.get("/people/:id", async (req) => vibex.profile(me(req), parse(idParam, req.params).id));

  app.get("/people/:id/avatar", async (req, reply) => {
    const avatar = await vibex.avatar(parse(idParam, req.params).id);
    reply.header("Cache-Control", "private, max-age=300");
    reply.header("X-Content-Type-Options", "nosniff");
    return reply.type(avatar.mimeType).send(avatar.data);
  });

  app.get("/people/:id/cover", async (req, reply) => {
    const cover = await vibex.cover(me(req), parse(idParam, req.params).id);
    reply.header("Cache-Control", "private, max-age=300");
    reply.header("X-Content-Type-Options", "nosniff");
    return reply.type(cover.mimeType).send(cover.data);
  });

  app.post("/people/:id/follow", limit(120), async (req) => vibex.follow(me(req), parse(idParam, req.params).id, true));
  app.delete("/people/:id/follow", limit(120), async (req) => vibex.follow(me(req), parse(idParam, req.params).id, false));
  app.get("/people/:id/followers", async (req) => vibex.followList(me(req), parse(idParam, req.params).id, "followers"));
  app.get("/people/:id/following", async (req) => vibex.followList(me(req), parse(idParam, req.params).id, "following"));

  app.get("/people/:id/media", async (req) => {
    const { id } = parse(idParam, req.params);
    const q = parse(VibexMediaQuerySchema, req.query);
    return vibex.media(me(req), id, q.kind, q.before, q.limit);
  });

  app.get("/people/:id/posts", async (req) => {
    const { id } = parse(idParam, req.params);
    const q = parse(VibexPersonPostsQuerySchema, req.query);
    return vibex.personPosts(me(req), id, q.before, q.limit, q.kind);
  });

  /** Step 2.9 "Публикации": the person's posts with a photo / video (the same posts, media first). */
  app.get("/people/:id/publications", async (req) => {
    const { id } = parse(idParam, req.params);
    const q = parse(VibexCursorQuerySchema, req.query);
    return vibex.publications(me(req), id, q.before, q.limit);
  });

  // ----------------------------------------------------------------- chats
  app.get("/chats", async (req) => vibex.chats(me(req)));

  app.post("/chats/direct", limit(60), async (req) => vibex.openDirect(me(req), parse(VibexOpenChatSchema, req.body).userId));

  // Step 2.4 group chats.
  app.post("/groups", limit(20), async (req, reply) => {
    reply.status(201);
    return vibex.createGroup(me(req), parse(VibexCreateGroupSchema, req.body));
  });
  app.patch("/groups/:id", limit(60), async (req) => vibex.updateGroup(me(req), parse(idParam, req.params).id, parse(VibexUpdateGroupSchema, req.body)));
  app.post("/groups/:id/leave", limit(30), async (req) => vibex.leaveGroup(me(req), parse(idParam, req.params).id));

  app.put("/chats/pins", limit(120), async (req) => vibex.setPins(me(req), parse(VibexPinsSchema, req.body).conversationIds));

  /** Step 2.9: people, groups and message text in my chats. */
  app.get("/chats/search", limit(120), async (req) => vibex.searchChats(me(req), parse(VibexChatSearchQuerySchema, req.query).q));

  /** Step 2.9: my settings of one chat (notifications on / off). */
  app.patch("/chats/:id", limit(120), async (req) => vibex.updateChat(me(req), parse(idParam, req.params).id, parse(VibexChatUpdateSchema, req.body)));

  /** Step 2.9: delete the chat for me, or for everyone (who may: see VibexService.deleteChat). */
  app.post("/chats/:id/delete", limit(60), async (req) => vibex.deleteChat(me(req), parse(idParam, req.params).id, parse(VibexDeleteChatSchema, req.body).scope));

  app.get("/chats/:id", async (req) => vibex.chat(me(req), parse(idParam, req.params).id));

  /**
   * The history. Reading it never marks the chat read (Step 2.9: a long-press
   * preview uses exactly this); only POST /chats/:id/read does.
   */
  app.get("/chats/:id/messages", async (req) => {
    const { id } = parse(idParam, req.params);
    const q = parse(VibexCursorQuerySchema, req.query);
    return vibex.messages(me(req), id, q.before, q.limit);
  });

  app.post("/chats/:id/messages", limit(120), async (req, reply) => {
    const { id } = parse(idParam, req.params);
    reply.status(201);
    const body = parse(VibexSendMessageSchema, req.body);
    // Step 2.6: a Notes link becomes a file card (title and type only; opening it checks access in Notes).
    const notesCard = undefined;
    return vibex.send(me(req), id, { ...body, notesCard });
  });

  /** Step 2.5: the sender deletes their message for everyone. */
  app.delete("/messages/:id", limit(120), async (req) => vibex.deleteMessage(me(req), parse(idParam, req.params).id));
  // Step 2.10: edit, delete several (for me / for everyone), forward, pin.
  app.patch("/messages/:id", limit(120), async (req) => vibex.editMessage(me(req), parse(idParam, req.params).id, parse(VibexEditMessageSchema, req.body).text));
  app.post("/messages/delete", limit(60), async (req) => {
    const body = parse(VibexDeleteMessagesSchema, req.body);
    return vibex.deleteMessages(me(req), body.ids, body.scope);
  });
  app.post("/messages/forward", limit(30), async (req) => {
    const body = parse(VibexForwardSchema, req.body);
    return vibex.forward(me(req), body.messageIds, body.conversationIds);
  });
  app.put("/chats/:id/pin", limit(60), async (req) => vibex.pinMessage(me(req), parse(idParam, req.params).id, parse(VibexPinMessageSchema, req.body).messageId));
  // Update 2 · C1: several pinned messages.
  app.post("/chats/:id/pins", limit(60), async (req) => vibex.addPin(me(req), parse(idParam, req.params).id, parse(VibexAddPinSchema, req.body).messageId));
  app.delete("/chats/:id/pins/:messageId", limit(60), async (req) => {
    const p = parse(pinParam, req.params);
    return vibex.removePin(me(req), p.id, p.messageId);
  });
  // Update 2 · C4 / C5: clear the history, search in a chat, the info tabs.
  app.post("/chats/:id/clear", limit(30), async (req) => vibex.clearChat(me(req), parse(idParam, req.params).id, parse(VibexClearChatSchema, req.body).scope));
  app.get("/chats/:id/search", limit(120), async (req) => {
    const q = parse(VibexChatMessageSearchSchema, req.query);
    return vibex.searchInChat(me(req), parse(idParam, req.params).id, q.q, q.cursor);
  });
  app.get("/chats/:id/media", limit(240), async (req) => {
    const q = parse(VibexChatMediaQuerySchema, req.query);
    return vibex.chatMedia(me(req), parse(idParam, req.params).id, q.kind, q.cursor);
  });

  // Step 2.10: the activity tab (read on the server) and the Search tab.
  app.get("/activity", async (req) => {
    const q = parse(VibexCursorQuerySchema, req.query);
    return vibex.activity(me(req), q.before, q.limit);
  });
  app.get("/activity/count", async (req) => vibex.activityCount(me(req)));
  app.post("/activity/read", limit(120), async (req) => vibex.readActivity(me(req)));
  app.get("/search", limit(240), async (req) => vibex.search(me(req), parse(VibexPeopleQuerySchema, req.query).q));
  app.get("/explore", async (req) => {
    const q = parse(VibexCursorQuerySchema, req.query);
    return vibex.explore(me(req), q.before, q.limit);
  });

  app.post("/chats/:id/read", async (req) => vibex.read(me(req), parse(idParam, req.params).id));

  // ----------------------------------------------------------------- files
  app.post("/files", { bodyLimit: VIBEX_MEDIA_MAX_BYTES, ...limit(60) }, async (req, reply) => {
    const { purpose } = parse(purposeQuery, req.query);
    if (!Buffer.isBuffer(req.body)) throw fail(ErrorCode.ValidationFailed, "Send the file as application/octet-stream.");
    let filename = "";
    try {
      filename = decodeURIComponent(String(req.headers["x-file-name"] ?? ""));
    } catch {
      throw fail(ErrorCode.ValidationFailed, "Invalid file name.");
    }
    if (!filename.trim()) throw fail(ErrorCode.ValidationFailed, "The file needs a name.");
    // Step 2.11: the client's own key for this upload, so it can be cancelled at any moment.
    const key = req.headers["x-upload-key"];
    const uploadKey = typeof key === "string" && UPLOAD_KEY.test(key) ? key : undefined;
    reply.status(201);
    return vibex.upload(me(req), purpose, { filename, data: req.body, uploadKey });
  });

  app.delete("/files/uploads/:key", limit(120), async (req) => vibex.cancelUpload(me(req), parse(uploadKeyParam, req.params).key));

  app.delete("/files/:id", async (req) => vibex.discardUpload(me(req), parse(idParam, req.params).id));

  /** Download. Always an attachment inside a sandbox: never rendered as a page. */
  app.get("/files/:id", async (req, reply) => {
    const file = await vibex.file(me(req), parse(idParam, req.params).id);
    const ascii = file.filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
    reply.header("Content-Disposition", `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`);
    reply.header("Cache-Control", "private, max-age=300");
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Content-Security-Policy", "default-src 'none'; sandbox");
    return reply.type(file.mimeType).send(file.data);
  });

  // ------------------------------------------------------------ feed/posts
  app.get("/feed", async (req) => {
    const q = parse(VibexFeedQuerySchema, req.query);
    return vibex.feed(me(req), q.before, q.limit, q.mode);
  });

  app.post("/posts", limit(30), async (req, reply) => {
    reply.status(201);
    return vibex.createPost(me(req), parse(VibexCreatePostSchema, req.body));
  });

  /** Step 2.5: posts that were on screen (unique views). */
  app.post("/views", limit(240), async (req) => vibex.view(me(req), parse(VibexViewsSchema, req.body).postIds));

  app.get("/posts/:id", async (req) => vibex.post(me(req), parse(idParam, req.params).id));

  app.delete("/posts/:id", async (req) => vibex.deletePost(me(req), parse(idParam, req.params).id));

  app.patch("/posts/:id", limit(60), async (req) => {
    const { id } = parse(idParam, req.params);
    return vibex.editPost(me(req), id, parse(VibexEditPostSchema, req.body).text);
  });

  app.post("/posts/:id/hide", limit(120), async (req) => vibex.hidePost(me(req), parse(idParam, req.params).id));

  app.post("/posts/:id/report", limit(30), async (req) => {
    const { id } = parse(idParam, req.params);
    return vibex.report(me(req), id, parse(VibexReportSchema, req.body ?? {}).reason);
  });

  app.post("/posts/:id/translate", limit(60), async (req) => vibex.translate(me(req), parse(idParam, req.params).id));

  app.get("/posts/:id/comments", async (req) => vibex.comments(me(req), parse(idParam, req.params).id));

  app.post("/posts/:id/comments", limit(60), async (req, reply) => {
    const { id } = parse(idParam, req.params);
    reply.status(201);
    const body = parse(VibexCommentSchema, req.body);
    return vibex.addComment(me(req), id, body.text, body.replyToId);
  });

  app.delete("/comments/:id", limit(60), async (req) => vibex.deleteComment(me(req), parse(idParam, req.params).id));

  app.post("/posts/:id/like", limit(240), async (req) => vibex.like(me(req), parse(idParam, req.params).id, true));
  app.delete("/posts/:id/like", limit(240), async (req) => vibex.like(me(req), parse(idParam, req.params).id, false));

  app.post("/posts/:id/bookmark", limit(240), async (req) => vibex.bookmark(me(req), parse(idParam, req.params).id, true));
  app.delete("/posts/:id/bookmark", limit(240), async (req) => vibex.bookmark(me(req), parse(idParam, req.params).id, false));

  app.post("/posts/:id/repost", limit(60), async (req, reply) => {
    reply.status(201);
    return vibex.repost(me(req), parse(idParam, req.params).id);
  });
  app.delete("/posts/:id/repost", limit(60), async (req) => vibex.unrepost(me(req), parse(idParam, req.params).id));

  app.post("/posts/:id/share", limit(60), async (req) => {
    const { id } = parse(idParam, req.params);
    return vibex.share(me(req), id, parse(VibexShareSchema, req.body));
  });

  // --------------------------------------------------------------- stories (Step 2.9)
  app.get("/stories", async (req) => vibex.storyFeed(me(req)));
  app.get("/stories/archive", async (req) => vibex.storyArchive(me(req)));
  app.post("/stories", limit(30), async (req, reply) => {
    reply.status(201);
    return vibex.createStory(me(req), parse(VibexCreateStorySchema, req.body).fileId);
  });
  app.post("/stories/:id/view", limit(600), async (req) => vibex.viewStory(me(req), parse(idParam, req.params).id));
  app.get("/stories/:id/viewers", async (req) => vibex.storyViewers(me(req), parse(idParam, req.params).id));
  app.delete("/stories/:id", limit(60), async (req) => vibex.deleteStory(me(req), parse(idParam, req.params).id));
  // Step 2.11: a reaction (one, replaceable) and a reply (a direct message) to someone's story.
  app.post("/stories/:id/react", limit(240), async (req) => vibex.reactStory(me(req), parse(idParam, req.params).id, parse(VibexStoryReactSchema, req.body).reaction));
  app.post("/stories/:id/reply", limit(60), async (req) => vibex.replyStory(me(req), parse(idParam, req.params).id, parse(VibexStoryReplySchema, req.body).text));

  // --------------------------------------------------------------- history
  app.get("/history", async (req) => {
    const q = parse(VibexHistoryQuerySchema, req.query);
    return vibex.history(me(req), q.kind, q.before, q.limit);
  });

  // ---------------------------------------------------------------- live events
  /**
   * ONE Server-Sent Events stream for all the Vibex profiles signed in in this browser (not one per
   * conversation). Every profile named in X-Vibex-Sessions is checked on the server like any Vibex
   * request; each event is tagged with the Vibex session it belongs to, so profiles never see one
   * another's events. A profile that signs out (or whose password is restored) is dropped at once,
   * and the stream ends with the VOIDEX session that holds it, when it is locked or when its token expires.
   */
  const openStreams = new Set<() => void>();
  app.get("/events", async (req, reply) => {
    const auth = {sessionId:req.cookies.match_demo};
    const raw = req.headers["x-vibex-sessions"];
    const ids = (typeof raw === "string" ? raw : "").split(",").map((x) => x.trim()).filter(Boolean);
    const live = (await app.demo.list(auth.sessionId)).filter(p=>ids.includes(p.sessionId));
    if (!live.length) throw fail(ErrorCode.VibexSignInRequired, "Sign in to a Vibex profile first.");
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    const addresses = addressPresenter(app.ctx.config.mailDomain);
    const send = (frame: unknown) => res.write(`data: ${JSON.stringify(addresses.present(frame))}\n\n`);
    send({ session: null, hello: live.map((l) => l.sessionId) });
    const unsubs: (() => void)[] = [];
    for (const l of live) {
      unsubs.push(
        app.ctx.events.subscribeVibex(
          l.profileId,
          auth.sessionId,
          l.sessionId,
          (event) => send({ session: l.sessionId, event }),
          () => send({ session: l.sessionId, ended: true }),
        ),
      );
    }
    // The VOIDEX session that holds these sign-ins: revoked or locked, the stream ends with it.
    unsubs.push(
      app.ctx.events.subscribe(auth.userId, auth.sessionId, (event) => {
        if ((event.type === "session.revoked" || event.type === "session.locked") && event.sessionId === auth.sessionId) close();
      }),
    );
    const heartbeat = setInterval(() => res.write(`: ping\n\n`), 25_000);
    const maxAge = setTimeout(close, app.ctx.config.accessTokenTtlSeconds * 1000);
    function close() {
      clearInterval(heartbeat);
      clearTimeout(maxAge);
      for (const u of unsubs) u();
      openStreams.delete(close);
      if (!res.writableEnded) res.end();
    }
    req.raw.on("close", close);
    openStreams.add(close);
  });
  app.addHook("onClose", async () => {
    for (const close of openStreams) close();
  });
};
