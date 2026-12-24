import {
  avpClass,
  esc,
  formatGames,
  imgTag,
  renderBadgeTag,
  renderBoardCockpit,
  renderCoachView,
  renderMySpotView,
  renderToolsView,
  shortPlaystyle,
} from './js/render-views.js?v=2.3';

window.__TFT_APP_BOOTED__ = true;

const UNLOCK_ICON_URL = 'https://sunderarmor.com/BETA/icon-unlock.png';
const STORAGE_KEYS = {
  PINNED: 'tft_companion_pinned_comp',
  ITEM_MODE: 'tft_companion_item_mode',
  SPLIT_MODE: 'tft_companion_split_mode',
  SORT_BY: 'tft_companion_sort_by',
  ACTIVE_STAGE: 'tft_companion_active_stage',
  CHECKED_ITEMS: 'tft_companion_checked_items',
  UNLOCKED: 'tft_companion_unlocked',
  MY_SPOT: 'tft_companion_my_spot',
  CACHED_PAYLOAD: 'tft_companion_last_payload_v2',
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

const savedSpot = loadJson(STORAGE_KEYS.MY_SPOT, {});

const state = {
  data: null,
  activeTab: 'comps', // 'comps' | 'spot' | 'board' | 'tools' | 'coach'
  tierFilter: 'SA', // 'SA' | 'S' | 'ALL'
  styleFilter: 'ALL', // 'ALL' | 'FAST' | 'REROLL' | 'OPEN' | 'GEMS'
  sortBy: localStorage.getItem(STORAGE_KEYS.SORT_BY) || 'avp', // 'avp' | 'top4' | 'win' | 'tier'
  itemMode: localStorage.getItem(STORAGE_KEYS.ITEM_MODE) || 'completed',
  searchQuery: '',
  activeCompId: null,
  pinnedCompId: localStorage.getItem(STORAGE_KEYS.PINNED) || null,
  splitMode: localStorage.getItem(STORAGE_KEYS.SPLIT_MODE) === '1',
  activeStage: localStorage.getItem(STORAGE_KEYS.ACTIVE_STAGE) || '3-2',
  boardFlipped: false,
  checkedItemsByComp: loadJson(STORAGE_KEYS.CHECKED_ITEMS, {}),
  unlockedByComp: loadJson(STORAGE_KEYS.UNLOCKED, {}),
  // My Spot live state
  myComponents: savedSpot.myComponents || {},
  myChamps: Array.isArray(savedSpot.myChamps) ? savedSpot.myChamps : [],
  myEncounter: savedSpot.myEncounter || '',
  spotChampSearch: '',
  // Tools & Coach sub-tabs
  toolsTab: 'odds',
  coachTab: 'laws',
  selectedBaseItem: 'B.F. Sword',
  augmentQuery: '',
  augmentTier: 'ALL',
  augmentCat: 'ALL',
  oddsCalc: { level: 8, cost: 4, copiesOwned: 0, copiesScouted: 0, targetCopies: 3 },
  syncing: false,
};

// DOM References
const dom = {
  brandHome: document.getElementById('brand-home'),
  patchBadge: document.getElementById('patch-badge'),
  searchWrap: document.getElementById('search-wrap'),
  searchInput: document.getElementById('search-input'),
  searchClear: document.getElementById('search-clear'),
  filterBar: document.getElementById('filter-bar'),
  tierGroup: document.getElementById('tier-filter-group'),
  styleGroup: document.getElementById('style-filter-group'),
  sortSelect: document.getElementById('sort-select'),
  itemModeGroup: document.getElementById('item-mode-group'),
  syncBtn: document.getElementById('sync-btn'),
  syncIcon: document.getElementById('sync-icon'),
  pinnedBar: document.getElementById('pinned-bar'),
  pinnedResumeBtn: document.getElementById('pinned-resume-btn'),
  pinnedBarLabel: document.getElementById('pinned-bar-label'),
  pinnedUnpinBtn: document.getElementById('pinned-unpin-btn'),
  workspace: document.getElementById('workspace'),
  statusBanner: document.getElementById('status-banner'),
  panePrimary: document.getElementById('pane-primary'),
  viewComps: document.getElementById('view-comps'),
  compGrid: document.getElementById('comp-grid'),
  viewSpot: document.getElementById('view-spot'),
  viewBoard: document.getElementById('view-board'),
  viewTools: document.getElementById('view-tools'),
  viewCoach: document.getElementById('view-coach'),
  bottomNav: document.getElementById('bottom-nav'),
  spotDot: document.getElementById('spot-dot'),
  boardPinDot: document.getElementById('board-pin-dot'),
  sheetBackdrop: document.getElementById('sheet-backdrop'),
  sheetContent: document.getElementById('sheet-content'),
};

function getChamp(name) {
  return (
    state.data?.champions?.[name] || {
      name,
      cost: 1,
      origin: [],
      type: [],
      unlock: null,
      recommendedItems: [],
      role: 'Flex',
      roleFull: '',
      roleRule: '',
      skill: null,
      stats: null,
      img: '',
      fallbackImg: '',
    }
  );
}

function getItem(name) {
  return (
    state.data?.items?.[name] || {
      name,
      isComponent: false,
      isCraftable: false,
      combine: [],
      bonus: '',
      tags: [],
      stats: null,
      img: '',
    }
  );
}

function traitImgUrl(name) {
  const clean = String(name || '')
    .replace(/\//g, '')
    .replace(/:/g, '')
    .replace(/ /g, '')
    .toLowerCase();
  return `https://sunderarmor.com/icons/${clean}.png`;
}

const helpers = { getChamp, getItem };

// ==================== DATA FETCHING ====================
const IS_STATIC_HOST = location.hostname.endsWith('.github.io');

async function fetchCompsPayload(forceRefresh) {
  const bust = `t=${Date.now()}`;

  if (IS_STATIC_HOST) {
    const res = await fetch(`./data/comps.json?${bust}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  try {
    const apiUrl = forceRefresh ? `./api/comps?refresh=1&${bust}` : './api/comps';
    const res = await fetch(apiUrl, forceRefresh ? { cache: 'no-store' } : undefined);
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      return await res.json();
    }
  } catch {
    // Fall through to static snapshot
  }

  const staticRes = await fetch(`./data/comps.json?${bust}`, { cache: 'no-store' });
  if (!staticRes.ok) throw new Error(`HTTP ${staticRes.status}`);
  return staticRes.json();
}

async function loadComps({ forceRefresh = false } = {}) {
  state.syncing = true;
  dom.syncIcon.classList.add('spinning');
  dom.statusBanner.classList.add('hidden');

  try {
    const payload = await fetchCompsPayload(forceRefresh);
    if (!payload || !Array.isArray(payload.comps)) {
      throw new Error('Unexpected API payload');
    }
    state.data = payload;
    saveJson(STORAGE_KEYS.CACHED_PAYLOAD, payload);
    onDataLoaded();
  } catch (err) {
    console.error('Failed to sync live comps:', err);
    if (!state.data) {
      const cached = loadJson(STORAGE_KEYS.CACHED_PAYLOAD, null);
      if (cached && Array.isArray(cached.comps)) {
        state.data = cached;
        onDataLoaded();
        showStatus('Offline or sync failed — showing last cached snapshot.');
        return;
      }
      dom.compGrid.innerHTML = `
        <div class="loading-state">
          <div>Could not load live meta data (${esc(err.message)}).</div>
          <button type="button" class="back-btn" id="retry-load-btn">Retry Sync</button>
        </div>
      `;
      document.getElementById('retry-load-btn')?.addEventListener('click', () => loadComps({ forceRefresh: true }));
    } else {
      showStatus('Refresh failed — keeping current live snapshot.');
    }
  } finally {
    state.syncing = false;
    dom.syncIcon.classList.remove('spinning');
  }
}

function showStatus(msg) {
  dom.statusBanner.textContent = msg;
  dom.statusBanner.classList.remove('hidden');
}

function onDataLoaded() {
  const { meta, comps } = state.data;
  const gamesTag = meta.metaTftGames ? ` · ${formatGames(meta.metaTftGames)}` : '';
  dom.patchBadge.textContent = `S${meta.set} · ${meta.patch}${gamesTag}`;
  if (meta.fetchedAt) {
    const syncedStr = new Date(meta.fetchedAt).toLocaleString();
    dom.patchBadge.title = `Sources: ${(meta.sources || []).join(' + ')} | Synced: ${syncedStr}`;
    dom.syncBtn.title = `Force refresh live data (Last synced: ${syncedStr})`;
  }

  if (state.pinnedCompId && !comps.some((c) => c.id === state.pinnedCompId)) {
    state.pinnedCompId = null;
    localStorage.removeItem(STORAGE_KEYS.PINNED);
  }

  if (!state.activeCompId) {
    const hashComp = location.hash.replace(/^#\/?/, '').trim();
    if (hashComp && comps.some((c) => c.id === hashComp)) {
      state.activeCompId = hashComp;
      state.activeTab = 'board';
    } else if (state.pinnedCompId) {
      state.activeCompId = state.pinnedCompId;
      state.activeTab = 'board';
    }
  }

  dom.sortSelect.value = state.sortBy;
  renderAll();
}

// ==================== TAB 1: COMP SCANNER ====================
function getFilteredComps() {
  if (!state.data) return [];
  const q = state.searchQuery.trim().toLowerCase();

  const filtered = state.data.comps.filter((comp) => {
    if (state.tierFilter === 'SA' && comp.tier !== 'S' && comp.tier !== 'A') return false;
    if (state.tierFilter === 'S' && comp.tier !== 'S') return false;

    if (state.styleFilter === 'FAST' && comp.playstyleKey !== 'fast8' && comp.playstyleKey !== 'fast9') return false;
    if (state.styleFilter === 'REROLL' && !comp.playstyleKey?.startsWith('reroll')) return false;
    if (state.styleFilter === 'OPEN' && (comp.stats?.pick == null || comp.stats.pick > 0.18 || (comp.stats.avp ?? 5) > 4.45)) return false;
    if (state.styleFilter === 'GEMS' && comp.badge !== 'gem' && comp.badge !== 'hot' && comp.badge !== 'emerging') return false;

    if (!q) return true;
    const haystack = [
      comp.name,
      comp.playstyle,
      ...comp.earlyComp,
      ...comp.midBlueUnits,
      ...comp.finalComp.map((u) => u.name),
      ...comp.traits.map((t) => t.name),
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });

  filtered.sort((a, b) => {
    if (state.sortBy === 'avp') {
      const avpA = a.stats?.avp ?? (a.tierNum === 1 ? 4.25 : 4.55);
      const avpB = b.stats?.avp ?? (b.tierNum === 1 ? 4.25 : 4.55);
      if (avpA !== avpB) return avpA - avpB;
    } else if (state.sortBy === 'top4') {
      const tA = a.stats?.top4 ?? 50;
      const tB = b.stats?.top4 ?? 50;
      if (tA !== tB) return tB - tA;
    } else if (state.sortBy === 'win') {
      const wA = a.stats?.win ?? 10;
      const wB = b.stats?.win ?? 10;
      if (wA !== wB) return wB - wA;
    }
    if (a.tierNum !== b.tierNum) return a.tierNum - b.tierNum;
    return a.name.localeCompare(b.name);
  });

  return filtered;
}

function renderCompsTab() {
  if (!state.data) return;
  const list = getFilteredComps();

  if (list.length === 0) {
    dom.compGrid.innerHTML = `<div class="loading-state">No compositions match your current filter.</div>`;
    return;
  }

  dom.compGrid.innerHTML = list
    .map((comp) => {
      const isPinned = comp.id === state.pinnedCompId;
      const isActive = comp.id === state.activeCompId;
      const st = comp.stats;

      const earlyHtml = comp.earlyComp
        .map((champName) => {
          const ch = getChamp(champName);
          const lockHtml = ch.unlock
            ? `<button type="button" class="lock-badge" data-unlock-champ="${esc(ch.name)}" title="How to unlock ${esc(ch.name)}"><img src="${UNLOCK_ICON_URL}" alt="Unlock" /></button>`
            : '';
          return `
            <div class="mini-champ">
              <div class="mini-champ-box cost-${ch.cost}">
                ${imgTag(ch.img, ch.fallbackImg, ch.name, 'portrait')}
                ${lockHtml}
              </div>
              <div class="mini-champ-name">${esc(ch.name)}</div>
            </div>
          `;
        })
        .join('');

      const blueHtml =
        comp.midBlueUnits.length > 0
          ? `<span class="blue-mid-pill" title="3-cost mid-comp pivots: ${esc(comp.midBlueUnits.join(', '))}">
               <span class="blue-dot"></span>
               <span>${esc(comp.midBlueUnits.join(' · '))}</span>
             </span>`
          : '';

      const statsStrip = st
        ? `<span class="row-stats-pill ${avpClass(st.avp)}" title="MetaTFT live (${formatGames(st.games)} games): ${st.avp} AVP, ${st.top4}% Top 4, ${st.win}% Win, ${st.pick} pick/lobby">
             <strong>${st.avp.toFixed(2)}</strong>
             <span class="rs-sep">·</span>
             <span>${Math.round(st.top4)}%</span>
             <span class="rs-sep">·</span>
             <span class="rs-win">${st.win.toFixed(0)}%W</span>
           </span>`
        : '';

      let itemsHtml = '';
      if (state.itemMode === 'completed') {
        itemsHtml = comp.completedItems
          .map((ci) => {
            const it = getItem(ci.item);
            return `
              <button type="button" class="item-chip" data-item-info="${esc(ci.item)}" title="${esc(ci.item)} (${esc(ci.holder)})">
                ${imgTag(it.img, '', ci.item)}
              </button>
            `;
          })
          .join('');
      } else {
        itemsHtml = comp.baseComponents
          .map((bc) => {
            const it = getItem(bc.name);
            return `
              <button type="button" class="part-chip" data-item-info="${esc(bc.name)}" title="${bc.count}× ${esc(bc.name)}">
                ${imgTag(it.img, '', bc.name)}
                <span class="part-count">×${bc.count}</span>
              </button>
            `;
          })
          .join('');
      }

      return `
        <article class="comp-row ${isPinned ? 'is-pinned' : ''} ${isActive ? 'is-active' : ''} ${comp.badge === 'trap' ? 'is-trap' : ''}" data-open-comp="${esc(comp.id)}">
          <div class="row-head">
            <span class="tier-pill tier-${esc(comp.tier)}">${esc(comp.tier)}</span>
            <span class="row-title">${isPinned ? '📌 ' : ''}${esc(comp.name)}</span>
            ${renderBadgeTag(comp.badge)}
            ${statsStrip}
            ${comp.teamCode ? `<button type="button" class="row-copy-btn" data-copy-code="${esc(comp.teamCode)}" data-copy-label="${esc(comp.name)}" title="Copy into TFT Team Planner" aria-label="Copy ${esc(comp.name)} to TFT">📋</button>` : ''}
          </div>
          <div class="row-sub">
            ${comp.playstyle ? `<span class="playstyle-chip">${esc(shortPlaystyle(comp.playstyle))}</span>` : ''}
            ${blueHtml}
            ${st?.pick != null && st.pick >= 0.32 ? `<span class="contest-micro high">🔥 ${st.pick}</span>` : ''}
            ${st?.pick != null && st.pick <= 0.12 ? `<span class="contest-micro low">Open</span>` : ''}
          </div>
          <div class="row-body">
            <div class="early-strip">${earlyHtml}</div>
            <div class="row-divider"></div>
            <div class="row-items">${itemsHtml}</div>
          </div>
        </article>
      `;
    })
    .join('');
}

// ==================== INLINE BOTTOM SHEETS (CHAMPION ROLE/ABILITY/UNLOCK/STATS + ITEM) ====================
function openChampSheet(champName) {
  const ch = getChamp(champName);
  const allTraits = [...(ch.origin || []), ...(ch.type || [])];

  const traitsHtml = allTraits
    .map(
      (t) => `
      <span class="sheet-trait-chip">
        <img src="${esc(traitImgUrl(t))}" alt="${esc(t)}" />
        <span>${esc(t)}</span>
      </span>
    `
    )
    .join('');

  const roleBoxHtml = ch.roleFull
    ? `
      <div class="role-sheet-box">
        <div class="role-sheet-head">
          <span>⚔️ ${esc(ch.roleFull)}</span>
          ${
            ch.stats
              ? `<span class="avp-pill ${avpClass(ch.stats.avp)}">${ch.stats.avp.toFixed(2)} AVP · ${ch.stats.top4}% T4</span>`
              : ''
          }
        </div>
        ${ch.roleRule ? `<div class="role-sheet-rule">${esc(ch.roleRule)}</div>` : ''}
      </div>
    `
    : '';

  const unlockHtml = ch.unlock
    ? `
      <div class="unlock-box">
        <div class="unlock-box-title">
          <img src="${UNLOCK_ICON_URL}" alt="Unlock" />
          <span>How to Unlock (Set ${state.data?.meta?.set || 19})</span>
        </div>
        <div class="unlock-box-text">${esc(ch.unlock)}</div>
      </div>
    `
    : '';

  const skillHtml = ch.skill
    ? `
      <div class="skill-box">
        <div class="skill-name">✨ ${esc(ch.skill.name)}</div>
        <div class="skill-desc">${esc(ch.skill.desc)}</div>
      </div>
    `
    : '';

  const isLowItem = Boolean(ch.stats?.isLowItemUnit);
  const metaBest = !isLowItem && ch.stats?.bestItems?.length ? ch.stats.bestItems.slice(0, 5) : [];
  const metaTraps = !isLowItem && ch.stats?.trapItems?.length ? ch.stats.trapItems.slice(0, 2) : [];

  const lowItemNoteHtml = isLowItem
    ? `<div class="low-item-note">💡 <strong>Trait / Utility Unit:</strong> Rarely carries 3 items in live data — prioritize items on your Main Carry &amp; Main Tank first.</div>`
    : '';

  const recRowsHtml =
    metaBest.length > 0
      ? metaBest
          .map((bi) => {
            const it = getItem(bi.name);
            const partsHtml =
              it.combine && it.combine.length > 0
                ? `<div class="recipe-parts">
                     ${it.combine
                       .map((p) => `<img src="${esc(getItem(p).img)}" alt="${esc(p)}" title="${esc(p)}" />`)
                       .join('<span>+</span>')}
                   </div>`
                : '';
            const dSign = bi.delta <= 0 ? '' : '+';
            const dCls = bi.delta <= -0.15 ? 'delta-great' : bi.delta <= 0 ? 'delta-good' : 'delta-bad';
            return `
              <div class="recipe-row">
                <img src="${esc(it.img)}" alt="${esc(it.name)}" />
                <div class="rec-info">
                  <div class="rec-title">
                    <span>${esc(it.name)}</span>
                    ${bi.consensus ? `<span class="mini-pill pill-emerald" title="Agreed by both curated guides & live MetaTFT data">✓ BiS</span>` : ''}
                  </div>
                  <div class="rec-meta">
                    <span class="delta-mini ${dCls}">${dSign}${bi.delta.toFixed(2)} Δ</span>
                    <span>${bi.pickPct}% pick</span>
                  </div>
                </div>
                ${partsHtml}
              </div>
            `;
          })
          .join('')
      : (ch.recommendedItems || [])
          .map((itemName) => {
            const it = getItem(itemName);
            const partsHtml =
              it.combine && it.combine.length > 0
                ? `<div class="recipe-parts">
                     ${it.combine
                       .map((p) => `<img src="${esc(getItem(p).img)}" alt="${esc(p)}" title="${esc(p)}" />`)
                       .join('<span>+</span>')}
                   </div>`
                : '';
            return `
              <div class="recipe-row">
                <img src="${esc(it.img)}" alt="${esc(it.name)}" />
                <span>${esc(it.name)}</span>
                ${partsHtml}
              </div>
            `;
          })
          .join('');

  const recHtml = recRowsHtml
    ? `
      <div class="sheet-rec-sec">
        <div class="sheet-rec-label">${metaBest.length > 0 ? 'Consensus Best Items (Standard Craftable · Live Δ)' : 'Curated Fallback Items &amp; Recipes'}</div>
        ${lowItemNoteHtml}
        ${recRowsHtml}
      </div>
    `
    : lowItemNoteHtml;

  const trapsHtml =
    metaTraps.length > 0
      ? `
        <div class="sheet-trap-sec">
          <div class="sheet-trap-label">⚠️ Bait / Trap Items to Avoid (Hurts Placement)</div>
          ${metaTraps
            .map((ti) => {
              const it = getItem(ti.name);
              return `
                <div class="trap-item-row">
                  <img src="${esc(it.img)}" alt="${esc(it.name)}" />
                  <span class="trap-item-name">${esc(it.name)}</span>
                  <span class="delta-pill delta-bad">+${ti.delta.toFixed(2)} Δ</span>
                  <span class="trap-pick">${ti.pickPct}% built</span>
                </div>
              `;
            })
            .join('')}
        </div>
      `
      : '';

  dom.sheetContent.innerHTML = `
    <div class="sheet-top">
      <img src="${esc(ch.img)}" alt="${esc(ch.name)}" class="sheet-portrait cost-${ch.cost}"
           onerror="if(!this.dataset.fb){this.dataset.fb=1;this.src='${esc(ch.fallbackImg)}';}" />
      <div class="sheet-title-col">
        <div id="sheet-title" class="sheet-title">
          <span>${esc(ch.name)}</span>
          <span class="sheet-cost-pill">${ch.cost}g</span>
        </div>
        <div class="sheet-traits">${traitsHtml}</div>
      </div>
      <button type="button" class="sheet-close" id="sheet-close-btn" aria-label="Close">✕</button>
    </div>
    ${roleBoxHtml}
    ${unlockHtml}
    ${skillHtml}
    ${recHtml}
    ${trapsHtml}
  `;

  dom.sheetBackdrop.classList.remove('hidden');
  document.getElementById('sheet-close-btn')?.addEventListener('click', closeSheet);
}

function openItemSheet(itemName) {
  const it = getItem(itemName);
  const tagsHtml = (it.tags || [])
    .map((t) => `<span class="mini-pill ${t === 'slam' ? 'pill-emerald' : t === 'wound' ? 'pill-rose' : 'pill-cyan'}">${esc(t.toUpperCase())}</span>`)
    .join('');

  const statHtml = it.stats
    ? `<div class="item-stat-strip">
         <span class="avp-pill ${avpClass(it.stats.avp)}">${it.stats.avp.toFixed(2)} Live AVP</span>
         <span class="mini-pill">${it.stats.top4}% Top 4</span>
         <span class="mini-pill pill-gold">${it.stats.win}% Win</span>
       </div>`
    : '';

  const recipeHtml =
    it.combine && it.combine.length > 0
      ? `
        <div class="sheet-rec-sec">
          <div class="sheet-rec-label">Crafted From</div>
          <div class="recipe-row">
            ${it.combine
              .map((p) => {
                const part = getItem(p);
                return `<img src="${esc(part.img)}" alt="${esc(part.name)}" /><span>${esc(part.name)}</span>`;
              })
              .join('<span style="color:var(--muted);font-weight:800">+</span>')}
          </div>
        </div>
      `
      : '';

  dom.sheetContent.innerHTML = `
    <div class="sheet-top">
      <img src="${esc(it.img)}" alt="${esc(it.name)}" class="sheet-portrait cost-5" />
      <div class="sheet-title-col">
        <div id="sheet-title" class="sheet-title">${esc(it.name)}</div>
        <div class="sheet-tags-row">${tagsHtml}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:4px">${esc(it.bonus || (it.isComponent ? 'Base Component' : 'Completed Item'))}</div>
      </div>
      <button type="button" class="sheet-close" id="sheet-close-btn" aria-label="Close">✕</button>
    </div>
    ${statHtml}
    ${recipeHtml}
  `;

  dom.sheetBackdrop.classList.remove('hidden');
  document.getElementById('sheet-close-btn')?.addEventListener('click', closeSheet);
}

function closeSheet() {
  dom.sheetBackdrop.classList.add('hidden');
}

let toastTimer = null;
function showToast(msg) {
  let el = document.getElementById('tft-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'tft-toast';
    el.className = 'tft-toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

async function copyTeamPlannerCode(code, label, triggerBtn) {
  let copied = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(code);
      copied = true;
    }
  } catch {
    copied = false;
  }

  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = code;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, code.length);
      copied = document.execCommand('copy');
      ta.remove();
    } catch {
      copied = false;
    }
  }

  if (copied) {
    if (triggerBtn) {
      const orig = triggerBtn.dataset.origText || triggerBtn.textContent;
      triggerBtn.dataset.origText = orig;
      triggerBtn.classList.add('copied');
      triggerBtn.textContent = orig.trim() === '📋' ? '✓' : '✓ Copied!';
      setTimeout(() => {
        triggerBtn.classList.remove('copied');
        triggerBtn.textContent = orig;
      }, 1800);
    }
    showToast(`✓ Copied ${label}! In TFT: Team Planner → Paste (Ctrl+V)`);
  } else {
    window.prompt(`Copy Team Planner Code for ${label}:`, code);
  }
}

// ==================== NAVIGATION & LAYOUT ENGINE ====================
function setTab(tab) {
  state.activeTab = tab;
  if (tab !== 'board') {
    history.replaceState(null, '', location.pathname + location.search);
  }
  renderAll();
  window.scrollTo(0, 0);
}

function openComp(compId) {
  state.activeCompId = compId;
  state.boardFlipped = false;
  history.replaceState(null, '', `#${compId}`);
  const isWide = window.innerWidth >= 740;
  if (!(state.splitMode && isWide)) {
    state.activeTab = 'board';
  }
  renderAll();
  if (!(state.splitMode && isWide)) {
    window.scrollTo(0, 0);
  }
}

function togglePin(compId) {
  if (state.pinnedCompId === compId) {
    state.pinnedCompId = null;
    localStorage.removeItem(STORAGE_KEYS.PINNED);
  } else {
    state.pinnedCompId = compId;
    localStorage.setItem(STORAGE_KEYS.PINNED, compId);
  }
  renderAll();
}

function toggleSplitMode() {
  state.splitMode = !state.splitMode;
  localStorage.setItem(STORAGE_KEYS.SPLIT_MODE, state.splitMode ? '1' : '0');
  if (state.splitMode && state.activeTab === 'board') {
    state.activeTab = 'comps';
  }
  renderAll();
}

function persistSpot() {
  saveJson(STORAGE_KEYS.MY_SPOT, {
    myComponents: state.myComponents,
    myChamps: state.myChamps,
    myEncounter: state.myEncounter,
  });
}

function renderLayoutState() {
  const isWide = window.innerWidth >= 740;
  const activeComp = state.data?.comps?.find((c) => c.id === state.activeCompId) || null;
  const pinnedComp = state.data?.comps?.find((c) => c.id === state.pinnedCompId) || null;

  const showDualSplit = isWide && state.splitMode && Boolean(activeComp);

  // Header context visibility (only show Comp filter/search bar when browsing Comps)
  const showingComps = state.activeTab === 'comps' || (showDualSplit && state.activeTab === 'comps');
  dom.filterBar.classList.toggle('hidden', !showingComps);
  dom.searchWrap.classList.toggle('hidden', !showingComps);
  dom.itemModeGroup.classList.toggle('hidden', !showingComps);

  // Pinned quick-resume bar
  const onPinnedBoard = (state.activeTab === 'board' || showDualSplit) && activeComp?.id === pinnedComp?.id;
  if (pinnedComp && !onPinnedBoard) {
    dom.pinnedBarLabel.textContent = `${pinnedComp.name} · Stage ${state.activeStage}`;
    dom.pinnedBar.classList.remove('hidden');
  } else {
    dom.pinnedBar.classList.add('hidden');
  }

  // Pane visibility
  dom.workspace.classList.toggle('split-mode', showDualSplit);
  if (showDualSplit) {
    dom.panePrimary.classList.remove('hidden');
    dom.viewBoard.classList.remove('hidden');
    const primaryTab = state.activeTab === 'board' ? 'comps' : state.activeTab;
    dom.viewComps.classList.toggle('hidden', primaryTab !== 'comps');
    dom.viewSpot.classList.toggle('hidden', primaryTab !== 'spot');
    dom.viewTools.classList.toggle('hidden', primaryTab !== 'tools');
    dom.viewCoach.classList.toggle('hidden', primaryTab !== 'coach');
  } else {
    const isBoard = state.activeTab === 'board';
    dom.panePrimary.classList.toggle('hidden', isBoard);
    dom.viewBoard.classList.toggle('hidden', !isBoard);
    dom.viewComps.classList.toggle('hidden', state.activeTab !== 'comps');
    dom.viewSpot.classList.toggle('hidden', state.activeTab !== 'spot');
    dom.viewTools.classList.toggle('hidden', state.activeTab !== 'tools');
    dom.viewCoach.classList.toggle('hidden', state.activeTab !== 'coach');
  }

  // Bottom Nav active states & badges
  dom.bottomNav.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.navTab === state.activeTab);
  });

  const spotCount =
    Object.values(state.myComponents).reduce((a, b) => a + b, 0) + state.myChamps.length;
  dom.spotDot.textContent = String(spotCount);
  dom.spotDot.classList.toggle('hidden', spotCount === 0);
  dom.boardPinDot.classList.toggle('hidden', !pinnedComp);

  // Filter active pills
  dom.tierGroup.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tier === state.tierFilter);
  });
  dom.styleGroup.querySelectorAll('.filter-chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.style === state.styleFilter);
  });
  dom.itemModeGroup.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.itemMode === state.itemMode);
  });
}

