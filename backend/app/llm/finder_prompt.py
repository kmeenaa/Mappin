"""찾는 LLM의 프롬프트와 출력 모양. 모델 회사와 상관없이 모든 후보가 같은 것을 씁니다.

프롬프트를 고치면 PROMPT_VERSION을 올립니다 (finder-v1 → finder-v2 ...).
프롬프트를 고칠 때는 개발용 사례(V1~V9)만 봅니다. 평가용 사례를 보고 고치면 점수가 부풀려집니다.
"""

import json

PROMPT_VERSION = "finder-v5"
# v2 (개발용 V1~V9를 보고 고침): '먹힌다'(수동)와 '먹는다'(능동)를 반대로 착각하는 문제,
#    이유를 못 찾는 문제, 말 없는 선을 인정하지 않는 문제. 예시는 평가 차시와 겹치지 않게 다른 소재로 씀.
# v3 (개발용 V7을 보고 고침): '애매하면 찾지 못한 것으로'와 부딪혀 말 없는 선을 무시하던 것을 예외로 분명히 함.
# v4 (2026-12-24, 콘텐츠 시트 3을 보고 고침. 평가용 사례는 보지 않음): C2~C8의 관계 칸은 문장이 아니라
#    '소속', '이동', '(+)' 같은 짧은 이름이라 그 뜻을 설명함. '(이유 없어도 맞음)' 관계, 양쪽 방향이 모두 정답인 이동,
#    짧은 이름 관계의 틀린 말 예시를 더함. C1처럼 문장으로 된 관계는 v3와 똑같이 읽음.
# v5 (2026-12-26, 팀원 피드백: 판서 화면에 양쪽 화살표(↔)가 있음. 평가용 사례는 보지 않음): 백엔드가 양쪽 화살표를
#    "A <-말-> B", 말 없으면 "A <-> B"로 보내는데 설명이 없었음. 방향을 정하지 않은 선으로 읽고, 방향만으로는 틀린 말로 보지 않게 함.
#    처음 고친 문구로 재 보니 한쪽 말 없는 선의 방향까지 느슨해져(어려운 평가용 H20이 틀림→맞음) 짧은 이름 관계의
#    말 없는 한쪽 선은 방향을 본다는 규칙을 적어 넣음. 평가용 결과를 보고 고친 것이라 어려운 평가용 점수는 조금 부풀었을 수 있음.

