# Dotfall — Codex handoff v2
Prepared October 1, 2026.

**Status:** revised build instructions and independently checked level data.
No game or music has been built here. Nothing has been deployed, published, or posted.

**Account decision:** Tina has confirmed that her $200 plan does not provide
Ultrafast. This handoff uses the Codex model already available to her. It makes
no Ultrafast-use claim and does not propose an Ultrafast quest entry.

**Intended destination:** ChatGPT Sites. Save a reviewable version first; public
deployment is a separate, later approval. Account availability still applies. [S1, S2]

**Files:** this is a new v2 handoff, not an overwrite of v1. Save the download as
`C:\Users\mstin\Downloads\Dotfall_Codex_Handoff_v2.md` beside the original.
The assistant created the downloadable copy in its session, not on Tina's Windows drive.

## What changed from v1

The earlier prompt's safe-color refill has been replaced with a literal
16-piece queue and seven finite column reserves. The opening, 7×8 board,
six-per-color goals, sixteen shots, character cast, and scoring remain.
Refills can now cause further cascades, with explicit ordering and scoring.

Claude's supplied v1 analysis reported 19 wins in 60 rounds for a search with
full future knowledge, 0 in 60 for a take-any-clear player, and an average of
2.2 clearing shots per round. Those numbers are attributed to Claude; the
original simulation code/results were not supplied and that v1 experiment was
not independently repeated here. They are not an apples-to-apples benchmark
against the new fixed-level policy tests below.

The revision pins the queue, reserve consumption, input mapping/cancellation,
resolution order, win/loss panels, and opening animation duration. It removes
the builder's discretion to silently rebalance the level. Tests are focused
on a small rules suite, one exact winning route, and a short browser smoke pass.

Music is now a requirement, overriding v1's optional sound-effects treatment:
a roughly 37-second original 16-bar arcade-pop loop with melody, chords, bass,
and percussion, plus independent music/effects controls. No audio service,
external track, API key, or second production workflow is needed by the brief.
The quality of the eventual composition remains to be auditioned.

The build prompt no longer asks for Ultrafast verification or recording scripts.
It starts with implementation and definition of done; it does not require a
separate planning prompt. “One prompt” means one human implementation request,
including the agent's internal testing and repairs—not a guarantee that its first
code output is correct.

## How to use

Start a new, isolated Dotfall project in a Sites-capable Codex desktop surface,
or the documented Sites workflow available to your account. Do not run this
against Clinic-Case-Manager. Paste only the build prompt below (also supplied
as a separate plain-text file). Use the model already available to you.

The agent is authorized to build and test this new game, but not to deploy or
publish it. Review the game and listen to the music before approving publication.

## Copy-paste build prompt

