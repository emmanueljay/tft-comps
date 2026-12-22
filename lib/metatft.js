// Pure Web-API ESM module for MetaTFT public live ranked stats (40M+ games) & Set lookup data
// Resilient by design: any individual endpoint failure returns null without breaking the app.

const METATFT_COMPS_DATA = 'https://api-hc.metatft.com/tft-comps-api/comps_data';
const METATFT_COMPS_STATS = 'https://api-hc.metatft.com/tft-comps-api/comps_stats';
const METATFT_UNIT_ITEMS = 'https://api-hc.metatft.com/tft-comps-api/unit_items_processed';
const METATFT_RANK_QUERY = 'queue=1100&patch=current&days=2&rank=PLATINUM,DIAMOND,MASTER,GRANDMASTER,CHALLENGER';
const METATFT_ITEMS_STAT = `https://api-hc.metatft.com/tft-stat-api/items?${METATFT_RANK_QUERY}`;
const METATFT_UNITS_STAT = `https://api-hc.metatft.com/tft-stat-api/units?${METATFT_RANK_QUERY}`;
const METATFT_TRAITS_STAT = `https://api-hc.metatft.com/tft-stat-api/traits?${METATFT_RANK_QUERY}`;

async function safeJson(url, timeoutMs = 9000) {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'TFT-Coach-Companion/2.0',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export function normKey(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function summarizePlaces(placesArr, totalGamesGlobal = 0) {
  if (!Array.isArray(placesArr) || placesArr.length < 8) return null;
  const p = placesArr.slice(0, 8).map((n) => Number(n) || 0);
  const count = p.reduce((a, b) => a + b, 0);
  if (count <= 0) return null;
  const weighted = p.reduce((sum, n, idx) => sum + n * (idx + 1), 0);
  const avp = Number((weighted / count).toFixed(2));
  const win = Number(((p[0] / count) * 100).toFixed(1));
  const top4 = Number((((p[0] + p[1] + p[2] + p[3]) / count) * 100).toFixed(1));
  const dist = p.map((n) => Number(((n / count) * 100).toFixed(1)));
  const pick = totalGamesGlobal > 0 ? Number(((count / totalGamesGlobal) * 8).toFixed(2)) : null;
  return { games: count, avp, top4, win, pick, places: dist };
}

function simplifyRole(roleApi, roleDataObj) {
  const rd = roleDataObj?.[roleApi];
  const full = rd?.en_name || rd?.name || '';
  const desc = (rd?.desc || '').replace(/\r?\n/g, ' · ').replace(/\s+/g, ' ').trim();
  let base = 'Flex';
  if (/Tank/i.test(full) || /Tank/i.test(roleApi)) base = 'Tank';
  else if (/Fighter/i.test(full) || /Fighter/i.test(roleApi)) base = 'Fighter';
  else if (/Assassin/i.test(full) || /Assassin/i.test(roleApi)) base = 'Assassin';
  else if (/Marksman/i.test(full) || /Marksman/i.test(roleApi)) base = 'Marksman';
  else if (/Caster/i.test(full) || /Caster/i.test(roleApi)) base = 'Caster';
  else if (/Specialist/i.test(full) || /Specialist/i.test(roleApi)) base = 'Specialist';
  return { role: base, roleFull: full || base, roleRule: desc };
}

function categorizeEncounter(name, desc) {
  const text = `${name} ${desc}`.toLowerCase();
  if (/gold subscription|cheaper levels|scuttle|prismatic party|prismatic tour|prismatic finale|level/.test(text)) {
    return {
      category: 'Fast 9 / High Cap',
      tip: 'Rich lobby! Protect HP early, take at least 1 Combat augment, and aim to cap at Level 9/10 with 5-costs.',
    };
  }
  if (/reroll|upgraded start|superstar|2 cost|3 cost|2-star/.test(text)) {
    return {
      category: 'Tempo / Reroll',
      tip: 'High-tempo opener! Look for natural 2★ pairs or uncontested 1g/2g/3g reroll lines; do not open-fort greedily.',
    };
  }
  if (/anvil|forge|treasure|gift|emblem|item|radiant|scissors/.test(text)) {
    return {
      category: 'Item / Flex',
      tip: 'Extra items amplify 3-item Carry + 3-item Tank + Shred/Anti-Heal. Slam early and pivot flexibly!',
    };
  }
  return {
    category: 'Special Rule',
    tip: 'Adapt Stage 2-1 tempo around this lobby rule; scout early to see who is playing greedy vs aggressive.',
  };
}

function cleanRiotMarkup(str) {
  return String(str || '')
    .replace(/<TFTCurveTable[^>]*row="([^"]+)"[^>]*\/>/gi, (_, r) => `[${r}]`)
    .replace(/<[^>]+>/g, '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function fetchMetaTftData(activeSet) {
  const [compsData, compsStats, unitItems, itemsStat, unitsStat, traitsStat] = await Promise.all([
    safeJson(METATFT_COMPS_DATA),
    safeJson(METATFT_COMPS_STATS),
    safeJson(METATFT_UNIT_ITEMS),
    safeJson(METATFT_ITEMS_STAT),
    safeJson(METATFT_UNITS_STAT),
    safeJson(METATFT_TRAITS_STAT),
  ]);

  if (!compsData?.results?.data?.cluster_details) {
    return null;
  }

  const tftSetCode = compsData.tft_set || compsData.results.data.tft_set || `TFTSet${activeSet}`;
  const lookupUrl = `https://data.metatft.com/lookups/${tftSetCode}_latest_en_us.json`;
  const lookup = await safeJson(lookupUrl);

  // Build apiName -> canonical display name maps
  const unitApiToName = new Map();
  const unitRoleByNorm = new Map();
  const itemApiToName = new Map();
  const traitApiToName = new Map();
  const augmentMetaByNorm = new Map();
  const encounters = [];

  if (lookup) {
    for (const u of lookup.units || []) {
      if (!u.apiName || !u.name) continue;
      let displayName = u.name;
      // Preserve Set 19 dual-Akali distinction cleanly to match TFTactics
      if (/Akali.*TrueDamage/i.test(u.apiName)) displayName = 'Akali True Damage';
      else if (/Akali.*KDA/i.test(u.apiName)) displayName = 'Akali KDA';
      unitApiToName.set(u.apiName, displayName);

      const roleInfo = simplifyRole(u.role, lookup.roleData);
      unitRoleByNorm.set(normKey(displayName), roleInfo);
      if (displayName === 'Nunu & Willump') {
        unitRoleByNorm.set(normKey('Nunu'), roleInfo);
      }
    }

    for (const it of lookup.items || []) {
      if (it.apiName && it.name) {
        itemApiToName.set(it.apiName, it.name);
      }
    }

    for (const tr of lookup.traits || []) {
      if (tr.apiName && tr.name) {
        traitApiToName.set(tr.apiName, tr.name);
      }
    }

    for (const aug of lookup.augments || []) {
      if (!aug.name) continue;
      const tags = [...(aug.manual_tags || []), ...(aug.tags || [])].join(' ').toLowerCase();
      let category = 'Combat';
      if (/econ|gold|xp|level|reroll/.test(tags)) category = 'Econ';
      else if (/item|anvil|component|artifact|radiant/.test(tags)) category = 'Item';
      else if (/trait|emblem|crest|crown/.test(tags)) category = 'Trait';
      augmentMetaByNorm.set(normKey(aug.name), { category });
    }

    for (const enc of lookup.encounters || []) {
      const name = enc.en_name || enc.name;
      const desc = cleanRiotMarkup(enc.postSpawnDesc || enc.desc || '');
      if (!name || !desc) continue;
      const { category, tip } = categorizeEncounter(name, desc);
      encounters.push({ name, desc, category, tip });
    }
  }

  // Fallback name cleaner if lookup ever misses an apiName
  const resolveUnit = (api) => {
    const clean = String(api || '').trim();
    if (unitApiToName.has(clean)) return unitApiToName.get(clean);
    return clean.replace(/^(DA_|TFT\d+_)/, '').replace(/\d+$/, '');
  };
  const resolveItem = (api) => {
    const clean = String(api || '').trim();
    if (itemApiToName.has(clean)) return itemApiToName.get(clean);
    return clean.replace(/^(DA_|TFT_Item_)/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
  };
  const resolveTrait = (api) => {
    const clean = String(api || '').trim();
    if (traitApiToName.has(clean)) return traitApiToName.get(clean);
    return clean.replace(/^(DA_|TFT\d+_)/, '').replace(/\d+(_\d+)?$/, '');
  };

  // Global games count & per-cluster stats map
  const totalGames =
    compsStats?.results?.find((r) => r.cluster === '')?.places?.[0] ||
    compsData.results?.games ||
    0;
  const clusterStatsMap = new Map();
  for (const r of compsStats?.results || []) {
    if (r.cluster) clusterStatsMap.set(String(r.cluster), r);
  }

  // Parse all MetaTFT clusters
  const clusters = [];
  for (const raw of Object.values(compsData.results.data.cluster_details)) {
    const cid = String(raw.Cluster);
    const st = clusterStatsMap.get(cid);
    const summary = summarizePlaces(st?.places, totalGames) || {
      games: raw.overall?.count || 0,
      avp: Number((raw.overall?.avg || 4.5).toFixed(2)),
      top4: 50,
      win: 10,
      pick: 0,
      places: [12.5, 12.5, 12.5, 12.5, 12.5, 12.5, 12.5, 12.5],
    };

    const units = (raw.units_string || '')
      .split(',')
      .map((s) => resolveUnit(s))
      .filter(Boolean);

    const traits = (raw.traits_string || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((tStr) => {
        const parts = tStr.split('_');
        const tierIdx = Number(parts[parts.length - 1]) || 1;
        const baseApi = parts.slice(0, -1).join('_');
        return { name: resolveTrait(baseApi), tierIdx };
      });

    const labelParts = (raw.name || []).map((n) =>
      n.type === 'unit' ? resolveUnit(n.name) : resolveTrait(n.name)
    );
    const label = labelParts.filter(Boolean).join(' ') || units.slice(0, 2).join(' ');

    // Compute patch trend delta (latest 2 days avg minus earliest 2 days avg: negative = getting stronger!)
    let trendDelta = 0;
    const trends = Array.isArray(raw.trends) ? raw.trends.filter((t) => t.count >= 500) : [];
    if (trends.length >= 4) {
      const earlyAvg = (trends[0].avg + trends[1].avg) / 2;
      const lateAvg = (trends[trends.length - 1].avg + trends[trends.length - 2].avg) / 2;
      trendDelta = Number((lateAvg - earlyAvg).toFixed(2));
    }

    // Extract top 3-item builds with exact MetaTFT delta (place_change)
    const metaBuilds = (Array.isArray(raw.builds) ? raw.builds : [])
      .filter((b) => Array.isArray(b.buildName) && b.buildName.length > 0 && b.count >= 250)
      .slice(0, 4)
      .map((b) => ({
        unit: resolveUnit(b.unit),
        items: b.buildName.map(resolveItem),
        avp: Number((b.avg || summary.avp).toFixed(2)),
        delta: Number((b.place_change ?? b.avg - summary.avp).toFixed(2)),
        count: b.count,
      }));

    const stars3 = (Array.isArray(raw.stars) ? raw.stars : [])
      .slice(0, 4)
      .map(resolveUnit);

    clusters.push({
      clusterId: cid,
      label,
      units,
      unitNormSet: new Set(units.map(normKey)),
      traits,
      levelling: raw.levelling || 'Fast 8',
      difficulty: typeof raw.difficulty === 'number' ? Number(raw.difficulty.toFixed(2)) : 0,
      trendDelta,
      metaBuilds,
      stars3,
      ...summary,
    });
  }

  // Unit live stats (AVP, Top 4%, Win%, Pick + best items from unit_items_processed)
  const unitStatsByNorm = new Map();
  for (const r of unitsStat?.results || []) {
    const uName = resolveUnit(r.unit);
    const summary = summarizePlaces(r.places, totalGames);
    if (!summary) continue;
    const uiEntry = unitItems?.units?.[r.unit];
    const topItems = (uiEntry?.items || []).slice(0, 6).map((x) => resolveItem(x.itemName));
    const obj = {
      avp: summary.avp,
      top4: summary.top4,
      win: summary.win,
      games: summary.games,
      pick: uiEntry?.pick ? Number(uiEntry.pick.toFixed(2)) : summary.pick,
      topItems,
    };
    unitStatsByNorm.set(normKey(uName), obj);
    if (uName === 'Nunu & Willump') unitStatsByNorm.set(normKey('Nunu'), obj);
  }

  // Item live stats (AVP, Top 4%, Win%)
  const itemStatsByNorm = new Map();
  for (const r of itemsStat?.results || []) {
    const iName = resolveItem(r.itemName);
    const summary = summarizePlaces(r.places);
    if (!summary) continue;
    itemStatsByNorm.set(normKey(iName), {
      avp: summary.avp,
      top4: summary.top4,
      win: summary.win,
      games: summary.games,
    });
  }

  // Trait tier stats
  const traitStatsByNorm = new Map();
  for (const r of traitsStat?.results || []) {
    const parts = String(r.trait || '').split('_');
    const tierNum = Number(parts[parts.length - 1]);
    const baseApi = Number.isFinite(tierNum) ? parts.slice(0, -1).join('_') : r.trait;
    const tName = resolveTrait(baseApi);
    const summary = summarizePlaces(r.places);
    if (!summary) continue;
    const k = normKey(tName);
    if (!traitStatsByNorm.has(k)) traitStatsByNorm.set(k, []);
    traitStatsByNorm.get(k).push({
      tierIdx: Number.isFinite(tierNum) ? tierNum : 1,
      avp: summary.avp,
      top4: summary.top4,
      win: summary.win,
      games: summary.games,
    });
  }
  for (const list of traitStatsByNorm.values()) {
    list.sort((a, b) => a.tierIdx - b.tierIdx);
  }

  return {
    tftSet: tftSetCode,
    updated: compsData.updated || new Date().toISOString(),
    totalGames,
    clusters,
    unitRoleByNorm,
    unitStatsByNorm,
    itemStatsByNorm,
    traitStatsByNorm,
    augmentMetaByNorm,
    encounters,
  };
}
