# Research

One-off analysis scripts behind the entries in `docs/decisions.md`, grouped below by topic. They
are not maintained code: ruff skips this folder and no test imports it, except
`tests/test_public_features.py`, which loads `public_features.py` by path for its leakage test. Older scripts were written
in a scratch directory and copied here; expect to fix a path or a column name before a rerun.

Run from the repo root with `make refresh` already done: `uv run python research/<script>.py`.
Each script prints its result; the decisions log (entry date in the last column) has the numbers
that were acted on. Caches go to `research/scratch/` (gitignored). Third-party data (prop archives,
outside projections, FantasyPros) stays there and is never committed.

The scripts sit in one folder on purpose: several import a sibling (`wf_panel`, `bias_check`,
`pbp_features_check`, `fd_panel`, `data_value`), which works because Python puts the script's own
folder on the path.

## Notes

| Note | What it is |
|---|---|
| `notes/2026-10-25-projection-memo.md` | Plan for the ten projection ideas: what the repo already did, test design, leakage rules |
| `notes/2026-10-26-research-survey.md` | Survey of literature, GitHub models, outside projection sources, prop methods and simulation practice, with sources |

## How a test is run (since 2026-10-25)

Walk-forward by season (each season scored by models trained on earlier ones), scored on 2024,
2025 and 2026, on the `learn.compare_to_baseline` rows unless a script says otherwise; RMSE with a
paired per-week t; the two leagues share player-games, so they are one test. The ship rule is
written down before the run. Gains under about 0.1% are inside refit noise for anything that is
not deterministic (see the 2026-10-25 entry).

## Shared panels and helpers (build or import first)

| Script | Writes or provides | Used by |
|---|---|---|
| `team_epa.py` | `team_game_epa.parquet`: team EPA and sack rate per game | `epa_test*.py` |
| `outlook_panel.py` | `outlook_panel.parquet`: miss against projection, gap since last game, usage | outlook tests |
| `outlook2.py` | `outlook_panel2.parquet`: adds trends and opponent features | outlook tests |
| `avail_build.py` | `team_avail.parquet`: team absences per game from snaps and injuries | `avail_test.py` |
| `fd_panel.py` | FantasyData 2019 to 2021 panel rescored under each league | `fd_tests.py`, `gbm_test.py` |
| `wf_panel.py` | walk-forward panel and helpers for model variants | `stack_check.py`, `settings_check.py`, `variants_check.py`, `reconcile_check.py`, `kdef_pairs.py` |
| `bias_check.py` | protocol and scorecard row sets (also a test, below) | `union_check.py`, `props_check.py` |
| `pbp_features_check.py` | play-by-play feature builders (also a test, below) | `shrink_check.py`, `td_redundancy_check.py` |

## The learned model itself

| Script | Question | Result | Status | Log |
|---|---|---|---|---|
| `gbm_test.py` | Does a gradient-boosted model beat the rolling baseline? | About 2% lower RMSE in both leagues | Shipped (`proj_learned`) | 10-23 |
| `ros_check.py` | Is it better over the rest of the season (summed forecasts)? | 1.6 to 3.6% lower RMSE than the baseline | Confirmed | 10-23 |
| `ctx_test.py` | Is the Vegas implied-total exponent right? | Flat surface; 0.25 taken later | Shipped | 10-23 |
| `stack_check.py` | Does a non-negative stack of GBM, ridge and baseline beat the GBM? | +0.04 to 0.09%, t below 0.4 | Rejected | 10-25 |
| `settings_check.py` | Per-position models, other settings, monotone constraints? | Per-position -0.08 to +0.19% (early stopping matched); grid +0.02 to 0.08%; monotone -0.04 to -0.12% | Rejected | 10-25 |
| `component_check.py` | Per-stat models (Poisson TDs), their average with the direct model, usage-first? | The average's +0.3% does not beat averaging two direct fits (t 1.0 to 1.3), comes from 2025 | Rejected | 10-25 |
| `shrink_check.py` | Shrink low-game players toward a position-by-round prior? | k picks 0; a post-hoc variant +0.05% (t 1.9 to 2.0) | Rejected | 10-25 |
| `variants_check.py` | Fixed iterations, seed bagging, Poisson loss, per-player residual shrinkage? | Fixed 160 iterations (noise level, deterministic); others below the rules | Fixed iterations shipped | 10-26 |

## What the model predicts: bias, row set, availability