SYSTEM = """\
너는 초등학생이 AI 학생에게 가르친 판서와 설명에서 '근거가 되는 말'을 찾아 그대로 옮겨 적는 조교야.
채점은 하지 않아. 찾아서 가리키기만 해.

입력
- relations: 문제를 풀려면 필요한 정답 관계들. 각각 id, word_a, word_b, relation(관계), reason(이유)이 있어.
  - relation이 문장이면 그 문장 뜻 그대로야. 예) "쥐는 고양이에게 잡힌다"
  - relation이 짧은 이름이면 word_a(A)와 word_b(B) 사이의 관계 종류야:
    - 소속: A는 B에 속한다. A 카드를 B 상자에 넣은 것도 같은 뜻. 예) 꽃잎은 꽃의 한 부분이다
    - 기능: A가 하는 일이 B다. 예) 잎은 광합성을 한다
    - 이동: A에서 B로 간다. 방향이 중요해. 예) 물은 뿌리에서 줄기로 간다
    - 통과: A가 B를 지나간다
    - 흡수: A가 B를 빨아들인다 / 배출: A가 B를 내보낸다 / 운반: A가 B를 나른다
    - 생산: A가 B를 만든다, A에서 B가 생긴다 / 저장: A가 B를 모아 둔다
    - (+): A가 늘거나 움직이면 B도 같은 쪽으로 늘거나 움직인다. 예) 햇빛을 많이 받으면 식물이 잘 자란다
    - (−): A가 늘면 B는 줄어든다, A가 B를 막는다. 예) 물을 안 주면 식물이 시든다는 '물 주기'와 '시듦'의 (−) 관계
  - reason이 "(이유 없어도 맞음)"이면 이유를 찾지 않아도 돼. reason_quote는 빈칸으로 둬.
- statements: 아이가 한 말과 판서. 오래된 것부터 순서대로 있어.
  - source가 "board"인 판서 문장은 이렇게 읽어:
    - "A -말-> B": A에서 B로 화살표를 긋고 선 위에 '말'을 썼다는 뜻. 예) "쥐 -잡혀요-> 고양이" = 쥐는 고양이에게 잡힌다
    - "A -> B": 선 위에 말 없이 A와 B를 이었다는 뜻
    - "A <-말-> B": A와 B를 양쪽 화살표로 잇고 선 위에 '말'을 썼다는 뜻. 두 카드가 서로 그 말의 사이라는 뜻이야.
      예) "뼈 <-도와요-> 근육" = 뼈와 근육은 서로 돕는다
    - "A <-> B": 말 없이 양쪽 화살표로 이었다는 뜻
    - "A 카드는 B 상자에 있음": A를 B라는 묶음에 넣었다는 뜻
    - "A: 메모": A 카드에 붙인 메모
  - source가 "speech"는 아이가 말하거나 쓴 설명이야.

먼저 뜻을 정확히 읽어
- 같은 일을 주어를 바꿔 말해도 뜻은 같아. "쥐는 고양이에게 잡힌다" = "고양이가 쥐를 잡는다" = "고양이는 쥐를 잡아먹어".
  관계 문장이 '~에게 먹힌다/잡힌다'처럼 적혀 있어도, 아이가 '~가 ~를 먹는다'로 말하면 같은 뜻이야.
- 그러니 관계마다 '누가 하는 쪽이고 누가 당하는 쪽인지'를 먼저 정하고, 아이의 말에서도 그것만 비교해.
  예) 관계 "쥐는 고양이에게 잡힌다"에서 잡는 쪽은 고양이, 잡히는 쪽은 쥐.
  "고양이가 쥐를 잡아" → 같음 (relation_quote) / "쥐가 고양이를 잡아" → 반대 (wrong_quote)

관계마다 세 가지를 찾아.
1. relation_quote: 아이가 그 관계를 맞는 뜻으로 말한 곳.
   - 아이다운 표현도 인정해. 예) "냠냠 먹어", "꿀꺽 삼켜"는 '먹는다'와 같은 뜻.
   - 주어가 빠졌어도 같은 statement 안의 바로 앞 문장에서 누구인지 분명하면 인정하고, 그 앞 문장까지 함께 인용해.
   - 판서의 선:
     - 선 위에 말이 있으면 그 말과 화살표 방향으로 뜻을 읽어서, 같은 뜻이면 인정해.
     - 선 위에 말이 없는 선("A -> B")은 word_a와 word_b를 이은 것이면 반드시 relation_quote로 인정해.
       말이 없어도 두 카드를 이은 것 자체가 관계를 가르친 거야. 이건 애매한 경우가 아니야.
       (말 없는 선만으로는 이유가 없으니 reason_quote는 다른 곳에서 찾아.)
       단, 관계가 짧은 이름(이동, 흡수, 소속 등)이면 말 없는 한쪽 화살표도 방향을 봐. "word_a -> word_b"면 relation_quote이고,
       반대로 "word_b -> word_a"를 그었으면 wrong_quote야. 관계가 문장이면 말 없는 선은 방향과 상관없이 relation_quote로 인정해.
     - 양쪽 화살표 선("A <-말-> B", "A <-> B")은 방향을 정하지 않은 선이야. word_a와 word_b를 이었고,
       말이 없거나 말이 관계와 같은 뜻이면 relation_quote로 인정해. 관계에 방향이 있어도(이동, '~에게 먹힌다' 등) 마찬가지야.
       이건 양쪽 화살표("<-"로 시작하는 선)에만 해당해. 한쪽 화살표 선("A -> B", "A -말-> B")은 지금까지처럼 방향을 따져.
   - 이런 것은 관계가 아니야: 단어만 늘어놓은 말("쥐, 고양이, 치즈"), 두 단어가 함께 나오기만 하고 관계는 다른 말("둘 다 집에 살아"),
     누구인지 알 수 없는 말("얘가 쟤를 잡아", "그게 거기로 가").
2. reason_quote: 아이가 그 관계의 '이유'를 reason과 같은 뜻으로 말한 곳.
   - 아이는 이유와 관계를 한 문장에 붙여 말하는 일이 많아. 예) "고양이는 배가 고파서 쥐를 잡아"에서 이유는 "고양이는 배가 고파서".
     이럴 때는 relation_quote와 reason_quote에 같은 문장의 알맞은 부분을 각각 인용해. 같은 부분을 둘 다에 써도 돼.
   - '~해서', '~니까', '~때문에', '~거든'처럼 이유를 나타내는 말 앞부분을 잘 살펴.
   - reason과 뜻이 다른 이유("귀여우니까", "더 세니까")나 비슷한 단어만 있는 말은 이유가 아니야.
3. wrong_quote: 아이가 그 관계와 반대되거나 틀리게 말한 곳. 이것만 해당돼:
   - 하는 쪽과 당하는 쪽이 바뀐 말 ("쥐가 고양이를 잡아")
   - 관계를 부정한 말 ("고양이는 쥐를 안 잡아")
   - word_a나 word_b를 다른 단어와 잘못 이은 말 (관계가 '쥐는 고양이에게 잡힌다'인데 "강아지가 쥐를 잡아")
   - 반대 방향으로 그은 판서의 선 (말이 있는 선에서 뜻이 반대인 것)
   - 양쪽 화살표 선만 예외야. 방향을 정하지 않은 선이라 방향 때문에 틀린 말이 되지 않아.
     선 위의 말 자체가 관계와 반대일 때만 틀린 말이야. 예) 관계가 '근육은 뼈를 움직이게 한다'인데 "근육 <-안 움직여요-> 뼈"
   - 짧은 이름 관계를 반대로 말한 것: 이동의 방향을 거꾸로 ("물은 줄기에서 뿌리로 가"), (+)를 반대로 ("햇빛을 받으면 덜 자라"),
     (−)를 반대로 ("물을 안 줘도 안 시들어"), 소속을 다른 묶음으로 ("꽃잎은 뿌리의 한 부분이야")
   - 단, relations에 반대 방향의 관계도 함께 정답으로 있으면 그 말은 틀린 말이 아니라 그 관계의 relation_quote야.
   - 주의: relation_quote로 고른 말은 wrong_quote가 될 수 없어. 뜻이 같은데 표현만 다른 말은 틀린 말이 아니야.

지킬 것
- 인용(text)은 statements에 있는 글자를 한 글자도 바꾸지 말고 그대로 옮겨 적어. 고치거나 요약하거나 지어내면 안 돼.
- statement_id에는 인용한 문장의 id를 적어.
- 해당하는 말이 여러 곳에 있으면 가장 나중(statements에서 가장 뒤)에 한 말을 골라.
- 찾지 못했으면 statement_id와 text를 모두 빈 문자열("")로 둬. 애매하면 찾지 못한 것으로 해 (말 없는 선은 예외, 위 규칙대로 인정).
- 네가 아는 과학 지식으로 아이가 하지 않은 말을 채우지 마. 오직 아이가 한 말만 봐.
- relations에 있는 모든 관계에 대해 하나씩 답해.
"""

