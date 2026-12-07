// Where Solflare sends its answer (in the phone's browser, outside Telegram).
// Decrypts it, then hands the result back to the Mini App as its start
// parameter: https://t.me/<bot>?startapp=<token>. Nothing is stored.
import { cleanBot, returnToken } from "../../../lib/tg/relay";

export const dynamic = "force-dynamic";

function page(title: string, body: string, href: string | null) {
  const go = href
    ? `<a class="btn" href="${href}">Back to Telegram</a>
       <script>setTimeout(function(){ location.href = ${JSON.stringify(href)}; }, 250);</script>`
    : "";
  return new Response(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${title} · Sequitur</title>
<style>
  body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#0c0c0d;color:#ecebe6;font:15px/1.5 -apple-system,system-ui,sans-serif}
  main{max-width:340px;padding:32px 24px;text-align:center}
  h1{font-weight:500;font-size:22px;margin:0 0 8px}
  p{color:#9a988f;margin:0 0 24px}
  .btn{display:inline-block;padding:12px 20px;border:1px solid #3a3935;color:#ecebe6;text-decoration:none;border-radius:2px}
</style></head><body><main><h1>${title}</h1><p>${body}</p>${go}</main></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" } }
  );
}

export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  let bot: string;
  try {
    bot = cleanBot(q.get("bot"));
  } catch {
    return page("Link not recognised", "Open Sequitur from Telegram and try again.", null);
  }
  let token: string;
  try {
    token = returnToken(q);
  } catch {
    token = "e-1";
  }
  const href = `https://t.me/${bot}?startapp=${token}`;
  const ok = token.startsWith("c") || token.startsWith("s");
  return ok
    ? page("Done in Solflare", "Taking you back to Sequitur in Telegram.", href)
    : page("Not completed", "Solflare did not approve the request. Back in Telegram you can try again.", href);
}
