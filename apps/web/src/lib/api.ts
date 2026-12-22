import { ErrorCode, type ApiErrorBody, type SessionResponse } from "@voidex/shared";
import { useSession } from "./session";
import { beginCriticalOperation } from "./critical-ops";
import { reportClientEvent } from "./boot";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | "network",
    message: string,
    readonly fields: Record<string, string> = {},
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const BASE = import.meta.env.VITE_API_BASE ?? "";

/**
 * Time to the response headers. A connection that stalls (the TLS handshake of some mobile paths, a dead
 * radio) must end in an error the app can show, never in a spinner that lasts forever. Uploads (Blob bodies)
 * are exempt: they legitimately take as long as the file does.
 */
const DEFAULT_TIMEOUT_MS = 25_000;

/** True when the server could not be reached or is failing (as opposed to answering "no"). */
export function isUnreachable(err: unknown): boolean {
  if (!(err instanceof ApiError)) return false;
  return err.code === "network" || err.status === 0 || err.status >= 500 || err.status === 429;
}

/**
 * Update 6: Vibex has its own sign-in. These are Vibex session ids (not secrets: the tokens stay in an httpOnly
 * cookie). `active` is the profile this tab shows and goes on every /api/vibex request; `own` is the sign-in of
 * the account's own profile, which the few VOIDEX views that mention Vibex (the notification center, mail
 * suggestions) present to show Vibex data. A VOIDEX session alone never opens Vibex data on the server.
 */
let vibexSessionId: string | null = null;
let ownVibexSessionId: string | null = null;
let onVibexSignInRequired: ((sessionId: string | null) => void) | null = null;
export function setVibexSession(id: string | null) {
  vibexSessionId = id;
}
export function setOwnVibexSession(id: string | null) {
  ownVibexSessionId = id;
}
export function vibexSessionHeader(): Record<string, string> {
  return vibexSessionId ? { "X-Vibex-Session": vibexSessionId } : {};
}
export function setVibexSignInHandler(h: ((sessionId: string | null) => void) | null) {
  onVibexSignInRequired = h;
}
/** Update 7: a new version of documents waits for acceptance (scope voidex / vibex): the screen for it opens. */
let onLegalRequired: ((details: Record<string, unknown>) => void) | null = null;
export function setLegalRequiredHandler(h: ((details: Record<string, unknown>) => void) | null) {
  onLegalRequired = h;
}

/** Which Vibex sign-in a request presents: the shown profile's for Vibex itself, the own profile's for VOIDEX views. */
function vibexHeadersFor(path: string): Record<string, string> {
  if (path.startsWith("/api/vibex/") && !path.startsWith("/api/vibex/auth/")) return vibexSessionHeader();
  if (path.startsWith("/api/notifications") || path.startsWith("/api/mail/contacts")) return ownVibexSessionId ? { "X-Vibex-Session": ownVibexSessionId } : {};
  return {};
}

async function rawRequest(method: string, path: string, body?: unknown, token?: string | null, headers: Record<string, string> = {}, timeoutMs?: number) {
  headers = { ...vibexHeadersFor(path), ...headers };
  const ctrl = typeof AbortController === "undefined" ? null : new AbortController();
  const limit = body instanceof Blob ? 0 : (timeoutMs ?? DEFAULT_TIMEOUT_MS);
  let timedOut = false;
  const timer = ctrl && limit > 0 ? setTimeout(() => { timedOut = true; ctrl.abort(); }, limit) : null;
  const init: RequestInit = {
    signal: ctrl?.signal,
    method,
    credentials: "same-origin",
    headers: {
      // Required on every call: the server's CSRF guard rejects requests without it.
      "X-Voidex-Client": "web",
      ...(body !== undefined && !(body instanceof Blob) ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body),
  };
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, init);
  } catch {
    throw new ApiError(0, "network", timedOut ? "Request timed out" : "Network error", {}, timedOut ? { timeout: true } : {});
  } finally {
    if (timer) clearTimeout(timer);
  }
  return res;
}

