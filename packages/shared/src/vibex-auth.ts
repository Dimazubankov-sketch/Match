import { z } from "zod";
import { PASSWORD_MAX } from "./validation/password.js";

/**
 * Update 6 · Vibex sign-in of its own. Vibex is a social network inside VOIDEX: a Vibex profile is
 * tied to a VoidOps mailbox and has its own password. Signing in to Vibex, switching Vibex profiles
 * or signing out of one never changes the VOIDEX session, the desktop, mail, files or other apps.
 */

/** At most this many Vibex profiles stay signed in in one browser (one VOIDEX session). */
export const VIBEX_PROFILES_MAX = 4;
/** The web client sends the chosen Vibex sign-in in this header on every /api/vibex request. */
export const VIBEX_SESSION_HEADER = "x-vibex-session";
/** A Vibex mail code: 6 digits, valid this long. */
export const VIBEX_CODE_TTL_MS = 10 * 60_000;

const address = z.string().trim().toLowerCase().min(3).max(254);
const password = z.string().min(1).max(PASSWORD_MAX);
const code = z.string().trim().regex(/^\d{6}$/);
const consentList = z.array(z.object({ key: z.string().max(64), version: z.string().max(64) })).max(20);

/** «Создать профиль» / «У меня уже есть профиль»: a code to this VoidOps mailbox. */
export const VibexCodeStartSchema = z.object({ address });
export const VibexRegisterSchema = z.object({ codeId: z.string().uuid(), code, password, consents: consentList });
export const VibexLoginSchema = z.object({ address, password });
/** «Не помню пароль»: the code, then a new password. */
export const VibexResetVerifySchema = z.object({ codeId: z.string().uuid(), code });
export const VibexResetSchema = z.object({ codeId: z.string().uuid(), proof: z.string().min(16).max(128), password });
export const VibexSessionTargetSchema = z.object({ sessionId: z.string().uuid() });

/** The answer to asking for a code. It is the same for every address, whether or not a code was really sent. */
export interface VibexCodeSentDto {
  codeId: string;
  /** The public form of the address the letter went to. */
  address: string;
  expiresAt: string;
  /** Tests and local development only (never in production). */
  devCode?: string;
}

/** One Vibex profile signed in in this browser. Tokens stay in an httpOnly cookie, never here. */
export interface VibexSignedInDto {
  premium?: boolean
  sessionId: string;
  profileId: string;
  firstName: string;
  lastName: string;
  name: string;
  address: string;
  avatarVersion: number;
  /** Its owner is the VOIDEX account using this browser (the profile of the own mailbox). */
  own: boolean;
  expiresAt: string;
  /** Update 7: required Vibex documents in force that this profile has to accept again. */
  legalPending?: string[];
}

/** One frame of the Vibex stream: an event of one signed-in profile, or the end of its sign-in. */
export type VibexStreamFrame =
  | { session: null; hello: string[] }
  | { session: string; event: import("./dto.js").ServerEvent }
  | { session: string; ended: true };

/** The documents of a sign-up and whether it is open (a sign-up is closed while a document it needs is not released). */
export interface SignUpDocumentsDto {
  open: boolean;
  documents: { key: string; version: string; title: string; required: boolean; preliminary?: boolean }[];
}
