# December Update — where we are and what we do next

This is the current plan. Older notes (`PRD.md`, `Features.md`, `Fixes.md`, `ToDoMay_MultiApp.md`, `ToDo_Reports.md`) are history. When they disagree with this file, this file wins.

Last code save before this update: May 6, 2026 (`save before moving`). Work resumed December 10, 2026.

## Why this exists

A therapist running discrete trial training used to deal a physical deck. This app deals it on a tablet. The kid matches a card to the array. The adult never asks the kid to pick settings.

The point of the product is the record, not the game. A BCBA, a teacher, and a parent are all trying to help the same kid, and they do not run the same program:

- Home may want the dog, a sister, the things in that house.
- A private clinic may want day-to-day objects they are teaching that week.
- A school program may want classroom targets, like math symbols.

Those are different difficulties. A 2-card family-photo session must not be averaged with a 10-card clinic session. Each place needs its own preset, its own pictures, and its own report, and the parent keeps the history when the kid leaves a clinic and joins the next one.

If a number is wrong, the next day's program is wrong. Reports have to be accurate, include a session the kid quit halfway through, export cleanly, and be readable enough that an adult can see what to practice next.

Check every change against that. A nicer animation that makes the data less trustworthy is a step backward. Stimulus (sound, color, celebration) is only for a correct answer. A wrong answer is quiet, then the extra choices fade, usually until only the correct card is left. Rewarding a wrong tap teaches the kid to tap wrong on purpose.

## The two apps

They share one Supabase project. They are not one app with a hidden admin button.

| App | Folder | Who | What they do |
|---|---|---|---|
| DTT Match | repo root | The kid, on a tablet | Sign in, pick the kid, press Play. The active preset decides array size, messy, shuffle, pictures, and how many cards stay after a wrong answer. |
| DTT Admin | `dtt-admin/` | Parent or therapist | Kids, presets, photo sets, organization, reports. |

DTT Match is landscape, version **1.2.0**, iOS build **7**, Android versionCode **7**. Bundle id `com.brock149.dttmatch`. It already has an EAS project and had reached TestFlight build 6, which expired after 90 days. Build 7 is numbered and ready, and it is **not on TestFlight yet**. The Apple provisioning profile expired during the gap, and refreshing it needs an Apple login, which has to happen in a terminal on this machine:

```
npx eas-cli build --platform ios --profile preview --auto-submit
```

Run that from the repo root. Use the `preview` profile. The `production` profile auto-increments the build number again. When the build finishes, TestFlight gets it from `--auto-submit`.

DTT Admin is portrait, version **1.1.0**, iOS build **2**, Android versionCode **2**. Bundle id `com.brock149.dttadmin`. It has **no EAS project** (`projectId` is empty). It was never on the iPhone. It was run from this computer with the Android phone plugged in:

```
cd dtt-admin
npx expo start --android
```

DTT Match on a plugged-in Android phone is the same command from the repo root, not from `dtt-admin`.

## Where we are trying to go

1. Kid opens Match, presses Play, and gets the program the adult set. No settings on the kid side.
2. Parent and each clinic can each offer presets. One preset is active. The parent has the final say on which one Play uses.
3. A kid can be in more than one organization at the same time (school, school therapy, private clinic) without mixing their programs.
4. Every tap is stored, including a two-card session that gets quit.
5. Reports are split by preset. Accuracy, speed, streaks, and per-card performance are trustworthy and the same number on every screen.
6. An adult can export that report and use it to change tomorrow's preset.
7. Later, once the numbers are trustworthy: show harder cards more often (mastery), and make infinite-mode rewards feel as good as the apps kids already like. Not before.

## Where we are now

**Playable**

- Standard mode (finish the row) and infinite mode (replace a correct card, stop at a correct-answer goal).
- Drag or tap to match. Messy (tilt / sideways). Shuffle.
- Wrong answers are quiet. After a wrong answer, choices fade down to 1, 2, or 3 cards left. Default is 1, the correct card.
- Custom photos live in Supabase. Built-in food deck is still emoji, not real art.
- Presets exist. Parent and clinic can each make named configs. Play loads whichever one is active.
- Admin has Clients, Reports, Datasets, and Org. Reports are simple line charts. Match can export a PDF. Admin cannot.
- Partial sessions are supposed to count. Built-in emoji cards are supposed to show up in reports. A running total is written during the game so a quit still leaves data.

