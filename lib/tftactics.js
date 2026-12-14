// Pure Web-API ESM module (works in Node 18+, Vercel Functions, and Cloudflare Pages Functions)

const TFTACTICS_URL = 'https://tftactics.gg/tierlist/team-comps/';
const TFTACTICS_ORIGIN = 'https://tftactics.gg';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

let memoryCache = {
  data: null,
  fetchedAt: 0,
  chunkUrl: null,
};

const TIER_MAP = {
  1: 'S',
  2: 'A',
  3: 'B',
  4: 'C',
  5: 'D',
};

function unescapeJsSingleQuoted(raw) {
  return raw.replace(/\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/g, (_, seq) => {
    if (seq === "'") return "'";
    if (seq === '"') return '"';
    if (seq === '\\') return '\\';
    if (seq === 'n') return '\n';
    if (seq === 'r') return '\r';
    if (seq === 't') return '\t';
    if (seq === 'b') return '\b';
    if (seq === 'f') return '\f';
    if (seq[0] === 'u') return String.fromCharCode(parseInt(seq.slice(1), 16));
    if (seq[0] === 'x') return String.fromCharCode(parseInt(seq.slice(1), 16));
    return seq;
  });
}

function normalizeKey(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function champImageUrl(name, setNum) {
  const clean = String(name || '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\//g, '')
    .replace(/ /g, '');
  return `https://sunderarmor.com/characters/Skin/${setNum}/${clean}.png`;
}

export function champFallbackImageUrl(name) {
  const clean = String(name || '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\//g, '')
    .replace(/ /g, '');
  return `https://sunderarmor.com/characters/Base/${clean}.png`;
}

export function itemImageUrl(name, opts = {}) {
  const prefix = opts.shadow ? 'Shadow/' : opts.radiant ? 'Radiant/' : '';
  const clean = String(name || '')
    .replace(/:/g, '')
    .replace(/ /g, '')
    .replace(/\./g, '')
    .replace(/'/g, '');
  return `https://sunderarmor.com/items/${prefix}${clean}.png`;
}

export function traitImageUrl(name) {
  const clean = String(name || '')
    .replace(/\//g, '')
    .replace(/:/g, '')
    .replace(/ /g, '')
    .toLowerCase();
  return `https://sunderarmor.com/icons/${clean}.png`;
}

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function parseHexPosition(posStr) {
  const num = Number(String(posStr || '').replace(/^p/i, ''));
  if (!Number.isFinite(num) || num < 1 || num > 28) return null;
  const idx = num - 1;
  return {
    index: idx,
    row: Math.floor(idx / 7), // 0..3 (frontline to backline)
    col: idx % 7,             // 0..6
  };
}

function extractTargetModules(bundleJs) {
  const marker = "e.exports=JSON.parse('";
  let pos = 0;
  let patchMod = null;
  let compsMod = null;
  let champsMod = null;
  let itemsMod = null;

  while ((pos = bundleJs.indexOf(marker, pos)) !== -1) {
    let i = pos + marker.length;
    const start = i;
    while (i < bundleJs.length) {
      if (bundleJs[i] === '\\') {
        i += 2;
      } else if (bundleJs[i] === "'") {
        break;
      } else {
        i++;
      }
    }
    const raw = bundleJs.slice(start, i);
    const head = raw.slice(0, 1400);

    try {
      if (!patchMod && head.includes('"Set"') && head.includes('"Ver"')) {
        const parsed = JSON.parse(unescapeJsSingleQuoted(raw));
        if (parsed && !Array.isArray(parsed) && parsed.Set && parsed.Ver) {
          patchMod = parsed;
        }
      } else if (!compsMod && head.includes('"playstyle"') && head.includes('"synergy"')) {
        const parsed = JSON.parse(unescapeJsSingleQuoted(raw));
        if (Array.isArray(parsed) && parsed[0]?.playstyle) {
          compsMod = parsed;
        }
      } else if (!champsMod && head.includes('"game_id"') && head.includes('"origin"')) {
        const parsed = JSON.parse(unescapeJsSingleQuoted(raw));
        if (Array.isArray(parsed) && parsed[0]?.game_id !== undefined) {
          champsMod = parsed;
        }
      } else if (!itemsMod && head.includes('"shadow_name"') && head.includes('"tier_up"')) {
        const parsed = JSON.parse(unescapeJsSingleQuoted(raw));
        if (Array.isArray(parsed) && parsed[0]?.shadow_name !== undefined) {
          itemsMod = parsed;
        }
      }
    } catch {
      // Ignore unrelated or malformed JSON modules
    }

    if (patchMod && compsMod && champsMod && itemsMod) break;
    pos = i + 1;
  }

  if (!patchMod || !compsMod || !champsMod || !itemsMod) {
    throw new Error(
      `Failed to locate all required TFTactics datasets (patch=${!!patchMod}, comps=${!!compsMod}, champs=${!!champsMod}, items=${!!itemsMod})`
    );
  }

  return { patchMod, compsMod, champsMod, itemsMod };
}

export async function fetchFreshComps() {
  const pageRes = await fetch(TFTACTICS_URL, {
    headers: {
      'User-Agent': 'TFT-Foldable-Companion/1.0 (+https://tftactics.gg/tierlist/team-comps/)',
      'Accept': 'text/html',
    },
  });
  if (!pageRes.ok) {
    throw new Error(`Failed to fetch tftactics.gg HTML (${pageRes.status})`);
  }
  const html = await pageRes.text();
  const chunkMatch = html.match(/\/static\/js\/main\.[a-f0-9]+\.chunk\.js/);
  if (!chunkMatch) {
    throw new Error('Could not locate main Webpack chunk URL in tftactics.gg HTML');
  }
  const chunkPath = chunkMatch[0];
  const chunkUrl = TFTACTICS_ORIGIN + chunkPath;

  const jsRes = await fetch(chunkUrl, {
    headers: {
      'User-Agent': 'TFT-Foldable-Companion/1.0',
    },
  });
  if (!jsRes.ok) {
    throw new Error(`Failed to fetch TFTactics bundle (${jsRes.status})`);
  }
  const bundleJs = await jsRes.text();
  const { patchMod, compsMod, champsMod, itemsMod } = extractTargetModules(bundleJs);

  const activeSet = Number(patchMod.Set);
  const patchVersion = String(patchMod.Ver || '');

  // Build champion lookup for active set
  const setChamps = champsMod.filter((c) => Array.isArray(c.set) && c.set.includes(activeSet));
  const champByName = new Map();
  const champByNorm = new Map();
  const champions = {};

  for (const c of setChamps) {
    const clean = {
      name: c.name,
      cost: Number(c.cost) || 1,
      origin: Array.isArray(c.origin) ? c.origin : [],
      type: Array.isArray(c.type) ? c.type : [],
      unlock: c.unlock ? String(c.unlock).trim() : null,
      recommendedItems: Array.isArray(c.items) ? c.items : [],
      img: champImageUrl(c.name, activeSet),
      fallbackImg: champFallbackImageUrl(c.name),
    };
    champByName.set(c.name, clean);
    champByNorm.set(normalizeKey(c.name), clean);
    champions[c.name] = clean;
  }

  function resolveChampName(rawName) {
    if (!rawName) return null;
    if (champByName.has(rawName)) return rawName;
    const hit = champByNorm.get(normalizeKey(rawName));
    return hit ? hit.name : rawName;
  }

  // Build items lookup (standard items prioritized over shadow/radiant duplicates)
  const itemByName = new Map();
  const items = {};
  for (const it of itemsMod) {
    if (it.shadow || it.radiant) continue;
    const clean = {
      name: it.name,
      isComponent: Array.isArray(it.into) && it.into.length > 0 && (!it.combine || it.combine.length === 0),
      combine: Array.isArray(it.combine) ? it.combine : [],
      bonus: Array.isArray(it.bonus) ? it.bonus.join(' ') : '',
      img: itemImageUrl(it.name),
    };
    itemByName.set(it.name, clean);
    items[it.name] = clean;
  }

  // Filter & normalize active-set team comps
  const rawComps = compsMod.filter((c) => Array.isArray(c.set) && c.set.includes(activeSet));

  const comps = rawComps.map((raw) => {
    const tierNum = Number(raw.tier) || 2;
    const tierLetter = TIER_MAP[tierNum] || 'A';

    const earlyComp = (Array.isArray(raw.mid) ? raw.mid : [])
      .map(resolveChampName)
      .filter(Boolean);

    const finalComp = (Array.isArray(raw.characters) ? raw.characters : []).map((u) => {
      const name = resolveChampName(u.name);
      const pos = parseHexPosition(u.position);
      const unitItems = Array.isArray(u.items) ? u.items : [];
      return {
        name,
        level: Number(u.level) || 2,
        items: unitItems,
        pos,
      };
    });

    // Mid-comp 3-cost ("blue") units:
    // 1. 3-cost units from finalComp that aren't already in earlyComp
    // 2. If none, check 3-cost units already in earlyComp or swap-in options
    const earlySet = new Set(earlyComp);
    const blueFinalNotEarly = [];
    const blueInEarly = [];
    for (const u of finalComp) {
      const info = champByName.get(u.name);
      if (info && info.cost === 3) {
        if (!earlySet.has(u.name)) blueFinalNotEarly.push(u.name);
        else blueInEarly.push(u.name);
      }
    }

    const options = (Array.isArray(raw.replacements) ? raw.replacements : []).map((rep) => {
      const rawOut = Array.isArray(rep.out) ? rep.out : [];
      const rawIn = Array.isArray(rep.in) ? rep.in : [];
      const isLv9 =
        rawOut.length === 0 || rawOut.every((x) => /^lv\.?\s*\d+/i.test(String(x).trim()));
      return {
        type: isLv9 ? 'lv9' : 'swap',
        label: isLv9 ? 'LV. 9' : 'Swap',
        out: isLv9 ? [] : rawOut.map(resolveChampName).filter(Boolean),
        in: rawIn.map(resolveChampName).filter(Boolean),
      };
    });

    // Collect 3-cost swap options as fallback if finalComp has no 3-cost
    const blueSwaps = [];
    if (blueFinalNotEarly.length === 0 && blueInEarly.length === 0) {
      for (const opt of options) {
        for (const name of opt.in) {
          const info = champByName.get(name);
          if (info && info.cost === 3 && !blueSwaps.includes(name)) {
            blueSwaps.push(name);
          }
        }
      }
    }

    const midBlueUnits = blueFinalNotEarly.length > 0
      ? blueFinalNotEarly
      : blueInEarly.length > 0
        ? blueInEarly
        : blueSwaps;

    // Flatten core completed items & compute total base component counts
    const completedItems = [];
    const componentCounts = {};
    for (const u of finalComp) {
      for (const itemName of u.items) {
        completedItems.push({ item: itemName, holder: u.name });
        const itemInfo = itemByName.get(itemName);
        if (itemInfo && itemInfo.combine.length > 0) {
          for (const compName of itemInfo.combine) {
            componentCounts[compName] = (componentCounts[compName] || 0) + 1;
          }
        }
      }
    }

    const baseComponents = Object.entries(componentCounts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));

    const traits = (Array.isArray(raw.synergy) ? raw.synergy : []).map((s) => ({
      name: s.name,
      type: s.type || 'Trait',
      count: Number(s.count) || 1,
      rank: String(s.rank || 'bronze').toLowerCase(),
      img: traitImageUrl(s.name),
    }));

    const carousel = (Array.isArray(raw.carrousel) ? raw.carrousel : []).map((step) => ({
      component: step.component,
      item: step.item,
      shadow: Boolean(step.shadow),
    }));

    return {
      id: slugify(raw.name),
      name: raw.name,
      tier: tierLetter,
      tierNum,
      tierUp: Boolean(raw.tier_up),
      tierDown: Boolean(raw.tier_down),
      playstyle: raw.playstyle || '',
      description: raw.description || '',
      earlyComp,
      midBlueUnits,
      finalComp,
      completedItems,
      baseComponents,
      traits,
      carousel,
      options,
    };
  });

  // Sort identically to tftactics.gg: Tier ascending (S -> A -> B), then alphabetical by name
  comps.sort((a, b) => a.tierNum - b.tierNum || a.name.localeCompare(b.name));

  // Keep only referenced items in payload to keep response lightweight
  const usedItems = {};
  for (const c of comps) {
    for (const ci of c.completedItems) {
      if (items[ci.item]) usedItems[ci.item] = items[ci.item];
    }
    for (const bc of c.baseComponents) {
      if (items[bc.name]) usedItems[bc.name] = items[bc.name];
    }
    for (const step of c.carousel) {
      if (items[step.component]) usedItems[step.component] = items[step.component];
      if (items[step.item]) usedItems[step.item] = items[step.item];
    }
  }
  for (const champ of Object.values(champions)) {
    for (const itemName of champ.recommendedItems) {
      if (items[itemName]) usedItems[itemName] = items[itemName];
    }
  }

  return {
    meta: {
      set: activeSet,
      patch: patchVersion,
      fetchedAt: new Date().toISOString(),
      sourceUrl: TFTACTICS_URL,
      chunkPath,
      totalComps: comps.length,
    },
    comps,
    champions,
    items: usedItems,
  };
}

export async function getLiveComps({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && memoryCache.data && now - memoryCache.fetchedAt < CACHE_TTL_MS) {
    return {
      ...memoryCache.data,
      meta: { ...memoryCache.data.meta, cached: true },
    };
  }

  const fresh = await fetchFreshComps();
  memoryCache = {
    data: fresh,
    fetchedAt: now,
    chunkUrl: fresh.meta.chunkPath,
  };
  return {
    ...fresh,
    meta: { ...fresh.meta, cached: false },
  };
}