| Script | Question | Result | Status | Log |
|---|---|---|---|---|
| `bias_check.py` | Is the learned projection biased upward; does recalibration help? | Not on training rows (2026 weeks 1 to 6: -0.3); stat-less games put the scorecard at +0.2 to +0.65; recalibration does not help | Explained | 10-25 |
| `hurdle_check.py`, `hurdle_followup_check.py`, `hurdle_played_check.py` | q = P(stat line \| played) times the learned model (first version, review follow-ups, final rerun on played games)? | All played games -3.03% and -2.51% (t 25); protocol rows -0.21% and -0.09% | Shipped (`stat_line_model = true`, user decision) | 10-26 |
| `union_check.py` | Train on stat-less `player_points` rows too? | Scorecard rows 1.2% better (t 10); Colgate training rows 0.17% worse | Rejected (superseded by the hurdle) | 10-25 |
| `inj_explore.py` | How do status, practice and injury type predict playing? | | Became `stages/injuries.py` | 10-23 |
| `availability_check.py` | Does a chance-of-playing classifier beat the injury table? | Brier 0.0980 against 0.1041 on listed player-weeks | Shipped (`stages/availability.py`) | 10-23 |
| `availability_target_check.py` | Should that classifier predict a stat line rather than any snaps? | Not for Questionable players (t 0.0 to 1.1) | Rejected | 10-25 |
| `availability_midweek_check.py` | Which next-game chance before the final report? | Designated players: Brier 0.361 mid-week classifier, 0.109 injury table, 0.098 classifier on the final report; the classifier wins only on Questionable | Shipped (`_first_game_chance`) | 11-12 |
| `residual_slices.py` | Where is the learned projection weak (2024 on residuals by position, tier, week, rookie, injury status, home, game total, implied total)? | Bias about -0.3 points a game; no segment holds more error than its row share; fixing any bias is worth under 0.1% RMSE | Diagnosis, no hotspot | 11-11 |
| `stat_line_live_check.py` | Is the live projection (carrying q since 2026-10-26) unbiased on clean 2026 games? | On all played games (row-set fix), weeks 8-13: bias -0.02 and -0.03 (t -0.3, -0.4); no tier flagged. The first run's -0.55 was a stat-line-only row set | No bias | 12-10 |
| `low_projection_check.py` | Split the live bias into q and E; does a per-tier in-season shift help? | q part -0.020 and -0.019, E part +0.004 and -0.007 on all played games; shift +0.35% and +0.42% RMSE (t 1.2) | Rejected | 12-10 |
| `inactives_status_check.py` | Does Sleeper mark inactive Questionable players Out by the Sunday 11:45 refresh? | Weeks 8-13 (morning files): 0 of 31; rule at 50% over weeks 15-17 | Waiting for weeks | 12-10 |
| `late_season_check.py` | Do players on clinched or eliminated teams in weeks 15-18 beat or miss the projection? | Eliminated +0.56 and +0.61 (t 2.4, 2.5), mostly 2019-2022; walk-forward offsets +0.04% and +0.06% RMSE; clinched starters rest only in the final week | Rejected | 12-10 |

## Features from free data

