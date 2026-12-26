"""수업 API 테스트: 학생 → 차시 → 수업 시작 → 판서·설명 → 수업 끝 → 날짜 건너뛰기 → 홈."""

from datetime import date, timedelta

import pytest

from app.clock import now_kst
from app.coverage import count_filled, needed_count
from app.models import Keyword

BOARD = {
    "cards": [
        {"id": "card-1", "text": "벼", "memo": "햇빛으로 양분을 만들어", "x": 120, "y": 80},
        {"id": "card-2", "text": "메뚜기", "memo": None, "x": 320, "y": 80},
    ],
    "boxes": [
        {"id": "box-1", "name": "생산자", "card_ids": ["card-1"], "x": 100, "y": 40, "w": 180, "h": 120}
    ],
    "lines": [{"id": "line-1", "from": "card-1", "to": "card-2", "label": "먹혀요"}],
}


def _student(client, nickname="민지"):
    res = client.post("/students", json={"nickname": nickname, "grade": 5})
    assert res.status_code == 201, res.text
    return res.json()


def _session(client, student_id, lesson_id="TEST_C1"):
    return client.post("/sessions", json={"student_id": student_id, "lesson_id": lesson_id})


def test_create_student(client):
    body = _student(client)
    assert body["nickname"] == "민지"
    assert body["grade"] == 5
    assert date.fromisoformat(body["today"]) == now_kst().date()


def test_create_student_rejects_empty_nickname(client):
    assert client.post("/students", json={"nickname": ""}).status_code == 422
    assert client.post("/students", json={"nickname": "a", "grade": 9}).status_code == 422


def test_read_lesson_hides_team_fields(client, lesson):
    res = client.get("/lessons/TEST_C1")
    assert res.status_code == 200
    body = res.json()
    assert body["today_question"] == lesson.today_question
    assert body["recall_questions"] == ["먹이 사슬이 뭐였지?", "생산자는 누구였지?"]
    assert "title" not in body
    assert client.get("/lessons/NOPE").status_code == 404


def test_start_session_returns_existing(client, lesson):
    student = _student(client)
    first = _session(client, student["id"])
    assert first.status_code == 201
    assert first.json()["status"] == "teaching"
    assert first.json()["started_at"].endswith("+09:00")

    again = _session(client, student["id"])
    assert again.status_code == 200
    assert again.json()["id"] == first.json()["id"]

    assert _session(client, 999_999_999).status_code == 404
    assert _session(client, student["id"], "NOPE").status_code == 404


def test_board_versions(client, lesson):
    sid = _session(client, _student(client)["id"]).json()["id"]

    def saved(board):
        body = client.put(f"/sessions/{sid}/board", json=board).json()
        return {"version": body["version"], "changed": body["changed"]}

    assert saved(BOARD) == {"version": 1, "changed": True}
    # 같은 판서를 다시 보내면 버전이 늘지 않습니다.
    assert saved(BOARD) == {"version": 1, "changed": False}

    changed = {**BOARD, "lines": [{**BOARD["lines"][0], "label": "먹어요"}]}
    assert saved(changed) == {"version": 2, "changed": True}

    detail = client.get(f"/sessions/{sid}").json()
    assert detail["board"]["version"] == 2
    assert detail["board"]["data"]["lines"][0] == {
        "id": "line-1",
        "from": "card-1",
        "to": "card-2",
        "label": "먹어요",
        "direction": "forward",  # 안 보내면 from → to
    }

    both = {**BOARD, "lines": [{**BOARD["lines"][0], "direction": "both"}]}
    assert saved(both) == {"version": 3, "changed": True}
    detail = client.get(f"/sessions/{sid}").json()
    assert detail["board"]["data"]["lines"][0]["direction"] == "both"

    # 서랍의 카드는 그대로 돌려주고, 안 보내면 칠판에 놓은 카드입니다.
    drawer = {"id": "card-3", "text": "뱀", "x": 0, "y": 0, "placed": False}
    assert saved({**both, "cards": [*BOARD["cards"], drawer]}) == {"version": 4, "changed": True}
    cards = client.get(f"/sessions/{sid}").json()["board"]["data"]["cards"]
    assert [c["placed"] for c in cards] == [True, True, False]

    wrong = {**BOARD, "lines": [{**BOARD["lines"][0], "direction": "backward"}]}
    assert client.put(f"/sessions/{sid}/board", json=wrong).status_code == 422


# ── 핵심 단어 채움 ────────────────────────────────────


