/* ============================================================
   Timer — 倒计时器
   使用 Date.now() 差值计算，避免 setInterval 漂移
   ============================================================ */

class ExamTimer {
  /**
   * @param {number} totalSeconds 总时长（秒）
   * @param {function} onTick 每秒回调，参数 { remaining, minutes, seconds, elapsed }
   * @param {function} onTimeUp 时间到回调
   * @param {number} elapsedSeconds 已流逝秒数（恢复进度用，默认 0）
   */
  constructor(totalSeconds, onTick, onTimeUp, elapsedSeconds = 0) {
    // 防御：确保 totalSeconds 和 elapsedSeconds 是有限正整数，防止 NaN
    totalSeconds = Number.isFinite(totalSeconds) && totalSeconds > 0 ? totalSeconds : 1800;
    elapsedSeconds = Number.isFinite(elapsedSeconds) && elapsedSeconds >= 0 ? elapsedSeconds : 0;
    this.totalMs = totalSeconds * 1000;
    this.startTime = Date.now() - (elapsedSeconds * 1000);
    this.onTick = onTick;
    this.onTimeUp = onTimeUp;
    this.intervalId = null;
    this._stopped = false;
  }

  start() {
    if (this.intervalId) return;
    this.intervalId = setInterval(() => {
      if (this._stopped) return;

      const elapsed = Date.now() - this.startTime;
      const remaining = Math.max(0, this.totalMs - elapsed);
      const totalSec = Math.ceil(remaining / 1000);
      const minutes = Math.floor(totalSec / 60);
      const seconds = totalSec % 60;

      this.onTick({
        remaining: totalSec,
        minutes,
        seconds,
        elapsed: Math.floor(elapsed / 1000),
      });

      if (remaining <= 0) {
        this.stop();
        this.onTimeUp();
      }
    }, 1000);
  }

  stop() {
    this._stopped = true;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /** 获取当前已流逝的秒数（用于保存进度） */
  getElapsed() {
    return Math.floor((Date.now() - this.startTime) / 1000);
  }
}