async function toError(res: Response): Promise<ApiError> {
  let data: ApiErrorBody | null = null;
  try {
    data = (await res.json()) as ApiErrorBody;
  } catch {
    /* non-JSON */
  }
  const e = data?.error;
  return new ApiError(res.status, e?.code ?? ErrorCode.Internal, e?.message ?? res.statusText, e?.fields, e?.details);
}

// ---------------------------------------------------------------------------
// Token refresh — single flight per tab, serialized across tabs (the refresh
// cookie rotates on every use, so two tabs must not refresh concurrently).

let inflight: Promise<SessionResponse> | null = null;
const REFRESH_TIMEOUT_MS = 15_000;
/**
 * How long to wait for another tab's refresh before refreshing anyway. A tab frozen by iOS in the middle of
 * its refresh keeps the lock for as long as it stays frozen; waiting for it kept this page on "Restoring your
 * space" forever. Going ahead is what browsers without Web Locks always do: the server answers a near-
 * simultaneous refresh with refresh_race and the loop below retries with the newer cookie.
 */
const REFRESH_LOCK_WAIT_MS = 5_000;

async function doRefresh(lock: boolean): Promise<SessionResponse> {
  const run = async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      // { lock: true } on app start: with a passcode set, a new start opens on the lock screen.
      const res = await rawRequest("POST", "/api/auth/refresh", lock ? { lock: true } : {}, null, {}, REFRESH_TIMEOUT_MS);
      if (res.ok) return (await res.json()) as SessionResponse;
      const err = await toError(res);
      if (err.code === ErrorCode.RefreshRace) {
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
        continue;
      }
      throw err;
    }
    throw new ApiError(409, ErrorCode.RefreshRace, "Refresh race");
  };
  if (typeof navigator === "undefined" || !("locks" in navigator)) return run();
  const wait = new AbortController();
  const timer = setTimeout(() => wait.abort(), REFRESH_LOCK_WAIT_MS);
  try {
    // The signal only cancels the WAIT for the lock; once granted, the refresh runs to its end.
    return await navigator.locks.request("vx-refresh", { signal: wait.signal }, () => {
      clearTimeout(timer);
      return run();
    });
  } catch (err) {
    if ((err as { name?: string })?.name !== "AbortError" || err instanceof ApiError) throw err;
    reportClientEvent({ kind: "boot_slow", phase: "refresh-lock", detail: "another tab held the refresh lock" });
    return run();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Renews the session using the refresh cookie. Used on boot (`lock`: the app
 * starts locked when a passcode is set) and on expiry.
 */
export function refreshSession(opts: { lock?: boolean } = {}): Promise<SessionResponse> {
  inflight ??= doRefresh(!!opts.lock)
    .then((s) => {
      // Update 6: another tab switched this browser to another account. Start again as that account
      // rather than mixing it into what this page holds for the previous one.
      const was = useSession.getState().user?.id;
      if (was && was !== s.user.id) {
        window.location.reload();
        return new Promise<SessionResponse>(() => undefined);
      }
      useSession.getState().setSession(s);
      return s;
    })
    .catch((err: ApiError) => {
      if (err.code === ErrorCode.SessionLocked) useSession.getState().lockLocal();
    if (err.code === ErrorCode.LegalReacceptRequired) onLegalRequired?.(err.details);
    // That Vibex profile's sign-in ended (signed out, password restored, expired): Vibex asks for it again.
    if (err.code === ErrorCode.VibexSignInRequired) onVibexSignInRequired?.(typeof err.details?.sessionId === "string" ? err.details.sessionId : null);
      else if (err.code === ErrorCode.SessionExpired || err.code === ErrorCode.SessionRevoked || err.code === ErrorCode.Unauthenticated) {
        const had = useSession.getState().status === "signedIn";
        useSession.getState().signOutLocal(err.code === ErrorCode.SessionRevoked ? "revoked" : had ? "expired" : null);
      }
      throw err;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Returns a valid access token, refreshing shortly before expiry. */
export async function accessToken(): Promise<string | null> {
  const s = useSession.getState();
  if (!s.accessToken) return null;
  if (s.accessTokenExpiresAt - Date.now() < 30_000) {
    try {
      return (await refreshSession()).accessToken;
    } catch {
      return null;
    }
  }
  return s.accessToken;
}

export interface RequestOptions {
  /** Skip auth header (public endpoints). */
  anonymous?: boolean;
  headers?: Record<string, string>;
  /** Don't ask for a code-password confirmation on `step_up_required` (the caller handles it). */
  noStepUp?: boolean;
}

/**
 * Asks the person to confirm with the code-password or Face ID (the step-up
 * sheet registers itself here). Resolves true once confirmed, false if dismissed.
 */
let stepUpHandler: (() => Promise<boolean>) | null = null;
export function setStepUpHandler(h: (() => Promise<boolean>) | null) {
  stepUpHandler = h;
}

const lockedError = () => new ApiError(423, ErrorCode.SessionLocked, "Locked");

export async function request<T>(method: string, path: string, body?: unknown, opts: RequestOptions = {}): Promise<T> {
  // A save/send/upload in flight is a critical operation: an automatic update waits until it is done.
  if (method === "GET" || method === "HEAD") return requestInner<T>(method, path, body, opts);
  const done = beginCriticalOperation();
  try {
    return await requestInner<T>(method, path, body, opts);
  } finally {
    done();
  }
}

async function requestInner<T>(method: string, path: string, body?: unknown, opts: RequestOptions = {}): Promise<T> {
  // A locked session gets nothing from the server: don't even try (the lock screen is up).
  if (!opts.anonymous && useSession.getState().locked) throw lockedError();
  const res = await send(method, path, body, opts);
  if (!res.ok) {
    const err = await toError(res);
    if (err.code === ErrorCode.SessionLocked) useSession.getState().lockLocal();
    // Sensitive change: confirm (code-password / Face ID) and repeat once.
    if (err.code === ErrorCode.StepUpRequired && !opts.noStepUp && stepUpHandler && (await stepUpHandler())) {
      return requestInner<T>(method, path, body, { ...opts, noStepUp: true });
    }
    throw err;
  }
  if (res.status === 204) return undefined as T;
  const type = res.headers.get("content-type") ?? "";
  return (type.includes("application/json") ? await res.json() : await res.blob()) as T;
}

async function send(method: string, path: string, body: unknown, opts: RequestOptions): Promise<Response> {
  const token = opts.anonymous ? null : await accessToken();
  if (!opts.anonymous && !token && useSession.getState().locked) throw lockedError();
  let res = await rawRequest(method, path, body, token, opts.headers);
  if (res.status === 401 && token) {
    const err = await toError(res);
    if (err.code === ErrorCode.SessionRevoked) {
      useSession.getState().signOutLocal("revoked");
      throw err;
    }
    // Access token expired or server restarted with new keys: refresh once and retry.
    const fresh = await refreshSession();
    res = await rawRequest(method, path, body, fresh.accessToken, opts.headers);
  }
  return res;
}

export const api = {
  get: <T>(path: string, opts?: RequestOptions) => request<T>("GET", path, undefined, opts),
  post: <T>(path: string, body: unknown = {}, opts?: RequestOptions) => request<T>("POST", path, body, opts),
  put: <T>(path: string, body: unknown = {}, opts?: RequestOptions) => request<T>("PUT", path, body, opts),
  patch: <T>(path: string, body: unknown = {}, opts?: RequestOptions) => request<T>("PATCH", path, body, opts),
  delete: <T>(path: string, opts?: RequestOptions) => request<T>("DELETE", path, undefined, opts),
};

/**
 * POST without an access token: the lock-screen routes (/api/auth/lock/*)
 * identify the session by its refresh cookie, because a locked session has no
 * access token.
 */
export async function rawPost<T>(path: string, body: unknown = {}): Promise<T> {
  const res = await rawRequest("POST", path, body);
  if (!res.ok) throw await toError(res);
  return (await res.json()) as T;
}

/** GET a file without an access token (the lock-screen wallpaper). */
export async function rawGetBlob(path: string): Promise<Blob> {
  const res = await rawRequest("GET", path);
  if (!res.ok) throw await toError(res);
  return res.blob();
}

export function qs(params: Record<string, string | number | undefined | null>) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") s.set(k, String(v));
  const str = s.toString();
  return str ? `?${str}` : "";
}
