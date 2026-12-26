"""환경 변수(.env)에서 설정값을 읽어 오는 곳.

.env는 프로젝트 맨 위 폴더(README.md가 있는 곳)나 backend 폴더에 둡니다.
둘 다 있으면 backend/.env 값이 이깁니다.
"""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BACKEND_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(ROOT_DIR / ".env", BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Neon이 준 주소를 그대로 넣습니다. 예: postgresql://user:pw@host/neondb?sslmode=require
    database_url: str

    # 프론트엔드 주소(쉼표로 여러 개). 로컬 Vite 기본 주소를 기본값으로 둡니다.
    cors_origins: str = "http://localhost:5173"

    # 팀 전용 도구(/dev/..., 날짜 건너뛰기)를 켤지. 실제 학생이 쓰기 시작하면 false로 바꿉니다.
    enable_dev_tools: bool = True

    # 음성 인식(POST /lessons/{id}/stt). 키가 없으면 그 API만 503을 돌려주고 나머지는 그대로 동작합니다.
    openai_api_key: str | None = None
    openai_stt_model: str = "gpt-4o-transcribe"
    stt_timeout_seconds: float = 15

    # AI 학생(쪽지시험 채점의 근거 찾기, 답과 이유 말하기). 키가 없으면 단어 맞추기와 고정 문장으로 대신합니다.
    anthropic_api_key: str | None = None

    @property
    def sqlalchemy_url(self) -> str:
        """SQLAlchemy가 psycopg(3) 드라이버를 쓰도록 주소 앞부분만 바꿉니다."""
        url = self.database_url.strip()
        for prefix in ("postgresql+psycopg://", "postgresql://", "postgres://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        raise ValueError("DATABASE_URL은 postgresql:// 로 시작해야 합니다.")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