def test_needed_count_is_90_percent_rounded_down():
    assert [needed_count(n) for n in (0, 1, 5, 9, 10, 19, 21, 24)] == [0, 1, 4, 8, 9, 17, 18, 21]


def _cards(*texts: str) -> dict:
    return {"cards": [{"id": f"c{i}", "text": t} for i, t in enumerate(texts, 1)]}


def test_count_filled_looks_at_cards_boxes_lines_and_memos():
    keywords = [("양분", ["영양분"]), ("펌프 작용", []), ("생산자", []), ("뱀", []), ("메뚜기", []), ("매", [])]
    board = {
        "cards": [
            {"id": "c1", "text": "영양분"},  # 다른 표현
            {"id": "c2", "text": "펌프작용", "placed": False},  # 붙여 씀, 아직 서랍에 있는 카드
            {"id": "c3", "text": "밤", "memo": "매가 먹어"},  # 밤은 잘못 들릴 수 있는 말이라 세지 않음, 메모는 셈
            {"id": "c4", "text": "풀"},
        ],
        "boxes": [{"id": "b1", "name": "생산자"}],
        "lines": [{"id": "l1", "from": "c1", "to": "c2", "label": "뱀에게"}],
    }
    c = count_filled(board, keywords)
    assert (c.filled, c.total, c.needed, c.left, c.passed) == (5, 6, 5, 0, True)
    assert c.counted_ids == ["c1", "c2", "c3", "b1", "l1"]
    assert count_filled(None, []).passed  # 핵심 단어가 없는 차시는 바로 통과


@pytest.mark.parametrize(
    ("text", "filled"),
    [
        ("위", 1),
        ("위는", 1),  # 조사
        ("위와 뼈", 2),  # 한 카드에 두 단어
        ("음식이 위에서 녹아요.", 1),  # 문장 속의 낱말
        ("위험", 0),  # 낱말의 일부
        ("뼈대", 0),
        ("근 육", 1),  # 띄어쓰기
        ("팔 안쪽 근육을", 1),  # 긴 단어 하나만. '근육'까지 두 개로 세지 않음
        ("팔안쪽 근육", 1),
        ("근육, 팔 안쪽 근육", 2),
        ("", 0),
    ],
)
def test_count_filled_matches_whole_words(text, filled):
    keywords = [("위", []), ("뼈", []), ("근육", []), ("팔 안쪽 근육", ["안쪽 근육"])]
    assert count_filled(_cards(text), keywords).filled == filled


def test_explanation_needs_90_percent_of_keywords(client, db, lesson):
    words = ["벼", "메뚜기", "개구리", "뱀", "매", "양분", "생산자", "소비자", "먹이 사슬", "햇빛"]  # 10개 → 9개 필요
    db.add_all([Keyword(lesson_id=lesson.id, word=w, aliases=["먹이사슬"] if w == "먹이 사슬" else [],
                        sound_alikes=[]) for w in words])
    db.flush()
    sid = _session(client, _student(client)["id"]).json()["id"]
    talk = {"input_type": "text", "final_text": "메뚜기는 벼를 먹어."}

    assert client.get(f"/sessions/{sid}").json()["coverage"]["filled"] == 0  # 판서 전
    simple = {**BOARD, "cards": [{**c, "memo": None} for c in BOARD["cards"]]}
    saved = client.put(f"/sessions/{sid}/board", json=simple).json()  # 벼, 메뚜기, 상자 생산자
    assert saved["coverage"] == {"filled": 3, "total": 10, "needed": 9, "left": 6, "passed": False,
                                 "counted_ids": ["card-1", "card-2", "box-1"]}
    refused = client.post(f"/sessions/{sid}/explanations", json=talk)
    assert refused.status_code == 409
    assert refused.json()["detail"] == "교과서를 다시 살펴보고 낱말을 더 써 볼까요?"  # 빠진 단어와 남은 개수는 말하지 않음

    more = [{"id": f"k{i}", "text": w, "x": 0, "y": 0, "placed": False}  # 노트나 서랍의 카드도 셈
            for i, w in enumerate(["개구리", "뱀", "매", "영양분", "소비자", "먹이사슬"])]
    fuller = {**simple, "cards": simple["cards"] + more}
    coverage = client.put(f"/sessions/{sid}/board", json=fuller).json()["coverage"]
    assert (coverage["filled"], coverage["left"], coverage["passed"]) == (8, 1, False)  # 영양분은 양분의 다른 표현 아님

    fuller["cards"].append({"id": "k9", "text": "햇빛", "x": 0, "y": 0})
    assert client.put(f"/sessions/{sid}/board", json=fuller).json()["coverage"]["passed"] is True
    assert client.post(f"/sessions/{sid}/explanations", json=talk).status_code == 201
    assert client.get(f"/sessions/{sid}").json()["coverage"]["passed"] is True


