/* ============================================================
   App — 主应用入口
   视图路由 / 试卷列表 / 答题 / 成绩 / 历史 / 错题本 / 导入
   ============================================================ */

// ==================== 全局状态 ====================
const AppState = {
  view: 'home',           // home | list | doing | result | history | wrongbook
  currentExam: null,      // 当前作答的试卷对象
  userAnswers: {},        // { qid: answer }
  markedQuestions: new Set(), // 被标记的题目 ID
  currentIndex: 0,        // 当前题目索引
  timer: null,            // ExamTimer 实例
  timerRemaining: 0,      // 剩余秒数（恢复用）
  gradeResult: null,      // 评分结果
};

// 预设试卷（内嵌在代码中的示例，同时也支持从 data/ 文件夹加载）
const PRESET_EXAMS = [
  { id: 'exam_web', file: 'data/exam_web.json', title: 'Web前端基础测试', builtin: true, createdAt: '2026-06-01' },
  { id: 'exam_network', file: 'data/exam_network.json', title: '计算机网络基础', builtin: true, createdAt: '2026-06-01' },
];

// DOM 缓存
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ==================== 初始化 ====================
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initToastContainer();
  initHeaderInfo();
  loadExamList();
  setupEventDelegation();
  setupFileImport();
  setupBackToTop();
  navigate('home');
});

