// Count first-party redirect requests in R2 without storing IP addresses.
const CODE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const cleanCode = raw => String(raw || '').replace(/[.,;:!?)>\]"']+$/g, '');
const BOT = /bot|crawl|spider|Toolradar|WaybackMachineLabs|ia_archiver|archive\.org|WordPress\/|AppleWebKit\/534\.16|Windows NT 10\.0; WOW64|GoogleOther|Google-InspectionTool|Storebot-Google|APIs-Google|Mediapartners-Google|FeedFetcher-Google|AdsBot-Google|OAI-SearchBot|ChatGPT-User|meta-externalagent|meta-externalfetcher|Bytespider|DataForSeo|SaaS Outpost|indexer|Palo Alto Networks|Expanse|site-audit|site-icons-audit|freelang-http|CPU iPhone OS 13_2_3 like Mac OS X|Windows NT 6\.0;.*Chrome\/17\.|Ziwei-Seat|addrbook-probe|\bprobe\b|odel-jobs|site-enrich|^Anthill$|curl|python|wget|scan|Go-http|httpx|headless|MSIE|zgrab|okhttp|libwww|axios|node|fetch|monitor|uptime|whatsapp|facebookexternalhit|slackbot|twitterbot|linkedinbot|telegrambot|discordbot|applebot|preview|^(?!Mozilla\/5\.0)|^-$|^$/i;

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const match = /^\/go\/([^/]+)\/?$/.exec(url.pathname);
  const cleaned = match && cleanCode(match[1]);
  if (!cleaned || !CODE.test(cleaned)) return new Response('not found', { status: 404 });
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  const code = cleaned.toLowerCase();
  const ua = request.headers.get('user-agent') || '';
  const to = cleanCode(url.searchParams.get('to')).trim().toLowerCase();
  const metadataTo = to.slice(0, 40);
  const isProbe = url.searchParams.get('probe') === '1' || request.headers.get('x-dosaygo-probe') === '1' || metadataTo.includes('/');
  const kind = isProbe || BOT.test(ua) ? 'bot' : 'human';
  const cc = (request.cf?.country || request.headers.get('cf-ipcountry') || 'XX').replace(/[^A-Z]/gi, '').toUpperCase().slice(0, 2) || 'XX';
  const ray = (request.headers.get('cf-ray') || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`).replace(/[^A-Za-z0-9_-]/g, '');
  const day = new Date().toISOString().slice(0, 10);
  const key = `microfilm-go/${code}/${day}/${request.method}-${kind}-${cc}-${ray}`;
  const write = Promise.resolve().then(() => env.RELEASES.put(key, '', { customMetadata: { ua: ua.slice(0, 200), to: metadataTo } }))
    .catch(error => console.error('microfilm-go R2 write failed', { key, error: String(error) }));
  context.waitUntil(write);
  const destination = new URL('https://microfilm.browserbox.io/');
  destination.searchParams.set('src', code);
  if (to !== 'home') destination.hash = to === 'install' ? 'install' : 'pricing';
  return new Response(null, { status: 302, headers: { location: destination.toString(), 'cache-control': 'no-store' } });
}
