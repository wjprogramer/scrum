// Header 組件
import { t } from '../utils/i18n.js';
import { toggleTheme, getCurrentTheme } from '../utils/theme.js';
import { getCurrentUser, setCurrentUser } from '../socket.js';

export class Header {
  constructor(options = {}) {
    this.showThemeToggle = options.showThemeToggle !== false;
    this.showSettings = options.showSettings !== false;
    this.title = options.title || t('app.title');
  }

  render() {
    const currentTheme = getCurrentTheme();
    const themeIconClass = currentTheme === 'dark' ? 'iconoir-sun-light' : 'iconoir-half-moon';
    const user = getCurrentUser();

    return `
      <header class="header">
        <div class="header-content">
          <h1 class="header-title" style="cursor: pointer;" onclick="window.location.hash='/'">
            ${this.title}
          </h1>
          <div class="header-actions">
            ${user ? `
              <span style="font-size: 0.875rem; color: var(--text-secondary); margin-right: var(--spacing-sm);">${this.escapeHtml(user.name)}</span>
              <button class="btn btn-text" id="header-logout-btn"
                style="font-size: 0.875rem; padding: var(--spacing-xs) var(--spacing-sm); border: 1px solid var(--border-color); border-radius: var(--radius-md); background: var(--bg-secondary);">
                登出
              </button>
            ` : `
              <a href="#/login" class="btn btn-text"
                style="font-size: 0.875rem; padding: var(--spacing-xs) var(--spacing-sm); border: 1px solid var(--border-color); border-radius: var(--radius-md); background: var(--bg-secondary); text-decoration: none;">
                登入
              </a>
            `}
            ${this.showThemeToggle ? `
              <button class="btn btn-text theme-toggle-btn" id="theme-toggle"
                title="${currentTheme === 'dark' ? t('settings.themeLight') : t('settings.themeDark')}"
                style="width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1.25rem; border: 1px solid var(--border-color); background: var(--bg-secondary); transition: all var(--transition-base);">
                <span class="${themeIconClass}"></span>
              </button>
            ` : ''}
            ${this.showSettings ? `
              <button class="btn btn-text" id="settings-btn"
                title="${t('settings.title')}"
                onclick="window.location.hash='/settings'"
                style="width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1.25rem; border: 1px solid var(--border-color); background: var(--bg-secondary); transition: all var(--transition-base);">
                <span class="iconoir-settings"></span>
              </button>
            ` : ''}
          </div>
        </div>
      </header>
    `;
  }

  bindEvents(container) {
    // 登出按鈕
    const logoutBtn = container.querySelector('#header-logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        setCurrentUser(null, null);
        window.location.hash = '/';
        window.location.reload();
      });
    }

    // 主題切換
    if (this.showThemeToggle) {
      const themeBtn = container.querySelector('#theme-toggle');
      if (themeBtn) {
        const updateThemeIcon = async () => {
          const currentTheme = await getCurrentTheme();
          const iconSpan = themeBtn.querySelector('span');
          if (iconSpan) {
            iconSpan.className = currentTheme === 'dark' ? 'iconoir-sun-light' : 'iconoir-half-moon';
          }
          themeBtn.title = currentTheme === 'dark' ? t('settings.themeLight') : t('settings.themeDark');
        };

        themeBtn.addEventListener('click', async () => {
          await toggleTheme().catch(err => console.error('Failed to toggle theme:', err));
          setTimeout(() => updateThemeIcon().catch(err => console.error('Failed to update theme icon:', err)), 100);
        });

        window.addEventListener('themechange', () => {
          updateThemeIcon().catch(err => console.error('Failed to update theme icon:', err));
        });

        updateThemeIcon().catch(err => console.error('Failed to update theme icon:', err));
      }
    }
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}