// ==================== 主题 ====================
function initTheme() {
  const theme = Storage.getTheme();
  document.documentElement.setAttribute('data-theme', theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  Storage.saveTheme(next);
}

// ==================== Toast 提示 ====================
let toastContainer = null;

function initToastContainer() {
  toastContainer = document.createElement('div');
  toastContainer.className = 'toast-container';
  document.body.appendChild(toastContainer);
}

function showToast(message, type = 'info') {
  if (!toastContainer) initToastContainer();
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.innerHTML = `<span>${icons[type] || ''}</span><span>${message}</span>`;
  toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('toast--removing');
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// ==================== 顶栏信息（时间 / 天气 / 资讯） ====================

/** 更新时间显示 */
function updateHeaderTime() {
  const el = document.getElementById('header-time');
  if (!el) return;
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  el.textContent = `${h}:${m}:${s}`;
}

/** 获取天气（Open-Meteo 免费 API，天津坐标），失败则静默 */
async function fetchWeather() {
  try {
    const resp = await fetch('https://api.open-meteo.com/v1/forecast?latitude=39.34&longitude=117.36&current_weather=true');
    if (!resp.ok) return;
    const data = await resp.json();
    const w = data.current_weather;
    const temp = Math.round(w.temperature);
    const code = w.weathercode;
    const icons = { 0: '☀️', 1: '🌤️', 2: '⛅', 3: '☁️', 45: '🌫️', 51: '🌦️', 61: '🌧️', 80: '🌧️' };
    const icon = icons[code] || '🌡️';
    const el = document.getElementById('header-weather');
    if (el) el.textContent = `${icon} ${temp}°C 天津`;
  } catch { /* 静默失败 */ }
}

/** 初始化资讯滚动 */
function initNewsTicker() {
  const el = document.getElementById('news-content');
  if (!el) return;
  const news = [
    { title: '多地高校探索用实践成果申请学位「新评价方式」', url: 'https://news.cctv.com/edu/' },
    { title: '教育部：中国已建成世界上规模最大的教育体系', url: 'https://tv.cctv.com/2023/07/07/VIDEBbyrvFUXaBzmbb3trMY4230707.shtml' },
    { title: '毕业季来临 不少家长被精准「电话轰炸」', url: 'https://edu.cctv.com' },
    { title: '山东威海爱国主义教育进校园 厚植少年家国情怀', url: 'https://edu.cctv.com' },
    { title: '记录语言新变化 第13版《新华字典》正式发布', url: 'https://edu.cctv.com' },
    { title: '2026年国家教学成果奖评审启动', url: 'https://edu.cctv.com' },
    { title: '教育部：2035年全面普及学前三年教育', url: 'https://tv.cctv.com/2018/12/01/VIDEFeObNYiIoBHU3EwZBD0h181201.shtml' },
    { title: '高校示范微党课展播 · 五育教育展播', url: 'https://edu.cctv.com' },
  ];
  // 渲染两遍实现无缝循环
  const links = news.map(n => `<a href="${n.url}" target="_blank" rel="noopener">${n.title}</a>`).join(' · ');
  el.innerHTML = links + ' · ' + links;
}

function initHeaderInfo() {
  updateHeaderTime();
  setInterval(updateHeaderTime, 1000);
  fetchWeather();
  initNewsTicker();
}

// ==================== 视图路由 ====================
function navigate(view, data = null) {
  // 离开答题页时清理键盘监听和计时器
  if (AppState.view === 'doing' && view !== 'doing') {
    document.removeEventListener('keydown', handleKeyboard);
    if (AppState.timer) AppState.timer.stop();
  }
  AppState.view = view;
  if (data) Object.assign(AppState, data);

  // 隐藏所有页面
  ['home-page', 'list-page', 'doing-page', 'result-page', 'history-page', 'wrongbook-page', 'questionbank-page', 'marked-page'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });

  // 显示目标页面
  const pageMap = {
    home: 'home-page',
    list: 'list-page',
    doing: 'doing-page',
    result: 'result-page',
    history: 'history-page',
    wrongbook: 'wrongbook-page',
    questionbank: 'questionbank-page',
    marked: 'marked-page',
  };
  const targetPage = document.getElementById(pageMap[view]);
  if (targetPage) {
    targetPage.classList.remove('hidden');
    // 添加页面过渡动画
    targetPage.classList.remove('page-section');
    void targetPage.offsetWidth; // 强制回流，重启动画
    targetPage.classList.add('page-section');
  }

  // 答题页显示键盘提示，其他页面隐藏
  updateKbdHint(view === 'doing');

  switch (view) {
    case 'home':     renderHomePage(); break;
    case 'list':     loadExamList(); break;
    case 'doing':    renderDoingPage(); break;
    case 'result':   renderResultPage(); break;
    case 'history':  renderHistoryPage(); break;
    case 'wrongbook': renderWrongBookPage(); break;
    case 'questionbank': renderQuestionBankPage(); break;
    case 'marked':    renderMarkedPage(); break;
  }

  window.scrollTo(0, 0);
}

// ==================== 首页 ====================
function renderHomePage() {
  const page = document.getElementById('home-page');
  if (page) page.classList.remove('hidden');
  populateHomeStats();
}

/** 填充首页统计数据 */
function populateHomeStats() {
  const history = Storage.getHistory();

  // 已完成考试数
  const examCount = history.length;
  animateStatCount('stat-exams', examCount);

  // 题库总量（预设 + 自定义）
  const customExams = Storage.getCustomExams();
  let totalQuestions = 0;
  for (const preset of PRESET_EXAMS) {
    if (preset.questionCount) totalQuestions += preset.questionCount;
  }
  for (const ce of customExams) {
    if (ce.questionCount) totalQuestions += ce.questionCount;
  }
  // 如果预设还没加载完，至少显示已知数量
  if (totalQuestions === 0) {
    // 异步获取
    countAllQuestions().then(n => animateStatCount('stat-questions', n));
  } else {
    animateStatCount('stat-questions', totalQuestions);
  }

  // 平均得分
  const scored = history.filter(h => h.rate !== undefined && h.rate !== null);
  if (scored.length > 0) {
    const avg = Math.round(scored.reduce((s, h) => s + h.rate, 0) / scored.length);
    animateStatCount('stat-avg', avg, '%');
  } else {
    const el = document.getElementById('stat-avg');
    if (el) el.textContent = '--';
  }

  // 错题数
  const wrongCount = Storage.getWrongQuestions().length;
  animateStatCount('stat-wrong', wrongCount);
}

/** 异步统计所有预设试卷题目数 */
async function countAllQuestions() {
  let count = 0;
  for (const preset of PRESET_EXAMS) {
    try {
      const resp = await fetch(preset.file);
      if (resp.ok) {
        const data = await resp.json();
        if (data.questions) count += data.questions.length;
      }
    } catch { /* skip */ }
  }
  const customExams = Storage.getCustomExams();
  for (const ce of customExams) {
    if (ce.questionCount) count += ce.questionCount;
  }
  return count;
}

/** 数字滚动动画 */
function animateStatCount(elementId, target, suffix = '') {
  const el = document.getElementById(elementId);
  if (!el) return;
  if (target === 0) { el.textContent = '0' + suffix; return; }

  const duration = 800;
  const startTime = performance.now();
  const startVal = 0;

  function tick(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    // ease-out cubic
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = Math.round(startVal + (target - startVal) * eased);
    el.textContent = current + suffix;
    if (progress < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

// ==================== 试卷加载 ====================
async function loadExamList() {
  const savedExams = Storage.getCustomExams();
  const container = document.getElementById('exam-list');
  const listPage = document.getElementById('list-page');
  if (listPage) listPage.classList.remove('hidden');

  // 先展示预设试卷
  let allExams = [...PRESET_EXAMS];

  // 先展示骨架屏加载中
  container.innerHTML = Array.from({ length: 3 }, () => '<div class="card skeleton skeleton--card"></div>').join('');

  // 尝试从预设 JSON 文件加载
  for (const preset of PRESET_EXAMS) {
    try {
      const resp = await fetch(preset.file);
      if (resp.ok) {
        const data = await resp.json();
        preset._data = data;
        preset.questionCount = data.questions ? data.questions.length : 0;
        preset.timeLimit = data.timeLimit || 0;
      }
    } catch {
      // 预设文件加载失败，跳过
      preset.questionCount = 0;
      preset.timeLimit = 0;
    }
  }

  // 合并用户导入的试卷
  for (const saved of savedExams) {
    const exists = allExams.find(e => e.id === saved.id);
    if (exists) {
      exists._data = saved;
      exists.questionCount = saved.questions ? saved.questions.length : 0;
      exists.timeLimit = saved.timeLimit || 0;
      exists.title = saved.title;
      exists.createdAt = saved.importedAt || exists.createdAt;
    } else {
      allExams.push({
        id: saved.id,
        title: saved.title,
        questionCount: saved.questions ? saved.questions.length : 0,
        timeLimit: saved.timeLimit || 0,
        _data: saved,
        builtin: false,
        createdAt: saved.importedAt,
      });
    }
  }

  if (allExams.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__icon">📋</div>
        <div class="empty-state__title">还没有试卷</div>
        <div class="empty-state__desc">请导入 JSON 试卷文件或加载预设试卷</div>
      </div>`;
    return;
  }

  container.innerHTML = allExams.map(e => `
    <div class="card exam-card" data-exam-id="${e.id}">
      <div class="exam-card__info">
        <h3>
          ${e.title}
          <span class="exam-card__badge ${e.builtin ? 'exam-card__badge--builtin' : 'exam-card__badge--imported'}">
            ${e.builtin ? '预设' : '导入'}
          </span>
        </h3>
        <div class="exam-card__meta">
          <span>📝 ${e.questionCount || '?'} 题</span>
          ${e.timeLimit ? `<span>⏱ ${Math.floor(e.timeLimit / 60)} 分钟</span>` : ''}
          ${e.createdAt ? `<span>📅 ${formatDate(e.createdAt)}</span>` : ''}
        </div>
      </div>
      <div class="exam-card__actions">
        <button class="btn btn-sm btn-secondary exam-preview-btn" data-exam-id="${e.id}">👁 预览</button>
        <button class="btn btn-sm btn-secondary exam-edit-btn" data-exam-id="${e.id}">✏️ 编辑</button>
        <button class="btn btn-sm btn-primary exam-start-btn" data-exam-id="${e.id}">▶ 开始答题</button>
        <button class="btn btn-sm btn-secondary export-exam-btn" data-export-id="${e.id}" title="导出为JSON">📥</button>
        ${!e.builtin ? `<button class="btn-delete" data-delete-exam="${e.id}" title="删除试卷">🗑</button>` : ''}
      </div>
    </div>
  `).join('');
}

// 根据 examId 获取试卷数据
function getExamData(examId) {
  // 先查预设
  const preset = PRESET_EXAMS.find(p => p.id === examId);
  if (preset && preset._data) return preset._data;

  // 再查用户导入的
  const saved = Storage.getCustomExams().find(e => e.id === examId);
  return saved || null;
}

// ==================== 答题页 ====================
async function startExam(examId) {
  let exam = getExamData(examId);

  // 预设试卷数据可能尚未 fetch 完成，尝试按需加载
  if (!exam) {
    const preset = PRESET_EXAMS.find(p => p.id === examId);
    if (preset) {
      try {
        const resp = await fetch(preset.file);
        if (resp.ok) {
          exam = await resp.json();
          preset._data = exam;
          preset.questionCount = exam.questions ? exam.questions.length : 0;
          preset.timeLimit = exam.timeLimit || 0;
        }
      } catch { /* 加载失败，下方会报错 */ }
    }
  }

  if (!exam || !exam.questions || exam.questions.length === 0) {
    showToast('试卷数据加载失败', 'error');
    return;
  }

  // 检查是否有暂存的进度
  const savedProgress = Storage.loadProgress(examId);
  const hasAnswers = savedProgress && savedProgress.answers && Object.keys(savedProgress.answers).length > 0;
  const resume = hasAnswers
    ? await Modal.confirm({
        title: '恢复进度',
        body: `检测到上次未完成的答题进度<br>（已答 ${Object.keys(savedProgress.answers).length} / ${exam.questions.length} 题）<br><br>是否继续上次的进度？`,
        confirmText: '继续答题',
        cancelText: '重新开始',
        type: 'info',
      })
    : false;

  AppState.currentExam = exam;
  AppState.userAnswers = resume ? savedProgress.answers : {};
  AppState.markedQuestions = resume ? new Set(savedProgress.marked || []) : new Set();

  // 合并持久化存储中属于本试卷的标记题目（按 examId 隔离防止跨卷 qid 冲突）
  const persistentMarked = Storage.getMarkedQuestions();
  for (const pm of persistentMarked) {
    if (pm.examId === examId) AppState.markedQuestions.add(pm.qid);
  }
  AppState.currentIndex = resume ? (savedProgress.currentIndex || 0) : 0;
  const timeLimit = exam.timeLimit || 1800;
  AppState.timerRemaining = resume ? Math.max(0, timeLimit - (savedProgress.elapsed || 0)) : timeLimit;

  // 清除旧的计时器
  if (AppState.timer) AppState.timer.stop();

  navigate('doing');
}

function renderDoingPage() {
  const exam = AppState.currentExam;
  if (!exam || !exam.questions || exam.questions.length === 0) return;

  const page = document.getElementById('doing-page');
  const totalQuestions = exam.questions.length;

  page.innerHTML = `
    <div class="breadcrumb">
      <button class="btn btn-sm btn-secondary" data-nav="list">← 返回列表</button>
      <span style="margin-left:4px;">${exam.title}</span>
    </div>

    <div class="timer-bar" id="timer-bar">
      <span>⏱ 剩余时间</span>
      <span class="timer-bar__time" id="timer-display">--:--</span>
      <button class="btn btn-sm btn-secondary" id="mark-btn">⭐ 标记本题</button>
    </div>

    <div class="exam-doing-layout">
      <!-- 侧边栏：题目导航 -->
      <aside class="question-nav">
        <div class="question-nav__grid" id="question-nav-grid">
          ${exam.questions.map((q, i) => {
            let cls = '';
            if (i === AppState.currentIndex) cls = 'question-nav__item--active';
            else if (AppState.userAnswers[q.id] !== undefined) cls = 'question-nav__item--answered';
            if (AppState.markedQuestions.has(q.id)) cls += ' question-nav__item--marked';
            return `<button class="question-nav__item ${cls}" data-qindex="${i}">${i + 1}</button>`;
          }).join('')}
        </div>
        <div class="question-nav__legend">
          <span>● 已答</span><span>○ 未答</span><span>⭐ 标记</span>
        </div>
      </aside>

      <!-- 题目区 -->
      <main>
        <div id="question-area"></div>

        <div class="question-actions">
          <div class="question-actions__nav">
            <button class="btn btn-sm btn-secondary" id="prev-btn" ${AppState.currentIndex === 0 ? 'disabled' : ''}>← 上一题</button>
            <button class="btn btn-sm btn-secondary" id="next-btn" ${AppState.currentIndex >= totalQuestions - 1 ? 'disabled' : ''}>下一题 →</button>
          </div>
          <span class="text-muted" id="progress-text">${AppState.currentIndex + 1} / ${totalQuestions}</span>
          <button class="btn btn-primary" id="submit-btn">📩 提交答卷</button>
        </div>
      </main>
    </div>
  `;

  renderCurrentQuestion();
  startTimer();
  bindDoingEvents(exam);
}

/** 渲染当前题目 */
function renderCurrentQuestion() {
  const area = document.getElementById('question-area');
  if (!area) return;

  const exam = AppState.currentExam;
  if (!exam || !exam.questions || AppState.currentIndex >= exam.questions.length) return;
  const q = exam.questions[AppState.currentIndex];
  const userAnswer = AppState.userAnswers[q.id];

  // 题型中文名
  const typeNames = { single: '单选题', multiple: '多选题', fill: '填空题', text: '简答题' };

  let answerHTML = '';

  switch (q.type) {
    case 'single':
      answerHTML = `
        <ul class="options-list">
          ${(q.options || []).map((opt, i) => `
            <li class="option-item ${userAnswer === i ? 'option-item--selected' : ''}"
                data-opt-index="${i}">
              <input type="radio" class="option-radio" name="q_${q.id}"
                     ${userAnswer === i ? 'checked' : ''} tabindex="-1">
              <span class="option-label">${String.fromCharCode(65 + i)}</span>
              <span class="option-text">${escapeHtml(opt.replace(/^[A-D][.、\s]+/, ''))}</span>
            </li>
          `).join('')}
        </ul>`;
      break;

    case 'multiple':
      answerHTML = `
        <ul class="options-list">
          ${(q.options || []).map((opt, i) => `
            <li class="option-item ${Array.isArray(userAnswer) && userAnswer.includes(i) ? 'option-item--selected' : ''}"
                data-opt-index="${i}">
              <input type="checkbox" class="option-radio" name="q_${q.id}"
                     ${Array.isArray(userAnswer) && userAnswer.includes(i) ? 'checked' : ''} tabindex="-1">
              <span class="option-label">${String.fromCharCode(65 + i)}</span>
              <span class="option-text">${escapeHtml(opt.replace(/^[A-D][.、\s]+/, ''))}</span>
            </li>
          `).join('')}
        </ul>`;
      break;

    case 'fill':
      answerHTML = `
        <div class="answer-input">
          <input type="text" class="input" id="fill-input"
                 autocomplete="off"
                 placeholder="请输入你的答案..."
                 value="${escapeHtml(userAnswer || '')}">`;
      break;

    case 'text':
      answerHTML = `
        <div class="answer-input">
          <textarea class="textarea" id="text-input" rows="4"
                    autocomplete="off"
                    placeholder="请输入你的回答...">${escapeHtml(userAnswer || '')}</textarea>`;
      break;
  }

  area.innerHTML = `
    <div class="card question-card">
      <div class="question-card__header">
        <span class="question-card__number">第 ${AppState.currentIndex + 1} 题</span>
        <span class="question-card__type">${typeNames[q.type] || q.type}</span>
        <span class="question-card__score">${q.score || 0} 分</span>
      </div>
      <div class="question-card__title">${q.title}</div>
      ${answerHTML}
    </div>
  `;

  // 更新进度文字
  const progressEl = document.getElementById('progress-text');
  if (progressEl) {
    progressEl.textContent = `${AppState.currentIndex + 1} / ${exam.questions.length}`;
  }

  // 更新导航高亮
  const navItems = $$('.question-nav__item');
  navItems.forEach((item, i) => {
    item.classList.remove('question-nav__item--active');
    if (i === AppState.currentIndex) item.classList.add('question-nav__item--active');
  });

  // 更新上一题/下一题按钮状态
  updateNavButtons();

  // 更新标记按钮文字
  const markBtn = document.getElementById('mark-btn');
  if (markBtn) {
    markBtn.textContent = AppState.markedQuestions.has(q.id) ? '⭐ 取消标记' : '☆ 标记本题';
  }

  // 同步导航网格（确保已答/未答状态正确）
  updateNavGrid();
}

/** 启动计时器 */
function startTimer() {
  if (AppState.timer) AppState.timer.stop();

  const display = document.getElementById('timer-display');
  const bar = document.getElementById('timer-bar');

  const timeLimit = AppState.currentExam.timeLimit || 1800;

  AppState.timer = new ExamTimer(
    timeLimit,
    ({ remaining, minutes, seconds }) => {
      if (!display) return;
      const mins = String(minutes).padStart(2, '0');
      const secs = String(seconds).padStart(2, '0');
      display.textContent = `${mins}:${secs}`;

      // 时间警告
      display.classList.remove('timer-bar__time--warning', 'timer-bar__time--danger');
      if (bar) bar.style.borderColor = '';
      if (remaining <= 60) { // ≤1 分钟
        display.classList.add('timer-bar__time--danger');
        if (bar) bar.style.borderColor = 'var(--danger)';
      } else if (remaining <= 300) { // ≤5 分钟
        display.classList.add('timer-bar__time--warning');
        if (bar) bar.style.borderColor = 'var(--warning)';
      }

      AppState.timerRemaining = remaining;
    },
    () => {
      // 时间到，自动提交
      Modal.alert('时间到', '考试时间已结束，系统将自动提交你的答卷。', 'info')
        .then(() => submitExam());
    },
    timeLimit - AppState.timerRemaining // 已流逝的秒数（AppState.timerRemaining 已在 startExam 中兜底）
  );

  AppState.timer.start();
}

/** 保存当前进度到 LocalStorage */
function saveProgress() {
  if (!AppState.currentExam) return;
  Storage.saveProgress(AppState.currentExam.id, {
    answers: AppState.userAnswers,
    marked: [...AppState.markedQuestions],
    currentIndex: AppState.currentIndex,
    elapsed: AppState.timer ? AppState.timer.getElapsed() : 0,
    savedAt: new Date().toISOString(),
  });
}

/** 绑定答题页事件 */
function bindDoingEvents(exam) {
  // 使用事件委托，避免重复绑定

  // 上一题 / 下一题
  document.getElementById('prev-btn')?.addEventListener('click', () => {
    if (AppState.currentIndex > 0) {
      saveCurrentAnswer();
      AppState.currentIndex--;
      renderCurrentQuestion();
      saveProgress();
    }
  });

  document.getElementById('next-btn')?.addEventListener('click', () => {
    if (AppState.currentIndex < exam.questions.length - 1) {
      saveCurrentAnswer();
      AppState.currentIndex++;
      renderCurrentQuestion();
      saveProgress();
    }
  });

  // 标记按钮
  document.getElementById('mark-btn')?.addEventListener('click', () => {
    const q = exam.questions[AppState.currentIndex];
    if (AppState.markedQuestions.has(q.id)) {
      AppState.markedQuestions.delete(q.id);
    } else {
      AppState.markedQuestions.add(q.id);
    }
    renderCurrentQuestion();
    updateNavGrid();
    saveProgress();
  });

  // 提交按钮
  document.getElementById('submit-btn')?.addEventListener('click', async () => {
    saveCurrentAnswer(); // 先保存当前答案

    const total = exam.questions.length;
    const answered = Object.keys(AppState.userAnswers).length;
    const unmarked = total - answered;

    const confirmed = await Modal.confirm({
      title: '确认提交',
      body: `
        <p>📝 总题数：<strong>${total}</strong> 题</p>
        <p>✅ 已作答：<strong>${answered}</strong> 题</p>
        <p>⚠️ 未作答：<strong>${unmarked}</strong> 题</p>
        <br><p>提交后将无法修改，确定要提交吗？</p>`,
      confirmText: '确定提交',
      cancelText: '继续检查',
      type: 'info',
    });

    if (confirmed) submitExam();
  });

  // 题目区域交互（事件委托）
  document.getElementById('question-area')?.addEventListener('click', (e) => {
    const optionItem = e.target.closest('.option-item');
    if (!optionItem) return;

    const q = exam.questions[AppState.currentIndex];
    const optIndex = parseInt(optionItem.dataset.optIndex);

    if (q.type === 'single') {
      AppState.userAnswers[q.id] = optIndex;
    } else if (q.type === 'multiple') {
      // 多选题：切换选中
      let answers = AppState.userAnswers[q.id];
      if (!Array.isArray(answers)) answers = [];
      if (answers.includes(optIndex)) {
        answers = answers.filter(i => i !== optIndex);
      } else {
        answers = [...answers, optIndex].sort();
      }
      if (answers.length > 0) {
        AppState.userAnswers[q.id] = answers;
      } else {
        delete AppState.userAnswers[q.id];
      }
    }

    renderCurrentQuestion();
    updateNavGrid();
    saveProgress();
  });

  // 填空/简答输入 — 答案立即保存，LocalStorage 延迟写入避免竞态
  const debouncedSaveProgress = debounce(() => saveProgress(), 400);

  document.getElementById('question-area')?.addEventListener('input', (e) => {
    if (!e.target.matches('#fill-input, #text-input')) return;
    const exam = AppState.currentExam;
    const q = exam?.questions[AppState.currentIndex];
    if (!q) return;
    const val = e.target.value.trim();
    if (val) AppState.userAnswers[q.id] = val;
    else delete AppState.userAnswers[q.id];
    updateNavGrid();
    debouncedSaveProgress();
  });

  // 题目导航点击
  document.getElementById('question-nav-grid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.question-nav__item');
    if (!btn) return;
    saveCurrentAnswer();
    AppState.currentIndex = parseInt(btn.dataset.qindex);
    renderCurrentQuestion();
    saveProgress();
  });

  // 面包屑导航
  document.querySelector('[data-nav="list"]')?.addEventListener('click', (e) => {
    e.preventDefault();
    if (AppState.timer) AppState.timer.stop();
    saveProgress();
    navigate('list');
  });

  // 键盘快捷键
  document.removeEventListener('keydown', handleKeyboard);
  document.addEventListener('keydown', handleKeyboard);
}

/** 键盘快捷键 */
function handleKeyboard(e) {
  if (AppState.view !== 'doing') return;
  // 在输入框内不触发快捷键
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

  const q = AppState.currentExam?.questions[AppState.currentIndex];
  if (!q) return;

  switch (e.key) {
    case 'ArrowLeft':
      if (AppState.currentIndex > 0) {
        saveCurrentAnswer();
        AppState.currentIndex--;
        renderCurrentQuestion();
        saveProgress();
      }
      break;
    case 'ArrowRight':
      if (AppState.currentIndex < AppState.currentExam.questions.length - 1) {
        saveCurrentAnswer();
        AppState.currentIndex++;
        renderCurrentQuestion();
        saveProgress();
      }
      break;
    case 'm':
    case 'M':
      // 标记/取消标记
      if (AppState.markedQuestions.has(q.id)) {
        AppState.markedQuestions.delete(q.id);
      } else {
        AppState.markedQuestions.add(q.id);
      }
      renderCurrentQuestion();
      updateNavGrid();
      saveProgress();
      break;
    default:
      // 单选/多选：按 1/2/3/4 选 A/B/C/D
      if (['1', '2', '3', '4'].includes(e.key)) {
        const idx = parseInt(e.key) - 1;
        if ((q.type === 'single' || q.type === 'multiple') && idx < (q.options || []).length) {
          if (q.type === 'single') {
            AppState.userAnswers[q.id] = idx;
          } else {
            let answers = AppState.userAnswers[q.id];
            if (!Array.isArray(answers)) answers = [];
            if (answers.includes(idx)) {
              answers = answers.filter(i => i !== idx);
            } else {
              answers = [...answers, idx].sort();
            }
            if (answers.length > 0) {
              AppState.userAnswers[q.id] = answers;
            } else {
              delete AppState.userAnswers[q.id];
            }
          }
          renderCurrentQuestion();
          updateNavGrid();
          saveProgress();
        }
      }
  }
}

/** 导航区切换前保存当前题目答案 */
function saveCurrentAnswer() {
  // 单选/多选：答案已通过 click 事件实时保存
  // 填空/简答：通过 input 事件实时保存
  // 这个函数主要确保切换题目前填空/简答的当前值被保存
  const q = AppState.currentExam?.questions[AppState.currentIndex];
  if (!q) return;

  if (q.type === 'fill') {
    const input = document.getElementById('fill-input');
    if (input) {
      const val = input.value.trim();
      if (val) AppState.userAnswers[q.id] = val;
      else delete AppState.userAnswers[q.id];
    }
  } else if (q.type === 'text') {
    const textarea = document.getElementById('text-input');
    if (textarea) {
      const val = textarea.value.trim();
      if (val) AppState.userAnswers[q.id] = val;
      else delete AppState.userAnswers[q.id];
    }
  }
}

/** 更新题目导航高亮 */
function updateNavGrid() {
  const exam = AppState.currentExam;
  if (!exam) return;
  const buttons = $$('.question-nav__item');
  buttons.forEach((btn, i) => {
    const q = exam.questions[i];
    btn.classList.remove('question-nav__item--answered');
    btn.classList.remove('question-nav__item--marked');
    if (AppState.userAnswers[q.id] !== undefined && AppState.userAnswers[q.id] !== '') {
      btn.classList.add('question-nav__item--answered');
    }
    if (AppState.markedQuestions.has(q.id)) {
      btn.classList.add('question-nav__item--marked');
    }
  });
}

/** 上一题/下一题按钮状态 */
function updateNavButtons() {
  const prev = document.getElementById('prev-btn');
  const next = document.getElementById('next-btn');
  const exam = AppState.currentExam;
  if (!exam) return;
  if (prev) prev.disabled = AppState.currentIndex === 0;
  if (next) next.disabled = AppState.currentIndex >= exam.questions.length - 1;
}

// ==================== 提交与评分 ====================
async function submitExam() {
  if (AppState.timer) AppState.timer.stop();

  saveCurrentAnswer();

  const exam = AppState.currentExam;
  const gradeResult = Scorer.grade(exam.questions, AppState.userAnswers);

  // 保存到历史记录（含用户答案用于后续查看详情）
  const wrongQs = Scorer.getWrongQuestions(gradeResult);
  AppState.lastHistoryId = Storage.saveHistory({
    examId: exam.id,
    examTitle: exam.title,
    totalScore: gradeResult.total,
    maxScore: gradeResult.max,
    correctCount: gradeResult.correctCount,
    wrongCount: gradeResult.wrongCount,
    pendingCount: gradeResult.pendingCount,
    rate: gradeResult.rate,
    totalQuestions: exam.questions.length,
    wrongQuestions: wrongQs,
    userAnswers: AppState.userAnswers,
    detailResults: gradeResult.details,
  });

  // 同步标记的题目到持久化存储
  if (AppState.markedQuestions.size > 0) {
    const markedData = [];
    for (const qid of AppState.markedQuestions) {
      const q = exam.questions.find(q => q.id === qid);
      if (q) {
        markedData.push({
          qid: q.id,
          title: q.title,
          type: q.type,
          options: q.options || null,
          answer: q.answer || null,
          score: q.score || 0,
          examTitle: exam.title,
          examId: exam.id,
        });
      }
    }
    if (markedData.length > 0) Storage.syncMarkedQuestions(markedData, exam.id);
  } else {
    // 如果本次取消了所有标记，清除该试卷在持久化存储中的标记
    Storage.syncMarkedQuestions([], exam.id);
  }

  // 清除答题进度
  Storage.clearProgress(exam.id);

  AppState.gradeResult = gradeResult;
  navigate('result');

  // 高分庆祝
  if (gradeResult.rate >= 90) {
    setTimeout(() => launchConfetti(), 400);
  }
}

// ==================== 简答题手动批阅 ====================

/** 弹出批阅弹窗，让老师/用户给简答题打分 */
async function reviewTextQuestion(index) {
  const detail = AppState.gradeResult.details[index];
  if (!detail || detail.type !== 'text' || detail.verdict !== 'pending') return;

  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal" style="border-top: 3px solid var(--accent); max-width: 520px;">
        <div class="modal__title">✏️ 批阅简答题</div>
        <div class="modal__body">
          <div style="margin-bottom: 12px;">
            <strong>第 ${index + 1} 题：</strong>${escapeHtml(detail.title)}
          </div>
          <div style="margin-bottom: 12px; padding: 10px; background: var(--bg-input); border-radius: 8px; max-height: 120px; overflow-y: auto;">
            <strong>学生答案：</strong><br>${escapeHtml(String(detail.userAnswer || '')) || '<em style="color:var(--text-muted)">未作答</em>'}
          </div>
          <div style="margin-bottom: 16px; padding: 10px; background: rgba(46,204,113,0.08); border-radius: 8px; max-height: 120px; overflow-y: auto;">
            <strong>参考答案：</strong><br>${escapeHtml(typeof detail.correctAnswer === 'string' ? detail.correctAnswer : '')}
          </div>
          <div>
            <strong>得分（0~${detail.maxScore} 分）：</strong>
            <input type="number" class="input review-score-input"
                   min="0" max="${detail.maxScore}" value="0"
                   style="width: 100px; margin-top: 8px;" autofocus>
          </div>
        </div>
        <div class="modal__actions">
          <button class="btn btn-secondary modal-cancel">取消</button>
          <button class="btn btn-primary modal-confirm">✅ 确认批阅</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    setTimeout(() => overlay.querySelector('.review-score-input')?.focus(), 100);

    const close = (confirmed) => {
      if (!confirmed) { overlay.remove(); resolve(null); return; }
      const input = overlay.querySelector('.review-score-input');
      const score = Math.min(Math.max(parseInt(input?.value) || 0, 0), detail.maxScore);
      overlay.remove();
      resolve(score);
    };

    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(false); });
    overlay.querySelector('.modal-cancel').addEventListener('click', () => close(false));
    overlay.querySelector('.modal-confirm').addEventListener('click', () => close(true));

    const onKey = (e) => {
      if (e.key === 'Escape') { close(false); document.removeEventListener('keydown', onKey); }
      if (e.key === 'Enter') { close(true); document.removeEventListener('keydown', onKey); }
    };
    document.addEventListener('keydown', onKey);
  });
}

/** 重新计算 AppState.gradeResult 的总分、正确率等 */
function recalcGradeResult() {
  const details = AppState.gradeResult.details;
  let scored = 0;
  for (const d of details) {
    if (d.score > 0) scored += d.score;
  }
  const correctCount = details.filter(d => d.verdict === 'correct' || d.verdict === 'manual').length;
  const wrongCount = details.filter(d => d.verdict === 'wrong').length;
  const pendingCount = details.filter(d => d.verdict === 'pending').length;
  const max = AppState.gradeResult.max;
  const rate = max > 0 ? Math.round((scored / max) * 100) : 0;

  Object.assign(AppState.gradeResult, {
    total: scored, scored,
    correctCount, wrongCount, pendingCount, rate,
  });
}

/** 将批阅结果同步写入 Storage 历史记录（按记录 ID 精确定位） */
function updateHistoryAfterReview() {
  if (!AppState.lastHistoryId) return;
  const history = Storage.getHistory();
  const record = history.find(h => h.id === AppState.lastHistoryId);
  if (!record || !record.detailResults) return;
  record.detailResults = AppState.gradeResult.details;
  record.totalScore = AppState.gradeResult.total;
  record.correctCount = AppState.gradeResult.correctCount;
  record.wrongCount = AppState.gradeResult.wrongCount;
  record.pendingCount = AppState.gradeResult.pendingCount;
  record.rate = AppState.gradeResult.rate;
  localStorage.setItem(Storage.PREFIX + 'history', JSON.stringify(history));
}

// ==================== 结果页 ====================
// ==================== 结果页 ====================

/** 数字滚动动画 */
function animateCountUp(el, target, duration = 900) {
  const start = performance.now();
  const step = (now) => {
    const p = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - p, 3); // easeOutCubic
    el.textContent = Math.round(eased * target);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderResultPage() {
  const result = AppState.gradeResult;
  const exam = AppState.currentExam;
  if (!result || !exam) return;

  const page = document.getElementById('result-page');

  const rateEmoji = result.rate >= 90 ? '🎉' : result.rate >= 70 ? '👍' : result.rate >= 50 ? '📚' : '💪';

  // 分数颜色
  const scoreColor = result.rate >= 60 ? 'var(--accent)' : 'var(--danger)';

  page.innerHTML = `
    <div class="breadcrumb">
      <button class="btn btn-sm btn-secondary" data-nav="list">← 返回列表</button>
      <span style="margin-left:4px;">${exam.title} · 成绩</span>
    </div>
    <div class="result-header">
      <div class="result-score" style="background: linear-gradient(135deg, ${scoreColor}, ${result.rate >= 60 ? '#ff6b81' : '#c0392b'}); -webkit-background-clip: text; -webkit-text-fill-color: transparent;" id="score-display">0</div>
      <div style="font-size: 1.5rem;">${rateEmoji}</div>
      <div class="result-summary">
        ${exam.title} ｜ 总分 ${result.max} 分 ｜ 正确率 ${result.rate}%
      </div>
    </div>

    <div class="stats-grid">
      <div class="card stat-card">
        <div class="stat-card__value" style="color: var(--success)">${result.correctCount}</div>
        <div class="stat-card__label">✅ 正确</div>
      </div>
      <div class="card stat-card">
        <div class="stat-card__value" style="color: var(--danger)">${result.wrongCount}</div>
        <div class="stat-card__label">❌ 错误</div>
      </div>
      ${result.pendingCount > 0 ? `
      <div class="card stat-card">
        <div class="stat-card__value" style="color: var(--warning)">${result.pendingCount}</div>
        <div class="stat-card__label">⏳ 待批阅</div>
      </div>` : ''}
      <div class="card stat-card">
        <div class="stat-card__value">${result.rate}%</div>
        <div class="stat-card__label">📊 正确率</div>
      </div>
    </div>

    <h3 style="margin-bottom: 16px;">📋 逐题回顾</h3>
    <div id="review-list">
      ${result.details.map((d, i) => {
        const q = exam.questions.find(qq => qq.id === d.id);
        const options = q?.options || [];
        const verdictClass = d.verdict === 'correct' ? 'review-card__verdict--correct'
                           : d.verdict === 'wrong' ? 'review-card__verdict--wrong'
                           : d.verdict === 'manual' ? 'review-card__verdict--manual'
                           : 'review-card__verdict--pending';
        const verdictText = d.verdict === 'correct' ? '✅ 正确'
                           : d.verdict === 'wrong' ? '❌ 错误'
                           : d.verdict === 'manual' ? '✏️ 已批阅'
                           : '⏳ 待批阅';

        // 格式化答案显示
        let userAnswerDisplay = '';
        let correctAnswerDisplay = '';

        if (d.type === 'single') {
          userAnswerDisplay = d.userAnswer !== undefined
            ? `${String.fromCharCode(65 + d.userAnswer)}. ${escapeHtml(options[d.userAnswer] || '')}`
            : '未作答';
          correctAnswerDisplay = `${String.fromCharCode(65 + d.correctAnswer)}. ${escapeHtml(options[d.correctAnswer] || '')}`;
        } else if (d.type === 'multiple') {
          userAnswerDisplay = Array.isArray(d.userAnswer) && d.userAnswer.length > 0
            ? d.userAnswer.map(i => `${String.fromCharCode(65 + i)}. ${escapeHtml(options[i] || '')}`).join('；')
            : '未作答';
          correctAnswerDisplay = Array.isArray(d.correctAnswer)
            ? d.correctAnswer.map(i => `${String.fromCharCode(65 + i)}. ${escapeHtml(options[i] || '')}`).join('；')
            : escapeHtml(String(d.correctAnswer));
        } else {
          userAnswerDisplay = escapeHtml(d.userAnswer) || '未作答';
          correctAnswerDisplay = escapeHtml(typeof d.correctAnswer === 'string' ? d.correctAnswer : JSON.stringify(d.correctAnswer));
        }

        return `
          <div class="card review-card">
            <div class="question-card__header">
              <span class="question-card__number">第 ${i + 1} 题</span>
              <span class="review-card__verdict ${verdictClass}">${verdictText}</span>
              <span class="question-card__score">${d.score} / ${d.maxScore} 分</span>
            </div>
            <div class="question-card__title">${escapeHtml(d.title)}</div>
            <div class="review-card__answer">
              <span class="review-card__answer-label">你的答案：</span>
              <span style="color: ${d.verdict === 'wrong' ? 'var(--danger)' : 'inherit'}">${userAnswerDisplay}</span>
            </div>
            ${d.verdict !== 'correct' ? `
            <div class="review-card__answer">
              <span class="review-card__answer-label">${d.verdict === 'pending' ? '参考答案：' : '正确答案：'}</span>
              <span style="color: var(--success); font-weight: 600;">${correctAnswerDisplay}</span>
            </div>` : ''}
            ${d.verdict === 'pending' ? `
            <div style="margin-top: 10px;">
              <button class="btn btn-sm btn-primary review-text-btn" data-review-index="${i}">✏️ 批阅打分</button>
            </div>` : ''}
          </div>`;
      }).join('')}
    </div>

    <div class="text-center mt-16" style="display: flex; gap: 12px; justify-content: center; flex-wrap: wrap;">
      <button class="btn btn-primary" data-nav="list">🏠 返回试卷列表</button>
      <button class="btn btn-secondary" data-nav="history">📜 查看历史记录</button>
      <button class="btn btn-secondary retry-exam-btn" data-retry-id="${exam.id}">🔄 再做一次</button>
    </div>
  `;

  // 分数滚动动画
  const scoreEl = document.getElementById('score-display');
  if (scoreEl) animateCountUp(scoreEl, result.total);
}

// ==================== 历史记录页 ====================
function renderHistoryPage() {
  const history = Storage.getHistory();
  const page = document.getElementById('history-page');

  if (history.length === 0) {
    page.innerHTML = `
      <div class="breadcrumb">
        <button class="btn btn-sm btn-secondary" data-nav="list">← 返回列表</button>
        <span style="margin-left:4px;">考试历史</span>
      </div>
      <div class="empty-state">
        <div class="empty-state__icon">📜</div>
        <div class="empty-state__title">暂无考试记录</div>
        <div class="empty-state__desc">完成一次考试后，记录将显示在这里</div>
        <button class="btn btn-primary" data-nav="list">📝 去答题</button>
      </div>`;
    return;
  }

  // 按时间倒序
  const sorted = [...history].reverse();

  page.innerHTML = `
    <div class="breadcrumb">
      <button class="btn btn-sm btn-secondary" data-nav="list">← 返回列表</button>
      <span style="margin-left:4px;">考试历史</span>
    </div>

    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
      <div class="tabs" style="margin-bottom: 0; border-bottom: none;">
        <button class="tab tab--active" data-tab="history-table">📋 记录列表</button>
        <button class="tab" data-tab="trend-chart">📈 成绩趋势</button>
      </div>
      <button class="btn-delete" id="clear-history-btn">🗑 清空记录</button>
    </div>

    <table class="history-table" id="history-table">
      <thead>
        <tr>
          <th>时间</th>
          <th>试卷</th>
          <th>得分</th>
          <th>正确率</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        ${sorted.map(r => {
          const date = new Date(r.date);
          const dateStr = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')} ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
          const rateColor = r.rate >= 80 ? 'var(--success)' : r.rate >= 60 ? 'var(--warning)' : 'var(--danger)';
          return `
          <tr>
            <td>${dateStr}</td>
            <td>${r.examTitle}</td>
            <td style="font-weight: 700; color: ${rateColor}">${r.totalScore} / ${r.maxScore}</td>
            <td>
              <div style="display: flex; align-items: center; gap: 8px;">
                <div class="progress-bar" style="flex: 1; min-width: 60px;">
                  <div class="progress-bar__fill" style="width: ${r.rate}%; background: ${rateColor};"></div>
                </div>
                <span style="font-size: 0.85rem; white-space: nowrap;">${r.rate}%</span>
              </div>
            </td>
            <td>
              <div class="action-group">
                <a href="#" data-review="${r.id}" style="font-size: 0.85rem;">查看详情</a>
                <button class="btn-delete" data-delete-history="${r.id}">🗑</button>
              </div>
            </td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>

    <div class="chart-container hidden" id="trend-chart">
      <canvas id="scoreChart"></canvas>
    </div>
  `;

  // 标签切换
  page.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      page.querySelectorAll('.tab').forEach(t => t.classList.remove('tab--active'));
      tab.classList.add('tab--active');

      const target = tab.dataset.tab;
      document.getElementById('history-table').classList.toggle('hidden', target !== 'history-table');
      document.getElementById('trend-chart').classList.toggle('hidden', target !== 'trend-chart');

      if (target === 'trend-chart') renderTrendChart(sorted);
    });
  });

  // 查看详情
  page.querySelectorAll('[data-review]').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const record = history.find(h => h.id === parseInt(link.dataset.review));
      if (record) showHistoryDetail(record);
    });
  });

  // 删除单条历史记录
  page.querySelectorAll('[data-delete-history]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      const id = parseInt(btn.dataset.deleteHistory);
      const confirmed = await Modal.confirm({
        title: '删除记录',
        body: '确定要删除这条考试记录吗？此操作不可撤销。',
        confirmText: '删除',
        cancelText: '取消',
        type: 'danger',
      });
      if (confirmed) {
        Storage.deleteHistory(id);
        showToast('记录已删除', 'success');
        renderHistoryPage();
      }
    });
  });

  // 清空所有历史记录
  const clearBtn = document.getElementById('clear-history-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', async () => {
      const confirmed = await Modal.confirm({
        title: '清空所有记录',
        body: '确定要清空所有考试历史记录吗？此操作不可撤销。',
        confirmText: '全部清空',
        cancelText: '取消',
        type: 'danger',
      });
      if (confirmed) {
        Storage.clearAllHistory();
        showToast('所有记录已清空', 'success');
        renderHistoryPage();
      }
    });
  }
}

