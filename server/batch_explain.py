"""
Ollama를 사용한 일괄 풀이 생성 및 단원 분류
- 모든 문제에 대해 AI 풀이 생성
- AI 기반 정확한 단원 분류
"""

import sqlite3
import httpx
import time
import json
from pathlib import Path

# 경로 설정
BASE_DIR = Path(__file__).parent.parent
DB_PATH = BASE_DIR / "data" / "exams.db"

# 발생학 단원 목록 (AI에게 제공)
CHAPTERS = {
    54: "1주차: 발생학 서론, 남성 생식기관과 생식자 발생",
    55: "2주차: 여성생식주기와 여성 생식자 발생",
    56: "3주차: 사람발생 - 배아나이 1주, 2주",
    57: "4주차: 사람발생 - 배아나이 3주",
    58: "5주차: 사람발생 - 배아나이 4주~8주",
    59: "6주차: 태아기 - 태아나이 9주~출생",
    60: "7주차: 태반과 태아막, 출산",
    61: "9주차: 체강과 창자간막, 가로막발생",
    62: "10주차: 인두기관과 얼굴, 목의 발생",
    63: "11주차: 뼈대계통의 발생",
    64: "12주차: 근육계통의 발생, 팔다리의 발생",
    65: "13주차: 눈, 귀의 발생, 외피계통 발생",
    66: "14주차: 사람의 출생결함"
}

CHAPTERS_LIST = "\n".join([f"- {k}: {v}" for k, v in CHAPTERS.items()])


def get_db():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def call_ollama(prompt, timeout=120):
    """Ollama API 호출"""
    try:
        with httpx.Client(timeout=timeout) as client:
            response = client.post(
                "http://localhost:11434/api/generate",
                json={
                    "model": "llama3.2",
                    "prompt": prompt,
                    "stream": False
                }
            )
            result = response.json()
            return result.get("response", "").strip()
    except Exception as e:
        print(f"❌ Ollama 오류: {e}")
        return None


def generate_explanation(question_text, choices, answer):
    """풀이 생성"""
    prompt = f"""다음 의학 기출문제에 대한 풀이를 한국어로 작성해주세요.
간결하고 핵심만 설명해주세요. (2-3문장)

문제: {question_text}
선지: {choices}
정답: {answer}

풀이 (한국어로):"""
    
    return call_ollama(prompt, timeout=60)


def classify_chapter(question_text, choices):
    """AI로 단원 분류"""
    prompt = f"""다음은 발생학 기출문제입니다. 아래 단원 목록 중 가장 적합한 단원의 ID 숫자만 답하세요.

단원 목록:
{CHAPTERS_LIST}

문제: {question_text}
선지: {choices}

가장 적합한 단원 ID (숫자만):"""
    
    result = call_ollama(prompt, timeout=30)
    if result:
        # 숫자만 추출
        import re
        numbers = re.findall(r'\d+', result)
        if numbers:
            chapter_id = int(numbers[0])
            if chapter_id in CHAPTERS:
                return chapter_id
    return None


def main():
    print("=" * 60)
    print("🤖 Ollama 일괄 처리: 풀이 생성 + 단원 분류")
    print("=" * 60)
    
    conn = get_db()
    
    # 모든 문제 조회
    questions = conn.execute("""
        SELECT id, question_text, choices, answer, explanation, chapter_id
        FROM questions
        ORDER BY id
    """).fetchall()
    
    total = len(questions)
    print(f"\n📋 총 {total}개 문제 처리 시작\n")
    
    processed = 0
    explanation_added = 0
    chapter_updated = 0
    
    for i, q in enumerate(questions):
        qid = q['id']
        text = q['question_text'] or ''
        choices = q['choices'] or '[]'
        answer = q['answer'] or ''
        current_explain = q['explanation']
        current_chapter = q['chapter_id']
        
        print(f"[{i+1}/{total}] Q{qid}: {text[:40]}...")
        
        updates = []
        params = []
        
        # 1. 풀이가 없으면 생성
        if not current_explain:
            explanation = generate_explanation(text, choices, answer)
            if explanation:
                updates.append("explanation = ?")
                params.append(explanation)
                explanation_added += 1
                print(f"   ✅ 풀이 생성됨")
            else:
                print(f"   ⚠️ 풀이 생성 실패")
        
        # 2. 단원 재분류 (5개 중 1개만 - 속도 위해)
        if i % 5 == 0:
            new_chapter = classify_chapter(text, choices)
            if new_chapter and new_chapter != current_chapter:
                updates.append("chapter_id = ?")
                params.append(new_chapter)
                chapter_updated += 1
                print(f"   🔄 단원 변경: {current_chapter} → {new_chapter}")
        
        # DB 업데이트
        if updates:
            params.append(qid)
            conn.execute(
                f"UPDATE questions SET {', '.join(updates)} WHERE id = ?",
                params
            )
            conn.commit()
        
        processed += 1
        
        # 진행 상황 출력 (10개마다)
        if processed % 10 == 0:
            print(f"\n📊 진행: {processed}/{total} ({processed*100//total}%)")
            print(f"   풀이 추가: {explanation_added}, 단원 수정: {chapter_updated}\n")
        
        # 약간의 딜레이 (Ollama 부하 방지)
        time.sleep(0.5)
    
    conn.close()
    
    print("\n" + "=" * 60)
    print(f"✨ 완료!")
    print(f"   - 처리된 문제: {processed}개")
    print(f"   - 풀이 추가: {explanation_added}개")
    print(f"   - 단원 수정: {chapter_updated}개")
    print("=" * 60)


if __name__ == "__main__":
    main()