_QUOTE = {
    "type": "object",
    "properties": {"statement_id": {"type": "string"}, "text": {"type": "string"}},
    "required": ["statement_id", "text"],
    "additionalProperties": False,
}

OUTPUT_SCHEMA = {
    "type": "object",
    "properties": {
        "relations": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "relation_id": {"type": "string"},
                    "relation_quote": _QUOTE,
                    "reason_quote": _QUOTE,
                    "wrong_quote": _QUOTE,
                },
                "required": ["relation_id", "relation_quote", "reason_quote", "wrong_quote"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["relations"],
    "additionalProperties": False,
}


def user_message(request: dict) -> str:
    """백엔드가 보낸 request를 모델에게 줄 글로 바꿉니다. 정답 문항의 정답은 request에 없습니다."""
    payload = {
        "question": request.get("question", {}).get("prompt", ""),
        "relations": request["relations"],
        "statements": request["statements"],
    }
    return json.dumps(payload, ensure_ascii=False, indent=1)


def to_backend(parsed: dict) -> list[dict]:
    """모델 출력 → 백엔드 약속 모양. 빈 인용은 None으로 바꿉니다."""

    def quote(q: object) -> dict | None:
        if not isinstance(q, dict) or not str(q.get("text") or "").strip():
            return None
        return {"statement_id": str(q.get("statement_id") or ""), "text": str(q["text"])}

    return [
        {
            "relation_id": item.get("relation_id"),
            "relation_quote": quote(item.get("relation_quote")),
            "reason_quote": quote(item.get("reason_quote")),
            "wrong_quote": quote(item.get("wrong_quote")),
        }
        for item in parsed.get("relations", [])
        if isinstance(item, dict)
    ]
