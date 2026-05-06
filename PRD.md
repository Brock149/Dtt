# DTT Card Matching Game — Product Requirements Document

## 1. Overview

**Product Name:** DTT Match
**Platform:** iOS / iPadOS (tablet-first, phone-compatible)
**Target Users:** Children/patients in behavioral therapy sessions, operated by a therapist
**Purpose:** Digitize the Discrete Trial Training (DTT) card-matching exercise so therapists can run sessions on an iPad without physical card decks.

---

## 2. Problem Statement

Therapists conducting DTT sessions currently use physical card decks. Managing, shuffling, and scaling difficulty with physical cards is tedious. A digital version allows:

- Instant difficulty scaling (2 → 4 → 8 → 10+ cards)
- Built-in "messy vs. neat" rotation modes
- Rewarding animations that keep kids engaged
- Session tracking over time (future)

---

## 3. Core Gameplay

### 3.1 Setup Phase (Therapist Controls)

| Setting | Options | Default |
|---|---|---|
| Number of match pairs | 2, 3, 4, 5, 6, 8, 10 | 2 |
| Messy mode | Off / On | Off |
| Card theme | Food, Animals, Vehicles, Shapes (expandable) | Food |

### 3.2 Game Board

- **Example Row (top):** One of each card type laid out face-up in a horizontal row.
- **Draw Pile (bottom):** A shuffled stack of the matching cards. Only the top card is visible.
- Layout mirrors physical DTT: example cards on top, draw pile on bottom.

### 3.3 Matching Interaction

The player has **two ways** to match:

1. **Drag & Drop:** Drag the top draw-pile card onto its matching example card.
2. **Tap-Tap:** Tap the draw card, then tap the target example card.

### 3.4 Messy Mode

When enabled, the drawn card may appear:
- Rotated 90° (sideways)
- Rotated 180° (upside down)
- Slightly tilted (15-30°)

The child must still identify the correct match despite the orientation. Example cards always remain upright.

### 3.5 Feedback & Rewards

| Event | Feedback |
|---|---|
| Correct match | Card flies to position, green glow, "Good job!" banner, confetti particles, cheerful sound |
| Incorrect match | Card gently bounces back, subtle red flash, encouraging "Try again!" text |
| Round complete | Big celebration animation, stars, score summary |

---

## 4. Screens

### 4.1 Home Screen
- App logo / title
- "New Game" button
- "Settings" button (future: "History" button)

### 4.2 Game Setup Screen
- Number of pairs slider/selector
- Messy mode toggle
- Card theme picker (grid of theme thumbnails)
- "Start Game" button

### 4.3 Game Screen
- Example cards row (top)
- Draw pile (bottom center)
- Current card indicator / count ("Card 3 of 8")
- Pause / Exit button (corner)

### 4.4 Results Screen
- Stars earned (1-3 based on accuracy)
- "Play Again" / "Change Settings" / "Home" buttons
- Simple stats: correct on first try, total attempts

---

## 5. Card Assets

Each card needs:
- A colorful, child-friendly illustration
- Clear white background with rounded corners
- Consistent size ratio (roughly 2:3 portrait)

**Initial card set (Food theme):**
Apple, Banana, French Fries, Potato, Juice Box, Soda, Pizza, Cookie, Watermelon, Cupcake

> Placeholder colored cards with emoji/text will be used until custom art is provided.

---

## 6. Tech Stack

| Layer | Technology | Why |
|---|---|---|
| Framework | **React Native + Expo (SDK 52)** | Fast iteration, managed builds, OTA updates |
| Language | **TypeScript** | Type safety, better DX |
| Navigation | **Expo Router** | File-based routing, built into Expo |
| Animations | **React Native Reanimated 3** | 60fps native-thread animations for card moves |
| Gestures | **React Native Gesture Handler** | Drag-and-drop, tap detection |
| State | **Zustand** | Lightweight, minimal boilerplate |
| Sound | **expo-av** | Play reward / error sounds |
| Haptics | **expo-haptics** | Tactile feedback on match/mismatch |
| Icons/Assets | **Emoji placeholders → custom SVGs later** | Ship fast, polish later |
| Build/Deploy | **EAS Build + EAS Submit** | Cloud builds, TestFlight/App Store submission |

---

## 7. File Structure (Planned)

```
DTTgame/
├── app/                    # Expo Router screens
│   ├── _layout.tsx         # Root layout
│   ├── index.tsx           # Home screen
│   ├── setup.tsx           # Game setup screen
│   ├── game.tsx            # Main game screen
│   └── results.tsx         # Results screen
├── components/             # Reusable components
│   ├── Card.tsx            # Single card component
│   ├── CardRow.tsx         # Example cards row
│   ├── DrawPile.tsx        # Draw pile stack
│   ├── FeedbackOverlay.tsx # "Good job!" / "Try again!" overlay
│   └── ConfettiEffect.tsx  # Celebration particles
├── stores/                 # Zustand stores
│   └── gameStore.ts        # Game state (pairs, messy, score, etc.)
├── constants/              # Themes, card data, colors
│   ├── cards.ts            # Card definitions per theme
│   └── theme.ts            # Colors, fonts, spacing
├── utils/                  # Helpers
│   └── shuffle.ts          # Fisher-Yates shuffle
├── assets/                 # Images, sounds, fonts
│   ├── sounds/
│   └── images/
├── app.json                # Expo config
├── tsconfig.json
├── package.json
└── PRD.md                  # This file
```

---

## 8. Milestones

| # | Milestone | Scope |
|---|---|---|
| 1 | **Project scaffold** | Expo init, deps, folder structure, placeholder screens |
| 2 | **Static game board** | Render example cards + draw pile with placeholder art |
| 3 | **Drag & drop matching** | Gesture handler, match detection, card snapping |
| 4 | **Tap-tap matching** | Alternate input method |
| 5 | **Feedback & animations** | Correct/incorrect animations, sounds, confetti |
| 6 | **Messy mode** | Random rotation on drawn cards |
| 7 | **Game setup screen** | Difficulty selector, theme picker, messy toggle |
| 8 | **Results screen** | Score, stars, replay options |
| 9 | **Polish & assets** | Custom illustrations, sounds, haptics |
| 10 | **Build & deploy** | EAS build, TestFlight, App Store submission |

---

## 9. Future Considerations (Out of Scope for V1)

- Session history / progress tracking per patient
- Therapist login / multi-patient profiles
- Timed mode
- Custom card upload (therapist adds their own images)
- Android support (Expo makes this easy to add later)
- Data export for therapy reports
