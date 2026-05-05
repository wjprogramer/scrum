// Storage（簡化版：僅 localStorage）
import { LocalStorage } from './localStorage.js';

class StorageManager {
  constructor() {
    this.localStorage = new LocalStorage();
  }

  async getSettings() { return this.localStorage.getSettings(); }
  async saveSettings(settings) { return this.localStorage.saveSettings(settings); }
  async getRetrospectives() { return this.localStorage.getRetrospectives(); }
  async saveRetrospectives(retros) { return this.localStorage.saveRetrospectives(retros); }
  async getUserData() { return this.localStorage.getUserData(); }
  async saveUserData(data) { return this.localStorage.saveUserData(data); }
  async getBlacklist() { return this.localStorage.getBlacklist(); }
  async saveBlacklist(list) { return this.localStorage.saveBlacklist(list); }

  // Local history: only stores meetingId references (actual data on server)
  getLocalHistory() {
    try {
      return JSON.parse(localStorage.getItem('retro_local_history') || '[]');
    } catch { return []; }
  }

  isUsingGoogleDrive() { return false; }
  async initGoogleDrive() { return false; }

  // Google Drive stub（已移除，回傳空資料避免舊頁面壞掉）
  googleDrive = {
    async getRetrospectives() { return []; },
    async saveRetrospectives() {},
    async deleteRetrospective() { return true; },
    async clearHistory() {},
    isAuthenticated() { return false; },
  };
}

export const storage = new StorageManager();
