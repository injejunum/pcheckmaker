/**
 * 기출 아카이브 모듈
 * FastAPI 백엔드와 통신하여 기출문제 조회/관리
 */

const Archive = {
    apiBase: 'http://localhost:8000/api',

    // 현재 선택된 항목
    currentSubject: null,
    currentChapter: null,

    /**
     * 초기화
     */
    async init() {
        console.log('📚 아카이브 모듈 초기화');

        // 과목 목록 로드
        await this.loadSubjects();

        // 이벤트 리스너 설정
        this.setupEventListeners();
    },

    /**
     * 이벤트 리스너 설정
     */
    setupEventListeners() {
        // 과목 선택
        const subjectSelect = document.getElementById('subject-select');
        if (subjectSelect) {
            subjectSelect.addEventListener('change', (e) => {
                this.onSubjectChange(e.target.value);
            });
        }

        // 시험 선택 (세포의 구조와 기능: 1Q-4Q, 발생학: 중간/기말)
        const examSelect = document.getElementById('exam-select');
        if (examSelect) {
            examSelect.addEventListener('change', (e) => {
                this.onExamChange(e.target.value);
            });
        }
    },

    /**
     * 과목 목록 로드
     */
    async loadSubjects() {
        try {
            const response = await fetch(`${this.apiBase}/subjects`);
            const data = await response.json();

            const select = document.getElementById('subject-select');
            if (!select) return;

            select.innerHTML = '<option value="">과목 선택...</option>';

            for (const subject of data.subjects) {
                const option = document.createElement('option');
                option.value = subject.id;
                option.textContent = subject.name;
                select.appendChild(option);
            }

            console.log('✅ 과목 목록 로드:', data.subjects.length);
        } catch (error) {
            console.error('과목 목록 로드 실패:', error);
        }
    },

    /**
     * 과목 선택 시
     */
    async onSubjectChange(subjectId) {
        this.currentSubject = subjectId;

        if (!subjectId) {
            document.getElementById('chapter-list').innerHTML =
                '<p class="placeholder">과목을 선택하세요</p>';
            document.getElementById('question-list').innerHTML =
                '<p class="placeholder">과목을 선택하세요</p>';
            return;
        }

        // 과목에 따른 시험 옵션 설정
        await this.updateExamOptions(subjectId);

        // 단원 목록 로드
        await this.loadChapters(subjectId);

        // 전체 문제 로드 (과목 선택 시 바로 표시)
        await this.loadAllQuestions(subjectId);
    },

    /**
     * 시험 옵션 업데이트
     */
    async updateExamOptions(subjectId) {
        const examSelect = document.getElementById('exam-select');
        if (!examSelect) return;

        // 과목 이름 가져오기
        const subjectSelect = document.getElementById('subject-select');
        const subjectName = subjectSelect.options[subjectSelect.selectedIndex]?.text || '';

        examSelect.innerHTML = '<option value="">시험 선택...</option>';

        if (subjectName.includes('세포')) {
            // 세포의 구조와 기능: 1Q, 2Q, 3Q, 4Q
            ['1Q', '2Q', '3Q', '4Q'].forEach(exam => {
                const option = document.createElement('option');
                option.value = exam;
                option.textContent = exam;
                examSelect.appendChild(option);
            });
        } else if (subjectName.includes('발생')) {
            // 발생학: 중간고사, 기말고사
            ['중간고사', '기말고사'].forEach(exam => {
                const option = document.createElement('option');
                option.value = exam;
                option.textContent = exam;
                examSelect.appendChild(option);
            });
        }
    },

    /**
     * 단원 목록 로드
     */
    async loadChapters(subjectId) {
        try {
            const response = await fetch(`${this.apiBase}/chapters?subject_id=${subjectId}`);
            const data = await response.json();

            const chapterList = document.getElementById('chapter-list');
            if (!chapterList) return;

            if (data.chapters.length === 0) {
                chapterList.innerHTML = '<p class="placeholder">등록된 단원이 없습니다</p>';
                return;
            }

            // 주차별로 그룹화
            const byWeek = {};
            for (const chapter of data.chapters) {
                const week = chapter.week || 0;
                if (!byWeek[week]) byWeek[week] = [];
                byWeek[week].push(chapter);
            }

            chapterList.innerHTML = '';

            for (const [week, chapters] of Object.entries(byWeek).sort((a, b) => a[0] - b[0])) {
                for (const chapter of chapters) {
                    const item = document.createElement('div');
                    item.className = 'chapter-item';
                    item.dataset.chapterId = chapter.id;
                    item.innerHTML = `
                        <span class="week-badge">${week}주차</span>
                        ${chapter.name}
                    `;
                    item.addEventListener('click', () => this.onChapterClick(chapter));
                    chapterList.appendChild(item);
                }
            }

            console.log('✅ 단원 목록 로드:', data.chapters.length);
        } catch (error) {
            console.error('단원 목록 로드 실패:', error);
        }
    },

    /**
     * 단원 클릭 시
     */
    async onChapterClick(chapter) {
        this.currentChapter = chapter;

        // 활성화 상태 업데이트
        document.querySelectorAll('.chapter-item').forEach(el => {
            el.classList.remove('active');
            if (el.dataset.chapterId == chapter.id) {
                el.classList.add('active');
            }
        });

        // 문제 조회 헤더 업데이트
        document.getElementById('question-header').textContent =
            `📝 ${chapter.name} 문제`;

        // 문제 목록 로드
        await this.loadQuestions(chapter.id);
    },

    /**
     * 시험 선택 시
     */
    onExamChange(examType) {
        // 시험 유형에 따라 필터링 (추후 구현)
        console.log('시험 선택:', examType);
    },

    /**
     * 문제 목록 로드
     */
    /**
     * 전체 문제 로드 (과목 기준)
     */
    async loadAllQuestions(subjectId) {
        try {
            const response = await fetch(`${this.apiBase}/questions?subject_id=${subjectId}`);
            const data = await response.json();

            document.getElementById('question-header').textContent =
                `📝 전체 문제 (${data.count}개)`;

            this.renderQuestions(data.questions);
        } catch (error) {
            console.error('전체 문제 로드 실패:', error);
        }
    },

    async loadQuestions(chapterId) {
        try {
            const response = await fetch(`${this.apiBase}/questions?chapter_id=${chapterId}`);
            const data = await response.json();

            this.renderQuestions(data.questions);

            console.log('✅ 문제 목록 로드:', data.questions.length);
        } catch (error) {
            console.error('문제 목록 로드 실패:', error);
            document.getElementById('question-list').innerHTML =
                '<p class="placeholder">문제를 불러오는 중 오류가 발생했습니다.</p>';
        }
    },

    /**
     * 문제 렌더링 (통합)
     */
    renderQuestions(questions) {
        const questionList = document.getElementById('question-list');
        if (!questionList) return;

        if (questions.length === 0) {
            questionList.innerHTML = `
                <p class="placeholder">
                    등록된 문제가 없습니다.<br>
                    기출문제를 업로드해주세요.
                </p>
            `;
            return;
        }

        questionList.innerHTML = '';

        for (const q of questions) {
            const card = document.createElement('div');
            card.className = 'question-card';

            // 선지 HTML 생성 (1. 2. 3. 4. 5. 형식)
            let choicesHtml = '';
            if (q.choices) {
                const choices = typeof q.choices === 'string' ? JSON.parse(q.choices) : q.choices;
                if (Array.isArray(choices) && choices.length > 0) {
                    choicesHtml = '<div class="choices">' +
                        choices.map((c, i) => `<div class="choice"><span class="choice-label">${i + 1}.</span> ${c}</div>`).join('') +
                        '</div>';
                }
            }

            // 단원 정보 표시
            const chapterInfo = q.chapter_name ?
                `<span class="chapter-badge">${q.week || '?'}주차 ${q.chapter_name}</span>` : '';

            // 풀이에서 깨진 문자 정리
            let cleanExplanation = q.explanation || '';
            cleanExplanation = cleanExplanation
                .replace(/[âêîôûäëïöü]/g, '')  // 특수 악센트 제거
                .replace(/[^\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F\uA960-\uA97F\uD7B0-\uD7FF\x00-\x7F\s.,!?()]/g, '')  // 한글, 영문, 기본 기호만 유지
                .trim();

            // 정답 + 풀이 통합 표시
            let answerExplainHtml = '';
            if (q.answer || cleanExplanation) {
                const answerPart = q.answer ? `<strong>정답:</strong> <span class="answer-text">${q.answer}</span>` : '';
                const explainPart = cleanExplanation ? `<br><strong>풀이:</strong> ${cleanExplanation}` : '';
                answerExplainHtml = `<div class="answer-explain-row">${answerPart}${explainPart}</div>`;
            } else {
                answerExplainHtml = `<div class="answer-explain-row no-explain"><em>풀이 없음</em> <button class="gen-explain-btn" data-qid="${q.id}" onclick="Archive.generateExplanation(${q.id})">🤖 AI 생성</button></div>`;
            }

            card.innerHTML = `
                <div class="question-header-row">
                    <span class="source-badge">${q.year}년 ${q.exam_type || ''}</span>
                    ${chapterInfo}
                </div>
                <div class="question-body">
                    <div class="question-text">${q.question_text}</div>
                    ${choicesHtml}
                </div>
                <div class="question-footer">
                    ${answerExplainHtml}
                </div>
            `;

            questionList.appendChild(card);
        }
    },

    /**
     * AI로 풀이 생성
     */
    async generateExplanation(questionId) {
        const btn = document.querySelector(`button[data-qid="${questionId}"]`);
        if (btn) {
            btn.disabled = true;
            btn.textContent = '⏳ 생성 중...';
        }

        try {
            const response = await fetch(`${this.apiBase}/generate-explanation`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ question_id: questionId })
            });
            const result = await response.json();

            if (result.success) {
                // 풀이 업데이트
                const card = btn.closest('.question-card');
                const explainRow = card.querySelector('.explanation-row');
                explainRow.innerHTML = `<strong>풀이:</strong> ${result.explanation}`;
                explainRow.classList.remove('no-explain');
            } else {
                alert('풀이 생성 실패: ' + (result.error || 'API 한도 초과'));
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = '🤖 AI 생성';
                }
            }
        } catch (error) {
            console.error('풀이 생성 오류:', error);
            alert('풀이 생성 중 오류 발생');
            if (btn) {
                btn.disabled = false;
                btn.textContent = '🤖 AI 생성';
            }
        }
    },

    // ===== 업로드 모달 관련 =====

    uploadFile: null,

    /**
     * 업로드 모달 열기
     */
    openUploadModal() {
        const modal = document.getElementById('upload-modal');
        if (!modal) return;

        modal.hidden = false;

        // 과목 목록 로드
        this.loadModalSubjects();
    },

    /**
     * 업로드 모달 닫기
     */
    closeUploadModal() {
        const modal = document.getElementById('upload-modal');
        if (modal) modal.hidden = true;

        // 상태 초기화
        this.uploadFile = null;
        document.getElementById('modal-file-info').textContent = '';
        document.getElementById('modal-file-info').classList.remove('show');
        document.getElementById('submit-upload').disabled = true;
    },

    /**
     * 모달 과목 목록 로드
     */
    async loadModalSubjects() {
        try {
            const response = await fetch(`${this.apiBase}/subjects`);
            const data = await response.json();

            const select = document.getElementById('upload-subject');
            if (!select) return;

            select.innerHTML = '<option value="">과목 선택...</option>';

            for (const subject of data.subjects) {
                const option = document.createElement('option');
                option.value = subject.id;
                option.textContent = subject.name;
                option.dataset.name = subject.name;
                select.appendChild(option);
            }
        } catch (error) {
            console.error('모달 과목 로드 실패:', error);
        }
    },

    /**
     * 모달 과목 선택 시 시험 옵션 업데이트
     */
    updateModalExamOptions() {
        const subjectSelect = document.getElementById('upload-subject');
        const examSelect = document.getElementById('upload-exam-type');

        if (!subjectSelect || !examSelect) return;

        const selectedOption = subjectSelect.options[subjectSelect.selectedIndex];
        const subjectName = selectedOption?.dataset?.name || '';

        examSelect.innerHTML = '<option value="">시험 선택...</option>';

        if (subjectName.includes('세포')) {
            ['1Q', '2Q', '3Q', '4Q'].forEach(exam => {
                const option = document.createElement('option');
                option.value = exam;
                option.textContent = exam;
                examSelect.appendChild(option);
            });
        } else if (subjectName.includes('발생')) {
            ['중간고사', '기말고사'].forEach(exam => {
                const option = document.createElement('option');
                option.value = exam;
                option.textContent = exam;
                examSelect.appendChild(option);
            });
        }
    },

    /**
     * 파일 선택 처리
     */
    handleFileSelect(file) {
        if (!file || !file.name.endsWith('.pdf')) {
            alert('PDF 파일만 업로드할 수 있습니다.');
            return;
        }

        this.uploadFile = file;

        const fileInfo = document.getElementById('modal-file-info');
        fileInfo.textContent = `📄 ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
        fileInfo.classList.add('show');

        // 업로드 버튼 활성화 체크
        this.checkUploadReady();
    },

    /**
     * 업로드 준비 상태 확인
     */
    checkUploadReady() {
        const subject = document.getElementById('upload-subject')?.value;
        const hasFile = this.uploadFile !== null;

        document.getElementById('submit-upload').disabled = !(subject && hasFile);
    },

    /**
     * 업로드 실행
     */
    async submitUpload() {
        const subject = document.getElementById('upload-subject').value;
        const year = document.getElementById('upload-year').value;
        const examType = document.getElementById('upload-exam-type').value;
        const autoClassify = document.getElementById('auto-classify').checked;

        if (!subject || !this.uploadFile) {
            alert('과목과 파일을 선택해주세요.');
            return;
        }

        // 로딩 표시
        document.getElementById('loading').hidden = false;
        document.querySelector('#loading p').textContent = 'PDF 업로드 중...';

        try {
            // 1. 파일 업로드
            const formData = new FormData();
            formData.append('file', this.uploadFile);
            formData.append('subject', subject);
            formData.append('year', year);

            const uploadResponse = await fetch(`${this.apiBase}/upload/exam`, {
                method: 'POST',
                body: formData
            });

            const uploadResult = await uploadResponse.json();
            console.log('📤 업로드 완료:', uploadResult);

            if (autoClassify) {
                document.querySelector('#loading p').textContent = 'AI로 문제 분석 중...';

                // 2. AI 분류 요청 (추후 구현)
                // TODO: Gemini API로 PDF 분석 후 문제 추출
                console.log('🤖 AI 분류 기능은 추후 구현 예정');
            }

            alert('✅ 업로드 완료!\n\nAI 분류 기능은 다음 단계에서 구현됩니다.');

            // 모달 닫기
            this.closeUploadModal();

        } catch (error) {
            console.error('업로드 실패:', error);
            alert('업로드 중 오류가 발생했습니다.');
        } finally {
            document.getElementById('loading').hidden = true;
        }
    },

    /**
     * 업로드 모달 이벤트 리스너 설정
     */
    setupUploadModalListeners() {
        // 업로드 버튼 클릭
        document.getElementById('upload-exam-btn')?.addEventListener('click', () => {
            this.openUploadModal();
        });

        // 모달 닫기 버튼들
        document.getElementById('close-upload-modal')?.addEventListener('click', () => {
            this.closeUploadModal();
        });
        document.getElementById('cancel-upload')?.addEventListener('click', () => {
            this.closeUploadModal();
        });

        // 과목 선택 시 시험 옵션 업데이트
        document.getElementById('upload-subject')?.addEventListener('change', () => {
            this.updateModalExamOptions();
            this.checkUploadReady();
        });

        // 파일 업로드 카드 클릭
        const uploadCard = document.getElementById('modal-upload-card');
        const fileInput = document.getElementById('modal-exam-file');

        if (uploadCard && fileInput) {
            uploadCard.addEventListener('click', () => fileInput.click());

            fileInput.addEventListener('change', (e) => {
                if (e.target.files[0]) {
                    this.handleFileSelect(e.target.files[0]);
                }
            });

            // 드래그 앤 드롭
            uploadCard.addEventListener('dragover', (e) => {
                e.preventDefault();
                uploadCard.classList.add('dragover');
            });

            uploadCard.addEventListener('dragleave', () => {
                uploadCard.classList.remove('dragover');
            });

            uploadCard.addEventListener('drop', (e) => {
                e.preventDefault();
                uploadCard.classList.remove('dragover');
                if (e.dataTransfer.files[0]) {
                    this.handleFileSelect(e.dataTransfer.files[0]);
                }
            });
        }

        // 업로드 버튼
        document.getElementById('submit-upload')?.addEventListener('click', () => {
            this.submitUpload();
        });
    }
};

// 페이지 로드 시 초기화
document.addEventListener('DOMContentLoaded', () => {
    // 아카이브 탭이 활성화될 때 초기화
    const archiveTab = document.querySelector('[data-tab="archive"]');
    if (archiveTab) {
        archiveTab.addEventListener('click', () => {
            Archive.init();
        });
    }

    // 업로드 모달 이벤트 설정
    Archive.setupUploadModalListeners();
});