/** 查看历史记录详情（弹窗展示逐题结果） */
async function showHistoryDetail(record) {
  // 尝试加载试卷数据以显示逐题对比
  let exam = getExamData(record.examId);
  if (!exam) {
    // 试卷已删除，仅显示汇总
    await Modal.alert('历史详情', `
      <p>📝 试卷：${record.examTitle}</p>
      <p>📊 得分：${record.totalScore} / ${record.maxScore}</p>
      <p>📈 正确率：${record.rate}%</p>
      <p>✅ 正确：${record.correctCount} 题</p>
      <p>❌ 错误：${record.wrongCount} 题</p>
      <p>📅 时间：${new Date(record.date).toLocaleString('zh-CN')}</p>
      <br><p style="color: var(--text-muted);">试卷数据已不可用，无法展示逐题对比</p>
    `);
    return;
  }

  // 优先使用记录中存储的评分详情，否则重新计算
  let gradeResult;
  if (record.detailResults) {
    gradeResult = { details: record.detailResults };
  } else if (record.userAnswers) {
    gradeResult = Scorer.grade(exam.questions, record.userAnswers);
  } else {
    gradeResult = Scorer.grade(exam.questions, {});
  }

  let detailHTML = gradeResult.details.map((d, i) => {
    const verdictEmoji = d.verdict === 'correct' ? '✅' : d.verdict === 'wrong' ? '❌' : '⏳';
    return `<p>${verdictEmoji} ${i + 1}. ${d.title.substring(0, 30)}${d.title.length > 30 ? '...' : ''} — ${d.score}/${d.maxScore}分</p>`;
  }).join('');

  await Modal.alert('历史详情', `
    <p>📝 <strong>${record.examTitle}</strong></p>
    <p>📊 得分：<strong>${record.totalScore} / ${record.maxScore}</strong>（${record.rate}%）</p>
    <p>📅 ${new Date(record.date).toLocaleString('zh-CN')}</p>
    <hr style="margin: 12px 0; border-color: var(--border);">
    ${detailHTML}
  `, 'info');
}

