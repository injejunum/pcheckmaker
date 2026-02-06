"""
피첵 메이커 - FastAPI 서버
기출문제 아카이브 시스템 백엔드
"""

from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
import sqlite3
import json
import os
from pathlib import Path

# 경로 설정
BASE_DIR = Path(__file__).parent.parent
DATA_DIR = BASE_DIR / "data"
UPLOADS_DIR = DATA_DIR / "uploads"
DB_PATH = DATA_DIR / "exams.db"

# 디렉토리 생성
DATA_DIR.mkdir(exist_ok=True)
UPLOADS_DIR.mkdir(exist_ok=True)

app = FastAPI(title="피첵 메이커 API", version="1.0.0")

# CORS 설정 (프론트엔드 연동용)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 정적 파일 서빙 (기존 프론트엔드)
app.mount("/css", StaticFiles(directory=str(BASE_DIR / "css")), name="css")
app.mount("/js", StaticFiles(directory=str(BASE_DIR / "js")), name="js")
app.mount("/fonts", StaticFiles(directory=str(BASE_DIR / "fonts")), name="fonts")


def get_db():
    """SQLite 연결"""
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """데이터베이스 초기화"""
    conn = get_db()
    cursor = conn.cursor()
    
    # 과목 테이블
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS subjects (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            professor TEXT
        )
    ''')
    
    # 단원 테이블
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS chapters (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            subject_id INTEGER,
            week INTEGER,
            name TEXT NOT NULL,
            FOREIGN KEY (subject_id) REFERENCES subjects(id)
        )
    ''')
    
    # 기출문제 테이블
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS questions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            chapter_id INTEGER,
            year INTEGER,
            exam_type TEXT,
            question_number INTEGER,
            question_text TEXT,
            choices TEXT,
            answer TEXT,
            explanation TEXT,
            source_file TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (chapter_id) REFERENCES chapters(id)
        )
    ''')
    
    # 인덱스 생성
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_questions_chapter ON questions(chapter_id)')
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_questions_year ON questions(year)')
    
    conn.commit()
    conn.close()
    print("✅ 데이터베이스 초기화 완료")


# 앱 시작 시 DB 초기화
@app.on_event("startup")
async def startup():
    init_db()


# ===== API 엔드포인트 =====

@app.get("/")
async def root():
    """메인 페이지 (index.html)"""
    return FileResponse(str(BASE_DIR / "index.html"))


@app.get("/api/health")
async def health_check():
    """서버 상태 확인"""
    return {"status": "ok", "message": "피첵 메이커 서버 정상 작동 중"}


# ===== 과목 API =====

@app.get("/api/subjects")
async def get_subjects():
    """과목 목록 조회"""
    conn = get_db()
    subjects = conn.execute("SELECT * FROM subjects").fetchall()
    conn.close()
    return {"subjects": [dict(s) for s in subjects]}


@app.post("/api/subjects")
async def create_subject(name: str = Form(...), professor: str = Form(None)):
    """과목 추가"""
    conn = get_db()
    try:
        cursor = conn.execute(
            "INSERT INTO subjects (name, professor) VALUES (?, ?)",
            (name, professor)
        )
        conn.commit()
        subject_id = cursor.lastrowid
    except sqlite3.IntegrityError:
        conn.close()
        raise HTTPException(status_code=400, detail="이미 존재하는 과목입니다")
    conn.close()
    return {"id": subject_id, "name": name}


# ===== 단원 API =====

@app.get("/api/chapters")
async def get_chapters(subject_id: int = None):
    """단원 목록 조회"""
    conn = get_db()
    if subject_id:
        chapters = conn.execute(
            "SELECT * FROM chapters WHERE subject_id = ? ORDER BY week",
            (subject_id,)
        ).fetchall()
    else:
        chapters = conn.execute("SELECT * FROM chapters ORDER BY subject_id, week").fetchall()
    conn.close()
    return {"chapters": [dict(c) for c in chapters]}


@app.post("/api/chapters")
async def create_chapter(
    subject_id: int = Form(...),
    week: int = Form(...),
    name: str = Form(...)
):
    """단원 추가"""
    conn = get_db()
    cursor = conn.execute(
        "INSERT INTO chapters (subject_id, week, name) VALUES (?, ?, ?)",
        (subject_id, week, name)
    )
    conn.commit()
    chapter_id = cursor.lastrowid
    conn.close()
    return {"id": chapter_id, "week": week, "name": name}


# ===== 기출문제 API =====

@app.get("/api/questions")
async def get_questions(
    chapter_id: int = None,
    year: int = None,
    subject_id: int = None
):
    """기출문제 조회"""
    conn = get_db()
    
    query = """
        SELECT q.*, c.name as chapter_name, c.week, s.name as subject_name
        FROM questions q
        LEFT JOIN chapters c ON q.chapter_id = c.id
        LEFT JOIN subjects s ON c.subject_id = s.id
        WHERE 1=1
    """
    params = []
    
    if chapter_id:
        query += " AND q.chapter_id = ?"
        params.append(chapter_id)
    if year:
        query += " AND q.year = ?"
        params.append(year)
    if subject_id:
        query += " AND c.subject_id = ?"
        params.append(subject_id)
    
    query += " ORDER BY q.year DESC, q.question_number"
    
    questions = conn.execute(query, params).fetchall()
    conn.close()
    
    result = []
    for q in questions:
        item = dict(q)
        # choices는 JSON으로 저장되어 있음
        if item.get('choices'):
            try:
                item['choices'] = json.loads(item['choices'])
            except:
                pass
        result.append(item)
    
    return {"questions": result, "count": len(result)}


@app.post("/api/questions")
async def create_question(
    chapter_id: int = Form(...),
    year: int = Form(...),
    exam_type: str = Form(None),
    question_number: int = Form(...),
    question_text: str = Form(...),
    choices: str = Form(None),
    answer: str = Form(...),
    explanation: str = Form(None),
    source_file: str = Form(None)
):
    """기출문제 추가"""
    conn = get_db()
    cursor = conn.execute('''
        INSERT INTO questions 
        (chapter_id, year, exam_type, question_number, question_text, choices, answer, explanation, source_file)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (chapter_id, year, exam_type, question_number, question_text, choices, answer, explanation, source_file))
    conn.commit()
    question_id = cursor.lastrowid
    conn.close()
    return {"id": question_id}


