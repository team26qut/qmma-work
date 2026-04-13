# QMMA API — Claude Code Rules

## Project Overview
Express.js API with a React frontend (Vite) mounted at `/`. API routes live under `/api/`.

## Protected Files — DO NOT EDIT
The following files and folders are locked. You may read them for context, but never modify them directly:
- `.env` and any `.env.*` files
- `app.js`
- `routes/` — all files
- `services/` — all files
- `middleware/` — all files

If a change is needed in any of these protected files, describe the exact change required (file name, line number or function, what to add/remove/modify) so I can apply it manually.

## React Frontend — FULL ACCESS
You have full read and write access to everything inside `react/` and `public/react-mini/`. You can create, edit, delete, and restructure files freely in these directories.

## General Rules
- Never modify files unless explicitly asked.
- Never refactor, rename, or reorganise code I didn't mention.
- Only edit the specific file(s) I reference in my request.
- Do not install npm packages in the root project without asking — the React app has its own `package.json` in `react/`.
- Always use `credentials: 'include'` when making fetch requests to API endpoints from React.
- The API uses httpOnly cookies (`securityToken`) for auth — do not attempt localStorage or sessionStorage token handling.

## Tech Stack
- **Backend:** Node.js, Express, ESM modules, custom ORM (Raman ORM), MySQL
- **Frontend:** React 19, Vite, react-router-dom
- **Auth:** JWT via httpOnly cookie, bcrypt passwords
- **File uploads:** express-fileupload

## Ignore
- /vendor/, /node_modules/, /storage/, /bootstrap/cache/

## Current Focus
- Implementing user authentication (register, login, logout) in the React frontend
- Building out the user profile page with editable fields
- Building Artifacts management page
- Creating CSV file upload page that generates entries in the database