# Party Arcade reward assets — sources & licenses

Offline-bundled only (no runtime CDN). Theme: **Party Arcade**.

## Google Noto Animated Emoji (characters)

Downloaded unmodified from `https://fonts.gstatic.com/s/e/notoemoji/latest/<codepoint>/lottie.json`  
Site: https://googlefonts.github.io/noto-emoji-animation/  

**Copyright:** Google Inc.  
**License:** [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)  
Attribution required — see in-app credits on the Results screen and this file.

| File | Codepoint | Role |
|---|---|---|
| `lottie/noto/party-face.json` | U+1F973 | Cast |
| `lottie/noto/star-struck.json` | U+1F929 | Cast |
| `lottie/noto/party-popper.json` | U+1F389 | Cast |
| `lottie/noto/fire.json` | U+1F525 | Cast + edge fire |
| `lottie/noto/rocket.json` | U+1F680 | Cast |
| `lottie/noto/star.json` | U+2B50 | Cast / soft cheer |
| `lottie/noto/sunglasses.json` | U+1F60E | Cast |
| `lottie/noto/unicorn.json` | U+1F984 | Cast |
| `lottie/noto/trophy.json` | U+1F3C6 | Cast |
| `lottie/noto/heart-eyes.json` | U+1F60D | Cast |
| `lottie/noto/collision.json` | U+1F4A5 | Cast |
| `lottie/noto/confetti-ball.json` | U+1F38A | Cast |

## LottieFiles FX (Simple License)

Commercial OK in apps; do not republish as a competing pack.  
https://lottiefiles.com/page/license

| File | Source package / note |
|---|---|
| `lottie/fx/confetti-cannon.json` | LottieFiles CDN `lf20_u4yrau` (party cannons) |
| `lottie/fx/stars-success.json` | LottieFiles CDN `lf20_jbrw3hcz` (“Successful”) |
| `lottie/fx/fireworks.json` | LottieFiles CDN `lf20_fcfjwiyb` |
| `lottie/fx/celebration.json` | Duplicate cannon pack (swap slot) |
| `lottie/finale-confetti.json` | Same family as cannon — full-screen party |

## Code-drawn (original)

| Asset | Notes |
|---|---|
| `ConfettiCannons.tsx` Reanimated particles | Big dual-corner confetti (restored & enlarged) |
| `EdgeFire.tsx` | Flame corners + glow frame (no red strobe) |
| `PartyMeter.tsx` | Rainbow “Party meter” (not “tokens”) |

## Runtime libs

`lottie-react-native` (Apache-2.0), `react-native-reanimated` (MIT), `expo-haptics` / `expo-av` (MIT).
