"""음성 인식 결과 보정 테스트: 잘못 들린 핵심 단어를 시트 2 기준으로 고칩니다."""

import pytest

from app.models import Keyword
from app.stt import KeywordForms as K
from app.stt import correct, usable_sound_alikes

C4 = [
    K("혈액", (), ("혀랙", "현액")),
    K("혈관", (), ("현관", "혈간")),
    K("혈액 순환", (), ("혀랙순환",)),
    K("심장", (), ("신장", "심짱")),
    K("이산화 탄소", (), ("이산화탄서",)),
    K("근육", (), ("그뉵",)),
    K("뼈", (), ("벼",)),
]


@pytest.mark.parametrize(
    ("heard", "fixed"),
    [
        ("혀랙이 현관을 타고 가.", "혈액이 혈관을 타고 가."),
        ("혀랙 순환은 신장이 해", "혈액 순환은 심장이 해"),  # 띄어 들려도 찾음
        ("이산화 탄서가 나와", "이산화 탄소가 나와"),
        ("심짱으로 돌아와", "심장으로 돌아와"),
        ("벼가 움직여", "뼈가 움직여"),
        ("그뉵가 줄어들어", "근육이 줄어들어"),  # 받침에 맞게 조사도 고침
        ("벼은 단단해", "뼈는 단단해"),
        ("현관문을 열어", "현관문을 열어"),  # 낱말 일부면 그대로
        ("혈액이 혈관을 지나", "혈액이 혈관을 지나"),
    ],
)
def test_correct(heard, fixed):
    assert correct(heard, C4)[0] == fixed


def test_changes_point_into_corrected_text():
    text, changes = correct("혀랙이 현관을 타고 가.", C4)
    assert [(c.heard, c.word) for c in changes] == [("혀랙", "혈액"), ("현관", "혈관")]
    assert [text[c.start:c.end] for c in changes] == ["혈액", "혈관"]


def test_risky_sound_alikes_are_not_used():
    keywords = [
        K("위", (), ("뒤", "귀")),  # 늘 쓰는 말
        K("뇌", (), ("내", "놰")),
        K("작은창자", ("소장",), ("자근창자", "소장")),  # 다른 표현과 같은 말
        K("심장", (), ("신장",)),
        K("콩팥", (), ("신장",)),  # 두 단어에 적힌 말
    ]
    assert correct("그 뒤에 내가 놰를 봤어. 신장은 소장 옆에 있어.", keywords)[0] == (
        "그 뒤에 내가 뇌를 봤어. 신장은 소장 옆에 있어."
    )
    skipped = usable_sound_alikes(keywords)[1]
    assert len(skipped) == 5  # 뒤, 귀, 내, 소장, 신장
    assert any("'뒤'" in s for s in skipped) and any("'신장'" in s and "여러 단어" in s for s in skipped)


def test_stt_correct_api(client, db, lesson):
    db.add_all([
        Keyword(lesson_id=lesson.id, word="메뚜기", aliases=[], sound_alikes=["메두기", "메뚝이"]),
        Keyword(lesson_id=lesson.id, word="먹이 사슬", aliases=["먹이사슬"], sound_alikes=["먹이 사실"]),
    ])
    db.flush()
    res = client.post(f"/lessons/{lesson.id}/stt-correct", json={"text": "메두기는 먹이 사실에 있어"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["text"] == "메뚜기는 먹이 사슬에 있어"
    assert body["changes"] == [
        {"heard": "메두기", "word": "메뚜기", "start": 0, "end": 3},
        {"heard": "먹이 사실", "word": "먹이 사슬", "start": 5, "end": 10},
    ]
    assert client.post("/lessons/NOPE/stt-correct", json={"text": "아"}).status_code == 404
    assert client.post(f"/lessons/{lesson.id}/stt-correct", json={"text": ""}).status_code == 422
