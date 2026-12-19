# Navigation and page redesign (approved 2026-12-02)

This spec replaces the "Current IA and look" section of `dashboard.md`. The mockups for every round, including the rejected ones, are in a private Claude artifact (`https://claude.ai/artifact/DHY2bLReKpBxWK2oq5onnc`). They are not committed because they contain league data. The approved rounds are: round 5 option C (desktop header), round 6 (states and sizes), round 11 (desktop pages), round 12 (phone page layout) and round 14 (phone navigation).

## Goal

Reach any page in one or two taps, with no long scrolls and nothing hidden in a disclosure. Before this redesign, each of the five tabs was one long page: This week was 5,982 px tall with every disclosure open, Moves 5,208 px and Season 3,548 px, at 1280 px wide. Waiver adds, defense and kicker streaming, and each league's card sat 1,800 to 3,500 px down, inside closed "Details" sections.

## Site map

Each tab opens on its first sub-tab.

| Tab | Sub-tabs |
|---|---|
| Home (both leagues) | Overview: league summaries, to-do list, the week strip. Scores. |
| My team | Overview: Do this now, season odds, this week. Lineup. Weeks ahead. Roster. Since last look. |
| Adds & trades | Overview: best 5 moves. Waivers: adds, stash for playoffs. Streaming: defense and kicker. Trades: build a trade, trade ideas. |
| League | Overview: what you need, who to root for, remaining schedule. Odds: your odds by week, every team's odds, where you finish. Tables: the six league tables behind one segmented control. |
| Players | Find players. Compare. |

The player page `/players/:gsisId`, Ask, the model scorecard, My leagues and Admin keep their current routes.

## Desktop header (768 px and up)

- One Forest band, 88 px, sticky.
- Top row, 40 px: league switch (a segmented pill, the selected league filled `chrome-accent`) and team picker on the left; week select, Ask field and, for the admin only, a warnings chip on the right.
- Second row, 48 px, `chrome-tabs`: the five tabs, a divider, then the open tab's sub-tabs as chips (selected chip filled `chrome-accent`).
- Removed: the 24 px team name, the "Updated" line (the footer shows data age) and the full-width amber notice bar. Data warnings (stale data, failed refresh steps, missing layers, players with no nflverse history) live on the Admin page under "Data warnings"; the admin's header chip ("N warnings") counts the actionable warnings (not the unmatched players, which are almost always present) and links there; on phones the admin's league chip carries an amber dot when there are any. Other users see no warnings.
- Switching league keeps the current page and sub-tab.

## Phone header (below 768 px)

- One 52 px Forest bar, pinned. No bottom bar.
- The tab name is a button that opens a list of all 16 pages, grouped by tab.
- A league chip opens one sheet with the league switch, team and week (and, for the admin, the warnings link). On Home it reads "Both leagues" and holds the week only.
- Ask is an icon button.
- Each page starts with its sub-tabs as an underlined row that scrolls with the page.

## Page rules

- Overview pages open with an answer headline (Newsreader 28/36); Home's Overview keeps the question "What should I do this week?" with no answer line, because its to-do list is the answer. Other sub-tabs open directly on their content behind a visually hidden h1, except Scores, which keeps the visible "Scores, week N" headline of the approved mockup.
- Sections are open: a 20/28 px semibold heading with an optional one-line caption and a right-aligned link, separated by a rule and 36 px of space. No cards.
- One green key panel per page, holding the thing to act on. A key panel is never placed beside an open column.
- Two sections share a row only when they are a matched pair (Start and Bench, Defenses and Kickers, the two scoreboards, Season odds and This week, Against projection and Season odds change, Waiver adds and Trade ideas).
- Key numbers sit in a stat strip: label, value (Newsreader), sub-line, separated by thin rules.
- Tables align with their heading on both edges. Numbers are right-aligned and tabular. Your row is tinted and carries a 3 px forest bar that extends into the left margin.
- Phones: pairs stack; tables with more than three columns become stacked rows (first column as a title, the rest as labeled values in three columns); Weeks ahead scrolls sideways with the Slot column pinned; the week strip and segmented controls scroll sideways; stat strips become two-by-two grids; the odds and seed charts have phone drawings.

## Per-page content

