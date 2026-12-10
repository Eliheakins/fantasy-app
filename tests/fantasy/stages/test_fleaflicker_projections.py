import json
from pathlib import Path

import pytest

from fantasy import store
from fantasy.config import BLEND_SOURCES, ROOT, load_config
from fantasy.stages import fleaflicker_projections as fp

# hand-written, synthetic pages in Fleaflicker's leaders layout (not real projections)
SPACER = '<th class="horizontal-spacer"></th>'
GROUPS = {
    "QB": [("Projected Passing Week 7", "Cmp Att % Yd TD INT Rat"), ("Rushing", "Att Yd TD")],
    "RB": [
        ("Projected Rushing Week 7", "Att Yd TD"),
        ("Receiving", "Rec Tar Yd TD"),
        ("Misc", "Fum TD Yd"),
    ],
    "K": [("Projected Kicking Week 7", "FG Att % XP Att %")],
    "DEF": [("Projected Defense Week 7", "Solo INT Sack FF FR TD"), ("Team Defense", "Pts Yd")],
}


def page(position: str, rows: list[list[str]], season: int = 2026, week: int = 7) -> str:
    groups = [("Player", "Name"), (f"Week {week}", "Opp FPts"), ("Rank", "Draft PPR")]
    groups += GROUPS[position] + [("Fantasy", "FPts"), ("Availability", "Own")]
    top = SPACER.join(f'<th class="top" colspan="{len(c.split())}">{g}</th>' for g, c in groups)
    leaf = SPACER.join(
        f'<th class="leaf"><span>{c}</span></th>' for _, cs in groups for c in cs.split()
    )
    body = ""
    for i, (name, team, *values) in enumerate(rows):
        player = (
            f'<div class="player-name"><span class="injury">Q</span><a class="player-text" '
            f'href="/nfl/players/some-name-{i + 500}">{name}</a></div><div class="player-info">'
            f'<span class="position" title="x">{position}</span> <span class="player-team">'
            f"{team}</span></div>"
        )
        query = f"playerId={i}&amp;week={week}&amp;season={season}&amp;projected=true"
        link = f'<a href="/nfl/fantasy-points?{query}">'
        cells = [player, f"{link}KC</a>", "&mdash;", "RB1", "", *values]
        body += (
            "<tr>"
            + '<td class="horizontal-spacer"></td>'.join(f"<td>{c}</td>" for c in cells)
            + "</tr>"
        )
    pager = '<tr><td colspan="9"><a href="/nfl/leaders?tableOffset=20">Next</a></td></tr>'
    return f'<table><thead><tr class="first">{top}</tr><tr>{leaf}</tr></thead>{body}{pager}</table>'


RB_ROW = [
    "Alpha Back",
    "LAR",
    "15",
    "1,070.5",
    "0.5",
    "3",
    "3",
    "20",
    "0.1",
    "0.1",
    "0.6",
    "90",
    "12.6",
    "80%",
]
QB_ROW = [
    "Gamma Passer",
    "JAC",
    "21",
    "31",
    "21/31",
    "241",
    "1.5",
    "0.3",
    "99",
    "4",
    "20",
    "0.1",
    "19.9",
    "99%",
]


def test_parse_page_maps_columns_to_sleeper_keys_and_keeps_the_sites_points() -> None:
    (rb,) = fp.parse_page(page("RB", [RB_ROW]), "RB")
    assert rb["source_id"] == "500" and rb["name"] == "Alpha Back" and rb["position"] == "RB"
    assert rb["team"] == "LA"  # nflverse team codes
    assert json.loads(rb["stats"]) == {
        "rush_att": 15.0, "rush_yd": 1070.5, "rush_td": 0.5, "rec": 3.0, "rec_yd": 20.0,
        "rec_td": 0.1, "fum": 0.1,
    }  # fmt: skip
    assert rb["points"] == 12.6  # the projected column, not the week's actual (a dash)
    (qb,) = fp.parse_page(page("QB", [QB_ROW]), "QB")
    assert qb["team"] == "JAX"
    assert json.loads(qb["stats"]) == {
        "pass_cmp": 21.0, "pass_att": 31.0, "pass_yd": 241.0, "pass_td": 1.5, "pass_int": 0.3,
        "rush_att": 4.0, "rush_yd": 20.0, "rush_td": 0.1,
    }  # fmt: skip
    assert fp.page_label(page("QB", [QB_ROW], 2026, 9)) == (2026, 9)


def test_parse_page_rejects_a_changed_layout() -> None:
    with pytest.raises(ValueError, match="lack"):
        fp.parse_page(page("RB", [RB_ROW]).replace("<span>Rec</span>", "<span>Catch</span>"), "RB")
    with pytest.raises(ValueError, match="cells"):
        fp.parse_page(page("RB", [RB_ROW[:-1]]), "RB")
    with pytest.raises(ValueError, match="no player rows"):
        fp.parse_page(page("RB", []), "RB")


