# Mappin ERD (초안, 2026-12-22)

PRD(2026-12-22)와 콘텐츠 시트 「Mappin 단원·문항 데이터 양식」(revision 10)을 기준으로 한 첫 초안입니다.
DB는 PostgreSQL(Neon)을 가정합니다. 팀 논의 후 바뀔 수 있습니다.

테이블은 두 묶음으로 나뉩니다.

- **콘텐츠 테이블**: 기획팀이 시트에 쓴 내용을 그대로 옮겨 담습니다. 아이가 서비스를 쓰는 동안에는 읽기만 합니다. ID는 시트의 ID(`C1`, `R1`, `Q1`, `M1`)를 그대로 씁니다.
- **사용 기록 테이블**: 아이가 수업하고 쪽지시험을 보면서 쌓이는 기록입니다. ID는 DB가 자동으로 붙이는 숫자입니다.

```mermaid
erDiagram
    %% ---------- 콘텐츠 (시트에서 불러옴) ----------
    lesson ||--o{ keyword : "핵심 단어"
    lesson ||--o{ relation : "정답 관계"
    lesson ||--o{ question : "문항"
    question ||--o{ question_relation : "필요한 관계"
    relation ||--o{ question_relation : ""
    question ||--o{ misconception : "흔한 오개념"

    %% ---------- 계정 ----------
    guardian ||--o{ student : "아이"
    guardian ||--o{ consent : "동의 기록"
    guardian ||--o{ login_session : "로그인한 기기"
    student |o--o{ login_session : "아이 기기"
    student ||--o| connect_code : "기기 연결 코드"

    %% ---------- 사용 기록 ----------
    student ||--o{ teaching_session : "수업함"
    teaching_session |o--o{ llm_call : "LLM 호출"
    lesson ||--o{ teaching_session : ""
    teaching_session ||--o{ board_snapshot : "판서 저장"
    teaching_session ||--o{ explanation : "설명"
    teaching_session ||--o{ quiz : "쪽지시험"
    quiz_round_config ||--o{ quiz : "회차 규칙"
    quiz_round_config ||--o{ forget_rule : "망각률"
    quiz ||--o{ judgement : "판정"
    question ||--o{ judgement : ""
    board_snapshot ||--o{ judgement : "판정에 쓴 판서"
    quiz ||--|{ quiz_item : "5문항"
    question ||--o{ quiz_item : ""
    misconception |o--o{ quiz_item : "잊었을 때 쓸 오답"
    quiz_item ||--|{ quiz_answer : "풀이(첫 풀이 + 다시 풀기)"
    judgement ||--o{ quiz_answer : "근거 판정"
    explanation |o--o{ quiz_answer : "다시 설명"
    quiz_item ||--o{ explanation : "다시 설명 대상"
    quiz_item ||--o{ hint_use : "힌트"
    llm_call |o--o{ judgement : "찾는 LLM 호출"
    llm_call |o--o{ quiz_answer : "말하는 LLM 호출"

    lesson {
        text id PK "C1"
        text unit_name "단원명"
        int lesson_no "차시 번호"
        text title "차시 제목 (팀용)"
        text today_question "오늘의 질문"
        text[] recall_questions "떠올리기 질문 1~3"
        text standard_code "성취기준 코드"
        text source_ref "참고한 자료와 쪽"
        text author "작성자"
        text memo
    }
    keyword {
        bigint id PK
        text lesson_id FK
        text word "핵심 단어 (표준)"
        text[] aliases "다른 표현"
        text[] sound_alikes "잘못 들릴 수 있는 말 (STT 보정)"
        text[] confusables "헷갈리는 말 (되묻기용, 시트에서 빠짐)"
        text memo
    }
    relation {
        text id PK "R1"
        text lesson_id FK
        text word_a "단어 A"
        text word_b "단어 B"
        text relation_text "관계"
        text reason_text "이유"
        text line_label_example "선 위의 말 예시"
    }
    question {
        text id PK "Q1"
        text lesson_id FK
        text prompt "지문"
        text answer "정답"
        text answer_reason "정답 이유"
        text qtype "객관식 | 단답형 | OX"
        text purpose "용도: quiz(쪽지 시험) | basic(기본 문제)"
        jsonb choices "선택지 1~4 (객관식만)"
        text hint_template "힌트 문장 ({단어} 포함 가능)"
        text hint_keyword "힌트가 짚을 단어"
        text concept_explanation "힌트 문장 2 = 개념 설명 (힌트 2단계)"
        boolean reason_needed "이유 필요: false면 관계만 말해도 맞음"
    }
    question_relation {
        text question_id PK, FK
        text relation_id PK, FK
    }
    misconception {
        text id PK "M1"
        text question_id FK
        text belief "아이들이 자주 하는 틀린 생각"
        text wrong_answer "AI 학생의 틀린 답"
        text wrong_reason "AI 학생이 말할 틀린 이유"
        text memo
    }
    fixed_line {
        bigint id PK
        text speaker "안내자 | AI 학생"
        text situation "상황"
        text step "단계 (1단계~3단계, -)"
        text text "문장 ({카드} 등 자리 포함)"
        text slot_desc "끼워 넣는 값"
        text prd_ref "PRD 절"
    }

    guardian {
        bigint id PK
        text name "보호자 이름"
        text email UK "소문자"
        text password_hash
        timestamptz created_at
    }
    consent {
        bigint id PK
        bigint guardian_id FK
        text item "terms | child_data | voice | research | friends_visibility"
        boolean agreed
        text version "보여 준 문서의 버전"
        timestamptz created_at
    }
    login_session {
        bigint id PK
        text token_hash UK
        bigint guardian_id FK
        bigint student_id FK "아이 기기면 그 아이, 보호자 기기면 비움"
        timestamptz guardian_until "아이 기기에서 보호자 기능을 쓸 수 있는 시각"
        timestamptz expires_at "30일 뒤"
        timestamptz created_at
    }
    connect_code {
        bigint student_id PK, FK
        text code UK "숫자 6자리"
        timestamptz expires_at "10분 뒤"
    }
    attempt_limit {
        text key PK "무엇을 넣어 봤는지 (이메일은 해시)"
        int tries
        timestamptz started_at
    }
    student {
        bigint id PK
        bigint guardian_id FK "시험용 학생은 비움"
        text nickname
        int grade "학년"
        text teacher "고른 선생님 모습"
        text pin_hash "아이 비밀번호 4자리의 해시"
        text pet_animal "가르치는 AI 학생의 동물"
        text pet_name "AI 학생의 이름"
        timestamptz welcomed_at "첫 안내를 본 시각"
        timestamptz practice_done_at "튜토리얼을 마치거나 건너뛴 시각"
        int day_offset "팀용 날짜 건너뛰기 (기본 0)"
        timestamptz created_at
    }
    teaching_session {
        bigint id PK
        bigint student_id FK
        text lesson_id FK "student+lesson 유일"
        text status "teaching | done"
        timestamptz started_at
        timestamptz finished_at "수업 끝난 시각 = 쪽지시험 기준일"
    }
    board_snapshot {
        bigint id PK
        bigint session_id FK
        int version "1, 2, 3 ..."
        jsonb data "카드, 상자, 선(선 위의 말), 카드 메모"
        timestamptz created_at
    }
    explanation {
        bigint id PK
        bigint session_id FK
        bigint quiz_item_id FK "다시 설명일 때만"
        text purpose "lesson | re_explain | followup"
        text input_type "text | voice"
        text raw_text "STT 원문 (음성일 때)"
        text corrected_text "단어 보정 후"
        text final_text "아이가 확인한 최종 문장"
        timestamptz created_at
    }
    quiz_round_config {
        int round_no PK "0 기본 문제, 1~3 쪽지시험"
        int day_after "1, 7, 30"
        int question_count "5"
    }
    forget_rule {
        int round_no PK "1~3"
        text missed_rounds PK "앞에서 건너뛴 회차, 예: 1,2 (다 봤으면 빈칸)"
        numeric rate "0.300 = 30%"
    }
    quiz {
        bigint id PK
        bigint session_id FK
        int round_no FK "session+round 유일"
        date due_date "볼 수 있는 날"
        text status "scheduled | in_progress | done | skipped"
        timestamptz started_at
        timestamptz finished_at
    }
    judgement {
        bigint id PK
        bigint quiz_id FK
        text question_id FK
        bigint board_snapshot_id FK
        text trigger "pre_judge | re_explain | followup"
        text state "correct | confused | unknown | wrong"
        jsonb evidence "LLM이 인용한 아이의 말"
        bool quote_verified "인용이 실제로 있는지 규칙 검사 결과"
        bigint finder_call_id FK
        timestamptz created_at
    }
    quiz_item {
        bigint id PK
        bigint quiz_id FK
        text question_id FK
        int position "1~5"
        bool is_forgotten "망각으로 뽑혔는지 (시험 만들 때 정함)"
        text misconception_id FK "잊었을 때 쓸 오답"
        bool is_followup "다 맞힌 뒤 되묻는 문항"
        text final_state "마지막 상태"
    }
    quiz_answer {
        bigint id PK
        bigint quiz_item_id FK
        int attempt_no "0 = 첫 풀이, 1~2 = 다시 풀기"
        bigint judgement_id FK
        bigint explanation_id FK "다시 풀기일 때 쓴 설명"
        text state "correct | confused | unknown | wrong | forgotten"
        text ai_answer "AI 학생의 답"
        text ai_reason "AI 학생이 말한 이유"
        bigint speaker_call_id FK
        bool used_fallback "고정 문장으로 대신했는지"
        text child_mark "예전 아이 채점 O | X (지금은 안 씀)"
        bool mark_correct "예전 아이 채점이 맞았는지 (지금은 안 씀)"
        timestamptz revealed_at "정답 공개 시각"
    }
    hint_use {
        bigint id PK
        bigint quiz_item_id FK
        int hint_no "1 판서 다시 보기, 2 개념 설명"
        text shown_text "실제로 보여 준 문장"
        timestamptz created_at
    }
    llm_call {
        bigint id PK
        bigint session_id FK "수업을 지우면 함께 지움"
        text role "finder | speaker"
        text model
        text prompt_version
        jsonb request
        jsonb response
        int latency_ms
        text status "ok | timeout | error"
        int retry_count
        timestamptz created_at
    }
```

