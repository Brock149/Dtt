# Reward assets — sources & licenses

Swap files under `lottie/` (and sound mappings in `config.ts`) without touching game logic.
Update this file when you replace an asset.

## Lottie (bundled JSON)

| File | Role | Source | License |
|---|---|---|---|
| `lottie/match-sparkle.json` | Optional match clip (CCO-button-animation; keep for swaps) | LottieFiles CDN package `lf20_aEFaHc` | [Lottie Simple License](https://lottiefiles.com/page/license) — commercial OK in apps; do not republish as a competing pack |
| `lottie/streak-stars.json` | Match + streak celebrations (`Successful`) | LottieFiles CDN package `lf20_jbrw3hcz` | Lottie Simple License |
| `lottie/finale-confetti.json` | Streak 10 + round finale (party cannons) | LottieFiles CDN package `lf20_u4yrau` | Lottie Simple License |

Attribution is encouraged by LottieFiles but not required under the Simple License.

## Sounds

Reward SFX still live in `assets/sounds/` (referenced from `utils/sound.ts` and `config.ts`):

| File | Notes |
|---|---|
| `../sounds/correct.wav`, `chime.wav`, `bell.wav`, `sparkle.wav`, `pop.wav` | Existing project WAVs; keep using Mixkit / CC0 replacements when swapping |

## Code-drawn effects

Particle bursts and badge pulse are drawn with `react-native-reanimated` (MIT) — no external art file.
Haptics via `expo-haptics` (Expo / MIT).

## How to replace art later

1. Drop a new `.json` into `lottie/`.
2. Point the keys in `config.ts` (`REWARD_LOTTIE`) at the new `require(...)`.
3. Record source + license in this file.
