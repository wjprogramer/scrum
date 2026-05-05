import { LocalStorage } from './localStorage.js';

class StorageManager {
  constructor() {
    this.localStorage = new LocalStorage();
  }

  async getSettings() { return this.localStorage.getSettings(); }
  async saveSettings(settings) { return this.localStorage.saveSettings(settings); }
  async getRetrospectives() { return this.localStorage.getRetrospectives(); }
  async saveRetrospectives(retros) { return this.localStorage.saveRetrospectives(retros); }
  async getBlacklist() { return this.localStorage.getBlacklist(); }
  async saveBlacklist(list) { return this.localStorage.saveBlacklist(list); }

  clearHistory() { return this.localStorage.clearHistory(); }
  clearAll() { return this.localStorage.clearAll(); }

  // 存放 guest 或已登入使用者曾加入過的 meeting ID（實際資料在後端）
  getLocalHistory() {
    try {
      return JSON.parse(localStorage.getItem('retro_local_history') || '[]');
    } catch { return []; }
  }

  addLocalHistory(meetingId) {
    const list = this.getLocalHistory();
    if (!list.includes(meetingId)) {
      list.unshift(meetingId);
      localStorage.setItem('retro_local_history', JSON.stringify(list.slice(0, 50)));
    }
  }
}

export const storage = new StorageManager();
