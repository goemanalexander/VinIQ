import { NextRequest, NextResponse } from 'next/server';
import { extractRetailQuote, type PriceWine } from '@/lib/retail-price';
import { fetchPublicProductPage, productUrl } from '@/lib/server/public-product-page';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(request: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    // Require a signed-in owner before any outbound request. No auth cookies reach product sites.
    const origin = request.headers.get('origin');
    const parsedOrigin = origin ? new URL(origin) : null;
    if (!parsedOrigin || !['https:', 'http:'].includes(parsedOrigin.protocol) || parsedOrigin.origin !== origin || parsedOrigin.host !== request.headers.get('host')) return NextResponse.json({ message: 'Ongeldige aanvraag.' }, { status: 403, headers });
    if (!process.env.NEON_AUTH_BASE_URL) return NextResponse.json({ message: 'Meld je aan om prijzen te vernieuwen.' }, { status: 401, headers });
    const session = await fetch(process.env.NEON_AUTH_BASE_URL + '/get-session', {
      headers: { cookie: request.headers.get('cookie') || '', accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(5000),
    });
    if (!session.ok || !(await session.json())?.user?.id) return NextResponse.json({ message: 'Meld je aan om prijzen te vernieuwen.' }, { status: 401, headers });
    if (Number(request.headers.get('content-length')) > 6000) return NextResponse.json({ message: 'Aanvraag is te groot.' }, { status: 400, headers });
    const text = await request.text();
    if (text.length > 6000) return NextResponse.json({ message: 'Aanvraag is te groot.' }, { status: 400, headers });
    const body = JSON.parse(text) as { wine: PriceWine; sourceUrl: string };
    const wine = body.wine;
    if (!wine || ![wine.id, wine.producer, wine.wineName].every(v => typeof v === 'string' && v.trim() && v.length <= 200) ||
        !(wine.vintage === null || (Number.isInteger(wine.vintage) && wine.vintage >= 1800 && wine.vintage <= 2200)) ||
        ![375,500,750,1500].includes(wine.bottleSizeML) || typeof body.sourceUrl !== 'string' || body.sourceUrl.length > 2048) {
      return NextResponse.json({ message: 'Ongeldige wijn of prijsbron.' }, { status: 400, headers });
    }
    productUrl(body.sourceUrl);
    const page = await fetchPublicProductPage(body.sourceUrl);
    const quote = extractRetailQuote(page.html, wine);
    const checkedAt = new Date().toISOString();
    return NextResponse.json({ checkedAt, price: {
      wineId: wine.id, vintage: wine.vintage, bottleSizeML: wine.bottleSizeML, ...quote,
      source: new URL(page.url).hostname.replace(/^www\./, ''), sourceUrl: page.url,
    } }, { headers });
  } catch (error) {
    return NextResponse.json({ message: error instanceof SyntaxError ? 'Ongeldige aanvraag.' :
      error instanceof Error && /^(Geen |Prijsbron |Deze prijsbron |Productpagina )/.test(error.message) ? error.message : 'Prijsbron kon niet worden gecontroleerd. De vorige waarde blijft behouden.' }, { status: 422, headers });
  }
}
