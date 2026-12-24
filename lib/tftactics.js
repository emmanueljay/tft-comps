// Pure Web-API ESM module (works in Node 18+, Vercel Functions, Cloudflare Pages Functions, and GitHub Actions)
// Multi-source live fusion: TFTactics.gg (curated Early/Mid/Late + 4x7 Hex + Unlocks + Augments)
//                         + MetaTFT.com (40M+ ranked games AVP/Top4/Win/Pick/Deltas + Riot Set Lookup Roles & Encounters)

import { fetchMetaTftData, normKey } from './metatft.js';

const TFTACTICS_URL = 'https://tftactics.gg/tierlist/team-comps/';
const TFTACTICS_ORIGIN = 'https://tftactics.gg';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

let memoryCache = {
  data: null,
  fetchedAt: 0,
  chunkUrl: null,
};

const TIER_MAP = { 1: 'S', 2: 'A', 3: 'B', 4: 'C', 5: 'D' };

// Tactical item tags for Early Slam advisor & 3+3+2 Utility Audit
const EARLY_SLAM_ITEMS = new Set([
  'Sunfire Cape',
  "Warmog's Armor",
  'Gargoyle Stoneplate',
  'Crownguard',
  'Spirit Visage',
  'Evenshroud',
  'Ionic Spark',
  'Spear of Shojin',
  'Morellonomicon',
  'Adaptive Helm',
  "Guinsoo's Rageblade",
  'Infinity Edge',
  'Red Buff',
  'Last Whisper',
  'Bloodthirster',
  "Sterak's Gage",
  'Protector\'s Vow',
  'Steadfast Heart',
  "Nashor's Tooth",
  'Void Staff',
]);

const SHRED_ITEMS = new Set(['Ionic Spark', 'Void Staff', 'Statikk Shiv']);
const SUNDER_ITEMS = new Set(['Evenshroud', 'Last Whisper']);
const WOUND_ITEMS = new Set(['Sunfire Cape', 'Morellonomicon', 'Red Buff']);
const TANK_ITEMS = new Set([
  'Sunfire Cape',
  "Warmog's Armor",
  'Gargoyle Stoneplate',
  'Crownguard',
  'Spirit Visage',
  'Evenshroud',
  'Bramble Vest',
  "Dragon's Claw",
  "Protector's Vow",
  'Steadfast Heart',
  'Ionic Spark',
  'Adaptive Helm',
]);
const AP_ITEMS = new Set([
  'Spear of Shojin',
  'Blue Buff',
  'Jeweled Gauntlet',
  "Rabadon's Deathcap",
  "Archangel's Staff",
  "Nashor's Tooth",
  'Morellonomicon',
  'Void Staff',
  'Hextech Gunblade',
  'Adaptive Helm',
  'Ionic Spark',
]);
const AD_ITEMS = new Set([
  'Infinity Edge',
  'Deathblade',
  'Last Whisper',
  "Guinsoo's Rageblade",
  'Red Buff',
  'Giant Slayer',
  'Bloodthirster',
  "Sterak's Gage",
  "Titan's Resolve",
  'Edge of Night',
  "Kraken's Fury",
  "Striker's Flail",
  'Hand of Justice',
]);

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

function classifyPlaystyle(playstyleStr, metaLevelling) {
  const raw = String(playstyleStr || metaLevelling || '').toLowerCase();
  if (/fast\s*9|lvl?\s*9/.test(raw)) return 'fast9';
  if (/fast\s*8|lvl?\s*8/.test(raw)) return 'fast8';
  if (/slow\s*roll.*5|hyper|lvl?\s*5|lvl?\s*4/.test(raw)) return 'reroll5';
  if (/slow\s*roll.*6|lvl?\s*6/.test(raw)) return 'reroll6';
  if (/slow\s*roll.*7|lvl?\s*7/.test(raw)) return 'reroll7';
  return 'standard';
}

function computeItemTags(name, bonusText = '') {
  const tags = [];
  if (EARLY_SLAM_ITEMS.has(name)) tags.push('slam');
  if (TANK_ITEMS.has(name)) tags.push('tank');
  if (AP_ITEMS.has(name)) tags.push('ap');
  if (AD_ITEMS.has(name)) tags.push('ad');
  if (SHRED_ITEMS.has(name) || /shred/i.test(bonusText)) tags.push('shred');
  if (SUNDER_ITEMS.has(name) || /sunder/i.test(bonusText)) tags.push('sunder');
  if (WOUND_ITEMS.has(name) || /wound|burn/i.test(bonusText)) tags.push('wound');
  if (/mana/i.test(bonusText) && !TANK_ITEMS.has(name)) tags.push('mana');
  return [...new Set(tags)];
}

