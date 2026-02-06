"""
기출문제 배치 분류기 (Batch Classifier)
여러 PDF를 한 번에 AI에게 보내서 처리 속도를 극대화함
"""

import os
import time
import json
import sqlite3
import fitz  # PyMuPDF
from google import genai
from pathlib import Path
from dotenv import load_dotenv

# 경로 설정
BASE_DIR = Path(__file__).parent.parent
DATA_DIR = BASE_DIR / "data"
WATCH_DIR = BASE_DIR / "기출문제"
DB_PATH = DATA_DIR / "exams.db"
ENV_PATH = BASE_DIR / ".env"

load_dotenv(ENV_PATH)

GEMINI_API_KEY = os.getenv('GEMINI_API_KEY')
client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY else None

def get_db():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn

def get_chapters():
    conn = get_db()
    chapters = conn.execute("""
        SELECT c.id, c.name, c.week, s.name as subject_name
        FROM chapters c
        JOIN subjects s ON c.subject_id = s.id
    """).fetchall()
    conn.close()
    return [dict(c) for c in chapters]

def extract_pdf_data(pdf_path):
    """PDF에서 텍스트 추출 및 기본 정보 파싱"""
    name = Path(pdf_path).name
    year = 2024
    if "2023" in name: year = 2023
    elif "2022" in name: year = 2022
    elif "2021" in name: year = 2021
    
    exam_type = "기말고사"
    if "중간" in name: exam_type = "중간고사"
    elif "1Q" in name: exam_type = "1Q"
    elif "2Q" in name: exam_type = "2Q"
    elif "3Q" in name: exam_type = "3Q"
    elif "4Q" in name: exam_type = "4Q"

    doc = fitz.open(pdf_path)
    text = ""
    for page in doc:
        text += page.get_text() + "\n"
    doc.close()
    
    return {
        "filename": name,
        "year": year,
        "exam_type": exam_type,
        "text": text[:10000] # 파일당 최대 1만자만 추출 (컨텍스트 절약)
    }

def process_batch(batch_files, chapters):
    if not client: return
    
    chapter_list = "\n".join([f"- ID:{c['id']} | {c['subject_name']} | {c['week']}주차 | {c['name']}" for c in chapters])
    
    files_context = ""
    for i, f in enumerate(batch_files):
        files_context += f"\n--- FILE {i}: {f['filename']} ---\n{f['text']}\n"
    
    prompt = f"""당신은 의대 기출문제 데이터베이스 관리자입니다. 다음 PDF 텍스트들을 분석하여 각 문제들을 추출해주세요.

# 단원 목록
{chapter_list}

# 분석할 파일 내용
{files_context}

# 요청사항
각 파일을 분석하여 발견된 모든 문제를 다음 JSON 형식으로 응답하세요:
{{
  "results": [
    {{
      "source_file": "파일명(정확히)",
      "questions": [
        {{
          "chapter_id": 단원ID(숫자),
          "question_number": 문제번호(숫자),
          "question_text": "문제 내용",
          "choices": ["가", "나", "다", "라", "마"],
          "answer": "정답",
          "explanation": "풀이 설명"
        }}
      ]
    }}
  ]
}}

- 단원ID는 반드시 제공된 단원 목록의 ID를 사용하세요.
- 각 문제마다 가장 적합한 단원ID를 매칭하세요.
- JSON 외에 아무것도 출력하지 마세요.
"""

    max_retries = 3
    for attempt in range(max_retries):
        try:
            response = client.models.generate_content(
                model='gemini-2.0-flash',
                contents=prompt
            )
            text = response.text
            if "```json" in text: text = text.split("```json")[1].split("```")[0]
            elif "```" in text: text = text.split("```")[1].split("```")[0]
            return json.loads(text.strip())
        except Exception as e:
            if "429" in str(e) or "RESOURCE_EXHAUSTED" in str(e):
                wait_time = 60 * (attempt + 1)
                print(f"   ⏳ Rate limit! {wait_time}초 대기 후 재시도 ({attempt + 1}/{max_retries})...")
                time.sleep(wait_time)
            else:
                print(f"❌ 배치 처리 오류: {e}")
                return None
    return None

def save_to_db(results):
    conn = get_db()
    total_added = 0
    
    for file_res in results.get("results", []):
        filename = file_res.get("source_file")
        # 기본 정보 추측 (연도, 타입)
        year = 2024
        if "2023" in filename: year = 2023
        elif "2022" in filename: year = 2022
        
        exam_type = "기말고사"
        if "중간" in filename: exam_type = "중간고사"

        for q in file_res.get("questions", []):
            try:
                conn.execute("""
                    INSERT INTO questions (
                        chapter_id, year, exam_type, question_number, 
                        question_text, choices, answer, explanation, source_file
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    q.get('chapter_id'),
                    year,
                    exam_type,
                    q.get('question_number'),
                    q.get('question_text'),
                    json.dumps(q.get('choices', []), ensure_ascii=False),
                    q.get('answer'),
                    q.get('explanation'),
                    filename
                ))
                total_added += 1
            except Exception as e:
                print(f"❌ DB 저장 오류 ({filename}): {e}")
    
    conn.commit()
    conn.close()
    return total_added

def main():
    print("🚀 배치 분류기 시작...")
    chapters = get_chapters()
    
    pdf_files = list(WATCH_DIR.rglob("*.pdf"))
    print(f"📋 총 {len(pdf_files)}개 파일 발견")

    # 이미 처리된 파일인지 확인 (DB에 이미 문제 있는지)
    # 여기서는 간단히 모든 파일을 처리 대상으로 삼되, 5개씩 묶음
    
    all_extracted_data = []
    for pdf in pdf_files:
        print(f"📄 추출 중: {pdf.name}")
        all_extracted_data.append(extract_pdf_data(str(pdf)))

    batch_size = 4 # 안전하게 한 모델 호출당 4개 파일씩
    for i in range(0, len(all_extracted_data), batch_size):
        batch = all_extracted_data[i:i+batch_size]
        print(f"\n📦 배치 처리 중 ({i//batch_size + 1}/{(len(all_extracted_data)-1)//batch_size + 1})")
        
        result = process_batch(batch, chapters)
        if result:
            added = save_to_db(result)
            print(f"✅ {added}개 문제 저장 완료")
        
        # Rate limit 방지: 30초 대기 (배치이므로 넉넉히)
        if i + batch_size < len(all_extracted_data):
            print("⏳ 30초 대기 중...")
            time.sleep(30)

    print("\n✨ 모든 배치 처리 완료!")

if __name__ == "__main__":
    main()
