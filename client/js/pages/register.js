import { setCurrentUser } from '../socket.js';

export class RegisterPage {
  async render(container) {
    container.innerHTML = `
      <div class="page-container">
        <div class="main-content">
          <div class="container" style="max-width: 420px; margin: 0 auto; padding-top: var(--spacing-2xl);">
            <div class="card">
              <div class="card-header">
                <h2 class="card-title">建立帳號</h2>
              </div>
              <div class="card-body">
                <div id="reg-error" style="display:none; color: var(--color-danger); margin-bottom: var(--spacing-md);"></div>
                <div style="margin-bottom: var(--spacing-md);">
                  <label style="display:block; margin-bottom:var(--spacing-sm); font-weight:500;">顯示名稱</label>
                  <input type="text" id="reg-name" placeholder="你的名字"
                    style="width:100%; padding:var(--spacing-md); border:1px solid var(--border-color); border-radius:var(--radius-md);">
                </div>
                <div style="margin-bottom: var(--spacing-md);">
                  <label style="display:block; margin-bottom:var(--spacing-sm); font-weight:500;">Email</label>
                  <input type="email" id="reg-email" placeholder="your@email.com"
                    style="width:100%; padding:var(--spacing-md); border:1px solid var(--border-color); border-radius:var(--radius-md);">
                </div>
                <div style="margin-bottom: var(--spacing-lg);">
                  <label style="display:block; margin-bottom:var(--spacing-sm); font-weight:500;">密碼（至少 8 字元）</label>
                  <input type="password" id="reg-password" placeholder="••••••••"
                    style="width:100%; padding:var(--spacing-md); border:1px solid var(--border-color); border-radius:var(--radius-md);">
                </div>
                <button class="btn btn-primary" id="reg-btn" style="width:100%;">建立帳號</button>
                <p style="text-align:center; margin-top:var(--spacing-md); color:var(--color-text-secondary);">
                  已有帳號？<a href="#/login" style="color:var(--color-primary);">立即登入</a>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const nameEl = container.querySelector('#reg-name');
    const emailEl = container.querySelector('#reg-email');
    const pwdEl = container.querySelector('#reg-password');
    const btnEl = container.querySelector('#reg-btn');
    const errEl = container.querySelector('#reg-error');

    const showError = (msg) => { errEl.textContent = msg; errEl.style.display = 'block'; };

    btnEl.addEventListener('click', async () => {
      const name = nameEl.value.trim();
      const email = emailEl.value.trim();
      const password = pwdEl.value;

      if (!name || !email || !password) { showError('請填寫所有欄位'); return; }
      if (password.length < 8) { showError('密碼至少需要 8 個字元'); return; }

      btnEl.disabled = true;
      btnEl.textContent = '建立中…';
      errEl.style.display = 'none';

      try {
        const resp = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, password }),
        });
        const data = await resp.json();
        if (!resp.ok) { showError(data.error || '註冊失敗'); return; }
        setCurrentUser(data.user, data.token);
        window.location.hash = '/';
      } catch (err) {
        showError('網路錯誤，請稍後再試');
      } finally {
        btnEl.disabled = false;
        btnEl.textContent = '建立帳號';
      }
    });
  }
}
