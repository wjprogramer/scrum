// SPA 應用程式入口
import { Router } from './router.js';
import { initTheme } from './utils/theme.js';
import { initI18n } from './utils/i18n.js';

window.retroState = {
  hostMode: null,
  participantMode: null,
  currentMeetingId: null,
  currentUserName: null,
};

class App {
  constructor() {
    this.router = new Router();
    this.init().catch(err => {
      console.error('App initialization failed:', err);
      const app = document.getElementById('app');
      if (app) {
        app.innerHTML = `
          <div style="padding: 2rem; text-align: center;">
            <h1>載入錯誤</h1>
            <p>應用程式初始化失敗，請重新整理頁面。</p>
            <p style="color: #999; font-size: 0.875rem;">${err.message}</p>
          </div>
        `;
      }
    });
  }

  async init() {
    await initTheme();
    await initI18n();
    await this.router.init();

    window.addEventListener('hashchange', () => {
      this.router.handleRoute().catch(err => console.error('Route handling failed:', err));
    });

    await this.router.handleRoute();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => new App());
} else {
  new App();
}
