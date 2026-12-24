// Exact Set 19 (Prismatic Tour) TFT Mechanics, Rolling Math, Stage Coaching Engine, and Mastery Reference

export const SET_BAG_SIZES = { 1: 30, 2: 25, 3: 18, 4: 10, 5: 9 };
export const SET_UNIQUE_POOL_COUNTS = { 1: 14, 2: 14, 3: 14, 4: 13, 5: 9 }; // Standard Set 19 non-locked baseline

// Verified Set 19 Official Shop Odds per Level (1-cost to 5-cost, percentages)
export const SET_SHOP_ODDS = {
  1: [100, 0, 0, 0, 0],
  2: [100, 0, 0, 0, 0],
  3: [75, 25, 0, 0, 0],
  4: [55, 30, 15, 0, 0],
  5: [45, 33, 20, 2, 0],
  6: [30, 40, 25, 5, 0],
  7: [16, 30, 43, 10, 1],
  8: [15, 20, 32, 30, 3],
  9: [10, 17, 25, 33, 15],
  10: [5, 10, 20, 40, 25],
};

export const SET_XP_TABLE = [
  { from: 2, to: 3, xp: 2, total: 4 },
  { from: 3, to: 4, xp: 6, total: 10 },
  { from: 4, to: 5, xp: 10, total: 20 },
  { from: 5, to: 6, xp: 20, total: 40 },
  { from: 6, to: 7, xp: 36, total: 76 },
  { from: 7, to: 8, xp: 60, total: 136 },
  { from: 8, to: 9, xp: 68, total: 204 },
  { from: 9, to: 10, xp: 68, total: 272 },
];

export const STAGE_BASE_DAMAGE = [
  { stage: '1', dmg: 0 },
  { stage: '2', dmg: 2 },
  { stage: '3', dmg: 6 },
  { stage: '4', dmg: 7 },
  { stage: '5', dmg: 10 },
  { stage: '6', dmg: 12 },
  { stage: '7', dmg: 17 },
  { stage: '8+', dmg: 150 },
];

export const GAME_STAGES = [
  { id: '1-4', label: '1-4', phase: 'Start' },
  { id: '2-1', label: '2-1', phase: 'Start' },
  { id: '2-5', label: '2-5', phase: 'Early' },
  { id: '3-2', label: '3-2', phase: 'Mid' },
  { id: '3-5', label: '3-5', phase: 'Mid' },
  { id: '4-1', label: '4-1', phase: 'Pivot' },
  { id: '4-2', label: '4-2', phase: 'Late' },
  { id: '5-1', label: '5-1+', phase: 'Cap' },
];

