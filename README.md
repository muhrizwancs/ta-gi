# Talent Acquisition Platform (.NET 11 + SQL Server + React)

A complete implementation of the **Talent Acquisition & Hiring Process Flow** across all 13 steps, with an **ASP.NET Core 11 Web API + Entity Framework Core + SQL Server** backend (`dotnet-backend/`, targeting `net11.0` configured for **.NET SDK `11.0.101`**) and React TypeScript frontend (`src/`).

## Run Locally in Visual Studio + SQL Server

### Prerequisites
- [Visual Studio 2022 (v17.14+) / Visual Studio 2026](https://visualstudio.microsoft.com/) (with **ASP.NET and web development** workload)
- [.NET 11 SDK (`11.0.101`)](https://dotnet.microsoft.com/download)
- [Node.js 20+](https://nodejs.org/) (for building the React frontend)
- SQL Server — **LocalDB** (included with Visual Studio), SQL Server Express, or SQL Server in Docker

### Option 1: One-Click Build & Launch (`run.bat`)
```bat
run.bat
```
This builds the React frontend (`dist/`) and starts the ASP.NET Core backend on **http://localhost:5050**.

### Option 2: Visual Studio (F5)
1. Build the React frontend once in the repository root:
   ```bash
   npm install
   npm run build
   ```
2. Open **`TalentAcquisition.sln`** in Visual Studio.
3. Ensure **`TalentAcquisition.Api`** is set as the Startup Project.
4. Press **F5** (or **Ctrl+F5**). Visual Studio launches **http://localhost:5050**, automatically creates the **`TalentAcquisitionPlatform`** database in SQL Server LocalDB (`EnsureCreatedAsync`), seeds initial roles, users, jobs, quizzes, and learning modules, and serves the React application.

### Option 3: Live Frontend Dev + .NET Backend
1. Run:
   ```bash
   npm run dev
   ```
   This automatically starts the ASP.NET Core `.NET` backend on `http://127.0.0.1:5050` (or connects to an already-running Visual Studio instance if `DOTNET_BACKEND_URL` is set) and serves the React dev frontend on `http://localhost:3000`.

## Database Configuration
Configured in `dotnet-backend/appsettings.json`:
```json
"ConnectionStrings": {
  "DefaultConnection": "Server=(localdb)\\MSSQLLocalDB;Database=TalentAcquisitionPlatform;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True"
}
```
On Windows, ASP.NET Core connects directly to SQL Server / LocalDB. On Linux/macOS when `(localdb)` is configured without an external SQL Server host, it automatically falls back to local SQLite (`dotnet-backend/talent_acquisition.db`).

## Accounts
- **Super Admin (single account)**: `muhrizwan@gmail.com` / `rizwan1234`
- **Demo Staff & Candidate** (password `rizwan1234`):
  - Talent Acquisition: `demo.talentacquisition@talentacquisition.local`
  - Management: `demo.management@talentacquisition.local`
  - Hiring Department: `demo.hiringdepartment@talentacquisition.local`
  - HR: `demo.hrdepartment@talentacquisition.local`
  - Candidate: `demo.candidate@talentacquisition.local`