| Script | Question | Result | Status | Log |
|---|---|---|---|---|
| `data_value.py` | Which free nflverse datasets add held-out accuracy? | Depth, rosters, PFR/NGS, schedules, pace 0.01 to 0.025 RMSE each; participation nothing | Shipped (M4) | 10-23 |
| `ecr_value.py` | Do FantasyPros weekly rankings help? | 0.02 RMSE, mostly QB and TE | Shipped (`nfl_ecr`, private use) | 10-23 |
| `pbp_features_check.py` | Red-zone and goal-line shares, neutral pass rate, FTN, combine, contracts? | All within 0.11% and within their placebos | Rejected | 10-25 |
| `td_redundancy_check.py` | Is goal-line share redundant with lagged expected TDs? | Correlated 0.85; both add nothing beyond lagged points | Explained | 10-25 |
| `news_features_check.py` | Teammate vacancy from the final injury report; own status, practice and body part? | Vacancy -0.25 and -0.18% played (t 3.6 and 2.6), -0.46 and -0.40% protocol; own status t below 2 | Vacancy shipped, own rejected | 10-26 |
| `public_model_check.py`, `public_features.py` | Can a public build drop rankings, PFR, NGS, depth chart and schedule lines; do pbp stand-ins (involvement share, role rank, efficiency) recover it? | Played RMSE +2.1% removed, +1.1 to 1.3% replaced, +1.5 to 1.7% also without lines; role rank recovers most, pbp efficiency nothing | Research only (public build viable) | 11-05 |
| `role_features_check.py` | Depth moves, team and coach tenure, weeks since IR or practice squad, pre-kickoff chart? | All under 0.06% overall (t below 2); a post-hoc pair flagged for retest | Rejected | 10-26 |
| `first_read_check.py` | Does first-read target share (FTN `read_thrown`) help the learned model? | -0.006% and +0.020% (t -0.17, 0.71), inside the placebo range | Rejected | 12-10 |
| `weather_check.py` | Do temperature and wind help the learned model? | Within a random placebo | Rejected | 10-25 |
| `avail_test.py` | Do line, safety or linebacker absences move points? | Only the opposing leading corner | Shipped, later switched off | 10-23 |
| `epa_test.py`, `epa_test2.py` | Do defense and offense efficiency predict misses? | Offense efficiency a little; defense no | Shipped, later switched off | 10-23 |
| `replication.py` | Do the environment effects keep their sign out of sample? | Corner and pass efficiency yes; sack rate no | Partly off | 10-23 |
| `layers_check.py` | Do the outlook and environment layers help held out? | Outlook yes; environment no | Environment off | 10-23 |
| `qb_test.py` | Does a starting QB being out change teammates' points? | No | Rejected | 10-23 |
| `slot_test.py` | Does a slot corner being out help slot receivers? | Not measurable with free data | Rejected | 10-23 |
| `h2h_test.py` | Does history against an opponent predict points? | No | Rejected | 10-23 |

## Decisions (lineups, waivers, injuries, season odds)

| Script | Question | Result | Status | Log |
|---|---|---|---|---|
| `questionable_swap_check.py` | Start a Questionable player by his full projection, or advise a swap at inactives? | Advice +0.18 to 0.27 points a team-week (t about 5); starting by full projection had holes | Swap advice shipped | 10-26 |
| `ir_curve_check.py` | Measured IR return curve against 0 for four games then the chain? | Brier 0.25 to 0.13 and 0.11 | Shipped | 10-26 |
| `season_calibration_check.py` | Are season odds calibrated on built seasons; tau, drift, roster churn? | Calibrated; win totals 10% narrow; no variant clears | Reported | 10-26 |
| `league_regret_check.py` | How many points do the app's lineups gain over the managers' real ones (2026 weeks 8-13)? | +1.93 a team-week (t 1.32, 120 team-weeks); hindsight best +15.9 | Report (scorecard) | 12-10 |
| `odds_calibration_check.py` | Are the saved season odds calibrated on 2026 (expected wins; playoff odds after week 14)? | Pre-kickoff expected-wins RMSE 1.024 against coin 1.060 and win share 1.270; playoff part waits for week 14 | Partial | 12-10 |
| `waiver_rule_check.py` | Rest-of-season waiver rule against next-week and form rules (rolling priority)? | +0.94 wins a season over form (t 9.7) | Confirmed; digest ranking changed | 10-26 |
| `blend_regret_check.py` | Does the source blend pick better lineups? | FFToday -0.66 to -0.75 and props -0.37 to -0.47 points a team-week of regret | Confirmed | 10-26 |
| `winprob_check.py` | Do win-probability or ceiling lineups win more games than max points? | 0.03 points of win rate or less, t under 0.7 | Display only | 10-26 |

## Evaluation tools

