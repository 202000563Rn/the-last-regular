# THE LAST REGULAR: development instructions

The three briefs below are kept as written. Where they differ, the later one wins.

## Latest instructions, 16 December 2026 (summary)

- The official name is THE LAST REGULAR. Project folder and repository: `the-last-regular`.
- Reuse existing files where available; otherwise implement from the rulebook.
- Pure black ground, ivory hand-inked linework, red for discount customers, blue and mustard yellow for the players, SVG graphics.
- Initialise Git, create the GitHub repository and deploy where access permits. Test with two independent browser sessions.
- Do not redesign the game, build a presentation or add unnecessary features.

## Status and decisions

- **Board layout is provisional.** The rulebook PDF was not available during development. Of the 5,200,300 ways to arrange
  13 full-price and 12 discount blocks on a 5 x 5 field, 24 reproduce both documented games exactly (and all 24 satisfy the
  A4-A3 example). `src/engine/board.json` holds one of them. See "Confirm the board" in README.md.
- **Assumed from the site names A1 to D4:** a 5 x 5 field, letters as columns left to right, numbers as rows top to bottom.
- **Closed shops return to their owner's supply.** The brief left this open.
- **No shop left to place:** if all six of a player's shops are on the board at their turn, the turn passes back. The brief does
  not cover this. It does not arise on the provisional board, but can on some of the other 23.
- **Blue always plays first**, including in rematches.
- **"Black dots" are ivory** in the interface, following the revised visual direction.
- **Not built:** play against the computer (optional in the brief).

---

# Brief 1: development handoff

# DEVELOPMENT HANDOFF — FEEDING THE BLOCK: THE LAST REGULAR

## 1. Objective

Develop a complete, polished, online multiplayer strategy game based on the existing architectural board game:

**FEEDING THE BLOCK — THE LAST REGULAR**

This is a standalone game application, NOT a presentation website.

The game must allow two people on separate computers or phones to play against one another online through a shared game link.

The project will be developed locally in VS Code, version-controlled through GitHub and deployed as a publicly accessible website.

My deadline is tomorrow. Prioritize a reliable, visually exceptional multiplayer experience.

## 2. Source of truth

Read the attached `Feeding_the_Block.pdf` carefully, including its graphical playing board, rules and documented examples.

Inspect the existing project directory for any previously developed game engine, computational validation scripts, graphics and board data.

Reuse validated logic wherever possible.

Do not redesign the game, introduce new mechanics, change the population distribution or confuse this game with the alternative three-player One Stop experiment.

The Last Regular is the final selected game.

## 3. Game mechanics

Implement the exact board geometry and population arrangement documented in the PDF.

The starting board contains fixed full-price blocks and twelve discount blocks, with no shops initially placed.

There are two competing players:

- Player 1: Blue.
- Player 2: Gold.

Each player receives six shop pieces.

### Rule 01 — Establish

Players alternate placing one shop at an empty intersection.

A shop reaches the four surrounding blocks.

A new shop can only open if at least one surrounding full-price block is not currently reached by any other shop.

### Rule 02 — Survive

A shop remains operational only if it reaches at least one exclusive full-price block.

If multiple shops reach the same full-price block, that block provides exclusive support to none of them.

After each placement, calculate the support of every shop on the board.

Remove all unsupported shops simultaneously.

This applies to both players, including the player who just placed a shop.

Closed shops return to their owner's available supply, provided this matches the existing validated implementation. If this detail is unresolved, document the interpretation explicitly.

### Scoring

Each player receives one point for every distinct discount block reached by their surviving shops.

A discount block reached by both players scores one point for each.

A player cannot score the same discount block twice.

### Ending condition

The game ends when every full-price block is reached by at least one surviving shop after closures have been resolved.

The player reaching more discount blocks wins.

Equal scores produce a draw.

### Collective outcome

Independently of individual scores, calculate:

- Total discount blocks reached by either player.
- Total discount blocks excluded.
- Percentage of collective accessibility.
- Number of discount blocks reached by both players.
- Total surviving shops.
- Total shop closures throughout the game.

These are analytical metrics, not additional victory conditions.

## 4. Online multiplayer — essential

Implement genuine online multiplayer, not just two-player interaction on the same screen.

The workflow should be:

1. Player 1 opens the website.
2. Player 1 clicks Create Game.
3. The system creates a unique private game room.
4. Player 1 receives a shareable invitation link and room code.
5. Player 2 opens that link on another device.
6. Both players enter the same game.
7. The game synchronizes automatically in real time.

Requirements:

