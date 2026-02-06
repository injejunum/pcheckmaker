"""
규칙 기반 기출문제 파서 v2 (개선판)
- 선지 파싱 강화
- 키워드 기반 단원 분류
"""

import os
import re
import json
import sqlite3
import fitz  # PyMuPDF
from pathlib import Path

# 경로 설정
BASE_DIR = Path(__file__).parent.parent
DATA_DIR = BASE_DIR / "data"
WATCH_DIR = BASE_DIR / "기출문제"
DB_PATH = DATA_DIR / "exams.db"

# 발생학 단원별 키워드 매핑 (chapter_id: [키워드들])
EMBRYOLOGY_KEYWORDS = {
    54: ["서론", "남성", "생식자", "정자", "고환", "정소", "세정관", "정세관", "정원세포"],
    55: ["여성", "난소", "난자", "배란", "월경", "자궁", "난포", "황체", "에스트로겐"],
    56: ["1주", "2주", "수정", "난할", "상실배", "배반포", "착상", "영양막", "배아세포덩이"],
    57: ["3주", "원시선", "척삭", "신경판", "체절", "낭배형성", "중배엽"],
    58: ["4주", "5주", "6주", "7주", "8주", "기관형성", "배아접힘", "심장관", "장관"],
    59: ["태아", "9주", "태아기", "출생"],
    60: ["태반", "태아막", "융모막", "양막", "탯줄", "제대", "출산"],
    61: ["체강", "창자간막", "가로막", "횡격막", "복막", "심장막"],
    62: ["인두", "인두궁", "인두낭", "얼굴", "aㅣ굴", "목", "혀", "갑상선", "아가미"],
    63: ["뼈대", "골격", "연골", "두개골", "척추", "갈비뼈"],
    64: ["근육", "팔다리", "골격근", "사지"],
    65: ["눈", "귀", "피부", "외피", "표피", "진피", "모낭", "손톱"],
    66: ["출생결함", "기형", "염색체", "유전", "기형유발물질", "선천성"]
}


def get_db():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def extract_pdf_text(pdf_path):
    """PDF에서 텍스트 추출"""
    doc = fitz.open(pdf_path)
    text = ""
    for page in doc:
        text += page.get_text() + "\n"
    doc.close()
    return text


def parse_file_info(filename):
    """파일명에서 연도, 시험 유형, 과목 추출"""
    year = 2024
    for y in range(2017, 2026):
        if str(y) in filename:
            year = y
            break
    
    exam_type = "기타"
    if "중간" in filename: exam_type = "중간고사"
    elif "기말" in filename: exam_type = "기말고사"
    elif "1Q" in filename: exam_type = "1Q"
    elif "2Q" in filename: exam_type = "2Q"
    elif "3Q" in filename: exam_type = "3Q"
    elif "4Q" in filename: exam_type = "4Q"
    
    subject = "기타"
    subject_id = None
    if "발생학" in filename or "발생" in filename:
        subject = "발생학"
        subject_id = 2
    elif "세구기" in filename:
        subject = "세포-구조-기능"
        subject_id = 1
    elif "생물학" in filename:
        subject = "생물학2"
        subject_id = 3
    
    return year, exam_type, subject, subject_id


def classify_chapter(question_text, subject_id):
    """키워드 기반 단원 분류"""
    if subject_id != 2:  # 발생학만 키워드 분류
        return None
    
    text_lower = question_text.lower()
    
    # 각 단원별 키워드 매칭 점수 계산
    scores = {}
    for chapter_id, keywords in EMBRYOLOGY_KEYWORDS.items():
        score = 0
        for kw in keywords:
            if kw in text_lower or kw in question_text:
                score += 1
        if score > 0:
            scores[chapter_id] = score
    
    # 가장 높은 점수의 단원 반환
    if scores:
        return max(scores, key=scores.get)
    return 54  # 기본값: 발생학 서론


