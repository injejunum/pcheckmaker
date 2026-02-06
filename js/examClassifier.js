/**
 * Exam Classifier Module
 * 기출문제 분류를 위한 모듈
 */

const ExamClassifier = {
    // 분류된 데이터 저장
    classifiedData: [],
    professors: new Set(),

    /**
     * 파일들을 분류
     * @param {Array<{file: File, extractedData: Object}>} examFiles - 추출된 기출문제 파일들
     * @returns {Array<Object>}
     */
    classify(examFiles) {
        this.classifiedData = [];
        this.professors.clear();

        for (const { file, extractedData } of examFiles) {
            const fileInfo = PDFExtractor.parseFileName(file.name);

            if (!fileInfo) {
                // 파일명 파싱 실패 시 기본값
                this.classifiedData.push({
                    fileName: file.name,
                    week: '-',
                    topic: file.name.replace('.pdf', ''),
                    professor: '미상',
                    content: this.extractMainContent(extractedData),
                    fullText: PDFExtractor.getFullText(extractedData)
                });
                continue;
            }

            if (fileInfo.type === 'weekly') {
                this.professors.add(fileInfo.professor);

                this.classifiedData.push({
                    fileName: file.name,
                    week: `${fileInfo.week}주차`,
                    topic: fileInfo.topic,
                    professor: fileInfo.professor,
                    content: this.extractMainContent(extractedData),
                    fullText: PDFExtractor.getFullText(extractedData)
                });
            } else if (fileInfo.type === 'exam') {
                this.classifiedData.push({
                    fileName: file.name,
                    week: fileInfo.year.toString(),
                    topic: `${fileInfo.subject} ${fileInfo.examType}`,
                    professor: '미상',
                    content: this.extractMainContent(extractedData),
                    fullText: PDFExtractor.getFullText(extractedData)
                });
            }
        }

        // 주차순 정렬
        this.classifiedData.sort((a, b) => {
            const weekA = parseInt(a.week) || 0;
            const weekB = parseInt(b.week) || 0;
            return weekA - weekB;
        });

        return this.classifiedData;
    },

    /**
     * 주요 출제내용 추출
     * @param {Object} extractedData - PDF 추출 데이터
     * @returns {string}
     */
    extractMainContent(extractedData) {
        const contents = [];

        for (const page of extractedData.pages.slice(0, 3)) { // 처음 3페이지만
            const lines = page.text.split('\n').filter(line => {
                const trimmed = line.trim();
                return trimmed.length > 5 &&
                    trimmed.length < 200 &&
                    !trimmed.match(/^[\d\s\.\-]+$/) &&
                    !trimmed.includes('===');
            });

            contents.push(...lines.slice(0, 5));
        }

        // 중복 제거 및 상위 5개만
        const uniqueContents = [...new Set(contents)].slice(0, 5);
        return uniqueContents.join(' | ');
    },

    /**
     * 교수님별 필터링
     * @param {string} professorName - 교수님 이름 (all이면 전체)
     * @returns {Array<Object>}
     */
    filterByProfessor(professorName) {
        if (professorName === 'all') {
            return this.classifiedData;
        }
        return this.classifiedData.filter(item => item.professor === professorName);
    },

    /**
     * 교수님 목록 반환
     * @returns {Array<string>}
     */
    getProfessors() {
        return [...this.professors];
    },

    /**
     * HTML 테이블 행 생성
     * @param {Array<Object>} data - 분류 데이터
     * @returns {string}
     */
    generateTableRows(data) {
        return data.map(item => `
            <tr>
                <td>${item.week}</td>
                <td>${item.topic}</td>
                <td>${item.professor}</td>
                <td class="purple-text">${this.truncateText(item.content, 100)}</td>
            </tr>
        `).join('');
    },

    /**
     * 텍스트 자르기
     */
    truncateText(text, maxLength) {
        if (text.length <= maxLength) return text;
        return text.substring(0, maxLength) + '...';
    },

    /**
     * CSV로 내보내기
     * @param {Array<Object>} data - 분류 데이터
     * @returns {string}
     */
    exportToCSV(data) {
        const headers = ['주차', '단원', '교수님', '출제내용'];
        const rows = data.map(item => [
            item.week,
            item.topic,
            item.professor,
            `"${item.content.replace(/"/g, '""')}"`
        ]);

        const csv = [
            headers.join(','),
            ...rows.map(row => row.join(','))
        ].join('\n');

        return csv;
    },

    /**
     * CSV 다운로드
     * @param {Array<Object>} data - 분류 데이터
     * @param {string} fileName - 파일명
     */
    downloadCSV(data, fileName = '기출문제_분류.csv') {
        const csv = this.exportToCSV(data);
        const BOM = '\uFEFF'; // 한글 깨짐 방지
        const blob = new Blob([BOM + csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
};

// 전역으로 내보내기
window.ExamClassifier = ExamClassifier;
