# Retro - 團隊敏捷回顧工具

## 專案概述

Retro 是一個專為團隊設計的敏捷回顧（Retrospective）Web App，幫助團隊進行有效的回顧會議、追蹤改進項目並促進持續成長。

## 核心功能

- ✅ 支援多人即時協作（Socket.io）
- ✅ 房主 / 參與者 / 單人三種模式
- ✅ 匿名與實名兩種參與方式
- ✅ 使用者註冊、登入（JWT 認證）
- ✅ 會議資料儲存於後端 SQLite 資料庫
- ✅ 歷史回顧記錄查閱與匯出（Markdown）
- ✅ 深色 / 淺色主題、繁體中文 / English
- ✅ 響應式設計，支援 Desktop 與 Mobile

---

## 技術架構

### 後端（`server/`）

| 技術 | 用途 |
|------|------|
| Node.js + Express | HTTP API 伺服器 |
| Socket.io | 即時雙向通訊 |
| SQLite（DatabaseSync） | 資料持久化 |
| bcryptjs | 密碼雜湊 |
| jsonwebtoken | JWT 認證 |

### 前端（`client/`）

| 技術 | 用途 |
|------|------|
| Vanilla JS + ES Modules | SPA 應用主體 |
| Socket.io client | 即時通訊 |
| WebRTC（PeerJS） | P2P 輔助通道（編輯狀態同步等次要訊息） |
| localStorage | 儲存設定、auth token、已加入 meeting ID |

---

## 資料儲存策略

- **後端 SQLite**：所有會議室、回顧項目、留言、使用者資料
- **localStorage**：
  - `retro_auth_token` — JWT token
  - `retro_current_user` — 使用者基本資訊（name、email）
  - `retro_settings` — 主題、語言等 UI 偏好
  - `retro_local_history` — 曾加入的 meeting ID（guest 也適用）

---

## 專案結構

```
scrum/
├── server/
│   └── src/
│       ├── index.ts        # 伺服器入口
│       ├── app.ts          # Express 應用設定
│       ├── socket.ts       # Socket.io 事件
│       ├── db/index.ts     # SQLite 資料庫
│       ├── middleware/
│       │   └── auth.ts     # JWT 認證中介軟體
│       └── routes/
│           ├── auth.ts     # 登入 / 註冊 API
│           └── rooms.ts    # 會議室 API
└── client/
    ├── index.html
    └── js/
        ├── app.js
        ├── router.js
        ├── socket.js       # Socket 連線 + auth helpers
        ├── pages/          # home、host、join、retrospective、history、settings、login、register
        ├── components/     # Header、RetroCard、Toast、ExportModal ...
        ├── modes/          # HostMode、ParticipantMode
        ├── webrtc/         # PeerManager、DataChannel
        └── utils/          # theme、i18n、export、storage/
```

---

## 快速啟動

```bash
# 安裝依賴
cd server && npm install

# 開發模式（含 hot-reload）
npm run dev
```

伺服器預設跑在 `http://localhost:3000`，前端靜態檔案由 Express 提供。

---

## API 概覽

| 方法 | 路徑 | 說明 |
|------|------|------|
| POST | `/api/auth/register` | 註冊（name、email、password） |
| POST | `/api/auth/login` | 登入，回傳 JWT token |
| GET | `/api/auth/me` | 取得目前使用者（需 Bearer token） |
| POST | `/api/rooms` | 建立會議室 |
| GET | `/api/rooms/:meetingId` | 取得會議室資訊 |

Socket.io 事件另見 `server/src/socket.ts`。

---

## 使用者認證流程

1. 使用者至 `#/register` 建立帳號，或 `#/login` 登入
2. 成功後取得 JWT token，存於 `localStorage`
3. 後續 API 請求帶 `Authorization: Bearer <token>`
4. 未登入的 guest 仍可加入會議（以匿名方式參與）
