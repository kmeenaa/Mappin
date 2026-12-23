"""수업 API 테스트: 학생 → 차시 → 수업 시작 → 판서·설명 → 수업 끝 → 날짜 건너뛰기 → 홈."""

from datetime import date, timedelta

from app.clock import now_kst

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

    assert client.put(f"/sessions/{sid}/board", json=BOARD).json() == {"version": 1, "changed": True}
    # 같은 판서를 다시 보내면 버전이 늘지 않습니다.
    assert client.put(f"/sessions/{sid}/board", json=BOARD).json() == {"version": 1, "changed": False}

    changed = {**BOARD, "lines": [{**BOARD["lines"][0], "label": "먹어요"}]}
    assert client.put(f"/sessions/{sid}/board", json=changed).json() == {"version": 2, "changed": True}

    detail = client.get(f"/sessions/{sid}").json()
    assert detail["board"]["version"] == 2
    assert detail["board"]["data"]["lines"][0] == {
        "id": "line-1",
        "from": "card-1",
        "to": "card-2",
        "label": "먹어요",
    }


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

    # 다른 학생의 오늘은 그대로입니다.
    other = _student(client, "준호")
    assert date.fromisoformat(other["today"]) == now_kst().date()
    assert client.get("/students/999999999/home").status_code == 404