## 테이블 설명

### 콘텐츠

`lesson`, `keyword`, `relation`, `question`, `misconception`, `fixed_line`은 시트 1~6과 한 줄씩 대응합니다. 시트의 칸 이름을 영어 컬럼으로 바꾼 것뿐이라, 시트를 CSV로 내려받아 그대로 불러오는 스크립트를 만들면 됩니다.

문항의 "필요한 관계" 칸에는 `R1, R2, R3`처럼 여러 개가 들어가므로 `question_relation`이라는 연결 테이블로 풀었습니다. 문항 하나가 관계 여러 개를 쓰고, 관계 하나가 여러 문항에 쓰이기 때문입니다.

"떠올리기 질문 1~3", "다른 표현", "잘못 들릴 수 있는 말"처럼 개수가 적고 따로 검색할 일이 없는 값은 별도 테이블로 나누지 않고 배열(`text[]`)로 넣었습니다. 객관식 선택지 1~4도 같은 이유로 `jsonb` 한 칸에 담습니다(예: `{"1": "벼 → 개구리 → 뱀", ...}`).

시트 7 "검증 사례"는 DB에 넣지 않고 테스트 코드에서 파일로 읽는 것을 권합니다. 서비스가 쓰는 데이터가 아니라 판정 로직을 시험하는 데이터이기 때문입니다.

