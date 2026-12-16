# Talent Acquisition Platform (.NET 10 / 11 + SQL Server + React)

A complete implementation of the **Talent Acquisition & Hiring Process Flow** across all 13 steps, with an **ASP.NET Core 10 Web API + Entity Framework Core 10 + SQL Server** backend (`dotnet-backend/`, targeting `net10.0` with `LatestMajor` roll-forward for `.NET 10.0.16` and `.NET 11.0.1`) and React TypeScript frontend (`src/`).

## Run Locally in Visual Studio + SQL Server

### Prerequisites
- [Visual Studio 2022 (17.14+) / Visual Studio 2026](https://visualstudio.microsoft.com/) (with **ASP.NET and web development** workload)
- [.NET 10 SDK (`10.0.x`) / .NET 11 SDK (`11.0.x`)](https://dotnet.microsoft.com/download)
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

### Option 3: Live Frontend Dev + Visual Studio Backend
1. Start **`TalentAcquisition.Api`** from Visual Studio (`http://localhost:5050`).
2. In the root folder, run:
   ```bash
   set DOTNET_BACKEND_URL=http://localhost:5050
   npm run dev
   ```
   (macOS/Linux: `DOTNET_BACKEND_URL=http://localhost:5050 npm run dev`)

## SQL Server Connection String
Configured in `dotnet-backend/appsettings.json`:
```json
"ConnectionStrings": {
  "DefaultConnection": "Server=(localdb)\\MSSQLLocalDB;Database=TalentAcquisitionPlatform;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True"
}
```
Update `Server=...` to `.\SQLEXPRESS` or your SQL Server instance if not using Visual Studio LocalDB.

## Accounts
- **Super Admin (single account)**: `muhrizwan@gmail.com` / `rizwan1234`
- **Demo Staff & Candidate** (password `rizwan1234`):
  - Talent Acquisition: `demo.talentacquisition@talentacquisition.local`
  - Management: `demo.management@talentacquisition.local`
  - Hiring Department: `demo.hiringdepartment@talentacquisition.local`
  - HR: `demo.hrdepartment@talentacquisition.local`
  - Candidate: `demo.candidate@talentacquisition.local`
