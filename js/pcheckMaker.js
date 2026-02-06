/**
 * Pcheck Maker Module (Direct PDF Upload Version)
 * PDF 파일을 직접 Gemini에 전송하여 피첵 생성 + 이미지 추출
 */

const PcheckMaker = {
    /**
     * 피첵 생성 (PDF 직접 업로드 방식 + 이미지 추출)
     * @param {Object} lectureData - 강의자료 PDF 추출 데이터 (file 포함)
     * @param {Object} examData - 기출문제 PDF 추출 데이터 (file 포함)
     * @param {Function} onProgress - 진행 상황 콜백
     * @returns {Promise<Object>}
     */
    async create(lectureData, examData, onProgress = () => { }) {
        // 파일명에서 정보 추출
        const lectureInfo = PDFExtractor.parseFileName(lectureData.fileName) || {};
        const examInfo = PDFExtractor.parseFileName(examData.fileName) || {};

        let summary, examQuestions;
        let toc = [];               // 목차
        let slideImages = [];  // AI가 선택한 실제 이미지들
        let selectedImageIds = [];  // AI가 선택한 이미지 ID

        // 원본 파일이 있으면 PDF 직접 업로드 방식 사용
        if (lectureData.file && examData.file) {

            // 1. 먼저 서버에서 PDF 내부 이미지 추출
            onProgress('PDF에서 이미지 추출 중...');
            let extractedImages = [];

            try {
                const formData = new FormData();
                formData.append('file', lectureData.file);

                const imgResponse = await fetch('http://localhost:8000/api/extract-images', {
                    method: 'POST',
                    body: formData
                });
                const imgResult = await imgResponse.json();

                if (imgResult.success && imgResult.images) {
                    extractedImages = imgResult.images;
                    console.log(`📸 ${extractedImages.length}개 이미지 추출됨`);
                }
            } catch (imgErr) {
                console.warn('이미지 추출 실패:', imgErr);
            }

            // 2. Gemini로 피첵 생성 + 이미지 선택 요청
            onProgress('PDF 파일을 Gemini AI에 전송 중...');

            try {
                // 두 PDF를 함께 분석 + 이미지 ID 전달
                const result = await GeminiAPI.createPcheckFromPDFs(
                    lectureData.file,
                    examData.file,
                    extractedImages.length  // 추출된 이미지 개수 전달
                );
                summary = result.summary;
                examQuestions = result.examQuestions;
                toc = result.toc || [];
                selectedImageIds = result.selectedImages || [];  // AI가 선택한 이미지 ID들

                onProgress('AI 분석 완료!');

                // 3. AI가 선택한 이미지만 필터링 (최대 5개)
                if (selectedImageIds.length > 0 && extractedImages.length > 0) {
                    onProgress(`핵심 이미지 ${Math.min(selectedImageIds.length, 5)}개 선택 중...`);

                    for (const imgId of selectedImageIds.slice(0, 5)) {
                        const img = extractedImages.find(i => i.id === imgId);
                        if (img) {
                            slideImages.push({
                                pageNumber: img.page,
                                dataUrl: img.data
                            });
                        }
                    }

                    onProgress(`${slideImages.length}개 핵심 이미지 선택 완료!`);
                } else {
                    console.log('📌 AI가 이미지를 선택하지 않음 또는 추출된 이미지 없음');
                }

            } catch (error) {
                console.error('PDF 직접 분석 실패:', error);

                // 에러를 사용자에게 표시
                alert(`⚠️ AI PDF 분석 오류!\n\n${error.message}\n\n텍스트 기반 분석으로 전환합니다.`);
                onProgress('텍스트 기반 분석으로 전환...');

                // 폴백: 텍스트 기반 분석
                summary = await this.fallbackSummary(lectureData, onProgress);
                examQuestions = await this.fallbackExamSolve(examData, onProgress);
            }
        } else {
            // 텍스트 기반 분석 (폴백)
            summary = await this.fallbackSummary(lectureData, onProgress);
            examQuestions = await this.fallbackExamSolve(examData, onProgress);
        }

        // 피첵 데이터 구성 (이미지 포함)
        const pcheckData = {
            title: lectureInfo.topic || examInfo.subject || '과목명',
            week: lectureInfo.week ? `${lectureInfo.week}주차` : (examInfo.year ? `${examInfo.year}` : ''),
            topic: lectureInfo.topic || '',
            professor: lectureInfo.professor || '교수님',
            toc: toc,                   // 목차 추가
            summary: summary,
            examQuestions: examQuestions,
            images: slideImages  // AI가 지정한 이미지만 포함
        };

        // PDF 생성
        const doc = await PDFGenerator.generatePcheck(pcheckData);

        return { doc, data: pcheckData };
    },

    /**
     * 폴백: 텍스트 기반 요약
     */
    async fallbackSummary(lectureData, onProgress) {
        onProgress('AI가 강의 내용을 요약하는 중...');
        const lectureText = PDFExtractor.getFullText(lectureData);

        try {
            return await GeminiAPI.summarizeLecture(lectureText);
        } catch (e) {
            return this.generateBasicSummary(lectureData);
        }
    },

    /**
     * 폴백: 텍스트 기반 기출 풀이
     */
    async fallbackExamSolve(examData, onProgress) {
        onProgress('AI가 기출문제를 분석하는 중...');
        const examText = PDFExtractor.getFullText(examData);
        const questions = this.extractRawQuestions(examText);

        try {
            return await GeminiAPI.solveExamQuestions(questions);
        } catch (e) {
            return questions.map(q => ({
                question: q,
                answer: '(풀이 필요)'
            }));
        }
    },

    /**
     * 기출문제 텍스트에서 문제 추출
     */
    extractRawQuestions(examText) {
        const questions = [];
        const patterns = [
            /\((\d+)\)\s*([^(]+?)(?=\(\d+\)|$)/gs,
            /(\d+)\.\s*([^0-9]+?)(?=\d+\.|$)/gs,
        ];

        for (const pattern of patterns) {
            const matches = [...examText.matchAll(pattern)];
            for (const match of matches) {
                const text = match[2].trim();
                if (text.length > 15 && text.length < 500) {
                    questions.push(text);
                }
            }
            if (questions.length > 0) break;
        }

        if (questions.length === 0) {
            const lines = examText.split('\n')
                .filter(line => line.trim().length > 20 && !line.includes('==='));
            return lines.slice(0, 15);
        }

        return questions.slice(0, 20);
    },

    /**
     * 기본 요약 생성 (AI 실패 시)
     */
    generateBasicSummary(lectureData) {
        const summary = [];
        for (const page of lectureData.pages) {
            if (!page.text.trim()) continue;
            const lines = page.text.split('\n')
                .map(line => line.trim())
                .filter(line => line.length > 10);
            for (const line of lines.slice(0, 5)) {
                summary.push(`• ${line}`);
            }
        }
        return summary.slice(0, 30);
    },

    /**
     * HTML 미리보기 생성
     */
    generatePreviewHTML(pcheckData) {
        const { title, week, professor, summary, examQuestions } = pcheckData;
        const today = new Date().toLocaleDateString('ko-KR');

        // 요약 HTML (색상 구분)
        const summaryHtml = (Array.isArray(summary) ? summary : [summary])
            .map(item => {
                const escaped = this.escapeHtml(item);
                // 대주제 (파란색)
                if (/^[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]\./.test(item) || /^[IVX]+\./.test(item)) {
                    return `<div class="summary-item section-title">${escaped}</div>`;
                }
                // 소주제 (굵게)
                if (/^\d+\./.test(item)) {
                    return `<div class="summary-item sub-section">${escaped}</div>`;
                }
                // 그림 표시 (회색 이탤릭)
                if (item.includes('▲')) {
                    return `<div class="summary-item image-caption">${escaped}</div>`;
                }
                return `<div class="summary-item">${escaped}</div>`;
            })
            .join('');

        // 족보 HTML (2단 레이아웃)
        const questionsHtml = examQuestions
            .map((q, i) => {
                const question = this.escapeHtml(q.question || '');
                const answer = q.answer || '';

                // 답 추출
                const answerMatch = answer.match(/답[:\s]*([^\n]+)/);
                const answerOnly = answerMatch ? answerMatch[1].trim() : '';

                // 풀이 추출
                const solutionMatch = answer.match(/(?:○\s*)?풀이[:\s]*([\s\S]*)/);
                const solution = solutionMatch ? solutionMatch[1].trim() : answer;

                return `
                    <div class="qa-row">
                        <div class="question-col">
                            <strong>${i + 1}. ${question}</strong>
                        </div>
                        <div class="answer-col">
                            ${answerOnly ? `<div class="answer-text">답: ${this.escapeHtml(answerOnly)}</div>` : ''}
                            <div class="solution-label">○ 풀이</div>
                            <div class="solution-text">${this.escapeHtml(solution)}</div>
                        </div>
                    </div>
                `;
            })
            .join('');

        return `
            <div class="pcheck-preview">
                <!-- 제목 -->
                <div class="pcheck-main-title">${title || '과목명'} ${week || ''} (${professor || '교수님'})</div>
                
                <!-- 정보 테이블 -->
                <table class="info-table">
                    <tr>
                        <td class="header-cell">과목</td>
                        <td>${title || '-'} ${week || ''}</td>
                        <td class="header-cell">수업일자</td>
                        <td>${today}</td>
                    </tr>
                    <tr>
                        <td class="header-cell">수업</td>
                        <td>-</td>
                        <td class="header-cell">작성일자</td>
                        <td>${today}</td>
                    </tr>
                    <tr>
                        <td class="header-cell">교수님 성함</td>
                        <td>${professor || '-'}</td>
                        <td class="header-cell">작성자</td>
                        <td>Pcheck Maker AI</td>
                    </tr>
                </table>
                
                <!-- 수업 내용 -->
                <div class="section-box">
                    <div class="section-header">수업 내용 정리</div>
                    <div class="summary-content">${summaryHtml}</div>
                </div>
                
                <!-- 족보 풀이 -->
                <div class="section-box">
                    <div class="section-header">족보 풀이</div>
                    <div class="qa-content">${questionsHtml}</div>
                </div>
                
                <div class="ai-badge">✨ Pcheck Maker AI로 자동 생성됨</div>
            </div>
        `;
    },

    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
};

// 피첵 공식 양식 미리보기 스타일
const previewStyles = `
    .pcheck-preview {
        font-family: 'Noto Sans KR', sans-serif;
        color: #333;
        background: white;
        padding: 25px;
        border-radius: 8px;
        font-size: 11px;
        line-height: 1.6;
    }
    
    .pcheck-main-title {
        text-align: center;
        font-size: 16px;
        font-weight: bold;
        margin-bottom: 15px;
        padding-bottom: 10px;
        border-bottom: 2px solid #333;
    }
    
    /* 정보 테이블 */
    .info-table {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 20px;
        font-size: 10px;
    }
    .info-table td {
        border: 1px solid #333;
        padding: 6px 10px;
        text-align: center;
    }
    .info-table .header-cell {
        background: #d9d9d9;
        font-weight: bold;
        width: 80px;
    }
    
    /* 섹션 박스 */
    .section-box {
        border: 1px solid #333;
        margin-bottom: 20px;
    }
    .section-header {
        background: #d9d9d9;
        text-align: center;
        font-weight: bold;
        padding: 8px;
        border-bottom: 1px solid #333;
    }
    
    /* 수업 내용 */
    .summary-content {
        padding: 15px;
        max-height: 500px;
        overflow-y: auto;
    }
    .summary-item {
        margin-bottom: 4px;
        padding-left: 10px;
    }
    .summary-item.section-title {
        color: #0066cc;
        font-weight: bold;
        font-size: 13px;
        margin-top: 15px;
        margin-bottom: 8px;
        padding-left: 0;
    }
    .summary-item.sub-section {
        font-weight: bold;
        margin-top: 10px;
        margin-bottom: 5px;
    }
    .summary-item.image-caption {
        color: #666;
        font-style: italic;
        padding-left: 15px;
    }
    
    /* 족보 풀이 2단 레이아웃 */
    .qa-content {
        padding: 10px;
    }
    .qa-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 15px;
        padding: 12px;
        border-bottom: 1px solid #ddd;
    }
    .qa-row:last-child {
        border-bottom: none;
    }
    .question-col {
        padding-right: 10px;
        border-right: 1px solid #ddd;
    }
    .answer-col {
        padding-left: 10px;
    }
    .answer-text {
        color: #cc0000;
        font-weight: bold;
        margin-bottom: 8px;
    }
    .solution-label {
        font-weight: bold;
        margin-bottom: 5px;
    }
    .solution-text {
        color: #333;
        white-space: pre-wrap;
    }
    
    .ai-badge {
        text-align: center;
        margin-top: 20px;
        padding: 8px;
        background: linear-gradient(135deg, #6c5ce7, #a29bfe);
        color: white;
        border-radius: 20px;
        font-size: 11px;
    }
`;

if (!document.getElementById('pcheck-preview-styles')) {
    const styleSheet = document.createElement('style');
    styleSheet.id = 'pcheck-preview-styles';
    styleSheet.textContent = previewStyles;
    document.head.appendChild(styleSheet);
}

window.PcheckMaker = PcheckMaker;