@app.post("/api/generate-explanation")
async def generate_explanation(request: dict):
    """AI로 문제 풀이 생성 (Ollama 로컬 AI 사용)"""
    import httpx
    
    question_id = request.get("question_id")
    if not question_id:
        return {"success": False, "error": "question_id 필요"}
    
    # 문제 정보 조회
    conn = get_db()
    q = conn.execute(
        "SELECT question_text, choices, answer FROM questions WHERE id = ?",
        (question_id,)
    ).fetchone()
    
    if not q:
        conn.close()
        return {"success": False, "error": "문제를 찾을 수 없음"}
    
    question_text = q['question_text']
    choices = q['choices'] or '[]'
    answer = q['answer'] or ''
    
    # Ollama 로컬 AI로 풀이 생성
    try:
        prompt = f"""다음 의학 기출문제에 대한 풀이를 작성해주세요.
간결하고 핵심만 설명해주세요. (2-3문장, 한국어로)

문제: {question_text}
선지: {choices}
정답: {answer}

풀이:"""
        
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                "http://localhost:11434/api/generate",
                json={
                    "model": "llama3.2",
                    "prompt": prompt,
                    "stream": False
                }
            )
            result = response.json()
            explanation = result.get("response", "").strip()
        
        if not explanation:
            conn.close()
            return {"success": False, "error": "풀이 생성 실패"}
        
        # DB 업데이트
        conn.execute(
            "UPDATE questions SET explanation = ? WHERE id = ?",
            (explanation, question_id)
        )
        conn.commit()
        conn.close()
        
        return {"success": True, "explanation": explanation}
        
    except Exception as e:
        conn.close()
        return {"success": False, "error": str(e)}


# ===== 파일 업로드 API =====

@app.post("/api/upload/exam")
async def upload_exam(
    file: UploadFile = File(...),
    subject: str = Form(...),
    year: int = Form(...)
):
    """기출문제 PDF 업로드"""
    # 파일 저장
    file_path = UPLOADS_DIR / f"{year}_{subject}_{file.filename}"
    with open(file_path, "wb") as f:
        content = await file.read()
        f.write(content)
    
    return {
        "success": True,
        "filename": file.filename,
        "path": str(file_path),
        "message": "파일 업로드 완료. AI 분석은 별도로 실행해주세요."
    }


# ===== PDF 이미지 추출 API =====

@app.post("/api/extract-images")
async def extract_images_from_pdf(file: UploadFile = File(...)):
    """
    PDF에서 내장된 이미지만 추출 (슬라이드 전체 X, 그림/도표만 O)
    Returns: 이미지 목록 (base64)
    """
    import fitz  # PyMuPDF
    import base64
    from io import BytesIO
    
    # 파일 읽기
    content = await file.read()
    
    try:
        # PDF 열기
        doc = fitz.open(stream=content, filetype="pdf")
        
        images = []
        image_count = 0
        
        for page_num in range(len(doc)):
            page = doc[page_num]
            image_list = page.get_images(full=True)
            
            for img_index, img_info in enumerate(image_list):
                xref = img_info[0]
                
                try:
                    # 이미지 추출
                    base_image = doc.extract_image(xref)
                    image_bytes = base_image["image"]
                    image_ext = base_image["ext"]
                    width = base_image.get("width", 0)
                    height = base_image.get("height", 0)
                    
                    # 너무 작은 이미지는 제외 (아이콘 등)
                    if width < 100 or height < 100:
                        continue
                    
                    # Base64로 인코딩
                    b64_data = base64.b64encode(image_bytes).decode("utf-8")
                    
                    images.append({
                        "id": image_count,
                        "page": page_num + 1,
                        "width": width,
                        "height": height,
                        "format": image_ext,
                        "data": f"data:image/{image_ext};base64,{b64_data}"
                    })
                    
                    image_count += 1
                    
                    # 최대 20개 이미지만 추출
                    if image_count >= 20:
                        break
                        
                except Exception as img_error:
                    print(f"이미지 추출 오류 (페이지 {page_num+1}): {img_error}")
                    continue
            
            if image_count >= 20:
                break
        
        doc.close()
        
        return {
            "success": True,
            "count": len(images),
            "images": images
        }
        
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "count": 0,
            "images": []
        }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

