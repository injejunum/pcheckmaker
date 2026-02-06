"""
데이터베이스 초기화 스크립트
과목 및 단원 데이터 설정
"""

import sqlite3
from pathlib import Path

# 경로: server/db/init_data.py → server → pcheckmaker
BASE_DIR = Path(__file__).parent.parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(exist_ok=True)
DB_PATH = DATA_DIR / "exams.db"

def init_subjects_and_chapters():
    """과목과 단원 초기 데이터 설정"""
    conn = sqlite3.connect(str(DB_PATH))
    cursor = conn.cursor()
    
    # ===== 과목 추가 =====
    subjects = [
        ("세포의 구조와 기능", "공동강의"),
        ("발생학", "허대영"),
    ]
    
    for name, professor in subjects:
        cursor.execute(
            "INSERT OR IGNORE INTO subjects (name, professor) VALUES (?, ?)",
            (name, professor)
        )
    
    conn.commit()
    
    # 과목 ID 조회
    cursor.execute("SELECT id, name FROM subjects")
    subject_map = {name: id for id, name in cursor.fetchall()}
    
    # ===== 세포의 구조와 기능 단원 =====
    cell_chapters = [
        # 단원 1: 생체물질 (1-3주차, 1Q)
        (1, "과정소개"),
        (1, "물과 수용액의 물리 화학적 성질"),
        (1, "실험실 안전과 기초실습"),
        (1, "탄수화물"),
        (1, "지질"),
        (2, "단백질 I"),
        (2, "단백질 II"),
        (2, "단백질 실습"),
        (3, "탄수화물 실습"),
        (3, "지질 실습"),
        
        # 단원 2: 세포생리 (2-5주차, 1Q-2Q)
        (2, "세포와 조직"),
        (4, "세포생리"),
        (4, "세포막을 통한 수동적 물질운반"),
        (3, "세포막을 통한 능동적 물질운반"),
        (5, "세포막을 통한 물질이동 실습"),
        (3, "평형전위와 안정막전위"),
        (5, "활동전위 실습"),
        (5, "세포내 신호전달"),
        
        # 단원 3: 조직학 (6-7주차, 2Q)
        (6, "상피와 샘"),
        (6, "신경조직"),
        (6, "현미경관찰의 개요 실습"),
        (6, "결합조직"),
        (6, "근육조직"),
        (7, "상피와 샘 실습"),
        (7, "결합조직, 근육, 신경, 피부 실습"),
        (7, "피부조직"),
        
        # 단원 4: 대사 (7-11주차, 2Q-3Q)
        (7, "생체에너지론"),
        (8, "효소촉매반응"),
        (8, "효소 활성 조절"),
        (8, "효소 실습 I"),
        (9, "효소 실습 II"),
        (9, "탄수화물 대사 I"),
        (9, "탄수화물 대사 II"),
        (10, "비타민 대사"),
        (11, "시트르산 회로와 산화인산화과정 I"),
        (11, "시트르산 회로와 산화인산화과정 II"),
        (11, "지질 대사 I"),
        (11, "지질 대사 II"),
        (11, "단백질과 아미노산 대사 I"),
        (12, "단백질과 아미노산 대사 II"),
        
        # 단원 5: 핵산 (12-15주차, 3Q-4Q)
        (12, "뉴클레오티드대사"),
        (13, "핵산 구조"),
        (13, "DNA 복제"),
        (13, "DNA 손상, 변이, 복구"),
        (13, "재조합 DNA 기법과 생명공학"),
        (13, "RNA 전사 I"),
        (13, "RNA 전사 II"),
        (14, "단백질 생합성 I"),
        (14, "단백질 생합성 II"),
        (14, "핵산 실습 I"),
        (15, "핵산 실습 II"),
        (15, "핵산 실습 III"),
        (15, "유전자발현 조절"),
    ]
    
    cell_subject_id = subject_map.get("세포의 구조와 기능")
    if cell_subject_id:
        for week, name in cell_chapters:
            cursor.execute(
                "INSERT OR IGNORE INTO chapters (subject_id, week, name) VALUES (?, ?, ?)",
                (cell_subject_id, week, name)
            )
    
    # ===== 발생학 단원 =====
    embryo_chapters = [
        (1, "발생학 서론, 남성 생식기관과 생식자 발생"),
        (2, "여성생식주기와 여성 생식자 발생"),
        (3, "사람발생: 배아나이 1주, 배아나이 2주"),
        (4, "사람발생: 배아나이 3주"),
        (5, "사람발생: 배아나이 4주~8주"),
        (6, "태아기: 태아나이 9주~ 출생까지"),
        (7, "태반과 태아막, 출산"),
        # 8주차: 중간고사
        (9, "체강과 창자간막, 가로막발생"),
        (10, "인두기관과 얼굴, 목의 발생"),
        (11, "뼈대계통의 발생"),
        (12, "근육계통의 발생, 팔다리의 발생"),
        (13, "눈,귀의 발생, 외피계통 발생"),
        (14, "사람의 출생결함"),
        # 15주차: 기말고사
    ]
    
    embryo_subject_id = subject_map.get("발생학")
    if embryo_subject_id:
        for week, name in embryo_chapters:
            cursor.execute(
                "INSERT OR IGNORE INTO chapters (subject_id, week, name) VALUES (?, ?, ?)",
                (embryo_subject_id, week, name)
            )
    
    conn.commit()
    conn.close()
    
    print("✅ 과목 및 단원 데이터 초기화 완료!")
    print(f"   - 세포의 구조와 기능: {len(cell_chapters)}개 단원")
    print(f"   - 발생학: {len(embryo_chapters)}개 단원")


if __name__ == "__main__":
    init_subjects_and_chapters()
