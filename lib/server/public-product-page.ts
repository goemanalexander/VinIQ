import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';

/** No private networks, cloud metadata, IP literals, credentials or non-HTTPS ports. */
export function isPublicIPv4(address: string): boolean {
  if (isIP(address) !== 4) return false;
  const [a,b,c] = address.split('.').map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || b === 0 || b === 2)) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113));
}
export function productUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') ||
    isIP(url.hostname.replace(/[\[\]]/g, '')) || !url.hostname.includes('.') || url.hostname.endsWith('.local') || url.hostname.endsWith('.internal')) {
    throw new Error('Deze prijsbron kan niet veilig worden opgehaald.');
  }
  url.hash = '';
  return url;
}
export async function fetchPublicProductPage(value: string): Promise<{ html: string; url: string }> {
  const signal = AbortSignal.timeout(10000);
  let url = productUrl(value);
  for (let redirects = 0; redirects <= 3; redirects++) {
    const addresses = await Promise.race([
      lookup(url.hostname, { family: 4, all: true }),
      new Promise<never>((_, reject) => {
        if (signal.aborted) reject(new Error('Prijsbron antwoordt niet op tijd.'));
        else signal.addEventListener('abort', () => reject(new Error('Prijsbron antwoordt niet op tijd.')), { once: true });
      }),
    ]);
    if (!addresses.length || addresses.some(a => !isPublicIPv4(a.address))) throw new Error('Deze prijsbron is niet publiek bereikbaar.');
    const pinned = addresses[0].address;
    // Pin the validated address in the TLS request, preventing DNS rebinding between lookup and fetch.
    const result = await new Promise<{ status: number; location?: string; html: string }>((resolve, reject) => {
      const req = request(url, { signal, family: 4, lookup: (_host, _options, callback) => callback(null, pinned, 4),
        headers: { Accept: 'text/html,application/ld+json', 'User-Agent': 'VinIQ/1.0 (personal cellar price refresh)', 'Accept-Encoding': 'identity' } }, res => {
        const status = res.statusCode ?? 0;
        if ([301,302,303,307,308].includes(status)) { res.resume(); resolve({ status, location: res.headers.location, html: '' }); return; }
        if (status !== 200 || !/text\/html|application\/ld\+json/.test(res.headers['content-type'] ?? '')) { res.resume(); reject(new Error('Prijsbron geeft geen leesbare productpagina terug.')); return; }
        if (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity') { res.resume(); reject(new Error('Prijsbron geeft geen leesbare productpagina terug.')); return; }
        let size = 0;
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > 2_000_000) { req.destroy(new Error('Productpagina is te groot.')); return; }
          chunks.push(chunk);
        });
        res.on('end', () => resolve({ status, html: Buffer.concat(chunks).toString('utf8') }));
        res.on('error', reject);
      });
      req.on('error', reject); req.end();
    });
    if (result.location) { url = productUrl(new URL(result.location, url).href); continue; }
    if (result.status !== 200) break;
    return { html: result.html, url: url.href };
  }
  throw new Error('Prijsbron verwijst te vaak door.');
}
