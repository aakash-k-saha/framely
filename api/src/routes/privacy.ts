import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

export type Operator = { name: string; contactEmail: string };

/** The date this policy last changed. Change it with the text. */
export const PRIVACY_UPDATED = '2026-12-13';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The privacy policy (PRD 9), served by the API so the app and the App Store listing link one address.
 * Every fact in it is what the code does; change the text when the code changes.
 */
export function privacyHtml(op: Operator): string {
  const name = esc(op.name);
  const mail = esc(op.contactEmail);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Framely privacy policy</title>
<style>
body{font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;max-width:720px;margin:0 auto;padding:32px 20px 64px;color:#1b1b1f;background:#fff}
h1{font-size:30px;letter-spacing:-.5px;margin:0 0 4px}h2{font-size:19px;margin:32px 0 8px}
p,li{color:#3a3a40}small{color:#6b6b73}table{border-collapse:collapse;width:100%;font-size:15px}
td,th{border-top:1px solid #e4e4e8;padding:8px 6px;text-align:left;vertical-align:top}a{color:#0a58ca}
@media(prefers-color-scheme:dark){body{background:#0e0e10;color:#f2f2f4}p,li{color:#c9c9cf}td,th{border-color:#2a2a2e}a{color:#7ab0ff}}
</style></head><body>
<h1>Framely privacy policy</h1>
<small>Last updated ${PRIVACY_UPDATED}. Framely is run by ${name}.</small>

<h2>The short version</h2>
<ul>
<li>Your designs and photos are yours. Only you can see them. Nobody at Framely looks at them, and we never sell or share them.</li>
<li>The AI runs on your phone. Your photos and chat are not sent to any AI company.</li>
<li>No advertising and no tracking across other apps or websites.</li>
<li>You can download everything, or delete your account, in the app at any time.</li>
</ul>

<h2>What we keep, and why</h2>
<table>
<tr><th>What</th><th>Why</th></tr>
<tr><td>Your email address, and your Google account id if you sign in with Google</td><td>To sign you in and to send sign-in codes</td></tr>
<tr><td>Your designs, and the photos you add to them, exactly as you uploaded them (location and camera details inside a photo are kept)</td><td>So your designs open on every phone you sign in on. Location stays inside your original photo, is shown to nobody else, and is not in images you export.</td></tr>
<tr><td>What the on-phone AI read in a photo (a short description and tags)</td><td>So the assistant can find "the beach photo" on any of your phones</td></tr>
<tr><td>Your settings, and the devices you are signed in on (device model, app version, last seen)</td><td>So you can see and sign out your devices</td></tr>
<tr><td>Records of AI use: which task, model, how long, and whether it worked. Never your prompts or the AI's replies.</td><td>To make the AI faster and more reliable</td></tr>
<tr><td>Technical logs of each request to our servers, error reports and crash reports, with your account id but not your email</td><td>To find and fix problems, and to keep the service secure</td></tr>
</table>

<h2>Who else handles your data</h2>
<p>Only these providers, each only for the job listed:</p>
<ul>
<li><b>Amazon Web Services</b>, in Mumbai, India: our servers, database, photo storage and sign-in emails.</li>
<li><b>Sentry</b>: crash and error reports. They carry your account id and technical details only: no email, no IP address, no photos or designs.</li>
<li><b>Google</b>: only if you choose to sign in with Google, to confirm who you are.</li>
<li><b>Expo</b>: delivers small app updates. When the app checks for one, Expo sees your phone's IP address and app version, nothing from your account.</li>
</ul>

<h2>How it is protected</h2>
<p>All traffic is encrypted (HTTPS). The database, backups and photo storage are encrypted at rest. Photos sit in private storage and are reached only through links that expire after 5 minutes. The database itself only lets a request see the signed-in account's own rows. Your sign-in is kept in your phone's Keychain.</p>

<h2>How long we keep it</h2>
<ul>
<li>Your account, designs and photos: until you delete them.</li>
<li>A deleted design and its photos: removed for good after 7 days.</li>
<li>A deleted account: everything is removed 7 days after you ask (you can change your mind until then).</li>
<li>Photos added but never saved in a design: removed after a day.</li>
<li>Backup copies of anything deleted are gone within a further 14 days.</li>
<li>AI use records: 90 days. Request logs: 90 days. Error and crash reports: up to 90 days.</li>
<li>Security records of sign-ins, account deletion and data downloads: 1 year, or longer only where the law requires.</li>
</ul>

<h2>Your choices and rights</h2>
<ul>
<li><b>Download my data</b> (Account in the app): a zip of your account, every design and each photo as you uploaded it.</li>
<li><b>Delete account</b> (Account in the app): deletes your account and everything in it.</li>
<li>You can also ask us to correct, explain or delete your data, or raise a complaint, by writing to <a href="mailto:${mail}">${mail}</a>. We answer within 30 days.</li>
</ul>
<p>These rights apply wherever you live, including under India's Digital Personal Data Protection Act and the EU's GDPR.</p>

<h2>Children</h2>
<p>Framely is not meant for children under 13, and we don't knowingly keep their data. If you think a child has an account, write to us and we will delete it.</p>

<h2>Changes</h2>
<p>If this policy changes in a way that matters, we will tell you in the app before it applies. The date at the top shows the latest version.</p>

<h2>Contact</h2>
<p>${name}, <a href="mailto:${mail}">${mail}</a></p>
</body></html>
`;
}

/** GET /privacy: the policy as a web page, open to anyone. */
export function privacyRoutes(op: Operator): FastifyPluginAsyncZod {
  const html = privacyHtml(op);
  return async (app) => {
    app.get('/privacy', { config: { logGroup: 'read' }, schema: { tags: ['system'], hide: true } }, async (_req, reply) =>
      reply
        .header('content-type', 'text/html; charset=utf-8')
        .header('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
        .header('cache-control', 'public, max-age=3600')
        .send(html));
  };
}
