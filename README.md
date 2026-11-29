# AttendOptima — Attendance Monitoring & Possibility Assistant

An interactive web application that connects to the **Adamas University Student Portal (UMS)** (`https://adamasknowledgecity.ac.in/student/login`) to fetch your live subject-wise attendance, calculate **all upcoming attendance possibilities**, and automatically highlight the **default optimum path** that strictly maintains **≥ 75% attendance**.

---

## Key Features

- **Live Adamas University UMS Sign-In:**
- **Same‑Day Quick Logger:** Buttons to +1 Attended / +1 Missed and a Re‑sync UMS action directly from the Upcoming Days simulator.
  - Sign in with your full registration number and UMS password.
  - A local Node/Express proxy (`server.js`) handles the Laravel CSRF token and session cookies, fetches your dashboard and attendance tables, and loads every subject listed under your name.
  - Includes a **Sample Demo (`2023BCS0142`)** mode so anyone can explore the calculator without university credentials.
- **Default 75% Optimum Possibility:**
  - Uses exact integer cross-multiplication (`attended * 10000 >= targetPct * 100 * conducted`) to avoid floating-point rounding errors around `75.00%`.
  - Automatically computes the **minimum number of upcoming classes you must attend** (and **maximum classes you can safely skip**) for each subject to strictly stay at or above **75%**.
  - If a subject is currently below 75% and cannot cross 75% within the selected window, it automatically switches to **Recovery Optimum** (100% attendance in the window + exact number of additional classes needed afterward).
- **All Possibilities & Custom Needs Explorer:**
  - Click **All Possibilities** on any subject to inspect every possible outcome (`0` to `U` upcoming classes).
  - Filter outcomes by **Strictly ≥ 75% Only**, a **Custom Target %** (e.g. `80%`, `85%`), or **Minimum Skips Desired**, or drag the interactive **What-If Simulator** slider.
- **Upcoming Days Leave & Holiday Simulator:**
  - Switch between **7, 14, 21, or 30-day** forecast windows.
  - Click any upcoming date tile to cycle between **Attend → Skip Day → Holiday** and immediately see the projected impact across all subjects.
- **Subject & Weekly Timetable Editor:**
  - Add, edit, or remove subjects, adjust `attended / conducted` counts, and set your Mon–Sat weekly class schedule. Changes are saved locally in `localStorage` per registration number.
- **Dual Theme (Dark Glassmorphism + Crisp Light SaaS) & Responsive Split-Pane:**
  - Toggle between **Dark Glassmorphism** (`#131B2B`, `#2F4A63`, `#5B91A3`, `#CFEAE0`) and **Crisp Light SaaS** (`#CB7087`, `#EDBECA`, `#FFD6DC`, `#FFF1E4`) with theme preference saved in `localStorage`.
  - Features a **3-Step Onboarding Banner** on the sign-in screen, a **desktop split-pane** layout (subjects on the left, sticky leave simulator on the right), and a **mobile-friendly** single-column layout.

---

## Tech Stack

- **Frontend:** React 18, Vite 5, Lucide React
- **Backend Proxy:** Node.js, Express, Cheerio
- **Styling:** Custom CSS with accessible form validation (`:user-invalid`, `aria-invalid`) and native `<dialog>` modals

---

## Getting Started

### Prerequisites

- **Node.js** (v18+ recommended; uses native `fetch` and `headers.getSetCookie()`)
- **npm**

### 1. Install Dependencies

```bash
npm install
```

### 2. Start the Backend Proxy & Frontend Dev Server

Open **two terminals** in the project root:

**Terminal 1 — Start the Adamas UMS proxy (port `3001`):**
```bash
npm run server
```

**Terminal 2 — Start the Vite frontend (port `5173`):**
```bash
npm run dev
```

Open **http://localhost:5173/** in your browser. Vite automatically proxies `/api/*` requests to `http://localhost:3001`.

### 3. Production Build

```bash
npm run build
npm run preview
```

---

## How to Use

1. **Sign In:**
   - Enter your **Full Registration Number** and **Adamas UMS Password**, then click **Sign In & Fetch Real Attendance**.
   - *(Optional)* Click **Or Try Sample Demo (`2023BCS0142`)** to test all features with preloaded sample subjects.
2. **Review Your Default Optimum Strategy:**
   - At the top of the dashboard, check your **Aggregate Attendance**, **Subjects ≥ 75% Now**, and the **Optimum 75% Path** summary.
   - Each subject card displays its current ratio, a progress bar with a `75%` marker, current safe bunks (or recovery classes needed), and its **Optimum (75% Strict)** recommendation.
3. **Set Your Weekly Timetable (Recommended):**
   - Click **Edit** on any subject card to match its exact **Mon–Sat** class counts per week so upcoming class counts over 7/14/21/30 days are exact.
4. **Explore All Possibilities:**
   - Click **All Possibilities** on a subject to view the full outcome table, test scenarios with the slider, or filter by your custom target percentage / desired skips.
5. **Plan Leaves Ahead of Time:**
   - Scroll to **Upcoming Days Leave & What-If Simulator**, pick your forecast window (`7`, `14`, `21`, or `30` days), and click specific dates to mark them as **Skip Day** or **Holiday** to verify that all subjects remain `>= 75%`.

---

## Project Structure

```text
attendance-assistant/
├── index.html                        # App entry HTML
├── package.json                      # Scripts & dependencies
├── server.js                         # Express proxy for Adamas University UMS
├── vite.config.js                    # Vite config + /api proxy to :3001
└── src/
    ├── main.jsx                      # React root mount
    ├── App.jsx                       # Dashboard, KPI summary & subject grid
    ├── components/
    │   ├── LoginPortal.jsx           # Student sign-in form, 3-step onboarding & demo trigger
    │   ├── PossibilityModal.jsx      # All possibilities table, filters & slider
    │   ├── SubjectEditorModal.jsx    # Add/edit subject & Mon-Sat schedule
    │   ├── ThemeToggle.jsx           # Dark Glassmorphism / Crisp Light SaaS toggle
    │   └── UpcomingPlanner.jsx       # Day-by-day leave & holiday simulator
    ├── data/
    │   └── sampleProfiles.js         # Sample demo profile & localStorage persistence
    ├── styles/
    │   └── index.css                 # Application styles & accessible form states
    └── utils/
        └── attendanceMath.js         # Exact attendance & optimum possibility math
```

---

## Privacy & Security

- Your registration number and password are sent **only** from your browser to your own local proxy (`http://localhost:3001/api/adamas/login`) and forwarded over HTTPS to `https://adamasknowledgecity.ac.in/student/login`.
- Passwords are **never** stored on disk or in `localStorage`.
- Subject counts and custom schedules are stored locally in your browser's `localStorage` under your registration number.
