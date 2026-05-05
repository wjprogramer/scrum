// 歷史記錄頁面
import { t } from '../utils/i18n.js';
import { storage } from '../utils/storage/index.js';
import { Router } from '../router.js';
import { Toast } from '../components/Toast.js';
import { ExportModal } from '../components/ExportModal.js';
import { ConfirmModal } from '../components/ConfirmModal.js';
import { iconoirIcons } from '../utils/iconoir.js';

export class HistoryPage {
  constructor(_params = {}, _query = '') {
    this.router = new Router();
    this.retrospectives = [];
    this.isDestroyed = false;
    this.renderContainer = null;
  }

  async render(container) {
    this.isDestroyed = false;
    this.renderContainer = container;

    this.loadRetrospectives();

    container.innerHTML = `
      <div class="page-container">
        <div class="main-content">
          <div class="container">
            <div style="margin-bottom: var(--spacing-lg);">
              <button class="btn btn-text" onclick="window.location.hash='/'">
                ← ${t('common.cancel')}
              </button>
            </div>

            <div class="card card-no-hover">
              <div class="card-header" style="display: flex; justify-content: space-between; align-items: center;">
                <h2 class="card-title">${t('history.title')}</h2>
                ${this.retrospectives.length > 0 ? `
                <button class="btn btn-danger btn-sm" id="clear-history-btn" style="padding: var(--spacing-sm) var(--spacing-md); font-size: 0.875rem; display: inline-flex; align-items: center; gap: var(--spacing-xs);">
                  ${iconoirIcons.trash(2.5, 16)} 清空歷史
                </button>
                ` : ''}
              </div>
              <div class="card-body" id="history-list">
                ${this.renderHistoryList()}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.bindEvents();
  }

  loadRetrospectives() {
    this.retrospectives = storage.localStorage.getRetrospectives();
    this.retrospectives.sort((a, b) => {
      const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
      const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
      return timeB - timeA;
    });
  }

  renderHistoryList() {
    if (this.retrospectives.length === 0) {
      return `<p class="text-muted" style="text-align: center; padding: var(--spacing-2xl);">${t('history.noHistory')}</p>`;
    }

    return this.retrospectives.map((retro, index) => {
      const itemCount = (retro.items?.howDoYouFeel?.length || 0) +
                       (retro.items?.whatWentWell?.length || 0) +
                       (retro.items?.whatDidntGoWell?.length || 0) +
                       (retro.items?.whatNeedsChange?.length || 0) +
                       (retro.items?.shoutOuts?.length || 0);

      return `
        <div class="card card-enter" style="margin-bottom: var(--spacing-md); animation-delay: ${index * 0.1}s;" data-id="${retro.id}">
          <div class="card-body">
            <div style="display: flex; justify-content: space-between; align-items: start;">
              <div style="flex: 1;">
                <h3 style="margin-bottom: var(--spacing-sm);">
                  ${this.escapeHtml(retro.title || t('retrospective.title'))}
                </h3>
                <p class="text-muted" style="margin-bottom: var(--spacing-sm);">
                  ${retro.createdAt ? `
                    <span style="font-size: 0.875rem;">${this.formatDateTime(retro.createdAt)}</span>
                  ` : ''}
                </p>
                <p class="text-muted" style="font-size: 0.875rem; margin-bottom: var(--spacing-sm);">
                  ${itemCount} ${t('history.items') || '個項目'}
                </p>
                ${retro.description ? `<p class="text-muted" style="font-size: 0.875rem; margin-top: var(--spacing-sm);">${this.escapeHtml(retro.description)}</p>` : ''}
              </div>
              <div style="display: flex; gap: var(--spacing-sm);">
                <button class="btn btn-outline-primary btn-sm view-btn" title="${t('history.view')}" style="width: 40px; height: 40px; padding: 0; min-width: 40px; min-height: 40px;">
                  ${iconoirIcons.eye(2.5)}
                </button>
                <button class="btn btn-outline-accent btn-sm export-btn" title="${t('history.export')}" style="width: 40px; height: 40px; padding: 0; min-width: 40px; min-height: 40px;">
                  ${iconoirIcons.download(2.5)}
                </button>
                <button class="btn btn-outline-danger btn-sm delete-btn" title="${t('history.delete')}" style="width: 40px; height: 40px; padding: 0; min-width: 40px; min-height: 40px;">
                  ${iconoirIcons.trash(2.5)}
                </button>
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  bindEvents() {
    const list = document.getElementById('history-list');
    if (!list) return;

    list.addEventListener('click', (e) => {
      const card = e.target.closest('.card');
      if (!card) return;

      const id = card.dataset.id;
      const retro = this.retrospectives.find(r => r.id === id);
      if (!retro) return;

      if (e.target.closest('.view-btn')) {
        this.viewRetro(retro);
      } else if (e.target.closest('.export-btn')) {
        this.exportRetro(retro);
      } else if (e.target.closest('.delete-btn')) {
        this.deleteRetro(id);
      }
    });

    const clearBtn = document.getElementById('clear-history-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => this.clearHistory());
    }
  }

  viewRetro(retro) {
    this.router.navigate(`/retrospective/${retro.id}?from=history`);
  }

  exportRetro(retro) {
    const modal = new ExportModal(retro, retro.items || {
      howDoYouFeel: [],
      whatWentWell: [],
      whatDidntGoWell: [],
      whatNeedsChange: [],
      shoutOuts: []
    });
    modal.show();
  }

  deleteRetro(id) {
    const modal = new ConfirmModal({
      title: t('common.confirm'),
      message: t('common.confirmDelete'),
      confirmText: t('common.delete'),
      cancelText: t('common.cancel'),
      confirmButtonClass: 'btn-danger',
      onConfirm: () => {
        const result = storage.localStorage.deleteRetrospective(id);
        if (result) {
          Toast.success(t('common.success'));
          this.loadRetrospectives();
          this.refreshList();
        } else {
          Toast.error(t('common.error'));
        }
      }
    });
    modal.show();
  }

  clearHistory() {
    const modal = new ConfirmModal({
      title: t('common.confirm'),
      message: '確定要清空所有歷史紀錄嗎？此操作無法復原。',
      confirmText: t('common.confirm'),
      cancelText: t('common.cancel'),
      confirmButtonClass: 'btn-danger',
      onConfirm: () => {
        storage.clearHistory();
        Toast.success('已清空歷史紀錄');
        this.retrospectives = [];
        this.refreshList();
      }
    });
    modal.show();
  }

  refreshList() {
    if (this.isDestroyed || !this.renderContainer) return;
    const list = document.getElementById('history-list');
    if (list && this.renderContainer.contains(list)) {
      list.innerHTML = this.renderHistoryList();
      this.bindEvents();
    }
  }

  formatDateTime(timestamp) {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}`;
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  destroy() {
    this.isDestroyed = true;
    this.renderContainer = null;
  }
}
