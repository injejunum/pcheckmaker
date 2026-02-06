/**
 * Gemini API Module (Enhanced Prompts for Pcheck Quality)
 * 모범답안 수준의 피첵 생성을 위한 상세 프롬프트
 */

const GeminiAPI = {
    apiKey: 'AIzaSyAQStQXGtsozsm9bwvCQ2O1IPVK8_GTIrI',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',

    /**
     * API 호출 공통 로직
     */
    async callAPI(requestBody) {
        console.log('📤 Gemini API 호출 중...');

        const response = await fetch(`${this.baseUrl}?key=${this.apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            const err = await response.json();
            console.error('❌ API 에러:', err);
            throw new Error(`API 오류 ${response.status}: ${err.error?.message || 'Unknown'}`);
        }

        const data = await response.json();
        if (!data.candidates?.[0]?.content?.parts?.[0]?.text) {
            throw new Error('API 응답이 비어있습니다');
        }

        const result = data.candidates[0].content.parts[0].text;
        console.log('✅ 응답 받음:', result.length, '자');
        return result;
    },

    /**
     * PDF를 Base64로 변환
     */
    async fileToBase64(file) {
        console.log('📁 파일 변환:', file.name, `(${(file.size / 1024 / 1024).toFixed(2)}MB)`);
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(',')[1]);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    },

    /**
     * 🎯 핵심: 강의자료 + 기출문제 PDF로 피첵 생성
     * @param {File} lectureFile - 강의자료 PDF
     * @param {File} examFile - 기출문제 PDF
     * @param {number} imageCount - 추출된 이미지 개수 (0이면 이미지 선택 안함)
     */
    async createPcheckFromPDFs(lectureFile, examFile, imageCount = 0) {
        console.log('🚀 피첵 생성 시작:', lectureFile.name, '+', examFile.name, '이미지:', imageCount);

        const lectureBase64 = await this.fileToBase64(lectureFile);
        const examBase64 = await this.fileToBase64(examFile);

        // 이미지 선택 지침 (이미지가 있을 때만)
        const imageInstruction = imageCount > 0
            ? `
## 4. 이미지 선택

=== 선택된 이미지 ===

이미지 ID: 0, 3, 7

(PDF에서 추출된 ${imageCount}개의 이미지 중, 수업 내용 이해에 가장 도움이 되는 핵심 그림/도표를 최대 5개 선택하세요. ID는 0부터 ${imageCount - 1}까지입니다.)
`
            : '';

        const imageRule = imageCount > 0
            ? `
7. **이미지 선택**: PDF에서 추출된 ${imageCount}개의 이미지 중 핵심 그림/도표만 선택.
   - "=== 선택된 이미지 ===" 섹션에 "이미지 ID: 0, 3, 7" 형식으로 작성
   - 해부학적 구조, 세포 그림, 도표, 그래프 등 학습에 도움되는 이미지만 선택
   - 텍스트만 있는 슬라이드는 선택하지 말 것
   - 최대 5개까지만 선택
`
            : '';

        // 🎭 강력한 페르소나 + 상세 지침
        const prompt = `# 역할
당신은 의과대학 학습 자료 "피첵(P-Check)"을 작성하는 전문 작성자입니다.

# 입력 자료
1. **첫 번째 PDF**: 교수님의 강의 슬라이드
2. **두 번째 PDF**: 해당 과목의 기출문제

# 출력 형식 (정확히 따라주세요)

## 1. 목차

=== 목차 ===

Ⅰ. 첫 번째 대주제
Ⅱ. 두 번째 대주제
Ⅲ. 세 번째 대주제
Ⅳ. 네 번째 대주제
Ⅴ. 다섯 번째 대주제

## 2. 수업 내용 정리 (상세하게!)

=== 수업 내용 정리 ===

Ⅰ. [첫 번째 대주제]

1. 소주제
- 핵심개념(영어) - 정의와 상세 설명을 완전한 문장으로 작성합니다.
- 추가 설명 - 임상적 의의나 예시를 포함합니다.

2. 두 번째 소주제
- 개념(Concept) - 설명입니다. 최소 2-3문장으로 작성합니다.
- 추가 내용 - 관련 정보를 포함합니다.

3. 세 번째 소주제
- 내용 설명

Ⅱ. [두 번째 대주제]

1. 소주제
- 상세 설명

2. 소주제
- 상세 설명

(... 대주제 3-5개, 각 대주제별 소주제 3-8개, 총 50줄 이상으로 상세하게!)

## 3. 족보 풀이

=== 족보 풀이 ===

문제 1. 문제 내용 전체를 여기 씁니다.
가. 첫번째 선택지
나. 두번째 선택지
다. 세번째 선택지
라. 네번째 선택지
마. 다섯번째 선택지

답: 다

풀이: 정답이 다인 이유를 상세히 설명합니다. 각 선택지가 왜 맞거나 틀린지 설명합니다.

---

문제 2. 두번째 문제 내용입니다.
가. 선택지
나. 선택지
다. 선택지
라. 선택지
마. 선택지

답: 가

풀이: 설명입니다.

---

(모든 기출문제를 위 형식으로 풀이)
${imageInstruction}
# 핵심 규칙

1. **목차 필수**: "=== 목차 ===" 섹션을 반드시 먼저 작성! 대주제(Ⅰ, Ⅱ, Ⅲ 등) 3-5개.

2. **수업 내용 상세하게**: 
   - 반드시 **50줄 이상** 작성
   - 각 항목은 완전한 문장으로 설명
   - 정의, 기능, 임상적 의의 포함
   - 절대 생략하지 말 것

3. **족보 형식 필수**:
   - 반드시 "문제 N." 으로 시작
   - 선택지는 "가. 나. 다. 라. 마." 사용
   - "답: X" 줄 필수
   - "풀이: ~" 줄 필수
   - 문제 사이에 "---" 필수

4. **특수문자 금지**: 체크박스, 이모지 절대 금지.

5. **모든 문제 풀이**: 기출문제 PDF의 모든 문제를 빠짐없이 풀이.
${imageRule}
# 지금 두 PDF를 분석하여 피첵을 작성해주세요. 목차 → 수업내용(상세) → 족보풀이 ${imageCount > 0 ? '→ 이미지선택' : ''} 순서로!`;

        const requestBody = {
            contents: [{
                parts: [
                    { inline_data: { mime_type: 'application/pdf', data: lectureBase64 } },
                    { inline_data: { mime_type: 'application/pdf', data: examBase64 } },
                    { text: prompt }
                ]
            }],
            generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 65536,  // 최대 출력 토큰
                thinkingConfig: {
                    thinkingBudget: 10000  // 충분한 사고 시간
                }
            }
        };

        const result = await this.callAPI(requestBody);

        // 결과 파싱
        return this.parsePcheckResult(result);
    },

    /**
     * 피첵 결과 파싱 (이미지 ID 추출 포함)
     */
    parsePcheckResult(text) {
        console.log('📋 결과 파싱 중... 전체 길이:', text.length);

        // 목차 추출
        const tocMatch = text.match(/목차\s*={0,3}\s*([\s\S]*?)(?=={3}\s*수업|수업\s*내용\s*정리)/i);
        let toc = [];
        if (tocMatch) {
            toc = tocMatch[1].split('\n')
                .map(l => l.trim())
                .filter(l => l.length > 0 && /^[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ\d]/.test(l));
            console.log('📑 목차 추출:', toc.length, '개');
        }

        // 선택된 이미지 ID 추출 (새 방식)
        const imageMatch = text.match(/선택된\s*이미지\s*={0,3}\s*([\s\S]*?)(?=={3}|#|$)/i);
        let selectedImages = [];
        if (imageMatch) {
            // "이미지 ID: 0, 3, 7" 형식 파싱
            const idMatch = imageMatch[1].match(/이미지\s*ID[:\s]*([0-9,\s]+)/i);
            if (idMatch) {
                selectedImages = idMatch[1].split(',')
                    .map(s => parseInt(s.trim()))
                    .filter(n => !isNaN(n));
                console.log('🖼️ 선택된 이미지 ID:', selectedImages);
            }
        }

        // 수업 내용 정리 추출
        const summaryMatch = text.match(/수업\s*내용\s*정리\s*={0,3}\s*([\s\S]*?)(?=={3}\s*족보|족보\s*풀이|={3}\s*선택|$)/i);
        const examMatch = text.match(/족보\s*풀이\s*={0,3}\s*([\s\S]*?)(?=={3}\s*선택|$)/i);

        // 디버그: 족보 풀이 원문 출력
        if (examMatch) {
            console.log('🔍 족보 원문 (처음 1000자):', examMatch[1].substring(0, 1000));
        }

        let summary = [];

        if (summaryMatch) {
            const lines = summaryMatch[1].split('\n').map(l => l.trim()).filter(l => l.length > 0);

            for (const line of lines) {
                const cleanLine = this.cleanSpecialChars(line);
                if (cleanLine.length > 0) {
                    summary.push(cleanLine);
                }
            }
        } else {
            summary = text.split('\n')
                .map(l => this.cleanSpecialChars(l.trim()))
                .filter(l => l.length > 0)
                .slice(0, 80);
        }

        // 족보 풀이 파싱
        let examQuestions = [];
        if (examMatch) {
            examQuestions = this.parseExamSolutions(examMatch[1]);
        }

        // 파싱 실패 시 전체 텍스트를 하나의 항목으로
        if (examQuestions.length === 0) {
            const examPart = text.includes('족보')
                ? text.substring(text.indexOf('족보'))
                : text.substring(text.length / 2);
            examQuestions = [{
                question: '기출문제 풀이',
                answer: this.cleanSpecialChars(examPart.slice(0, 5000))
            }];
        }

        console.log('✅ 파싱 완료: 목차', toc.length, '개, 요약', summary.length, '줄, 문제', examQuestions.length, '개, 이미지 ID', selectedImages.length, '개');

        return { toc, summary, examQuestions, selectedImages };
    },

    /**
     * 특수문자 정리 (깨진 문자 제거, 줄바꿈 유지)
     */
    cleanSpecialChars(text) {
        if (!text) return '';
        return text
            // 체크박스 류 제거
            .replace(/[☐☑☒✓✗✔✘□■◻◼]/g, '')
            .replace(/[\u2610-\u2612\u2713-\u2717]/g, '')
            // 연속 공백만 정리 (줄바꿈은 유지!)
            .replace(/[ \t]+/g, ' ')
            // 연속 줄바꿈 정리
            .replace(/\n{3,}/g, '\n\n')
            .trim();
    },

    /**
     * 족보 풀이 파싱 (개선된 버전)
     * "문제 N." 형식 + "---" 구분자 우선 지원
     */
    parseExamSolutions(text) {
        const solutions = [];

        // 특수문자 정리
        const cleanText = this.cleanSpecialChars(text);

        // 1. "---" 구분자로 분리 시도
        const dashSections = cleanText.split(/\n-{3,}\n/);

        if (dashSections.length > 1) {
            console.log('📌 --- 구분자 감지:', dashSections.length, '개 섹션');
            for (const section of dashSections) {
                const parsed = this.parseSingleQuestion(section);
                if (parsed) solutions.push(parsed);
            }
            if (solutions.length > 0) {
                console.log('📊 파싱된 문제 수:', solutions.length);
                return solutions;
            }
        }

        // 2. "문제 N." 패턴으로 분리 시도
        const questionPattern = /(?:^|\n)문제\s*(\d+)\.\s*([\s\S]*?)(?=\n문제\s*\d+\.|$)/g;
        const questionMatches = [...cleanText.matchAll(questionPattern)];

        if (questionMatches.length > 0) {
            console.log('📌 "문제 N." 패턴 감지:', questionMatches.length, '개');
            for (const match of questionMatches) {
                const parsed = this.parseSingleQuestion(match[2], match[1]);
                if (parsed) solutions.push(parsed);
            }
            if (solutions.length > 0) {
                console.log('📊 파싱된 문제 수:', solutions.length);
                return solutions;
            }
        }

        // 3. 다른 패턴 시도: N. 또는 (N)
        const patterns = [
            /(?:^|\n)(\d{1,3})\.\s+([\s\S]*?)(?=\n\d{1,3}\.\s|$)/gs,
            /\((\d+)\)\s*([\s\S]*?)(?=\(\d+\)|$)/gs
        ];

        for (const pattern of patterns) {
            const matches = [...cleanText.matchAll(pattern)];
            if (matches.length > 0) {
                console.log('📌 대체 패턴 감지:', matches.length, '개');
                for (const match of matches) {
                    const parsed = this.parseSingleQuestion(match[2], match[1]);
                    if (parsed) solutions.push(parsed);
                }
                if (solutions.length > 0) break;
            }
        }

        // 파싱 실패 시 전체 텍스트를 하나로
        if (solutions.length === 0 && cleanText.length > 50) {
            console.warn('⚠️ 문제 파싱 실패, 전체 텍스트 사용');
            solutions.push({
                question: '기출문제 풀이',
                answer: cleanText.slice(0, 5000)
            });
        }

        console.log('📊 파싱된 문제 수:', solutions.length);
        return solutions;
    },

    /**
     * 단일 문제 파싱
     */
    parseSingleQuestion(content, questionNum = '') {
        if (!content || content.length < 20) return null;

        const lines = content.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        if (lines.length === 0) return null;

        let question = '';
        let answer = '';

        // "답:" 위치 찾기
        let answerLineIdx = -1;
        for (let i = 0; i < lines.length; i++) {
            if (/^답[\s:：]/.test(lines[i])) {
                answerLineIdx = i;
                break;
            }
        }

        if (answerLineIdx > 0) {
            question = lines.slice(0, answerLineIdx).join('\n');
            answer = lines.slice(answerLineIdx).join('\n');
        } else if (answerLineIdx === 0) {
            // 첫 줄이 답이면 문제 번호만 사용
            question = `문제 ${questionNum || '?'}`;
            answer = lines.join('\n');
        } else {
            // 답이 없으면 첫 줄을 문제로
            question = lines[0];
            answer = lines.slice(1).join('\n') || '(풀이 없음)';
        }

        // 문제 요약
        if (question.length > 250) {
            question = question.split('\n')[0].substring(0, 200) + '...';
        }

        return {
            question: question || `문제 ${questionNum}`,
            answer: answer
        };
    },

    /**
     * 텍스트 기반 요약 (폴백)
     */
    async summarizeLecture(lectureText) {
        const prompt = `의대 피첵 작성자로서 다음 강의 내용을 상세히 요약해주세요.

[규칙]
- 최소 30개 이상 항목
- 한글(영어, 약어) 형식
- 완전한 문장
- 정의, 기능, 임상적 의미 포함

[강의 내용]
${lectureText.slice(0, 25000)}

상세 요약을 작성해주세요:`;

        const result = await this.callAPI({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.7, maxOutputTokens: 8192 }
        });

        return result.split('\n').filter(l => l.trim());
    },

    /**
     * 텍스트 기반 기출 풀이 (폴백)
     */
    async solveExamQuestions(questions) {
        const prompt = `의대 기출문제를 풀이해주세요.

[문제들]
${questions.map((q, i) => `(${i + 1}) ${q}`).join('\n\n')}

각 문제에 대해:
(번호) 문제 요약
답: 정답
○ 풀이: 상세 해설

형식으로 모든 문제를 풀이해주세요:`;

        const result = await this.callAPI({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.7, maxOutputTokens: 8192 }
        });

        return this.parseExamSolutions(result);
    }
};

window.GeminiAPI = GeminiAPI;
