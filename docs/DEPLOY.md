# 배포 안내 (Render + Neon)

백엔드 서버는 Render 무료 요금제에, DB는 Neon의 `production` 브랜치에 둡니다.
개발할 때 쓰는 `dev` 브랜치와 배포된 서버가 쓰는 `production` 브랜치는 데이터가 따로입니다.

| 무엇 | 어디 |
| --- | --- |
| 서버 설정 | 저장소 맨 위의 `render.yaml` |
| 서버 주소 | `https://mappin-api.onrender.com` (이름이 이미 쓰이고 있으면 Render가 뒤에 글자를 붙입니다) |
| DB | Neon 프로젝트 `mappin`의 `production` 브랜치 |

## 처음 한 번만 하는 일

### 1. Neon에서 production 주소 복사

1. Neon 콘솔에서 `mappin` 프로젝트를 열고 위쪽 **Connect** 버튼을 누릅니다.
2. Branch를 **production**으로 바꿉니다. Database는 `neondb`입니다.
3. **Connection pooling**은 끕니다. 서버가 켜질 때 표를 만드는 명령(alembic)이 풀링 없는 주소에서 더 안전합니다.
4. `postgresql://`로 시작하는 주소를 복사합니다. 비밀번호가 들어 있으니 채팅이나 코드에 붙여 넣지 않습니다.

### 2. Render에 서버 만들기

1. https://render.com 에서 **GitHub 계정으로 가입**하고, Render가 `kmeenaa/Mappin` 저장소를 읽을 수 있게 허락합니다.
2. 대시보드에서 **New → Blueprint**를 누르고 `kmeenaa/Mappin` 저장소를 고릅니다. Branch는 `main`입니다.
3. Render가 `render.yaml`을 읽어 `mappin-api` 서버를 보여 줍니다. `DATABASE_URL` 칸에 1단계에서 복사한 주소를 붙여 넣습니다.
4. **Deploy Blueprint**(또는 Apply)를 누릅니다. 첫 배포는 3~5분쯤 걸립니다.

서버가 켜질 때마다 `alembic upgrade head`가 먼저 돌아서, production DB에 표 18개와 쪽지시험 회차 설정이 자동으로 만들어집니다.

### 3. 잘 됐는지 확인

브라우저에서 아래 주소를 엽니다.

- `https://<서버 주소>/health` → `{"status":"ok"}`
- `https://<서버 주소>/health/db` → `{"status":"ok","db":"connected"}`
- `https://<서버 주소>/docs` → API 설명서 화면

실패하면 Render 대시보드의 `mappin-api` → **Logs**에서 빨간 줄을 찾습니다.

### 4. production DB에 시트 내용 넣기

표는 자동으로 만들어지지만 내용(차시, 문항 등)은 직접 넣어야 합니다. 내 컴퓨터의 PowerShell에서 `backend` 폴더로 이동한 뒤 실행합니다.

```powershell
$env:DATABASE_URL = Read-Host "production 주소를 붙여 넣으세요"
.venv\Scripts\python -m app.content_import "<내려받은 xlsx 경로>" --dry-run
.venv\Scripts\python -m app.content_import "<내려받은 xlsx 경로>"
Remove-Item Env:DATABASE_URL
```

- `Read-Host`로 넣으면 주소가 PowerShell 기록에 남지 않습니다.
- 이 창에서 `$env:DATABASE_URL`을 정해 두면 `.env`의 dev 주소보다 먼저 쓰입니다. 끝나면 마지막 줄로 꼭 지웁니다. 안 지우면 그 창에서 하는 작업이 계속 production에 들어갑니다.
- 시트를 고친 뒤에는 같은 명령을 다시 실행하면 됩니다. 여러 번 실행해도 중복되지 않습니다.

## 평소에 알아 둘 것

- **자동 배포**: `main`에 PR이 머지되면 Render가 몇 분 안에 새 코드로 다시 배포합니다.
- **잠자기**: 무료 서버는 15분 동안 요청이 없으면 잠들고, 다음 첫 요청 때 깨어나느라 1분쯤 걸립니다. 시연 전에는 `/health`를 미리 열어 깨워 둡니다.
- **무료 사용량**: 한 달에 750시간까지입니다. 서버 하나는 한 달 내내 켜져 있어도 넘지 않습니다.
- **파일 저장 안 됨**: 서버 안에 저장한 파일은 다시 켜질 때 사라집니다. 저장할 것은 모두 DB에 넣습니다.
- **프론트 주소 추가**: Vercel에 프론트를 올리면 Render의 `mappin-api` → **Environment**에서 `CORS_ORIGINS`를 `http://localhost:5173,https://<vercel 주소>`처럼 쉼표로 이어 고칩니다. 고치면 서버가 다시 켜집니다.
- **음성 인식 키**: 같은 **Environment**에 `OPENAI_API_KEY`를 넣어야 `POST /lessons/{id}/stt`가 동작합니다. 없으면 그 API만 503("글로 써 줄래?")을 돌려주고 나머지는 그대로 동작합니다.
- **AI 학생 키**: 같은 **Environment**에 `ANTHROPIC_API_KEY`를 넣으면 쪽지시험 채점과 AI 학생의 답에 Claude를 씁니다. 없으면 단어 맞추기와 고정 문장으로 대신하고, 서버 로그에 그 사실을 남깁니다.
- **표를 바꿀 때**: Alembic 마이그레이션 파일을 만들어 `main`에 머지하면, 다음 배포 때 서버가 켜지면서 production에도 반영됩니다.