- No mandatory account registration.
- Optional player names.
- Exactly two active player seats per room.
- Persistent player identity across page refreshes.
- Clearly indicate which color belongs to the current user.
- Only allow the active player to make a move.
- Synchronize placements, closures, scores and turns.
- Prevent invalid moves, duplicated moves and simultaneous conflicting actions.
- Handle connection loss and reconnection.
- Allow players to return to an existing game.
- Display opponent connection status.
- Support rematches when both players agree.
- Provide a copy invitation link button.
- Clearly distinguish waiting, active and completed games.

Do not simulate multiplayer through localStorage alone.

Do not rely on client-side validation alone. Authoritatively validate every move and update the shared game state atomically.

## 5. Technical architecture

Prefer a simple static frontend with a lightweight multiplayer backend.

Recommended architecture:

- HTML, CSS and JavaScript or TypeScript.
- SVG for board rendering.
- Vite if useful for development and deployment.
- Supabase for room storage, anonymous authentication, real-time synchronization and authoritative game updates.
- GitHub for version control.
- GitHub Pages for frontend hosting.

You may choose a simpler equivalent architecture if it is demonstrably more reliable and easier to deploy.

Keep the game engine independent of the interface and multiplayer transport.

Use a deterministic rules engine.

Both local and online modes must use consistent rules and scoring.

For Supabase:

- Include all required database migration files.
- Implement appropriate row-level security policies.
- Restrict private room access to authorized participants.
- Validate seat ownership and active player identity.
- Validate moves on the backend.
- Use transactions or equivalent concurrency controls.
- Prevent clients from directly overwriting authoritative scores or game states.
- Never expose a service-role key.
- Include an environment variable example file.
- Document the exact setup procedure.

Do not claim the game is deployed or multiplayer is operational until it has been tested.

## 6. Game modes

Include three modes in the following priority order:

### A. Online multiplayer

Two human players on separate devices.

This is the primary game mode and must be completed first.

### B. Local multiplayer

Two players alternating turns on the same device.

Useful for demonstrations and offline play.

### C. Play against computer

Optional if time permits.

Use a strategically meaningful bot that evaluates immediate scoring, potential closures, defensive stability and future threats.

Do not delay the online multiplayer release to develop the bot.

## 7. Visual identity

The visual language should feel like a contemporary architectural research instrument rather than a generic commercial gaming website.

Use the existing PDF as the primary graphic reference.

Design principles:

- White or warm off-white background.
- Precise architectural grid.
- Black geometric symbols.
- Brick-red discount rings.
- Deep blue and muted ochre player pieces.
- Fine linework.
- Large, legible typography.
- Generous negative space.
- Strong alignment.
- Minimal interface elements.
- No decorative gradients.
- No unnecessary shadows.
- No cartoon illustrations.
- No generic dashboard styling.

Use SVG for the playing board so it remains crisp at every screen resolution.

The board should be the dominant visual element.

Preserve the difference between full-price blocks, discount blocks and shop placement intersections.

## 8. Main screens

### Screen 01 — Landing page

Create a minimal, visually distinctive landing page.

Title:

**FEEDING THE BLOCK**

Subtitle:

**The Last Regular**

Opening statement:

*A game of individual decisions and collective consequences.*

Primary actions:

- Create online game.
- Join online game.
- Play locally.
- How to play.

Include a subtle geometric composition inspired by Thomas Schelling's Micromotives and Macrobehavior cover and the game's original graphic vocabulary.

Avoid lengthy philosophical explanations on this screen.

### Screen 02 — Online lobby

Display:

- Game invitation link.
- Room code.
- Player colors.
- Connection status.
- Waiting for opponent.
- Copy link button.

The game begins automatically when both seats are occupied.

### Screen 03 — Main playing interface

Create a large, central board.

Suggested composition:

- Left: Blue player's score and remaining shop pieces.
- Center: Playing board.
- Right: Gold player's score and remaining shop pieces.
- Bottom: Collective accessibility and concise move feedback.

Display:

- Current turn.
- Legal placement sites.
- Remaining pieces.
- Current individual scores.
- Collective accessibility.
- Move history.

Hovering over a legal placement should preview the four affected blocks.

Do not reveal the strategically optimal move automatically.

Offer an optional analytical overlay that previews which shops are at risk of closure.

### Screen 04 — End of game

Distinguish competitive victory from collective performance.

Show:

- Winner or draw.
- Both individual scores.
- Collective accessibility.
- Number of excluded discount blocks.
- Number of closed shops.
- Final board configuration.

Include:

- Play again.
- Replay game.
- Share final outcome.
- Export board image or SVG.

