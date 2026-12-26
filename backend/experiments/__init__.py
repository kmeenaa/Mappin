"""ML 실험 코드 (모델 선택 실험 A~D). 서비스 코드(app/)는 고치지 않고 가져다 씁니다.

실험은 DB를 쓰지 않습니다. 서비스 설정이 DATABASE_URL을 요구하므로, 없으면 쓰지 않는 가짜 주소를 넣습니다.
API 키는 저장소 맨 위 .env(커밋 안 됨)에 적어 두면 여기서 읽습니다. 이미 환경 변수에 있으면 그 값을 씁니다.
"""

import os
from pathlib import Path

_KEYS = ("ANTHROPIC_API_KEY", "OPENAI_API_KEY", "LLM_BASE_URL", "LLM_MODEL", "LLM_EFFORT", "LLM_API_KEY")

for _env in (Path(__file__).resolve().parents[2] / ".env", Path(__file__).resolve().parents[1] / ".env"):
    if _env.exists():
        for _line in _env.read_text(encoding="utf-8").splitlines():
            _name, _, _value = _line.partition("=")
            if _name.strip() in _KEYS and _value.strip() and not os.environ.get(_name.strip()):
                os.environ[_name.strip()] = _value.strip().strip('"').strip("'")

os.environ.setdefault("DATABASE_URL", "postgresql://unused@localhost:1/unused")
