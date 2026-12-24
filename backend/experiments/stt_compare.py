"""음성 인식 서비스 비교 실험 (공통 시험지: 팀원 녹음).

녹음 폴더는 '사람/사례ID.m4a' 모양입니다 (예: 민아/V10.m4a). 정답 글은 시트 7 '아이의 설명'에서,
핵심 단어는 그 문항 차시의 시트 2에서 가져옵니다. 서비스마다 핵심 단어 힌트 없음/있음을 모두 잽니다.

실행 (backend 폴더에서, 실험용 환경으로):
  C:\\Users\\kkkal\\.venvs\\mappin-stt\\Scripts\\python.exe experiments/stt_compare.py <녹음 폴더> <시트.xlsx> --out <결과 폴더>
  --only openai,clova  서비스 고르기 (whisper, openai, clova, google)
  --limit 2            사람마다 앞의 파일 몇 개만 (시험용)
  --browser a.json …   브라우저 테스트 페이지(experiments/stt_browser.html) 결과 불러오기만 합니다

키는 backend/.env 또는 저장소 맨 위 .env의 OPENAI_API_KEY, CLOVA_SPEECH_INVOKE_URL, CLOVA_SPEECH_SECRET, GOOGLE_SPEECH_API_KEY를 씁니다.
결과(받아 적은 글)는 --out 폴더의 results.jsonl에 쌓이고, 이미 한 것은 건너뜁니다. 깃허브에 올리지 않습니다.

주의: AI Hub 데이터는 이 스크립트로 돌리지 않습니다 (해외 서비스로 보내면 국외 반출).
"""

import argparse
import base64
import json
import os
import re
import statistics
import sys
import time
from collections import Counter
from pathlib import Path

import av
import numpy as np
import openpyxl
import requests

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from app.stt import KeywordForms, correct  # noqa: E402

KEYS = ("OPENAI_API_KEY", "OPENAI_STT_MODEL", "CLOVA_SPEECH_INVOKE_URL", "CLOVA_SPEECH_SECRET", "GOOGLE_SPEECH_API_KEY")


def load_env() -> None:
    """backend/.env와 저장소 맨 위 .env에서 이 실험에 필요한 키만 읽습니다. 값은 출력하지 않습니다."""
    for env in (BACKEND / ".env", BACKEND.parent / ".env"):
        if not env.exists():
            continue
        for line in env.read_text(encoding="utf-8-sig").splitlines():
            name, sep, value = line.partition("=")
            name = name.strip()
            if sep and name in KEYS and not os.environ.get(name):
                os.environ[name] = value.strip().strip('"').strip("'")


# ── 정답지 ────────────────────────────────────────────


def _rows(ws):
    it = ws.iter_rows(values_only=True)
    head = [str(h).strip() if h else "" for h in next(it)]
    for row in it:
        yield dict(zip(head, row))


def _split(value) -> tuple[str, ...]:
    return tuple(p.strip() for p in str(value or "").split(",") if p.strip())


def load_answer_key(xlsx: str):
    wb = openpyxl.load_workbook(xlsx, read_only=True, data_only=True)
    lesson_of_question = {r["문항ID"]: r["차시ID"] for r in _rows(wb["4 문항"]) if r.get("문항ID")}
    keywords: dict[str, list[KeywordForms]] = {}
    for r in _rows(wb["2 핵심 단어"]):
        if r.get("차시ID") and r.get("핵심 단어 (표준)"):
            keywords.setdefault(r["차시ID"], []).append(KeywordForms(
                str(r["핵심 단어 (표준)"]).strip(),
                _split(r.get("다른 표현 (쉼표로 구분)")),
                _split(r.get("잘못 들릴 수 있는 말 (음성 보정용)")),
            ))
    cases = {}
    for r in _rows(wb["7 검증 사례"]):
        if r.get("사례ID") and r.get("아이의 설명"):
            text = re.sub(r"^\([^)]*\)\s*", "", str(r["아이의 설명"]).strip())  # "(V13의 설명 뒤에 …)" 빼기
            lesson = lesson_of_question.get(r["문항ID"])
            cases[str(r["사례ID"]).strip()] = {"text": text, "lesson": lesson, "keywords": keywords.get(lesson, [])}
    return cases


