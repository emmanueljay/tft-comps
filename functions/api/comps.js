import { getLiveComps } from '../../lib/tftactics.js';

export async function onRequestGet(context) {
  try {
    const url = new URL(context.request.url);
    const forceRefresh = url.searchParams.get('refresh') === '1' || url.searchParams.get('refresh') === 'true';
    const data = await getLiveComps({ forceRefresh });

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': forceRefresh
          ? 'no-store'
          : 'public, s-maxage=900, stale-while-revalidate=3600',
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: 'Failed to sync live TFTactics data',
        detail: err?.message || String(err),
      }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }
}
