"""
기출문제 자동 분류기
폴더에 PDF를 넣으면 자동으로 AI가 분류하고 DB에 저장
"""

import os
import time
import json
import sqlite3
import fitz  # PyMuPDF
from google import genai  # 새로운 SDK
from google.genai import types
from pathlib import Path
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler
from dotenv import load_dotenv

# 경로 설정
BASE_DIR = Path(__file__).parent.parent
DATA_DIR = BASE_DIR / "data"
WATCH_DIR = BASE_DIR / "기출문제"  # 이 폴더에 PDF를 넣으면 자동 분류
DB_PATH = DATA_DIR / "exams.db"
ENV_PATH = BASE_DIR / ".env"

# 환경변수 로드
load_dotenv(ENV_PATH)

# Gemini API 설정 (새 SDK)
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY')
client = None
if GEMINI_API_KEY:
    client = genai.Client(api_key=GEMINI_API_KEY)

# 감시 폴더 생성
WATCH_DIR.mkdir(exist_ok=True)
print(f"📁 감시 폴더: {WATCH_DIR}")


def get_db():
    """DB 연결"""
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def get_chapters():
    """모든 단원 목록 가져오기"""
    conn = get_db()
    chapters = conn.execute("""
        SELECT c.id, c.name, c.week, s.name as subject_name
        FROM chapters c
        JOIN subjects s ON c.subject_id = s.id
    """).fetchall()
    conn.close()
    return [dict(c) for c in chapters]


def extract_pdf_text(pdf_path):
    """PDF에서 텍스트 추출"""
    doc = fitz.open(pdf_path)
    text = ""
    for page in doc:
        text += page.get_text() + "\n"
    doc.close()
    return text


def classify_with_gemini(pdf_text, chapters):
    """Gemini AI로 문제 분류 및 해설 생성 (새 SDK 사용)"""
    if not client:
        print("⚠️ GEMINI_API_KEY가 설정되지 않았습니다.")
        return None
    
    # 단원 목록 생성
    chapter_list = "\n".join([
        f"- ID:{c['id']} | {c['subject_name']} | {c['week']}주차 | {c['name']}" 
        for c in chapters
    ])
    
    prompt = f"""다음 기출문제 PDF 내용을 분석해주세요.

# 단원 목록
{chapter_list}

# PDF 내용
{pdf_text[:15000]}

# 요청사항
각 문제를 다음 JSON 형식으로 추출해주세요:

```json
[
  {{
    "chapter_id": 단원ID(숫자),
    "question_number": 문제번호(숫자),
    "question_text": "문제 내용",
    "choices": ["가", "나", "다", "라", "마"],
    "answer": "정답",
    "explanation": "풀이 설명"
  }}
]
```

문제가 어느 단원에 해당하는지 단원 목록에서 가장 적합한 것을 찾아 chapter_id를 지정해주세요.
JSON만 출력하세요.
"""
    
    max_retries = 3
    for attempt in range(max_retries):
        try:
            # 새 SDK 방식으로 호출
            response = client.models.generate_content(
                model='gemini-2.0-flash',  # 최신 모델
                contents=prompt
            )
            
            # JSON 추출
            text = response.text
            if "```json" in text:
                text = text.split("```json")[1].split("```")[0]
            elif "```" in text:
                text = text.split("```")[1].split("```")[0]
            
            return json.loads(text.strip())
        except Exception as e:
            if "429" in str(e) or "quota" in str(e).lower() or "RESOURCE_EXHAUSTED" in str(e):
                wait_time = 60 * (attempt + 1)
                print(f"   ⏳ Rate limit! {wait_time}초 대기 후 재시도 ({attempt + 1}/{max_retries})...")
                time.sleep(wait_time)
            else:
                print(f"❌ Gemini API 오류: {e}")
                return None
    
    print("❌ 최대 재시도 횟수 초과")
    return None


def save_questions(questions, year, exam_type, source_file):
    """문제를 DB에 저장"""
    conn = get_db()
    cursor = conn.cursor()
    
    saved_count = 0
    for q in questions:
        try:
            cursor.execute('''
                INSERT INTO questions 
                (chapter_id, year, exam_type, question_number, question_text, 
                 choices, answer, explanation, source_file)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ''', (
                q.get('chapter_id'),
                year,
                exam_type,
                q.get('question_number', 0),
                q.get('question_text', ''),
                json.dumps(q.get('choices', []), ensure_ascii=False),
                q.get('answer', ''),
                q.get('explanation', ''),
                source_file
            ))
            saved_count += 1
        except Exception as e:
            print(f"⚠️ 문제 저장 실패: {e}")
    
    conn.commit()
    conn.close()
    
    return saved_count


