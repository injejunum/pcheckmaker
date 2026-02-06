/**
 * Main Application Module (AI-Powered Version)
 * 애플리케이션 초기화 및 이벤트 핸들링
 */

document.addEventListener('DOMContentLoaded', () => {
    // ===================================
    // DOM Elements
    // ===================================
    const elements = {
        // Tab navigation
        tabBtns: document.querySelectorAll('.tab-btn'),
        tabContents: document.querySelectorAll('.tab-content'),

        // Pcheck tab
        lectureUpload: document.getElementById('lecture-upload'),
        lectureFile: document.getElementById('lecture-file'),
        lectureInfo: document.getElementById('lecture-info'),
        examUpload: document.getElementById('exam-upload'),
        examFile: document.getElementById('exam-file'),
        examInfo: document.getElementById('exam-info'),
        generateBtn: document.getElementById('generate-pcheck'),
        previewSection: document.getElementById('pcheck-preview'),
        previewContent: document.getElementById('preview-content'),
        downloadBtn: document.getElementById('download-pcheck'),

        // Classify tab
        multiExamUpload: document.getElementById('multi-exam-upload'),
        multiExamFiles: document.getElementById('multi-exam-files'),
        multiExamList: document.getElementById('multi-exam-list'),
        classifyBtn: document.getElementById('classify-exams'),
        classifyResult: document.getElementById('classify-result'),
        professorFilter: document.getElementById('professor-filter'),
        classifyTable: document.getElementById('classify-table'),
        exportBtn: document.getElementById('export-classify'),

        // Loading
        loading: document.getElementById('loading'),
        loadingText: null // 동적 생성
    };

    // 로딩 텍스트 요소 추가
    const loadingTextEl = document.createElement('p');
    loadingTextEl.id = 'loading-status';
    loadingTextEl.style.marginTop = '10px';
    elements.loading.appendChild(loadingTextEl);
    elements.loadingText = loadingTextEl;

    // ===================================
    // State
    // ===================================
    const state = {
        lectureData: null,
        examData: null,
        multiExamData: [],
        currentPcheck: null,
        analysisResults: null
    };

    // ===================================
    // Tab Navigation
    // ===================================
    elements.tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.dataset.tab;

            elements.tabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            elements.tabContents.forEach(content => {
                content.classList.remove('active');
                if (content.id === `${tabId}-tab`) {
                    content.classList.add('active');
                }
            });
        });
    });

    // ===================================
    // File Upload Handlers
    // ===================================

    setupUploadCard(
        elements.lectureUpload,
        elements.lectureFile,
        elements.lectureInfo,
        async (file) => {
            const extracted = await PDFExtractor.extractText(file);
            // 원본 파일 객체도 함께 저장 (PDF 직접 업로드용)
            state.lectureData = { ...extracted, file: file };
            updateGenerateButton();
        }
    );

    setupUploadCard(
        elements.examUpload,
        elements.examFile,
        elements.examInfo,
        async (file) => {
            const extracted = await PDFExtractor.extractText(file);
            // 원본 파일 객체도 함께 저장 (PDF 직접 업로드용)
            state.examData = { ...extracted, file: file };
            updateGenerateButton();
        }
    );

    setupMultiUploadCard(
        elements.multiExamUpload,
        elements.multiExamFiles,
        elements.multiExamList,
        async (files) => {
            state.multiExamData = [];
            for (const file of files) {
                const extractedData = await PDFExtractor.extractText(file);
                state.multiExamData.push({ file, extractedData });
            }
            updateClassifyButton();
        }
    );

    function setupUploadCard(card, input, info, onFileSelected) {
        card.addEventListener('click', () => input.click());

        card.addEventListener('dragover', (e) => {
            e.preventDefault();
            card.classList.add('dragover');
        });

        card.addEventListener('dragleave', () => {
            card.classList.remove('dragover');
        });

        card.addEventListener('drop', async (e) => {
            e.preventDefault();
            card.classList.remove('dragover');

            const file = e.dataTransfer.files[0];
            if (file && file.type === 'application/pdf') {
                await handleFile(file, card, info, onFileSelected);
            }
        });

        input.addEventListener('change', async () => {
            const file = input.files[0];
            if (file) {
                await handleFile(file, card, info, onFileSelected);
            }
        });
    }

    function setupMultiUploadCard(card, input, list, onFilesSelected) {
        card.addEventListener('click', () => input.click());

        card.addEventListener('dragover', (e) => {
            e.preventDefault();
            card.classList.add('dragover');
        });

        card.addEventListener('dragleave', () => {
            card.classList.remove('dragover');
        });

        card.addEventListener('drop', async (e) => {
            e.preventDefault();
            card.classList.remove('dragover');

            const files = [...e.dataTransfer.files].filter(f => f.type === 'application/pdf');
            if (files.length > 0) {
                await handleMultiFiles(files, card, list, onFilesSelected);
            }
        });

        input.addEventListener('change', async () => {
            const files = [...input.files];
            if (files.length > 0) {
                await handleMultiFiles(files, card, list, onFilesSelected);
            }
        });
    }

    async function handleFile(file, card, info, callback) {
        showLoading('PDF 파일을 분석하는 중...');
        try {
            await callback(file);
            card.classList.add('has-file');
            info.textContent = `✓ ${file.name}`;
            info.classList.add('show');
        } catch (error) {
            alert('파일 처리 중 오류가 발생했습니다: ' + error.message);
        } finally {
            hideLoading();
        }
    }

    async function handleMultiFiles(files, card, list, callback) {
        showLoading('PDF 파일들을 분석하는 중...');
        try {
            await callback(files);
            card.classList.add('has-file');

            list.innerHTML = files.map((file) => `
                <div class="file-list-item">
                    <span>📄 ${file.name}</span>
                </div>
            `).join('');
        } catch (error) {
            alert('파일 처리 중 오류가 발생했습니다: ' + error.message);
        } finally {
            hideLoading();
        }
    }

    function updateGenerateButton() {
        elements.generateBtn.disabled = !(state.lectureData && state.examData);
    }

    function updateClassifyButton() {
        elements.classifyBtn.disabled = state.multiExamData.length === 0;
    }

    // ===================================
    // Pcheck Generation (AI-Powered)
    // ===================================
    elements.generateBtn.addEventListener('click', async () => {
        if (!state.lectureData || !state.examData) return;

        showLoading('AI 피첵 생성을 시작합니다...');
        try {
            // 진행 상황 콜백 함수
            const onProgress = (message) => {
                updateLoadingText(message);
            };

            const result = await PcheckMaker.create(state.lectureData, state.examData, onProgress);
            state.currentPcheck = result;

            // 미리보기 표시
            elements.previewContent.innerHTML = PcheckMaker.generatePreviewHTML(result.data);
            elements.previewSection.hidden = false;

            elements.previewSection.scrollIntoView({ behavior: 'smooth' });
        } catch (error) {
            alert('피첵 생성 중 오류가 발생했습니다: ' + error.message);
            console.error(error);
        } finally {
            hideLoading();
        }
    });

    elements.downloadBtn.addEventListener('click', async () => {
        if (!state.currentPcheck) return;

        showLoading('PDF 생성 중...');

        try {
            // pdfmake로 PDF 생성 및 다운로드
            const fileName = `${state.currentPcheck.data.title || '피첵'}_${state.currentPcheck.data.week || ''}.pdf`;
            PDFGenerator.download(state.currentPcheck.doc, fileName);

        } catch (error) {
            console.error('PDF 생성 오류:', error);
            alert('PDF 생성 중 오류가 발생했습니다: ' + error.message);
        } finally {
            hideLoading();
        }
    });

    // ===================================
    // Exam Classification (AI-Powered)
    // ===================================
    elements.classifyBtn.addEventListener('click', async () => {
        if (state.multiExamData.length === 0) return;

        showLoading('기출문제를 분류하는 중...');
        try {
            // 기본 분류
            const classified = ExamClassifier.classify(state.multiExamData);

            // AI 분석 (각 파일에 대해)
            updateLoadingText('AI가 기출문제를 분석하는 중...');

            for (let i = 0; i < classified.length; i++) {
                const item = classified[i];
                updateLoadingText(`AI 분석 중... (${i + 1}/${classified.length})`);

                try {
                    const analysis = await GeminiAPI.analyzeExam(item.fullText);
                    item.keywords = analysis.keywords || [];
                    item.topics = analysis.topics || [];
                    item.intent = analysis.intent || '';
                    item.difficulty = analysis.difficulty || '중';
                } catch (e) {
                    console.warn('AI 분석 실패:', e);
                    item.keywords = [];
                    item.topics = [];
                }
            }

            state.analysisResults = classified;

            // 교수님 필터 옵션 업데이트
            const professors = ExamClassifier.getProfessors();
            elements.professorFilter.innerHTML = `
                <option value="all">전체</option>
                ${professors.map(p => `<option value="${p}">${p}</option>`).join('')}
            `;

            // 테이블 표시 (키워드 포함)
            updateClassifyTableWithAI(classified);
            elements.classifyResult.hidden = false;

            elements.classifyResult.scrollIntoView({ behavior: 'smooth' });
        } catch (error) {
            alert('분류 중 오류가 발생했습니다: ' + error.message);
            console.error(error);
        } finally {
            hideLoading();
        }
    });

    elements.professorFilter.addEventListener('change', () => {
        const filtered = ExamClassifier.filterByProfessor(elements.professorFilter.value);
        updateClassifyTableWithAI(filtered);
    });

    elements.exportBtn.addEventListener('click', () => {
        const data = ExamClassifier.filterByProfessor(elements.professorFilter.value);
        ExamClassifier.downloadCSV(data);
    });

    /**
     * AI 분석 결과 포함 테이블 업데이트
     */
    function updateClassifyTableWithAI(data) {
        const tbody = elements.classifyTable.querySelector('tbody');

        tbody.innerHTML = data.map(item => `
            <tr>
                <td>${item.week}</td>
                <td>${item.topic}</td>
                <td>${item.professor}</td>
                <td>
                    <div class="purple-text">${ExamClassifier.truncateText(item.content, 80)}</div>
                    ${item.keywords && item.keywords.length > 0 ? `
                        <div class="keyword-tags">
                            ${item.keywords.slice(0, 5).map(k => `<span class="keyword-tag">${k}</span>`).join('')}
                        </div>
                    ` : ''}
                </td>
            </tr>
        `).join('');
    }

    // ===================================
    // Loading
    // ===================================
    function showLoading(message = '처리 중...') {
        elements.loading.hidden = false;
        elements.loadingText.textContent = message;
    }

    function updateLoadingText(message) {
        elements.loadingText.textContent = message;
    }

    function hideLoading() {
        elements.loading.hidden = true;
        elements.loadingText.textContent = '';
    }

    // ===================================
    // Initialize
    // ===================================
    console.log('🤖 피첵 메이커 (AI 버전)가 초기화되었습니다!');
});
