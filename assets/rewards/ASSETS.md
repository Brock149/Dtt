# Party Arcade reward assets — sources & licenses

Offline-bundled only (no runtime CDN). Theme: **Party Arcade**.  
**Rule:** ship Noto animated emoji + abstract FX only. No scene / person / desk / laptop Lotties.

## Google Noto Animated Emoji (characters)

Downloaded unmodified from `https://fonts.gstatic.com/s/e/notoemoji/latest/<codepoint>/lottie.json`  
Site: https://googlefonts.github.io/noto-emoji-animation/  

**Copyright:** Google Inc.  
**License:** [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)  
Attribution required — Results screen credits + this file.

| File | Codepoint | Role |
|---|---|---|
| `lottie/noto/party-face.json` | U+1F973 | Cast |
| `lottie/noto/star-struck.json` | U+1F929 | Cast |
| `lottie/noto/party-popper.json` | U+1F389 | Cast + milestone FX |
| `lottie/noto/fire.json` | U+1F525 | Cast |
| `lottie/noto/rocket.json` | U+1F680 | Cast |
| `lottie/noto/star.json` | U+2B50 | Cast / soft cheer |
| `lottie/noto/sunglasses.json` | U+1F60E | Cast |
| `lottie/noto/unicorn.json` | U+1F984 | Cast |
| `lottie/noto/trophy.json` | U+1F3C6 | Cast |
| `lottie/noto/heart-eyes.json` | U+1F60D | Cast |
| `lottie/noto/collision.json` | U+1F4A5 | Cast + milestone FX |
| `lottie/noto/confetti-ball.json` | U+1F38A | Cast |

## Abstract FX (LottieFiles Simple License)

Commercial OK in apps; do not republish as a competing pack.  
https://lottiefiles.com/page/license

| File | Notes |
|---|---|
| `lottie/fx/confetti-cannon.json` | Party cannons / streamers / stars only |
| `lottie/finale-confetti.json` | Full-screen abstract cannons |
| `lottie/match-sparkle.json` | Abstract ribbons / shapes starburst |

**Removed (build 15):** `fx/fireworks.json` (“Designer boy” desk/laptop scene), `fx/stars-success.json` / `streak-stars.json` (payment-check stock), duplicate `celebration.json`.

## Code-drawn (original)

| Asset | Notes |
|---|---|
| `ConfettiCannons.tsx` | Dual-corner Reanimated particles |
| `EdgeFire.tsx` | Looping Noto `fire` Lotties at corners + mid-edges under HUD (build 16 restored; plain circles were a regression) |
| `PartyMeter.tsx` | Slim rainbow Party meter in HUD band |

## Runtime libs

`lottie-react-native` (Apache-2.0), `react-native-reanimated` (MIT), `expo-haptics` / `expo-av` (MIT).