function renderAll() {
  renderLayoutState();
  if (!state.data) return;

  const isWide = window.innerWidth >= 740;
  const activeComp = state.data.comps.find((c) => c.id === state.activeCompId) || state.data.comps.find((c) => c.id === state.pinnedCompId) || null;
  if (activeComp && !state.activeCompId) state.activeCompId = activeComp.id;

  const showDualSplit = isWide && state.splitMode && Boolean(activeComp);
  const primaryTab = showDualSplit && state.activeTab === 'board' ? 'comps' : state.activeTab;

  if (primaryTab === 'comps') renderCompsTab();
  if (primaryTab === 'spot') dom.viewSpot.innerHTML = renderMySpotView(state, helpers);
  if (primaryTab === 'tools') dom.viewTools.innerHTML = renderToolsView(state, helpers);
  if (primaryTab === 'coach') dom.viewCoach.innerHTML = renderCoachView(state);
  if (state.activeTab === 'board' || showDualSplit) {
    dom.viewBoard.innerHTML = renderBoardCockpit(activeComp, state, helpers);
  }
}

// ==================== GLOBAL EVENT DELEGATION ====================
dom.brandHome.addEventListener('click', () => setTab('comps'));
dom.brandHome.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    setTab('comps');
  }
});

dom.searchInput.addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  dom.searchClear.classList.toggle('hidden', !state.searchQuery);
  renderCompsTab();
});