The final screen should communicate the game's underlying philosophical paradox without overwhelming players with text.

## 9. Animation and feedback

The most important animation is the closure mechanism.

When a player places a new shop:

1. Animate its appearance.
2. Highlight the four blocks it reaches.
3. Indicate any full-price blocks that have become shared.
4. Identify shops that have lost their final exclusive support.
5. Animate their disappearance simultaneously.
6. Update the accessibility of affected discount blocks.
7. Update scores and pass the turn.

Use restrained, precise animations.

The player must understand why a shop disappeared.

For example:

“Gold opened at A3. Blue's A4 shop lost its last exclusive full-price block and closed.”

Display changes in collective accessibility:

“Discount blocks reached: 3 → 2.”

These explanations must derive from actual game state.

Do not let animations interfere with authoritative state synchronization.

## 10. How to play

Create a short interactive tutorial.

Use the exact A4–A3 example documented on page 2 of the PDF.

Explain the entire game through three concepts:

- Black dots keep shops alive.
- Red rings give players points.
- Shops disappear when they lose their last exclusive black dot.

Allow players to complete a practice move before starting an actual game.

The tutorial should be understandable in under one minute.

Include an accessible full rules reference.

## 11. Architectural research features

The game is also an experimental instrument for studying spatial competition and collective accessibility.

Include lightweight analytical tools if time permits:

- Move-by-move replay.
- A timeline of collective accessibility.
- Number of openings and closures.
- Final accessibility map.
- Exportable SVG board configurations.
- Downloadable JSON game records.

A game record should preserve:

- Initial board configuration.
- Move sequence.
- Player identities or anonymous labels.
- Closures after every move.
- Individual scores after every move.
- Collective accessibility after every move.
- Final outcome.
- Rules version.

This will allow completed games to become material for architectural research and future visualization.

Do not introduce additional game mechanics to support these features.

## 12. Testing and validation

Before deployment, verify the exact board and rule implementation against the attached PDF.

Replay both documented games from page 3.

GAME 01:

A1 → D3 → C3 → B3 → A4 → B4 → C2 → D1

Expected final result:

- Blue: 6.
- Gold: 6.
- Collective accessibility: 8 of 12.

GAME 02:

A1 → A3 → B3 → D2 → D4 → C1 → B4 → D1

Expected final result:

- Blue: 6.
- Gold: 6.
- Collective accessibility: 11 of 12.

Also verify the A4–A3 closure example.

Create automated tests for:

- Legal placements.
- Illegal placements.
- Shared full-price blocks.
- Simultaneous closures.
- Removal of one's own unsupported shops.
- Correct scoring.
- Shared discount blocks.
- Game termination.
- Turn enforcement.
- Room creation.
- Joining a room.
- Unauthorized moves.
- Duplicate move requests.
- Concurrent requests.
- Page refresh and reconnection.
- Rematches.

Test multiplayer using two independent browser sessions.

Confirm that both clients display identical game states after every move.

Test desktop and mobile layouts.

Do not claim that any test passed unless it was actually executed.

## 13. GitHub repository and deployment

Inspect the existing Git repository before modifying anything.

Preserve existing work.

Use a dedicated development branch where appropriate.

Prepare:

- Complete source code.
- README.md.
- .gitignore.
- .env.example.
- Database migration files.
- Automated tests.
- Deployment configuration.

The README should explain:

- How to install dependencies.
- How to run locally in VS Code.
- How to configure Supabase.
- How to execute database migrations.
- How to test the multiplayer game.
- How to build and deploy to GitHub Pages.
- How to access and share the live game URL.

Use relative asset paths and configure the correct GitHub Pages base path.

Do not commit credentials, private keys or unnecessary copyrighted source materials.

Do not force-push or overwrite existing remote work.

If GitHub and Supabase credentials are available, prepare and execute the deployment within the authorized scope.

If user authentication or project creation is required, clearly identify the exact manual steps I need to complete.

## 14. Execution priorities

My deadline is tomorrow.

Proceed in this order:

1. Inspect the existing game files.
2. Establish and test the deterministic rules engine.
3. Build the complete local playing interface.
4. Implement actual online multiplayer.
5. Test two independent online players.
6. Polish board graphics and animations.
7. Add the final results screen.
8. Prepare GitHub deployment.
9. Add optional replay, export and bot features only if the essential system is complete.

Do not spend time researching alternative games.

Do not develop a presentation.

Do not redesign the existing rules.

Do not introduce unnecessary technologies.

The final deliverable must be a functioning, shareable online strategy game with an exceptional minimalist architectural visual identity.