def parse_questions_from_text(text, filename, subject_id):
    """텍스트에서 문제 추출 (개선된 버전)"""
    questions = []
    
    # 문제와 선지를 분리하는 새로운 접근법
    # 문제는 보통 "1. 다음 사진은..." 형태로 시작하고
    # 선지는 그 다음 줄에 "1. 선지내용" "2. 선지내용" 으로 나옴
    
    lines = text.split('\n')
    current_question = None
    current_q_num = 0
    current_q_text = []
    current_choices = []
    in_choices = False
    
    for line in lines:
        line = line.strip()
        if not line:
            continue
        
        # 새 문제 시작 감지: "1. " 으로 시작하고 문장이 길면 문제
        q_match = re.match(r'^(\d+)\.\s+(.+)', line)
        if q_match:
            num = int(q_match.group(1))
            content = q_match.group(2)
            
            # 선지인지 문제인지 구분: 
            # - 1~5 사이이고 짧으면 선지
            # - 큰 숫자거나 "다음", "사진", "무엇" 등이 있으면 문제
            is_question = (
                num > 5 or 
                len(content) > 50 or 
                any(kw in content for kw in ['다음', '사진', '무엇', '옳은', '맞', '틀린', '아닌', '대한', '대하여', '?'])
            )
            
            if is_question and num <= 100:
                # 이전 문제 저장
                if current_question is not None:
                    q_text = ' '.join(current_q_text).strip()
                    if len(q_text) >= 10:
                        chapter_id = classify_chapter(q_text + ' '.join(current_choices), subject_id)
                        questions.append({
                            'question_number': current_q_num,
                            'question_text': q_text[:500],
                            'choices': current_choices[:5],
                            'answer': '',
                            'explanation': '',
                            'chapter_id': chapter_id
                        })
                
                # 새 문제 시작
                current_question = num
                current_q_num = num
                current_q_text = [content]
                current_choices = []
                in_choices = False
            elif 1 <= num <= 5 and in_choices == False and len(content) < 100:
                # 선지 시작
                in_choices = True
                current_choices = [content.strip()[:200]]
            elif 1 <= num <= 5 and in_choices:
                # 선지 추가
                current_choices.append(content.strip()[:200])
            else:
                # 문제 텍스트 계속
                if current_question is not None and not in_choices:
                    current_q_text.append(line)
        else:
            # 숫자로 시작하지 않는 줄
            if current_question is not None and not in_choices:
                current_q_text.append(line)
    
    # 마지막 문제 저장
    if current_question is not None:
        q_text = ' '.join(current_q_text).strip()
        if len(q_text) >= 10:
            chapter_id = classify_chapter(q_text + ' '.join(current_choices), subject_id)
            questions.append({
                'question_number': current_q_num,
                'question_text': q_text[:500],
                'choices': current_choices[:5],
                'answer': '',
                'explanation': '',
                'chapter_id': chapter_id
            })
    
    return questions


def get_default_chapter_id(subject_id, db_conn):
    """과목의 기본 단원 ID"""
    if not subject_id:
        return 1
    cursor = db_conn.execute(
        "SELECT id FROM chapters WHERE subject_id = ? ORDER BY week LIMIT 1",
        (subject_id,)
    )
    row = cursor.fetchone()
    return row['id'] if row else 1


def save_questions_to_db(questions, filename, year, exam_type, subject_id):
    """문제를 DB에 저장"""
    conn = get_db()
    default_chapter = get_default_chapter_id(subject_id, conn)
    
    saved_count = 0
    for q in questions:
        if not q['question_text'] or len(q['question_text']) < 10:
            continue
        
        chapter_id = q.get('chapter_id') or default_chapter
        
        try:
            conn.execute("""
                INSERT INTO questions (
                    chapter_id, year, exam_type, question_number,
                    question_text, choices, answer, explanation, source_file
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                chapter_id,
                year,
                exam_type,
                q['question_number'],
                q['question_text'],
                json.dumps(q['choices'], ensure_ascii=False),
                q['answer'],
                q['explanation'],
                filename
            ))
            saved_count += 1
        except Exception as e:
            print(f"   ⚠️ 저장 실패: {e}")
    
    conn.commit()
    conn.close()
    return saved_count


def clear_all_questions():
    """기존 문제 삭제"""
    conn = get_db()
    conn.execute("DELETE FROM questions")
    conn.commit()
    conn.close()
    print("🗑️ 기존 문제 삭제 완료")


def main():
    print("=" * 50)
    print("📋 규칙 기반 기출문제 파서 v2")
    print("=" * 50)
    
    # 기존 데이터 삭제
    clear_all_questions()
    
    pdf_files = list(WATCH_DIR.rglob("*.pdf"))
    print(f"\n📁 발견된 PDF: {len(pdf_files)}개")
    
    total_questions = 0
    chapter_stats = {}
    
    for i, pdf_path in enumerate(pdf_files):
        filename = pdf_path.name
        print(f"\n[{i+1}/{len(pdf_files)}] {filename}")
        
        # 파일 정보 추출
        year, exam_type, subject, subject_id = parse_file_info(filename)
        print(f"   📅 {year}년 | {exam_type} | {subject}")
        
        if not subject_id:
            print(f"   ⚠️ 지원하지 않는 과목, 건너뜀")
            continue
        
        # PDF 텍스트 추출
        try:
            text = extract_pdf_text(str(pdf_path))
            print(f"   📖 {len(text)}자 추출")
        except Exception as e:
            print(f"   ❌ PDF 읽기 실패: {e}")
            continue
        
        if len(text) < 100:
            print(f"   ⚠️ 텍스트가 너무 적음 (이미지 PDF일 수 있음)")
            continue
        
        # 문제 파싱
        questions = parse_questions_from_text(text, filename, subject_id)
        print(f"   🔍 {len(questions)}개 문제 발견")
        
        # 단원별 통계
        for q in questions:
            ch = q.get('chapter_id', 'unknown')
            chapter_stats[ch] = chapter_stats.get(ch, 0) + 1
        
        # DB 저장
        if questions:
            saved = save_questions_to_db(questions, filename, year, exam_type, subject_id)
            print(f"   ✅ {saved}개 저장 완료")
            total_questions += saved
    
    print("\n" + "=" * 50)
    print(f"✨ 총 {total_questions}개 문제 저장 완료!")
    print("\n📊 단원별 분류 통계:")
    for ch_id, count in sorted(chapter_stats.items(), key=lambda x: (x[0] is None, x[0])):
        print(f"   chapter {ch_id}: {count}개")
    print("=" * 50)


if __name__ == "__main__":
    main()
