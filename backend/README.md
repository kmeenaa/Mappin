# Mappin 백엔드

FastAPI + SQLAlchemy 2 + Alembic, DB는 Neon(PostgreSQL). 테이블 설계는 [docs/ERD.md](../docs/ERD.md)를 봅니다.

## 처음 한 번

1. 프로젝트 맨 위 폴더의 `.env.example`을 복사해 `.env`를 만들고 `DATABASE_URL`에 Neon **dev 브랜치** 주소를 넣습니다.
2. `backend` 폴더에서 가상환경을 만들고 패키지를 설치합니다.

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
```

## 자주 쓰는 명령 (모두 backend 폴더에서)

```powershell
.venv\Scripts\alembic upgrade head
```
DB를 최신 테이블 구조로 맞춥니다. 다른 사람이 마이그레이션을 추가했으면 `git pull` 뒤에 실행합니다.

```powershell
.venv\Scripts\uvicorn app.main:app --reload
```
서버를 띄웁니다. http://127.0.0.1:8000/docs 에서 API를 눌러 볼 수 있고, `/health/db`가 `connected`면 DB 연결도 정상입니다.

## 콘텐츠 시트 불러오기

기획팀 시트(「Mappin 단원·문항 데이터 양식」)의 탭 1~6을 DB에 넣습니다. 탭 0(안내)과 7(검증 사례)은 읽지 않습니다.

'1 차시' 탭의 메모에 **작성 예시**라고 적힌 차시(지금은 C1)는 다른 탭의 줄까지 통째로 건너뛰고, DB에 남아 있으면 지웁니다. 수업이나 쪽지시험 기록이 있는 차시는 지우지 않고 결과에 알려 줍니다.

시트 4의 **용도** 칸(쪽지 시험 / 기본 문제)은 문항의 `purpose`가 됩니다. 기본 문제는 수업 날 AI 학생이 풀고 시스템이 채점하는 문제이고, 쪽지시험에는 나오지 않습니다. 둘 다 AI 학생이 풀기 때문에 '필요한 관계'가 있어야 합니다.

시트 4의 **힌트 문장 2** 칸('힌트 문장 2 (추가)', 예전 이름 '개념 설명'도 읽음)은 다시 설명할 때 보는 힌트 2단계(개념 설명)입니다. 1단계는 '힌트 문장'입니다. 칸이 없어도 읽히고, 비어 있으면 그 문항은 1단계 힌트까지만 보입니다. 시트 2의 '헷갈리는 말' 칸은 기획팀이 뺐으며 없어도 읽힙니다.

시트 4의 **이유 필요** 칸에 `X`를 쓰면 그 문항은 관계만 말해도 맞음입니다. `O`이거나 비어 있으면 이유까지 물어봅니다. 이유는 관계에 붙어 있어서 시트 3에서 이유를 지우면 같은 관계를 쓰는 다른 문항까지 쉬워지므로, 문항 하나만 바꿀 때는 이 칸을 씁니다.

1. 시트 화면에서 **.xlsx로 내려받습니다**.
2. 검사만 해 봅니다. DB에 접속하지 않으므로 `.env`가 없어도 됩니다.

```powershell
.venv\Scripts\python -m app.content_import "내려받은파일.xlsx" --dry-run
```

3. 오류가 없으면 `--dry-run`을 빼고 실행해서 `.env`의 DB(dev 브랜치)에 넣습니다.

```powershell
.venv\Scripts\python -m app.content_import "내려받은파일.xlsx"
```

결과는 두 종류로 나옵니다.
- **오류**: 하나라도 있으면 DB에 아무것도 넣지 않습니다. 예: 없는 관계ID를 가리킴, 객관식 정답이 선택지 번호(1~4)에 없음, 쪽지 시험 문항의 '필요한 관계'가 비어 있음, 힌트가 짚을 단어가 핵심 단어가 아님.
- **확인 필요**: DB에는 넣지만 사람이 봐야 하는 것입니다. 예: 권장 분량 부족, 질문에 핵심 단어가 들어 있음, 오개념이 없는 문항. 오개념의 'AI 학생의 틀린 답'이 문항 유형에 맞지 않으면(예: 객관식인데 "1 또는 4") 그 오개념 한 줄만 빼고 여기에 알립니다.

엑셀이 숫자로 바꾼 칸(정답 `3.0`)은 `3`으로 되돌립니다. 힌트가 짚을 단어를 다른 표현이나 붙여 쓴 꼴(`펌프작용`)로 적어도 표준 단어(`펌프 작용`)로 바꿔 저장합니다. 'AI 학생의 틀린 답'이 `모름`이면 AI 학생이 "모르겠어요"라고 답하고 틀린 이유만 말합니다.

같은 파일을 여러 번 넣어도 중복되지 않습니다. 시트에 있는 차시는 시트 내용으로 덮어쓰고, 시트에서 지운 단어·관계·문항·오개념은 DB에서도 지웁니다. 단, 쪽지시험 기록이 있는 문항과 오개념은 남겨 두고 결과에 알려 줍니다. 시트에 없는 차시는 건드리지 않습니다.

칸은 첫 줄의 이름으로 찾습니다. 그래서 칸 순서를 바꾸거나 새 칸을 추가해도 되지만, 칸 이름을 바꾸면 `app/content_import/reader.py`의 `SHEET_COLUMNS`도 같이 고쳐야 합니다.

## 판정 규칙 확인 (시트 7 검증 사례)

기획팀이 시트 7을 고치면, 엑셀을 내려받아 판정 결과가 기대 상태와 같은지 확인합니다. DB는 쓰지 않습니다.

```powershell
.venv\Scripts\python -m app.judging.check_cases "<내려받은 xlsx 경로>"
```

다른 사례가 있으면 관계마다 어떻게 판정됐는지 보여 줍니다. 이 확인은 가짜 찾는 LLM(단어 맞추기)을 쓰므로, 결과가 다르면 규칙 문제인지 가짜 LLM의 한계인지 먼저 봅니다. 확인이 끝나면 `tests/judging_data.py`의 사례도 시트에 맞춰 고칩니다.

## 테스트

```powershell
.venv\Scripts\pip install -r requirements-dev.txt
```

```powershell
.venv\Scripts\pytest
```

DB 테스트(`tests/test_account_api.py`, `tests/test_lesson_api.py`, `tests/test_quiz_api.py`, `tests/test_content_writer.py`)는 `.env`의 dev DB에 연결하지만, 테스트마다 한 일을 모두 되돌리므로 dev 데이터는 바뀌지 않습니다. DB에 연결할 수 없으면 API 테스트만 건너뜁니다.

## 테이블을 바꿀 때

1. `app/models/`의 모델 코드를 고칩니다.
2. 변경 파일을 자동으로 만듭니다: `.venv\Scripts\alembic revision --autogenerate -m "무엇을 바꿨는지"`
3. `alembic/versions/`에 생긴 파일을 열어 의도대로인지 확인합니다.
4. `.venv\Scripts\alembic upgrade head`로 dev DB에 적용합니다.

Neon 콘솔에서 테이블을 직접 고치지 않습니다. 코드와 DB가 어긋나면 `alembic check`가 알려 줍니다.

## 폴더 구성

- `app/main.py`: 서버 시작점. 아래 API 파일들을 묶습니다
- `app/api/`: API 경로. `account.py`(가입·로그인·동의·탈퇴, 그리고 누가 요청했는지 확인하는 `current_login`·`guardian_login`·`own_child`), `children.py`(아이 프로필·아이 비밀번호·기기 연결 코드·자료 삭제), `attempts.py`(비밀번호를 계속 넣어 보는 것 막기), `students.py`(홈), `lessons.py`(차시, 음성 인식, 음성 인식 결과 보정), `sessions.py`(수업·판서·설명 저장과 고치기·수업 끝), `quizzes.py`(기본 문제·쪽지시험: 시작·힌트·다시 설명·끝·되묻기·건너뛰기·날짜 옮기기. 둘 다 자동 채점, 망각률은 `forget_rule`), `dev.py`(팀 전용 날짜 건너뛰기)
- `app/security.py`: 비밀번호 해시와 로그인 토큰. 따로 넣을 키는 없습니다
- `app/child_rules.py`: 아이 비밀번호와 학생 이름 규칙 (화면의 `lib/rules/`와 같아야 함)
- `app/schemas.py`: API가 주고받는 JSON 모양 (약속 문서와 같아야 함)
- `app/judging/`: 판정. 판서·설명 → 문장 목록 → 찾는 LLM → 인용 검사 → 상태 규칙 → 저장
- `app/coverage.py`: 판서의 핵심 단어 채움. 카드 글자와 상자 이름이 핵심 단어(또는 다른 표현)와 같으면 셉니다. 90%(소수점 버림)를 채워야 설명을 저장할 수 있고, 빠진 단어는 알려 주지 않고 개수만 돌려줍니다. 기준은 `REQUIRED_PERCENT`
- `app/quiz/`: 회차의 뜻(`rounds.py`, 0회차 = 기본 문제), 쪽지시험 문항 고르기·잊음 고르기(`picking.py`), AI 학생의 답과 이유(`speaker.py`), 쓸 LLM 함수 고르기(`llms.py`)
- `app/llm/`: ML이 만든 Claude 함수. 찾는 LLM(`find_evidence`)과 말하는 LLM(`speak_answer`)의 프롬프트와 호출. 키는 `ANTHROPIC_API_KEY`이고, 없으면 `app/quiz/llms.py`가 단어 맞추기와 고정 문장으로 대신합니다. 말하는 LLM이 실패하면 고정 문장을 쓰고, 찾는 LLM이 모든 문항에서 실패하면 503을 돌려줘 다시 시작하게 합니다. 모델은 서버 환경 변수 `LLM_MODEL`로 바꿀 수 있습니다(기본 `claude-haiku-5-5`)
- `app/speech.py`: 음성 인식. 녹음을 OpenAI(gpt-4o-transcribe)로 보내 글로 받습니다. 아이가 판서에 쓴 핵심 단어를 힌트로 넣고, 음성은 저장하지도 로그에 남기지도 않습니다. 2026-12-24 실험(`experiments/`)에서 가장 정확하고 빨랐습니다. 키는 `OPENAI_API_KEY`
- `app/stt.py`: 음성 인식 결과 보정. 시트 2의 '잘못 들릴 수 있는 말'을 핵심 단어로 바꿉니다. 낱말 전체(뒤에 조사만 붙은 것 포함)일 때만 바꾸고 조사도 받침에 맞게 고칩니다. 늘 쓰는 한 글자 말(뒤, 내, 커 …), 핵심 단어와 같은 말, 두 단어에 적힌 말은 쓰지 않고 시트를 넣을 때 경고로 알려 줍니다. 아이가 판서에 쓴 단어(요청의 `words`) 안에서만 바꿔서, 쓰지 않은 정답 낱말을 채워 넣지 않습니다
- `app/korean.py`: 고정 문장의 {단어} 자리 채우기와 조사(과/와, 은/는) 맞추기
- `app/clock.py`: 서버의 '오늘' (한국 날짜 + 날짜 건너뛰기)
- `app/config.py`: `.env` 읽기
- `app/db.py`: DB 연결과 세션
- `app/models/content.py`: 콘텐츠 테이블 (시트 1~6)
- `app/models/account.py`: 계정 테이블 (보호자, 동의 기록, 로그인, 연결 코드)
- `app/models/usage.py`: 사용 기록 테이블 (수업, 판서, 설명, 쪽지시험, 판정, LLM 호출)
- `app/models/enums.py`: 상태·종류 칸에 들어갈 수 있는 값
- `alembic/versions/`: 테이블 변경 기록