### 계정

보호자 한 명이 아이 여러 명을 둡니다. 비밀번호, 아이 비밀번호, 로그인 토큰은 원본이 아니라 해시만 저장합니다. 아이의 실명, 생년월일, 학교는 묻지도 저장하지도 않습니다.

`consent`는 바꿀 때마다 한 줄씩 쌓고 고치지 않습니다. 항목마다 마지막 줄이 지금 상태입니다. 그래서 언제 어떤 문서에 동의했는지 모두 남습니다.

연결 코드로 들어온 아이 기기는 `login_session.student_id`에 그 아이가 적혀 있어서 그 아이만 볼 수 있습니다. `attempt_limit`은 비밀번호와 코드를 10분 안에 너무 많이 넣어 보는 것을 막습니다.

보호자를 지우면(탈퇴) 아이, 수업, 시험, 동의 기록, 로그인까지 함께 지워집니다. `llm_call`에는 아이의 말이 들어 있으므로 `session_id`를 두어 수업과 함께 지웁니다.

### 수업과 판서

`teaching_session`은 "학생 한 명이 차시 하나를 가르친 기록"입니다. PRD에서 1차시 = 1판서이므로 같은 학생·같은 차시 조합은 한 줄만 있게 막습니다. 수업이 끝난 시각(`finished_at`)이 쪽지시험 날짜(1일, 7일, 30일 뒤)를 계산하는 기준이 됩니다.