```text
Build “Dotfall — Sling. Connect. Cascade.” as a playable website for @Sites.
Pull back a cute dotling, launch it into a column, connect four colors, and trigger musical cascades.

DEFINITION OF DONE
Complete one polished, restartable single-player level with real gameplay,
original character art, a real background-music loop, and tested win/loss states.
Build, run, test, and repair it in this session; do not stop at a plan or mockup.
Save a reviewable Sites version without deploying or publishing it.

PRIORITIES AND SCOPE
MUST: correct rules and exact acceptance route; mouse/touch/keyboard controls;
responsive board; four recognizable dotlings; music plus mute/volume controls;
win/loss panel and Play again; saved review version.
SHOULD: expressive faces, soft landing bounce, clear aiming guide, cascade feedback.
CUT FIRST: extra particles, decorative backgrounds, elaborate character animation.
Omit best-score storage, tutorial overlays, extra levels, power-ups, and menus.

Work in a new, isolated Dotfall project, not an existing application's repository.
Do not modify Clinic-Case-Manager or any of its files. Use the supported Sites
starter and the simplest suitable frontend, preferably TypeScript with SVG/CSS.
No GitHub remote, backend, accounts, database, multiplayer, AI calls, external
asset services, physics engine, or 3D engine. This is a general-audience puzzle,
not a product targeting children under 13 or the applicable age of digital consent.
No third-party game names, copied characters, or OpenAI art/branding in the UI.

RULES — IMPLEMENT THESE BEFORE DECORATIVE POLISH
The board is 7 columns by 8 rows. Pieces stack on the bottom.
Colors: R=coral, B=periwinkle blue, G=mint green, Y=gold.
The goal is to collect at least 6 of EACH color within 16 valid shots.
Keep uncapped collected totals internally; show remaining=max(0,6-collected).
Completed colors still clear, score, and open space. They are not disabled.

Use exactly the board, queue, and finite column reserves below. Do not retune them.
Do not refill before the first shot. Read the queue from left to right.
A valid shot appends its piece above the chosen column's stack and consumes one
shot and one queue entry. Full columns and canceled gestures consume nothing.

Resolve EACH valid shot completely:
1. Find every horizontal, vertical, and both-diagonal straight run of 4 or more
   identical pieces. Connected blobs alone do not qualify.
2. Remove the union of all matching cells simultaneously. Count overlaps once.
   Wave 1 scores 10 per removed piece, wave 2 scores 20, wave 3 scores 30, etc.
3. Apply gravity, preserving survivor order in each column. Scan and clear again
   until no matches remain.
4. Then perform ONE refill batch: visit columns left to right. Any column below
   height 4 draws from its OWN reserve, leftmost unused character first, until
   height 4 or its reserve is exhausted. Append each new piece above its stack.
   Finish the entire batch BEFORE checking for matches. Never reset reserves.
5. If that batch creates matches, resume steps 1-4. Reserve-generated clears
   count toward goals and continue this shot's wave multiplier.
   Otherwise resolution ends. Empty reserves leave empty space.
6. Only now check victory, then loss. Victory takes priority on the final shot.
   Lose if fewer than all goals are complete and either 16 shots have been used
   or every column is full. Otherwise offer the next shot.
The multiplier resets for the next shot, not between refill batches.
There is no extra victory, drop, or unused-shot score bonus.

LEVEL DATA — KEEP LITERAL
Initial board, rows TOP TO BOTTOM; "." means empty:
.......
.......
.......
.BBB...
.RRRBGY
GYBGYBG
YBGYBGY
BGYBGYG

Shot queue, exactly 16 pieces:
RYGBGYRBRYGGBYBR

Reserves, columns 1-7 from LEFT TO RIGHT; each string is consumed LEFT TO RIGHT:
1: YRYGBY
2: YYBGRY
3: GRGYYG
4: RGYRBY
5: BBRYGR
6: RYRBBR
7: GGYBRR

Start every reserve cursor at zero. Play again/Restart restores the board,
queue position, all reserve cursors, shots, collected totals, and score.

INPUT AND ROUND FLOW
Show the current piece, the next two pieces, shots remaining, color goals,
score, and cascade multiplier. Include one quiet initial hint: "Try column 1."

Use Pointer Events with pointer capture for the slingshot.
Let A be the launcher's center and w the rendered board width divided by 7.
During a drag:
  zeroBasedColumn = clamp(round(3 + (A.x - pointer.x) / w), 0, 6)
Pulling left therefore aims right. Use consistent viewport/CSS coordinates.
Show the chosen column, an arc, and a ghost at the actual landing cell.
Pull distance affects the visual stretch, not the rules or landing position.
Release commits only if the pointer is at least 12 CSS pixels from A.
Returning inside that dead zone, Escape, pointercancel, or capture loss before
commit cancels. An unavailable column does not consume a shot.

Also support tap/click a column then Launch, and Left/Right plus Enter/Space
when game controls have focus. Provide visible focus, text labels, and an
accessible status summary. Do not intercept keys while unrelated controls
such as the music-volume slider are focused.

Use an explicit state sequence: ready -> aiming/flight -> resolving -> ready/end.
Lock shot input during flight, clears, gravity, and refills. Keep Restart and
audio controls available. Restart cancels pending animation callbacks so an old
turn cannot mutate the new round. Keep rule results independent of animation.
Allow no overlapping shots or double-submission from pointer/click events.

Use a guided flight over the board, then down into the selected column.
Aim for 2.5-3.2 seconds from releasing the opening shot to the next ready state,
including both real clear waves and refill. Single-wave turns should feel brisk.
Respect reduced motion with short fades/state changes instead of flight/bounce;
never flash the screen. Use a clear "You did it!" or "Try again" panel with final
score and Play again, and keep the board visible behind it.

LOOK
Make the game itself dominate the first screen, not a marketing landing page.
Use a warm off-white background, a soft lavender board frame, rounded controls,
and readable contrast. Fit the board and primary controls on a narrow phone.
Create original SVG dotlings with distinct silhouettes, markings, and faces:
- Pip / R: coral, round, heart marking.
- Bloop / B: periwinkle, pill-shaped, diamond marking.
- Sprig / G: mint, rounded-square, leaf marking.
- Sunny / Y: gold, softly scalloped, star marking.
All use identical gameplay rules. Color must not be the only identifier.
Use eyes that follow the aim, a little squash during pullback, a landing bounce,
and a pleased expression when matching. Simplify animation before cutting gameplay.

MUSIC AND EFFECTS — REQUIRED, NOT PLACEHOLDERS
Compose and implement an original, seamless 16-bar instrumental loop in 4/4 at
104 BPM, about 37 seconds long. Style: soft arcade-pop with a bell/marimba-like
lead, warm chord pad, rounded bass, and light kick/snare/shaker percussion.
Use two related 8-bar phrases with melodic variation, rests, and a small fill.
Suggested harmony: Cmaj7, Am7, Fmaj7, G6, two bars each, repeated with variation.
Author a fixed melody and arrangement. Do not copy an existing tune or substitute
a two-second beep pattern, isolated effects, silence, or a future music TODO.
Avoid harsh square-wave bleeps and an over-loud mix.

Use ordinary browser Web Audio, with note data and synthesis in the source.
Prefer rendering the short arrangement once to a reusable loop buffer; otherwise
schedule against the audio clock. Do not use a frame timer as the musical clock.
Use soft attack/release envelopes, conservative gains, and a clean loop boundary.
No external music downloads, paid APIs, API keys, or additional audio framework.

Use a Play button to start the round and create/resume audio from that user gesture.
Show Music on/off, a music-volume slider starting at 25%, and Effects on/off;
allow both to be disabled before Play. No audio before user interaction.
Provide soft launch/landing sounds, rising in-key cascade chimes, and brief
win/loss cadences. Background music must remain quieter than gameplay feedback.
Use one live AudioContext and at most one music loop, even after repeated restarts.
Pause audio while the tab is hidden; resume only when permitted and still enabled.
Catch audio failures and keep the game playable, with a visible Enable audio
control when appropriate. Do not mistake browser-blocked playback for a reason
to omit music. Keep audio code separate from board rules.

TESTS
Keep the board engine independent of the UI. Use the lightest available test runner.
A compact table-driven suite should cover line directions/overlap, gravity,
reserve order/exhaustion, final-shot victory priority, loss, and clean restart.

Mandatory acceptance checks:
- The initial board contains zero matches.
- R into column 1 clears exactly 4 R, then exactly 7 B: 180 points.
  The subsequent refill creates NO extra opening clear.
- After that opening and refill the board is:
  .......
  .......
  .......
  .......
  RYRRBGY
  YYGGYBG
  GYGYBGY
  YGYBGYG
- From a fresh start, play these ONE-BASED columns:
  [1, 2, 4, 4, 5, 1, 3, 3]
  Scores after each complete shot must be:
  [180, 300, 340, 340, 340, 340, 340, 580]
  The game wins on shot 8, not earlier; 8 shots remain.
  Uncapped collected totals: R=8, B=11, G=8, Y=8.
  Final reserve cursors: [4, 6, 5, 4, 2, 1, 0].
These are rule-derived results, not a scripted demo. Never special-case the route
or change the fixtures/expected results to conceal an implementation error.

Do one desktop and one narrow-phone browser smoke pass with available tools:
play the opening, verify a drag cancellation and no double shot, use the
tap/keyboard alternative, reach an end panel, restart during resolution,
and check audio controls and absence of duplicated music after restart.
Check at least one full music loop and its seam if audio playback/capture is
available. Otherwise mark listening quality as unverified; a passing node test
is not proof that the music sounds good. Fix observed errors and state checks
that could not be run.

DELIVERY
Save a reviewable Sites version and show the available private/local preview.
Do NOT deploy, publish, change public access, or submit a contest entry.
Do not deploy just to obtain a preview URL: deployment is not a private preview.
If this surface cannot manage Sites, leave the tested portable project ready
and report the exact blocker and the next Sites step; do not invent a URL.
Finish with the preview/version reference, tests actually run, audio-verification
status, any remaining limitation, and the next review/publishing step.
```