export function getStageCoachAdvice(comp, stageId) {
  const pk = comp?.playstyleKey || 'fast8';
  const contested = (comp?.stats?.pick || 0) >= 0.30;
  const contestedNote = contested
    ? `⚠️ High lobby contest (${comp.stats.pick}/lobby) — scout on 3-1 & 4-1; roll 1 round early if 2+ others contest!`
    : comp?.stats?.pick && comp.stats.pick <= 0.14
      ? `💎 Low contest (${comp.stats.pick}/lobby) — uncontested pool gives much cheaper rolldowns.`
      : `Scout 3-1 & 4-1 to verify your carry pool is open.`;

  const unlockAlert =
    comp?.unlocksInComp?.length > 0
      ? `🔒 Unlocks needed: ${comp.unlocksInComp.map((u) => u.name).join(', ')} (check quest box below!).`
      : '';

  const scripts = {
    fast8: {
      '1-4': { lv: 3, gold: '0–10g', keyCost: 1, action: 'Hold pairs & flexible frontline. Never roll or buy XP. Identify 1 slammable tank/carry item.' },
      '2-1': { lv: 4, gold: '0–10g', keyCost: 2, action: 'Strong board? Level to 4 & slam 1 flexible item to win-streak. Weak opener? Stay Lv 3, hit 10g interest, clean 5-loss streak.' },
      '2-5': { lv: 5, gold: '10–30g', keyCost: 2, action: 'Win-streaking? Push Lv 5 to protect streak. Loss-streaking? Stay Lv 4 & push 30–40g into Krugs (2-7).' },
      '3-2': { lv: 6, gold: '40–50g', keyCost: 3, action: 'Level to 6 + pick Augment #2 (prefer Combat!). Roll lightly (max 10–15g) ONLY if you have 3+ pairs or are bleeding under 65 HP.' },
      '3-5': { lv: 7, gold: '40–50g', keyCost: 4, action: 'Push Lv 7 if you keep 30g+ (or wait until 4-1). Do NOT roll heavily at Lv 7 (only 10% 4-cost odds!). Prep item holder to sell.' },
      '4-1': { lv: 7, gold: '50g+', keyCost: 4, action: contested ? 'CONTESTED LINE: Consider leveling to 8 & rolling NOW on 4-1 to beat the lobby to the 10-copy 4-cost pool!' : 'Hold 50g+ economy. Plan your exact 8-unit pivot board & clear bench clutter for next round.' },
      '4-2': { lv: 8, gold: '35–45g roll', keyCost: 4, action: 'FAST 8 ROLLDOWN! Level to 8 first, pick Combat Augment #3, then roll down to 10–20g for 2★ 4-cost Carry + 2★ Main Tank. Transfer items!' },
      '5-1': { lv: 9, gold: 'Save → Lv 9', keyCost: 5, action: 'Stable & > 35 HP? Rebuild to 50g → push Lv 9 on 5-2/5-5 for 5-cost cap. Below 30 HP? Roll to 0g on Lv 8 to secure Top 4!' },
    },
    fast9: {
      '1-4': { lv: 3, gold: '10g goal', keyCost: 1, action: 'Prioritize pure Econ / Win-streak tempo. Fast 9 requires extra gold (Econ Augment or Rich Encounter).' },
      '2-1': { lv: 4, gold: '10g+', keyCost: 2, action: 'Take an Econ/XP Augment on 2-1 if offered. Slam universal tank/carry items to preserve 75+ HP.' },
      '2-5': { lv: 5, gold: '20–30g', keyCost: 2, action: 'Play strongest upgraded board; never roll! Protect streak into 2-7 Krugs.' },
      '3-2': { lv: 6, gold: '50g', keyCost: 3, action: 'Level to 6 with 50g intact. Zero rolling — bleed a little HP if needed to keep max interest.' },
      '3-5': { lv: 7, gold: '50g', keyCost: 4, action: 'Level to 7 above 40–50g. Put your late-game carry items on a strong 2★ 2g/3g item holder.' },
      '4-1': { lv: 8, gold: '40–50g', keyCost: 4, action: 'Level to 8 on 4-1/4-2. Roll JUST enough (10–15g max) to stabilize with 1★ 4-costs or strong frontline — save gold for 9!' },
      '4-2': { lv: 8, gold: '40–50g', keyCost: 5, action: 'Pick a strong Combat Augment #3 so your Lv 9 board wins out. If under 45 HP, abandon Fast 9 and stabilize on Lv 8!' },
      '5-1': { lv: 9, gold: '40g+ roll', keyCost: 5, action: 'FAST 9 ALL-IN (4-5 or 5-1/5-2)! Push Lv 9 (15% 5-cost odds), roll down for 2★ 5-costs & capstone 7-costs, move items!' },
    },
    reroll5: {
      '1-4': { lv: 3, gold: 'Hold 1g', keyCost: 1, action: 'Buy every copy of your 1-cost carry & tank. NEVER buy XP! Make 10g interest as early as possible.' },
      '2-1': { lv: 3, gold: '10g+', keyCost: 1, action: 'Do NOT level to 4! Natural loss-streak is fine (carousel priority for BiS carry items + 55% 1-cost odds at Lv 4).' },
      '2-5': { lv: 4, gold: '30g+', keyCost: 1, action: 'Keep zero XP bought. Hold all target 1-costs & early trait units; enter 2-7 Krugs at 40–50g.' },
      '3-2': { lv: 5, gold: '50g slow', keyCost: 1, action: 'Tip: Roll on 3-1 at Lv 4 (55% 1g odds) down to ~32g if 6+ copies! Otherwise Slow Roll > 50g at Lv 5 (45% 1g odds) until 3★.' },
      '3-5': { lv: 5, gold: '50g → send', keyCost: 1, action: 'Finish your 3★ 1-costs before Stage 4! Once you have 7+ copies, roll down to 20g to spike immediately.' },
      '4-1': { lv: 6, gold: 'Push XP', keyCost: 2, action: 'Once 3★ core hits, stop rolling and push levels (Lv 6 → Lv 7) to add defensive traits & utility.' },
      '4-2': { lv: 7, gold: '30–50g', keyCost: 3, action: 'Take a strong Combat Augment #3 so your 3★ 1-cost scales past Stage 4 4-cost boards!' },
      '5-1': { lv: 8, gold: 'Cap Lv 8/9', keyCost: 4, action: 'Push Lv 8 to complete final synergies + Shred/Sunder + Anti-Heal. Scout & mirror-position every round!' },
    },
    reroll6: {
      '1-4': { lv: 3, gold: '0–10g', keyCost: 2, action: 'Hold pairs of your core 2-cost carry/tank & matching opener traits. Look for carry components.' },
      '2-1': { lv: 4, gold: '10g', keyCost: 2, action: 'Standard tempo or clean loss-streak into 50g. Check if your 2-cost carry needs a Set 19 Unlock quest (e.g., Ashe)!' },
      '2-5': { lv: 5, gold: '20–30g', keyCost: 2, action: 'Build toward 50g cleanly. Slam core carry/tank items if win-streaking; avoid rolling before Lv 6.' },
      '3-2': { lv: 6, gold: '50g slow', keyCost: 2, action: 'LEVEL 6 SLOW ROLL! Hit Lv 6 (40% 2-cost odds — peak!). Roll ONLY excess gold above 50g every turn for your 3★ 2-costs.' },
      '3-5': { lv: 6, gold: '50g slow', keyCost: 2, action: 'Keep slow-rolling above 50g at Lv 6. Pick up 3-cost core pairs along the way. Scout if contested!' },
      '4-1': { lv: 6, gold: 'Send it!', keyCost: 2, action: '7+ copies of your 2-cost carry or < 45 HP? Roll down to 10–20g NOW to hit 3★ before Fast 8 boards spike on 4-2!' },
      '4-2': { lv: 7, gold: 'Push XP', keyCost: 3, action: 'Once 3★ carry hits, push Lv 7 → Lv 8 to slot final traits & 4-cost tanks. Take a Combat Augment #3!' },
      '5-1': { lv: 8, gold: 'Cap Lv 8/9', keyCost: 4, action: 'Finalize Lv 8 board (or push Lv 9 if healthy) with utility/5-cost cap. Swap carry sides every round!' },
    },
    reroll7: {
      '1-4': { lv: 3, gold: '0–10g', keyCost: 3, action: 'Play strongest early board or clean econ. Finding an early 3-cost copy from Stage 1/2 orbs is your green light!' },
      '2-1': { lv: 4, gold: '10g', keyCost: 3, action: 'Slam 1 flexible carry or tank item to preserve HP so you reach Lv 7 healthy with 50g.' },
      '2-5': { lv: 5, gold: '20–30g', keyCost: 3, action: 'Protect your streak into Krugs (2-7); do NOT roll at Lv 5.' },
      '3-2': { lv: 6, gold: '40–50g', keyCost: 3, action: 'Level to 6 + pick Augment #2. Roll lightly ONLY if bleeding heavily; save economy to hit Lv 7 with 50g.' },
      '3-5': { lv: 7, gold: '50g slow', keyCost: 3, action: 'LEVEL 7 SLOW ROLL! Push Lv 7 on 3-5 or 4-1 (43% 3-cost odds — peak!). Slow roll above 50g for your 3★ 3-cost carry & tank.' },
      '4-1': { lv: 7, gold: '50g slow', keyCost: 3, action: 'Stabilize with 2★ 3-cost carry + 2★ frontline. Keep slow-rolling > 50g while holding pairs.' },
      '4-2': { lv: 7, gold: 'Slow → Send', keyCost: 3, action: 'Take Combat Augment #3! If you hold 6–7 copies OR drop under 35 HP, send it to 10–20g to finish 3★ now.' },
      '5-1': { lv: 8, gold: 'Push Lv 8', keyCost: 4, action: 'Once 3★ hits, level to 8 to slot your final 4-cost/5-cost synergy piece & counter-position top 4!' },
    },
  };

  const table = scripts[pk] || scripts.fast8;
  const step = table[stageId] || table['3-2'];
  const odds = SET_SHOP_ODDS[step.lv] || SET_SHOP_ODDS[8];
  const keyOdd = odds[step.keyCost - 1] ?? 0;

  return {
    ...step,
    odds,
    keyOdd,
    contestedNote,
    unlockAlert,
  };
}