dom.searchClear.addEventListener('click', () => {
  state.searchQuery = '';
  dom.searchInput.value = '';
  dom.searchClear.classList.add('hidden');
  renderCompsTab();
});

dom.tierGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tier]');
  if (!btn) return;
  state.tierFilter = btn.dataset.tier;
  renderAll();
});

dom.styleGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-style]');
  if (!btn) return;
  state.styleFilter = btn.dataset.style;
  renderAll();
});

dom.sortSelect.addEventListener('change', (e) => {
  state.sortBy = e.target.value;
  localStorage.setItem(STORAGE_KEYS.SORT_BY, state.sortBy);
  renderCompsTab();
});

dom.itemModeGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-item-mode]');
  if (!btn) return;
  state.itemMode = btn.dataset.itemMode;
  localStorage.setItem(STORAGE_KEYS.ITEM_MODE, state.itemMode);
  renderAll();
});

dom.syncBtn.addEventListener('click', () => {
  if (!state.syncing) loadComps({ forceRefresh: true });
});

dom.pinnedResumeBtn.addEventListener('click', () => {
  if (state.pinnedCompId) {
    state.activeCompId = state.pinnedCompId;
    setTab('board');
  }
});

dom.pinnedUnpinBtn.addEventListener('click', () => {
  state.pinnedCompId = null;
  localStorage.removeItem(STORAGE_KEYS.PINNED);
  renderAll();
});