## Verification notes — performed for v2

### Independent rules implementations

Two separately written Python rule implementations were run in session memory:
A used bottom-up column stacks and sentinel-padded bitboards; B used a top-down
row matrix and maximal-line walking. They did not share matching or transition
functions. They used the same literal input data by design.

They agreed on:
- Zero starting matches.
- Opening removal of 4 red, then 7 blue; 40 + 140 = 180 points.
- The opening board before refill and after refill; no bonus opening clear.
- Every intermediate board, reserve cursor, collection total, and score along
  the embedded winning route.
- A win on shot 8 at 580 points, with 8 shots remaining and uncapped collections
  R=8, B=11, G=8, Y=8.
- 1,136 intermediate states across 100 additional complete simulated rollouts.
- Match sets on 500 additional arbitrary compact boards.

These are simulations of rules, not browser tests or audio/visual inspection.
The game code, interaction quality, soundtrack, accessibility, browser behavior,
and Sites saving/publication remain untested until Codex builds the actual project.

### Literal-data checks

The queue is `RYGBGYRBRYGGBYBR`: exactly 16 pieces and exactly four of each color.
Each reserve contains six pieces. Neither queue nor any reserve contains three
consecutive identical colors. Every reserve is finite and consumed independently.
There is no gameplay generator or hidden replacement data.