// Exact Rolling Probability & Expected Gold Calculator (Hypergeometric approximation per shop)
export function calculateRollOdds({ level = 8, cost = 4, copiesOwned = 0, copiesScouted = 0, targetCopies = 3 }) {
  const oddsRow = SET_SHOP_ODDS[level] || SET_SHOP_ODDS[8];
  const tierProb = (oddsRow[cost - 1] || 0) / 100;
  const bagSize = SET_BAG_SIZES[cost] || 10;
  const uniqueUnits = SET_UNIQUE_POOL_COUNTS[cost] || 13;

  const needed = Math.max(0, targetCopies - copiesOwned);
  const remainingTarget = Math.max(0, bagSize - copiesOwned - copiesScouted);
  // Approximate total copies of this cost remaining in lobby pool
  const avgOtherTaken = Math.round(uniqueUnits * (level >= 8 ? 1.8 : level >= 6 ? 1.1 : 0.4));
  const totalTierPool = Math.max(remainingTarget + 1, uniqueUnits * bagSize - copiesOwned - copiesScouted - avgOtherTaken);

  if (needed === 0) {
    return { needed: 0, remainingTarget, impossible: false, perShopHitPct: 100, expectedGold: 0, safeGold85: 0, tierOddPct: oddsRow[cost - 1] || 0 };
  }
  if (remainingTarget < needed || tierProb <= 0) {
    return { needed, remainingTarget, impossible: true, perShopHitPct: 0, expectedGold: Infinity, safeGold85: Infinity, tierOddPct: oddsRow[cost - 1] || 0 };
  }

  // Per-slot probability for first needed copy
  const pSlotFirst = tierProb * (remainingTarget / totalTierPool);
  const perShopHitPct = Number(((1 - Math.pow(1 - pSlotFirst, 5)) * 100).toFixed(1));

  // Sum expected rolls across each remaining copy needed (decreasing remainingTarget by 1 each hit)
  let expectedRolls = 0;
  let varianceRolls = 0;
  for (let k = 0; k < needed; k++) {
    const remK = Math.max(1, remainingTarget - k);
    const poolK = Math.max(remK, totalTierPool - k);
    const pSlotK = tierProb * (remK / poolK);
    const pShopK = 1 - Math.pow(1 - pSlotK, 5);
    const meanK = 1 / Math.max(0.0001, pShopK);
    expectedRolls += meanK;
    varianceRolls += (1 - pShopK) / Math.max(0.0001, pShopK * pShopK);
  }

  const buyGold = needed * cost;
  const expectedGold = Math.round(expectedRolls * 2 + buyGold);
  // 85% confidence (~mean + 1.05 * SD for sum of geometrics, skewed right -> ~1.15 * SD)
  const safeGold85 = Math.round((expectedRolls + 1.15 * Math.sqrt(varianceRolls)) * 2 + buyGold);

  return {
    needed,
    remainingTarget,
    impossible: false,
    perShopHitPct,
    expectedGold,
    safeGold85,
    tierOddPct: oddsRow[cost - 1] || 0,
  };
}

