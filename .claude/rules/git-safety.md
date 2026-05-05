---
description: 禁止 Agent 主動 commit 或 push
---

- **禁止主動執行 `git commit`**：除非使用者明確要求（如「請幫我 commit」「請提交這些變更」），否則不得自行建立 commit。
- **禁止主動執行 `git push`**：任何推送操作都必須等待使用者明確授權，每次授權僅對該次操作有效。
- **禁止 `--no-verify`**：不得跳過 pre-commit hook，若 hook 失敗需排查根本原因。
- **禁止 force push 到 main/master**：如使用者要求，需先警告風險並確認。
- 修改檔案、執行測試、閱讀程式碼等本地可逆操作可自由進行，無需額外確認。