def test_board_rejects_broken_references(client, lesson):
    sid = _session(client, _student(client)["id"]).json()["id"]
    bad_line = {**BOARD, "lines": [{"id": "line-1", "from": "card-1", "to": "card-9"}]}
    assert client.put(f"/sessions/{sid}/board", json=bad_line).status_code == 422
    bad_box = {**BOARD, "boxes": [{**BOARD["boxes"][0], "card_ids": ["card-9"]}]}
    assert client.put(f"/sessions/{sid}/board", json=bad_box).status_code == 422
    dup = {**BOARD, "cards": BOARD["cards"] + [BOARD["cards"][0]]}
    assert client.put(f"/sessions/{sid}/board", json=dup).status_code == 422
    assert client.put("/sessions/999999999/board", json=BOARD).status_code == 404


def test_explanations(client, lesson):
    sid = _session(client, _student(client)["id"]).json()["id"]

    text = client.post(
        f"/sessions/{sid}/explanations",
        json={"input_type": "text", "final_text": "메뚜기는 벼를 먹어."},
    )
    assert text.status_code == 201
    voice = client.post(
        f"/sessions/{sid}/explanations",
        json={
            "input_type": "voice",
            "raw_text": "매뚜기는 스스로 양분을 못 만들어",
            "corrected_text": "메뚜기는 스스로 양분을 못 만들어",
            "final_text": "메뚜기는 스스로 양분을 못 만들어서 벼를 먹어",
        },
    )
    assert voice.status_code == 201

    no_raw = client.post(
        f"/sessions/{sid}/explanations", json={"input_type": "voice", "final_text": "벼"}
    )
    assert no_raw.status_code == 422

    listed = client.get(f"/sessions/{sid}").json()["explanations"]
    assert [e["input_type"] for e in listed] == ["text", "voice"]
    assert listed[1]["raw_text"].startswith("매뚜기")


def test_answer_to_line_question_keeps_line_id(client, lesson):
    sid = _session(client, _student(client)["id"]).json()["id"]
    res = client.post(
        f"/sessions/{sid}/explanations",
        json={"input_type": "text", "final_text": "벼가 양분을 만들어서 메뚜기가 먹어", "line_id": "line-3"},
    )
    assert res.status_code == 201 and res.json()["line_id"] == "line-3"
    plain = client.post(f"/sessions/{sid}/explanations", json={"input_type": "text", "final_text": "벼는 생산자"})
    assert plain.json()["line_id"] is None
    assert [e["line_id"] for e in client.get(f"/sessions/{sid}").json()["explanations"]] == ["line-3", None]
    too_long = {"input_type": "text", "final_text": "벼", "line_id": "x" * 51}
    assert client.post(f"/sessions/{sid}/explanations", json=too_long).status_code == 422


def test_edit_explanation(client, lesson):
    sid = _session(client, _student(client)["id"]).json()["id"]
    first = client.post(
        f"/sessions/{sid}/explanations",
        json={"input_type": "voice", "raw_text": "혀랙이 가", "corrected_text": "혈액이 가",
              "final_text": "혈액이 가", "line_id": "line-1"},
    ).json()

    url = f"/sessions/{sid}/explanations/{first['id']}"
    res = client.put(url, json={"input_type": "voice", "raw_text": "혀랙이 가", "corrected_text": "혈액이 가",
                                "final_text": "  혈액이 온몸으로 가 "})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["id"] == first["id"] and body["final_text"] == "혈액이 온몸으로 가"
    assert body["line_id"] == "line-1"  # 빼고 보내면 그대로
    assert client.put(url, json={"input_type": "text", "final_text": "혈액", "line_id": None}).json()["line_id"] is None

    # 새 설명이 생기지 않고 그 자리에서 바뀝니다
    listed = client.get(f"/sessions/{sid}").json()["explanations"]
    assert [(e["id"], e["final_text"]) for e in listed] == [(first["id"], "혈액")]

    assert client.put(url, json={"input_type": "voice", "final_text": "혈액"}).status_code == 422  # raw_text 없음
    assert client.put(f"/sessions/{sid}/explanations/999999999", json={"input_type": "text", "final_text": "a"}).status_code == 404
    other = _session(client, _student(client)["id"]).json()["id"]
    assert client.put(f"/sessions/{other}/explanations/{first['id']}", json={"input_type": "text", "final_text": "a"}).status_code == 404

    # 수업이 끝나면 고칠 수 없습니다
    client.put(f"/sessions/{sid}/board", json=BOARD)
    client.post(f"/sessions/{sid}/finish")
    assert client.put(url, json={"input_type": "text", "final_text": "더"}).status_code == 409


