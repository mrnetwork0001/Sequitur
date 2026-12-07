// Where Solflare sends its answer (in the phone's browser, outside Telegram).
// Decrypts it, then hands the result back to the Mini App as its start
// parameter: https://t.me/<bot>?startapp=<token>. Nothing is stored.
import { cleanBot, returnToken } from "../../../lib/tg/relay";

export const dynamic = "force-dynamic";

/**
 * Back into Telegram. tg:// opens the Telegram app straight away; a browser that
 * loads https://t.me in the tab instead (Chrome on iOS does) shows Telegram's web
 * page with an extra Open button, so t.me is only the fallback link.
 */
function page(title: string, body: string, links: { app: string; web: string } | null) {
  const go = links
    ? `<a class="btn" href="${links.app}">Back to Telegram</a>
       <p class="alt">Nothing happened? <a href="${links.web}">Open through t.me</a></p>
       <script>setTimeout(function(){ location.href = ${JSON.stringify(links.app)}; }, 200);</script>`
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
  .alt{margin:20px 0 0;font-size:13px}
  .alt a{color:#9a988f}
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
  const links = {
    app: `tg://resolve?domain=${bot}&startapp=${token}`,
    web: `https://t.me/${bot}?startapp=${token}`,
  };
  const ok = token.startsWith("c") || token.startsWith("s");
  return ok
    ? page("Done in Solflare", "Taking you back to Sequitur in Telegram.", links)
    : page("Not completed", "Solflare did not approve the request. Back in Telegram you can try again.", links);
}