/** 渲染成绩趋势图 */
function renderTrendChart(history) {
  // 动态加载 Chart.js
  if (window.Chart) {
    drawChart(history);
    return;
  }

  const script = document.createElement('script');
  script.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js';
  script.onload = () => drawChart(history);
  document.head.appendChild(script);
}

function drawChart(history) {
  const ctx = document.getElementById('scoreChart');
  if (!ctx) return;

  // 销毁旧图表
  if (ctx._chart) ctx._chart.destroy();

  const sorted = [...history].sort((a, b) => new Date(a.date) - new Date(b.date));
  const labels = sorted.map(r => {
    const d = new Date(r.date);
    return `${d.getMonth()+1}/${d.getDate()}`;
  });
  const rates = sorted.map(r => r.rate);

  // 使用渐变色
  const gradient = ctx.getContext('2d').createLinearGradient(0, 0, 0, 300);
  gradient.addColorStop(0, 'rgba(233, 69, 96, 0.5)');
  gradient.addColorStop(1, 'rgba(233, 69, 96, 0.02)');

  ctx._chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: '正确率 (%)',
        data: rates,
        borderColor: '#e94560',
        backgroundColor: gradient,
        fill: true,
        tension: 0.3,
        pointBackgroundColor: '#e94560',
        pointRadius: 5,
        pointHoverRadius: 7,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#a0a0b0' } },
      },
      scales: {
        x: {
          ticks: { color: '#a0a0b0' },
          grid: { color: 'rgba(255,255,255,0.05)' },
        },
        y: {
          min: 0,
          max: 100,
          ticks: { color: '#a0a0b0', callback: (v) => v + '%' },
          grid: { color: 'rgba(255,255,255,0.05)' },
        },
      },
    },
  });
}

