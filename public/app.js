const UNLOCK_ICON_URL = 'https://sunderarmor.com/BETA/icon-unlock.png';
const STORAGE_KEYS = {
  PINNED: 'tft_companion_pinned_comp',
  ITEM_MODE: 'tft_companion_item_mode',
  SPLIT_MODE: 'tft_companion_split_mode',
  CACHED_PAYLOAD: 'tft_companion_last_payload',
};

const state = {
  data: null,
  tierFilter: 'SA', // 'SA' | 'S' | 'A' | 'ALL'
  itemMode: localStorage.getItem(STORAGE_KEYS.ITEM_MODE) || 'completed', // 'completed' | 'components'
  searchQuery: '',
  activeCompId: null,
  pinnedCompId: localStorage.getItem(STORAGE_KEYS.PINNED) || null,
  splitMode: localStorage.getItem(STORAGE_KEYS.SPLIT_MODE) === '1',
  syncing: false,
};

// DOM References
const dom = {
  brandHome: document.getElementById('brand-home'),
  patchBadge: document.getElementById('patch-badge'),
  searchInput: document.getElementById('search-input'),
  searchClear: document.getElementById('search-clear'),
  tierGroup: document.getElementById('tier-filter-group'),
  itemModeGroup: document.getElementById('item-mode-group'),
  syncBtn: document.getElementById('sync-btn'),
  syncIcon: document.getElementById('sync-icon'),
  pinnedBar: document.getElementById('pinned-bar'),
  pinnedResumeBtn: document.getElementById('pinned-resume-btn'),
  pinnedBarLabel: document.getElementById('pinned-bar-label'),
  pinnedUnpinBtn: document.getElementById('pinned-unpin-btn'),
  workspace: document.getElementById('workspace'),
  statusBanner: document.getElementById('status-banner'),
  view1: document.getElementById('view-1'),
  compGrid: document.getElementById('comp-grid'),
  view2: document.getElementById('view-2'),
  sheetBackdrop: document.getElementById('sheet-backdrop'),
  sheetContent: document.getElementById('sheet-content'),
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortPlaystyle(playstyle) {
  if (!playstyle) return '';
  return playstyle
    .replace(/^Slow Roll\s*/i, 'Roll ')
    .replace(/\((\d+)\)/, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function getChamp(name) {
  return (
    state.data?.champions?.[name] || {
      name,
      cost: 1,
      origin: [],
      type: [],
      unlock: null,
      recommendedItems: [],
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
      combine: [],
      bonus: '',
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

function imgTag(src, fallback, alt, cls = '') {
  const fbAttr = fallback ? ` onerror="if(!this.dataset.fb){this.dataset.fb=1;this.src='${esc(fallback)}';}"` : '';
  return `<img src="${esc(src)}" alt="${esc(alt)}" class="${cls}" loading="lazy" decoding="async"${fbAttr} />`;
}

// ==================== DATA FETCHING ====================
const IS_STATIC_HOST = location.hostname.endsWith('.github.io');

async function fetchCompsPayload(forceRefresh) {
  const bust = `t=${Date.now()}`;

  if (IS_STATIC_HOST) {
    const res = await fetch(`./data/comps.json?${bust}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  // Dynamic server (local Node, Vercel, Cloudflare Pages) with automatic static fallback
  try {
    const apiUrl = forceRefresh ? `./api/comps?refresh=1&${bust}` : './api/comps';
    const res = await fetch(apiUrl, forceRefresh ? { cache: 'no-store' } : undefined);
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      return await res.json();
    }
  } catch {
    // Fall through to static snapshot if running on any static server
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
    try {
      localStorage.setItem(STORAGE_KEYS.CACHED_PAYLOAD, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }

    onDataLoaded();
  } catch (err) {
    console.error('Failed to sync live comps:', err);
    if (!state.data) {
      const cached = localStorage.getItem(STORAGE_KEYS.CACHED_PAYLOAD);
      if (cached) {
        try {
          state.data = JSON.parse(cached);
          onDataLoaded();
          showStatus('Offline or sync failed — showing last cached TFTactics snapshot.');
          return;
        } catch {
          // fall through
        }
      }
      dom.compGrid.innerHTML = `
        <div class="loading-state">
          <div>Could not load live data from tftactics.gg (${esc(err.message)}).</div>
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
  dom.patchBadge.textContent = `Set ${meta.set} · ${meta.patch}`;
  if (meta.fetchedAt) {
    const syncedStr = new Date(meta.fetchedAt).toLocaleString();
    dom.patchBadge.title = `Last synced from tftactics.gg: ${syncedStr}`;
    dom.syncBtn.title = `Refresh data (Last synced: ${syncedStr})`;
  }

  // Validate pinned comp still exists in current patch
  if (state.pinnedCompId && !comps.some((c) => c.id === state.pinnedCompId)) {
    state.pinnedCompId = null;
    localStorage.removeItem(STORAGE_KEYS.PINNED);
  }

  // Handle initial route: hash -> pinned comp auto-resume (#1) -> View 1
  if (!state.activeCompId) {
    const hashComp = location.hash.replace(/^#\/?/, '').trim();
    if (hashComp && comps.some((c) => c.id === hashComp)) {
      state.activeCompId = hashComp;
    } else if (state.pinnedCompId) {
      // Upgrade #1: returning to Chrome while mid-game auto-opens your pinned comp!
      state.activeCompId = state.pinnedCompId;
    }
  }

  renderAll();
}

// ==================== RENDERING: VIEW 1 (ULTRA-COMPACT) ====================
function getFilteredComps() {
  if (!state.data) return [];
  const q = state.searchQuery.trim().toLowerCase();

  return state.data.comps.filter((comp) => {
    if (state.tierFilter === 'SA' && comp.tier !== 'S' && comp.tier !== 'A') return false;
    if (state.tierFilter === 'S' && comp.tier !== 'S') return false;
    if (state.tierFilter === 'A' && comp.tier !== 'A') return false;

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
}

function renderView1() {
  if (!state.data) return;
  const list = getFilteredComps();

  if (list.length === 0) {
    dom.compGrid.innerHTML = `<div class="loading-state">No compositions match "${esc(state.searchQuery)}".</div>`;
    return;
  }

  dom.compGrid.innerHTML = list
    .map((comp) => {
      const isPinned = comp.id === state.pinnedCompId;
      const isActive = comp.id === state.activeCompId;

      // Early 5 champions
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

      // Mid-comp 3-cost blue units pill (if any)
      const blueHtml =
        comp.midBlueUnits.length > 0
          ? `<span class="blue-mid-pill" title="3-cost mid-comp units: ${esc(comp.midBlueUnits.join(', '))}">
               <span class="blue-dot"></span>
               <span>${esc(comp.midBlueUnits.join(' · '))}</span>
             </span>`
          : '';

      // Item List (either Final Completed Items or Aggregated Base Components)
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
        <article class="comp-row ${isPinned ? 'is-pinned' : ''} ${isActive ? 'is-active' : ''}" data-open-comp="${esc(comp.id)}">
          <div class="row-head">
            <span class="tier-pill tier-${esc(comp.tier)}">${esc(comp.tier)}</span>
            <span class="row-title">${isPinned ? '📌 ' : ''}${esc(comp.name)}</span>
            ${comp.playstyle ? `<span class="playstyle-chip">${esc(shortPlaystyle(comp.playstyle))}</span>` : ''}
            ${blueHtml}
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

// ==================== RENDERING: VIEW 2 (TFTACTICS FINAL COMP) ====================
function renderView2() {
  if (!state.data || !state.activeCompId) {
    dom.view2.innerHTML = '';
    return;
  }

  const comp = state.data.comps.find((c) => c.id === state.activeCompId);
  if (!comp) return;

  const isPinned = comp.id === state.pinnedCompId;

  // Final 8-unit Roster (TFTactics top strip)
  const rosterHtml = comp.finalComp
    .map((u) => {
      const ch = getChamp(u.name);
      const starHtml = u.level >= 3 ? `<span class="star3-badge">★★★</span>` : '';
      const lockHtml = ch.unlock
        ? `<span class="lock-badge" title="Unlockable Set ${state.data.meta.set} champion"><img src="${UNLOCK_ICON_URL}" alt="Unlock" /></span>`
        : '';
      const itemsRow =
        u.items.length > 0
          ? `<div class="v2-unit-items">
               ${u.items
                 .map((itemName) => {
                   const it = getItem(itemName);
                   return `<img src="${esc(it.img)}" alt="${esc(itemName)}" title="${esc(itemName)}" data-item-info="${esc(itemName)}" loading="lazy" />`;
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

  // Early Comp section
  const earlyHtml = comp.earlyComp
    .map((name) => {
      const ch = getChamp(name);
      const lockHtml = ch.unlock
        ? `<span class="lock-badge"><img src="${UNLOCK_ICON_URL}" alt="Unlock" /></span>`
        : '';
      return `
        <div class="v2-early-unit" data-champ-info="${esc(ch.name)}">
          <div class="mini-champ-box cost-${ch.cost}">
            ${imgTag(ch.img, ch.fallbackImg, ch.name, 'portrait')}
            ${lockHtml}
          </div>
          <div class="mini-champ-name">${esc(ch.name)}</div>
        </div>
      `;
    })
    .join('');

  // Traits section (with readable labels!)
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

  // Carousel section + total base parts summary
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

  const partsSummaryHtml = comp.baseComponents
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

  // Options section (Lv. 9 & Swaps)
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

  // 4x7 Hex Board (TFTactics exact p1..p28 layout)
  const unitAt = new Map();
  for (const u of comp.finalComp) {
    if (u.pos) unitAt.set(`${u.pos.row}-${u.pos.col}`, u);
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
            <div class="hex-cell occupied cost-${ch.cost}${u.items.length > 0 ? ' has-items' : ''}" data-champ-info="${esc(ch.name)}" title="${esc(ch.name)}">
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

  dom.view2.innerHTML = `
    <div class="v2-header">
      <div class="v2-left">
        <button type="button" class="back-btn" id="v2-back-btn">← Comps</button>
        <span class="tier-pill tier-${esc(comp.tier)}" style="width:24px;height:24px;font-size:13px">${esc(comp.tier)}</span>
        <div class="v2-title-wrap">
          <div class="v2-title">${esc(comp.name)}</div>
          <div class="v2-sub">
            <span>${esc(comp.playstyle)}</span>
            <span>·</span>
            <span>Tap any champion for traits &amp; 🔒 unlock</span>
          </div>
        </div>
      </div>

      <div class="v2-actions">
        <button type="button" class="split-toggle-btn ${state.splitMode ? 'active' : ''}" id="v2-split-btn" title="Foldable split screen: keep Early Comps on left">
          ◫ Split
        </button>
        <button type="button" class="pin-btn ${isPinned ? 'pinned' : ''}" id="v2-pin-btn">
          📌 ${isPinned ? 'Pinned' : 'Pin'}
        </button>
      </div>
    </div>

    <div class="v2-card">
      <!-- Final 8 Roster -->
      <div class="v2-roster-sec">
        <div class="v2-roster-grid">${rosterHtml}</div>
        ${comp.description ? `<div class="v2-gameplan">${esc(comp.description)}</div>` : ''}
      </div>

      <!-- 4-Box TFTactics Grid -->
      <div class="v2-quad-grid">
        <div class="v2-section">
          <div class="v2-sec-title">Early Comp</div>
          <div class="v2-early-row">${earlyHtml}</div>
        </div>

        <div class="v2-section">
          <div class="v2-sec-title">Traits</div>
          <div class="traits-wrap">${traitsHtml}</div>
        </div>

        <div class="v2-section">
          <div class="v2-sec-title"><span>Carousel</span><span>Total Parts</span></div>
          <div class="carousel-flow">${carouselHtml}</div>
          <div class="carousel-parts-summary">${partsSummaryHtml}</div>
        </div>

        <div class="v2-section">
          <div class="v2-sec-title">Options</div>
          <div class="options-list">${optionsHtml || '<span style="color:var(--muted);font-size:11px">No swap options listed</span>'}</div>
        </div>
      </div>

      <!-- 4x7 Hex Positioning Board -->
      <div class="v2-board-sec">
        <div class="v2-sec-title" style="padding:0 6px">
          <span>Positioning</span>
          <span style="font-weight:600;text-transform:none;letter-spacing:0">Frontline ↑ · Backline ↓</span>
        </div>
        <div class="hex-board-container">
          <div class="hex-board">${hexRowsHtml}</div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('v2-back-btn')?.addEventListener('click', closeView2);
  document.getElementById('v2-pin-btn')?.addEventListener('click', () => togglePin(comp.id));
  document.getElementById('v2-split-btn')?.addEventListener('click', toggleSplitMode);
}

// ==================== UPGRADE #4: INLINE UNLOCK & RECIPE SHEET ====================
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

  const unlockHtml = ch.unlock
    ? `
      <div class="unlock-box">
        <div class="unlock-box-title">
          <img src="${UNLOCK_ICON_URL}" alt="Unlock" />
          <span>How to Unlock (Set ${state.data?.meta?.set || ''})</span>
        </div>
        <div class="unlock-box-text">${esc(ch.unlock)}</div>
      </div>
    `
    : '';

  const recHtml =
    ch.recommendedItems && ch.recommendedItems.length > 0
      ? `
        <div class="sheet-rec-sec">
          <div class="sheet-rec-label">Best Items &amp; Recipes</div>
          ${ch.recommendedItems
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
    ${unlockHtml}
    ${recHtml}
  `;

  dom.sheetBackdrop.classList.remove('hidden');
  document.getElementById('sheet-close-btn')?.addEventListener('click', closeSheet);
}

function openItemSheet(itemName) {
  const it = getItem(itemName);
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
        <div style="font-size:12px;color:var(--muted);margin-top:3px">${esc(it.bonus || (it.isComponent ? 'Base Component' : 'Completed Item'))}</div>
      </div>
      <button type="button" class="sheet-close" id="sheet-close-btn" aria-label="Close">✕</button>
    </div>
    ${recipeHtml}
  `;

  dom.sheetBackdrop.classList.remove('hidden');
  document.getElementById('sheet-close-btn')?.addEventListener('click', closeSheet);
}

function closeSheet() {
  dom.sheetBackdrop.classList.add('hidden');
}

// ==================== NAVIGATION & PINNING (#1) ====================
function openComp(compId) {
  state.activeCompId = compId;
  history.replaceState(null, '', `#${compId}`);
  renderAll();
  if (!state.splitMode) window.scrollTo({ top: 0, behavior: 'instant' });
}

function closeView2() {
  state.activeCompId = null;
  history.replaceState(null, '', location.pathname + location.search);
  renderAll();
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
  renderAll();
}

function renderLayoutState() {
  const hasActive = Boolean(state.activeCompId);
  const pinnedComp = state.pinnedCompId && state.data?.comps?.find((c) => c.id === state.pinnedCompId);

  // Pinned bar is shown in View 1 (when not already viewing the pinned comp)
  if (pinnedComp && (!hasActive || state.activeCompId !== pinnedComp.id)) {
    dom.pinnedBarLabel.textContent = `Active Game: ${pinnedComp.name} (${shortPlaystyle(pinnedComp.playstyle)})`;
    dom.pinnedBar.classList.remove('hidden');
  } else {
    dom.pinnedBar.classList.add('hidden');
  }

  // Toggle View 1 vs View 2 (or Split Mode on wide unfolded screens)
  if (hasActive && state.splitMode) {
    dom.workspace.classList.add('split-mode');
    dom.view1.classList.remove('hidden');
    dom.view2.classList.remove('hidden');
  } else {
    dom.workspace.classList.remove('split-mode');
    dom.view1.classList.toggle('hidden', hasActive);
    dom.view2.classList.toggle('hidden', !hasActive);
  }

  // Sync segmented button states
  dom.tierGroup.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tier === state.tierFilter);
  });
  dom.itemModeGroup.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.itemMode === state.itemMode);
  });
}

function renderAll() {
  renderLayoutState();
  renderView1();
  renderView2();
}

// ==================== EVENT WIRING ====================
dom.brandHome.addEventListener('click', closeView2);
dom.brandHome.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    closeView2();
  }
});

dom.searchInput.addEventListener('input', () => {
  state.searchQuery = dom.searchInput.value;
  dom.searchClear.classList.toggle('hidden', !state.searchQuery);
  if (state.activeCompId && !state.splitMode) {
    state.activeCompId = null;
  }
  renderAll();
});

dom.searchClear.addEventListener('click', () => {
  dom.searchInput.value = '';
  state.searchQuery = '';
  dom.searchClear.classList.add('hidden');
  renderAll();
});

dom.tierGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tier]');
  if (!btn) return;
  state.tierFilter = btn.dataset.tier;
  if (state.activeCompId && !state.splitMode) state.activeCompId = null;
  renderAll();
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
  if (state.pinnedCompId) openComp(state.pinnedCompId);
});

dom.pinnedUnpinBtn.addEventListener('click', () => {
  state.pinnedCompId = null;
  localStorage.removeItem(STORAGE_KEYS.PINNED);
  renderAll();
});

// Delegated clicks inside View 1 (card open vs lock tooltip vs item recipe)
dom.compGrid.addEventListener('click', (e) => {
  const lockBtn = e.target.closest('[data-unlock-champ]');
  if (lockBtn) {
    e.stopPropagation();
    openChampSheet(lockBtn.dataset.unlockChamp);
    return;
  }
  const itemBtn = e.target.closest('[data-item-info]');
  if (itemBtn) {
    e.stopPropagation();
    openItemSheet(itemBtn.dataset.itemInfo);
    return;
  }
  const card = e.target.closest('[data-open-comp]');
  if (card) {
    openComp(card.dataset.openComp);
  }
});

// Delegated clicks inside View 2 (item recipe vs inline champ/unlock sheet)
dom.view2.addEventListener('click', (e) => {
  const itemEl = e.target.closest('[data-item-info]');
  if (itemEl) {
    e.stopPropagation();
    openItemSheet(itemEl.dataset.itemInfo);
    return;
  }
  const champEl = e.target.closest('[data-champ-info]');
  if (champEl) {
    e.stopPropagation();
    openChampSheet(champEl.dataset.champInfo);
  }
});

dom.sheetBackdrop.addEventListener('click', (e) => {
  if (e.target === dom.sheetBackdrop) closeSheet();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!dom.sheetBackdrop.classList.contains('hidden')) closeSheet();
    else if (state.activeCompId) closeView2();
  }
});

window.addEventListener('hashchange', () => {
  const id = location.hash.replace(/^#\/?/, '').trim();
  if (!id) {
    state.activeCompId = null;
    renderAll();
  } else if (state.data?.comps?.some((c) => c.id === id)) {
    state.activeCompId = id;
    renderAll();
  }
});

// Register PWA Service Worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Initial live load
loadComps();
