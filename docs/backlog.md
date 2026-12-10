# Backlog (2026-10-23; known gaps and status refreshed 2026-11-09)

One story is one working session. Engine and dashboard stories are merged per epic, so every epic ends with a usable panel. This file is canonical for story IDs and order. Story IDs in modeling.md and dashboard.md are superseded. modeling.md sections 10b and 10c override its earlier sections. Reference designs: spec/architecture.md, spec/modeling.md, spec/dashboard.md, spec/data-sources.md. Original brainstorm: archive/plan.md.

## Status update (2026-11-09)

**Open on GitHub:** #37 (post-MVP), #40 (Sleeper blend retest, around week 11), #65 (U17 phone access), the #68 UI epic, #70 (stat app merge) and #71 (Jev for Ask), both built but still open, #72 (architecture review) and #73 (public readiness). #66 is closed.

**Landed since 2026-10-28:**
- **nfl-stat-app merged (#70, 2026-11-04).** Its history is kept. The stat backend is the `nfl_stat` package (`fantasy -> nfl_stat`, one way), its routes are under `/api/stat` and only `data/stat` is served. One play-by-play download per season is shared by the model and the stat build (`data/raw/pbp`). Explore (now Find players) and Ask are pages of this app, league points are a stat, Explore has a league filter, and Ask answers start/sit and trade questions.
- **Five-tab redesign (look F, 2026-11-04 to 2026-11-05).** This week, Lineup, Moves, Season and Players replace the old pages, with redirects. A player page (`/players/:gsisId`) replaces the side sheet, with compare and saved searches. The graphite tokens are deleted. This week has a game-day block and the scores of every matchup; the header is the Forest band.
- **Jev is Ask's intent model (#71, 2026-11-05)**, behind `INTENT_PROVIDER`, with the local Qwen server as the fallback. Eval: Jev 93/95, Qwen 78/95. Only the question text and the generic catalog are sent.
- **Architecture cleanup (#72, 2026-11-05).** Request context instead of globals, one error envelope, `data_api` split into a read facade over `_` modules, one current season, refresh run records (`refresh_runs`; a failed stage makes `make refresh` exit 1), tests grouped by subject, CLAUDE.md split by area. Item 5 is partial and item 10 has one part left; item 8 (going public) moved to #73.
- **Redesign decisions (2026-11-06).** Lineup always starts from win probability, and its matchup label reads "Even matchup". Moves shows Sleeper's trending count ("Trending: N adds across Sleeper") instead of "Likely gone". The Season heading's odds explain themselves.
- **DEF scoring fixed (2026-11-06).** Net yards allowed, fumble-return TDs, return TDs kept in points allowed, and special-teams takeaways at Sleeper's special-teams rates, all from play-by-play. DEF now matches Sleeper in 92 of 94 (Colgate) and 88 of 89 (YinzBurgh) rostered team-weeks. DEF projection tests on the corrected scoring: five mean arms and three distribution arms, none shipped; `components` and `drift` are worth a retest on 2026 weeks 9 to 17.
- **Ask expansion, steps 1 to 5 (2026-11-06).** Role-aware efficiency and undefined terms refused in code; relative time read in code and the current season by default; rankings from the model with top N and minimums; counts, shares, WOPR, RACR, passer rating and PPR points; position, rookie and opponent filters, contrasts, stat lines, and fantasy questions linked to the app's pages without the model. On the 156-question set, right answers went from 53 to 129 and wrong ones from 22 to 2.

## Feature candidates (2026-11-12 research)

A research pass listed 40 feature gaps, each checked against the code and this repo's decisions; effort is the research agent's estimate. Chunks 1 to 4 shipped in #82: C01 and C18 (real playoff bracket, 4- and 8-team playoffs, two-week rounds, reseeding, divisions), C04, C07, C29 and C38 (deadline, lineup-hole and IR to-dos, Sleeper links, copy summary), C14 (FantasyCalc archive), C03, C15, C05 and C02 (playoff-weeks ranking, K/DEF playoff points, stash list, weeks-ahead grid). The rest, one issue per chunk with full evidence:

- **Chunk 5, #83: Member fixes: Refresh button, next-refresh banner, account page, admin view.** Any time; C30 is a bug (members get forbidden on Refresh scores).
  - C30 (medium, M): 'Recheck Sleeper' for members after acting (fixes the broken Refresh scores button).
  - C31 (medium, S): Member-safe status banner with the next scheduled refresh.
  - C35 (low, S): Account page: change password, linked Sleeper user, sign out everywhere.
  - C36 (low, S): Admin: each member's leagues, league health and last seen.
- **Chunk 6, #84: Friends' leagues get the same features: stored digest and moves, per-account history, calendar feed.** Any time; build the per-account auth.db storage once for all three.
  - C17 (medium, M): Stored digest, to-dos and move ideas for friends' added leagues.
  - C32 (low, M): Keep last visit, Ask history and saved searches per account across devices.
  - C34 (medium, M): Calendar feed of deadlines (subscribe in the phone's calendar).
- **Chunk 7, #85: Waivers: waiver priority and claim plan, usage risers, trending drops.** Weeks 11 to 14 matter most.
  - C16 (medium, M): Waiver priority, claim-order plan and drop cost on each add.
  - C22 (low, S): Usage risers among free agents.
  - C23 (low, S): Sleeper trending drops as a watchlist and roster signal.
- **Chunk 8, #86: Player news: practice timeline, projection movers, handcuff map, TD dependence.** Any time.
  - C08 (medium, S): Practice and status timeline (Wed to Fri practice, depth chart, team changes).
  - C20 (medium, M): Projection movers since Tuesday for my starters and my opponent's.
  - C06 (medium, L): Handcuff and injury-insurance map.
  - C26 (low, M): Points composition (TD dependence) on player page, compare and close calls.
- **Chunk 9, #87: Lineup decision aids: force start, source spread, market view, shared-game exposure.** Any time; check the odds license (docs/decisions.md:453) before C09.
  - C19 (medium, M): Force start: price the lineup you want to play anyway.
  - C21 (low, S): Projection source spread: ours vs Sleeper vs FFToday vs props.
  - C09 (medium, M): Market view per player: implied team totals, prop lines and anytime-TD chance.
  - C25 (low, M): Shared-game exposure in 'Your matchup'.
- **Chunk 10, #88: Game day: games that matter, weather badges, win-chance swing chart.** Any time; C27 needs a new free source (NWS).
  - C24 (low, M): Which NFL games matter most to you this week.
  - C27 (medium, M): Game-day weather badges for outdoor games.
  - C28 (low, S): Win-probability swing chart for past weeks.
- **Chunk 11, #89: League history: activity feed and move ledger.** Any time; C13 benefits from the FantasyCalc archive (shipped in #82).
  - C12 (medium, M): League activity feed (adds, drops, trades), with my next opponent's moves pinned.
  - C13 (medium, M): Move ledger: what my adds, drops and trades actually returned.
- **Chunk 12, #90: Model page: coverage and calibration, score FFToday/props/blend, plus due research tests.** Any time; C39 is research, not UI, and decides what C10 and C11 report.
  - C10 (medium, L): Model scorecard: range coverage, win-chance calibration, K/DEF accuracy and lineup regret.
  - C11 (low, M): Score FFToday, props and the shipped blend on the Model scorecard.
  - C39 (high, M): Research tests now due (watch flags, Sleeper-zero rule, anytime TD, DEF arms, practice trajectory).
- **Chunk 13, #91: App shell: install on phone home screen, jump to any player.** Any time; independent of everything else.
  - C33 (low, S): Install the app on a phone home screen (web app manifest).
  - C37 (low, S): Jump to any player from anywhere (search and keyboard shortcuts).
- **Chunk 14, #92: Offseason: draft assistant for the 2027 redraft.** Offseason; uses the FantasyCalc history archived since 2026-11-12.
  - C40 (medium, L): Draft assistant for the 2027 redraft (offseason build).

Left out on purpose (rejected or parked earlier in this file or in `decisions.md`, unchanged by the research): phone push alerts, an opponent-lineup model, drag-and-drop lineups, weather as a model input (C27 is display only).

## Status (2026-10-23, end of the second working session)

**Dates:** trade deadline is week 11; issue #40 (retest the Sleeper blend weight on clean snapshots) is due around then. Open issues are listed in the 2026-11-09 update above. #41 (cleanup follow-ups) is closed.

**Done and verified on live data:** every story except E3-8 (all 36 E-series issues are closed on GitHub, #18 included; the ECR check is not in the code). Added this session: E2-2 odds snapshots, E3-6 tau from history, E3-7 DEF scoring and K/DEF projections, E4-2 player sampler, E4-5 win-probability lineup, E4-7 locks and injuries, E5-2 waiver value by re-simulation, E5-5 K/DEF streaming, and the dashboard stories (footer, range bars, objective toggle, Home actions, Outlook seeds and schedule, waiver detail and trending).

**Since 2026-10-24:** the learned projection and chance-of-playing model, teammate vacancy, the weekly digest, per-team K and DEF, a ridge K and DEF model, a trade acceptance figure, a drop-risk watch, archive backups and K and DEF snapshots, and an optional scheduled refresh.

**Not done:** E3-8 (ECR rank-to-points check, blocked on the FantasyPros redistribution terms) and everything under Post-MVP below.

**Added after the first status:** trade partner finder (one-for-one), live in-week scoring with a Refresh button, per-week injury draws (sampler and season simulation), and Sleeper projections blended 50/50 into the next four weeks.

**Added in the third working session:** replacement-level valuation (waivers, drops and trades are valued over a free-agent stand-in, with a position-strength table), trades of 1-for-1, 1-for-2, 2-for-1 and 2-for-2, an injury model by status, practice report and injury type, ceiling and floor start/sit with a game-script label, a size calibration of the baseline with projection-tier distributions, a Player outlook page (return-from-absence ratios, teammate vacancy), and environment effects (opposing corner out, offense sack rate and pass efficiency). Tested and rejected, with numbers, in `decisions.md`: per-player volatility, share trends, opponent defense, rookie status, offensive and defensive line health, starting QB out, slot corner, a different Vegas exponent, head-to-head history, FantasyPros ECR.

**Added in the cleanup pass:** point-valued effects are scaled to each league's scoring; the app binds to localhost; the stale banner names projection layers whose stage has not run; teamless players are no longer projected; 21 more tests (205 total).

**Fourth working session (phase 4):** per-player draw streams in the sampler, an effect replication rule, a calibration check with out-of-fit curves, a historical team-score test and a weekly spread by size tier (the spread was 20% too wide), small trade-page fixes, and nine tests on an open historical projection set (FantasyData, 2019-2021) that moved the game-script exponent from 0.5 to 0.25. Numbers in `decisions.md`.

**Known gaps:**
- Injury status: measured by status, practice report and injury type for the next four games; IR and similar are zero for 4 games. Defender injury curves reuse the skill-player curves. Vacancy bumps are shared equally among a team's receivers or backs.
- No slot-matchup modeling (free data has no alignment).
- Simulated draws are shared only for an identical set of players, so comparisons that change the player set (a different opponent) do not share draws.
- Live scoring uses a fixed 200-minute game window (`sim/availability.py`). `make serve` refreshes scores every 10 minutes during games, and the Refresh scores button re-pulls matchups on demand. Season odds on This week only update on `simulate`.
- The trade finder's points route searches each team's top 6 players; its need route adds each team's surplus bench players. Nothing models whether the partner accepts: the finder shows a share of past accepted trades as lopsided in market value (8 completed trades so far), not a chance.
- Win probability, the lineup page and the season odds use each team's own K and DEF projection (best rostered unit; league mean where a team has none) with a league-wide spread. `calibration` still uses league means for past weeks, because only skill-position projections were archived before 2026-10-28; K and DEF snapshots now accumulate in `streaming_snapshots`.
- The Sleeper blend weight (#40) was tested on clean weeks 7 to 13 on 2026-12-10: keep the equal-weight mean. The rule that a Sleeper 0 counts as missing for Questionable and Doubtful players is still untested (5 qualifying games by week 13; see decisions.md).
- DEF scoring matches Sleeper exactly in 92 of 94 (Colgate) and 88 of 89 (YinzBurgh) rostered team-weeks of 2026 weeks 1 to 8; the three remaining misses are listed in `decisions.md` (2026-11-06). Held out (2024 to 2026 week 6), the ridge K projection is about 1.4% to 1.8% better than the league average (marginal) (`decisions.md`, 2026-10-27). On the corrected scoring the DEF model beats the league mean by 4.5% (Colgate) and 7.1% (YinzBurgh) RMSE, 2024 to 2026 week 8 (`decisions.md`, 2026-11-06).
- Weekly lineup shortfall of opponents (about 1.75 points) and the playoff-week weighting of player value were tested and not adopted (`decisions.md`, 2026-10-28).
- tau is now estimated from history, but the spread of season win totals is untested (no league history).
- The playoff bracket, byes and tiebreaks are assumptions; the user confirmed 6 teams, byes for seeds 1 and 2, weeks 15 to 17.
- Top-player bias (#38) was investigated and not corrected: the effect is 0.2 to 0.3% of RMSE.
- No GitHub Project board (the token lacks the `project` scope; the user does not want one).

## E0 Foundation

| ID | Story | Done when |
|---|---|---|
| E0-1 | Repo scaffold: uv with Python 3.12, `src/fantasy/` layout, Makefile, `config.toml` (user id, league ids), gitignored `data/`, first commit and push to `Eliheakins/fantasy-app` | `uv run python -c "import fantasy"` works and the push lands |
| E0-2 | `store.py`: atomic parquet write, one schema dict asserted on read and write, in-memory DuckDB views over the files | A write then read round-trips and a wrong column fails loudly |
| E0-3 | GitHub Issues created from this file (the Project board needs the `project` token scope) | Issues exist for every story |

## E1 Sleeper sync, ID crosswalk, dashboard shell

| ID | Story | Done when |
|---|---|---|
| E1-1 | `sync_sleeper`: user, leagues with settings, rosters, matchups, transactions, trending, players file (24h cache). Empty starter slots arrive as `"0"`. **Spike first:** do future weeks' matchups return pairings, and what are the playoff bracket and tiebreak settings. Record the answers in decisions.md. | Both leagues land as parquet, and the spike answers are written down |
| E1-2 | Crosswalk: Sleeper ID to nflverse ID from `load_ff_playerids`, DEF by team code with a team map (`LA` vs `LAR`), name + position + team fallback, `match_method` column, manual override table. Loud failure for any unmapped rostered player. Unmatched free agents are kept and flagged "no history". | Every player on both rosters resolves or is on the override list, and unmatched free agents are listed |
| E1-3 | Streamlit shell: navigation, league and week selectors, neutral theme, `data_api.py` stubs | App opens with four empty pages |
| E1-4 | Home roster and scoring panel on real data | Both leagues show rosters and scoring labels |
| E1-5 | Freshness footer with the "Data from Sleeper" attribution Sleeper's docs ask for when using trending data, amber stale banner, "Run sync" empty state | Deleting a parquet file shows the empty state |

## E2 NFL data store

| ID | Story | Done when |
|---|---|---|
| E2-1 | `ingest_nfl`: weekly stats, snaps, injuries, schedules (spread, total, roof), depth charts, ff_opportunity, team stats for DEF; 12h TTL; handle the null `player_id` row | Any player's history is queryable by Sleeper ID |
| E2-2 | Odds snapshot stage on the free tier: core 6 prop markets, 1 snapshot per week, archive only (needs a free API key in an environment variable). Not on the fast path, but the sooner it starts the more history it builds. | One snapshot file exists and credits used are logged |

## E3 Scoring, baseline, backtest

| ID | Story | Done when |
|---|---|---|
| E3-1 | Scoring engine: Sleeper stat keys to nflverse columns, unknown key raises | 5 completed player-weeks per league match Sleeper `players_points` exactly |
| E3-2 | Historical player-week and team-week table scored for both leagues, joined to schedule | Any player-week returns league points and game context |
| E3-3 | Rolling expected-points baseline with shrinkage. Emits a **walk-forward projection history** for every past week of the backtest seasons, plus current and rest-of-season projections (neutral game context beyond week 8). | Every active rostered player has weekly and rest-of-season projections, and the history table exists |
| E3-4 | Distributions: Gamma marginals with CV by position from walk-forward residuals. Pair-table Gaussian copula shipped as constants from modeling.md 4.3 (measured 2021 to 2024); bootstrap re-estimation is post-MVP. | Marginals and the pair table are in parquet |
| E3-5 | Backtest harness on nflverse history with synthetic 1.0 and 0.5 PPR settings. Comparator is a **trailing mean** of prior weeks (no lookahead). Reports weeks +1 and +5 ahead and coverage by position. | Baseline beats the trailing mean on pinball loss at +1 and +5, or the gap is logged and fixed |
| E3-6 | Persistent per-player error `tau` by position: `tau^2 = Var(5-week-window mean error) - sigma_week^2 / 5`, floored at 0, and the weekly sigma set so `sigma_week^2 = sigma_total^2 - tau^2` (single-week variance unchanged). Can ship with provisional values first (modeling.md 10b.3). | A tau table exists and is used by the season simulator |
| E3-7 | K and DEF streaming rules (roof and implied total only), check DEF points-allowed definition against Sleeper. Until then K and DEF use a constant per-slot average. | K and DEF projections exist for the current week |
| E3-8 (optional) | ECR rank-to-points sanity check | Blocked until the FantasyPros terms question is settled |

## E4 Simulation and lineup optimizer

| ID | Story | Done when |
|---|---|---|
| E4-1 | Slot eligibility and auto-lineup by greedy fill (dedicated slots, then FLEX, then SUPER_FLEX), plus top-K lineup enumeration. No solver. | Greedy matches brute-force enumeration on both real rosters and gives a valid lineup |
| E4-2 | Joint player-level scenario sampler (copula, Gamma marginals, play-probability mixture) for the current week | Sampled means and correlations match inputs within Monte Carlo error |
| E4-3 | Schedule, standings and playoffs from Sleeper: tiebreakers, bracket and seeding from the settings found in E1-1 | Computed standings (record, points for) match Sleeper's for games played, and seeding runs on the current table |
| E4-4 | Monte Carlo season simulator: Normal team scores with persistent per-player error (tau) and `sigma_drift` of 2 points per team-week, realized Sleeper points for games already played this week, 20,000 sims, common random numbers, weekly archive. Odds are labeled "assuming current rosters". | Playoff and title probabilities sum to 6 and 1, and match a toy league |
| E4-5 | Win-probability lineup scorer with common random numbers, opponent lineup from the starters already set in Sleeper. Outputs `sim_share_better` and the confidence tag (clear at 70% or more of paired sims, lean 55 to 70%, toss-up below 55%). Says "same as max points" when true. | Report shows win probability of both lineups with a tag |
| E4-6 | Calibration: team-score coverage (PIT) over all 20 teams in 2026 weeks 1 to 7 (about 140 team-weeks), plus a check of the sampler against the analytic formula | 80% interval coverage lands between 70% and 90%, or the cause is logged |
| E4-7 | Locks and injuries: kickoff times grey locked players, injury status with an as-of date | A player whose game started is greyed and not recommended |
| E4-D1 | Range-bar and delta helpers, Lineup view with objective toggle | Lineup matches the optimizer output row for row |
| E4-D2 | Home cards: win percent, team-total range bars, top lineup action, lock state | Both leagues show on Home |
| E4-D3 | Outlook: title odds line, rank histogram, schedule table | Both charts render, the line appears once two snapshots exist |

## E5 Waivers and trades

| ID | Story | Done when |
|---|---|---|
| E5-1 | Replacement level and the cheap mean-points shortcut for adds, using E4-1's auto-lineup. Unmatched free agents appear in a separate "no history" list. | Top adds list for both leagues |
| E5-2 | Waiver value by re-simulating survivors, with suggested drop | Adds show change in playoff and title odds with a Monte Carlo error |
| E5-3 | Trade evaluator for both sides, roster-size handling, common random numbers | Prints playoff and title odds change for both teams |
| E5-4 | Deadline guards (week 11), injured players | Analyzer refuses after the deadline |
| E5-5 (optional) | K and DEF streaming waiver view | Top 3 streamers per slot for the next 3 weeks |
| E5-D1 | Waivers view with row detail and trending | Selecting a row shows the next 4 weeks |
| E5-D2 | Trade builder and result panel, Evaluate button, amber roster warnings (no market value comparison) | Choosing assets and clicking Evaluate shows both teams' before and after odds |
| E5-D3 | Home actions merged across lineup, waiver and trade | Home shows the top 3 mixed actions per league |

## Fast path to a working trade evaluator (week 11 deadline)

17 stories: E0-1, E0-2, E1-1, E1-2, E1-3, E2-1, E3-1, E3-2, E3-3, E3-4, E3-5, E4-1, E4-3, E4-4, E5-1, E5-3, E5-D2. E3-6 (tau) ships with provisional values and is estimated afterward. E4-2 is not on the path: the trade evaluator works on team-level scores, and the player-level sampler is only for the current-week lineup scorer. Start/sit and waivers stay useful through the playoffs, but the trade tool has no value after the deadline. Whether 17 stories fit before week 11 is unknown and not estimated.

## Cut order if the budget runs short

E5-5, E3-8, E5-D3, E1-5, E4-D3, E4-7, E2-2. Keep E4-6: it is the only check that the odds are sane.

## Post-MVP

Not in the first build. Plan each after the redraft version works.

**Dynasty epic**
- Position-specific age curves (fit on nflverse career data).
- Rookie model on draft capital and athleticism.
- Draft pick valuation.
- Time-discounted asset values (win-now versus rebuild).
- Multi-year roster planning.

**Other**
- Partner finder (trades that help both teams) and Players search.
- Own projection model (E6): quantile gradient boosting or a hierarchical Bayesian model, shipped only if it beats the baseline and is calibrated.
- Per-player-week availability draws in the season simulation, and bootstrap re-estimation of correlations.
- Paid prop-line backfill, if backtests show props help (budget is $0 for now).
- Full K and DEF models, if the simple streaming rules turn out to matter.
- Defender injury curves: measure the chance of playing for corners and other defenders instead of reusing the skill-player curves (the injury data covers every position). It only touches the corner-out effect, so it is low priority.
- News LLM, draft assistant, lineup what-if. (The React front end is now planned: see UI v2 below.)

## Modeling v2 (approved 2026-10-23; no paid data)

Plan from the `ecc:planner` agent, adjusted for the FantasyPros rankings now allowed (private use). Baseline stays as the fallback behind a config switch (`projection_model = "learned" | "baseline"`). The switch defaults to `learned` only after M2 passes.

| ID | Story | Done when |
|---|---|---|
| M1 (done) | `stages/learn.py`: histogram gradient boosting on lagged features, walk-forward (season s scored by a model trained on earlier seasons from 2021; 2019 to 2020 leave-one-season-out, never used in an acceptance test); writes `proj_learned` with the schema of `proj_baseline`. Same feature code for history and future rows (state after game t joined strictly before the target). Features that differ between train and serve are left out (practice flags, weekly roster status, schedule temperature and wind). Retrain in the stage, no pickled models. | Held-out RMSE on 2024 to 2026 at least 1% below the size-calibrated baseline in both leagues, paired per-week t of 2 or more; no-lookahead and same-features tests pass |
| M2 (done) | Player-level pinball and coverage by size tier in `stages/backtest.py` for baseline, learned and trailing mean at +1 and +5; rolling-origin rest-of-season check in `research/ros_check.py` | Learned beats baseline in at least 6 of 8 league-positions one game ahead (8 of 8); five ahead reported only; rest-of-season sums better than the baseline's; coverage within 2 points of the baseline's per tier |
| M3 (done) | Switch and re-estimate: `config` key, `store.projection_table()`, the 10 `read_table("proj_baseline")` call sites, then rerun distributions, injuries, outlook, environment, simulate on the learned residuals | 2026 team-score z sd between 0.85 and 1.0 with 80% coverage 75% to 85%; surviving effects logged |
| M4 (done) | Role and context data: depth charts, weekly rosters (age, years, draft pick), PFR and NGS advanced stats, schedule rest and moneyline, team pace from play by play, FantasyPros weekly rankings; loaders in `ingest_nfl.py` and schemas in `store` | Each dataset ships only with held-out gain t of 2 or more; combined RMSE at or below 6.39 on 2024 to 2025 |
| M5 (done as a research check, not a stage) | `stages/stack_history.py`: the injury, return and environment layers applied to past weeks, scored against the FantasyData panel | Each layer worsens held-out RMSE by at most 0.1% or is switched off; the stack-vs-FantasyData gap recorded |
| M6 (done, flagged players only) | `stages/availability.py`: chance of playing from status, practice, depth rank, snap trend, games missed and position, scored on all listed players | Brier on 2024 to 2025 below the current injury curves and below the flat miss rate for unflagged players |

Order: M1 (with the M4 features that passed testing), M2, M3, then M4 loaders for the live path, M5, M6. Cut first if short: M6, M5, then pace and advanced stats within M4. Participation data is skipped (no gain).

## UI v2 (React): planned 2026-10-24; U1 to U16, U18 and U19 closed on GitHub; U17 open

Epic #68. One switch from Streamlit to React, built next to Streamlit and retired in one commit after a parity check on live data. Decided: FastAPI over `data_api`; Vite, React 19, TypeScript, TanStack Query and Table; shadcn/ui on Tailwind 4; Recharts for line and bar charts; hand-drawn SVG for the range bar, sparkline, bullet bar and trade dumbbell (Tremor rejected: stale npm package, React 18 only); phone through `tailscale serve`; refresh stays manual; no alerts and no AI assistant for now. First new features: League page (power rankings, luck and all-play, manager grades, schedule strength, what-ifs), market trade values (FantasyCalc), Weekly digest. The Streamlit pages were removed in 0cd914c (U18).

| ID | Story | Issue | Wave | Size | Depends on |
|---|---|---|---|---|---|
| U1 | Move page logic into the data layer | #49 | 0 | M | nothing |
| U2 | API core: FastAPI, cache, jobs, status | #50 | 0 | L | nothing |
| U11 | FantasyCalc market values stage | #51 | 0 | S | nothing |
| U3 | API parity routes and models | #52 | 1 | M | U1, U2 |
| U4 | Web shell: Vite, React, shadcn, tokens, nav | #53 | 1 | L | U2 |
| U5 | Chart parts: range bar, sparkline, bullet bar, dumbbell | #54 | 1 | M | U4 |
| U7 | Home page | #55 | 2 | M | U3, U5 |
| U8 | Lineup page | #56 | 2 | M | U3, U5 |
| U9 | Waivers page | #57 | 2 | M | U3, U5 |
| U10 | Outlook and Player outlook pages | #58 | 2 | M | U3, U5 |
| U6 | Trades page | #59 | 2 | L | U3, U5 |
| U12 | Market values on the Trades page | #60 | 3 | S | U6, U11 |
| U13 | League page backend: power rankings, luck, grades, what-if | #61 | 3 | L | U2 |
| U14 | League page | #62 | 3 | M | U13, U5 |
| U15 | Weekly digest backend | #63 | 3 | M | U1 |
| U16 | Weekly digest page | #64 | 3 | M | U15, U5 |
| U17 | Phone access (`tailscale serve`) | #65 | 4 | S | U6 to U10 |
| U18 | Retire Streamlit in one commit | #66 | 4 | S | U17 and all pages |
| U19 | Model scorecard page (optional; built as the Model page, `/scorecard`) | #67 | 5 | M | U3, U5 |


Critical path: U2, U4, U5, U6, U12, U17, U18. Before switching for good: U1 to U10, U17, U18. Cut first if short: the digest (U15, U16), then what-ifs, then lineup grades, then U12. Design details for U11 to U16 (tables `market_values`, `sim_team_weeks`, `sim_conditional`, `move_ideas`; functions `conditional_odds`, `all_play`, `best_actual`, `market_hint`) are in the issue bodies.

Parked: phone alerts (needs a scheduler; user said not yet), an AI assistant over the data layer (skipped), draft assistant and lineup what-if (offseason), paid prop-line data, the Sleeper blend retest (#40), the rookies and returners check for the learned model, a chance-of-playing model for unflagged players, remaining follow-ups from the closed #41 (profiling; the Streamlit AppTest item no longer applies).