The opening consumes reserve cursors `[2,2,2,1,1,0,0]`.
The winning route ends with cursors `[4,6,5,4,2,1,0]`.

Piece conservation along that route:
30 starting pieces + 8 shots + 22 reserve pieces - 35 collected = 25 final pieces.

### Exact winning route

Columns are one-based, left to right. The route is:
`[1, 2, 4, 4, 5, 1, 3, 3]`

| Shot | Piece | Column | Cumulative score | Collected R / B / G / Y | Clear waves in this shot |
|---|---|---|---|---|---|
| 1 | R | 1 | 180 | 4 / 7 / 0 / 0 | 4R; 7B |
| 2 | Y | 2 | 300 | 8 / 7 / 0 / 4 | 4Y; 4R |
| 3 | G | 4 | 340 | 8 / 7 / 4 / 4 | 4G |
| 4 | B | 4 | 340 | 8 / 7 / 4 / 4 | None |
| 5 | G | 5 | 340 | 8 / 7 / 4 / 4 | None |
| 6 | Y | 1 | 340 | 8 / 7 / 4 / 4 | None |
| 7 | R | 3 | 340 | 8 / 7 / 4 / 4 | None |
| 8 | B | 3 | 580 | 8 / 11 / 8 / 8 | 4B; 4G; 4Y |

In shot 2, the red clear follows a reserve refill. In shot 8, the final yellow
clear follows a refill; all three waves share the same shot multiplier.
Those details are important: resetting the multiplier at refill changes the score.

The final board, top to bottom:
```text
.......
.......
.......
.......
Y.YRBRY
G.RGYGG
Y.GYBGY
YBYBGYG
```

This is an eight-shot acceptance route, **not a claim of optimal play**.
Six-shot wins were observed in the policy tests. No exhaustive shortest-path
proof was performed.

### Win-rate table for the selected level

**Primary protocol:** 1,000 independent policy runs per row. Each starts from
the same fixed level, follows the initial hint by putting R in column 1, then
makes its own subsequent decisions. No level data changes between runs.
Python random seeds 50000–50999 control only policy choices/tie-breaking in the
test harness; they are not part of the game.