// Curated Digestible Mastery Data for the In-App Coach Playbook
export const GOLDEN_LAWS = [
  { n: '01', title: 'HP, Gold & Time are ONE currency', body: 'Early HP is cheap (Stage 2 base = 2 dmg). Bleeding to hit 50g fast is fine; bleeding while holding 30g + 4 loose components goes 8th.' },
  { n: '02', title: 'Never sit on 3+ loose components', body: 'BiS is a myth. Slam flexible tank/utility items (Sunfire, Warmog, Gargoyle, Crownguard, Evenshroud, Spark, Shojin, Red Buff) by 2-2 to save 25+ HP.' },
  { n: '03', title: 'Never mixed-streak (W-L-W-L) Stage 2', body: 'Either commit to 5-win tempo (Lv 4 @ 2-1, Lv 5 @ 2-5, slam) OR clean 5-loss econ (no leveling, hit 10/20/30g fast, still kill 1–2 units).' },
  { n: '04', title: 'Enforce the "3 + 3 + 2" Item Hierarchy', body: 'First 6 items: 3 pure DPS on Main Carry + 3 pure Tank on Main Tank. Slam Sunfire early on Main Tank, then move Anti-Heal (Morello/Red) & Shred (Void/Spark) onto a 2nd AoE Caster late!' },
  { n: '05', title: 'Follow the "1 Econ + 2 Combat" Augment Rule', body: 'Taking 2–3 Econ augments makes you rich on Stage 4—and then you lose every Stage 5 fight because opponents took 2 Combat augments.' },
  { n: '06', title: 'Frontline > Backline in Stages 2–4', body: 'A 2★ tank with 2 items buys your 1★ carry 8 extra seconds of DPS. Never put all resources into a carry behind a 1★ paper frontline.' },
  { n: '07', title: 'Never die with 50 gold', body: 'Under 30 HP on Stage 4/5 and unstable? Roll to 0–10g on Lv 8 to scrape a 4th. One 8th erases three 3rd-place games.' },
  { n: '08', title: 'Respect the 10-copy 4-Cost Pool', body: 'Only 10 copies of each 4-cost exist lobby-wide. Scout on 3-1 & 4-1; if 2 players contest your line, roll early on 4-1 or pivot.' },
  { n: '09', title: 'Same-Side your Shred / Sunder', body: 'Put Ionic Spark / Evenshroud / Last Whisper on the SAME side as your main carry so they melt the first tank 30% faster.' },
  { n: '10', title: 'Use the 3-Player Matchmaking Pool', body: 'With 8 players alive, you cannot fight your last 4 opponents. Scout ONLY the 3 crossed-sword players & swap carry sides at 0:03!' },
];