판서는 카드·상자·선이 자주 바뀌고 프론트(React Flow)가 이미 JSON으로 다루므로, 카드마다 행을 만들지 않고 `board_snapshot.data`에 JSON 통째로 저장합니다. 저장할 때마다 새 버전을 쌓아 두면 "판서와 말이 다르면 나중 것을 따른다"(PRD 4-1)를 판단할 때 시간 순서를 알 수 있고, 어떤 판서로 판정했는지도 남길 수 있습니다.

`explanation`은 아이의 설명을 통째로 저장합니다(PRD: 줄마다 쪼개지 않음). 음성이면 STT 원문, 단어 보정 후 문장, 아이가 확인한 최종 문장을 모두 남기고 음성 파일은 저장하지 않습니다. 수업 중 설명인지, 쪽지시험에서 틀린 문항을 다시 설명한 것인지는 `purpose`와 `quiz_item_id`로 구분합니다.

### 쪽지시험

흐름은 이렇습니다. 쪽지시험을 시작하면 그 차시의 문항 전체(10~15개)를 먼저 판정해서 `judgement`에 한 줄씩 쌓습니다. 그중 5문항을 골라 `quiz_item`을 만들고(가르친 문항 1개 이상 포함), 망각으로 틀리게 할 문항도 이때 정해서 `is_forgotten`과 `misconception_id`에 적어 둡니다. 이렇게 시험을 만들 때 정해 두어야 새로고침해도 결과가 바뀌지 않습니다.

`quiz_answer`는 AI 학생이 한 문항을 푼 한 번의 기록입니다. 첫 풀이가 `attempt_no = 0`, 아이가 다시 설명하고 다시 풀 때마다 1, 2가 됩니다(최대 2회). 한 줄에 AI의 답과 이유, 그 근거가 된 판정이 같이 들어갑니다. `child_mark`와 `mark_correct`는 아이가 기본 문제를 채점하던 때의 기록이라 지금은 비워 둡니다. 문항의 최종 상태는 편의상 `quiz_item.final_state`에도 복사해 둡니다.

`judgement.state`에는 "잊음"이 없고 `quiz_answer.state`에만 있습니다. 잊음은 LLM 판정 결과가 아니라 망각 규칙이 정하는 것이기 때문입니다.