// ==================== 标记题目（独立于错题本） ====================
function renderMarkedPage() {
  const marked = Storage.getMarkedQuestions();
  const page = document.getElementById('marked-page');

  if (marked.length === 0) {
    page.innerHTML = `
      <div class="breadcrumb">
        <button class="btn btn-sm btn-secondary" data-nav="list">← 返回列表</button>
        <span style="margin-left:4px;">标记题目</span>
      </div>
      <div class="empty-state">
        <div class="empty-state__icon">⭐</div>
        <div class="empty-state__title">暂无标记题目</div>
        <div class="empty-state__desc">在答题过程中点击「标记本题」，题目会出现在这里</div>
        <button class="btn btn-primary" data-nav="list">📝 去答题</button>
      </div>`;
    return;
  }

  // 按标记时间倒序
  const sorted = [...marked].reverse();

  // 获取所有试卷名用于筛选
  const examNames = [...new Set(sorted.map(m => m.examTitle))];

  const typeLabels = { single: '单选题', multiple: '多选题', fill: '填空题', text: '简答题' };

  page.innerHTML = `
    <div class="breadcrumb">
      <button class="btn btn-sm btn-secondary" data-nav="list">← 返回列表</button>
      <span style="margin-left:4px;">⭐ 标记题目</span>
    </div>
    <div class="wrong-filter">
      <select class="select" id="marked-filter" style="width: auto; min-width: 200px;">
        <option value="">全部试卷</option>
        ${examNames.map(name => `<option value="${name}">${name}</option>`).join('')}
      </select>
      <span class="text-muted" style="display: flex; align-items: center;">共 ${marked.length} 道标记题目</span>
    </div>
    <div id="marked-list">
      ${renderMarkedItems(sorted)}
    </div>
  `;

  // 筛选
  document.getElementById('marked-filter').addEventListener('change', (e) => {
    const filtered = e.target.value ? sorted.filter(m => m.examTitle === e.target.value) : sorted;
    document.getElementById('marked-list').innerHTML = renderMarkedItems(filtered);
  });

  // 取消标记
  page.querySelectorAll('.unmark-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const qid = btn.dataset.qid;
      Storage.removeMarkedQuestion(qid);
      showToast('已取消标记', 'success');
      renderMarkedPage();
    });
  });
}

function renderMarkedItems(items) {
  if (items.length === 0) return '<p class="text-muted text-center" style="padding: 40px;">该条件下暂无标记题目 ⭐</p>';

  const typeLabels = { single: '单选', multiple: '多选', fill: '填空', text: '简答' };

  return items.map((m, i) => `
    <div class="card review-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="review-card__verdict" style="background: rgba(233, 69, 96, 0.15); color: var(--accent);">⭐ 标记 #${i + 1}</span>
          <span class="text-muted" style="font-size: 0.78rem;">${typeLabels[m.type] || m.type}</span>
        </div>
        <span class="text-muted" style="font-size: 0.8rem;">${escapeHtml(m.examTitle)}</span>
      </div>
      <div class="question-card__title">${escapeHtml(m.title)}</div>
      ${m.options ? `
      <div class="review-card__answer" style="margin-top: 10px;">
        <span class="review-card__answer-label">选项：</span>
        <span style="color: var(--text-secondary);">${typeof m.options === 'object' ? Object.entries(m.options).map(([k, v]) => `${k}. ${v}`).join('&nbsp;&nbsp;') : m.options}</span>
      </div>` : ''}
      ${m.answer ? `
      <div class="review-card__answer">
        <span class="review-card__answer-label">参考答案：</span>
        <span style="color: var(--success);">${m.answer}</span>
      </div>` : ''}
      <div style="margin-top: 12px; display: flex; gap: 8px;">
        <button class="btn btn-sm btn-secondary unmark-btn" data-qid="${m.qid}">取消标记</button>
      </div>
    </div>`).join('');
}

// ==================== 错题本 ====================
function renderWrongBookPage() {
  const wrongs = Storage.getWrongQuestions();
  const page = document.getElementById('wrongbook-page');

  // 获取所有试卷名用于筛选
  const examNames = [...new Set(wrongs.map(w => w.examTitle))];

  if (wrongs.length === 0) {
    page.innerHTML = `
      <div class="breadcrumb">
        <button class="btn btn-sm btn-secondary" data-nav="list">← 返回列表</button>
        <span style="margin-left:4px;">错题本</span>
      </div>
      <div class="empty-state">
        <div class="empty-state__icon">📖</div>
        <div class="empty-state__title">暂无错题记录</div>
        <div class="empty-state__desc">太棒了，继续保持！错题会自动收集到这里</div>
        <button class="btn btn-primary" data-nav="list">📝 去答题</button>
      </div>`;
    return;
  }

  page.innerHTML = `
    <div class="breadcrumb">
      <button class="btn btn-sm btn-secondary" data-nav="list">← 返回列表</button>
      <span style="margin-left:4px;">错题本</span>
    </div>
    <div class="wrong-filter">
      <select class="select" id="wrongbook-filter" style="width: auto; min-width: 200px;">
        <option value="">全部试卷</option>
        ${examNames.map(name => `<option value="${name}">${name}</option>`).join('')}
      </select>
      <span class="text-muted" style="display: flex; align-items: center;">共 ${wrongs.length} 道错题</span>
    </div>
    <div id="wrongbook-list">
      ${renderWrongItems(wrongs)}
    </div>
  `;

  // 筛选
  document.getElementById('wrongbook-filter').addEventListener('change', (e) => {
    const filtered = e.target.value ? wrongs.filter(w => w.examTitle === e.target.value) : wrongs;
    document.getElementById('wrongbook-list').innerHTML = renderWrongItems(filtered);
  });
}

function renderWrongItems(wrongs) {
  if (wrongs.length === 0) return '<p class="text-muted text-center" style="padding: 40px;">该条件下暂无错题 ✨</p>';

  return wrongs.map((w, i) => `
    <div class="card review-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <span class="review-card__verdict review-card__verdict--wrong">❌ 错题 #${i + 1}</span>
        <span class="text-muted" style="font-size: 0.8rem;">${escapeHtml(w.examTitle)}</span>
      </div>
      <div class="question-card__title">${escapeHtml(w.title)}</div>
      <div class="review-card__answer">
        <span class="review-card__answer-label">你的答案：</span>
        <span style="color: var(--danger);">${formatAnswer(w.userAnswer)}</span>
      </div>
      <div class="review-card__answer">
        <span class="review-card__answer-label">正确答案：</span>
        <span style="color: var(--success); font-weight: 600;">${formatAnswer(w.correctAnswer)}</span>
      </div>
    </div>
  `).join('');
}

/** 格式化答案显示 */
function formatAnswer(answer) {
  if (Array.isArray(answer)) return answer.map(a => String.fromCharCode(65 + a)).join(', ');
  if (answer === undefined || answer === null || answer === '') return '未作答';
  return escapeHtml(String(answer));
}