# ── 채점 ──────────────────────────────────────────────


def _form_pattern(form: str) -> str:
    chars = re.sub(r"\s+", "", form)
    return r"\s*".join(re.escape(c) for c in chars)


def keyword_counts(text: str, keywords: list[KeywordForms]) -> Counter:
    """글에 나온 핵심 단어(다른 표현 포함)를 표준 단어로 셉니다. 낱말 앞부분에서만 찾습니다."""
    forms = {}
    for k in keywords:
        for f in (k.word, *k.aliases):
            forms.setdefault(re.sub(r"\s+", "", f), k.word)
    if not forms:
        return Counter()
    alternation = "|".join(_form_pattern(f) for f in sorted(forms, key=len, reverse=True))
    regex = re.compile(r"(?<![가-힣])(" + alternation + ")")
    return Counter(forms[re.sub(r"\s+", "", m.group(1))] for m in regex.finditer(text))


def _plain(text: str) -> str:
    return re.sub(r"[^0-9A-Za-z가-힣]", "", text)


def cer(ref: str, hyp: str) -> float:
    """글자 오류율 (띄어쓰기·문장부호 빼고)."""
    a, b = _plain(ref), _plain(hyp)
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1] / max(len(a), 1)


def score(ref: str, hyp: str, keywords) -> dict:
    want, got = keyword_counts(ref, keywords), keyword_counts(hyp, keywords)
    hit = sum(min(n, got[w]) for w, n in want.items())
    return {
        "kw_total": sum(want.values()),
        "kw_hit": hit,
        "kw_extra": sum(max(0, n - want[w]) for w, n in got.items()),
        "cer": round(cer(ref, hyp), 4),
    }


# ── 서비스 ────────────────────────────────────────────


def load_pcm16k(path: Path) -> np.ndarray:
    with av.open(str(path)) as c:
        r = av.AudioResampler(format="s16", layout="mono", rate=16000)
        chunks = [f.to_ndarray() for frame in c.decode(audio=0) for f in r.resample(frame)]
        chunks += [f.to_ndarray() for f in r.resample(None)]
    return np.concatenate(chunks, axis=1).flatten()


class Whisper:
    name = "whisper"

    def __init__(self):
        from faster_whisper import WhisperModel
        self.model = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8")

    def __call__(self, path: Path, hints: list[str]) -> str:
        audio = load_pcm16k(path).astype(np.float32) / 32768.0
        segs, _ = self.model.transcribe(audio, language="ko", initial_prompt=", ".join(hints) or None,
                                        beam_size=5, vad_filter=True, condition_on_previous_text=False)
        return " ".join(s.text.strip() for s in segs)


class OpenAI:
    name = "openai"

    def __init__(self):
        from openai import OpenAI as Client
        self.client = Client(api_key=os.environ["OPENAI_API_KEY"], max_retries=0, timeout=30)
        self.model = os.environ.get("OPENAI_STT_MODEL") or "gpt-4o-transcribe"

    def __call__(self, path: Path, hints: list[str]) -> str:
        extra = {"prompt": ", ".join(hints)} if hints else {}
        with open(path, "rb") as f:
            res = self.client.audio.transcriptions.create(model=self.model, file=f, language="ko", **extra)
        return res.text


