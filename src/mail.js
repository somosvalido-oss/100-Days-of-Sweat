// Emails the owner when someone suggests a workout. Uses Cloudflare Email Routing's send_email binding:
// the destination is fixed in wrangler.jsonc (and must be a verified Email Routing address), the sender
// must be an address on a domain with Email Routing enabled.
import { EmailMessage } from "cloudflare:email";

const clean = (s) => String(s ?? "").replace(/[\r\n]+/g, " ").trim();
const b64 = (s) => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/.{1,76}/g, "$&\r\n").trimEnd();
};

export function buildMime({ from, to, subject, text }) {
  const domain = from.split("@")[1] || "localhost";
  return [
    `From: 100 Days of Sweat <${from}>`,
    `To: ${to}`,
    `Subject: =?UTF-8?B?${b64(clean(subject)).replace(/\r\n/g, "")}?=`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(text),
    "",
  ].join("\r\n");
}

/** Records the outcome where the owner can read it: /log.html → "Recent sync log" */
async function record(env, ok, message) {
  try {
    await env.DB.prepare("INSERT INTO sync_log (platform, ok, message) VALUES ('email', ?, ?)").bind(ok ? 1 : 0, String(message).slice(0, 500)).run();
  } catch (e) { console.error("Could not log email result:", e.message); }
}

/** Sends one email to the owner. Never throws; returns { ok, error }. */
export async function sendMail(env, subject, text) {
  if (!env.EMAIL) {
    const error = "EMAIL binding missing: this deploy has no send_email binding (check wrangler.jsonc and redeploy)";
    console.warn(error);
    return { ok: false, error };
  }
  const from = env.MAIL_FROM || "suggestions@100daysofsweat.com";
  const to = env.NOTIFY_EMAIL || "somos.valido@gmail.com";
  try {
    await env.EMAIL.send(new EmailMessage(from, to, buildMime({ from, to, subject, text })));
    return { ok: true, from, to };
  } catch (e) {
    console.error("Email failed:", e.message);
    return { ok: false, error: `${e.message} (sender ${from} → ${to})` };
  }
}

/** Sends a "new workout suggestion" email. A mail problem must not lose the suggestion (it is already saved). */
export async function notifySuggestion(env, s) {
  const when = `${s.date}${s.time_from ? ` ${s.time_from}${s.time_to ? "–" + s.time_to : ""}` : ""}`;
  const text = [
    `${s.name} suggested a workout for the 100 Days of Sweat challenge.`,
    "",
    `Workout:  ${s.workout}`,
    `When:     ${when}`,
    s.note ? `Note:     ${s.note}` : null,
    s.contact ? `Contact:  ${s.contact}` : "Contact:  (not given)",
    "",
    "Accept or decline it on your log page: /log.html → Workout suggestions.",
  ].filter((l) => l !== null).join("\n");
  const r = await sendMail(env, `New workout suggestion: ${s.workout} (${s.name})`, text);
  await record(env, r.ok, r.ok ? `Suggestion from ${s.name} emailed to ${r.to}` : `Suggestion from ${s.name} NOT emailed: ${r.error}`);
}

/** Owner-triggered test from /log.html */
export async function testEmail(env) {
  const r = await sendMail(env, "Test: 100 Days of Sweat email works", "If you can read this, workout suggestions will reach you by email.");
  await record(env, r.ok, r.ok ? `Test email sent to ${r.to}` : `Test email failed: ${r.error}`);
  return r;
}
