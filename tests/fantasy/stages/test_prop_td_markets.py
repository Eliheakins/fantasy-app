"""prop_td_markets: anytime-TD and passing-TD prices in prop_points."""

import json
import math
from datetime import UTC, datetime
from pathlib import Path

import numpy as np
import polars as pl
import pytest
from scipy.special import gammaincc

from fantasy.config import load_config
from fantasy.stages import prop_points as pp

KICK = "2026-10-25T17:00:00Z"
SCHEDULE = pl.DataFrame(
    {
        "season": [2026],
        "week": [7],
        "gameday": ["2026-10-25"],
        "away_team": ["PIT"],
        "home_team": ["BAL"],
        "total_line": [44.5],
    }
)
SCORING = {"pass_yd": 0.04, "pass_td": 4.0, "rush_yd": 0.1, "rush_td": 6.0, "rec": 1.0}
SCORING |= {"rec_yd": 0.1, "rec_td": 6.0}


def over_under(key: str, player: str, point: float, over: float, under: float) -> dict:
    return {
        "key": key,
        "outcomes": [
            {"name": "Over", "description": player, "price": over, "point": point},
            {"name": "Under", "description": player, "price": under, "point": point},
        ],
    }


def anytime(prices: dict[str, float]) -> dict:
    outcomes = [{"name": "Yes", "description": p, "price": v} for p, v in prices.items()]
    return {"key": pp.ANYTIME_TD, "outcomes": outcomes}


def event(markets: list[dict]) -> dict:
    return {
        "id": "e1",
        "commence_time": KICK,
        "home_team": "Baltimore Ravens",
        "away_team": "Pittsburgh Steelers",
        "bookmakers": [{"key": "fanduel", "markets": markets}],
    }


def write_snapshot(odds_dir: Path, ev: dict) -> None:
    folder = odds_dir / "20261025T163000Z"
    folder.mkdir(parents=True)
    (folder / "e1.json").write_text(json.dumps(ev))


def test_scaling_hits_the_expected_touchdown_count_with_one_factor() -> None:
    q = np.array([0.5, 0.3, 0.2, 0.1, 0.05])
    p = pp.scale_to_count(q, 0.9)
    assert -np.log1p(-p).sum() == pytest.approx(0.9)
    assert np.allclose(p / q, p[0] / q[0])  # proportional: one s for the game and book
    # a target no scaling reaches leaves the prices (capped at P_MAX) as they are
    assert np.allclose(pp.scale_to_count(np.array([0.995, 0.2]), 50.0), [pp.P_MAX, 0.2])


def test_anytime_prices_are_scaled_to_the_games_total_and_dropped_without_one() -> None:
    ev = event([anytime({"A B": -150, "C D": 120, "E F": 300})])
    lines = pl.DataFrame(
        pp.event_lines(ev, datetime(2026, 10, 25, 16, tzinfo=UTC), td_markets=True),
        schema=pp.LINE_SCHEMA,
    ).with_columns(gameday=pl.lit("2026-10-25"))
    assert lines["line"].is_null().all()
    assert lines["p_over"].to_list() == pytest.approx([0.6, 100 / 220, 0.25])
    out = pp.devig_anytime(lines, SCHEDULE)
    a, b = pp.TEAM_TD_FIT
    assert -np.log1p(-out["p_over"].to_numpy()).sum() == pytest.approx(2 * a + b * 44.5)
    no_total = SCHEDULE.with_columns(total_line=pl.lit(None, pl.Float64))
    assert pp.devig_anytime(lines, no_total).is_empty()


def test_passing_tds_invert_the_poisson_and_anytime_is_its_probability() -> None:
    p_over = 1 - gammaincc(2, 1.7)  # P(X > 1.5) for lambda 1.7
    assert pp.prop_mean(pp.PASS_TDS, 1.5, p_over) == pytest.approx(1.7)
    assert pp.prop_mean(pp.ANYTIME_TD, math.nan, 0.4) == 0.4


def lags_frame() -> pl.DataFrame:
    ids = ["qb", "rb", "wr", "te", "qb2"]
    return pl.DataFrame(
        {
            "gsis_id": ids,
            "n_games": [8] * 5,
            "passing_yards": [240.0, 0.0, 0.0, 0.0, 200.0],
            "rushing_yards": [20.0, 60.0, 0.0, 0.0, 0.0],
            "receptions": [0.0, 2.0, 5.0, 4.0, 0.0],
            "receiving_yards": [0.0, 10.0, 60.0, 40.0, 0.0],
            "passing_tds": [1.5, 0.0, 0.0, 0.0, 1.0],
            "rushing_tds": [0.2, 0.5, 0.0, 0.0, 0.0],
            "receiving_tds": [0.0, 0.1, 0.4, 0.3, 0.0],
            "rest": [10.0, 6.0, 3.0, 2.0, 5.0],
            "unprojected": [0.0] * 5,
        }
    )