export const ROLE_RULES_REFERENCE = [
  { role: 'Tank', mana: '5 / atk + Mana from DMG', passive: 'Higher aggro priority', tip: 'Solo-frontline mega-tanks cast twice as fast from focus fire!' },
  { role: 'Fighter', mana: '10 / atk', passive: '+5–30% AS (scales by Stage)', tip: 'Start in Row 2 or flank so they ramp without eating opening burst.' },
  { role: 'Assassin', mana: '10 / atk', passive: '-15% dmg from non-targets · Low aggro', tip: 'Ignores AoE splash; isolate them onto enemy backline corners.' },
  { role: 'Marksman', mana: '10 / atk', passive: 'Pure ranged DPS', tip: 'Multiply Base AD × Attack Speed × Crit/Amp; protect from CC.' },
  { role: 'Caster', mana: '7 / atk + 2 Mana/sec', passive: 'Passive regen (stops when stunned!)', tip: 'Prioritize Mana Regen (Shojin/Blue/Adaptive) + AP + Spell Crit (JG).' },
  { role: 'Specialist', mana: 'Unique', passive: 'Champion-specific resource', tip: 'Tap champion portrait to read their exact custom ability.' },
];

export const SET19_7COSTS = [
  { name: 'Baron Nashor', lv: 'Any Lv', quest: 'Collect all 5 Mystical Instruments + deal 60,000 damage with your strongest Malzahar.', tip: 'Itemize Malzahar early (Shojin + AP). Takes 2 team slots!' },
  { name: 'Rakan', lv: 'Lv 8+', quest: 'Win 4 combats in a row AND lose 3 combats in a row while Level 8+.', tip: 'Only attempt with high HP entering Stage 4/5 so the 3-loss sequence is safe.' },
  { name: 'Smeech', lv: 'Lv 9+', quest: 'Activate 9 or more non-unique traits simultaneously in player combat.', tip: 'Build a wide Jazz / splash-trait web at Level 9; Emblems accelerate this.' },
  { name: 'Sona', lv: 'Lv 10+', quest: 'Have Collab champions get inspired 20 times in player combat.', tip: 'Extreme Fast 10 win-con — needs Econ Encounter + 2-1 Econ Augment.' },
];

