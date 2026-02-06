/**
 * PDF Generator Module - 피첵 공식 양식 정밀 재현
 * pdfmake를 사용하여 모범답안과 동일한 양식의 PDF 생성
 */

const PDFGenerator = {
    // 색상 정의
    colors: {
        blue: '#0066cc',      // 대주제 색상
        red: '#cc0000',       // 답 강조 색상
        black: '#000000',
        gray: '#666666',
        lightGray: '#f0f0f0', // 헤더 배경
        tableHeader: '#d9d9d9',
        border: '#000000'
    },

    // 폰트 크기
    fontSize: {
        title: 14,
        tableHeader: 10,
        sectionHeader: 12,
        subSection: 10,
        body: 9,
        small: 8,
        pageNum: 9
    },

    /**
     * pdfmake 폰트 초기화
     */
    initFonts() {
        if (typeof pdfMake !== 'undefined') {
            pdfMake.fonts = {
                NotoSansKR: {
                    normal: 'NotoSansKR-Regular.ttf',
                    bold: 'NotoSansKR-Regular.ttf',
                    italics: 'NotoSansKR-Regular.ttf',
                    bolditalics: 'NotoSansKR-Regular.ttf'
                }
            };
        }
    },

    /**
     * 피첵 PDF 생성 (공식 양식)
     */
    async generatePcheck(data) {
        this.initFonts();

        const { title, week, professor, summary, examQuestions } = data;

        // 문서 정의
        const docDefinition = {
            pageSize: 'A4',
            pageMargins: [40, 40, 40, 50],

            defaultStyle: {
                font: 'NotoSansKR',
                fontSize: this.fontSize.body,
                lineHeight: 1.4
            },

            // 헤더 (2페이지부터)
            header: (currentPage, pageCount) => {
                if (currentPage === 1) return null;
                return {
                    text: `${title || '과목명'} ${week || ''} (${professor || '교수님'})`,
                    fontSize: this.fontSize.tableHeader,
                    alignment: 'left',
                    margin: [40, 20, 40, 0]
                };
            },

            // 푸터 (페이지 번호)
            footer: (currentPage, pageCount) => ({
                text: `- ${currentPage} -`,
                alignment: 'center',
                fontSize: this.fontSize.pageNum,
                margin: [0, 10, 0, 0]
            }),

            // 본문 내용
            content: [
                // === 1페이지: 표지 ===
                ...this.createCoverPage(data),

                // 페이지 나눔
                { text: '', pageBreak: 'after' },

                // === 수업 내용 정리 (이미지 포함) ===
                ...this.createContentSection(summary, data.images || []),

                // 페이지 나눔
                { text: '', pageBreak: 'after' },

                // === 족보 풀이 ===
                ...this.createExamSection(examQuestions)
            ],

            // 스타일 정의
            styles: {
                mainTitle: {
                    fontSize: this.fontSize.title,
                    bold: true,
                    alignment: 'center',
                    margin: [0, 0, 0, 15]
                },
                sectionHeader: {
                    fontSize: this.fontSize.sectionHeader,
                    bold: true,
                    color: this.colors.blue,
                    margin: [0, 10, 0, 5]
                },
                subSection: {
                    fontSize: this.fontSize.subSection,
                    margin: [0, 5, 0, 3]
                },
                body: {
                    fontSize: this.fontSize.body,
                    margin: [10, 2, 0, 2]
                },
                answer: {
                    fontSize: this.fontSize.body,
                    color: this.colors.red,
                    bold: true
                },
                solution: {
                    fontSize: this.fontSize.body,
                    margin: [0, 3, 0, 3]
                }
            }
        };

        return docDefinition;
    },

    /**
     * 표지 페이지 생성
     */
    createCoverPage(data) {
        const { title, week, professor } = data;
        const today = new Date().toLocaleDateString('ko-KR');

        return [
            // 메인 제목
            {
                text: `${title || '과목명'} ${week || ''} (${professor || '교수님'})`,
                style: 'mainTitle'
            },

            // 정보 테이블
            {
                table: {
                    widths: [60, '*', 60, '*'],
                    body: [
                        [
                            { text: '과목', fillColor: this.colors.tableHeader, alignment: 'center' },
                            { text: `${title || '과목명'} ${week || ''}`, alignment: 'center' },
                            { text: '수업일자', fillColor: this.colors.tableHeader, alignment: 'center' },
                            { text: today, alignment: 'center' }
                        ],
                        [
                            { text: '수업', fillColor: this.colors.tableHeader, alignment: 'center' },
                            { text: data.topic || '-', alignment: 'center' },
                            { text: '작성일자', fillColor: this.colors.tableHeader, alignment: 'center' },
                            { text: today, alignment: 'center' }
                        ],
                        [
                            { text: '교수님 성함', fillColor: this.colors.tableHeader, alignment: 'center' },
                            { text: professor || '-', alignment: 'center' },
                            { text: '작성자', fillColor: this.colors.tableHeader, alignment: 'center' },
                            { text: 'Pcheck Maker AI', alignment: 'center' }
                        ]
                    ]
                },
                margin: [0, 0, 0, 15]
            },

            // 작성자 Comment 헤더
            {
                table: {
                    widths: ['*'],
                    body: [[
                        { text: '작성자 Comment', fillColor: this.colors.tableHeader, alignment: 'center', bold: true }
                    ]]
                },
                margin: [0, 0, 0, 0]
            },

            // 작성자 Comment 내용
            {
                table: {
                    widths: ['*'],
                    body: [[
                        {
                            text: `안녕하세요. ${title || '과목'} ${week || ''} 피첵입니다.\n` +
                                `이 피첵은 Pcheck Maker AI가 자동으로 생성하였습니다.\n` +
                                `강의 슬라이드와 기출문제를 분석하여 핵심 내용을 정리했습니다.`,
                            fontSize: this.fontSize.body,
                            margin: [5, 5, 5, 5]
                        }
                    ]]
                },
                margin: [0, 0, 0, 15]
            },

            // 목차 헤더
            {
                table: {
                    widths: ['*'],
                    body: [[
                        { text: '목차', fillColor: this.colors.tableHeader, alignment: 'center', bold: true }
                    ]]
                },
                margin: [0, 0, 0, 0]
            },

            // 목차 내용 (요약에서 추출)
            {
                table: {
                    widths: ['*'],
                    body: [[
                        {
                            stack: this.extractTOC(data.summary, data.toc),
                            margin: [10, 10, 10, 10]
                        }
                    ]]
                }
            }
        ];
    },

    /**
     * 목차 추출 (AI 제공 목차 우선 사용)
     */
    extractTOC(summary, aiToc = []) {
        const toc = [];

        // AI가 제공한 목차가 있으면 우선 사용
        if (aiToc && aiToc.length > 0) {
            for (const item of aiToc) {
                toc.push({
                    text: item,
                    fontSize: this.fontSize.subSection,
                    color: this.colors.blue,
                    bold: true,
                    margin: [0, 5, 0, 2]
                });
            }
        } else if (summary && Array.isArray(summary)) {
            // 폴백: summary에서 대주제 추출
            for (const line of summary) {
                if (/^[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]\./.test(line) || /^[IVX]+\./.test(line)) {
                    toc.push({
                        text: line,
                        fontSize: this.fontSize.subSection,
                        color: this.colors.blue,
                        bold: true,
                        margin: [0, 5, 0, 2]
                    });
                }
            }
        }

        // 족보 풀이 항목 추가
        toc.push({
            text: '족보 풀이',
            fontSize: this.fontSize.subSection,
            color: this.colors.blue,
            bold: true,
            margin: [0, 10, 0, 2]
        });

        // 목차가 비어있으면 기본 항목 추가
        if (toc.length <= 1) {
            toc.unshift({ text: 'Ⅰ. 수업 내용 정리', color: this.colors.blue, bold: true, fontSize: this.fontSize.subSection });
        }

        return toc;
    },

    /**
     * 수업 내용 섹션 생성 (이미지 포함)
     */
    createContentSection(summary, images = []) {
        if (!summary || !Array.isArray(summary)) {
            return [{ text: '(수업 내용 없음)', style: 'body' }];
        }

        const content = [];
        let sectionCount = 0;  // 대주제 카운트
        let imageIndex = 0;    // 삽입할 이미지 인덱스

        for (const line of summary) {
            if (!line.trim()) continue;

            // 대주제 (Ⅰ, Ⅱ, Ⅲ)
            if (/^[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]\./.test(line) || /^[IVX]+\./.test(line)) {
                // 대주제가 바뀔 때마다 이미지 삽입 (있으면)
                if (images.length > 0 && imageIndex < images.length) {
                    const img = images[imageIndex];
                    content.push({
                        image: img.dataUrl,
                        width: 400,
                        alignment: 'center',
                        margin: [0, 10, 0, 10]
                    });
                    content.push({
                        text: `▲ 슬라이드 ${img.pageNumber}`,
                        fontSize: this.fontSize.small,
                        color: this.colors.gray,
                        italics: true,
                        alignment: 'center',
                        margin: [0, 0, 0, 15]
                    });
                    imageIndex++;
                }

                content.push({
                    text: line,
                    style: 'sectionHeader',
                    margin: [0, 15, 0, 8]
                });
                sectionCount++;
            }
            // 소주제 (1., 2., 3.)
            else if (/^\d+\./.test(line)) {
                content.push({
                    text: line,
                    style: 'subSection',
                    bold: true,
                    margin: [0, 8, 0, 3]
                });
            }
            // 그림 표시 (▲) - 텍스트에서 온 그림 설명
            else if (line.includes('▲')) {
                content.push({
                    text: line,
                    fontSize: this.fontSize.small,
                    color: this.colors.gray,
                    italics: true,
                    margin: [10, 5, 0, 5]
                });
            }
            // 세부 항목 (①②③)
            else if (/^[①②③④⑤⑥⑦⑧⑨⑩]/.test(line.trim())) {
                content.push({
                    text: line,
                    fontSize: this.fontSize.body,
                    margin: [20, 1, 0, 1]
                });
            }
            // 불릿 항목 (-)
            else if (/^[-•]/.test(line.trim())) {
                content.push({
                    text: line,
                    fontSize: this.fontSize.body,
                    margin: [10, 2, 0, 2]
                });
            }
            // 일반 텍스트
            else {
                content.push({
                    text: line,
                    fontSize: this.fontSize.body,
                    margin: [10, 2, 0, 2]
                });
            }
        }

        // 남은 이미지가 있으면 마지막에 추가
        while (imageIndex < images.length && imageIndex < 5) {
            const img = images[imageIndex];
            content.push({
                image: img.dataUrl,
                width: 400,
                alignment: 'center',
                margin: [0, 15, 0, 5]
            });
            content.push({
                text: `▲ 슬라이드 ${img.pageNumber}`,
                fontSize: this.fontSize.small,
                color: this.colors.gray,
                italics: true,
                alignment: 'center',
                margin: [0, 0, 0, 10]
            });
            imageIndex++;
        }

        return content;
    },

    /**
     * 족보 풀이 섹션 생성 (2단 레이아웃)
     */
    createExamSection(questions) {
        if (!questions || !Array.isArray(questions) || questions.length === 0) {
            return [{ text: '(족보 풀이 없음)', style: 'body' }];
        }

        const content = [];

        // 섹션 제목
        content.push({
            text: '족보 풀이',
            style: 'sectionHeader',
            margin: [0, 0, 0, 10]
        });

        // 각 문제를 2단 테이블로 표시
        for (let i = 0; i < questions.length; i++) {
            const q = questions[i];
            const questionText = typeof q === 'string' ? q : (q.question || '');
            const answerText = typeof q === 'object' && q.answer ? q.answer : '';

            // 답 추출
            const answerMatch = answerText.match(/답[:\s]*([^\n]+)/);
            const answerOnly = answerMatch ? answerMatch[1].trim() : '';

            // 풀이 추출
            const solutionMatch = answerText.match(/(?:○\s*)?풀이[:\s]*([\s\S]*)/);
            const solutionText = solutionMatch ? solutionMatch[1].trim() : answerText;

            // 2단 레이아웃 테이블
            content.push({
                table: {
                    widths: ['50%', '50%'],
                    body: [[
                        // 왼쪽: 문제
                        {
                            stack: [
                                {
                                    text: `${i + 1}. ${questionText}`,
                                    fontSize: this.fontSize.body,
                                    bold: true,
                                    margin: [0, 0, 0, 5]
                                }
                            ],
                            margin: [5, 5, 5, 5]
                        },
                        // 오른쪽: 답/풀이
                        {
                            stack: [
                                // 답
                                answerOnly ? {
                                    text: `답: ${answerOnly}`,
                                    fontSize: this.fontSize.body,
                                    color: this.colors.red,
                                    bold: true,
                                    margin: [0, 0, 0, 5]
                                } : null,
                                // 풀이
                                {
                                    text: '○ 풀이',
                                    fontSize: this.fontSize.body,
                                    bold: true,
                                    margin: [0, 0, 0, 3]
                                },
                                {
                                    text: solutionText,
                                    fontSize: this.fontSize.small,
                                    margin: [0, 0, 0, 0]
                                }
                            ].filter(Boolean),
                            margin: [5, 5, 5, 5]
                        }
                    ]]
                },
                layout: {
                    hLineWidth: () => 0.5,
                    vLineWidth: () => 0.5,
                    hLineColor: () => '#cccccc',
                    vLineColor: () => '#cccccc'
                },
                margin: [0, 0, 0, 10]
            });
        }

        return content;
    },

    /**
     * PDF 다운로드
     */
    download(docDefinition, fileName = 'pcheck.pdf') {
        if (typeof pdfMake !== 'undefined') {
            this.initFonts();
            pdfMake.createPdf(docDefinition).download(fileName);
        } else {
            console.error('pdfMake가 로드되지 않았습니다');
            alert('PDF 라이브러리가 로드되지 않았습니다. 페이지를 새로고침해주세요.');
        }
    },

    /**
     * PDF Blob 반환
     */
    async getBlob(docDefinition) {
        return new Promise((resolve, reject) => {
            if (typeof pdfMake !== 'undefined') {
                this.initFonts();
                pdfMake.createPdf(docDefinition).getBlob((blob) => {
                    resolve(blob);
                });
            } else {
                reject(new Error('pdfMake not loaded'));
            }
        });
    }
};

// 전역으로 내보내기
window.PDFGenerator = PDFGenerator;
