/** One league's season odds, my row first. Home, My team, League and its Odds page tests share it, so the same numbers
 * read the same everywhere; the bye and the title are under 10%, so they show one decimal. */
export const SEASON_ODDS = [
  { roster_id: 1, team_name: "Lisan", p_playoffs: 0.44, p_bye: 0.063, p_title: 0.047, exp_wins: 6.5, is_me: true },
  { roster_id: 2, team_name: "Rival", p_playoffs: 0.4, p_bye: 0.1, p_title: 0.05, exp_wins: 7, is_me: false },
];
