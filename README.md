# TFT Coach · Live Meta & In-Game Companion (PWA)

**Live App (GitHub Pages):** [https://emmanueljay.github.io/tft-comps/](https://emmanueljay.github.io/tft-comps/)

An interactive, multi-source, patch-auto-updating Progressive Web App built for **iPad Split View / Slide Over** (side-by-side with live TFT) and **iPhone Duo** (both folded and unfolded dual-pane!).

## Live Multi-Source Auto-Sync (Zero Manual Maintenance)
Every **2 hours** (and on every patch via GitHub Actions [deploy-pages.yml](.github/workflows/deploy-pages.yml) or live `/api/comps`), the pipeline fuses:
1. **TFTactics.gg Live Bundle:** Curated Start (Lv 5) → Mid → Final 8 comps, exact 4×7 hex positioning, carousel priority, Lv 9 / swap options, Set 19 champion abilities & `🔒` unlock quests, all 68 craftable items, and all 353 live augments.
2. **MetaTFT Live Public Data (40M+ Ranked Matches):** True **AVP, Top 4%, Win%, Pick/Lobby Rate, 8-place distributions, 5-day patch trends**, live **3-Item Builds with Item Delta (`Δ`)**, live Unit/Item/Trait stats, auto-discovered **Emerging Meta Comps**, **💎 Sleeper Gem / ⚠️ Trap** auto-detection, plus exact Riot Set 19 **Champion Roles & 25 Opening Encounters**.

## 5 In-Game Modes
- **⚡ Comps Scanner:** Ultra-compact early-game opener scanner with live MetaTFT AVP/Top4/Win pills, `Fast 8/9 · Reroll · 💎 Open · 🔥 Gems` filters, `Best AVP / Top 4% / Win% / Tier` sorting, and 1-tap `Items ↔ Parts` toggle.
- **🎯 My Spot Matcher:** Tap your Stage 1–2 base components, early 1g–3g champs, and Stage 1-1 Encounter → instantly shows **🔥 Best Early Slams right now** (with live AVP) and ranks every meta comp by component match + opener hits + live AVP.
- **♟️ Live Board Cockpit:** Interactive **Stage-by-Stage Coach (`1-4` → `5-1+`)** tailored to your comp's playstyle, Start→Mid→Late Transition Map (highlighting Keep vs Sell), Set 19 `🔒` Unlock Checklist, tappable **Item Checklist** that updates your remaining Carousel parts, **3+3+2 Utility Audit** (Shred/Sunder + Anti-Heal), MetaTFT live Item Delta builds, and a **1-tap `⇄ Flip Side` 4×7 Hex Positioning Board**.
- **🛠️ Pocket Tools:** Exact Set 19 **Rolling Odds & Pool Calculator** (accounts for enemy scouted copies!), **Interactive Item Matrix** with live AVP, **353-Augment Quick Search**, and **25 Opening Encounters** tempo lookup.
- **🎓 Coach Playbook:** Distilled 10 Golden Laws, exact Set 19 Role Mana Rules, Shop Odds/XP/Damage tables, 7-Cost Unlock guides, Rank-by-Rank Climbing Drills, and quick links to all 12 top TFT stats sites.

## Run Locally
Zero `npm install` needed (pure Node 18+ ESM):
```bash
npm start
```
Open `http://localhost:3456`. To regenerate `public/data/comps.json` locally:
```bash
npm run build:data
```
