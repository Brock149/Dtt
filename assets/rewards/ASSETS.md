# Reward assets — sources & licenses

FINAL v1 Standard package. Swap files under `lottie/` / sound refs without touching metrics.

## Code-drawn (this repo)

| Asset | Role | License |
|---|---|---|
| `components/rewards/DotMascot.tsx` | “Dot” mascot (SVG via `react-native-svg`) | Original for DTT Match — MIT with the app |
| `components/rewards/CelebrationVariants.tsx` | Soft particles / check / high-five cards | Original — MIT with the app |
| `assets/rewards/palette.ts` | FINAL v1 palette | Original |

## Lottie (optional legacy / exchange flavor)

| File | Role | Source | License |
|---|---|---|---|
| `lottie/match-sparkle.json` | Optional swap slot | LottieFiles CDN `lf20_aEFaHc` | [Lottie Simple License](https://lottiefiles.com/page/license) |
| `lottie/streak-stars.json` | Optional swap slot | LottieFiles CDN `lf20_jbrw3hcz` | Lottie Simple License |
| `lottie/finale-confetti.json` | Optional swap slot | LottieFiles CDN `lf20_u4yrau` | Lottie Simple License |

v1 UI prefers code-drawn variants for WCAG flash control and mid-phone performance. Lottie files remain for easy art swap later (`config.ts`).

## Sounds

Existing WAVs in `assets/sounds/` (reward SFX pool). Keep Mixkit / CC0 when replacing.

## Libraries

| Package | License |
|---|---|
| `react-native-reanimated` | MIT |
| `lottie-react-native` | Apache-2.0 |
| `expo-haptics` / `expo-av` | MIT |
| `react-native-svg` | MIT |