class Clova:
    name = "clova"

    def __init__(self):
        self.url = os.environ["CLOVA_SPEECH_INVOKE_URL"].rstrip("/") + "/recognizer/upload"
        self.secret = os.environ["CLOVA_SPEECH_SECRET"]

    def __call__(self, path: Path, hints: list[str]) -> str:
        params = {"language": "ko-KR", "completion": "sync", "fullText": True, "wordAlignment": False}
        if hints:
            params["boostings"] = [{"words": ",".join(hints)}]
        with open(path, "rb") as f:
            res = requests.post(self.url, headers={"X-CLOVASPEECH-API-KEY": self.secret}, timeout=30,
                                files={"media": f, "params": (None, json.dumps(params), "application/json")})
        res.raise_for_status()
        body = res.json()
        if body.get("result") not in (None, "COMPLETED"):
            raise RuntimeError(f"{body.get('result')}: {body.get('message')}")
        return body.get("text", "")


class Google:
    name = "google"

    def __init__(self):
        self.key = os.environ["GOOGLE_SPEECH_API_KEY"]

    def __call__(self, path: Path, hints: list[str]) -> str:
        config = {"encoding": "LINEAR16", "sampleRateHertz": 16000, "languageCode": "ko-KR"}
        if hints:
            config["speechContexts"] = [{"phrases": hints, "boost": 15}]
        audio = base64.b64encode(load_pcm16k(path).astype("<i2").tobytes()).decode()
        res = requests.post("https://speech.googleapis.com/v1p1beta1/speech:recognize", params={"key": self.key},
                            json={"config": config, "audio": {"content": audio}}, timeout=30)
        if res.status_code != 200:
            raise RuntimeError(f"{res.status_code}: {res.json().get('error', {}).get('message', '')[:200]}")
        return " ".join(r["alternatives"][0]["transcript"] for r in res.json().get("results", []))


SERVICES = {"whisper": Whisper, "openai": OpenAI, "clova": Clova, "google": Google}


# ── 실행 ──────────────────────────────────────────────


def summarize(rows: list[dict]) -> list[dict]:
    groups: dict[tuple, list[dict]] = {}
    for r in rows:
        groups.setdefault((r["service"], r["hint"]), []).append(r)
    out = []
    for (service, hint), rs in sorted(groups.items()):
        ok = [r for r in rs if r["error"] is None]
        times = sorted(r["seconds"] for r in ok if r["seconds"] is not None)
        total = sum(r["raw"]["kw_total"] for r in rs)  # 실패도 놓친 것으로 셈
        out.append({
            "service": service, "hint": hint, "files": len(rs), "failed": len(rs) - len(ok),
            "kw_acc_raw": round(sum(r["raw"]["kw_hit"] for r in ok) / total, 4) if total else None,
            "kw_acc_corrected": round(sum(r["corrected"]["kw_hit"] for r in ok) / total, 4) if total else None,
            "kw_extra_raw": sum(r["raw"]["kw_extra"] for r in ok),
            "kw_extra_corrected": sum(r["corrected"]["kw_extra"] for r in ok),
            "cer_raw": round(statistics.mean(r["raw"]["cer"] for r in ok), 4) if ok else None,
            "cer_corrected": round(statistics.mean(r["corrected"]["cer"] for r in ok), 4) if ok else None,
            "sec_median": round(statistics.median(times), 2) if times else None,
            "sec_p90": round(times[min(len(times) - 1, int(len(times) * 0.9))], 2) if times else None,
        })
    return out


