import { t } from '../utils/i18n.js';
import { setCurrentUser } from '../socket.js';

export class LoginPage {
  async render(container) {
    container.innerHTML = `
      <div class="page-container">
        <div class="main-content">
          <div class="container" style="max-width: 420px; margin: 0 auto; padding-top: var(--spacing-2xl);">
            <div class="card">
              <div class="card-header">
                <h2 class="card-title">登入</h2>
              </div>
              <div class="card-body">
                <div id="login-error" style="display:none; color: var(--color-danger); margin-bottom: var(--spacing-md);"></div>
                <div style="margin-bottom: var(--spacing-md);">
                  <label style="display:block; margin-bottom: var(--spacing-sm); font-weight:500;">Email</label>
                  <input type="email" id="login-email" placeholder="your@email.com"
                    style="width:100%; padding:var(--spacing-md); border:1px solid var(--border-color); border-radius:var(--radius-md);">
                </div>
                <div style="margin-bottom: var(--spacing-lg);">
                  <label style="display:block; margin-bottom: var(--spacing-sm); font-weight:500;">密碼</label>
                  <input type="password" id="login-password" placeholder="••••••••"
                    style="width:100%; padding:var(--spacing-md); border:1px solid var(--border-color); border-radius:var(--radius-md);">
                </div>
                <button class="btn btn-primary" id="login-btn" style="width:100%;">登入</button>
                <p style="text-align:center; margin-top:var(--spacing-md); color:var(--color-text-secondary);">
                  還沒有帳號？<a href="#/register" style="color:var(--color-primary);">立即註冊</a>
                </p>
                <p style="text-align:center; margin-top:var(--spacing-sm);">
                  <a href="#/" style="color:var(--color-text-secondary); font-size:0.875rem;">不登入，繼續使用</a>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const emailEl = container.querySelector('#login-email');
    const pwdEl = container.querySelector('#login-password');
    const btnEl = container.querySelector('#login-btn');
    const errEl = container.querySelector('#login-error');

    const showError = (msg) => { errEl.textContent = msg; errEl.style.display = 'block'; };

    const doLogin = async () => {
      const email = emailEl.value.trim();
      const password = pwdEl.value;
      if (!email || !password) { showError('請填寫 Email 和密碼'); return; }

      btnEl.disabled = true;
      btnEl.textContent = '登入中…';
      errEl.style.display = 'none';

      try {
        const resp = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await resp.json();
        if (!resp.ok) { showError(data.error || '登入失敗'); return; }
        setCurrentUser(data.user, data.token);
        window.location.hash = '/';
      } catch (err) {
        showError('網路錯誤，請稍後再試');
      } finally {
        btnEl.disabled = false;
        btnEl.textContent = '登入';
      }
    };

    btnEl.addEventListener('click', doLogin);
    pwdEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
  }
}