function computeUtilityAudit(completedItems, finalComp, champByName, metaBuilds = []) {
  let woundHolder = null;
  let shredHolder = null;
  let sunderHolder = null;
  let apScore = 0;
  let adScore = 0;

  for (const ci of completedItems) {
    if (!shredHolder && SHRED_ITEMS.has(ci.item)) shredHolder = { unit: ci.holder, item: ci.item, slot: 'core' };
    if (!sunderHolder && SUNDER_ITEMS.has(ci.item)) sunderHolder = { unit: ci.holder, item: ci.item, slot: 'core' };
    if (!woundHolder && WOUND_ITEMS.has(ci.item)) woundHolder = { unit: ci.holder, item: ci.item, slot: 'core' };
    if (AP_ITEMS.has(ci.item)) apScore++;
    if (AD_ITEMS.has(ci.item)) adScore++;
  }

  // Also inspect Secondary / Utility MetaTFT holders (e.g., Mel holding Morello + Void Staff, Gragas holding Evenshroud + Sunfire)
  for (const mb of metaBuilds) {
    for (const itemName of mb.items || []) {
      if (!shredHolder && SHRED_ITEMS.has(itemName)) shredHolder = { unit: mb.unit, item: itemName, slot: '2nd' };
      if (!sunderHolder && SUNDER_ITEMS.has(itemName)) sunderHolder = { unit: mb.unit, item: itemName, slot: '2nd' };
      if (!woundHolder && WOUND_ITEMS.has(itemName)) woundHolder = { unit: mb.unit, item: itemName, slot: '2nd' };
    }
  }

  for (const u of finalComp) {
    if (u.items.length >= 2) {
      const ch = champByName.get(u.name);
      if (ch?.roleFull) {
        if (/Magic/i.test(ch.roleFull)) apScore += 2;
        if (/Attack/i.test(ch.roleFull) && !/Tank/i.test(ch.roleFull)) adScore += 2;
      }
    }
  }

  const damageProfile =
    apScore > adScore + 1 ? 'AP' : adScore > apScore + 1 ? 'AD' : 'Mixed';

  return {
    hasShred: Boolean(shredHolder),
    hasSunder: Boolean(sunderHolder),
    hasWound: Boolean(woundHolder),
    shredHolder,
    sunderHolder,
    woundHolder,
    damageProfile,
  };
}

function classifyMetaBuilds(rawBuilds, finalComp, champByName, resolveChampName, resolveItemName) {
  const coreItemized = new Set(finalComp.filter((u) => u.items.length >= 2).map((u) => normKey(u.name)));
  let hasMainCarry = false;
  let hasMainTank = false;

  const list = rawBuilds.map((b) => {
    const unit = resolveChampName(b.unit);
    const items = (b.items || []).map(resolveItemName).filter(Boolean);
    const ch = champByName.get(unit);
    const isTank = ch?.role === 'Tank';
    const isCore = coreItemized.has(normKey(unit));

    let roleTag = '2nd / Utility';
    let order = 3;
    if (isTank && !hasMainTank && (isCore || (b.itemizedSharePct ?? 50) >= 25)) {
      roleTag = 'Main Tank';
      hasMainTank = true;
      order = 2;
    } else if (!isTank && !hasMainCarry && (isCore || (b.itemizedSharePct ?? 50) >= 25)) {
      roleTag = 'Main Carry';
      hasMainCarry = true;
      order = 1;
    } else if (isTank) {
      roleTag = '2nd Tank / Util';
      order = 4;
    } else {
      const hasUtil = items.some((i) => WOUND_ITEMS.has(i) || SHRED_ITEMS.has(i) || SUNDER_ITEMS.has(i));
      roleTag = hasUtil ? '2nd · Utility' : '2nd Carry';
      order = 3;
    }

    return {
      unit,
      items,
      roleTag,
      order,
      emblemNote: b.emblemNote || null,
      avp: b.avp,
      delta: b.delta,
      count: b.count,
      itemizedSharePct: b.itemizedSharePct ?? null,
    };
  });

  list.sort((a, b) => a.order - b.order || b.count - a.count);
  return list.map(({ order, ...rest }) => rest);
}