def print_table(summary: list[dict]) -> None:
    pct = lambda v: "-" if v is None else f"{v * 100:.1f}%"  # noqa: E731
    print("| 서비스 | 힌트 | 파일 | 실패 | 핵심 단어 정확도 (보정 전 → 후) | 엉뚱한 핵심 단어 (전 → 후) "
          "| 글자 오류율 (전 → 후) | 응답 시간 중간 / 느린 10% |")
    print("| --- | --- | --- | --- | --- | --- | --- | --- |")
    for s in summary:
        print(f"| {s['service']} | {'있음' if s['hint'] else '없음'} | {s['files']} | {s['failed']} "
              f"| {pct(s['kw_acc_raw'])} → {pct(s['kw_acc_corrected'])} "
              f"| {s['kw_extra_raw']} → {s['kw_extra_corrected']} "
              f"| {pct(s['cer_raw'])} → {pct(s['cer_corrected'])} | {s['sec_median']} / {s['sec_p90']}초 |")


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser()
    p.add_argument("audio_dir")
    p.add_argument("xlsx")
    p.add_argument("--out", required=True)
    p.add_argument("--only", default=None, help="기본: 네 서비스 모두 (--browser만 주면 불러오기만)")
    p.add_argument("--limit", type=int, default=0)
    p.add_argument("--browser", nargs="*", default=[], help="브라우저 테스트 페이지에서 내려받은 browser_이름.json")
    args = p.parse_args()

    load_env()
    print("키:", {k: bool(os.environ.get(k)) for k in KEYS if k != "OPENAI_STT_MODEL"})
    cases = load_answer_key(args.xlsx)
    files = []
    for person in sorted(Path(args.audio_dir).iterdir()):
        if person.is_dir():
            found = sorted(f for f in person.iterdir() if f.suffix.lower() in (".m4a", ".wav", ".mp3"))
            files += found[: args.limit] if args.limit else found
    missing = {f.stem for f in files if f.stem not in cases}
    if missing:
        print("정답이 없는 파일:", sorted(missing))
    files = [f for f in files if f.stem in cases]

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    log = out / "results.jsonl"
    done = set()
    if log.exists():
        for line in log.read_text(encoding="utf-8").splitlines():
            r = json.loads(line)
            if r["error"] is None:
                done.add((r["service"], r["hint"], r["person"], r["case"]))

    def record(service, hint, person, case_id, text, seconds, error):
        case = cases[case_id]
        fixed = correct(text, case["keywords"])[0]
        row = {"service": service, "hint": hint, "person": person, "case": case_id,
               "seconds": seconds, "error": error, "text": text, "corrected_text": fixed,
               "raw": score(case["text"], text, case["keywords"]),
               "corrected": score(case["text"], fixed, case["keywords"])}
        with log.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")
        print(f"[{service} {'힌트' if hint else '없음'}] {person}/{case_id} {seconds}s {error or text}", flush=True)

    for path in args.browser:  # 브라우저 방식은 사람이 직접 읽어 모은 결과를 불러옵니다
        for r in json.loads(Path(path).read_text(encoding="utf-8")):
            if r["case"] in cases and ("browser", False, r["person"], r["case"]) not in done:
                record("browser", False, r["person"], r["case"], r.get("text") or "", r.get("seconds"),
                       None if r.get("text") else "빈 결과")
    if args.only is None:
        args.only = "" if args.browser else "whisper,openai,clova,google"

    for name in filter(None, args.only.split(",")):
        try:
            service = SERVICES[name.strip()]()
        except Exception as e:  # 키가 없거나 설치가 안 됨
            print(f"[{name}] 건너뜀: {type(e).__name__} {e}")
            continue
        for hint in (False, True):
            for f in files:
                key = (service.name, hint, f.parent.name, f.stem)
                if key in done:
                    continue
                case = cases[f.stem]
                hints = [k.word for k in case["keywords"]] if hint else []
                t = time.perf_counter()
                try:
                    text, error = service(f, hints), None
                except Exception as e:
                    text, error = "", f"{type(e).__name__}: {str(e)[:300]}"
                record(service.name, hint, f.parent.name, f.stem, text, round(time.perf_counter() - t, 2), error)

    if not log.exists():
        print("결과가 없습니다.")
        return 1
    rows = [json.loads(line) for line in log.read_text(encoding="utf-8").splitlines()]
    latest = {}
    for r in rows:  # 같은 파일을 다시 돌렸으면 마지막 결과만
        latest[(r["service"], r["hint"], r["person"], r["case"])] = r
    summary = summarize(list(latest.values()))
    (out / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print()
    print_table(summary)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