dom.bottomNav.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-nav-tab]');
  if (!btn) return;
  setTab(btn.dataset.navTab);
});

// Unified workspace click delegation
dom.workspace.addEventListener('click', (e) => {
  // 0. Copy Team Planner code to TFT clipboard
  const copyBtn = e.target.closest('[data-copy-code]');
  if (copyBtn) {
    e.stopPropagation();
    copyTeamPlannerCode(copyBtn.dataset.copyCode, copyBtn.dataset.copyLabel || 'Comp', copyBtn);
    return;
  }

  // 1. Champion unlock or info sheet
  const unlockBtn = e.target.closest('[data-unlock-champ]');
  if (unlockBtn) {
    e.stopPropagation();
    openChampSheet(unlockBtn.dataset.unlockChamp);
    return;
  }

  const itemBtn = e.target.closest('[data-item-info]');
  if (itemBtn) {
    e.stopPropagation();
    openItemSheet(itemBtn.dataset.itemInfo);
    return;
  }

  const champEl = e.target.closest('[data-champ-info]');
  if (champEl) {
    e.stopPropagation();
    openChampSheet(champEl.dataset.champInfo);
    return;
  }

  // 2. Nav shortcut button inside empty states
  const navShortcut = e.target.closest('[data-nav-tab]');
  if (navShortcut) {
    setTab(navShortcut.dataset.navTab);
    return;
  }

  // 3. Board Cockpit actions
  if (e.target.closest('#v2-back-btn')) {
    setTab('comps');
    return;
  }
  if (e.target.closest('#v2-pin-btn') && state.activeCompId) {
    togglePin(state.activeCompId);
    return;
  }
  if (e.target.closest('#v2-split-btn')) {
    toggleSplitMode();
    return;
  }
  if (e.target.closest('#flip-board-btn')) {
    state.boardFlipped = !state.boardFlipped;
    renderAll();
    return;
  }
  if (e.target.closest('#reset-item-checks') && state.activeCompId) {
    state.checkedItemsByComp[state.activeCompId] = {};
    saveJson(STORAGE_KEYS.CHECKED_ITEMS, state.checkedItemsByComp);
    renderAll();
    return;
  }

  const stageBtn = e.target.closest('[data-set-stage]');
  if (stageBtn) {
    state.activeStage = stageBtn.dataset.setStage;
    localStorage.setItem(STORAGE_KEYS.ACTIVE_STAGE, state.activeStage);
    renderAll();
    return;
  }

  const toggleItemBtn = e.target.closest('[data-toggle-item]');
  if (toggleItemBtn && state.activeCompId) {
    const iName = toggleItemBtn.dataset.toggleItem;
    const map = (state.checkedItemsByComp[state.activeCompId] ||= {});
    map[iName] = !map[iName];
    saveJson(STORAGE_KEYS.CHECKED_ITEMS, state.checkedItemsByComp);
    renderAll();
    return;
  }

  const toggleUnlockBtn = e.target.closest('[data-toggle-unlock]');
  if (toggleUnlockBtn && state.activeCompId) {
    const uName = toggleUnlockBtn.dataset.toggleUnlock;
    const map = (state.unlockedByComp[state.activeCompId] ||= {});
    map[uName] = !map[uName];
    saveJson(STORAGE_KEYS.UNLOCKED, state.unlockedByComp);
    renderAll();
    return;
  }

  // 4. My Spot actions
  const partAdd = e.target.closest('[data-spot-part-add]');
  if (partAdd) {
    const name = partAdd.dataset.spotPartAdd;
    state.myComponents[name] = Math.min(6, (state.myComponents[name] || 0) + 1);
    persistSpot();
    renderAll();
    return;
  }
  const partSub = e.target.closest('[data-spot-part-sub]');
  if (partSub) {
    const name = partSub.dataset.spotPartSub;
    const next = Math.max(0, (state.myComponents[name] || 0) - 1);
    if (next === 0) delete state.myComponents[name];
    else state.myComponents[name] = next;
    persistSpot();
    renderAll();
    return;
  }
  const champToggle = e.target.closest('[data-spot-champ-toggle]');
  if (champToggle) {
    const name = champToggle.dataset.spotChampToggle;
    const idx = state.myChamps.indexOf(name);
    if (idx >= 0) state.myChamps.splice(idx, 1);
    else if (state.myChamps.length < 6) state.myChamps.push(name);
    state.spotChampSearch = '';
    persistSpot();
    renderAll();
    return;
  }
  if (e.target.closest('#spot-clear-all')) {
    state.myComponents = {};
    state.myChamps = [];
    state.myEncounter = '';
    state.spotChampSearch = '';
    persistSpot();
    renderAll();
    return;
  }

  // 5. Tools & Coach sub-tabs & calculators
  const toolsTab = e.target.closest('[data-tools-tab]');
  if (toolsTab) {
    state.toolsTab = toolsTab.dataset.toolsTab;
    renderAll();
    return;
  }
  const coachTab = e.target.closest('[data-coach-tab]');
  if (coachTab) {
    state.coachTab = coachTab.dataset.coachTab;
    renderAll();
    return;
  }
  const calcSet = e.target.closest('[data-calc-set]');
  if (calcSet) {
    const [k, v] = calcSet.dataset.calcSet.split(':');
    state.oddsCalc[k] = Number(v);
    renderAll();
    return;
  }
  const calcDelta = e.target.closest('[data-calc-delta]');
  if (calcDelta) {
    const [k, d] = calcDelta.dataset.calcDelta.split(':');
    state.oddsCalc[k] = Math.max(0, Math.min(18, (state.oddsCalc[k] || 0) + Number(d)));
    renderAll();
    return;
  }
  const baseBtn = e.target.closest('[data-select-base]');
  if (baseBtn) {
    state.selectedBaseItem = baseBtn.dataset.selectBase;
    renderAll();
    return;
  }
  const augTier = e.target.closest('[data-aug-tier]');
  if (augTier) {
    state.augmentTier = augTier.dataset.augTier;
    renderAll();
    return;
  }
  const augCat = e.target.closest('[data-aug-cat]');
  if (augCat) {
    state.augmentCat = augCat.dataset.augCat;
    renderAll();
    return;
  }

  // 6. Open Comp Card (last, so inner buttons take priority!)
  const compCard = e.target.closest('[data-open-comp]');
  if (compCard) {
    openComp(compCard.dataset.openComp);
  }
});