회차별 규칙(며칠 뒤, 몇 문항)은 코드에 박지 않고 `quiz_round_config`에 둡니다. 0회차는 수업 날 바로 푸는 기본 문제 3개이고, 1~3회차는 1일·7일·30일 뒤 쪽지시험입니다. 둘 다 시스템이 채점한 채로 나갑니다. 두 시험 모두 `quiz` 테이블에 담고 `round_no`로 구분합니다. 수업을 끝낼 때 0~3회차를 한꺼번에 만들어 두므로, 앞 회차를 건너뛰어도 다음 회차는 그대로 남습니다. 힌트는 다시 설명할 문항과 되묻기 문항에서 보며, 1단계 판서 다시 보기(`hint_template`) 다음에 2단계 개념 설명(`concept_explanation`)이 열립니다. 판정 근거와 정답 이유는 다시 설명이 끝난 뒤에 공개합니다.

망각률(PRD 3-7)은 `forget_rule`에서 '몇 회차인지 + 앞에서 건너뛴 회차'로 찾습니다. 예를 들어 30일째 시험인데 1일째를 건너뛰었으면 `(3, "1")` 줄의 40%를 씁니다. 줄이 없으면 잊지 않습니다. 틀릴 개수는 망각률 × 문항 수인데, 1.5개처럼 나누어떨어지지 않으면 1개와 2개를 절반씩 고릅니다. 이미 아는 것이 부족해 틀리는 문항(모름·틀림)을 먼저 세고, 모자란 만큼만 맞힌 문항 중 흔한 오개념이 있는 것을 일부러 틀리게 합니다. 30일째(3회차)에는 전에 틀렸던 문제를 다시 낼 수 있습니다.

놓친 쪽지시험은 건너뛰거나(`status = skipped`) 날짜를 옮길 수 있습니다(다음 회차 전까지). 안 본 채로 다음 회차를 시작하면 앞 회차는 건너뛴 것으로 바뀝니다. 시작만 하고 끝내지 않은 회차는 본 것으로 칩니다. 다 맞힌 날 AI 학생이 되묻는 문항은 전에 틀렸던 내용과 관련된 문항을 먼저 고르고, 아이의 답은 판정하지 않고 기록만 합니다.

### LLM 호출 기록

찾는 LLM(인용 찾기)과 말하는 LLM(AI 학생 대사) 호출을 모두 `llm_call`에 남깁니다. 모델 이름, 프롬프트 버전, 입력·출력, 걸린 시간, 실패 여부가 들어가서 ML 담당이 PRD 8장 평가를 할 때 그대로 쓸 수 있습니다. 시간 초과로 고정 문장을 대신 썼으면 `quiz_answer.used_fallback`이 참이 됩니다.

### 날짜 건너뛰기

팀 시연용 날짜 건너뛰기는 `student.day_offset`으로 처리합니다. 서버의 "오늘" 함수가 실제 날짜에 이 값을 더해서 돌려주므로, 시연 계정만 하루 뒤로 보내 1일차 쪽지시험을 바로 볼 수 있습니다.

## 이번 주에는 넣지 않은 것

친구, 꽃밭·나무, 주간 계획(하루 최대 시험 수, 옮길 수 있는 범위 계산), 질문받기(Q1)는 테이블을 만들지 않았습니다.

## 팀과 정해야 ERD가 바뀌는 것

1. **보호자 확인 방법**: 로그인은 이메일과 비밀번호로 만들었습니다. 보호자가 맞는지 확인하는 방법(문자 등)은 아직 정하지 않아 저장하는 칸이 없습니다.
2. **문항 유형**: 한 가지로 통일되면 `qtype`과 `choices`를 정리할 수 있습니다.
3. **고정 문장을 찾는 키**: 시트 6에는 백엔드가 문장을 찾을 고유 코드 칸이 없습니다. 지금은 `상황 + 단계`로 찾지만, 기획팀에 `코드` 칸(예: `board_stuck_1`)을 하나 추가해 달라고 요청하는 것이 안전합니다.
4. **관계의 단어 A·B**: 지금은 글자 그대로 저장합니다. `keyword`를 가리키게(외래 키) 만들 수도 있지만, 시트에서 단어 철자가 조금만 달라도 불러오기가 실패하므로 이번 주에는 글자로 두고 불러올 때 검사만 합니다.