| Simulated policy | Wins / runs | Win rate |
|---|---:|---:|
| Random legal move | 7 / 1,000 | 0.7% |
| Take any available clearing move | 759 / 1,000 | 75.9% |
| Two-shot lookahead | 986 / 1,000 | 98.6% |

Policy definitions:
- **Random:** choose uniformly among non-full columns.
- **Take any clear:** evaluate each legal move's complete resolution, including
  reserves; choose uniformly among moves producing any clear, or uniformly among
  legal moves if none clears. It does not preferentially choose needed colors.
- **Two-shot lookahead:** prefer an immediate win; otherwise evaluate the next
  shot too, prefer a projected win, and maximize total goal-capped collection,
  then score. Break ties uniformly. Re-plan after each real shot.

Both non-random policies know the rules and reserve data when evaluating moves.
These are **not measured human win rates**, and the percentage is not a promise
about a new player's experience. Selection used different seed ranges; the
primary table was evaluated only after selecting the level.

**Sensitivity check:** allow the policy to choose its first move too.
Again 1,000 runs per row; policy-choice seeds 70000–70999.

| Simulated policy | Wins / runs | Win rate |
|---|---:|---:|
| Random legal move | 0 / 1,000 | 0.0% |
| Take any available clearing move | 751 / 1,000 | 75.1% |
| Two-shot lookahead | 988 / 1,000 | 98.8% |

Differences between the two tables include ordinary variation in policy choices;
they are not estimates of a causal effect of the hint. The hint is non-binding.
It makes the opening discovery easy without scripting the game or disabling choices.

### Prompt audit

The build prompt was checked for obsolete Ultrafast obligations, gameplay seed
references, safe-color generation, bounded generator loops, discretionary level
retuning, and optional-only music. None remains. The one fixed queue and seven
reserves appear directly in the prompt. The exact score trace is included.

Victory is checked only after complete resolution, including reserve chains,
and takes priority over running out of shots. Reset restores reserve cursors
as well as the visible board. Music and animation do not affect rule results.

## Music direction and review checklist

The proposed soundtrack is original soft arcade-pop, 104 BPM, 4/4, 16 bars
(64 beats; 36.92 seconds). Its two related phrases should provide enough variation
to avoid a tiny repeated jingle. The specified four-part arrangement is modest
enough for synthesis in the source while still requiring actual music.

The prompt deliberately does not require Suno or another outside service.
It asks for fixed note data and a browser-native arrangement. This is a
self-contained build choice, not a claim that a synthesized draft will equal a
professionally produced soundtrack.

Before publishing, listen to a whole loop at comfortable volume. Check that its
repeat boundary is smooth, bass/percussion do not overpower the melody, cascade
chimes remain clear, and repeated restarts do not layer duplicate tracks.
Check muted play too. Browser automation reporting active audio nodes is not an
audition. Request repair rather than accepting silent music controls or a TODO.

## Sources and verification status

### Re-read for this revision on October 1, 2026

[S1] OpenAI, Sites developer guide.
https://learn.chatgpt.com/docs/sites
Confirmed: websites/apps/games; the word “website” or @Sites starts the workflow;
web/desktop Sites management; saving and deploying are separate; deployment URLs
are production deployments. The prompt therefore requests saving, not deploying.
A GitHub remote is not a required step in the documented workflow.

[S2] OpenAI Help Center, Creating and using ChatGPT Sites.
https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites
Confirmed: Work on web or Work/Codex in the desktop app; availability subject to
account/workspace settings; no targeting children under 13 or the applicable age
of digital consent. A “general audience” label alone does not override the actual
design and marketing; do not target the game at that prohibited audience.

[S10] W3C, Web Audio API, established 1.0 specification.
https://www.w3.org/TR/webaudio-1.0/
Technical basis for generated audio, an offline-rendered AudioBuffer, looped buffer
playback, gain envelopes, and timing against AudioContext.currentTime. This is
browser functionality, not an AI music-generation service.

[S11] Chrome for Developers, Web Audio, Autoplay Policy and Games.
https://developer.chrome.com/blog/web-audio-autoplay
Technical basis for resuming audio after user interaction. Actual preview/browser
behavior must be checked, including embedded-preview restrictions.

