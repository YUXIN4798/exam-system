/* ============================================================
   Modal — 自定义弹窗组件
   替代 alert / confirm / prompt，支持动画进出
   ============================================================ */

const Modal = {
  /**
   * 显示确认弹窗
   * @param {Object} options
   * @param {string} options.title 标题
   * @param {string} options.body 正文（支持 HTML）
   * @param {string} options.confirmText 确认按钮文字
   * @param {string} options.cancelText 取消按钮文字
   * @param {string} options.type 'danger' | 'info' | 'success'
   * @param {boolean} options.showCancel 是否显示取消按钮
   * @returns {Promise<boolean>} true=确认, false=取消
   */
  confirm({ title = '提示', body = '', confirmText = '确定', cancelText = '取消', type = 'info', showCancel = true } = {}) {
    return new Promise((resolve) => {
      this._close(); // 先关闭已有的弹窗

      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay';

      const typeColors = { danger: 'var(--danger)', info: 'var(--accent)', success: 'var(--success)' };

      overlay.innerHTML = `
        <div class="modal" style="border-top: 3px solid ${typeColors[type] || typeColors.info}">
          <div class="modal__title">${title}</div>
          <div class="modal__body">${body}</div>
          <div class="modal__actions">
            ${showCancel ? `<button class="btn btn-secondary modal-cancel">${cancelText}</button>` : ''}
            <button class="btn ${type === 'danger' ? 'btn-danger' : 'btn-primary'} modal-confirm">${confirmText}</button>
          </div>
        </div>
      `;

      const close = (result) => {
        overlay.classList.add('closing');
        overlay.querySelector('.modal').classList.add('closing');
        setTimeout(() => overlay.remove(), 200);
        resolve(result);
      };

      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) close(false);
      });

      overlay.querySelector('.modal-confirm').addEventListener('click', () => close(true));
      const cancelBtn = overlay.querySelector('.modal-cancel');
      if (cancelBtn) cancelBtn.addEventListener('click', () => close(false));

      // ESC 关闭
      const onKey = (e) => {
        if (e.key === 'Escape') { close(false); document.removeEventListener('keydown', onKey); }
      };
      document.addEventListener('keydown', onKey);

      document.body.appendChild(overlay);
    });
  },

  /**
   * 显示提示弹窗（仅确认按钮）
   */
  alert(title, body, type = 'info') {
    return this.confirm({ title, body, showCancel: false, type });
  },

  /**
   * 关闭当前弹窗
   */
  _close() {
    const existing = document.querySelector('.modal-overlay');
    if (existing) existing.remove();
  },
};