function deriveMidComp(earlyComp, finalComp, champByName) {
  // Construct a clean 6-7 unit mid-game transition board:
  // Keep surviving early units + add 2g/3g final units + core tank/carry holders
  const seen = new Set();
  const mid = [];
  const finalNames = new Set(finalComp.map((u) => u.name));

  // 1. Units present in BOTH early & final (stay on board!)
  for (const name of earlyComp) {
    if (finalNames.has(name) && !seen.has(name)) {
      seen.add(name);
      mid.push(name);
    }
  }
  // 2. Final comp 2-cost and 3-cost bridge units
  for (const u of finalComp) {
    const ch = champByName.get(u.name);
    if (ch && (ch.cost === 2 || ch.cost === 3) && !seen.has(u.name) && mid.length < 7) {
      seen.add(u.name);
      mid.push(u.name);
    }
  }
  // 3. Remaining early units that act as temporary item holders until Lv 8
  for (const name of earlyComp) {
    if (!seen.has(name) && mid.length < 6) {
      seen.add(name);
      mid.push(name);
    }
  }
  // 4. Primary 4-cost if still under 6 units
  for (const u of finalComp) {
    const ch = champByName.get(u.name);
    if (ch && ch.cost === 4 && !seen.has(u.name) && mid.length < 6) {
      seen.add(u.name);
      mid.push(u.name);
    }
  }
  return mid.slice(0, 7);
}

function autoPlaceUnitsByRole(units, champByName) {
  // Deterministic tactical 4x7 placement for MetaTFT-discovered emerging comps
  const tanks = [];
  const melee = [];
  const backline = [];

  for (const u of units) {
    const ch = champByName.get(u.name);
    const role = ch?.role || '';
    if (role === 'Tank') tanks.push(u);
    else if (role === 'Fighter' || role === 'Assassin') melee.push(u);
    else backline.push(u);
  }

  const tankCols = [3, 2, 4, 1, 5, 0, 6];
  const meleeCols = [1, 5, 2, 4, 0, 6, 3];
  const backCols = [0, 6, 1, 5, 2, 4, 3];

  const placed = [];
  tanks.forEach((u, i) => {
    const col = tankCols[i % tankCols.length];
    const row = i < 7 ? 0 : 1;
    placed.push({ ...u, pos: { index: row * 7 + col, row, col } });
  });
  melee.forEach((u, i) => {
    const col = meleeCols[i % meleeCols.length];
    const row = 1;
    placed.push({ ...u, pos: { index: row * 7 + col, row, col } });
  });
  // Put highest-itemized backline carry in far corner (row 3, col 0 or 6)
  backline.sort((a, b) => b.items.length - a.items.length);
  backline.forEach((u, i) => {
    const col = backCols[i % backCols.length];
    const row = i < 7 ? 3 : 2;
    placed.push({ ...u, pos: { index: row * 7 + col, row, col } });
  });

  return placed;
}

function extractTargetModules(bundleJs) {
  const marker = "e.exports=JSON.parse('";
  let pos = 0;
  let patchMod = null;
  let compsMod = null;
  let champsMod = null;
  let itemsMod = null;
  let augmentsMod = null;
  const traitMods = [];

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
      } else if (!champsMod && head.includes('"origin"') && head.includes('"health"')) {
        const parsed = JSON.parse(unescapeJsSingleQuoted(raw));
        if (Array.isArray(parsed) && parsed[0]?.origin !== undefined && parsed[0]?.health !== undefined) {
          champsMod = parsed;
        }
      } else if (!itemsMod && head.includes('"shadow_name"') && head.includes('"tier_up"')) {
        const parsed = JSON.parse(unescapeJsSingleQuoted(raw));
        if (Array.isArray(parsed) && parsed[0]?.shadow_name !== undefined) {
          itemsMod = parsed;
        }
      } else if (!augmentsMod && head.includes('"tierlist"') && head.includes('"bonus"') && head.includes('"tier"')) {
        const parsed = JSON.parse(unescapeJsSingleQuoted(raw));
        if (Array.isArray(parsed) && parsed[0]?.tierlist !== undefined) {
          augmentsMod = parsed;
        }
      } else if ((head.includes('"effect"') || head.includes('"bonus"')) && head.includes('"tier_up"') && !head.includes('"shadow_name"')) {
        const parsed = JSON.parse(unescapeJsSingleQuoted(raw));
        if (Array.isArray(parsed) && parsed[0]?.name && (parsed[0]?.effect || parsed[0]?.bonus)) {
          traitMods.push(parsed);
        }
      }
    } catch {
      // Ignore unrelated or malformed JSON modules
    }

    pos = i + 1;
  }

  if (!patchMod || !compsMod || !champsMod || !itemsMod) {
    throw new Error(
      `Failed to locate all required TFTactics datasets (patch=${!!patchMod}, comps=${!!compsMod}, champs=${!!champsMod}, items=${!!itemsMod})`
    );
  }

  return { patchMod, compsMod, champsMod, itemsMod, augmentsMod: augmentsMod || [], traitMods };
}

