import {
  GAME_STAGES,
  GOLDEN_LAWS,
  RANK_DRILLS,
  ROLE_RULES_REFERENCE,
  SET19_7COSTS,
  SET_BAG_SIZES,
  SET_SHOP_ODDS,
  SET_XP_TABLE,
  STAGE_BASE_DAMAGE,
  TFT_STATS_SITES,
  calculateRollOdds,
  getStageCoachAdvice,
} from './game-rules.js?v=2.3';

const UNLOCK_ICON_URL = 'https://sunderarmor.com/BETA/icon-unlock.png';
const CORE_COMPONENTS = [
  'B.F. Sword',
  'Recurve Bow',
  'Needlessly Large Rod',
  'Tear of the Goddess',
  'Chain Vest',
  'Negatron Cloak',
  "Giant's Belt",
  'Sparring Gloves',
];

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function shortPlaystyle(playstyle) {
  if (!playstyle) return '';
  return playstyle
    .replace(/^Slow Roll\s*/i, 'Roll ')
    .replace(/\((\d+)\)/, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function avpClass(avp) {
  if (typeof avp !== 'number') return 'avp-mid';
  if (avp <= 4.18) return 'avp-s';
  if (avp <= 4.35) return 'avp-a';
  if (avp <= 4.65) return 'avp-b';
  return 'avp-bad';
}

export function formatGames(n) {
  if (!n) return '—';
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return String(n);
}

export function imgTag(src, fallback, alt, cls = '') {
  const fbAttr = fallback
    ? ` onerror="if(!this.dataset.fb){this.dataset.fb=1;this.src='${esc(fallback)}';}"`
    : '';
  return `<img src="${esc(src)}" alt="${esc(alt)}" class="${cls}" loading="lazy" decoding="async"${fbAttr} />`;
}

export function renderBadgeTag(badge) {
  if (badge === 'gem') return `<span class="meta-tag tag-gem" title="A-Tier comp with S-Tier live MetaTFT AVP">💎 Gem</span>`;
  if (badge === 'trap') return `<span class="meta-tag tag-trap" title="Curated comp currently underperforming in live stats">⚠️ Trap</span>`;
  if (badge === 'hot') return `<span class="meta-tag tag-hot" title="AVP improving rapidly over recent days">📈 Hot</span>`;
  if (badge === 'emerging') return `<span class="meta-tag tag-emerging" title="Auto-discovered S-tier comp from MetaTFT 40M+ games">📊 Live</span>`;
  return '';
}

// ==================== MODE 2: MY SPOT (LIVE COMPONENT + OPENER MATCHER) ====================
export function renderMySpotView(state, helpers) {
  const { getChamp, getItem } = helpers;
  const { myComponents, myChamps, myEncounter, spotChampSearch } = state;
  const comps = state.data?.comps || [];
  const allItems = Object.values(state.data?.items || {});
  const encounters = state.data?.encounters || [];

  const totalSelectedParts = Object.values(myComponents).reduce((a, b) => a + b, 0);

  // 1. Base Components Picker Grid
  const compButtonsHtml = CORE_COMPONENTS.map((name) => {
    const it = getItem(name);
    const cnt = myComponents[name] || 0;
    return `
      <div class="spot-part-card ${cnt > 0 ? 'has-qty' : ''}">
        <button type="button" class="spot-part-tap" data-spot-part-add="${esc(name)}" title="Add ${esc(name)}">
          ${imgTag(it.img, '', name, 'spot-part-img')}
          <span class="spot-part-name">${esc(name.replace(/Needlessly Large |of the Goddess|Giant's |Sparring |B\.F\. |Recurve |Chain |Negatron /g, ''))}</span>
        </button>
        ${
          cnt > 0
            ? `<div class="spot-part-qty-bar">
                 <button type="button" class="qty-btn" data-spot-part-sub="${esc(name)}" aria-label="Remove">−</button>
                 <span class="qty-num">×${cnt}</span>
                 <button type="button" class="qty-btn" data-spot-part-add="${esc(name)}" aria-label="Add">+</button>
               </div>`
            : `<span class="spot-part-add-hint">+ Tap</span>`
        }
      </div>
    `;
  }).join('');

  // 2. Instant Craftable Early Slams from current components!
  const craftableNow = [];
  if (totalSelectedParts >= 2) {
    for (const it of allItems) {
      if (!it.isCraftable || !Array.isArray(it.combine) || it.combine.length !== 2) continue;
      const [a, b] = it.combine;
      const canMake = a === b ? (myComponents[a] || 0) >= 2 : (myComponents[a] || 0) >= 1 && (myComponents[b] || 0) >= 1;
      if (canMake) craftableNow.push(it);
    }
    craftableNow.sort((a, b) => {
      const slamA = a.tags?.includes('slam') ? 0 : 1;
      const slamB = b.tags?.includes('slam') ? 0 : 1;
      if (slamA !== slamB) return slamA - slamB;
      return (a.stats?.avp ?? 4.5) - (b.stats?.avp ?? 4.5);
    });
  }

  const slamsHtml =
    craftableNow.length > 0
      ? `
        <div class="spot-section">
          <div class="spot-sec-head">
            <span>🔥 Best Early Slams Available Right Now (${craftableNow.length})</span>
            <span class="spot-sec-sub">Sorted by Slam Safety &amp; Live AVP</span>
          </div>
          <div class="slam-strip">
            ${craftableNow
              .slice(0, 8)
              .map((it) => {
                const isSlam = it.tags?.includes('slam');
                const roleTag = it.tags?.includes('wound')
                  ? 'Anti-Heal'
                  : it.tags?.includes('shred')
                    ? 'MR Shred'
                    : it.tags?.includes('sunder')
                      ? 'Armor Sunder'
                      : it.tags?.includes('tank')
                        ? 'Tank Slam'
                        : it.tags?.includes('ap')
                          ? 'AP Flex'
                          : it.tags?.includes('ad')
                            ? 'AD Flex'
                            : 'Flex';
                return `
                  <button type="button" class="slam-card ${isSlam ? 'is-s-slam' : ''}" data-item-info="${esc(it.name)}">
                    <div class="slam-card-top">
                      ${imgTag(it.img, '', it.name, 'slam-img')}
                      <div class="slam-meta">
                        <div class="slam-name">${esc(it.name)}</div>
                        <div class="slam-tags">
                          ${isSlam ? `<span class="mini-pill pill-emerald">S-Slam</span>` : ''}
                          <span class="mini-pill">${esc(roleTag)}</span>
                          ${it.stats ? `<span class="mini-pill ${avpClass(it.stats.avp)}">${it.stats.avp.toFixed(2)}</span>` : ''}
                        </div>
                      </div>
                    </div>
                    <div class="slam-recipe">
                      ${it.combine.map((p) => imgTag(getItem(p).img, '', p, 'slam-sub-img')).join('<span>+</span>')}
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

  // 3. Encounter Selector & Live Lobby Tempo Callout
  const activeEnc = encounters.find((e) => e.name === myEncounter);
  const encounterHtml = encounters.length
    ? `
      <div class="spot-encounter-row">
        <label class="spot-label" for="spot-encounter-select">🌍 Stage 1-1 Encounter</label>
        <select id="spot-encounter-select" class="spot-select">
          <option value="">None / Standard Lobby</option>
          ${encounters
            .map((e) => `<option value="${esc(e.name)}" ${e.name === myEncounter ? 'selected' : ''}>${esc(e.name)} (${esc(e.category)})</option>`)
            .join('')}
        </select>
        ${
          activeEnc
            ? `<div class="enc-callout">
                 <div class="enc-callout-head"><strong>${esc(activeEnc.name)}</strong> · <span class="mini-pill pill-gold">${esc(activeEnc.category)}</span></div>
                 <div class="enc-callout-desc">${esc(activeEnc.desc)}</div>
                 <div class="enc-callout-tip">💡 ${esc(activeEnc.tip)}</div>
               </div>`
            : ''
        }
      </div>
    `
    : '';

  // 4. Optional Early Champions Quick-Picker
  const allChamps = Object.values(state.data?.champions || {})
    .filter((c) => c.cost <= 3)
    .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
  const q = spotChampSearch.trim().toLowerCase();
  const filteredPool = q ? allChamps.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 14) : [];

  const pickedChampsHtml = myChamps.length
    ? `<div class="spot-picked-champs">
         ${myChamps
           .map((n) => {
             const ch = getChamp(n);
             return `<button type="button" class="picked-champ-pill cost-border-${ch.cost}" data-spot-champ-toggle="${esc(n)}">
                       ${imgTag(ch.img, ch.fallbackImg, n, 'picked-champ-img')}
                       <span>${esc(n)}</span>
                       <span class="x">✕</span>
                     </button>`;
           })
           .join('')}
       </div>`
    : '';

  // 5. Score EVERY comp against current components + champs + live AVP
  const scored = comps.map((comp) => {
    let neededTotal = 0;
    let matchedParts = 0;
    const missingParts = [];

    for (const bc of comp.baseComponents) {
      neededTotal += bc.count;
      const have = myComponents[bc.name] || 0;
      const take = Math.min(have, bc.count);
      matchedParts += take;
      if (bc.count > take) {
        missingParts.push({ name: bc.name, count: bc.count - take });
      }
    }

    const craftableCoreItems = [];
    for (const ci of comp.completedItems) {
      const it = getItem(ci.item);
      if (it?.combine?.length === 2) {
        const [a, b] = it.combine;
        const ok = a === b ? (myComponents[a] || 0) >= 2 : (myComponents[a] || 0) >= 1 && (myComponents[b] || 0) >= 1;
        if (ok && !craftableCoreItems.includes(ci.item)) craftableCoreItems.push(ci.item);
      }
    }

    const compChampSet = new Set([...comp.earlyComp, ...comp.midComp, ...comp.finalComp.map((u) => u.name)]);
    const unitHits = myChamps.filter((n) => compChampSet.has(n));

    const partPct = neededTotal > 0 && totalSelectedParts > 0 ? Math.round((matchedParts / Math.min(neededTotal, Math.max(totalSelectedParts, 4))) * 100) : 0;
    const clampedPct = Math.min(100, partPct);
    const avp = comp.stats?.avp ?? (comp.tier === 'S' ? 4.2 : 4.45);
    const avpScore = Math.max(0, (4.8 - avp) * 35); // Higher when AVP is better (4.05 -> 26pts, 5.0 -> 0)
    const trapPenalty = comp.badge === 'trap' ? -30 : 0;
    const totalScore =
      matchedParts * 18 +
      craftableCoreItems.length * 14 +
      unitHits.length * 26 +
      avpScore +
      trapPenalty;

    return { comp, matchedParts, neededTotal, clampedPct, craftableCoreItems, missingParts, unitHits, totalScore };
  });

  scored.sort((a, b) => b.totalScore - a.totalScore);
  const topRecs = scored.slice(0, totalSelectedParts > 0 || myChamps.length > 0 ? 12 : 8);

  const recsHtml = topRecs
    .map(({ comp, matchedParts, neededTotal, craftableCoreItems, missingParts, unitHits }) => {
      const hasInput = totalSelectedParts > 0 || myChamps.length > 0;
      return `
        <article class="spot-rec-card" data-open-comp="${esc(comp.id)}">
          <div class="spot-rec-head">
            <span class="tier-pill tier-${esc(comp.tier)}">${esc(comp.tier)}</span>
            <span class="spot-rec-name">${esc(comp.name)}</span>
            <span class="playstyle-chip">${esc(shortPlaystyle(comp.playstyle))}</span>
            ${renderBadgeTag(comp.badge)}
            ${
              comp.stats
                ? `<span class="avp-pill ${avpClass(comp.stats.avp)}">${comp.stats.avp.toFixed(2)} AVP</span>`
                : ''
            }
          </div>
          <div class="spot-rec-metrics">
            ${
              hasInput
                ? `<span class="match-pill">🧩 ${matchedParts}/${neededTotal} parts</span>
                   ${unitHits.length ? `<span class="match-pill unit-hit">★ Hits: ${esc(unitHits.join(', '))}</span>` : ''}
                   ${craftableCoreItems.length ? `<span class="match-pill craft-hit">🔥 Slam: ${esc(craftableCoreItems.slice(0, 2).join(', '))}</span>` : ''}`
                : `<span class="spot-hint-inline">Top live patch recommendation · ${comp.stats ? `${comp.stats.top4}% Top 4 · ${comp.stats.win}% Win` : comp.playstyle}</span>`
            }
            ${
              comp.stats?.pick != null
                ? `<span class="contest-pill ${comp.stats.pick >= 0.30 ? 'high' : comp.stats.pick <= 0.14 ? 'low' : ''}">
                     ${comp.stats.pick >= 0.30 ? '🔥 Contested' : comp.stats.pick <= 0.14 ? '💎 Open' : 'Normal'} (${comp.stats.pick})
                   </span>`
                : ''
            }
          </div>
          <div class="spot-rec-foot">
            <div class="early-mini-names">
              <strong>Start:</strong> ${esc(comp.earlyComp.slice(0, 5).join(' · '))}
            </div>
            ${
              hasInput && missingParts.length > 0
                ? `<div class="missing-carousel">
                     <span>Carousel:</span>
                     ${missingParts
                       .slice(0, 4)
                       .map((m) => `<span class="miss-chip">${imgTag(getItem(m.name).img, '', m.name)}×${m.count}</span>`)
                       .join('')}
                   </div>`
                : ''
            }
          </div>
        </article>
      `;
    })
    .join('');

  return `
    <div class="spot-wrap">
      <div class="spot-card">
        <div class="spot-card-head">
          <div>
            <div class="spot-title">🎯 My Spot — Live Angle Matcher</div>
            <div class="spot-sub">Tap your Stage 1–2 components &amp; openers → instant early slams + best comps!</div>
          </div>
          ${
            totalSelectedParts > 0 || myChamps.length > 0 || myEncounter
              ? `<button type="button" class="ghost-btn" id="spot-clear-all">Reset Spot</button>`
              : ''
          }
        </div>

        <div class="spot-parts-grid">${compButtonsHtml}</div>

        <div class="spot-champ-picker">
          <input
            type="search"
            id="spot-champ-input"
            class="spot-input"
            value="${esc(spotChampSearch)}"
            placeholder="+ Add early 1g–3g champ you hit (e.g. Ziggs, Ashe, Vayne)..."
            autocomplete="off"
          />
          ${pickedChampsHtml}
          ${
            filteredPool.length > 0
              ? `<div class="spot-champ-suggestions">
                   ${filteredPool
                     .map((ch) => {
                       const active = myChamps.includes(ch.name);
                       return `<button type="button" class="sug-champ-btn ${active ? 'active' : ''}" data-spot-champ-toggle="${esc(ch.name)}">
                                 ${imgTag(ch.img, ch.fallbackImg, ch.name)}
                                 <span>${esc(ch.name)}</span>
                                 <span class="cost-dot cost-bg-${ch.cost}">${ch.cost}g</span>
                               </button>`;
                     })
                     .join('')}
                 </div>`
              : ''
          }
        </div>

        ${encounterHtml}
      </div>

      ${slamsHtml}

      <div class="spot-section">
        <div class="spot-sec-head">
          <span>🧭 Best Comps For Your Spot</span>
          <span class="spot-sec-sub">Tap any comp to open &amp; pin cockpit</span>
        </div>
        <div class="spot-rec-list">${recsHtml}</div>
      </div>
    </div>
  `;
}

// ==================== MODE 3: LIVE ACTIVE GAME COCKPIT (BOARD VIEW) ====================
export function renderBoardCockpit(comp, state, helpers) {
  const { getChamp, getItem } = helpers;
  if (!comp) {
    return `
      <div class="empty-board-state">
        <div class="empty-board-icon">♟️</div>
        <div class="empty-board-title">No Active Comp Selected</div>
        <div class="empty-board-sub">Pick a composition from <strong>Comps</strong> or <strong>My Spot</strong> to open your live Stage-by-Stage Game Cockpit, Transition Map, Item Checklist &amp; Flippable 4×7 Hex Board.</div>
        <button type="button" class="primary-btn" data-nav-tab="comps">Browse Live Comps →</button>
      </div>
    `;
  }

  const isPinned = comp.id === state.pinnedCompId;
  const stageCoach = getStageCoachAdvice(comp, state.activeStage);
  const checkedItems = state.checkedItemsByComp[comp.id] || {};
  const unlockedDone = state.unlockedByComp[comp.id] || {};
  const flipped = Boolean(state.boardFlipped);

  // 1. Live MetaTFT Stats + 8-Place Sparkline
  const st = comp.stats;
  const maxPlacePct = st?.places ? Math.max(...st.places, 18) : 20;
  const statsRibbonHtml = st
    ? `
      <div class="cockpit-stats-card">
        <div class="stat-kpis">
          <div class="kpi">
            <span class="kpi-label">Live AVP</span>
            <span class="kpi-val ${avpClass(st.avp)}">${st.avp.toFixed(2)}</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">Top 4</span>
            <span class="kpi-val">${st.top4}%</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">Win (1st)</span>
            <span class="kpi-val text-gold">${st.win}%</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">Pick/Lobby</span>
            <span class="kpi-val ${st.pick >= 0.30 ? 'text-warn' : st.pick <= 0.14 ? 'text-emerald' : ''}">${st.pick}</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">Sample</span>
            <span class="kpi-val muted">${formatGames(st.games)}</span>
          </div>
        </div>
        <div class="place-hist" title="Placement Distribution 1st through 8th">
          ${(st.places || [])
            .map((pct, idx) => {
              const h = Math.max(12, Math.round((pct / maxPlacePct) * 100));
              const cls = idx === 0 ? 'bar-1st' : idx < 4 ? 'bar-top4' : 'bar-bot4';
              return `
                <div class="hist-col">
                  <div class="hist-bar ${cls}" style="height:${h}%"></div>
                  <span class="hist-lbl">${idx + 1}</span>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `
    : '';

  // 2. Interactive Stage-by-Stage Coach
  const stagePillsHtml = GAME_STAGES.map(
    (s) => `
      <button type="button" class="stage-pill ${state.activeStage === s.id ? 'active' : ''}" data-set-stage="${s.id}">
        <span class="st-id">${s.label}</span>
        <span class="st-ph">${s.phase}</span>
      </button>
    `
  ).join('');

  const oddsChipsHtml = stageCoach.odds
    .map((pct, idx) => {
      const cost = idx + 1;
      const isKey = cost === stageCoach.keyCost;
      return `<span class="odd-chip cost-txt-${cost} ${isKey ? 'is-key-odd' : ''}">${cost}g: <strong>${pct}%</strong></span>`;
    })
    .join('');

  const stageCoachHtml = `
    <div class="stage-coach-card">
      <div class="stage-coach-head">
        <span>🎮 Live Stage Coach · <strong>${esc(comp.playstyle)}</strong></span>
        <span class="stage-targets">Target <strong>Lv ${stageCoach.lv}</strong> · <strong>${esc(stageCoach.gold)}</strong></span>
      </div>
      <div class="stage-pills-row">${stagePillsHtml}</div>
      <div class="stage-directive">${esc(stageCoach.action)}</div>
      <div class="stage-odds-row">
        <span class="odds-lbl">Lv ${stageCoach.lv} Odds:</span>
        ${oddsChipsHtml}
      </div>
      <div class="stage-meta-notes">
        <div>${esc(stageCoach.contestedNote)}</div>
        ${stageCoach.unlockAlert ? `<div class="unlock-inline-alert">${esc(stageCoach.unlockAlert)}</div>` : ''}
      </div>
    </div>
  `;

  // 3. Set 19 Unlock Checklist (if comp contains unlockables!)
  const unlockTrackerHtml =
    comp.unlocksInComp && comp.unlocksInComp.length > 0
      ? `
        <div class="unlock-tracker-card">
          <div class="v2-sec-title">
            <span>🔒 Set ${state.data?.meta?.set || 19} Unlock Quests in This Comp</span>
            <span>Tap when unlocked</span>
          </div>
          <div class="unlock-tracker-list">
            ${comp.unlocksInComp
              .map((u) => {
                const ch = getChamp(u.name);
                const done = Boolean(unlockedDone[u.name]);
                return `
                  <button type="button" class="unlock-check-row ${done ? 'is-done' : ''}" data-toggle-unlock="${esc(u.name)}">
                    <span class="check-box">${done ? '✓' : ''}</span>
                    ${imgTag(ch.img, ch.fallbackImg, u.name, `unlock-mini-img cost-${ch.cost}`)}
                    <div class="unlock-check-body">
                      <div class="unlock-check-name">${esc(u.name)} <span class="cost-tag">${ch.cost}g</span></div>
                      <div class="unlock-check-desc">${esc(u.unlock)}</div>
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

  // 4. Start -> Mid -> Late Interactive Transition Flow
  const earlySet = new Set(comp.earlyComp);
  const finalSet = new Set(comp.finalComp.map((u) => u.name));
  const leavingUnits = comp.earlyComp.filter((n) => !finalSet.has(n));
  const enteringUnits = comp.finalComp.map((u) => u.name).filter((n) => !earlySet.has(n));

  const renderUnitStrip = (names, tagFn) =>
    names
      .map((name) => {
        const ch = getChamp(name);
        const tag = tagFn ? tagFn(name) : '';
        return `
          <div class="v2-early-unit" data-champ-info="${esc(ch.name)}">
            <div class="mini-champ-box cost-${ch.cost}">
              ${imgTag(ch.img, ch.fallbackImg, ch.name, 'portrait')}
              ${ch.unlock ? `<span class="lock-badge"><img src="${UNLOCK_ICON_URL}" alt="Unlock" /></span>` : ''}
              ${tag}
            </div>
            <div class="mini-champ-name">${esc(ch.name)}</div>
          </div>
        `;
      })
      .join('');

  const transitionHtml = `
    <div class="v2-section transition-sec">
      <div class="v2-sec-title">
        <span>🔄 Transition Map: Start → Mid → Late</span>
        <span class="trans-legend"><span class="dot-keep">●</span>Keep · <span class="dot-sell">●</span>Sell</span>
      </div>
      <div class="trans-grid">
        <div class="trans-phase">
          <div class="trans-phase-head">
            <span class="trans-phase-lbl">1. Start (Lv 5)</span>
            ${comp.earlyTeamCode ? `<button type="button" class="mini-copy-btn" data-copy-code="${esc(comp.earlyTeamCode)}" data-copy-label="${esc(comp.name)} (Early 5)" title="Copy Early 5 opener into TFT Team Planner">📋 Copy Start</button>` : ''}
          </div>
          <div class="v2-early-row">
            ${renderUnitStrip(comp.earlyComp, (n) =>
              finalSet.has(n)
                ? `<span class="trans-badge keep" title="Stays in Final Comp">✓</span>`
                : `<span class="trans-badge sell" title="Temporary holder — sell on pivot">⇄</span>`
            )}
          </div>
        </div>
        <div class="trans-phase">
          <div class="trans-phase-lbl">2. Mid Bridge (Lv 6–7)</div>
          <div class="v2-early-row">
            ${renderUnitStrip(comp.midComp || comp.earlyComp, (n) =>
              !earlySet.has(n) ? `<span class="trans-badge add" title="Mid-game addition">+</span>` : ''
            )}
          </div>
        </div>
      </div>
      ${
        leavingUnits.length > 0 && enteringUnits.length > 0
          ? `<div class="pivot-summary">
               <span class="piv-out">Sell/Drop: <strong>${esc(leavingUnits.join(', '))}</strong></span>
               <span class="piv-arrow">→</span>
               <span class="piv-in">Pivot Into: <strong>${esc(enteringUnits.slice(0, 5).join(', '))}</strong></span>
             </div>`
          : ''
      }
    </div>
  `;

  // 5. Final 8 Roster Strip
  const rosterHtml = comp.finalComp
    .map((u) => {
      const ch = getChamp(u.name);
      const starHtml = u.level >= 3 ? `<span class="star3-badge">★★★</span>` : '';
      const lockHtml = ch.unlock
        ? `<span class="lock-badge" title="Unlockable champion"><img src="${UNLOCK_ICON_URL}" alt="Unlock" /></span>`
        : '';
      const itemsRow =
        u.items.length > 0
          ? `<div class="v2-unit-items">
               ${u.items
                 .map((itemName) => {
                   const it = getItem(itemName);
                   const isDone = Boolean(checkedItems[itemName]);
                   return `<img src="${esc(it.img)}" alt="${esc(itemName)}" title="${esc(itemName)}" class="${isDone ? 'item-checked' : ''}" data-item-info="${esc(itemName)}" loading="lazy" />`;
                 })
                 .join('')}
             </div>`
          : '';

      return `
        <div class="v2-unit" data-champ-info="${esc(ch.name)}">
          <div class="v2-unit-box cost-${ch.cost}">
            ${starHtml}
            ${lockHtml}
            ${imgTag(ch.img, ch.fallbackImg, ch.name, 'portrait')}
          </div>
          ${itemsRow}
          <div class="v2-unit-name">${esc(ch.name)}</div>
        </div>
      `;
    })
    .join('');

  // 6. Interactive Item Checklist + 3+3+2 Utility Audit (Core + 2nd Utility Holder) + Clean MetaTFT Item Deltas
  const uCheck = comp.utilityCheck || { hasShred: false, hasSunder: false, hasWound: false, damageProfile: 'Mixed' };
  const fmtHolder = (h) => (h ? `${h.unit.split(' ')[0]} · ${h.item.replace('Morellonomicon', 'Morello').replace('Sunfire Cape', 'Sunfire').replace('Last Whisper', 'LW').replace('Ionic Spark', 'Spark')}` : '');

  const auditPills = [
    uCheck.hasWound
      ? `<span class="audit-pill ok">✓ Anti-Heal (${esc(fmtHolder(uCheck.woundHolder))})</span>`
      : `<span class="audit-pill warn">⚠️ Add Anti-Heal (Sunfire early → Morello/Red on 2nd)</span>`,
    uCheck.damageProfile === 'AP'
      ? uCheck.hasShred
        ? `<span class="audit-pill ok">✓ MR Shred (${esc(fmtHolder(uCheck.shredHolder))})</span>`
        : `<span class="audit-pill warn">⚠️ Add MR Shred (Ionic Spark / Void Staff)</span>`
      : uCheck.damageProfile === 'AD'
        ? uCheck.hasSunder
          ? `<span class="audit-pill ok">✓ Sunder (${esc(fmtHolder(uCheck.sunderHolder))})</span>`
          : `<span class="audit-pill warn">⚠️ Add Sunder (Evenshroud / LW)</span>`
        : uCheck.hasShred || uCheck.hasSunder
          ? `<span class="audit-pill ok">✓ Resist Break (${esc(fmtHolder(uCheck.sunderHolder || uCheck.shredHolder))})</span>`
          : `<span class="audit-pill warn">⚠️ Add Spark / Evenshroud</span>`,
  ].join('');

  const itemChecklistHtml = comp.completedItems
    .map((ci, idx) => {
      const it = getItem(ci.item);
      const key = `${ci.item}#${idx}`;
      const done = Boolean(checkedItems[key] || checkedItems[ci.item]);
      return `
        <button type="button" class="check-item-chip ${done ? 'is-done' : ''}" data-toggle-item="${esc(ci.item)}" title="Tap to mark ${esc(ci.item)} crafted">
          ${imgTag(it.img, '', ci.item)}
          <span class="ci-name">${esc(ci.item)}</span>
          <span class="ci-holder">${esc(ci.holder.split(' ')[0])}</span>
          <span class="ci-mark">${done ? '✓' : '○'}</span>
        </button>
      `;
    })
    .join('');

  // Recompute remaining base components needed (excluding checked-off items!)
  const remCounts = {};
  for (const ci of comp.completedItems) {
    if (checkedItems[ci.item]) continue;
    const it = getItem(ci.item);
    for (const p of it.combine || []) {
      remCounts[p] = (remCounts[p] || 0) + 1;
    }
  }
  const remList = Object.entries(remCounts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const partsSummaryHtml =
    remList.length > 0
      ? remList
          .map(([name, count]) => {
            const it = getItem(name);
            return `
              <button type="button" class="part-chip" data-item-info="${esc(name)}" title="Still need ${count}× ${esc(name)}">
                ${imgTag(it.img, '', name)}
                <span class="part-count">×${count}</span>
              </button>
            `;
          })
          .join('')
      : `<span class="all-done-pill">✅ All core items crafted! Build utility / secondary carry.</span>`;

  const carouselHtml = comp.carousel
    .map((step, i) => {
      const baseIt = getItem(step.component);
      const fullIt = getItem(step.item);
      return `
        <div class="carousel-step">
          <div class="carousel-pair" data-item-info="${esc(step.item)}" title="${esc(step.component)} → ${esc(step.item)}">
            ${imgTag(baseIt.img, '', step.component, 'base-img')}
            ${imgTag(fullIt.img, '', step.item, 'target-img')}
          </div>
          ${i < comp.carousel.length - 1 ? `<span class="carousel-arrow">›</span>` : ''}
        </div>
      `;
    })
    .join('');

  // MetaTFT Live 3-Item Builds (Sanitized: Standard Craftable Only, Ordered by Role Priority!)
  const metaBuildsHtml =
    st?.metaBuilds?.length > 0
      ? `
        <div class="v2-section">
          <div class="v2-sec-title">
            <span>📊 Live MetaTFT Builds by Priority (Craftable)</span>
            <span>Main Carry → Main Tank → 2nd Utility</span>
          </div>
          <div class="mb-explainer">Slam <strong>Sunfire</strong> on Main Tank early; late game put <strong>Anti-Heal (Morello/Red) &amp; Shred (Void/Spark)</strong> on your 2nd AoE unit so Main Carry keeps 3 pure DPS slots.</div>
          <div class="meta-builds-list">
            ${st.metaBuilds
              .map((b) => {
                const ch = getChamp(b.unit);
                const dSign = b.delta <= 0 ? '' : '+';
                const dCls = b.delta <= -0.25 ? 'delta-great' : b.delta <= 0 ? 'delta-good' : 'delta-bad';
                const isMain = b.roleTag === 'Main Carry' || b.roleTag === 'Main Tank';
                return `
                  <div class="meta-build-row ${isMain ? 'is-main-role' : ''}">
                    <div class="mb-unit" data-champ-info="${esc(ch.name)}">
                      ${imgTag(ch.img, ch.fallbackImg, ch.name, `mb-portrait cost-${ch.cost}`)}
                      <div class="mb-unit-txt">
                        <span class="mb-unit-name">${esc(ch.name.split(' ')[0])}</span>
                        <span class="mb-role-tag ${isMain ? 'role-main' : 'role-sec'}">${esc(b.roleTag || 'Carry')}</span>
                      </div>
                    </div>
                    <div class="mb-items-col">
                      <div class="mb-items">
                        ${b.items
                          .map((iName) => {
                            const it = getItem(iName);
                            return `<button type="button" class="mb-item-btn" data-item-info="${esc(iName)}" title="${esc(iName)}">${imgTag(it.img, '', iName)}</button>`;
                          })
                          .join('')}
                      </div>
                      ${b.emblemNote ? `<span class="mb-emblem-note">Alt w/ ${esc(b.emblemNote)}</span>` : ''}
                    </div>
                    <div class="mb-stats">
                      <span class="delta-pill ${dCls}" title="${isMain ? 'Live cluster build delta' : '2nd-unit delta reflects late-game 9+ item high-rolls'}">${dSign}${b.delta.toFixed(2)} Δ</span>
                      <span class="mb-avp">${b.avp.toFixed(2)} AVP</span>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

  // Traits
  const traitsHtml = comp.traits
    .map(
      (t) => `
      <div class="trait-badge rank-${esc(t.rank)}">
        <span class="trait-hex-icon"><img src="${esc(t.img)}" alt="${esc(t.name)}" loading="lazy" /></span>
        <span class="trait-count">${t.count}</span>
        <span>${esc(t.name)}</span>
      </div>
    `
    )
    .join('');

  // Options (Lv 9 & Swaps)
  const optionsHtml = comp.options
    .map((opt) => {
      const outHtml =
        opt.type === 'lv9'
          ? `<span class="lv9-pill">LV. 9</span>`
          : opt.out
              .map((name) => {
                const ch = getChamp(name);
                return `
                  <div class="mini-champ" data-champ-info="${esc(ch.name)}" style="cursor:pointer">
                    <div class="mini-champ-box cost-${ch.cost}">
                      ${imgTag(ch.img, ch.fallbackImg, ch.name, 'portrait')}
                      ${ch.unlock ? `<span class="lock-badge"><img src="${UNLOCK_ICON_URL}" alt="Unlock" /></span>` : ''}
                    </div>
                    <div class="mini-champ-name">${esc(ch.name)}</div>
                  </div>`;
              })
              .join('');

      const inHtml = opt.in
        .map((name) => {
          const ch = getChamp(name);
          return `
            <div class="mini-champ" data-champ-info="${esc(ch.name)}" style="cursor:pointer">
              <div class="mini-champ-box cost-${ch.cost}">
                ${imgTag(ch.img, ch.fallbackImg, ch.name, 'portrait')}
                ${ch.unlock ? `<span class="lock-badge"><img src="${UNLOCK_ICON_URL}" alt="Unlock" /></span>` : ''}
              </div>
              <div class="mini-champ-name">${esc(ch.name)}</div>
            </div>`;
        })
        .join('');

      return `
        <div class="option-row">
          ${outHtml}
          <span class="option-arrow">›</span>
          ${inHtml}
        </div>
      `;
    })
    .join('');

  // 7. Interactive 4x7 Hex Board with Mirror Flip!
  const unitAt = new Map();
  for (const u of comp.finalComp) {
    if (u.pos) {
      const col = flipped ? 6 - u.pos.col : u.pos.col;
      unitAt.set(`${u.pos.row}-${col}`, u);
    }
  }

  const hexRowsHtml = [0, 1, 2, 3]
    .map((r) => {
      const cells = [0, 1, 2, 3, 4, 5, 6]
        .map((c) => {
          const u = unitAt.get(`${r}-${c}`);
          if (!u) {
            return `
              <div class="hex-cell">
                <div class="hex-outer"><div class="hex-inner"></div></div>
              </div>
            `;
          }
          const ch = getChamp(u.name);
          const shortName = ch.name.split(' ')[0];
          const starHtml = u.level >= 3 ? `<span class="star3-badge">★★★</span>` : '';
          const lockHtml = ch.unlock
            ? `<span class="lock-badge"><img src="${UNLOCK_ICON_URL}" alt="Unlock" /></span>`
            : '';
          const itemsHtml =
            u.items.length > 0
              ? `<div class="hex-items">
                   ${u.items
                     .map((itemName) => {
                       const it = getItem(itemName);
                       return `<img src="${esc(it.img)}" alt="${esc(itemName)}" loading="lazy" />`;
                     })
                     .join('')}
                 </div>`
              : '';

          return `
            <div class="hex-cell occupied cost-${ch.cost}${u.items.length > 0 ? ' has-items' : ''}" data-champ-info="${esc(ch.name)}" title="${esc(ch.name)} (${esc(ch.role)})">
              ${starHtml}
              ${lockHtml}
              <div class="hex-outer">
                <div class="hex-inner">
                  ${imgTag(ch.img, ch.fallbackImg, ch.name, 'portrait')}
                  <span class="hex-label">${esc(shortName)}</span>
                </div>
              </div>
              ${itemsHtml}
            </div>
          `;
        })
        .join('');
      return `<div class="hex-row ${r % 2 === 1 ? 'stagger' : ''}">${cells}</div>`;
    })
    .join('');

  return `
    <div class="v2-header">
      <div class="v2-left">
        <button type="button" class="back-btn" id="v2-back-btn">← Comps</button>
        <span class="tier-pill tier-${esc(comp.tier)}" style="width:24px;height:24px;font-size:13px">${esc(comp.tier)}</span>
        <div class="v2-title-wrap">
          <div class="v2-title">${esc(comp.name)} ${renderBadgeTag(comp.badge)}</div>
          <div class="v2-sub">
            <span>${esc(comp.playstyle)}</span>
            <span>·</span>
            <span>${comp.source === 'metatft' ? '📊 MetaTFT Live Cluster' : 'Tap any unit for Role, Ability & 🔒 Unlock'}</span>
          </div>
        </div>
      </div>

      <div class="v2-actions">
        ${
          comp.teamCode
            ? `<button type="button" class="copy-tft-btn" data-copy-code="${esc(comp.teamCode)}" data-copy-label="${esc(comp.name)}" title="Copy official Riot Team Planner code to paste directly into TFT">
                 📋 Copy to TFT
               </button>`
            : ''
        }
        <button type="button" class="split-toggle-btn ${state.splitMode ? 'active' : ''}" id="v2-split-btn" title="Wide screen split pane">
          ◫ Split
        </button>
        <button type="button" class="pin-btn ${isPinned ? 'pinned' : ''}" id="v2-pin-btn">
          📌 ${isPinned ? 'Pinned' : 'Pin'}
        </button>
      </div>
    </div>

    ${statsRibbonHtml}
    ${stageCoachHtml}
    ${unlockTrackerHtml}

    <div class="v2-card">
      <!-- Final 8 Roster -->
      <div class="v2-roster-sec">
        <div class="v2-sec-title">
          <span>Final Board (${comp.finalComp.length} Units)</span>
          <span>Tap unit for details</span>
        </div>
        <div class="v2-roster-grid">${rosterHtml}</div>
        ${comp.description ? `<div class="v2-gameplan">${esc(comp.description)}</div>` : ''}
      </div>

      <!-- Start -> Mid -> Late Transition Map -->
      ${transitionHtml}

      <!-- Interactive Item Checklist + Remaining Carousel Shopping List -->
      <div class="v2-quad-grid">
        <div class="v2-section">
          <div class="v2-sec-title">
            <span>✅ Item Checklist (Tap to check off)</span>
            <button type="button" class="mini-reset-btn" id="reset-item-checks">Clear ✓</button>
          </div>
          <div class="item-checklist-grid">${itemChecklistHtml}</div>
          <div class="audit-row">${auditPills}</div>
        </div>

        <div class="v2-section">
          <div class="v2-sec-title"><span>Carousel Priority</span><span>Still Needed</span></div>
          <div class="carousel-flow">${carouselHtml}</div>
          <div class="carousel-parts-summary">${partsSummaryHtml}</div>
        </div>

        <div class="v2-section">
          <div class="v2-sec-title">Traits</div>
          <div class="traits-wrap">${traitsHtml}</div>
        </div>

        <div class="v2-section">
          <div class="v2-sec-title">Lv. 9 &amp; Swap Options</div>
          <div class="options-list">${optionsHtml || '<span style="color:var(--muted);font-size:11px">Flex 5-cost utility or extra trait unit at Level 9.</span>'}</div>
        </div>
      </div>

      ${metaBuildsHtml}

      <!-- 4x7 Flippable Hex Positioning Board -->
      <div class="v2-board-sec">
        <div class="v2-sec-title" style="padding:0 6px;align-items:center">
          <span>Positioning ${flipped ? '(Mirrored ⇄)' : ''}</span>
          <div class="board-tools">
            <span class="board-axis-hint">Front ↑ · Back ↓</span>
            <button type="button" class="flip-board-btn ${flipped ? 'active' : ''}" id="flip-board-btn">⇄ Flip Side</button>
          </div>
        </div>
        <div class="hex-board-container">
          <div class="hex-board">${hexRowsHtml}</div>
        </div>
        <div class="pos-quick-tip">💡 Scout remaining 1–3 opponents at <strong>0:08</strong> and tap <strong>⇄ Flip Side</strong> to mirror your carry &amp; shred unit!</div>
      </div>
    </div>
  `;
}

// ==================== MODE 4: POCKET IN-GAME TOOLS ====================
export function renderToolsView(state, helpers) {
  const { getItem } = helpers;
  const sub = state.toolsTab || 'odds';

  const tabsHtml = `
    <div class="subtab-bar">
      <button type="button" class="subtab-btn ${sub === 'odds' ? 'active' : ''}" data-tools-tab="odds">🎲 Odds Calc</button>
      <button type="button" class="subtab-btn ${sub === 'items' ? 'active' : ''}" data-tools-tab="items">🧪 Items</button>
      <button type="button" class="subtab-btn ${sub === 'augments' ? 'active' : ''}" data-tools-tab="augments">✨ Augments</button>
      <button type="button" class="subtab-btn ${sub === 'encounters' ? 'active' : ''}" data-tools-tab="encounters">🌍 Encounters</button>
    </div>
  `;

  let bodyHtml = '';

  if (sub === 'odds') {
    const oc = state.oddsCalc;
    const res = calculateRollOdds(oc);
    bodyHtml = `
      <div class="tool-card">
        <div class="tool-title">🎲 Live Rolling Odds &amp; Pool Calculator</div>
        <div class="tool-sub">Exact Set ${state.data?.meta?.set || 19} shop odds &amp; shared bag sizes (30 / 25 / 18 / 10 / 9).</div>

        <div class="calc-row">
          <span class="calc-lbl">Your Level</span>
          <div class="calc-pills">
            ${[4, 5, 6, 7, 8, 9, 10]
              .map((lv) => `<button type="button" class="calc-pill ${oc.level === lv ? 'active' : ''}" data-calc-set="level:${lv}">Lv ${lv}</button>`)
              .join('')}
          </div>
        </div>

        <div class="calc-row">
          <span class="calc-lbl">Champion Cost</span>
          <div class="calc-pills">
            ${[1, 2, 3, 4, 5]
              .map((c) => `<button type="button" class="calc-pill cost-btn-${c} ${oc.cost === c ? 'active' : ''}" data-calc-set="cost:${c}">${c}g (${SET_BAG_SIZES[c]})</button>`)
              .join('')}
          </div>
        </div>

        <div class="calc-row">
          <span class="calc-lbl">Upgrade Goal</span>
          <div class="calc-pills">
            <button type="button" class="calc-pill ${oc.targetCopies === 1 ? 'active' : ''}" data-calc-set="targetCopies:1">1★ (1)</button>
            <button type="button" class="calc-pill ${oc.targetCopies === 3 ? 'active' : ''}" data-calc-set="targetCopies:3">2★ (3)</button>
            <button type="button" class="calc-pill ${oc.targetCopies === 9 ? 'active' : ''}" data-calc-set="targetCopies:9">3★ (9)</button>
          </div>
        </div>

        <div class="calc-dual">
          <div class="calc-stepper">
            <span class="calc-lbl">Copies You Own</span>
            <div class="stepper-ctrl">
              <button type="button" class="qty-btn lg" data-calc-delta="copiesOwned:-1">−</button>
              <span class="stepper-val">${oc.copiesOwned}</span>
              <button type="button" class="qty-btn lg" data-calc-delta="copiesOwned:1">+</button>
            </div>
          </div>
          <div class="calc-stepper">
            <span class="calc-lbl">Scouted on Enemies</span>
            <div class="stepper-ctrl">
              <button type="button" class="qty-btn lg" data-calc-delta="copiesScouted:-1">−</button>
              <span class="stepper-val">${oc.copiesScouted}</span>
              <button type="button" class="qty-btn lg" data-calc-delta="copiesScouted:1">+</button>
            </div>
          </div>
        </div>

        <div class="calc-results ${res.impossible ? 'is-impossible' : ''}">
          ${
            res.impossible
              ? `<div class="calc-impossible">❌ Impossible in pool! Only <strong>${res.remainingTarget}</strong> copies remain (${res.needed} needed) or 0% odds at Lv ${oc.level}.</div>`
              : `
                <div class="calc-stat-box">
                  <span class="cs-lbl">Remaining Pool</span>
                  <span class="cs-val">${res.remainingTarget} / ${SET_BAG_SIZES[oc.cost]}</span>
                </div>
                <div class="calc-stat-box">
                  <span class="cs-lbl">Hit / Shop (5 slots)</span>
                  <span class="cs-val text-accent">${res.perShopHitPct}%</span>
                </div>
                <div class="calc-stat-box">
                  <span class="cs-lbl">Avg Gold (~63%)</span>
                  <span class="cs-val text-gold">${res.expectedGold}g</span>
                </div>
                <div class="calc-stat-box">
                  <span class="cs-lbl">Safe Budget (85%)</span>
                  <span class="cs-val text-emerald">${res.safeGold85}g</span>
                </div>
              `
          }
        </div>
        <div class="calc-foot-note">
          At <strong>Lv ${oc.level}</strong>, ${oc.cost}-cost shop odds are <strong>${res.tierOddPct}%</strong> per slot. Need <strong>${res.needed}</strong> more copies.
          ${oc.cost === 4 && oc.copiesScouted >= 3 ? ' ⚠️ Heavily contested — roll on 4-1 or pivot!' : ''}
        </div>
      </div>
    `;
  } else if (sub === 'items') {
    const selectedBase = state.selectedBaseItem || 'B.F. Sword';
    const allItems = Object.values(state.data?.items || {});
    const baseComponents = allItems.filter((i) => i.isComponent && i.inActiveSet);
    const matches = allItems
      .filter((i) => i.isCraftable && Array.isArray(i.combine) && i.combine.includes(selectedBase))
      .sort((a, b) => (a.stats?.avp ?? 4.5) - (b.stats?.avp ?? 4.5));

    bodyHtml = `
      <div class="tool-card">
        <div class="tool-title">🧪 Interactive Item Matrix &amp; Live AVP</div>
        <div class="tool-sub">Tap any base component to see every recipe, live MetaTFT AVP, and early-slam tags.</div>
        <div class="matrix-base-row">
          ${baseComponents
            .map(
              (b) => `
              <button type="button" class="matrix-base-btn ${b.name === selectedBase ? 'active' : ''}" data-select-base="${esc(b.name)}" title="${esc(b.name)}">
                ${imgTag(b.img, '', b.name)}
              </button>
            `
            )
            .join('')}
        </div>

        <div class="matrix-list">
          ${matches
            .map((it) => {
              const other = it.combine[0] === selectedBase ? it.combine[1] : it.combine[0];
              const otherIt = getItem(other);
              return `
                <button type="button" class="matrix-item-row" data-item-info="${esc(it.name)}">
                  <div class="mi-left">
                    ${imgTag(otherIt.img, '', other, 'mi-part-img')}
                    <span class="mi-eq">=</span>
                    ${imgTag(it.img, '', it.name, 'mi-full-img')}
                  </div>
                  <div class="mi-mid">
                    <div class="mi-name">${esc(it.name)}</div>
                    <div class="mi-tags">
                      ${it.tags?.includes('slam') ? `<span class="mini-pill pill-emerald">S-Slam</span>` : ''}
                      ${it.tags?.includes('wound') ? `<span class="mini-pill pill-rose">Anti-Heal</span>` : ''}
                      ${it.tags?.includes('shred') ? `<span class="mini-pill pill-cyan">MR Shred</span>` : ''}
                      ${it.tags?.includes('sunder') ? `<span class="mini-pill pill-gold">Sunder</span>` : ''}
                      ${it.tags?.includes('tank') ? `<span class="mini-pill">Tank</span>` : ''}
                    </div>
                  </div>
                  <div class="mi-right">
                    ${
                      it.stats
                        ? `<span class="avp-pill ${avpClass(it.stats.avp)}">${it.stats.avp.toFixed(2)}</span>
                           <span class="mi-t4">${it.stats.top4}% T4</span>`
                        : `<span class="mi-t4">T${it.tier}</span>`
                    }
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  } else if (sub === 'augments') {
    const augs = state.data?.augments || [];
    const q = (state.augmentQuery || '').trim().toLowerCase();
    const tierF = state.augmentTier || 'ALL';
    const catF = state.augmentCat || 'ALL';

    const filtered = augs.filter((a) => {
      if (tierF !== 'ALL' && a.tier !== tierF) return false;
      if (catF !== 'ALL' && a.category !== catF) return false;
      if (!q) return true;
      return `${a.name} ${a.desc} ${a.category}`.toLowerCase().includes(q);
    });

    bodyHtml = `
      <div class="tool-card">
        <div class="tool-title">✨ Live Augment Lookup (${augs.length} Set ${state.data?.meta?.set || 19})</div>
        <div class="tool-sub">Fast 20-second lookup. Remember: <strong>1 Econ + 2 Combat</strong> wins lobbies!</div>

        <input
          type="search"
          id="aug-search-input"
          class="spot-input"
          value="${esc(state.augmentQuery)}"
          placeholder="Search augment name or effect (e.g. Jeweled, Pandora, Econ)..."
          autocomplete="off"
        />

        <div class="aug-filters">
          <div class="calc-pills">
            ${['ALL', 'Silver', 'Gold', 'Prismatic']
              .map((t) => `<button type="button" class="calc-pill ${tierF === t ? 'active' : ''}" data-aug-tier="${t}">${t === 'ALL' ? 'All Tiers' : t}</button>`)
              .join('')}
          </div>
          <div class="calc-pills">
            ${['ALL', 'Combat', 'Econ', 'Item', 'Trait']
              .map((c) => `<button type="button" class="calc-pill ${catF === c ? 'active' : ''}" data-aug-cat="${c}">${c === 'ALL' ? 'All Types' : c}</button>`)
              .join('')}
          </div>
        </div>

        <div class="aug-list">
          ${filtered
            .slice(0, 60)
            .map((a) => {
              const rankLetter = a.rank === 1 ? 'S' : a.rank === 2 ? 'A' : 'B';
              return `
                <div class="aug-row">
                  <div class="aug-row-head">
                    <span class="tier-pill tier-${rankLetter}">${rankLetter}</span>
                    <span class="aug-name">${esc(a.name)}</span>
                    <span class="aug-tier-tag aug-${esc(a.tier.toLowerCase())}">${esc(a.tier)}</span>
                    <span class="mini-pill">${esc(a.category)}</span>
                  </div>
                  <div class="aug-desc">${esc(a.desc)}</div>
                </div>
              `;
            })
            .join('')}
          ${filtered.length === 0 ? `<div class="loading-state">No augments match your filter.</div>` : ''}
          ${filtered.length > 60 ? `<div class="calc-foot-note">Showing top 60 of ${filtered.length} matching augments — type to narrow.</div>` : ''}
        </div>
      </div>
    `;
  } else {
    const encounters = state.data?.encounters || [];
    bodyHtml = `
      <div class="tool-card">
        <div class="tool-title">🌍 All ${encounters.length} Set ${state.data?.meta?.set || 19} Opening Encounters</div>
        <div class="tool-sub">Check your Stage 1-1 encounter immediately to read the lobby tempo.</div>
        <div class="enc-list">
          ${encounters
            .map(
              (e) => `
              <div class="enc-card">
                <div class="enc-callout-head">
                  <strong>${esc(e.name)}</strong>
                  <span class="mini-pill pill-gold">${esc(e.category)}</span>
                </div>
                <div class="enc-callout-desc">${esc(e.desc)}</div>
                <div class="enc-callout-tip">💡 ${esc(e.tip)}</div>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  return `<div class="tools-wrap">${tabsHtml}${bodyHtml}</div>`;
}

// ==================== MODE 5: DIGESTIBLE COACH PLAYBOOK & STATS ECOSYSTEM ====================
export function renderCoachView(state) {
  const sub = state.coachTab || 'laws';
  const tabsHtml = `
    <div class="subtab-bar">
      <button type="button" class="subtab-btn ${sub === 'laws' ? 'active' : ''}" data-coach-tab="laws">🏆 10 Laws</button>
      <button type="button" class="subtab-btn ${sub === 'math' ? 'active' : ''}" data-coach-tab="math">⚙️ Math &amp; Roles</button>
      <button type="button" class="subtab-btn ${sub === 'set19' ? 'active' : ''}" data-coach-tab="set19">🎵 Set 19</button>
      <button type="button" class="subtab-btn ${sub === 'sites' ? 'active' : ''}" data-coach-tab="sites">🌐 Stats Sites</button>
    </div>
  `;

  let bodyHtml = '';

  if (sub === 'laws') {
    bodyHtml = `
      <div class="coach-card">
        <div class="tool-title">🏆 The 10 Golden Laws of Climbing</div>
        <div class="tool-sub">Distilled from Challenger coaches (Dishsoap, Frodan, Robinsongz, BunnyMuffins) &amp; r/CompetitiveTFT.</div>
        <div class="laws-list">
          ${GOLDEN_LAWS.map(
            (l) => `
            <div class="law-row">
              <span class="law-num">${l.n}</span>
              <div>
                <div class="law-title">${esc(l.title)}</div>
                <div class="law-body">${esc(l.body)}</div>
              </div>
            </div>
          `
          ).join('')}
        </div>
      </div>

      <div class="coach-card">
        <div class="tool-title">📈 Rank-by-Rank Improvement Drills</div>
        <div class="tool-sub">Find your current rank and focus ONLY on that single drill for your next 10 games.</div>
        <div class="drills-list">
          ${RANK_DRILLS.map(
            (d) => `
            <div class="drill-row">
              <div class="drill-range">${esc(d.range)}</div>
              <div class="drill-leak"><strong>Leak:</strong> ${esc(d.leak)}</div>
              <div class="drill-fix"><strong>🎯 Drill:</strong> ${esc(d.drill)}</div>
            </div>
          `
          ).join('')}
        </div>
      </div>
    `;
  } else if (sub === 'math') {
    bodyHtml = `
      <div class="coach-card">
        <div class="tool-title">⚔️ Set 19 Exact Champion Roles &amp; Mana Rules</div>
        <div class="tool-sub">Verified directly from Riot's live Set 19 game files.</div>
        <div class="roles-list">
          ${ROLE_RULES_REFERENCE.map(
            (r) => `
            <div class="role-row">
              <div class="role-head"><strong>${esc(r.role)}</strong> · <span class="mini-pill pill-cyan">${esc(r.mana)}</span></div>
              <div class="role-passive">${esc(r.passive)}</div>
              <div class="role-tip">💡 ${esc(r.tip)}</div>
            </div>
          `
          ).join('')}
        </div>
      </div>

      <div class="coach-card">
        <div class="tool-title">📊 Set 19 Shop Odds &amp; XP Curve</div>
        <div class="table-scroll">
          <table class="mini-table">
            <thead>
              <tr><th>Lv</th><th>XP</th><th>1g</th><th>2g</th><th>3g</th><th>4g</th><th>5g</th></tr>
            </thead>
            <tbody>
              ${[4, 5, 6, 7, 8, 9, 10]
                .map((lv) => {
                  const o = SET_SHOP_ODDS[lv];
                  const xp = SET_XP_TABLE.find((x) => x.to === lv)?.xp ?? '—';
                  return `<tr><td><strong>${lv}</strong></td><td>${xp}</td><td>${o[0]}%</td><td>${o[1]}%</td><td>${o[2]}%</td><td><strong>${o[3]}%</strong></td><td>${o[4]}%</td></tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
        <div class="calc-foot-note"><strong>Bag Sizes:</strong> 1g: 30 · 2g: 25 · 3g: 18 · 4g: 10 · 5g: 9</div>
      </div>

      <div class="coach-card">
        <div class="tool-title">💰 Economy, Streaks &amp; Player Damage</div>
        <div class="math-bullets">
          <div>• <strong>Passive Gold:</strong> 1-2/1-3: 2g · 1-4: 3g · 2-1: 4g · <strong>2-2+: 5g/round</strong>.</div>
          <div>• <strong>Interest:</strong> +1g per 10g banked (cap +5g at 50g). PvP Win gives +1g immediately!</div>
          <div>• <strong>Win/Loss Streaks:</strong> 2–4 = <strong>+1g</strong> · 5 = <strong>+2g</strong> · 6+ = <strong>+3g</strong> (pays on PvE rounds too!).</div>
          <div>• <strong>Player Damage:</strong> <code>Base Stage + 1 per surviving enemy</code> → Base: ${STAGE_BASE_DAMAGE.map((s) => `S${s.stage}:${s.dmg}`).join(' · ')}.</div>
          <div>• <strong>EHP Formula:</strong> <code>Damage = Raw × 100 / (100 + Resist)</code>. Every +100 Armor/MR doubles EHP!</div>
        </div>
      </div>
    `;
  } else if (sub === 'set19') {
    bodyHtml = `
      <div class="coach-card">
        <div class="tool-title">👑 Set 19 Four 7-Cost Ultimate Unlocks</div>
        <div class="tool-sub">Once unlocked, the champion appears guaranteed in the rightmost slot of your next shop!</div>
        <div class="drills-list">
          ${SET19_7COSTS.map(
            (u) => `
            <div class="drill-row">
              <div class="drill-range">${esc(u.name)} <span class="mini-pill pill-gold">${esc(u.lv)}</span></div>
              <div class="drill-leak"><strong>Quest:</strong> ${esc(u.quest)}</div>
              <div class="drill-fix">💡 ${esc(u.tip)}</div>
            </div>
          `
          ).join('')}
        </div>
      </div>

      <div class="coach-card">
        <div class="tool-title">🎵 Set 19 Band Mechanics Cheat Sheet</div>
        <div class="math-bullets">
          <div>• <strong>Unlocks (32 locked units):</strong> Fulfill quest → guaranteed rightmost shop slot next roll. Shared lobby pool!</div>
          <div>• <strong>K/DA:</strong> Breakpoints count <strong>total star levels</strong> on board (3/5/7/10/13/15/21) — 3★ cheap K/DA accelerates it!</div>
          <div>• <strong>True Damage:</strong> <strong>A-Side</strong> rewards win-streaks; <strong>B-Side</strong> rewards loss-streaks.</div>
          <div>• <strong>Illbeats:</strong> 4-slider mixer board lets you tune Health, AD, AP, and Gold-on-kill dynamically.</div>
          <div>• <strong>Beach Pop:</strong> Placeable instruments heal adjacent allies + give Beach Pop units AS &amp; Mana Regen.</div>
          <div>• <strong>Collab:</strong> Rolls 1 of 40 preset champion combos every game — inspect it at 1-1!</div>
          <div>• <strong>Prismatic Quests:</strong> Heartsteel, Pentakill, K/DA, True Damage &amp; Ionic Spark reach Prismatic via Augment Quests, not just Emblems.</div>
        </div>
      </div>
    `;
  } else {
    bodyHtml = `
      <div class="coach-card">
        <div class="tool-title">📊 How to Read Stats Without Trapping Yourself</div>
        <div class="math-bullets">
          <div>• <strong>AVP (Avg Place):</strong> ≤ 4.18 = S-Tier · 4.19–4.35 = Strong · ≥ 4.65 = LP bleed.</div>
          <div>• <strong>Item / Augment Delta (Δ):</strong> <strong>NEGATIVE IS GOOD!</strong> <code>-0.40 Δ</code> improves your finish by 0.40 places.</div>
          <div>• <strong>Filter Diamond+ / Master+</strong> and ignore anything with &lt; 500 games sample.</div>
          <div>• <strong>Watch for Survivorship Bias:</strong> Random 5-cost items look like 3.4 AVP because you only reach Lv 9 when already winning!</div>
        </div>
      </div>

      <div class="coach-card">
        <div class="tool-title">🌐 Complete TFT Stats &amp; Meta Ecosystem (12 Sites)</div>
        <div class="tool-sub">Tap any site to open in a new tab. MetaTFT + TFTactics auto-sync directly into this app every patch!</div>
        <div class="sites-grid">
          ${TFT_STATS_SITES.map(
            (s) => `
            <a class="site-card" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">
              <div class="site-card-head">
                <strong>${esc(s.name)}</strong>
                <span class="mini-pill ${s.tag.includes('Synced') ? 'pill-emerald' : 'pill-cyan'}">${esc(s.tag)}</span>
              </div>
              <div class="site-card-desc">${esc(s.desc)}</div>
            </a>
          `
          ).join('')}
        </div>
      </div>
    `;
  }

  return `<div class="coach-wrap">${tabsHtml}${bodyHtml}</div>`;
}
