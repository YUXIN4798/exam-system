/* ============================================================
   Storage — LocalStorage 读写封装
   所有数据以 "exam_" 前缀存储，避免与其他站点数据冲突
   ============================================================ */

const Storage = {
  PREFIX: 'exam_',

  /** 保存答题进度（防刷新丢失的核心） */
  saveProgress(examId, data) {
    try {
      localStorage.setItem(this.PREFIX + 'progress_' + examId, JSON.stringify(data));
    } catch (e) {
      console.warn('Storage.saveProgress 失败:', e);
    }
  },

  /** 读取答题进度，没有则返回 null */
  loadProgress(examId) {
    try {
      const raw = localStorage.getItem(this.PREFIX + 'progress_' + examId);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  /** 清除某份试卷的答题进度（提交后调用） */
  clearProgress(examId) {
    localStorage.removeItem(this.PREFIX + 'progress_' + examId);
  },

  /** 保存考试历史记录，返回记录 ID */
  saveHistory(record) {
    const history = this.getHistory();
    const id = Date.now();
    history.push({ ...record, id, date: new Date().toISOString() });
    localStorage.setItem(this.PREFIX + 'history', JSON.stringify(history));
    return id;
  },

  /** 读取所有历史记录（按时间倒序） */
  getHistory() {
    try {
      const raw = localStorage.getItem(this.PREFIX + 'history');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  /** 保存自定义试卷/题库 */
  saveCustomExams(exams) {
    localStorage.setItem(this.PREFIX + 'custom_exams', JSON.stringify(exams));
  },

  getCustomExams() {
    try {
      const raw = localStorage.getItem(this.PREFIX + 'custom_exams');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  /** 获取错题汇总（从所有历史记录中提取） */
  getWrongQuestions(examIdFilter = null) {
    const history = this.getHistory();
    const wrongs = [];
    for (const record of history) {
      if (examIdFilter && record.examId !== examIdFilter) continue;
      if (record.wrongQuestions) {
        for (const wq of record.wrongQuestions) {
          wrongs.push({ ...wq, recordDate: record.date, examTitle: record.examTitle });
        }
      }
    }
    return wrongs;
  },

  /** 保存主题设置 */
  saveTheme(theme) {
    localStorage.setItem(this.PREFIX + 'theme', theme);
  },

  getTheme() {
    return localStorage.getItem(this.PREFIX + 'theme') || 'dark';
  },

  /** 保存试卷导入记录 */
  saveImportedExam(exam) {
    if (!exam.importedAt) {
      exam.importedAt = new Date().toISOString();
    }
    const exams = this.getCustomExams();
    const idx = exams.findIndex(e => e.id === exam.id);
    if (idx >= 0) {
      exams[idx] = exam;
    } else {
      exams.push(exam);
    }
    this.saveCustomExams(exams);
  },

  /** 删除单条历史记录 */
  deleteHistory(id) {
    const history = this.getHistory().filter(h => h.id !== id);
    localStorage.setItem(this.PREFIX + 'history', JSON.stringify(history));
  },

  /** 清空所有历史记录 */
  clearAllHistory() {
    localStorage.removeItem(this.PREFIX + 'history');
  },

  /** 删除自定义试卷 */
  deleteCustomExam(examId) {
    const exams = this.getCustomExams().filter(e => e.id !== examId);
    this.saveCustomExams(exams);
  },

  // ==================== 标记题目（持久化，跨会话） ====================

  /** 获取所有标记的题目 */
  getMarkedQuestions() {
    try {
      const raw = localStorage.getItem(this.PREFIX + 'marked');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  /** 添加/更新标记题目 */
  saveMarkedQuestion(questionData) {
    const marked = this.getMarkedQuestions();
    const idx = marked.findIndex(m => m.qid === questionData.qid);
    if (idx >= 0) {
      marked[idx] = { ...marked[idx], ...questionData, markedAt: new Date().toISOString() };
    } else {
      marked.push({ ...questionData, markedAt: new Date().toISOString() });
    }
    localStorage.setItem(this.PREFIX + 'marked', JSON.stringify(marked));
  },

  /** 取消标记（按题目 ID） */
  removeMarkedQuestion(qid) {
    const marked = this.getMarkedQuestions().filter(m => m.qid !== qid);
    localStorage.setItem(this.PREFIX + 'marked', JSON.stringify(marked));
  },

  /** 同步标记题目（提交试卷时调用，增删合一） */
  syncMarkedQuestions(markedList, examId) {
    const existing = this.getMarkedQuestions();
    // 先移除本次考试中不再标记的题目
    const currentQids = new Set(markedList.map(m => m.qid));
    const filtered = existing.filter(m => m.examId !== examId || currentQids.has(m.qid));
    // 再合并新标记的题目
    const now = new Date().toISOString();
    for (const item of markedList) {
      const idx = filtered.findIndex(m => m.qid === item.qid);
      if (idx >= 0) {
        filtered[idx] = { ...filtered[idx], ...item, markedAt: now };
      } else {
        filtered.push({ ...item, markedAt: now });
      }
    }
    localStorage.setItem(this.PREFIX + 'marked', JSON.stringify(filtered));
  },
};
