/**
 * 粒子动态背景
 * 暗色主题 → 星空（微光粒子 + 流星）
 * 亮色主题 → 樱花花瓣飘落
 * 用 Canvas 实现，纯原生，无依赖
 */
class ParticleBg {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'particle-bg';
    this.ctx = this.canvas.getContext('2d');
    this.particles = [];
    this.shootingStars = [];
    this.running = false;
    this.theme = document.documentElement.getAttribute('data-theme') || 'dark';

    document.body.prepend(this.canvas);
    this._resize();
    window.addEventListener('resize', () => this._resize());

    this._initParticles();
    this._start();

    // 主题切换时重建粒子
    const observer = new MutationObserver(() => {
      const t = document.documentElement.getAttribute('data-theme');
      if (t !== this.theme) {
        this.theme = t;
        this._initParticles();
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
    this.canvas.style.width = window.innerWidth + 'px';
    this.canvas.style.height = window.innerHeight + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
  }

  _initParticles() {
    this.shootingStars = [];
    const isDark = this.theme === 'dark';
    const count = isDark ? 130 : 45;
    this.particles = [];

    for (let i = 0; i < count; i++) {
      if (isDark) {
        // 星空：位置随机散布，缓慢漂移 + 闪烁
        this.particles.push({
          x: Math.random() * this.w,
          y: Math.random() * this.h,
          r: Math.random() * 2 + 0.4,
          vx: (Math.random() - 0.5) * 0.25,
          vy: (Math.random() - 0.5) * 0.25,
          opacity: Math.random() * 0.7 + 0.3,
          speed: Math.random() * 0.015 + 0.005,
          phase: Math.random() * Math.PI * 2,
          hue: Math.random() < 0.2 ? 40 : 210, // 少数暖黄星，多数蓝白星
        });
      } else {
        // 花瓣：从顶部生成，飘落到底部
        this.particles.push({
          x: Math.random() * this.w,
          y: Math.random() * this.h,
          r: Math.random() * 7 + 3,
          vx: (Math.random() - 0.5) * 0.6,
          vy: Math.random() * 0.6 + 0.3,
          rotation: Math.random() * Math.PI * 2,
          rotV: (Math.random() - 0.5) * 0.03,
          opacity: Math.random() * 0.35 + 0.15,
          color: ['#f8a5c2', '#f78fb3', '#f5cdde', '#ffb8d2', '#fce4ec'][Math.floor(Math.random() * 5)],
        });
      }
    }
  }

  _start() {
    if (this.running) return;
    this.running = true;
    this._animate();
  }

  _animate() {
    if (!this.running) return;
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    const isDark = this.theme === 'dark';
    const now = Date.now();

    ctx.clearRect(0, 0, w, h);

    // ---- 暗色：星空 ----
    if (isDark) {
      for (const p of this.particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = w;
        if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h;
        if (p.y > h) p.y = 0;

        // 闪烁
        const alpha = p.opacity * (0.55 + 0.45 * Math.sin(now * p.speed + p.phase));
        // 大一些的星星画十字光芒
        if (p.r > 1.4) {
          ctx.save();
          ctx.globalAlpha = alpha * 0.3;
          ctx.strokeStyle = `hsl(${p.hue}, 60%, 85%)`;
          ctx.lineWidth = 0.5;
          const len = p.r * 3;
          ctx.beginPath(); ctx.moveTo(p.x - len, p.y); ctx.lineTo(p.x + len, p.y); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(p.x, p.y - len); ctx.lineTo(p.x, p.y + len); ctx.stroke();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${p.hue}, 40%, 85%, ${alpha})`;
        ctx.fill();
      }

      // 偶尔流星（概率约 1/80 每帧）
      if (Math.random() < 0.012 && this.shootingStars.length < 2) {
        this.shootingStars.push({
          x: Math.random() * w * 0.8 + w * 0.1,
          y: Math.random() * h * 0.3,
          len: Math.random() * 80 + 40,
          vx: 1.5 + Math.random() * 3,
          vy: 0.8 + Math.random() * 1.5,
          life: 1,
        });
      }

      for (let i = this.shootingStars.length - 1; i >= 0; i--) {
        const s = this.shootingStars[i];
        s.x += s.vx;
        s.y += s.vy;
        s.life -= 0.015;
        if (s.life <= 0) { this.shootingStars.splice(i, 1); continue; }

        const grad = ctx.createLinearGradient(s.x, s.y, s.x - s.len, s.y - s.len * 0.6);
        grad.addColorStop(0, `rgba(255,255,255,${s.life})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.len * 0.7, s.y - s.len * 0.4);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // ---- 亮色：花瓣 ----
    else {
      for (const p of this.particles) {
        p.x += p.vx + Math.sin(now * 0.0008 + p.y * 0.02) * 0.4;
        p.y += p.vy;
        p.rotation += p.rotV;
        if (p.y > h + 30) { p.y = -30; p.x = Math.random() * w; }
        if (p.x < -30) p.x = w + 30;
        if (p.x > w + 30) p.x = -30;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = p.opacity;
        ctx.beginPath();
        // 画花瓣形状（两头尖的椭圆）
        ctx.moveTo(0, -p.r);
        ctx.bezierCurveTo(p.r * 0.5, -p.r * 0.3, p.r * 0.5, p.r * 0.3, 0, p.r);
        ctx.bezierCurveTo(-p.r * 0.5, p.r * 0.3, -p.r * 0.5, -p.r * 0.3, 0, -p.r);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.restore();
      }
    }

    this._raf = requestAnimationFrame(() => this._animate());
  }
}

// 页面加载后自动启动
document.addEventListener('DOMContentLoaded', () => {
  new ParticleBg();
});
