# Party Arcade reward assets — sources & licenses

Offline-bundled only (no runtime CDN). Theme: **Party Arcade**.

## Pal Squad (characters)

| Path | Notes |
|---|---|
| `pal-squad/*.png` | Transparent stills (~400×400) for stamps / HUD / good_try. |
| `pal-squad/zoom-face.png` | Cropped Zoom head for Party meter / streak HUD badge. |
| `pal-squad-sprites/{char}/{action}/01.webp`…`20.webp` | Discrete **512px** frames (q95 WebP). Fixed-source bank — opacity flip only. |
| `pal-squad-sprites/{char}/*-sheet.webp` | Horizontal sheets kept for tooling / Skia experiments. |

**Credit:** Original AI-generated art for development. To be finalized by an illustrator before shipping polished art. Feet anchor ~36px from bottom of each full-body pose.

Celebrations mount all 20 frame Images once (stable `require` sources) and flip opacity — crisp like build 31, no per-tick source swaps. Stills remain for StampRow / good_try.

## Google Noto Animated Emoji (FX only)

Downloaded unmodified from `https://fonts.gstatic.com/s/e/notoemoji/latest/<codepoint>/lottie.json`  
Site: https://googlefonts.github.io/noto-emoji-animation/  

**Copyright:** Google Inc.  
**License:** [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)  
Attribution required — Results screen credits + this file.

| File | Codepoint | Role |
|---|---|---|
| `lottie/noto/party-popper.json` | U+1F389 | Milestone / fireworks FX |
| `lottie/noto/fire.json` | U+1F525 | EdgeFire continuous flame band |
| `lottie/noto/collision.json` | U+1F4A5 | Milestone / fireworks FX |

Noto face/cast Lotties (party-face, star-struck, rocket, etc.) are **retired** from reward moments as of build 18 — Pal Squad PNGs replace them. Files may remain on disk unused.

## Abstract FX (LottieFiles Simple License)

Commercial OK in apps; do not republish as a competing pack.  
https://lottiefiles.com/page/license

| File | Notes |
|---|---|
| `lottie/fx/confetti-cannon.json` | Party cannons / streamers / stars only |
| `lottie/finale-confetti.json` | Full-screen abstract cannons |
| `lottie/match-sparkle.json` | Abstract ribbons / shapes starburst |

**Removed (build 15):** `fx/fireworks.json` (“Designer boy” desk/laptop scene), `fx/stars-success.json` / `streak-stars.json` (payment-check stock), duplicate `celebration.json`.

## Party Present art and sounds

| Path | Notes |
|---|---|
| `present/gift-closed.png`, `gift-lid.png`, `gift-body.png` | Original Party Present art for the shake and lid pop. |
| `../sounds/present-yay.wav` | Kid group cheer. Freesound 627212 by golovlev.sound, CC0. |
| `../sounds/present-shake.wav` | Mixkit “Rattle toy shaking” (2821), Mixkit SFX Free License. |
| `../sounds/present-pop.wav` | Mixkit “Video game treasure” (2043), Mixkit SFX Free License. |
| `../sounds/finale-party.wav` | gilzoide `happy_theme.ogg`, OpenGameArt, CC0. Trimmed to 3.4s. |

Present applause (`present-applause.wav`) is no longer played.

## Code-drawn (original)

| Asset | Notes |
|---|---|
| `ConfettiCannons.tsx` | Dual-corner Reanimated particles |
| `EdgeFire.tsx` | Dense looping Noto `fire` Lotties under HUD |
| `PartyMeter.tsx` | Slim rainbow Party meter + Zoom face badge |
| `PalSquadActor.tsx` | Reanimated still-pose actor |

## Runtime libs

`lottie-react-native` (Apache-2.0), `react-native-reanimated` (MIT), `expo-haptics` / `expo-av` (MIT).