// ==================== 题库管理（题目增删改 + 组卷） ====================

/** 汇总所有可用试卷中的全部题目 */
function getAllQuestions() {
  const list = [];
  // 预设试卷
  for (const p of PRESET_EXAMS) {
    if (p._data && p._data.questions) {
      for (const q of p._data.questions) {
        list.push({ ...q, _examId: p.id, _examTitle: p.title, _builtin: true });
      }
    }
  }
  // 导入试卷
  for (const e of Storage.getCustomExams()) {
    if (e.questions) {
      for (const q of e.questions) {
        list.push({ ...q, _examId: e.id, _examTitle: e.title, _builtin: false });
      }
    }
  }
  return list;
}

/** 根据 examId 和 questionId 找到题目所在的试卷并更新 */
function updateQuestionInExam(examId, questionId, updatedQ) {
  const exam = getExamData(examId);
  if (!exam) return false;
  const idx = exam.questions.findIndex(q => q.id === questionId);
  if (idx < 0) return false;
  exam.questions[idx] = { ...exam.questions[idx], ...updatedQ, id: questionId };
  // 预设试卷同步更新内存 _data，然后持久化到 custom_exams 防止刷新丢失
  const preset = PRESET_EXAMS.find(p => p.id === examId);
  if (preset) preset._data = exam;
  Storage.saveImportedExam(exam);
  return true;
}

/** 从试卷中删除题目 */
function deleteQuestionFromExam(examId, questionId) {
  const exam = getExamData(examId);
  if (!exam) return false;
  exam.questions = exam.questions.filter(q => q.id !== questionId);
  const preset = PRESET_EXAMS.find(p => p.id === examId);
  if (preset) preset._data = exam;
  Storage.saveImportedExam(exam);
  return true;
}

/** 向试卷中添加题目 */
function addQuestionToExam(examId, question) {
  const exam = getExamData(examId);
  if (!exam) return false;
  exam.questions.push({ ...question, id: question.id || ('q_' + Date.now()) });
  const preset = PRESET_EXAMS.find(p => p.id === examId);
  if (preset) preset._data = exam;
  Storage.saveImportedExam(exam);
  return true;
}

/** 题库管理主页面 */
function renderQuestionBankPage() {
  const allQuestions = getAllQuestions();
  const page = document.getElementById('questionbank-page');

  // 获取所有试卷名用于筛选
  const examMap = new Map();
  for (const q of allQuestions) {
    if (!examMap.has(q._examId)) examMap.set(q._examId, q._examTitle);
  }

  const typeNames = { single: '单选', multiple: '多选', fill: '填空', text: '简答' };

  page.innerHTML = `
    <div class="breadcrumb">
      <button class="btn btn-sm btn-secondary" data-nav="list">← 返回列表</button>
      <span style="margin-left:4px;">题库管理</span>
    </div>

    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; flex-wrap: wrap; gap: 10px;">
      <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
        <select class="select" id="qb-filter-exam" style="width: auto; min-width: 180px;">
          <option value="">全部试卷</option>
          ${[...examMap.entries()].map(([id, name]) =>
            `<option value="${id}">${escapeHtml(name)}</option>`
          ).join('')}
        </select>
        <span class="text-muted">共 <strong id="qb-count">${allQuestions.length}</strong> 题</span>
      </div>
      <div style="display: flex; gap: 8px;">
        <button class="btn btn-sm btn-primary" id="qb-create-exam-btn" disabled>📝 组卷</button>
        <button class="btn btn-sm btn-secondary" id="qb-add-btn">＋ 添加题目</button>
      </div>
    </div>

    <div id="qb-questions-list">
      ${renderQuestionBankList(allQuestions)}
    </div>
  `;

  // 筛选事件
  document.getElementById('qb-filter-exam').addEventListener('change', (e) => {
    const filtered = e.target.value
      ? allQuestions.filter(q => q._examId === e.target.value)
      : allQuestions;
    document.getElementById('qb-questions-list').innerHTML = renderQuestionBankList(filtered);
    document.getElementById('qb-count').textContent = filtered.length;
    document.getElementById('qb-create-exam-btn').disabled = true;
    bindQuestionBankEvents();
  });

  bindQuestionBankEvents();
}

/** 渲染题库列表 */
function renderQuestionBankList(questions) {
  const typeNames = { single: '单选题', multiple: '多选题', fill: '填空题', text: '简答题' };
  const typeBadgeColors = { single: 'var(--accent)', multiple: 'var(--success)', fill: 'var(--warning)', text: 'var(--text-muted)' };

  if (questions.length === 0) {
    return `<div class="empty-state"><div class="empty-state__icon">📭</div><div class="empty-state__title">该条件下暂无题目</div></div>`;
  }

  return questions.map((q, i) => `
    <div class="card review-card" style="display: flex; align-items: flex-start; gap: 12px;">
      <input type="checkbox" class="qb-select-q" data-qid="${q.id}" data-examid="${q._examId}"
             style="margin-top: 3px; flex-shrink: 0; width: 18px; height: 18px; accent-color: var(--accent);">
      <div style="flex: 1; min-width: 0;">
        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px; flex-wrap: wrap;">
          <span style="font-size: 0.75rem; padding: 1px 8px; border-radius: 10px; background: ${typeBadgeColors[q.type] || 'var(--text-muted)'}; color: #fff;">${typeNames[q.type] || q.type}</span>
          <span style="font-size: 0.78rem; color: var(--text-muted);">${q.score || 0}分</span>
          <span style="font-size: 0.75rem; color: var(--text-secondary);">📂 ${escapeHtml(q._examTitle)}</span>
        </div>
        <div style="font-size: 0.95rem; margin-bottom: 4px;">${escapeHtml(q.title)}</div>
        ${q.options ? `<div style="font-size: 0.82rem; color: var(--text-muted);">${q.options.map(o => escapeHtml(o)).join(' ｜ ')}</div>` : ''}
      </div>
      <div style="display: flex; gap: 4px; flex-shrink: 0;">
        <button class="btn btn-sm btn-secondary qb-edit-btn" data-qid="${q.id}" data-examid="${q._examId}">✏️</button>
        <button class="btn btn-sm btn-secondary qb-delete-btn" data-qid="${q.id}" data-examid="${q._examId}" style="color: var(--danger);">🗑</button>
      </div>
    </div>
  `).join('');
}

/** 绑定题库事件 */
function bindQuestionBankEvents() {
  // 勾选联动组卷按钮
  const checkboxes = $$('.qb-select-q');
  const createBtn = document.getElementById('qb-create-exam-btn');
  if (createBtn) {
    const updateCreateBtn = () => {
      const checked = [...checkboxes].filter(cb => cb.checked);
      createBtn.disabled = checked.length === 0;
      createBtn.textContent = checked.length > 0 ? `📝 组卷 (${checked.length}题)` : '📝 组卷';
    };
    checkboxes.forEach(cb => cb.addEventListener('change', updateCreateBtn));
  }

  // 编辑按钮
  $$('.qb-edit-btn').forEach(btn => {
    btn.addEventListener('click', () => showQuestionEditor(btn.dataset.examid, btn.dataset.qid));
  });

  // 删除按钮
  $$('.qb-delete-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const examId = btn.dataset.examid;
      const qid = btn.dataset.qid;
      const allQ = getAllQuestions();
      const q = allQ.find(qq => qq.id === qid);
      const confirmed = await Modal.confirm({
        title: '删除题目',
        body: `确定要删除「${escapeHtml(q?.title?.substring(0, 40) || qid)}」吗？`,
        confirmText: '删除',
        type: 'danger',
      });
      if (confirmed) {
        deleteQuestionFromExam(examId, qid);
        showToast('题目已删除', 'success');
        renderQuestionBankPage();
      }
    });
  });

  // 添加题目
  document.getElementById('qb-add-btn')?.addEventListener('click', () => showQuestionEditor());

  // 组卷按钮
  document.getElementById('qb-create-exam-btn')?.addEventListener('click', async () => {
    const checked = [...$$('.qb-select-q:checked')].map(cb => ({
      qid: cb.dataset.qid,
      examId: cb.dataset.examid,
    }));
    if (checked.length === 0) return;

    // 弹出组卷设置
    const allQ = getAllQuestions();
    const selectedQs = checked.map(c => allQ.find(q => q.id === c.qid && q._examId === c.examId)).filter(Boolean);

    // 用简易方式创建：弹窗确认后直接生成
    const confirmed = await Modal.confirm({
      title: '创建试卷',
      body: `
        <p>已选择 <strong>${selectedQs.length}</strong> 道题目</p>
        <p style="margin-top: 8px;">试卷名称：</p>
        <input type="text" id="new-exam-title" class="input" placeholder="请输入试卷名称" value="自定义试卷" style="margin-bottom: 8px;">
        <p>限时（秒）：</p>
        <input type="number" id="new-exam-time" class="input" placeholder="1800" value="1800" min="60">
        <p style="margin-top: 8px; color: var(--text-muted); font-size: 0.82rem;">将创建一份包含所选题目、可导入的新试卷</p>
      `,
      confirmText: '创建试卷',
      type: 'info',
    });

    if (!confirmed) return;

    const titleEl = document.getElementById('new-exam-title');
    const timeEl = document.getElementById('new-exam-time');
    if (!titleEl || !timeEl) return;

    const title = titleEl.value.trim() || '自定义试卷';
    const timeLimit = Math.max(60, parseInt(timeEl.value) || 1800);

    const newExam = {
      id: 'custom_' + Date.now(),
      title,
      timeLimit,
      description: `从题库组卷，共 ${selectedQs.length} 题`,
      questions: selectedQs.map(q => ({
        id: q.id + '_copy_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        type: q.type,
        title: q.title,
        options: q.options ? [...q.options] : undefined,
        answer: Array.isArray(q.answer) ? [...q.answer] : q.answer,
        score: q.score || 5,
      })),
    };

    Storage.saveImportedExam(newExam);
    showToast(`✅ 试卷「${title}」创建成功（${newExam.questions.length} 题）`, 'success');
    navigate('list');
  });
}