The quality benchmark is an online abstract strategy game: immediate to understand, reliable to play and visually distinctive.

---

# Brief 2: revised visual direction

## REVISED VISUAL DIRECTION — OVERRIDES PREVIOUS VISUAL INSTRUCTIONS

The entire game must adopt a distinctive graphic language inspired by old scientific publications, Thomas Schelling's original spatial diagrams, historical printed illustrations and architectural analytical drawings.

Refer to the attached visual references.

### Overall aesthetic

The interface should feel like an old scientific experiment brought to life through contemporary interactive technology.

It should NOT resemble a conventional gaming website, modern SaaS dashboard or generic digital board game.

The visual identity must include:

- Pure black backgrounds.
- Warm ivory-white linework.
- Slightly irregular, hand-inked geometric shapes.
- Subtle imperfections reminiscent of historical printing techniques.
- Restrained and purposeful use of color.
- Precise underlying geometric organization.
- Strong editorial typography.
- Generous negative space.
- Minimal interface elements.

The geometry should feel carefully constructed but manually drawn.

Avoid excessive grunge, paper textures, artificial aging, glowing neon effects and exaggerated chalkboard aesthetics. The reference is an old printed scientific diagram, not a school blackboard.

### Color palette

Use the following starting palette:

- Background: #000000
- Ivory-white linework: #EDE9DF
- Vermilion red: #CB5748
- Cobalt blue: #397FB5
- Mustard yellow: #D3B65E

Every color must communicate information.

White represents the underlying spatial system and full-price customers.

Red represents discount customers and their accessibility.

Blue represents Player 01.

Yellow represents Player 02.

Do not introduce additional decorative colors.

### Geometric language

Full-price customers:
Solid ivory-white circles.

Discount customers:
Red outlined circles.

Served discount customers:
Filled red circles, with optional small ownership indicators where necessary.

Commercial interventions:
Blue or yellow squares positioned at the playable intersections.

Urban grid:
Thin, slightly irregular ivory-white lines.

Economic connections:
Fine hand-inked lines connecting shops to the surrounding blocks.

Closed shops:
Briefly display their former outline before they disappear.

Legal placement sites:
Subtle white intersection markers that remain secondary to the population symbols.

Use shape, outline and fill alongside color so that the game remains understandable for color-blind players.

### Rendering technique

Use SVG as the primary rendering system.

Develop reusable graphical components for circles, squares, grid lines and connections.

Introduce subtle organic irregularities through deterministic SVG paths or carefully controlled stroke variations.

The irregularity should affect appearance only, never the actual geometry, hitboxes or game logic.

Do not regenerate random line textures every frame.

Keep typography, controls and essential gameplay information crisp and legible.

Maintain sufficient contrast at all screen sizes.

### Typography

Use an editorial serif typeface for major titles, inspired by historical academic books.

Use a restrained sans-serif or monospaced typeface for scores, coordinates, room codes and analytical annotations.

The combination should evoke a scientific publication rather than a commercial game.

### Landing page

Create an abstract geometric composition inspired by the reinterpretation of Thomas Schelling's book cover.

Use repetitive white circles interrupted by a square intervention and a changing field of colored circles.

Integrate the title:

FEEDING THE BLOCK

THE LAST REGULAR

A game of individual decisions and collective consequences.

The composition should feel like the cover of an interactive scientific book.

### Playing interface

Make the board the dominant element.

Avoid enclosing every piece of information inside cards or panels.

Place scores, turn indicators, remaining pieces and collective accessibility directly against the black background, using carefully aligned typography and fine separators.

The playing experience should feel minimal, intellectual and tactile.

### Animation language

Animations must communicate changes in spatial relationships.

When a shop opens, reveal its economic connections.

When support is shared, show the loss of exclusivity.

When a shop closes, allow its geometry to disappear while the affected accessibility changes.

Maintain the hand-drawn scientific illustration aesthetic throughout these transformations.

Avoid explosions, particle effects, celebratory confetti and decorative gaming animations.

### Final results screen

Treat the completed board as an architectural analytical drawing.

Show the individual competitive outcome alongside the collective accessibility outcome.

Make the final composition suitable for exporting and directly inserting into an architectural research presentation.

The visual identity must remain consistent across the landing page, multiplayer lobby, playing board, tutorial, replay and results screen.

### Important

These instructions override the previous white-background visual direction.

They do not modify the existing game mechanics, scoring system, online multiplayer requirements or technical architecture.

Before completing the entire visual implementation, create and inspect one working game-board view to establish the graphical language. Then apply the approved direction consistently across the application.
