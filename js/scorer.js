/* ============================================================
   Scorer — 评分逻辑
   处理四种题型的判分：single / multiple / fill / text
   ============================================================ */

const Scorer = {
  /**
   * 对整份试卷评分
   * @param {Array} questions 题目列表
   * @param {Object} userAnswers 用户答案 { qid: answer }
   * @returns {{ total: number, scored: number, max: number, details: Array }}
   */
  grade(questions, userAnswers) {
    let scored = 0;
    let maxPossible = 0;
    const details = [];

    for (const q of questions) {
      const userAnswer = userAnswers[q.id];
      const correctAnswer = q.answer;
      const score = q.score || 0;

      // 简答题不参与自动评分（标记为待批阅），但分值计入总分上限
      if (q.type === 'text') {
        maxPossible += score;
        details.push({
          id: q.id,
          type: q.type,
          title: q.title,
          userAnswer,
          correctAnswer,
          score: 0,
          maxScore: score,
          isCorrect: null, // 待批阅
          verdict: 'pending',
        });
        continue;
      }

      maxPossible += score;
      let isCorrect = false;

      switch (q.type) {
        case 'single':
          // 单选题：完全匹配
          isCorrect = (userAnswer === correctAnswer);
          break;

        case 'multiple':
          // 多选题：用户选的全部正确且数量一致
          if (Array.isArray(userAnswer) && Array.isArray(correctAnswer)) {
            const sortedUser = [...userAnswer].sort();
            const sortedCorrect = [...correctAnswer].sort();
            isCorrect = sortedUser.length === sortedCorrect.length &&
                        sortedUser.every((v, i) => v === sortedCorrect[i]);
          }
          break;

        case 'fill':
          // 填空题：精确匹配（已 trim 处理）
          isCorrect = (typeof userAnswer === 'string' &&
                       userAnswer.trim().toLowerCase() ===
                       (correctAnswer != null
                        ? String(correctAnswer).trim().toLowerCase()
                        : ''));
          break;
      }

      if (isCorrect) scored += score;

      details.push({
        id: q.id,
        type: q.type,
        title: q.title,
        userAnswer,
        correctAnswer,
        score: isCorrect ? score : 0,
        maxScore: score,
        isCorrect,
        verdict: isCorrect ? 'correct' : 'wrong',
      });
    }

    return {
      total: scored,
      scored,
      max: maxPossible,
      details,
      correctCount: details.filter(d => d.isCorrect === true).length,
      wrongCount: details.filter(d => d.isCorrect === false).length,
      pendingCount: details.filter(d => d.verdict === 'pending').length,
      rate: maxPossible > 0 ? Math.round((scored / maxPossible) * 100) : 0,
    };
  },

  /** 提取错题列表 */
  getWrongQuestions(gradeResult) {
    return gradeResult.details
      .filter(d => d.verdict === 'wrong')
      .map(d => ({
        questionId: d.id,
        type: d.type,
        title: d.title,
        userAnswer: d.userAnswer,
        correctAnswer: d.correctAnswer,
      }));
  },
};