/** 题目编辑器弹窗（新增 / 编辑） */
async function showQuestionEditor(examId = null, qid = null) {
  const allQuestions = getAllQuestions();
  const existingQ = qid ? allQuestions.find(q => q.id === qid && q._examId === examId) : null;
  const isEdit = !!existingQ;

  // 获取试卷列表用于选择归属
  const examOptions = [];
  for (const p of PRESET_EXAMS) {
    if (p._data) examOptions.push({ id: p.id, title: p.title, builtin: true });
  }
  for (const e of Storage.getCustomExams()) {
    examOptions.push({ id: e.id, title: e.title, builtin: false });
  }
  if (!isEdit && examId) {
    // 默认选中当前筛选的试卷
  }
  const defaultExamId = examId || (examOptions[0]?.id || '');

  const q = existingQ || { type: 'single', title: '', options: ['A. ', 'B. ', 'C. ', 'D. '], answer: 0, score: 5 };

  const result = await Modal.confirm({
    title: isEdit ? '编辑题目' : '添加题目',
    body: `
      <div style="display: flex; flex-direction: column; gap: 10px;">
        ${!isEdit ? `
        <div>
          <label style="font-size:0.82rem;color:var(--text-secondary);">所属试卷</label>
          <select class="select" id="qe-exam" style="margin-top:4px;">
            ${examOptions.map(e => `<option value="${e.id}" ${e.id === defaultExamId ? 'selected' : ''}>${escapeHtml(e.title)} ${e.builtin ? '(预设)' : ''}</option>`).join('')}
          </select>
        </div>` : ''}
        <div>
          <label style="font-size:0.82rem;color:var(--text-secondary);">题型</label>
          <select class="select" id="qe-type" style="margin-top:4px;">
            <option value="single" ${q.type === 'single' ? 'selected' : ''}>单选题</option>
            <option value="multiple" ${q.type === 'multiple' ? 'selected' : ''}>多选题</option>
            <option value="fill" ${q.type === 'fill' ? 'selected' : ''}>填空题</option>
            <option value="text" ${q.type === 'text' ? 'selected' : ''}>简答题</option>
          </select>
        </div>
        <div>
          <label style="font-size:0.82rem;color:var(--text-secondary);">题目标题</label>
          <textarea class="textarea" id="qe-title" rows="2" style="margin-top:4px;">${escapeHtml(q.title)}</textarea>
        </div>
        <div id="qe-options-area" ${(q.type === 'fill' || q.type === 'text') ? 'style="display:none"' : ''}>
          <label style="font-size:0.82rem;color:var(--text-secondary);">选项（每行一个，A. B. C. D.）</label>
          <textarea class="textarea" id="qe-options" rows="4" style="margin-top:4px;">${(q.options || []).map(o => escapeHtml(o)).join('\n')}</textarea>
        </div>
        <div>
          <label style="font-size:0.82rem;color:var(--text-secondary);">正确答案</label>
          <div style="font-size:0.78rem;color:var(--text-muted);">单选填索引(0-3)，多选用逗号分隔(0,2)，填空填文本</div>
          <input type="text" class="input" id="qe-answer" value="${Array.isArray(q.answer) ? q.answer.join(',') : (q.answer != null ? q.answer : '')}" style="margin-top:4px;">
        </div>
        <div>
          <label style="font-size:0.82rem;color:var(--text-secondary);">分值</label>
          <input type="number" class="input" id="qe-score" value="${q.score || 5}" min="1" style="margin-top:4px;">
        </div>
      </div>
    `,
    confirmText: isEdit ? '保存修改' : '添加题目',
    cancelText: '取消',
    type: 'info',
  });

  if (!result) return;

  // 立即同步读取所有表单值（防止 Modal 异步销毁 DOM 导致读取失败）
  const typeEl = document.getElementById('qe-type');
  const titleEl = document.getElementById('qe-title');
  const optionsEl = document.getElementById('qe-options');
  const answerEl = document.getElementById('qe-answer');
  const scoreEl = document.getElementById('qe-score');
  const examSelectEl = document.getElementById('qe-exam');

  if (!typeEl || !titleEl || !answerEl || !scoreEl) return;

  const type = typeEl.value;
  const title = titleEl.value.trim();
  const score = parseInt(scoreEl.value) || 5;
  let answer;
  let options = null;
  const targetExamId = examSelectEl ? examSelectEl.value : defaultExamId;

  if (!title) { showToast('题目标题不能为空', 'error'); return; }

  if (type === 'single') {
    answer = parseInt(answerEl.value);
    if (isNaN(answer) || answer < 0 || answer > 3) { showToast('单选题答案需为 0-3 的索引', 'error'); return; }
    options = optionsEl ? optionsEl.value.split('\n').filter(l => l.trim()) : q.options;
  } else if (type === 'multiple') {
    answer = answerEl.value.split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n));
    if (answer.length === 0) { showToast('请至少选择一个正确答案', 'error'); return; }
    options = optionsEl ? optionsEl.value.split('\n').filter(l => l.trim()) : q.options;
  } else if (type === 'fill' || type === 'text') {
    answer = answerEl.value.trim();
    options = undefined;
  }

  const newQ = { type, title, answer, score, options };

  if (isEdit) {
    updateQuestionInExam(examId, qid, newQ);
    showToast('题目已更新', 'success');
  } else {
    newQ.id = 'q_' + Date.now();
    if (options && options.length < 4 && (type === 'single' || type === 'multiple')) {
      while (options.length < 4) options.push(String.fromCharCode(65 + options.length) + '. ');
    }
    addQuestionToExam(targetExamId, newQ);
    showToast('题目已添加', 'success');
  }

  renderQuestionBankPage();
}

// ==================== 试卷预览 ====================
async function previewExam(examId) {
  const exam = getExamData(examId);
  if (!exam) {
    showToast('试卷数据加载失败', 'error');
    return;
  }

  const typeNames = { single: '单选题', multiple: '多选题', fill: '填空题', text: '简答题' };
  const totalScore = (exam.questions || []).reduce((sum, q) => sum + (q.score || 0), 0);

  const questionsHTML = (exam.questions || []).map((q, i) => `
    <div class="card review-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <span class="question-card__number">第 ${i + 1} 题</span>
        <span class="question-card__type">${typeNames[q.type] || q.type}</span>
        <span class="question-card__score">${q.score || 0} 分</span>
      </div>
      <div class="question-card__title">${q.title}</div>
      ${q.options ? `
      <ul style="list-style: none; margin-top: 8px;">
        ${q.options.map((opt, oi) => `
          <li style="padding: 4px 0; color: var(--text-secondary); font-size: 0.9rem;">
            ${String.fromCharCode(65 + oi)}. ${escapeHtml(opt.replace(/^[A-D][.、\s]+/, ''))}
            ${(q.type === 'single' && oi === q.answer) || (q.type === 'multiple' && Array.isArray(q.answer) && q.answer.includes(oi)) ? ' ✅' : ''}
          </li>
        `).join('')}
      </ul>` : ''}
      ${q.type === 'fill' || q.type === 'text' ? `
      <div style="margin-top: 8px; color: var(--text-secondary); font-size: 0.9rem;">
        ✅ 参考答案：${typeof q.answer === 'string' ? q.answer : JSON.stringify(q.answer)}
      </div>` : ''}
    </div>
  `).join('');

  await Modal.alert(
    `📋 ${exam.title}`,
    `
    <p style="margin-bottom: 8px;">${exam.description || ''}</p>
    <p style="margin-bottom: 16px; color: var(--text-muted);">
      📝 ${exam.questions.length} 题 ｜ 📊 总分 ${totalScore} 分 ｜ ⏱ ${exam.timeLimit ? Math.floor(exam.timeLimit / 60) + ' 分钟' : '不限时'}
    </p>
    <div style="max-height: 60vh; overflow-y: auto;">
      ${questionsHTML}
    </div>
    `,
    'info'
  );
}

// ==================== 文件导入 ====================
function setupFileImport() {
  const input = document.getElementById('file-import-input');
  const zone = document.getElementById('import-zone');

  if (!input || !zone) return;

  zone.addEventListener('click', () => input.click());
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.style.borderColor = 'var(--accent)'; });
  zone.addEventListener('dragleave', () => { zone.style.borderColor = ''; });
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.style.borderColor = '';
    const file = e.dataTransfer.files[0];
    if (file) processImportFile(file);
  });
  input.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) processImportFile(file);
    input.value = '';
  });
}

async function processImportFile(file) {
  try {
    const text = await file.text();
    const data = JSON.parse(text);

    // 基本校验
    if (!data.title || !Array.isArray(data.questions)) {
      throw new Error('JSON 格式不正确：需要 title 和 questions 字段');
    }
    if (data.questions.length === 0) {
      throw new Error('试卷至少需要一道题');
    }

    // 生成唯一 ID
    data.id = data.id || ('custom_' + Date.now());
    Storage.saveImportedExam(data);
    showToast(`✅ 成功导入试卷「${data.title}」（${data.questions.length} 题）`, 'success');
    loadExamList();
  } catch (e) {
    showToast(`❌ 导入失败：${e.message}`, 'error');
  }
}

/** 删除自定义试卷 */
async function deleteCustomExam(examId) {
  const exam = getExamData(examId);
  const confirmed = await Modal.confirm({
    title: '删除试卷',
    body: `确定要删除「${exam?.title || examId}」吗？相关历史记录不会受影响。`,
    confirmText: '删除',
    cancelText: '取消',
    type: 'danger',
  });
  if (confirmed) {
    Storage.deleteCustomExam(examId);
    showToast('试卷已删除', 'success');
    loadExamList();
  }
}


// ==================== 整卷编辑器 ====================

/**
 * 试卷整卷编辑弹窗
 * - 可修改试卷名称、考试限时
 * - 展示所有题目，支持逐题编辑/删除/新增
 * - 修改即时持久化，关闭后自动刷新列表
 */