### Carried from v1 — NOT re-verified in this revision

These references are preserved for provenance, not asserted as newly checked.

[S3] OpenAI Help Center, ChatGPT Work and Codex.
https://help.openai.com/en/articles/20001275-chatgpt-work-and-codex
Historical Ultrafast availability reference. Superseded for this build decision by
Tina's explicit statement that her account does not have Ultrafast.

[S4] OpenAI, Getting started with dots.
https://learn.chatgpt.com/docs/dots/getting-started

[S5] OpenAI Help Center, Getting started with your dot.
https://help.openai.com/en/articles/20001530-getting-started-with-your-dot

[S6] Electronic Arts, Bejeweled Blitz.
https://www.ea.com/games/bejeweled/bejeweled-blitz

[S7] Rovio, Angry Birds POP.
https://www.rovio.com/games/angry-birds-pop/

[S8] DevDay Side Quests.
https://side-quests.openai.chatgpt.site/

[S9] DevDay Side Quest Sweepstakes — Official Rules.
https://side-quests.openai.chatgpt.site/official-rules/

In this revision, the main side-quest page returned a title without readable
requirements, and the official-rules request failed. No live submission dialog
was inspected. The next section is therefore explicitly an inherited checklist,
not a newly verified account of the live promotion.


## Submission checklist — inherited from v1, NOT re-verified

**Working deadline carried from v1 and Tina's brief:** Saturday, October 3, 2026,
4:30 p.m. Dallas / 2:30 p.m. Pacific daylight time. Check the live deadline and
dialog before submitting. [S8, S9; inherited]

### Current plan: ChatGPT Sites, not Try Ultrafast

The inherited Sites checklist calls for a 15–30-second video showing the Site and
explaining its purpose, plus both a public video-post URL and a live public
ChatGPT Site URL. It lists X, Instagram, LinkedIn, or Threads; #OpenAISideQuest;
an entry statement in the video; and a chance-to-win disclosure at the beginning
of the caption. Treat those items as a checklist to compare against the actual
current dialog, not as freshly verified rules. [S8; inherited]

After approving the private/local build, use the account's supported Sites
sharing/publishing controls and test the live game signed out. Public deployment
and posting remain Tina's later actions, not authorized by the build prompt.

A 25-second recording idea, separate from the implementation prompt:
- 0–4 seconds: title and spoken entry statement; show the real Site.
- 4–18 seconds: demonstrate aiming and genuine cascades with music audible below narration.
- 18–25 seconds: show the playable result and explain the collect-six objective.
Do not imply a standard Codex run used Ultrafast. Label any time compression.
Do not claim a one-prompt build if it ultimately needs additional human prompts.

Suggested caption, use only once its statements are true:
> Raffle entry — chance to win a prize. I built Dotfall in Codex and published it
> with ChatGPT Sites: sling a dotling, connect four, and trigger a cascade—with
> original game music. #OpenAISideQuest

### Other inherited rules retained for reference only

V1 recorded one ticket per eligible distinct challenge, up to five per person;
a separate qualifying post per challenge; and no additional tickets for repeating
one challenge. It recorded free challenge routes and no-purchase eligibility.
None of this was re-verified for v2. [S8, S9; inherited]

The earlier Try Ultrafast checklist required an under-30-second screen-share
demonstrating actual Ultrafast use and the working result. That is **not the
current submission plan**, because Tina does not have Ultrafast access.
There is no need to upgrade for this build. [S8; inherited; account access from Tina]

V1 did not establish guaranteed acceptance of one underlying project across
multiple distinct challenges. A dotling theme also does not demonstrate actual
use of the dots agent. Do not count extra tickets on that basis. [S8, S9; inherited]

## Scope and file-integrity record

No game was built in this revision session. No repository, including
Clinic-Case-Manager, was inspected or modified. Simulation code remained in
session memory. No site, account state, public post, or contest entry was changed.

The original handoff was read but not overwritten.
Original SHA-256: `3404d238c0f77c2843c406c4df68852f9b82e8a816c889b699af61bfd45b1cde`.