def parse_filename(filename):
    """파일명에서 정보 추출
    예: "2024_1Q_세포.pdf" → year=2024, exam_type=1Q
    예: "발생학_2023_중간.pdf" → year=2023, exam_type=중간
    """
    import re
    
    # 연도 추출
    year_match = re.search(r'20\d{2}', filename)
    year = int(year_match.group()) if year_match else 2025
    
    # 시험 유형 추출
    exam_type = None
    if '1Q' in filename.upper(): exam_type = '1Q'
    elif '2Q' in filename.upper(): exam_type = '2Q'
    elif '3Q' in filename.upper(): exam_type = '3Q'
    elif '4Q' in filename.upper(): exam_type = '4Q'
    elif '중간' in filename: exam_type = '중간고사'
    elif '기말' in filename: exam_type = '기말고사'
    
    return year, exam_type


def process_pdf(pdf_path):
    """PDF 처리 메인 함수"""
    filename = Path(pdf_path).name
    print(f"\n📄 새 파일 감지: {filename}")
    
    # 1. 파일명에서 정보 추출
    year, exam_type = parse_filename(filename)
    print(f"   📅 연도: {year}, 시험: {exam_type or '미지정'}")
    
    # 2. PDF 텍스트 추출
    print("   📖 텍스트 추출 중...")
    pdf_text = extract_pdf_text(pdf_path)
    print(f"   ✅ {len(pdf_text)} 글자 추출")
    
    # 3. 단원 목록 가져오기
    chapters = get_chapters()
    
    # 4. AI로 분류
    print("   🤖 AI 분류 중...")
    questions = classify_with_gemini(pdf_text, chapters)
    
    if questions:
        print(f"   ✅ {len(questions)}개 문제 추출")
        
        # 5. DB에 저장
        saved = save_questions(questions, year, exam_type, filename)
        print(f"   💾 {saved}개 문제 저장 완료!")
        
        # 6. 처리 완료 폴더로 이동
        processed_dir = WATCH_DIR / "처리완료"
        processed_dir.mkdir(exist_ok=True)
        
        new_path = processed_dir / filename
        Path(pdf_path).rename(new_path)
        print(f"   📁 처리완료 폴더로 이동: {new_path}")
    else:
        print("   ⚠️ AI 분류 실패")


class PDFHandler(FileSystemEventHandler):
    """PDF 파일 감시 핸들러"""
    
    def on_created(self, event):
        if event.is_directory:
            return
        
        if event.src_path.lower().endswith('.pdf'):
            # 파일 쓰기 완료 대기
            time.sleep(1)
            process_pdf(event.src_path)


def main():
    print("=" * 50)
    print("🔍 기출문제 자동 분류기")
    print("=" * 50)
    print(f"📁 감시 폴더: {WATCH_DIR}")
    print(f"💾 데이터베이스: {DB_PATH}")
    print()
    print("📌 사용법:")
    print(f"   1. '{WATCH_DIR}' 폴더에 PDF 파일을 넣으세요")
    print("   2. 자동으로 AI가 분류하고 DB에 저장합니다")
    print("   3. 처리된 파일은 '처리완료' 폴더로 이동됩니다")
    print()
    print("Ctrl+C로 종료")
    print("=" * 50)
    
    # 이미 있는 PDF 처리 (하위 폴더 포함, 최신 연도부터)
    pdf_files = list(WATCH_DIR.rglob("*.pdf"))
    # 처리완료 폴더 제외
    pdf_files = [f for f in pdf_files if "처리완료" not in str(f)]
    # 파일명 기준 역순 정렬 (최신 연도부터)
    pdf_files.sort(key=lambda x: x.name, reverse=True)
    
    print(f"\n📋 처리할 파일: {len(pdf_files)}개")
    for i, pdf_file in enumerate(pdf_files):
        print(f"\n[{i+1}/{len(pdf_files)}] 처리 중...")
        process_pdf(str(pdf_file))
        
        # Rate limit 방지: 60초 대기
        if i < len(pdf_files) - 1:
            print("\n⏳ API 제한 방지를 위해 60초 대기...")
            for sec in range(60, 0, -10):
                print(f"   {sec}초 남음...", end="\r")
                time.sleep(10)
            print("   대기 완료!        ")
    
    # 폴더 감시 시작 (하위 폴더 포함)
    event_handler = PDFHandler()
    observer = Observer()
    observer.schedule(event_handler, str(WATCH_DIR), recursive=True)
    observer.start()
    
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        observer.stop()
        print("\n👋 종료됨")
    
    observer.join()


if __name__ == "__main__":
    main()
