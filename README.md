# TFT Comps · Foldable Companion (PWA)

**Live App:** [https://emmanueljay.github.io/tft-comps/](https://emmanueljay.github.io/tft-comps/)

An ultra-compact, foldable-first Progressive Web App that automatically pulls live meta team compositions, official portraits/items/traits, and Set 19 champion unlock conditions from [tftactics.gg/tierlist/team-comps/](https://tftactics.gg/tierlist/team-comps/).

## Features
- **Always-fresh auto-sync on GitHub Pages:** A GitHub Actions workflow ([deploy-pages.yml](.github/workflows/deploy-pages.yml)) fetches the latest live meta from `tftactics.gg` **every 2 hours** (and on every push or manual **Run workflow** click) and redeploys automatically.
- **View 1 — Ultra-Compact Early-Game Opener Scanner:**
  - Fits **8–9 comps per screen folded** and **16 comps per screen unfolded** (2-column grid on foldable inner displays).
  - Leads with the **initial 5 Early Comp champions** (cost-colored `1g–5g` borders + names), **Final Comp name & playstyle**, **3-cost blue mid-comp units**, and **Final Comp items** (1-tap toggle between **Items** and **Parts** base component counts).
- **View 2 — Mid/Late-Game Final Comp (TFTactics Layout):**
  - Faithful TFTactics layout: Final 8 roster, strategy note, Early Comp, readable Traits, Carousel Priority + Total Parts, Lv. 9 / Swap Options, and the **4×7 Hex Positioning Board**.
  - **Foldable Split-Pane (`◫ Split`):** On unfolded wide screens (`>= 740px`), toggle Split Mode to view View 1 and View 2 side by side.
- **`📌 Pin` Active Comp:** Persisted in `localStorage`. Returning to Chrome or reloading mid-game jumps straight back to your pinned final board.
- **Inline `🔒` Unlock & Recipe Sheet:** Tapping any champion or item opens an inline bottom sheet with their Set 19 **"How to Unlock"** requirement and component recipes without leaving the page.

---

## Install on Your Foldable Phone Like an App
1. Open **[https://emmanueljay.github.io/tft-comps/](https://emmanueljay.github.io/tft-comps/)** in **Chrome** (or Safari on iOS).
2. Tap **⋮ → Add to Home screen / Install app** (or **Share → Add to Home Screen** on iOS).
3. Launch **TFT Comps** from your Home Screen — works full-screen both folded and unfolded, with offline fallback!

---

## Run Locally (Optional)

Zero `npm install` needed (pure Node 18+ ESM):

```bash
npm start
```

Open `http://localhost:3456`. To manually regenerate the static data snapshot locally:

```bash
npm run build:data
```