**Not done, and why it matters**

- Reports mix every preset together. Home and clinic numbers will lie if they are averaged. This is the next real feature after a device check of the current numbers.
- A profile can belong to one organization only. The three-place story (school, therapy, private clinic) is not possible yet.
- Clinic membership was buggy: a parent could join with the code and the clinic still saw no kids, so the clinic could not see data or offer a take-home preset. A later database migration was written to copy the clinic onto the parent's existing kids. It has not been retested since May.
- Organization screen can create, join, and leave. It cannot list members, remove someone, or delete the organization.
- Admin charts are not interactive, and Admin has no PDF export.
- Infinite mode and streak rewards are placeholders. An orange border is not the reward. Leave this until the data is right.
- Per-card mastery (practice the pineapple, ease off the apple) has not been started. Do not start it until per-card counts are trusted.
- No paywall. Do not build one in this pass.
- Real card illustrations were never made.

**Scoring rules — do not "simplify" these**

This was rewritten several times because the charts and the profile totals did not match. The intended meaning, which is the usual ABA trial count:

- One trial is one card shown, from the moment it appears until it is matched.
- **First-try correct:** matched with no wrong press on that card.
- **Correct after error:** matched after at least one wrong press. It is a finished trial. It is not a first-try success.
- **Incorrect press:** each wrong tap. It is stored on the card they were supposed to match, not the wrong card they touched.
- **Accuracy on the report:** first-try correct ÷ finished trials.
- Raw wrong taps are a separate number. They must be visible. They do not replace the accuracy percentage.
- Quitting, swiping away, or only answering two cards still saves those trials.

The old complaint "incorrect answers are not counted" can mean two different bugs. Either the wrong tap was never saved, or it was saved and the percentage did not drop because the percentage is first-try accuracy. Do not change the formula until a live session shows which one is happening. A first test: play a short session, miss on purpose, finish or quit, then compare the tap you remember with Match's report and Admin's report. Those three have to agree.

**Known feel issue**

The game got sluggish when every answer, plus every faded card, started writing to the database during play. That write is why a quit session still has data. Do not remove it to make the game smoother until the quit-session test passes. If it is still laggy after that, batch the writes without dropping trials.

## Done in this December pass, not yet checked on a device

- Match version 1.2.0 / iOS build 7 / Android versionCode 7, so TestFlight will accept a new build. Admin version bumped the same way for the next USB install. Admin still has no store build.
- Saving a preset snaps the array size down to the photo set. A 6-card array cannot be saved against a 5-card set. Opening an old preset that was already too big snaps it too. Play also refuses to deal more cards than the set contains.
- Custom photos fill the card instead of sitting in a small square with empty padding. New uploads are center-cropped to a square first. Photos already uploaded only get the new fit, not a new crop.
- Admin client list has a search box.

## How to test

1. Install the new DTT Match build on the iPhone (TestFlight). Admin stays on the Android phone over USB, from `dtt-admin`.
2. In Admin, open one kid, confirm the active preset, and confirm the array size is not larger than that photo set.
3. On Match, Play that kid. Miss once on purpose. Finish, or quit after two cards.
4. In Admin, open that kid's report. The session is there. The miss is there as a wrong press. Accuracy is first-try corrects ÷ cards finished, and it matches whatever Match shows.
5. Look at a custom photo on the board and confirm it fills the card.
6. Search a client by name.

Do not start the bigger report work until step 4 is believed.

## Next steps, in order

Each item says where we are trying to go, where we are, and the next move.

### 1. Prove one session

**Goal.** An adult can trust the number they see.

**Now.** The save path and the ABA formula are in the code. Profile totals and the reports screen have disagreed before, and it has not been run since May.

**Next.** Do the device test above. Write down the taps and the three numbers (what you did, Match, Admin). If they disagree, fix that before any new report feature. If they agree, the formula stays.

### 2. Reports split by preset