def props_frame() -> pl.DataFrame:
    rows = [
        ("qb", "QB", "player_pass_yds", 250.0),
        ("qb", "QB", pp.PASS_TDS, 1.8),
        ("qb", "QB", pp.ANYTIME_TD, 0.2),
        ("rb", "RB", "player_rush_yds", 70.0),  # no anytime price: lagged TDs kept
        ("wr", "WR", "player_receptions", 6.0),
        ("wr", "WR", "player_reception_yds", 70.0),
        ("wr", "WR", pp.ANYTIME_TD, 0.4),
        ("te", "TE", "player_receptions", 4.0),
        ("te", "TE", "player_reception_yds", 40.0),
        ("te", "TE", pp.ANYTIME_TD, 0.3),
        ("qb2", "QB", "player_pass_yds", 220.0),  # no passing-TD line: not complete
    ]
    return pl.DataFrame(rows, schema=["gsis_id", "position", "market", "prop_mean"], orient="row")


def test_priced_touchdowns_replace_the_lagged_ones() -> None:
    off = dict(pp.implied_points(props_frame(), lags_frame(), SCORING, ("RB", "WR")).rows())
    on = dict(
        pp.implied_points(
            props_frame(), lags_frame(), SCORING, ("RB", "WR", "QB", "TE"), td_markets=True
        ).rows()
    )
    assert set(on) == {"qb", "rb", "wr", "te"}
    assert on["rb"] == pytest.approx(off["rb"])
    lam = -math.log(1 - 0.4)
    assert on["wr"] == pytest.approx(off["wr"] - 0.4 * 6 + lam * 6)
    # QB: 1.8 passing TDs at 4 in place of 1.5; rushing TD lambda at rush_td in place of 0.2
    qb = 250 * 0.04 + 20 * 0.1 + 1.8 * 4 + 10.0 - 1.5 * 4 + (-math.log(0.8) - 0.2) * 6
    assert on["qb"] == pytest.approx(qb)
    te = 4 + 4 + 2.0 + (-math.log(0.7) - 0.3) * 6
    assert on["te"] == pytest.approx(te)


def test_with_the_switch_off_touchdown_markets_change_nothing(tmp_path: Path) -> None:
    four = [
        over_under("player_rush_yds", "A B", 60.5, -110, -110),
        over_under("player_receptions", "C D", 4.5, -120, 100),
        over_under("player_reception_yds", "C D", 55.5, -110, -110),
        over_under("player_pass_yds", "E F", 240.5, -110, -110),
    ]
    td = [anytime({"A B": -120, "C D": 150}), over_under(pp.PASS_TDS, "E F", 1.5, -130, 110)]
    write_snapshot(tmp_path / "four", event(four))
    write_snapshot(tmp_path / "six", event(four + td))
    people = pl.DataFrame(
        {
            "gsis_id": ["rb", "wr", "qb"],
            "name": ["A B", "C D", "E F"],
            "position": ["RB", "WR", "QB"],
            "team": ["BAL", "PIT", "BAL"],
        }
    )

    def build(folder: str) -> pl.DataFrame:
        lines = pp.week_lines(pp.read_snapshots(tmp_path / folder), SCHEDULE)
        props = pp.map_players(lines, people)
        return pp.implied_points(props, lags_frame(), SCORING, ("RB", "WR")).sort("gsis_id")

    assert build("six").equals(build("four"))
    assert build("four").height == 2


def test_the_switch_is_off_unless_the_config_turns_it_on(tmp_path: Path) -> None:
    path = tmp_path / "config.toml"
    body = 'season = 2026\nuser_id = "u"\nn_sims = 10\n{extra}\n[leagues.a]\nid = "1"\n'
    path.write_text(body.format(extra=""))
    assert load_config(path).prop_td_markets is False
    path.write_text(body.format(extra="prop_td_markets = true"))
    assert load_config(path).prop_td_markets is True
    path.write_text(body.format(extra='prop_td_markets = "false"'))
    with pytest.raises(ValueError, match="prop_td_markets"):
        load_config(path)


def test_missing_touchdown_markets_are_named() -> None:
    props = pl.DataFrame({"market": ["player_rush_yds", pp.PASS_TDS]})
    assert pp.missing_td_markets(props) == [pp.ANYTIME_TD]
    assert pp.missing_td_markets(props.with_columns(pl.lit(pp.ANYTIME_TD).alias("market"))) == [
        pp.PASS_TDS
    ]


def test_an_unreachable_count_is_reported(capsys: pytest.CaptureFixture[str]) -> None:
    pp.scale_to_count(np.array([0.995, 0.2]), 50.0, "e1 fanduel")
    assert "e1 fanduel" in capsys.readouterr().out
