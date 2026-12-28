import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { get } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { domainToASCII } from 'node:url';

const MAX_BYTES = 600_000;
const TIMEOUT_MS = 9_000;
const MAX_REDIRECTS = 4;

const blocked = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(net, bits, 'ipv4');

/** IPv6 is allowed only inside 2000::/3 (public), minus ranges that can wrap an IPv4 address. */
const publicV6 = new BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');
const wrappedV6 = new BlockList();
wrappedV6.addSubnet('2002::', 16, 'ipv6');
wrappedV6.addSubnet('2001::', 23, 'ipv6');
wrappedV6.addSubnet('2001:db8::', 32, 'ipv6');

export function isPublicAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return !blocked.check(ip, 'ipv4');
  if (family === 6) return publicV6.check(ip, 'ipv6') && !wrappedV6.check(ip, 'ipv6');
  return false;
}

/** Accepts "example.com", "https://www.example.com/x" and so on. Returns null for anything that isn't a public hostname. */
export function parseDomain(input: string): string | null {
  const raw = input.trim().toLowerCase();
  if (!raw || raw.length > 300) return null;
  let host: string;
  try {
    host = new URL(/^https?:\/\//.test(raw) ? raw : `https://${raw}`).hostname;
  } catch {
    return null;
  }
  host = domainToASCII(host).replace(/\.$/, '').replace(/^www\./, '');
  if (isIP(host) || host.length > 253) return null;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)$/.test(host)) return null;
  if (/\.(?:local|localhost|internal|test|example|invalid|onion|arpa)$/.test(host)) return null;
  return host;
}

/** Checks the address actually being connected to, so a second DNS answer can't slip a private IP past us. */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, '', 0);
    const list = addresses as LookupAddress[];
    if (!list.length || !list.every((a) => isPublicAddress(a.address))) {
      return callback(new Error('That address is not public.'), '', 0);
    }
    if (options.all) return callback(null, list);
    callback(null, list[0]!.address, list[0]!.family);
  });
};

function request(url: URL): Promise<{ status: number; location?: string; body: string }> {
  return new Promise((resolve, reject) => {
    const req = get(
      url,
      {
        lookup: safeLookup,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'user-agent': 'AIShortlistBot/1.0', accept: 'text/html', 'accept-encoding': 'identity' },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.destroy();
          return resolve({ status, location: res.headers.location, body: '' });
        }
        const chunks: Buffer[] = [];
        let size = 0;
        const finish = () => resolve({ status, body: Buffer.concat(chunks).toString('utf8') });
        res.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size > MAX_BYTES) {
            finish();
            res.destroy();
          }
        });
        res.on('end', finish);
        res.on('error', reject);
      },
    );
    req.on('error', reject);
  });
}

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;|&rsquo;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

export function readableText(html: string): string {
  const title = /<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? '';
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .map((m) => m[0])
    .filter((tag) => /(?:name|property)=["'](?:description|og:description|og:site_name|og:title)["']/i.test(tag))
    .map((tag) => /content=(?:"([^"]*)"|'([^']*)')/i.exec(tag))
    .map((m) => m?.[1] ?? m?.[2] ?? '');
  const body = html
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<head\b[\s\S]*?<\/head\s*>/i, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decode([title, ...metas, body].join('\n')).replace(/[ \t\r\f]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim().slice(0, 6_000);
}

/** Returns the page's text, or null when the site can't be read. */
export async function readSite(domain: string): Promise<string | null> {
  for (const host of [domain, `www.${domain}`]) {
    try {
      let url = new URL(`https://${host}/`);
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const res = await request(url);
        if (res.location) {
          url = new URL(res.location, url);
          if (url.protocol !== 'https:' || url.port || !parseDomain(url.hostname)) break;
          continue;
        }
        const text = res.status === 200 ? readableText(res.body) : '';
        if (text.length >= 80) return text;
        break;
      }
    } catch {
      // Unreachable or refused: try the www host, then let the visitor describe the product.
    }
  }
  return null;
}