**Goal.** Home, school, and clinic programs stay separate, because they are different work. An "everything" view can exist beside them. It must not be the only view.

**Now.** One chart mixes every session for that kid. Card mastery also mixes the family photos with the built-in emoji deck.

**Next.** After step 1 passes, the report asks which preset (or everything) before it draws. Accuracy, speed, and per-card lists all use that filter. Same filter on export.

### 3. Export that matches the screen

**Goal.** A therapist can hand someone a PDF of the program they are looking at and the numbers match.

**Now.** Match can share a PDF. Admin, which is where the adult actually sits, cannot. Exports have not been checked against the charts.

**Next.** Add export on the Admin report, for the preset currently selected, and diff it against the screen once.

### 4. Clinic can see the kid and offer a preset

**Goal.** Parent joins with the clinic code. The clinic sees that kid and that kid's data. The clinic can build a take-home preset, including the clinic's own pictures. The parent chooses the parent's preset or the clinic's preset. Play uses whichever is active. The parent keeps the history if they leave.

**Now.** Presets and "one active" are built. Joining a clinic did not show existing kids on the clinic account the last time it was tested. A database fix for that was written afterward and never retested.

**Next.** With two accounts (parent and clinic), join, and confirm the kid appears. Then make a clinic preset, switch the active preset, and confirm Play follows it.

### 5. More than one organization at a time

**Goal.** The same kid can be in school, in-school therapy, and a private clinic together. Each organization sees the work it is part of. The parent sees all of it. Leaving one organization does not delete the history.

**Now.** A profile has a single clinic. This is a data-model change, not a screen tweak.

**Next.** Design it before writing it. Decide what a clinic is allowed to see: only sessions played on that clinic's presets, or the full history the parent chooses to share. Ask before building.

### 6. Organization management

**Goal.** The owner can see who is in the organization, remove someone, and delete the organization.

**Now.** Create, join with a code, and leave.

**Next.** After step 4 works, add the member list and those two actions. Do not decide yet whether a clinic shares one login or has separate staff logins. That question is still open.

### 7. Client list for a real caseload

**Goal.** Finding one kid among a hundred does not mean scrolling sideways.

**Now.** Search by name was added in this pass. The list is still a plain scroll, which is fine once search works. Tapping a kid still opens a middle screen whose main action is Configure.

**Next.** Confirm search on the Android phone. Then skip the middle screen and open Configure directly. Active preset first. Tap the preset itself to edit it, not a tiny edit button. Settings as a list, not emoji plus a word. This is Admin, for adults.

### 8. Array size and photos, confirm only

**Goal.** The adult cannot assign an array the picture set cannot deal, and a photo of the dog fills the card the way an emoji did.

**Now.** Both are changed in this pass and unchecked on a device. Old photos are not re-cropped; they only fill the card differently.

**Next.** The test in "How to test". If a 5-card set still deals 4, the missing card is a load failure, not the array setting. Chase that card.

### 9. Lag, only after the data test

**Goal.** The game feels responsive, and a quit still keeps every tap.

**Now.** Each answer and each faded card writes to Supabase during play. Progress totals are pushed about every 10 seconds.

**Next.** If the iPhone still feels laggy after the new build, batch those writes. Do not go back to saving only when the session ends.

### 10. Mastery, then the feel of the game

**Goal.** The kid sees more of the cards they miss and fewer of the cards they own. Infinite mode celebrates a correct streak in a way a kid actually likes. Still no reward for a wrong answer.

**Now.** Not started, on purpose. Infinite mode runs, and the streak is a plain orange border.

**Next.** Only after per-card counts from step 1 and step 2 are trusted.

## Leave alone for now

- Paywall and "company code unlocks reports." The join code already exists. Charging for it is a later product decision.
- Replacing emoji with custom art.
- Rebuilding animations to match Endless Alphabet or Cocomelon.
- Sharing one clinic login versus staff accounts. Open question, not a bug to patch.

## Decisions still needed

- After the first live session: if the accuracy percentage should drop once per wrong tap, say so. Until then it stays first-try correct ÷ finished trials, with wrong taps shown beside it.
- When a kid is in three organizations, what is each organization allowed to see?
- Does a clinic share one login, or do staff have their own?
