// 設定頁面
import { t, applyTranslations } from '../utils/i18n.js';
import { setTheme, getCurrentTheme, getThemeSetting } from '../utils/theme.js';
import { setLanguage, getCurrentLanguage } from '../utils/i18n.js';
import { storage } from '../utils/storage/index.js';
import { Toast } from '../components/Toast.js';
import { ConfirmModal } from '../components/ConfirmModal.js';
import { getCurrentUser, setCurrentUser } from '../socket.js';

export class SettingsPage {
  constructor(params = {}, query = '') {
    this.container = null;
    this.isDestroyed = false;
  }

  async render(container) {
    this.isDestroyed = false;
    this.container = container;

    const currentTheme = await getCurrentTheme();
    const themeSetting = await getThemeSetting();
    const currentLang = getCurrentLanguage();
    const user = getCurrentUser();

    container.innerHTML = `
      <div class="page-container">
        <div class="main-content">
          <div class="container">
            <div style="margin-bottom: var(--spacing-lg);">
              <button class="btn btn-text" onclick="window.location.hash='/'">
                ← <span data-i18n="common.cancel"></span>
              </button>
            </div>

            ${user ? `
            <div class="card" style="margin-bottom: var(--spacing-lg);">
              <div class="card-header">
                <h3 class="card-title">帳號</h3>
              </div>
              <div class="card-body">
                <p style="margin-bottom: var(--spacing-md);">
                  <strong>${this.escapeHtml(user.name)}</strong><br>
                  <span class="text-muted" style="font-size: 0.875rem;">${this.escapeHtml(user.email)}</span>
                </p>
                <button class="btn btn-secondary" id="logout-btn">登出</button>
              </div>
            </div>
            ` : `
            <div class="card" style="margin-bottom: var(--spacing-lg);">
              <div class="card-header">
                <h3 class="card-title">帳號</h3>
              </div>
              <div class="card-body">
                <p class="text-muted" style="margin-bottom: var(--spacing-md);">尚未登入</p>
                <a href="#/login" class="btn btn-primary" style="margin-right: var(--spacing-sm);">登入</a>
                <a href="#/register" class="btn btn-secondary">註冊</a>
              </div>
            </div>
            `}

            <div class="card" style="margin-bottom: var(--spacing-lg);">
              <div class="card-header">
                <h2 class="card-title" data-i18n="settings.title"></h2>
              </div>
              <div class="card-body">
                <div style="margin-bottom: var(--spacing-lg);">
                  <label style="display: block; margin-bottom: var(--spacing-sm); font-weight: 500;" data-i18n="settings.theme"></label>
                  <select id="theme-select" style="width: 100%; padding: var(--spacing-md); border: 1px solid var(--border-color); border-radius: var(--radius-md);">
                    <option value="light" ${currentTheme === 'light' ? 'selected' : ''} data-i18n="settings.themeLight"></option>
                    <option value="dark" ${currentTheme === 'dark' ? 'selected' : ''} data-i18n="settings.themeDark"></option>
                    <option value="auto" ${themeSetting === 'auto' ? 'selected' : ''} data-i18n="settings.themeAuto"></option>
                  </select>
                </div>

                <div style="margin-bottom: var(--spacing-lg);">
                  <label style="display: block; margin-bottom: var(--spacing-sm); font-weight: 500;" data-i18n="settings.language"></label>
                  <select id="language-select" style="width: 100%; padding: var(--spacing-md); border: 1px solid var(--border-color); border-radius: var(--radius-md);">
                    <option value="zh-TW" ${currentLang === 'zh-TW' ? 'selected' : ''}>繁體中文</option>
                    <option value="en" ${currentLang === 'en' ? 'selected' : ''}>English</option>
                  </select>
                </div>
              </div>
            </div>

            <div class="card" style="margin-bottom: var(--spacing-lg);">
              <div class="card-header">
                <h3 class="card-title" data-i18n="settings.clearData"></h3>
              </div>
              <div class="card-body">
                <p class="text-muted" style="margin-bottom: var(--spacing-md);" data-i18n="common.confirmClear"></p>
                <button class="btn btn-danger" id="clear-history-btn" data-i18n="settings.clearHistory"></button>
                <button class="btn btn-danger" id="clear-all-btn" style="margin-left: var(--spacing-md);" data-i18n="settings.clearData"></button>
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <h3 class="card-title" data-i18n="settings.about"></h3>
              </div>
              <div class="card-body">
                <p class="text-muted">
                  Retro - 團隊回顧工具<br>
                  <span data-i18n="settings.version"></span>: 1.0.0
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    applyTranslations();
    this.bindEvents();
  }

  bindEvents() {
    // 登出
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        const modal = new ConfirmModal({
          title: '登出',
          message: '確定要登出嗎？',
          confirmText: '登出',
          cancelText: t('common.cancel'),
          confirmButtonClass: 'btn-secondary',
          onConfirm: () => {
            setCurrentUser(null, null);
            window.location.hash = '/';
          }
        });
        modal.show();
      });
    }

    // 主題切換
    const themeSelect = document.getElementById('theme-select');
    if (themeSelect) {
      themeSelect.addEventListener('change', async (e) => {
        await setTheme(e.target.value);
        Toast.success(t('common.success'));
      });
    }

    // 語言切換
    const languageSelect = document.getElementById('language-select');
    if (languageSelect) {
      languageSelect.addEventListener('change', (e) => {
        setLanguage(e.target.value);
        Toast.success(t('common.success'));
      });
    }

    // 清除歷史記錄
    const clearHistoryBtn = document.getElementById('clear-history-btn');
    if (clearHistoryBtn) {
      clearHistoryBtn.addEventListener('click', () => {
        const modal = new ConfirmModal({
          title: t('settings.clearHistory'),
          message: t('common.confirmClear'),
          confirmText: t('settings.clearHistory'),
          cancelText: t('common.cancel'),
          confirmButtonClass: 'btn-danger',
          onConfirm: () => {
            storage.clearHistory();
            Toast.success(t('common.success'));
          }
        });
        modal.show();
      });
    }

    // 清除所有資料
    const clearAllBtn = document.getElementById('clear-all-btn');
    if (clearAllBtn) {
      clearAllBtn.addEventListener('click', () => {
        const modal = new ConfirmModal({
          title: t('settings.clearData'),
          message: t('common.confirmClear'),
          confirmText: t('settings.clearData'),
          cancelText: t('common.cancel'),
          confirmButtonClass: 'btn-danger',
          onConfirm: () => {
            storage.clearAll();
            Toast.success(t('common.success'));
            setTimeout(() => {
              window.location.hash = '/';
              window.location.reload();
            }, 1000);
          }
        });
        modal.show();
      });
    }
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  destroy() {
    this.isDestroyed = true;
    this.container = null;
  }
}
