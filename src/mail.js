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

/** Sends a "new workout suggestion" email. Never throws: a mail problem must not lose the suggestion (it is already saved). */
export async function notifySuggestion(env, s) {
  if (!env.EMAIL) return console.warn("EMAIL binding missing: suggestion saved but not emailed");
  const from = env.MAIL_FROM || "suggestions@100daysofsweat.com";
  const to = env.NOTIFY_EMAIL || "somos.valido@gmail.com";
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
  try {
    const raw = buildMime({ from, to, subject: `New workout suggestion: ${s.workout} (${s.name})`, text });
    await env.EMAIL.send(new EmailMessage(from, to, raw));
  } catch (e) {
    console.error("Suggestion email failed:", e.message);
  }
}
