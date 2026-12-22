export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

/**
 * Update 8 · password rules (VOIDEX and Vibex): long and memorable beats short and complex.
 *
 * A password is accepted when it is 10–128 characters long (counted as characters, not bytes: any language and
 * emoji work, spaces too, so pass-phrases are welcome), is not a known weak password or an obvious shape of one,
 * and does not contain the person's name, username or phone. There is NO rule about capitals, digits or symbols,
 * and no subjective strength score decides anything. Each refusal has its own reason, shown as is.
 * Leaked-password lists online (k-anonymity services) are not queried: that would send data to a third party
 * abroad; the list below is local.
 */

/** The most used passwords and roots (lower case). A password that is one of them, or one plus digits/symbols, is refused. */
const COMMON_ROOTS = new Set([
  "password", "passw0rd", "p@ssword", "pass", "qwerty", "qwertyuiop", "qwertyui", "asdfgh", "asdfghjkl", "zxcvbnm",
  "iloveyou", "admin", "administrator", "welcome", "letmein", "monkey", "dragon", "master", "sunshine", "princess",
  "football", "baseball", "superman", "batman", "starwars", "shadow", "michael", "trustno1", "hello", "freedom",
  "whatever", "qazwsx", "zaq1xsw2", "1qaz2wsx", "1q2w3e4r", "1q2w3e4r5t", "1q2w3e", "q1w2e3r4", "abc", "abcdef",
  "voidex", "vibex", "voidops", "secret", "login", "user", "test", "guest", "default", "changeme", "root",
  // Russian and its Latin-keyboard twins
  "пароль", "йцукен", "йцукенгшщз", "фывапролд", "ячсмить", "любовь", "солнышко", "привет", "наташа", "машенька",
  "gfhjkm", "ytrewq", "ghbdtn", "kjdt", "parol", "lubov", "privet",
]);

/** Whole-password matches (digits and keyboard runs that are not covered by the roots above). */
const COMMON_EXACT = new Set([
  "1234567890", "0987654321", "123456789", "1234567899", "1122334455", "1111111111", "0000000000", "1212121212",
  "123123123123", "123321123321", "6969696969", "2000200020", "147258369", "159753159753", "741852963",
  "qwerty123456", "1234qwer", "asdf1234", "zxcv1234", "qwer1234",
]);

const KEYBOARD_ROWS = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm", "йцукенгшщзхъ", "фывапролджэ", "ячсмитьбю", "abcdefghijklmnopqrstuvwxyz", "абвгдеёжзийклмнопрстуфхцчшщъыьэюя", "абвгдежзийклмнопрстуфхцчшщъыьэюя"];

export type PasswordProblem = "too_short" | "too_long" | "common" | "sequence" | "repeated" | "personal";

export interface PasswordCheck {
  /** 10–128 characters. */
  length: boolean;
  /** Not a known weak password, a keyboard/alphabet run or one character repeated. */
  notCommon: boolean;
  /** Does not contain the name, username or phone. */
  notPersonal: boolean;
}

export interface PasswordContext {
  username?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
}

/** Characters as people count them (code points of the NFC form), not UTF-16 units. */
export const passwordLength = (password: string) => [...password.normalize("NFC")].length;

function isRun(s: string) {
  if (s.length < 6) return false;
  for (const row of KEYBOARD_ROWS) {
    if (row.includes(s) || [...row].reverse().join("").includes(s)) return true;
  }
  return false;
}

/** The first reason this password is refused, or null when it is fine. */
export function passwordProblem(password: string, ctx: PasswordContext = {}): PasswordProblem | null {
  const len = passwordLength(password);
  if (len < PASSWORD_MIN) return "too_short";
  if (len > PASSWORD_MAX) return "too_long";
  const lower = password.normalize("NFKC").toLowerCase();
  const compact = lower.replace(/\s+/g, "");
  if (/^(.)\1+$/u.test(compact) || /^(.{1,3})\1{3,}$/u.test(compact)) return "repeated";
  if (COMMON_EXACT.has(compact)) return "common";
  // A common root with digits or symbols around it (Password2026!, qwerty_123, пароль123).
  const root = compact.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
  if (root && COMMON_ROOTS.has(root)) return "common";
  if (isRun(compact) || isRun(compact.replace(/[^\p{L}\p{N}]/gu, ""))) return "sequence";
  const personal = [ctx.username, ctx.firstName, ctx.lastName].map((v) => (v ?? "").normalize("NFKC").toLowerCase().trim()).filter((v) => v.length >= 3);
  const phoneDigits = (ctx.phone ?? "").replace(/\D/g, "");
  if (personal.some((p) => compact.includes(p.replace(/\s+/g, ""))) || (phoneDigits.length >= 6 && password.includes(phoneDigits.slice(-6)))) return "personal";
  return null;
}

export function checkPassword(password: string, ctx: PasswordContext = {}): PasswordCheck {
  const len = passwordLength(password);
  const problem = passwordProblem(password, ctx);
  return {
    length: len >= PASSWORD_MIN && len <= PASSWORD_MAX,
    notCommon: problem !== "common" && problem !== "sequence" && problem !== "repeated",
    notPersonal: problem !== "personal",
  };
}

export function isPasswordAcceptable(password: string, ctx?: PasswordContext): boolean {
  return passwordProblem(password, ctx) === null;
}

/**
 * 0 … 4 for the meter only (it never decides acceptance): an accepted password is at least 2; longer is better.
 */
export function passwordScore(password: string, ctx?: PasswordContext): 0 | 1 | 2 | 3 | 4 {
  if (!isPasswordAcceptable(password, ctx)) return passwordLength(password) >= 6 ? 1 : 0;
  const len = passwordLength(password);
  if (len >= 20) return 4;
  if (len >= 14) return 3;
  return 2;
}
