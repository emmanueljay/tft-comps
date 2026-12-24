// Pure Web-API ESM module for MetaTFT public live ranked stats (40M+ games),
// true per-unit item deltas (/tft-comps-api/unit_items), and official Set lookup data.
// Resilient by design: any individual endpoint failure returns null without breaking the app.

const METATFT_COMPS_DATA = 'https://api-hc.metatft.com/tft-comps-api/comps_data';
const METATFT_COMPS_STATS = 'https://api-hc.metatft.com/tft-comps-api/comps_stats';
const METATFT_UNIT_ITEMS_RAW = 'https://api-hc.metatft.com/tft-comps-api/unit_items';
const METATFT_RANK_QUERY = 'queue=1100&patch=current&days=2&rank=PLATINUM,DIAMOND,MASTER,GRANDMASTER,CHALLENGER';
const METATFT_ITEMS_STAT = `https://api-hc.metatft.com/tft-stat-api/items?${METATFT_RANK_QUERY}`;
const METATFT_UNITS_STAT = `https://api-hc.metatft.com/tft-stat-api/units?${METATFT_RANK_QUERY}`;
const METATFT_TRAITS_STAT = `https://api-hc.metatft.com/tft-stat-api/traits?${METATFT_RANK_QUERY}`;

async function safeJson(url, timeoutMs = 10000) {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'TFT-Coach-Companion/2.2',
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

export function isNonStandardItem(apiOrName) {
  return /emblem|spatula|fryingpan|tactician|thiefs?gloves|artifact|radiant|support|cape_radiant|corrupt/i.test(
    String(apiOrName || '')
  );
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
      tip: 'Extra items amplify 3-item Carry + 3-item Tank + Utility (Shred/Anti-Heal). Slam early and pivot flexibly!',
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
  const [compsData, compsStats, unitItemsRaw, itemsStat, unitsStat, traitsStat] = await Promise.all([
    safeJson(METATFT_COMPS_DATA),
    safeJson(METATFT_COMPS_STATS),
    safeJson(METATFT_UNIT_ITEMS_RAW),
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

  // Build apiName -> canonical display name & standard craftable item checks
  const unitApiToName = new Map();
  const unitRoleByNorm = new Map();
  const unitCodeByNorm = new Map();
  const itemApiToName = new Map();
  const standardCraftableApiSet = new Set();
  const traitApiToName = new Map();
  const augmentMetaByNorm = new Map();
  const encounters = [];

  if (lookup) {
    for (const u of lookup.units || []) {
      if (!u.apiName || !u.name) continue;
      let displayName = u.name;
      if (/Akali.*TrueDamage/i.test(u.apiName)) displayName = 'Akali True Damage';
      else if (/Akali.*KDA/i.test(u.apiName)) displayName = 'Akali KDA';
      unitApiToName.set(u.apiName, displayName);

      const roleInfo = simplifyRole(u.role, lookup.roleData);
      unitRoleByNorm.set(normKey(displayName), roleInfo);
      if (displayName === 'Nunu & Willump') {
        unitRoleByNorm.set(normKey('Nunu'), roleInfo);
      }
      if (u.code && /^[0-9a-f]{3}$/i.test(String(u.code).trim())) {
        const hex3 = String(u.code).trim().toLowerCase();
        unitCodeByNorm.set(normKey(displayName), hex3);
        if (displayName === 'Nunu & Willump') {
          unitCodeByNorm.set(normKey('Nunu'), hex3);
        }
      }
    }

    for (const it of lookup.items || []) {
      if (!it.apiName || !it.name) continue;
      itemApiToName.set(it.apiName, it.name);
      // Strictly identify the 36 standard 2-component craftable items (excluding Emblems, Thief's Gloves, Tactician's, Artifacts, Radiants)
      const has2Parts = Array.isArray(it.composition) && it.composition.length === 2;
      if (has2Parts && !isNonStandardItem(it.apiName) && !isNonStandardItem(it.name)) {
        standardCraftableApiSet.add(it.apiName);
      }
    }

    for (const tr of lookup.traits || []) {
      if (tr.apiName && tr.name) traitApiToName.set(tr.apiName, tr.name);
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

  const totalGames =
    compsStats?.results?.find((r) => r.cluster === '')?.places?.[0] ||
    compsData.results?.games ||
    0;
  const clusterStatsMap = new Map();
  for (const r of compsStats?.results || []) {
    if (r.cluster) clusterStatsMap.set(String(r.cluster), r);
  }

  // ==================== TRUE PER-UNIT ITEM DELTAS (/tft-comps-api/unit_items) ====================
  // Computes exact itemAVP - unitAVP and pickPct across millions of games, strictly for standard craftable items!
  const unitBaseMap = new Map();
  const unitItemRows = new Map();
  for (const r of unitItemsRaw?.results || []) {
    if (!r.unit || !r.count) continue;
    if (!r.itemName) {
      unitBaseMap.set(r.unit, { count: r.count, avg: r.place / r.count });
    } else {
      if (!unitItemRows.has(r.unit)) unitItemRows.set(r.unit, []);
      unitItemRows.get(r.unit).push(r);
    }
  }

  const unitItemDeltasByNorm = new Map(); // normUnit -> { baseCount, baseAvg, items: [{name, delta, pickPct, count, avp}], traps: [...], isLowItemUnit }
  for (const [uApi, base] of unitBaseMap.entries()) {
    const uName = resolveUnit(uApi);
    const rows = unitItemRows.get(uApi) || [];
    const minCount = Math.max(300, Math.round(base.count * 0.015));

    const parsed = rows
      .filter((r) => {
        if (r.count < minCount) return false;
        if (standardCraftableApiSet.size > 0) return standardCraftableApiSet.has(r.itemName);
        return !isNonStandardItem(r.itemName);
      })
      .map((r) => {
        const name = resolveItem(r.itemName);
        const avp = r.place / r.count;
        const delta = avp - base.avg;
        const pickPct = (r.count / base.count) * 100;
        return {
          name,
          avp: Number(avp.toFixed(2)),
          delta: Number(delta.toFixed(2)),
          pickPct: Number(pickPct.toFixed(1)),
          count: r.count,
        };
      });

    // Check total itemization rate: low-cost trait bots (e.g. Gnar 1.5% pick) shouldn't pretend to be main carries
    const maxPickPct = parsed.reduce((m, x) => Math.max(m, x.pickPct), 0);
    const isLowItemUnit = maxPickPct < 10;

    // Filter out tiny Hero-Augment / survivorship edge cases (< 5% pick) when the unit has mainstream items
    const mainstream = parsed.filter((x) => x.pickPct >= 5.0);
    const reliable = mainstream.length >= 4 ? mainstream : parsed.filter((x) => x.pickPct >= 2.5);
    const pool = isLowItemUnit ? parsed : reliable.length >= 3 ? reliable : parsed;

    // Best items: balanced rank blending true Delta (stronger = more negative) + mainstream pick-rate confidence
    // (Prevents 2% survivorship flukes from outranking 60%-pick core BiS items, while punishing +0.40 Δ traps!)
    const rankedBest = [...pool]
      .filter((x) => x.delta <= 0.10)
      .sort((a, b) => {
        const scoreA = a.delta - Math.min(0.28, Math.log10(Math.max(1, a.pickPct)) * 0.16);
        const scoreB = b.delta - Math.min(0.28, Math.log10(Math.max(1, b.pickPct)) * 0.16);
        return scoreA - scoreB;
      })
      .slice(0, 6);

    // Trap / Bait items: frequently built (>= 6% pick) yet statistically HURTS placement (delta >= +0.10)!
    const traps = [...parsed]
      .filter((x) => x.pickPct >= 6 && x.delta >= 0.10)
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 2);

    const entry = {
      baseCount: base.count,
      baseAvg: Number(base.avg.toFixed(2)),
      maxPickPct: Number(maxPickPct.toFixed(1)),
      isLowItemUnit,
      items: rankedBest,
      traps,
    };
    unitItemDeltasByNorm.set(normKey(uName), entry);
    if (uName === 'Nunu & Willump') unitItemDeltasByNorm.set(normKey('Nunu'), entry);
  }

  // ==================== CLUSTERS (WITH CLEAN NO-EMBLEM BUILD SANITIZATION) ====================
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

    let trendDelta = 0;
    const trends = Array.isArray(raw.trends) ? raw.trends.filter((t) => t.count >= 500) : [];
    if (trends.length >= 4) {
      const earlyAvg = (trends[0].avg + trends[1].avg) / 2;
      const lateAvg = (trends[trends.length - 1].avg + trends[trends.length - 2].avg) / 2;
      trendDelta = Number((lateAvg - earlyAvg).toFixed(2));
    }

    // Sanitize cluster 3-item builds: flag Emblem/Artifact builds and substitute clean standard 3rd item
    // so players NEVER see an uncraftable "Slayer Emblem" presented as a standard build!
    const metaBuilds = (Array.isArray(raw.builds) ? raw.builds : [])
      .filter((b) => Array.isArray(b.buildName) && b.buildName.length > 0 && b.count >= 250)
      .slice(0, 4)
      .map((b) => {
        const uName = resolveUnit(b.unit);
        const rawApiItems = b.buildName;
        const specialReplaced = [];
        const cleanItems = [];
        const uDeltas = unitItemDeltasByNorm.get(normKey(uName))?.items || [];

        for (const itemApi of rawApiItems) {
          const itemName = resolveItem(itemApi);
          const isStd =
            standardCraftableApiSet.size > 0
              ? standardCraftableApiSet.has(itemApi)
              : !isNonStandardItem(itemApi) && !isNonStandardItem(itemName);
          if (!isStd) {
            specialReplaced.push(itemName);
          } else {
            cleanItems.push(itemName);
          }
        }
        // Backfill any stripped Emblem/Trait-Item slot with the champion's best non-duplicate standard craftable item
        if (specialReplaced.length > 0) {
          for (const cand of uDeltas) {
            if (cleanItems.length >= 3) break;
            if (!cleanItems.some((x) => normKey(x) === normKey(cand.name))) {
              cleanItems.push(cand.name);
            }
          }
        }

        return {
          unit: uName,
          items: cleanItems.slice(0, 3),
          emblemNote: specialReplaced.length > 0 ? specialReplaced[0] : null,
          avp: Number((b.avg || summary.avp).toFixed(2)),
          delta: Number((b.place_change ?? b.avg - summary.avp).toFixed(2)),
          count: b.count,
          // Survivorship indicator: secondary units itemized in < 20% of cluster games have inflated 3-item deltas
          itemizedSharePct: summary.games > 0 ? Number(((b.unit_numitems_count || b.count) / Math.max(1, raw.overall?.count || summary.games) * 100).toFixed(0)) : null,
        };
      });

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

  // Unit live stats (combining overall unit AVP/Top4/Win + true per-item Deltas & Traps!)
  const unitStatsByNorm = new Map();
  for (const r of unitsStat?.results || []) {
    const uName = resolveUnit(r.unit);
    const summary = summarizePlaces(r.places, totalGames);
    if (!summary) continue;
    const nk = normKey(uName);
    const deltaInfo = unitItemDeltasByNorm.get(nk);
    const obj = {
      avp: summary.avp,
      top4: summary.top4,
      win: summary.win,
      games: summary.games,
      pick: summary.pick,
      isLowItemUnit: deltaInfo?.isLowItemUnit ?? false,
      bestItems: deltaInfo?.items || [],
      trapItems: deltaInfo?.traps || [],
    };
    unitStatsByNorm.set(nk, obj);
    if (uName === 'Nunu & Willump') unitStatsByNorm.set(normKey('Nunu'), obj);
  }

  // Item live stats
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
    unitCodeByNorm,
    unitStatsByNorm,
    itemStatsByNorm,
    traitStatsByNorm,
    augmentMetaByNorm,
    encounters,
  };
}
