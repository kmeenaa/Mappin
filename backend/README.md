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

## 테이블을 바꿀 때

1. `app/models/`의 모델 코드를 고칩니다.
2. 변경 파일을 자동으로 만듭니다: `.venv\Scripts\alembic revision --autogenerate -m "무엇을 바꿨는지"`
3. `alembic/versions/`에 생긴 파일을 열어 의도대로인지 확인합니다.
4. `.venv\Scripts\alembic upgrade head`로 dev DB에 적용합니다.

Neon 콘솔에서 테이블을 직접 고치지 않습니다. 코드와 DB가 어긋나면 `alembic check`가 알려 줍니다.

## 폴더 구성

- `app/main.py`: 서버 시작점, API 경로
- `app/config.py`: `.env` 읽기
- `app/db.py`: DB 연결과 세션
- `app/models/content.py`: 콘텐츠 테이블 (시트 1~6)
- `app/models/usage.py`: 사용 기록 테이블 (수업, 판서, 설명, 쪽지시험, 판정, LLM 호출)
- `app/models/enums.py`: 상태·종류 칸에 들어갈 수 있는 값
- `alembic/versions/`: 테이블 변경 기록
