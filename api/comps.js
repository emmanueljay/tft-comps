import { getLiveComps } from '../lib/tftactics.js';

export default async function handler(req, res) {
  try {
    const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';
    const data = await getLiveComps({ forceRefresh });

    if (forceRefresh) {
      res.setHeader('Cache-Control', 'no-store');
    } else {
      res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(200).json(data);
  } catch (err) {
    res.status(502).json({
      error: 'Failed to sync live TFTactics data',
      detail: err?.message || String(err),
    });
  }
}