- **Home > Overview:** both league summaries in one key panel (record, points for, final or live score, make playoffs, bye, title, expected wins, "Open league" link); To do, both leagues (compact rows, Copy summary in the heading); The week (7 days, today tinted, no notes; the time notes and any waivers with no single day sit under "How this is calculated"). In my playoffs each summary shows the title chance alone and, with no score, the playoff label ("Bye this round"); once out or over, the out or over line instead of the odds.
- **Home > Scores:** one scoreboard per league, side by side; winners bold; your game tinted; Refresh scores in the header confirms with "Scores refreshed."
- **My team > Overview:** headline is the lineup answer; Do this now is the key panel; Season odds (stat strip) paired with This week (one bar per team; bars only once the week is final). In my playoffs Season odds is the title chance with its change, and This week shows the playoff label when there is no game; once out or over, the line instead of the odds.
- **My team > Lineup:** stat strip (your lineup, Sleeper's, the difference); Start and Bench as a pair.
- **My team > Weeks ahead:** one grid; Bye and Weak as chips; playoff weeks tinted. A playoff bye this week marks its column "bye this round" with no lineup; once out or over, the line instead of the grid.
- **My team > Roster:** strong-or-thin stat strip; roster table without the "Usage worth" column.
- **My team > Since last look:** stat strip (result, playoff odds and change, bench points left, luck) with the since-you-looked and next-lineup-action line; Against projection and Season odds change; Players to watch; Top waiver adds and Trade ideas. When you view another team, the "since you last looked" line is hidden (it describes your own team) and no visit is recorded. In my playoffs the strip shows title odds and their change, and the playoff columns leave Season odds change and Top waiver adds.
- **Adds & trades > Overview:** headline is the best move; Best 5 moves is the key panel, with links to Waivers and Trades.
- **Adds & trades > Waivers:** Adds is the key panel (the constant title-odds error moves into the caption); Stash for playoffs with All, Free agents and Yours filters. In my playoffs there is one ranking (no Rest of season / Playoff weeks toggle) and no playoff odds column; once out or over, the line instead of the page.
- **Adds & trades > Streaming:** Defenses and Kickers as a pair, yours highlighted.
- **Adds & trades > Trades:** Build a trade is the key panel; Trade ideas table with "Find new trades" in its heading; then "Where your roster is strong or thin" (also the stat strip on My team > Roster).
- **League > Overview:** headline is the playoff odds; What you need and Who to root for share the key panel; remaining schedule with win-chance bars. Once my team's playoffs start (`phaseOf` is not season): headline is the title chance (out: "You are out of the playoffs"; over: `playoff_label`), then the playoff bracket in place of those three.
- **League > Odds:** your playoff odds by week (one column per week, events noted under their week) is the key panel; Season odds; Where you finish. In my playoffs: the bracket, then Title odds (every team ranked by title chance); odds by week and Where you finish go. Once out or over, the line first.
- **League > Tables:** the six tables behind one segmented control. In my playoffs schedule strength and what if go (they are about regular-season games); a link to one shows power rankings.
- **Players > Find players / Compare:** unchanged content; Compare gets an empty state with a search field and roster quick picks.

## States

- 1200 px and up: the full desktop header. 768 to 1199 px: Ask becomes an "Ask..." button that opens the field.
- Home: "Both leagues" replaces the league switch and team picker.
- One league: the league name as plain text instead of the switch.
- No data notices: no chip. Leagues loading: a placeholder keeps the switch's space.
- Page data states keep going through `ApiBoundary`.

## Acceptance checks

1. Given two leagues, when you switch league on a My team, Adds & trades or League page, then the page and sub-tab stay the same.
2. Given any tab, when it opens, then its first sub-tab is selected, and no page has a closed disclosure except "How this is calculated" and table fallbacks.
3. Given 1280 px on Adds & trades > Overview with no trade-deadline notice, then the header is 88 px and the moves key panel starts within 200 px of the top.
4. Given any page, then it has at most one key panel, and side-by-side sections are a matched pair.
5. Given your team in a table, then its row is tinted with a forest bar, on desktop and in phone stacked rows.
6. Given a 320 px phone, when any page loads, then nothing scrolls sideways except the week grid, the week strip and segmented controls, and only the 52 px bar is pinned.
7. Given a phone, when you tap the tab name, then the list of all 16 pages opens, and choosing one opens it and closes the list.
8. Given a phone, when you tap the league chip, then league, team and week open in one sheet (plus the warnings link for the admin); on Home, the week only.
9. Given a phone table with more than three columns, then each row shows the first column as a title and the rest as labeled values.
10. Given a final week, then My team > Overview gives the result in the headline and only bars in This week.
11. Given keyboard only, then every tab, sub-tab, switch, sheet and page-list item is reachable with a visible focus ring.
12. Given an old link (`/lineup`, `/moves`, `/moves?view=trades`, `/season`, `/players`, `/waivers`, `/trades`, `/outlook`, `/scoreboard`, `/digest`), when you open it, then it lands on the matching new page with its query kept (`/players`, once "Your players", opens My team > Roster).
13. Given a non-admin user, then no data warning shows anywhere; given the admin, the header chip counts the actionable warnings and links to the Admin page, whose "Data warnings" section also lists the unmatched players.

## Open questions

- How the "Ask..." button opens, what the notice chip shows, and the phone Ask screen are not designed; keep today's behavior.
- Viewing another team keeps today's behavior.
- Opening Stash on "Free agents" on phones was suggested, not decided.
- Muting the already-played week in Weeks ahead needs a played-week flag the lineup grid does not send yet.
- Two parts predate the redesign and keep their old patterns: Positional strength's grade cells are `<details>`, and Compare shows a key panel per player.
- Only My team > Overview and Lineup follow the global `?week=`; League pages show the current state.