def test_finish_makes_basic_set_and_day1_quiz(client, lesson):
    student = _student(client)
    sid = _session(client, student["id"]).json()["id"]

    # 가르친 것이 없으면 끝낼 수 없습니다.
    assert client.post(f"/sessions/{sid}/finish").status_code == 409

    client.put(f"/sessions/{sid}/board", json=BOARD)
    res = client.post(f"/sessions/{sid}/finish")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["session"]["status"] == "done"
    assert body["session"]["finished_at"].endswith("+09:00")
    assert body["quiz"]["round_no"] == 1
    assert body["quiz"]["status"] == "scheduled"
    assert date.fromisoformat(body["quiz"]["due_date"]) == now_kst().date() + timedelta(days=1)
    assert body["quiz"]["kind"] == "quiz"
    # 오늘 바로 풀 기본 문제(0회차)
    assert body["basic_quiz"]["round_no"] == 0 and body["basic_quiz"]["kind"] == "basic"
    assert date.fromisoformat(body["basic_quiz"]["due_date"]) == now_kst().date()

    # 다시 눌러도 같은 시험을 돌려줍니다.
    assert client.post(f"/sessions/{sid}/finish").json()["quiz"]["id"] == body["quiz"]["id"]

    # 끝난 수업에는 설명을 더할 수 없습니다.
    late = client.post(
        f"/sessions/{sid}/explanations", json={"input_type": "text", "final_text": "더 설명"}
    )
    assert late.status_code == 409


def test_home_and_skip_days(client, lesson):
    student = _student(client)
    sid = _session(client, student["id"]).json()["id"]
    client.post(f"/sessions/{sid}/explanations", json={"input_type": "text", "final_text": "벼는 생산자"})
    finished = client.post(f"/sessions/{sid}/finish").json()
    quiz_id, basic_id = finished["quiz"]["id"], finished["basic_quiz"]["id"]

    home = client.get(f"/students/{student['id']}/home").json()
    mine = next(item for item in home["lessons"] if item["id"] == "TEST_C1")
    assert mine == {
        "id": "TEST_C1",
        "unit_name": "테스트 단원",
        "lesson_no": 99,
        "session_id": sid,
        "status": "done",
    }
    # 오늘은 기본 문제만, 쪽지시험은 내일
    assert [(q["quiz_id"], q["kind"]) for q in home["due_quizzes"]] == [(basic_id, "basic")]

    skipped = client.post(f"/dev/students/{student['id']}/skip-days", json={"days": 1})
    assert date.fromisoformat(skipped.json()["today"]) == now_kst().date() + timedelta(days=1)
    due = client.get(f"/students/{student['id']}/home").json()["due_quizzes"]
    assert [(q["quiz_id"], q["lesson_id"], q["is_overdue"]) for q in due] == [
        (basic_id, "TEST_C1", True),  # 어제 안 푼 기본 문제
        (quiz_id, "TEST_C1", False),
    ]

    client.post(f"/dev/students/{student['id']}/skip-days", json={"days": 2})
    due = client.get(f"/students/{student['id']}/home").json()["due_quizzes"]
    assert all(q["is_overdue"] for q in due)

    # 시험 목록에는 아직 볼 날이 안 된 회차까지 볼 날짜 순서로 모두 나옵니다.
    listed = client.get(f"/students/{student['id']}/quizzes").json()
    assert [(q["round_no"], q["is_overdue"]) for q in listed] == [(0, True), (1, True), (2, False), (3, False)]
    assert {q["lesson_id"] for q in listed} == {"TEST_C1"}
    client.post(f"/quizzes/{quiz_id}/skip")
    listed = client.get(f"/students/{student['id']}/quizzes").json()
    assert [(q["status"], q["is_overdue"]) for q in listed if q["quiz_id"] == quiz_id] == [("skipped", False)]

    # 다른 학생의 오늘은 그대로입니다.
    other = _student(client, "준호")
    assert date.fromisoformat(other["today"]) == now_kst().date()
    assert client.get(f"/students/{other['id']}/quizzes").json() == []
    assert client.get("/students/999999999/home").status_code == 404
    assert client.get("/students/999999999/quizzes").status_code == 404