export async function fetchFreshComps() {
  const pageRes = await fetch(TFTACTICS_URL, {
    headers: {
      'User-Agent': 'TFT-Coach-Companion/2.0 (+https://tftactics.gg/tierlist/team-comps/)',
      Accept: 'text/html',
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
    headers: { 'User-Agent': 'TFT-Coach-Companion/2.0' },
  });
  if (!jsRes.ok) {
    throw new Error(`Failed to fetch TFTactics bundle (${jsRes.status})`);
  }
  const bundleJs = await jsRes.text();
  const { patchMod, compsMod, champsMod, itemsMod, augmentsMod, traitMods } = extractTargetModules(bundleJs);

  const activeSet = Number(patchMod.Set);
  const patchVersion = String(patchMod.Ver || '');

  // Fetch MetaTFT live 40M+ ranked games data & official Riot Set lookup in parallel
  const metaTft = await fetchMetaTftData(activeSet);

  // ==================== ITEMS (ALL Set 19 Base Components & Craftable Items + MetaTFT Stats) ====================
  const itemByName = new Map();
  const itemByNorm = new Map();
  const items = {};
  for (const it of itemsMod) {
    if (it.shadow || it.radiant) continue;
    const inActiveSet = !Array.isArray(it.set) || it.set.length === 0 || it.set.includes(activeSet);
    const isComponent = Array.isArray(it.into) && it.into.length > 0 && (!it.combine || it.combine.length === 0);
    const isCraftable = Array.isArray(it.combine) && it.combine.length === 2;
    const bonusText = Array.isArray(it.bonus) ? it.bonus.join(' ') : String(it.bonus || '');
    const nk = normKey(it.name);
    const iStats = metaTft?.itemStatsByNorm?.get(nk) || null;

    const clean = {
      name: it.name,
      isComponent,
      isCraftable,
      inActiveSet,
      combine: Array.isArray(it.combine) ? it.combine : [],
      bonus: bonusText,
      tier: Number(it.tier) || 2,
      tags: computeItemTags(it.name, bonusText),
      stats: iStats,
      img: itemImageUrl(it.name),
    };
    // Prefer active-set definitions if duplicate names exist
    if (!itemByName.has(it.name) || inActiveSet) {
      itemByName.set(it.name, clean);
      itemByNorm.set(nk, clean);
      items[it.name] = clean;
    }
  }

  function resolveItemName(rawName) {
    if (!rawName) return null;
    if (itemByName.has(rawName)) return rawName;
    const hit = itemByNorm.get(normKey(rawName));
    return hit ? hit.name : rawName;
  }

  // ==================== CHAMPIONS (Set-active + Riot Roles + Skills + Consensus MetaTFT Item Deltas & Traps) ====================
  const setChamps = champsMod.filter((c) => Array.isArray(c.set) && c.set.includes(activeSet));
  const champByName = new Map();
  const champByNorm = new Map();
  const champions = {};

  for (const c of setChamps) {
    const nk = normKey(c.name);
    const roleInfo = metaTft?.unitRoleByNorm?.get(nk) || { role: 'Flex', roleFull: '', roleRule: '' };
    const rawUStats = metaTft?.unitStatsByNorm?.get(nk) || null;
    const recItems = (Array.isArray(c.items) ? c.items : []).map(resolveItemName).filter(Boolean);
    const recNormSet = new Set(recItems.map(normKey));

    let uStats = null;
    if (rawUStats) {
      // Normalize every MetaTFT item name (fixes "Hand Of Justice" -> "Hand of Justice") and mark cross-site consensus
      const bestItems = (rawUStats.bestItems || [])
        .map((bi) => {
          const resolved = resolveItemName(bi.name);
          return {
            name: resolved,
            delta: bi.delta,
            pickPct: bi.pickPct,
            avp: bi.avp,
            consensus: recNormSet.has(normKey(resolved)),
          };
        })
        .filter((bi) => Boolean(itemByName.get(bi.name)));

      const trapItems = (rawUStats.trapItems || [])
        .map((ti) => ({
          name: resolveItemName(ti.name),
          delta: ti.delta,
          pickPct: ti.pickPct,
        }))
        .filter((ti) => Boolean(itemByName.get(ti.name)));

      uStats = {
        avp: rawUStats.avp,
        top4: rawUStats.top4,
        win: rawUStats.win,
        games: rawUStats.games,
        pick: rawUStats.pick,
        isLowItemUnit: rawUStats.isLowItemUnit,
        bestItems,
        trapItems,
      };
    }

    const rawSkill = Array.isArray(c.skill) ? c.skill[0] : c.skill;
    const skill = rawSkill?.name
      ? {
          name: String(rawSkill.name),
          desc: String(rawSkill.description || '').replace(/\s+/g, ' ').trim(),
        }
      : null;

    const clean = {
      name: c.name,
      cost: Number(c.cost) || 1,
      origin: Array.isArray(c.origin) ? c.origin : [],
      type: Array.isArray(c.type) ? c.type : [],
      unlock: c.unlock ? String(c.unlock).trim() : null,
      recommendedItems: recItems,
      role: roleInfo.role,
      roleFull: roleInfo.roleFull,
      roleRule: roleInfo.roleRule,
      plannerCode:
        metaTft?.unitCodeByNorm?.get(nk) ||
        (c.game_id && /^[0-9a-f]{3}$/i.test(String(c.game_id)) ? String(c.game_id).toLowerCase() : null),
      skill,
      stats: uStats,
      img: champImageUrl(c.name, activeSet),
      fallbackImg: champFallbackImageUrl(c.name),
    };
    champByName.set(c.name, clean);
    champByNorm.set(nk, clean);
    champions[c.name] = clean;
  }

  function resolveChampName(rawName) {
    if (!rawName) return null;
    if (champByName.has(rawName)) return rawName;
    const nk = normKey(rawName);
    if (champByNorm.has(nk)) return champByNorm.get(nk).name;
    // Handle known upstream aliases/typos cleanly
    const ALIASES = {
      nunuwillump: 'nunu',
      kartus: 'karthus',
    };
    const mapped = ALIASES[nk];
    if (mapped && champByNorm.has(mapped)) return champByNorm.get(mapped).name;
    return rawName;
  }

  // ==================== TRAITS (All Active Set Traits + MetaTFT Breakpoint Stats) ====================
  const traitsCatalog = {};
  for (const mod of traitMods) {
    for (const t of mod) {
      if (Array.isArray(t.set) && !t.set.includes(activeSet)) continue;
      if (!t.name) continue;
      const bonuses = Array.isArray(t.bonus)
        ? t.bonus.map((b) => ({ count: Number(b.count) || 1, value: String(b.value || '') }))
        : [];
      const nk = normKey(t.name);
      traitsCatalog[t.name] = {
        name: t.name,
        effect: String(t.effect || '').trim(),
        bonuses,
        img: traitImageUrl(t.name),
        tierStats: metaTft?.traitStatsByNorm?.get(nk) || [],
      };
    }
  }

  // ==================== AUGMENTS (All 353 Set Augments Categorized) ====================
  const augments = augmentsMod
    .filter((a) => a && a.name && a.tier)
    .map((a) => {
      const desc = String(a.bonus || '').trim();
      const metaAug = metaTft?.augmentMetaByNorm?.get(normKey(a.name));
      let category = metaAug?.category || null;
      if (!category) {
        const text = `${a.name} ${desc}`.toLowerCase();
        if (/gold|interest|xp|reroll|level|shop/.test(text)) category = 'Econ';
        else if (/anvil|component|item|radiant|artifact|reforger|remover|gloves/.test(text)) category = 'Item';
        else if (/emblem|crest|crown|trait/.test(text)) category = 'Trait';
        else category = 'Combat';
      }
      return {
        name: a.name,
        tier: String(a.tier),
        rank: Number(a.tierlist) || 2, // 1=S, 2=A, 3=B
        category,
        desc,
      };
    })
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));

  function buildTeamPlannerCode(unitNames) {
    const uniqueCodes = [];
    const seen = new Set();
    for (const name of unitNames || []) {
      const ch = champByName.get(name);
      const code = ch?.plannerCode;
      if (!code || code.length !== 3 || seen.has(code)) continue;
      seen.add(code);
      uniqueCodes.push(code);
      if (uniqueCodes.length >= 10) break;
    }
    if (uniqueCodes.length === 0) return null;
    const padded = uniqueCodes.join('') + '000'.repeat(10 - uniqueCodes.length);
    const full = `02${padded}TFTSet${activeSet}`;
    return full.length === 32 + `TFTSet${activeSet}`.length ? full : null;
  }

  // ==================== COMPS: CURATED TFTACTICS + METATFT LIVE STATS FUSION ====================
  const rawComps = compsMod.filter((c) => Array.isArray(c.set) && c.set.includes(activeSet));
  const usedClusterIds = new Set();

  function findBestMetaCluster(finalUnits) {
    if (!metaTft?.clusters?.length) return null;
    const tSet = new Set(finalUnits.map((u) => normKey(u.name)));
    const carries = new Set(finalUnits.filter((u) => u.items.length >= 2).map((u) => normKey(u.name)));

    let best = null;
    let bestScore = 0;

    for (const cl of metaTft.clusters) {
      let inter = 0;
      for (const u of tSet) if (cl.unitNormSet.has(u)) inter++;
      const union = new Set([...tSet, ...cl.unitNormSet]).size;
      const jaccard = inter / (union || 1);

      let carryHits = 0;
      for (const c of carries) if (cl.unitNormSet.has(c)) carryHits++;
      const carryBonus = carries.size > 0 ? (carryHits / carries.size) * 0.12 : 0;
      const sampleBonus = Math.min(0.06, Math.log10(Math.max(10, cl.games)) * 0.008);
      const score = jaccard + carryBonus + sampleBonus;

      if (jaccard >= 0.5 && score > bestScore) {
        bestScore = score;
        best = cl;
      }
    }
    return best;
  }

  const comps = rawComps.map((raw) => {
    const tierNum = Number(raw.tier) || 2;
    const tierLetter = TIER_MAP[tierNum] || 'A';

    const earlyComp = (Array.isArray(raw.mid) ? raw.mid : [])
      .map(resolveChampName)
      .filter(Boolean);

    const finalComp = (Array.isArray(raw.characters) ? raw.characters : []).map((u) => {
      const name = resolveChampName(u.name);
      const pos = parseHexPosition(u.position);
      const unitItems = (Array.isArray(u.items) ? u.items : []).map(resolveItemName).filter(Boolean);
      return {
        name,
        level: Number(u.level) || 2,
        items: unitItems,
        pos,
      };
    });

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

    const midBlueUnits =
      blueFinalNotEarly.length > 0
        ? blueFinalNotEarly
        : blueInEarly.length > 0
          ? blueInEarly
          : blueSwaps;

    const midComp = deriveMidComp(earlyComp, finalComp, champByName);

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
      component: resolveItemName(step.component),
      item: resolveItemName(step.item),
      shadow: Boolean(step.shadow),
    }));

    // Match live MetaTFT 40M-game cluster stats
    const cl = findBestMetaCluster(finalComp);
    let stats = null;
    if (cl) {
      usedClusterIds.add(cl.clusterId);
      const classifiedBuilds = classifyMetaBuilds(cl.metaBuilds, finalComp, champByName, resolveChampName, resolveItemName);
      stats = {
        clusterId: cl.clusterId,
        games: cl.games,
        avp: cl.avp,
        top4: cl.top4,
        win: cl.win,
        pick: cl.pick,
        places: cl.places,
        difficulty: cl.difficulty,
        levelling: cl.levelling,
        trendDelta: cl.trendDelta,
        metaBuilds: classifiedBuilds,
        stars3: cl.stars3.map(resolveChampName),
      };
    }

    // Tactical auto-badge (Sleeper Gem vs Statistical Trap vs Rising Hot)
    let badge = null;
    if (stats && stats.games >= 30000) {
      if (stats.avp >= 4.85) badge = 'trap';
      else if (tierLetter !== 'S' && stats.avp <= 4.18) badge = 'gem';
      else if (stats.trendDelta <= -0.07) badge = 'hot';
    }

    // Collect unlockable champions present in early or final board
    const allCompChamps = [...new Set([...earlyComp, ...finalComp.map((u) => u.name)])];
    const unlocksInComp = allCompChamps
      .map((n) => champByName.get(n))
      .filter((ch) => ch && ch.unlock)
      .map((ch) => ({ name: ch.name, cost: ch.cost, unlock: ch.unlock }));

    const utilityCheck = computeUtilityAudit(completedItems, finalComp, champByName, stats?.metaBuilds || []);

    return {
      id: slugify(raw.name),
      name: raw.name,
      source: 'curated',
      tier: tierLetter,
      tierNum,
      tierUp: Boolean(raw.tier_up),
      tierDown: Boolean(raw.tier_down),
      playstyle: raw.playstyle || stats?.levelling || 'Fast 8',
      playstyleKey: classifyPlaystyle(raw.playstyle, stats?.levelling),
      description: raw.description || '',
      earlyComp,
      midBlueUnits,
      midComp,
      finalComp,
      completedItems,
      baseComponents,
      traits,
      carousel,
      options,
      stats,
      badge,
      utilityCheck,
      unlocksInComp,
      teamCode: buildTeamPlannerCode(finalComp.map((u) => u.name)),
      earlyTeamCode: buildTeamPlannerCode(earlyComp),
    };
  });

  // ==================== EMERGING METATFT S-TIER COMPS (NOT YET IN TFTACTICS!) ====================
  if (metaTft?.clusters?.length) {
    const emergingCandidates = metaTft.clusters
      .filter((cl) => !usedClusterIds.has(cl.clusterId) && cl.games >= 120000 && cl.avp <= 4.22)
      .sort((a, b) => a.avp - b.avp)
      .slice(0, 6);

    for (const cl of emergingCandidates) {
      const resolvedUnits = cl.units.map(resolveChampName).filter(Boolean);
      // Skip if >= 65% overlap with any existing comp
      const clNorm = new Set(resolvedUnits.map(normKey));
      const tooClose = comps.some((existing) => {
        const eSet = new Set(existing.finalComp.map((u) => normKey(u.name)));
        let inter = 0;
        for (const u of clNorm) if (eSet.has(u)) inter++;
        const union = new Set([...clNorm, ...eSet]).size;
        return inter / Math.max(1, union) >= 0.75;
      });
      if (tooClose || resolvedUnits.length < 5) continue;

      const buildByUnit = new Map();
      for (const b of cl.metaBuilds) {
        const uName = resolveChampName(b.unit);
        if (!buildByUnit.has(uName)) {
          buildByUnit.set(uName, b.items.map(resolveItemName).filter(Boolean).slice(0, 3));
        }
      }
      const stars3Set = new Set(cl.stars3.map(resolveChampName));
      const isReroll = /lvl\s*[567]/i.test(cl.levelling);

      const rawFinal = resolvedUnits.slice(0, 8).map((name) => ({
        name,
        level: isReroll && stars3Set.has(name) && (champByName.get(name)?.cost || 4) <= 3 ? 3 : 2,
        items: buildByUnit.get(name) || [],
        pos: null,
      }));

      const finalComp = autoPlaceUnitsByRole(rawFinal, champByName);

      // Build Early 5 from lowest-cost champions in this cluster + matching origin low-costs
      const earlyComp = [...resolvedUnits]
        .sort((a, b) => (champByName.get(a)?.cost || 5) - (champByName.get(b)?.cost || 5))
        .slice(0, 5);
      const midBlueUnits = resolvedUnits.filter((n) => champByName.get(n)?.cost === 3).slice(0, 3);
      const midComp = deriveMidComp(earlyComp, finalComp, champByName);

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

      const carousel = completedItems.slice(0, 4).map((ci) => {
        const info = itemByName.get(ci.item);
        return {
          component: info?.combine?.[0] || ci.item,
          item: ci.item,
          shadow: false,
        };
      });

      const traits = cl.traits.slice(0, 6).map((t) => ({
        name: t.name,
        type: 'Trait',
        count: t.tierIdx,
        rank: t.tierIdx >= 3 ? 'gold' : t.tierIdx === 2 ? 'silver' : 'bronze',
        img: traitImageUrl(t.name),
      }));

      const allCompChamps = [...new Set([...earlyComp, ...finalComp.map((u) => u.name)])];
      const unlocksInComp = allCompChamps
        .map((n) => champByName.get(n))
        .filter((ch) => ch && ch.unlock)
        .map((ch) => ({ name: ch.name, cost: ch.cost, unlock: ch.unlock }));

      const playstyleLabel = cl.levelling.replace(/^lvl\s*(\d)/i, 'Slow Roll ($1)');
      const id = `live-${slugify(cl.label)}-${cl.clusterId}`;

      const classifiedEmergingBuilds = classifyMetaBuilds(cl.metaBuilds, finalComp, champByName, resolveChampName, resolveItemName);
      const utilityCheck = computeUtilityAudit(completedItems, finalComp, champByName, classifiedEmergingBuilds);

      comps.push({
        id,
        name: cl.label,
        source: 'metatft',
        tier: cl.avp <= 4.15 ? 'S' : 'A',
        tierNum: cl.avp <= 4.15 ? 1 : 2,
        tierUp: true,
        tierDown: false,
        playstyle: playstyleLabel,
        playstyleKey: classifyPlaystyle(playstyleLabel, cl.levelling),
        description: `Auto-discovered live MetaTFT S-tier line (${(cl.games / 1000).toFixed(0)}k+ games, ${cl.avp} AVP, ${cl.top4}% Top 4, ${cl.win}% Win). Positioning auto-arranged by Set ${activeSet} combat roles.`,
        earlyComp,
        midBlueUnits,
        midComp,
        finalComp,
        completedItems,
        baseComponents,
        traits,
        carousel,
        options: [],
        stats: {
          clusterId: cl.clusterId,
          games: cl.games,
          avp: cl.avp,
          top4: cl.top4,
          win: cl.win,
          pick: cl.pick,
          places: cl.places,
          difficulty: cl.difficulty,
          levelling: cl.levelling,
          trendDelta: cl.trendDelta,
          metaBuilds: classifiedEmergingBuilds,
          stars3: cl.stars3.map(resolveChampName),
        },
        badge: 'emerging',
        utilityCheck,
        unlocksInComp,
        teamCode: buildTeamPlannerCode(finalComp.map((u) => u.name)),
        earlyTeamCode: buildTeamPlannerCode(earlyComp),
      });
    }
  }

  // Default sort: Tier ascending (S -> A -> B), then best live AVP, then name
  comps.sort((a, b) => {
    if (a.tierNum !== b.tierNum) return a.tierNum - b.tierNum;
    const avpA = a.stats?.avp ?? 4.55;
    const avpB = b.stats?.avp ?? 4.55;
    if (avpA !== avpB) return avpA - avpB;
    return a.name.localeCompare(b.name);
  });

  // Include ALL active-set base components + craftable items + any referenced item so Item Matrix works 100%
  const keptItems = {};
  for (const it of Object.values(items)) {
    if (it.inActiveSet && (it.isComponent || it.isCraftable)) {
      keptItems[it.name] = it;
    }
  }
  for (const c of comps) {
    for (const ci of c.completedItems) if (items[ci.item]) keptItems[ci.item] = items[ci.item];
    for (const bc of c.baseComponents) if (items[bc.name]) keptItems[bc.name] = items[bc.name];
    for (const step of c.carousel) {
      if (items[step.component]) keptItems[step.component] = items[step.component];
      if (items[step.item]) keptItems[step.item] = items[step.item];
    }
    for (const mb of c.stats?.metaBuilds || []) {
      for (const itemName of mb.items) if (items[itemName]) keptItems[itemName] = items[itemName];
    }
  }
  for (const champ of Object.values(champions)) {
    for (const itemName of champ.recommendedItems) {
      if (items[itemName]) keptItems[itemName] = items[itemName];
    }
    for (const bi of champ.stats?.bestItems || []) {
      if (items[bi.name]) keptItems[bi.name] = items[bi.name];
    }
    for (const ti of champ.stats?.trapItems || []) {
      if (items[ti.name]) keptItems[ti.name] = items[ti.name];
    }
  }

  const matchedCount = comps.filter((c) => c.stats).length;
  const emergingCount = comps.filter((c) => c.source === 'metatft').length;

  return {
    meta: {
      set: activeSet,
      patch: patchVersion,
      fetchedAt: new Date().toISOString(),
      sourceUrl: TFTACTICS_URL,
      chunkPath,
      sources: metaTft ? ['tftactics.gg', 'metatft.com'] : ['tftactics.gg'],
      metaTftGames: metaTft?.totalGames || 0,
      metaTftUpdated: metaTft?.updated || null,
      totalComps: comps.length,
      matchedComps: matchedCount,
      emergingComps: emergingCount,
    },
    comps,
    champions,
    items: keptItems,
    traits: traitsCatalog,
    augments,
    encounters: metaTft?.encounters || [],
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