// Delegated input & change handlers inside workspace (for My Spot & Augments live search)
dom.workspace.addEventListener('input', (e) => {
  if (e.target.id === 'spot-champ-input') {
    const caret = e.target.selectionStart;
    state.spotChampSearch = e.target.value;
    dom.viewSpot.innerHTML = renderMySpotView(state, helpers);
    const nextInput = document.getElementById('spot-champ-input');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(caret, caret);
    }
  } else if (e.target.id === 'aug-search-input') {
    const caret = e.target.selectionStart;
    state.augmentQuery = e.target.value;
    dom.viewTools.innerHTML = renderToolsView(state, helpers);
    const nextInput = document.getElementById('aug-search-input');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(caret, caret);
    }
  }
});

dom.workspace.addEventListener('change', (e) => {
  if (e.target.id === 'spot-encounter-select') {
    state.myEncounter = e.target.value;
    persistSpot();
    renderAll();
  }
});

// Bottom sheet close handlers
dom.sheetBackdrop.addEventListener('click', (e) => {
  if (e.target === dom.sheetBackdrop) closeSheet();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSheet();
});

// Responsive layout refresh ONLY when crossing the 740px fold/unfold width breakpoint!
// (Prevents Android Chrome's collapsing address-bar height resize from wiping DOM mid-scroll!)
let lastIsWideViewport = window.innerWidth >= 740;
window.addEventListener('resize', () => {
  const isWide = window.innerWidth >= 740;
  if (isWide !== lastIsWideViewport) {
    lastIsWideViewport = isWide;
    renderAll();
  }
});

// Register PWA Service Worker & auto-refresh cleanly when a new version activates
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    let hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !sessionStorage.getItem('tft_sw_reloaded_v6')) {
        sessionStorage.setItem('tft_sw_reloaded_v6', '1');
        location.reload();
      }
      hadController = true;
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
  });
}

// Kick off live sync
loadComps();