export const RANK_DRILLS = [
  { range: 'Iron → Gold', leak: 'Holding 4 components, rolling on Stage 3, forcing 1 comp.', drill: 'Slam 1 flexible item before 2-3 every game. Do NOT press D before 3-2.' },
  { range: 'Gold → Plat', leak: 'Mixed streaking (W-L-W-L) and messy economy.', drill: 'Hit 50g by 3-2 (or 5-win streak) for 10 straight games. Master 1 AD, 1 AP, 1 Reroll.' },
  { range: 'Plat → Emerald', leak: 'Paper 1★ frontline & blind Fast 8 with 0g left.', drill: 'Build 3 tank items alongside carry. Roll 10g on 3-2 if you hold 3+ pairs.' },
  { range: 'Emerald → Dia', leak: 'Greeding for 1st instead of taking Top 4; ignoring contested pools.', drill: 'Scout 3-1 & 4-1. If 2+ contest, roll on 4-1 or pivot. Never die with > 20g.' },
  { range: 'Dia → Master', leak: 'Too many Econ augments, static positioning, tilt.', drill: 'Enforce ≥ 1–2 Combat augments + do a 5-second Top-4 side swap every fight.' },
  { range: 'Master → Chall', leak: 'Micro-margins: pool tracking, 1-hex pathing, 5g cap.', drill: '3-min review after every 7th/8th: find the ONE turning-point round.' },
];

export const TFT_STATS_SITES = [
  { name: 'MetaTFT', url: 'https://www.metatft.com/comps', tag: 'Live Stats · Synced Here', desc: '40M+ ranked games, AVP/Top4/Win/Pick, Item Deltas, patch trends & emerging clusters.' },
  { name: 'Tactics.tools', url: 'https://tactics.tools/', tag: 'Explorer & Profile Radar', desc: 'Challenger gold standard for conditional Explorer queries & personal Profile Radar grades.' },
  { name: 'TFTAcademy', url: 'https://tftacademy.com/tierlist/comps', tag: 'Dishsoap & Frodan', desc: 'World-champion curated tier list with stage-by-stage gameplans & augment guides.' },
  { name: 'TFTactics.gg', url: 'https://tftactics.gg/tierlist/team-comps/', tag: 'Curated · Synced Here', desc: 'Structured Early 5 → Final 8 comps, exact 4×7 hex boards, carousel & Set 19 unlocks.' },
  { name: 'DataTFT', url: 'https://www.datatft.com/', tag: 'CN Meta & Rolldown Sim', desc: 'Chinese Challenger analytics + live Rolldown Simulator to drill Stage 4-2 APM.' },
  { name: 'LittleBuddyBot', url: 'https://www.littlebuddybot.com/', tag: 'Hidden Math Tables', desc: 'Datamined PvE loot orb tables, cashout tables, augment pools & encounter odds.' },
  { name: 'LoLChess (DAK.GG)', url: 'https://lolchess.gg/', tag: 'KR Profiles & Trends', desc: 'Fast profile lookups, Korean Challenger match histories & regional leaderboards.' },
  { name: 'BunnyMuffins', url: 'https://bunnymuffins.lol/meta/', tag: 'Fundamentals & Snapshot', desc: 'Weekly Meta Snapshot plus the cleanest economy, leveling & climbing guides.' },
  { name: 'TFTFlow', url: 'https://www.tftflow.com/', tag: 'GM Blue Flowcharts', desc: 'Directional flowcharts for Artifacts, Emblems, Hero Augments & weird openers.' },
  { name: 'Mobalytics TFT', url: 'https://mobalytics.gg/tft/team-comps', tag: 'Structured Guides', desc: 'Challenger-written Early/Mid/Late transition boards, item holders & overlay.' },
  { name: 'OP.GG / U.GG / Blitz', url: 'https://tft.op.gg/', tag: 'Quick Trackers', desc: 'All-in-one match history tracking, quick meta snapshots & optional PC overlays.' },
  { name: 'CommunityDragon', url: 'https://raw.communitydragon.org/latest/cdragon/tft/', tag: 'Raw Riot Patch Files', desc: 'Official-derived raw JSON assets, exact unit roles, abilities & encounters every patch.' },
];
