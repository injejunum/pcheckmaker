/**
 * PDF Extractor Module
 * PDF.js를 사용하여 PDF에서 텍스트를 추출하는 모듈
 */

const PDFExtractor = {
    /**
     * PDF 파일에서 텍스트 추출
     * @param {File} file - PDF 파일
     * @returns {Promise<{pages: Array, totalPages: number}>}
     */
    async extractText(file) {
        try {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

            const pages = [];
            const totalPages = pdf.numPages;

            for (let i = 1; i <= totalPages; i++) {
                const page = await pdf.getPage(i);
                const textContent = await page.getTextContent();

                // 텍스트 아이템들을 줄 단위로 그룹화
                const pageText = this.processTextContent(textContent);

                pages.push({
                    pageNumber: i,
                    text: pageText,
                    items: textContent.items
                });
            }

            return {
                pages,
                totalPages,
                fileName: file.name
            };
        } catch (error) {
            console.error('PDF 추출 오류:', error);
            throw new Error('PDF 텍스트 추출에 실패했습니다: ' + error.message);
        }
    },

    /**
     * 텍스트 콘텐츠를 처리하여 줄 단위 텍스트로 변환
     * @param {Object} textContent - PDF.js textContent 객체
     * @returns {string}
     */
    processTextContent(textContent) {
        if (!textContent.items || textContent.items.length === 0) {
            return '';
        }

        // 텍스트 아이템을 Y 위치로 그룹화
        const lines = [];
        let currentLine = [];
        let lastY = null;
        const lineThreshold = 5; // 같은 줄로 인식할 Y 차이 임계값

        // Y 좌표 기준으로 정렬
        const sortedItems = textContent.items
            .filter(item => item.str.trim())
            .sort((a, b) => {
                const yDiff = b.transform[5] - a.transform[5];
                if (Math.abs(yDiff) > lineThreshold) return yDiff;
                return a.transform[4] - b.transform[4];
            });

        for (const item of sortedItems) {
            const y = item.transform[5];

            if (lastY !== null && Math.abs(lastY - y) > lineThreshold) {
                // 새로운 줄 시작
                if (currentLine.length > 0) {
                    lines.push(currentLine.map(i => i.str).join(' '));
                    currentLine = [];
                }
            }

            currentLine.push(item);
            lastY = y;
        }

        // 마지막 줄 추가
        if (currentLine.length > 0) {
            lines.push(currentLine.map(i => i.str).join(' '));
        }

        return lines.join('\n');
    },

    /**
     * 전체 PDF 텍스트를 하나의 문자열로 반환
     * @param {Object} extractedData - extractText()의 반환값
     * @returns {string}
     */
    getFullText(extractedData) {
        return extractedData.pages
            .map(page => `=== 페이지 ${page.pageNumber} ===\n${page.text}`)
            .join('\n\n');
    },

    /**
     * 파일명에서 정보 추출 (주차, 단원, 교수님)
     * @param {string} fileName - 파일명 (예: "14주차 신경계(석대현).pdf")
     * @returns {Object|null}
     */
    parseFileName(fileName) {
        // 파일명 패턴: "14주차 신경계(석대현).pdf" 또는 "생물학2 2023 기말.pdf"
        const weekPattern = /(\d+)주차\s+([^\(]+)\(([^\)]+)\)/;
        const examPattern = /([^\d]+)\s*(\d{4})\s*(중간|기말|기말고사|중간고사)/;

        let match = fileName.match(weekPattern);
        if (match) {
            return {
                week: parseInt(match[1]),
                topic: match[2].trim(),
                professor: match[3].trim(),
                type: 'weekly'
            };
        }

        match = fileName.match(examPattern);
        if (match) {
            return {
                subject: match[1].trim(),
                year: parseInt(match[2]),
                examType: match[3].trim(),
                type: 'exam'
            };
        }

        return null;
    },

    /**
     * PDF 페이지들을 이미지로 렌더링
     * @param {File} file - PDF 파일
     * @param {Object} options - 옵션 {maxPages: 10, scale: 1.5}
     * @returns {Promise<Array<{pageNumber: number, dataUrl: string}>>}
     */
    async extractImages(file, options = {}) {
        const { maxPages = 10, scale = 1.5 } = options;

        try {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

            const images = [];
            const pagesToRender = Math.min(pdf.numPages, maxPages);

            console.log(`📸 PDF 이미지 추출 중... (${pagesToRender}페이지)`);

            for (let i = 1; i <= pagesToRender; i++) {
                try {
                    const page = await pdf.getPage(i);
                    const viewport = page.getViewport({ scale });

                    // 캔버스 생성
                    const canvas = document.createElement('canvas');
                    canvas.width = viewport.width;
                    canvas.height = viewport.height;
                    const ctx = canvas.getContext('2d');

                    // 페이지 렌더링
                    await page.render({
                        canvasContext: ctx,
                        viewport: viewport
                    }).promise;

                    // Base64 데이터 URL로 변환
                    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);

                    images.push({
                        pageNumber: i,
                        dataUrl: dataUrl,
                        width: viewport.width,
                        height: viewport.height
                    });

                } catch (pageError) {
                    console.warn(`페이지 ${i} 렌더링 실패:`, pageError);
                }
            }

            console.log(`✅ ${images.length}개 슬라이드 이미지 추출 완료`);
            return images;

        } catch (error) {
            console.error('PDF 이미지 추출 오류:', error);
            return [];
        }
    },

    /**
     * 특정 페이지만 이미지로 렌더링
     * @param {File} file - PDF 파일
     * @param {number} pageNumber - 페이지 번호
     * @param {number} scale - 스케일 (기본 2)
     * @returns {Promise<string|null>} - 이미지 Data URL
     */
    async renderPage(file, pageNumber, scale = 2) {
        try {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

            if (pageNumber > pdf.numPages) return null;

            const page = await pdf.getPage(pageNumber);
            const viewport = page.getViewport({ scale });

            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;

            await page.render({
                canvasContext: canvas.getContext('2d'),
                viewport: viewport
            }).promise;

            return canvas.toDataURL('image/jpeg', 0.85);
        } catch (error) {
            console.error('페이지 렌더링 오류:', error);
            return null;
        }
    }
};

// 전역으로 내보내기
window.PDFExtractor = PDFExtractor;