async function showExamEditor(examId) {
  const exam = getExamData(examId);
  if (!exam || !exam.questions) { showToast('试卷数据加载失败', 'error'); return; }

  const typeNames = { single: '单选题', multiple: '多选题', fill: '填空题', text: '简答题' };

  /** 构建编辑器弹窗 DOM 并绑定事件 */
  function buildEditor() {
    // 清除已有编辑器弹窗
    const old = document.querySelector('.exam-editor-overlay');
    if (old) old.remove();

    // 重新拉取最新数据（题目可能已被增删改）
    const currentExam = getExamData(examId) || exam;

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay exam-editor-overlay';
    overlay.innerHTML = `
      <div class="modal exam-editor-modal">
        <div class="modal__title">✏️ 编辑试卷</div>
        <div class="modal__body" style="max-height: 65vh; overflow-y: auto;">
          <div class="exam-editor__meta">
            <label class="exam-editor__label">📋 试卷名称</label>
            <input type="text" class="input" id="ee-title" value="${escapeHtml(currentExam.title)}">

            <label class="exam-editor__label" style="margin-top: 14px;">⏱ 考试限时（秒）· 当前 ${Math.floor((currentExam.timeLimit || 1800) / 60)} 分钟</label>
            <input type="number" class="input" id="ee-timelimit" value="${currentExam.timeLimit || 1800}" min="60" step="60">

            <label class="exam-editor__label" style="margin-top: 14px;">📝 描述</label>
            <textarea class="textarea" id="ee-desc" rows="2" placeholder="可选：试卷说明...">${escapeHtml(currentExam.description || '')}</textarea>
          </div>

          <div class="exam-editor__divider"></div>

          <div class="exam-editor__questions-header">
            <span>📝 题目列表（<strong id="ee-qcount">${currentExam.questions.length}</strong> 题）</span>
            <button class="btn btn-sm btn-primary" id="ee-add-q">＋ 添加题目</button>
          </div>

          <div class="exam-editor__questions" id="ee-questions">
            ${renderQuestionRows(currentExam)}
          </div>
        </div>
        <div class="modal__actions" style="border-top: 1px solid var(--border); padding-top: 16px;">
          <button class="btn btn-secondary" id="ee-cancel">取消</button>
          <button class="btn btn-primary" id="ee-save">💾 保存并关闭</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    // 入场动画由 modal-overlay 的 CSS 处理（fadeIn + slideUp），此处确保
    requestAnimationFrame(() => {
      const modal = overlay.querySelector('.modal');
      if (modal) modal.style.animation = 'slideUp 0.28s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
    });

    bindEditorEvents(overlay);
  }

  /** 渲染题目行 HTML */
  function renderQuestionRows(examData) {
    if (examData.questions.length === 0) {
      return '<div class="exam-editor__empty">暂无题目，点击上方「＋ 添加题目」开始组卷</div>';
    }
    return examData.questions.map((q, i) => `
      <div class="exam-editor__q-item">
        <span class="exam-editor__q-index">${i + 1}</span>
        <div class="exam-editor__q-body">
          <div class="exam-editor__q-title">${escapeHtml(q.title)}</div>
          <div class="exam-editor__q-meta">
            <span class="exam-editor__q-type">${typeNames[q.type] || q.type}</span>
            <span class="exam-editor__q-score">${q.score || 0} 分</span>
            ${q.options ? `<span class="exam-editor__q-opts">${escapeHtml((q.options || []).map(o => o.replace(/^[A-D][.、\\s]+/, '')).join(' · '))}</span>` : ''}
          </div>
        </div>
        <div class="exam-editor__q-actions">
          <button class="btn btn-sm btn-secondary ee-edit-q" data-qid="${q.id}" title="编辑题目">✏️</button>
          <button class="btn btn-sm btn-secondary ee-del-q" data-qid="${q.id}" title="删除题目" style="color:var(--danger);">🗑</button>
        </div>
      </div>
    `).join('');
  }

  /** 刷新题目列表（删除后内联更新，不重建整个弹窗） */
  function refreshQuestionList(overlay) {
    const currentExam = getExamData(examId);
    if (!currentExam) return;
    const list = overlay.querySelector('#ee-questions');
    if (list) list.innerHTML = renderQuestionRows(currentExam);
    const count = overlay.querySelector('#ee-qcount');
    if (count) count.textContent = currentExam.questions.length;
    // 重新绑定题目行按钮
    bindQuestionRowEvents(overlay);
  }

  /** 绑定编辑器内所有交互事件 */
  function bindEditorEvents(overlay) {
    // 点击遮罩关闭
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeEditor(overlay);
    });

    // ESC 关闭
    const onKey = (e) => {
      if (e.key === 'Escape') { closeEditor(overlay); document.removeEventListener('keydown', onKey); }
    };
    document.addEventListener('keydown', onKey);
    overlay._onKey = onKey;

    // 取消
    overlay.querySelector('#ee-cancel').addEventListener('click', () => closeEditor(overlay));

    // 保存
    overlay.querySelector('#ee-save').addEventListener('click', () => {
      const newTitle = overlay.querySelector('#ee-title').value.trim();
      const newTimeLimit = parseInt(overlay.querySelector('#ee-timelimit').value) || 1800;
      const newDesc = overlay.querySelector('#ee-desc').value.trim();

      if (!newTitle) { showToast('试卷名称不能为空', 'error'); return; }
      if (newTimeLimit < 30) { showToast('考试限时至少 30 秒', 'error'); return; }

      const currentExam = getExamData(examId);
      if (!currentExam) return;
      currentExam.title = newTitle;
      currentExam.timeLimit = newTimeLimit;
      if (newDesc !== undefined) currentExam.description = newDesc;

      // 同步 PRESET_EXAMS 缓存
      const preset = PRESET_EXAMS.find(p => p.id === examId);
      if (preset) {
        preset._data = currentExam;
        preset.title = newTitle;
        preset.timeLimit = newTimeLimit;
        preset.questionCount = currentExam.questions.length;
      }
      Storage.saveImportedExam(currentExam);

      showToast('✅ 试卷已保存', 'success');
      closeEditor(overlay);
      loadExamList();
    });

    // 添加题目
    overlay.querySelector('#ee-add-q').addEventListener('click', async () => {
      teardownEditor(overlay);
      await showQuestionEditor(examId, null);
      buildEditor();
    });

    bindQuestionRowEvents(overlay);
  }

  /** 绑定题目行的编辑/删除按钮 */
  function bindQuestionRowEvents(overlay) {
    overlay.querySelectorAll('.ee-edit-q').forEach(btn => {
      btn.addEventListener('click', async () => {
        const qid = btn.dataset.qid;
        teardownEditor(overlay);
        await showQuestionEditor(examId, qid);
        buildEditor();
      });
    });

    overlay.querySelectorAll('.ee-del-q').forEach(btn => {
      btn.addEventListener('click', async () => {
        const qid = btn.dataset.qid;
        const currentExam = getExamData(examId);
        const q = currentExam?.questions.find(q => q.id === qid);

        // 临时摘掉编辑器的 ESC 监听，防止 Modal 的 ESC 也触发关闭编辑器
        teardownEditor(overlay);

        const confirmed = await Modal.confirm({
          title: '删除题目',
          body: `确定要删除「${escapeHtml(q?.title?.substring(0, 40) || qid)}」吗？<br><span style="color:var(--text-muted);">题目将从试卷中移除</span>`,
          confirmText: '删除',
          type: 'danger',
        });

        // Modal 关闭后重新挂载 ESC 监听
        const onKey = (e) => {
          if (e.key === 'Escape') { closeEditor(overlay); document.removeEventListener('keydown', onKey); }
        };
        document.addEventListener('keydown', onKey);
        overlay._onKey = onKey;

        if (confirmed) {
          deleteQuestionFromExam(examId, qid);
          showToast('题目已删除', 'success');
          refreshQuestionList(overlay);
        }
      });
    });
  }

  /** 卸载编辑器（移除 DOM + 清理监听） */
  function teardownEditor(overlay) {
    if (overlay._onKey) {
      document.removeEventListener('keydown', overlay._onKey);
      overlay._onKey = null;
    }
  }

  /** 带动画关闭编辑器 */
  function closeEditor(overlay) {
    teardownEditor(overlay);
    overlay.classList.add('closing');
    const modal = overlay.querySelector('.modal');
    if (modal) {
      modal.classList.add('closing');
      modal.style.animation = 'slideDown 0.18s ease forwards';
    }
    setTimeout(() => overlay.remove(), 200);
  }

  // 启动
  buildEditor();
}

/** 导出试卷为 JSON 文件下载 */
function exportExam(examId) {
  const exam = getExamData(examId);
  if (!exam) {
    showToast('试卷数据加载失败', 'error');
    return;
  }
  // 构建干净的导出数据（去掉内部字段）
  const exportData = {
    id: exam.id,
    title: exam.title,
    timeLimit: exam.timeLimit,
    description: exam.description || '',
    questions: exam.questions,
  };
  const jsonStr = JSON.stringify(exportData, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${exam.id || 'exam'}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`✅ 已导出「${exam.title}」`, 'success');
}

// ==================== 事件委托（全局） ====================
function setupEventDelegation() {
  document.body.addEventListener('click', (e) => {
    // 主题切换
    if (e.target.closest('#theme-toggle')) {
      toggleTheme();
      return;
    }

    // 首页进入按钮
    if (e.target.closest('#home-enter-btn')) {
      navigate('list');
      return;
    }

    // 试卷操作按钮
    const startBtn = e.target.closest('.exam-start-btn');
    if (startBtn) {
      startExam(startBtn.dataset.examId);
      return;
    }

    const previewBtn = e.target.closest('.exam-preview-btn');
    if (previewBtn) {
      previewExam(previewBtn.dataset.examId);
      return;
    }

    // 编辑试卷按钮
    const editBtn = e.target.closest('.exam-edit-btn');
    if (editBtn) {
      showExamEditor(editBtn.dataset.examId);
      return;
    }

    // 删除自定义试卷
    const deleteExamBtn = e.target.closest('[data-delete-exam]');
    if (deleteExamBtn) {
      e.preventDefault();
      deleteCustomExam(deleteExamBtn.dataset.deleteExam);
      return;
    }

    // 导出试卷
    const exportBtn = e.target.closest('.export-exam-btn');
    if (exportBtn) {
      e.preventDefault();
      exportExam(exportBtn.dataset.exportId);
      return;
    }

    // 批阅简答题
    const reviewBtn = e.target.closest('.review-text-btn');
    if (reviewBtn) {
      e.preventDefault();
      const index = parseInt(reviewBtn.dataset.reviewIndex);
      reviewTextQuestion(index).then((score) => {
        if (score === null) return; // 取消
        const detail = AppState.gradeResult.details[index];
        detail.score = score;
        detail.verdict = 'manual'; // 手动批阅过就标记为已批阅，0 分也生效
        detail.isCorrect = null;
        recalcGradeResult();
        updateHistoryAfterReview();
        renderResultPage();
      });
      return;
    }

    // 再做一次
    const retryBtn = e.target.closest('.retry-exam-btn');
    if (retryBtn) {
      e.preventDefault();
      startExam(retryBtn.dataset.retryId);
      return;
    }

    // 导航（面包屑 / 按钮）
    const navLink = e.target.closest('[data-nav]');
    if (navLink) {
      e.preventDefault();
      const target = navLink.dataset.nav;
      if (AppState.timer) AppState.timer.stop();
      if (target === 'list') {
        navigate('list');
      } else if (target === 'history') {
        navigate('history');
      } else if (target === 'wrongbook') {
        navigate('wrongbook');
      } else if (target === 'questionbank') {
        navigate('questionbank');
      } else if (target === 'marked') {
        navigate('marked');
      }
      return;
    }
  });
}

// ==================== 工具函数 ====================
function debounce(fn, delay) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

// ==================== 撒花庆祝效果 ====================
function launchConfetti() {
  const container = document.createElement('div');
  container.className = 'confetti-container';
  document.body.appendChild(container);

  const colors = ['#e94560', '#ff6b81', '#2ecc71', '#f39c12', '#3498db', '#9b59b6', '#1abc9c', '#e67e22'];
  const shapes = ['square', 'circle'];

  for (let i = 0; i < 80; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = Math.random() * 100 + '%';
    piece.style.top = -(Math.random() * 20 + 5) + '%';
    piece.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
    piece.style.width = (Math.random() * 8 + 6) + 'px';
    piece.style.height = (Math.random() * 8 + 6) + 'px';
    piece.style.animationDuration = (Math.random() * 2 + 2) + 's';
    piece.style.animationDelay = Math.random() * 0.8 + 's';
    if (shapes[Math.floor(Math.random() * 2)] === 'circle') {
      piece.style.borderRadius = '50%';
    }
    container.appendChild(piece);
  }

  setTimeout(() => container.remove(), 3500);
}

// ==================== 键盘快捷键提示 ====================
let kbdHintEl = null;

function updateKbdHint(show) {
  if (show) {
    if (!kbdHintEl) {
      kbdHintEl = document.createElement('div');
      kbdHintEl.className = 'kbd-hint';
      kbdHintEl.innerHTML = `
        <span><kbd>←</kbd><kbd>→</kbd> 切换题目</span>
        <span><kbd>1</kbd>-<kbd>4</kbd> 选择选项</span>
        <span><kbd>M</kbd> 标记题目</span>
      `;
      document.body.appendChild(kbdHintEl);
    }
    kbdHintEl.classList.remove('hidden');
  } else if (kbdHintEl) {
    kbdHintEl.classList.add('hidden');
  }
}

// ==================== 返回顶部 ====================
function setupBackToTop() {
  const btn = document.createElement('button');
  btn.className = 'back-to-top hidden';
  btn.innerHTML = '↑';
  btn.title = '返回顶部';
  btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  document.body.appendChild(btn);

  window.addEventListener('scroll', () => {
    btn.classList.toggle('hidden', window.scrollY < 300);
  });
}

// ==================== HTML 转义 ====================
/** 防止 &lt;header&gt; 等 HTML 标签被浏览器解析为 DOM 元素 */
function escapeHtml(str) {
  if (str == null) return '';
  const t = String(str);
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** 格式化 ISO 日期为短格式 */
function formatDate(isoStr) {
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr;
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  } catch { return isoStr; }
}