def _fetcher(pages: dict[str, str]) -> fp.Fetcher:
    def fetch(position: str, offset: int) -> str:
        if position not in pages:
            raise RuntimeError("site down")
        return pages[position] if offset == 0 else page("RB", [])

    return fetch


def test_run_appends_once_per_run_and_a_failing_position_does_not_stop_it(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    rb = page("RB", [RB_ROW] * 2)
    fetch = _fetcher({"RB": rb, "WR": rb.replace(">RB<", ">WR<"), "QB": page("QB", [QB_ROW])})
    monkeypatch.setenv(store.RUN_ID_ENV, "run-1")
    assert fp.run(tmp_path, fetch, pause=0) == 5  # QB 1, RB 2, WR 2; TE fails soft
    assert "fleaflicker TE offset 0 skipped" in capsys.readouterr().out
    assert fp.run(tmp_path, fetch, pause=0) == 5  # a retry in the same run replaces its rows
    assert store.read_table(fp.TABLE, "archive", tmp_path).height == 5
    monkeypatch.setenv(store.RUN_ID_ENV, "run-2")
    assert fp.run(tmp_path, fetch, pause=0) == 5
    archive = store.read_table(fp.TABLE, "archive", tmp_path)
    assert archive.height == 10  # the next run appends
    assert archive["season"].unique().to_list() == [load_config().season]
    assert archive["week"].unique().to_list() == [7]


def test_a_page_from_another_season_or_a_dead_site_writes_nothing(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    old = page("RB", [RB_ROW], season=load_config().season - 1)
    assert fp.run(tmp_path, lambda *_: old, pause=0) == 0
    assert "not " + str(load_config().season) in capsys.readouterr().out
    assert fp.run(tmp_path, _fetcher({}), pause=0) == 0
    assert not store.table_path(fp.TABLE, "archive", tmp_path).exists()


def test_fleaflicker_never_reaches_the_blend(tmp_path: Path) -> None:
    fp.run(tmp_path, _fetcher({"RB": page("RB", [RB_ROW])}), pause=0)
    # its own archive table only, not the outside table prop_points scores into proj_outside
    assert not store.table_path("outside_proj_snapshots", "archive", tmp_path).exists()
    assert "fleaflicker" not in BLEND_SOURCES  # config rejects it as a blend source
    readers = [
        p.relative_to(ROOT).as_posix()
        for p in (ROOT / "src").rglob("*.py")
        if fp.TABLE in p.read_text() or "fleaflicker_projections" in p.read_text()
    ]
    assert sorted(readers) == [
        "src/fantasy/archive_tables.py",
        "src/fantasy/pipeline.py",
        "src/fantasy/stages/fleaflicker_projections.py",
        "src/fantasy/store.py",
    ]


def test_parse_page_reads_kicker_and_defense_pages() -> None:
    (k,) = fp.parse_page(
        page(
            "K", [["Kappa Kicker", "BAL", "1.8", "2.1", "86%", "2.4", "2.5", "96%", "8.2", "70%"]]
        ),
        "K",
    )
    assert json.loads(k["stats"]) == {"fgm": 1.8, "xpm": 2.4} and k["points"] == 8.2
    (d,) = fp.parse_page(
        page(
            "DEF",
            [
                [
                    "Delta D/ST",
                    "PIT",
                    "40",
                    "0.8",
                    "2.6",
                    "0.6",
                    "0.5",
                    "0.2",
                    "21.5",
                    "330",
                    "7.1",
                    "90%",
                ]
            ],
        ),
        "DEF",
    )
    assert json.loads(d["stats"]) == {
        "int": 0.8, "sack": 2.6, "ff": 0.6, "fum_rec": 0.5, "def_td": 0.2, "pts_allow": 21.5,
        "yds_allow": 330.0,
    }  # fmt: skip
    assert d["points"] == 7.1


def test_a_row_without_a_name_fails_the_page() -> None:
    with pytest.raises(ValueError, match="name"):
        fp.parse_page(page("RB", [RB_ROW]).replace('class="player-text"', 'class="renamed"'), "RB")


def test_a_pager_that_repeats_a_page_stops_the_position(capsys: pytest.CaptureFixture[str]) -> None:
    full = page("RB", [RB_ROW] * fp.PAGE_ROWS)
    rows = fp.snapshot(lambda pos, _: full if pos == "RB" else page("RB", []), 2026, "t", 0)
    assert rows.height == fp.PAGE_ROWS  # the repeated pages are not archived again
    assert "already read" in capsys.readouterr().out