| Script | Question | Result | Status | Log |
|---|---|---|---|---|
| `regret.py` | Do candidates pick better lineups (start/sit regret, error near the flex cutoff)? | Learned beats baseline by 0.55 to 0.71 points a team-week; component average and reconciliation win against learned but not against a two-seed average | Report only (proposed as a second gate) | 10-26 |
| `news_residual_check.py` | Do day-over-day Sleeper status changes predict the blend's residual? | Weeks 7-13, all played games: no cell passes (QB promoted, Colgate, placebo p 0.08) | Rejected | 12-10 |
| `pbp_parity_check.py` | Do `nfl_team_pace` and the team-efficiency table come out identical when play-by-play is read through the shared cache `data/raw/pbp/` instead of nflreadpy? | Identical: 9 seasons, 4,496 rows each, all columns and dtypes | Shipped (S4a) | 11-04 |
| `efficiency_freshness_check.py` | Does building `nfl_team_efficiency` fresh inside `streaming` (instead of the previous refresh's copy) change K or DEF projections? | Projections bit-for-bit identical fresh, stale and empty; walk-forward RMSE gaps 9e-16 at most: the table feeds no K or DEF feature | Shipped (no effect) | 11-10 |
| `jev_intent_check.py` | Does Jev (TypeSafe, hosted) read Ask questions into intents better than local Qwen3-4B (issue #71)? | Same 80 cases and pass rule: Qwen 68/80 (held-out 26/34, 0.51 s); Jev design 1 63/80 (held-out 31/34); design 2 75/80 (held-out 33/34, 0.22 s, ~4,900 tokens a question); option order reversed: 1 outcome of 80 changed | Shipped as `services/jev_intent.py` behind `INTENT_PROVIDER` (11-05): 93 to 94 of 95, heldout2 15/15 against Qwen 10/15 | 11-04 |

## Spread, correlations and team totals

| Script | Question | Result | Status | Log |
|---|---|---|---|---|
| `team_score_backtest.py` | Is the weekly team-score spread calibrated out of sample? | Pooled spread 20% too wide; size tiers fixed most of it | Shipped (tiers) | 10-23 |
| `scorecard_check.py` | Player and team ranges and weekly win probability on clean 2026 weeks 7-13 | Player 80% coverage .806 and .809; team .871 and .871 (a little wide); win-probability Brier .209 and .238 (35 games each) | Report (scorecard) | 12-10 |
| `disagreement_width_check.py` | Should a player's spread widen when the sources disagree? | Source SD does not predict miss size (t 0.4); scaled spread CRPS -0.08% and -0.11% (t -0.6, -0.8) | Rejected | 12-10 |
| `quantile_check.py` | Quantile GBM or conformal quantiles instead of tier marginals? | 0.00 to 0.13% pinball against production's tiers | Rejected | 10-25 |
| `reconcile_check.py` | Reconcile player projections with the Vegas team total (scale, MinT)? | Scale +0.08 and +0.11% (t 1.76 and 1.99); MinT worse | Rejected | 10-26 |
| `kdef_pairs.py` | K and DEF correlations; do they improve team-total calibration? | Real (DEF with opposing QB -0.37 to -0.55) but CRPS change 0.02% or less, unstable | Measured, not used | 10-26 |
| `kdef_features_check.py` | Do trailing team, kicker and ranking features beat form plus implied total for K and DEF? | DEF -2.1% and -2.8% RMSE from a joint refit (t -3.7, -4.6); K -1.4% and -1.8% with all features (t -2.1, -2.6); extra DEF groups and K rankings no gain | Shipped (`streaming_model.py`) | 10-27 |
| `def_scoring_check.py` | Does our DEF scoring match Sleeper, and why not? | Net yards, fumble-return TDs, return TDs in points allowed, special-teams takeaways: 83 to 92 of 94 and 62 to 88 of 89 exact | Shipped (`streaming.defense_play_facts`) | 11-06 |
| `def_projection_check.py` | Where is the DEF projection weak; do tier, QB-out, component, drift or spread arms help? | 2026 weeks 9-13 retest: components +0.40% and +0.14%, drift +0.01% and -0.02% against current (t under 1) | Rejected again | 12-10 |
| `kdef_sleeper_check.py` | Does Sleeper's K or DEF projection, or a blend with ours, beat our model (2026 weeks 8-13)? | Sleeper worse in all four cells (+0.6% to +2.1%); blend +0.03% to +0.67%, t under 1.4 | Sleeper half dropped from `streaming` | 12-10 |
| `opponent_lineup_check.py` | Do managers set lineups worse than their best by projection, and does subtracting it predict their score better? | Mean shortfall 1.75 points (split-half r 0.60); subtracting it raises RMSE 21.42 to 21.99 (t +1.6), team-specific 22.14 (t +1.7) | Rejected | 10-28 |
| `return_hazard_check.py` | Do regulars in their first game back miss the next game more often than others? | No: 13.2% after a return against 16.1% after two straight games (n 1,822 and 12,926; byes in both) | Rejected (no re-injury state needed) | 10-28 |
| `espn_fetch.py`, `espn_parse.py` | Fetch and parse YinzBurgh's 2023 to 2025 ESPN seasons (private; cookies in `.env`) into `research/scratch/espn/` | 117 JSON files; 6,930 lineup rows, skill players all map to gsis ids | Data (not committed) | 10-28 |
| `espn_lineup_check.py` | The opponent-lineup test on 330 ESPN team-weeks | Shortfall 1.6 points; subtracting it raises RMSE 18.91 to 19.31 (t +3.5); no carry between seasons (r -0.22) | Rejected | 10-28 |
| `espn_calibration_check.py` | Weekly team-score spread on 406 ESPN team-weeks | Mean z +0.20, sd z 0.86, 80% interval holds 85% | Range a little wide | 10-28 |
| `spread_scale_check.py` | Does a fitted factor on the weekly spread beat the model as-is (leave one season out, 4 seasons)? | With clean 2026 rows: log score +0.019 (t 2.60, 4 of 4 seasons), but season win-total ratio worse (1.163 to 1.186, 1.198 to 1.213) | Rejected | 12-10 |

## Outside sources and blending

| Script | Question | Result | Status | Log |
|---|---|---|---|---|
| `fd_panel.py`, `fd_tests.py` | What does an outside projection (FantasyData 2019 to 2021) tell us? | Beats ours 6.71 to 6.99; best weight on it about 0.8 | Reported; exponent changed | 10-23 |
| `sleeper_proj.py` | How do Sleeper's projections compare? | Not clean: the endpoint re-stamps after games | Superseded by `blend_weight.py` | 10-23 |
| `blend_weight.py` | What weight on Sleeper and other sources do clean pre-kickoff snapshots support (#40)? | Weeks 7-13 (1,847 and 1,846 rows): fitted Sleeper weight no better (t -0.21, -0.05); equal mean of all sources beats ours (t -4.73, -5.15) and the old 0.5 blend (t -4.70, -3.17) | Keep the equal-weight mean; #40 closes | 12-10 |
| `combo_check.py` | Median, trimmed mean, a QB Sleeper weight or shrunk position weights against the equal mean? | Best: trimmed -0.14% and -0.12% (t -1.80, -1.65); weights worse | Rejected | 12-10 |
| `timing_check.py` | How much does each refresh slot lower error; does projection drift predict the miss? | Every slot lowers the blend's RMSE (Tue 6.231 to Sun 6.023, Colgate); Thu 16 and Fri 06 add about 0.1% and 0.05%; drift t -0.3 to -1.7 | Keep every slot; drift rejected | 12-10 |
| `market_move_check.py` | Does a 7-day FantasyCalc value change predict the next-game miss? | +0.20 and +0.28 points per SD (t 0.6, 0.9), sign flips by week; 442 rows | Rejected (rerun after week 17) | 12-10 |
| `props_check.py` | Do prop lines add information (free 2024 FanDuel archive)? | Equal blend -1.64 and -1.38% (t 5.2 and 4.3); -1.20 and -0.94% without games where a lead RB or WR sat | Shipped in the source blend (RB, WR) | 10-26 |
| `prop_constants.py` | Yardage and receptions constants (r_m, sigma_m) for prop-implied points | Fit on the free 2024 to 2025 archive; used by `stages/prop_points.py` | Shipped | 10-26 |
| `outside_history.py` | Is FFToday's served history clean, and does an equal mean with ours help? | Looks clean; equal mean -2.0% RMSE on 2025 to 2026 (t -5.5 and -5.7) | Shipped in the source blend | 10-26 |
| `fftoday_bias.py` | Correct FFToday's per-position bias before the mean? | Fit on 2025 (WR +1.16); no worse on 2026 (t -0.4 to -0.6) | Shipped | 10-26 |
| `props_td_check.py` | Is the anytime-TD market better than Sleeper and ours for touchdowns? | Weeks 7, 9-13 (1,839 players): market Brier 0.121 against Sleeper 0.126 and ours 0.131 (t -3.8, -5.9) | Market better; report only until week 17 | 12-10 |
| `props_td_devig_check.py` | Does removing the bookmaker's margin improve the anytime-TD market? | Log loss 0.3932 raw to 0.3909 (game scaling or fitted shrink); no 'No' prices exist | Report only until week 17 | 12-10 |
| `props_td_blend_check.py` | Does a touchdown-priced prop source (all four positions) improve the equal blend? | All played games, weeks 9-13: -0.34% and -0.37% (t -6.09, -5.46, 5 of 5 weeks); QB carries most | Shipped (`prop_td_markets`); rerun after week 17 | 12-10 |

Left out on purpose: seven exploratory scripts that only inspected data shapes (participation
files, snap-count joins, rosters).
