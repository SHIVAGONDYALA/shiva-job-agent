# Shiva Job Agent

### AI-Powered Job Discovery, Resume Tailoring & Application Management

Shiva Job Agent is a local-first job search and application workspace built with Python and FastAPI. It combines job discovery, profile-based job matching, resume analysis, AI-assisted application preparation, and controlled browser automation through a browser-based dashboard.

The platform helps candidates discover relevant opportunities, evaluate job compatibility, identify skill gaps, prepare tailored application materials, and manage application workflows from a single workspace.

**Project Focus:** Job Discovery | AI-Assisted Career Tools | Resume Tailoring | Application Workflow Automation

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Key Features](#key-features)
3. [Technology Stack](#technology-stack)
4. [System Architecture](#system-architecture)
5. [Project Structure](#project-structure)
6. [Git and Local Setup](#git-and-local-setup)
7. [Start the Application](#start-the-application)
8. [First-Use Checklist](#first-use-checklist)
9. [What Is Available Now](#what-is-available-now)
10. [API Reference](#api-reference)
11. [AI Provider Configuration](#ai-provider-configuration)
12. [Job Source Configuration and Coverage](#job-source-configuration-and-coverage)
13. [Application Safety](#application-safety)
14. [Database and Storage](#database-and-storage)
15. [Testing](#testing)
16. [Security and Privacy](#security-and-privacy)
17. [Current Limitations](#current-limitations)
18. [Future Roadmap](#future-roadmap)

---

## Project Overview

Job searching involves several repetitive activities:

- Finding relevant job opportunities across multiple sources.
- Comparing job descriptions with candidate skills and experience.
- Identifying missing skills and experience requirements.
- Customizing resumes for individual opportunities.
- Preparing cover letters and screening answers.
- Tracking application progress and submission status.

Shiva Job Agent brings these activities into one local workspace.

The application uses configurable job discovery sources and candidate preferences to evaluate opportunities. Optional AI integration supports resume analysis and application material generation, while an approval-based workflow helps candidates review applications before submission.

The project is designed around three principles:

1. **Relevance:** Prioritize opportunities based on candidate preferences and compatibility.
2. **Automation:** Reduce repetitive job-search and application preparation work.
3. **User Control:** Keep application review and submission under explicit user approval.

---

## Key Features

### 1. Job Discovery

- Discover opportunities through configured job sources.
- Support for Remotive, Greenhouse, Lever and Adzuna connectors.
- Configurable discovery settings and request budgets.
- Normalize job information from different providers.
- Create and manage discovery batches.
- Deduplicate discovered opportunities.

### 2. Job Matching and Evaluation

- Role-family matching.
- Technical skill compatibility evaluation.
- Location compatibility checks.
- Experience and salary preference evaluation.
- Job compatibility scoring.
- Identification of missing or unmatched requirements.
- Flags for opportunities requiring manual review.

### 3. Resume Management

- Upload PDF, DOCX, TXT and Markdown resumes.
- Extract resume content for analysis.
- Analyze technical skills and experience.
- Identify strengths and potential skill gaps.
- Generate a master resume draft.
- Prepare job-specific resume drafts.

Scanned PDFs may require OCR and are not guaranteed to be fully extractable.

### 4. AI-Assisted Career Tools

- AI-backed resume analysis.
- Job-specific resume tailoring.
- Cover letter generation.
- Screening-question answer preparation.
- Local AI support through Ollama.
- Hosted AI support through OpenAI.

AI-generated content is a draft and must be reviewed for accuracy.

### 5. Application Management

- Create discovery batches.
- Review shortlisted opportunities.
- Prepare application packets.
- Generate tailored resumes and cover letters.
- Track application status.
- Maintain application history.
- Download prepared documents.
- Export job tracking information to Excel.

### 6. Browser Automation

- Inspect supported application forms.
- Use Playwright with Google Chrome.
- Fill supported application fields.
- Detect login requirements and CAPTCHA.
- Stop when required information is unavailable.
- Check employer confirmation after submission.
- Record unverified outcomes for manual review.

Application submission requires explicit user approval.

---

## Technology Stack

| Category | Technology |
|---|---|
| Programming Language | Python |
| Backend Framework | FastAPI |
| Frontend | HTML, CSS, JavaScript |
| Database | SQLite |
| ORM | SQLAlchemy |
| Data Validation | Pydantic |
| HTTP Requests | Requests |
| AI Integration | Ollama, OpenAI API |
| Browser Automation | Playwright, Google Chrome |
| Resume Processing | pypdf, python-docx |
| Excel Export | openpyxl |
| Application Server | Uvicorn |
| Version Control | Git and GitHub |
| Testing | Python unittest |

---

## System Architecture

Shiva Job Agent uses a modular architecture consisting of a browser-based frontend, FastAPI backend, discovery and matching modules, AI integrations, browser automation and database persistence.

### High-Level Architecture

```mermaid
flowchart TD
    A["User"] --> B["Browser Dashboard"]
    B --> C["FastAPI Backend"]

    C --> D["Job Discovery"]
    C --> E["Job Matching"]
    C --> F["Resume Management"]
    C --> G["Application Workflow"]
    C --> H["AI Integration"]

    D --> I["Configured Job Sources"]
    E --> J["Candidate Profile and Preferences"]
    F --> K["Resume Extraction"]
    H --> L["Ollama / OpenAI"]

    G --> M["Playwright and Chrome"]

    C --> N["SQLAlchemy"]
    N --> O["SQLite Database"]
```

### Main Components

**Frontend – Static Dashboard**

Implemented using HTML, CSS and JavaScript. Provides the dashboard, career preferences, resume management, job discovery, application tracking and agent interaction interfaces.

**Backend – FastAPI**

Handles HTTP requests, API endpoints, application workflows, background tasks and database interactions.

**Job Discovery – discovery.py**

Retrieves job opportunities from configured providers and normalizes their information.

**Job Matching – matching.py**

Evaluates opportunities against candidate profiles, target roles, skills and preferences.

**Application Portal – application_portal.py**

Uses Playwright to inspect and interact with supported browser-based application forms.

**AI Integration – main.py**

Supports local Ollama and hosted OpenAI providers for AI-assisted resume analysis and application material generation.

**Database**

Uses SQLAlchemy with SQLite as the default local database.

---

## Project Structure

```text
ShivaJobAgent/
│
├── static/
│   ├── index.html
│   ├── app.js
│   └── styles.css
│
├── uploads/                       # Local uploaded resumes and browser data
├── exports/                       # Generated exports
│
├── main.py                        # FastAPI application and API routes
├── discovery.py                   # Job discovery integrations
├── matching.py                    # Job matching and evaluation
├── application_portal.py          # Browser form inspection and submission
│
├── test_discovery.py               # Discovery tests
├── test_pipeline.py                # Pipeline tests
├── test_roles.py                   # Role matching tests
├── test_workflow.py                # Application workflow tests
│
├── requirements.txt                # Python dependencies
├── README.md                       # Project documentation
├── .gitignore                      # Git ignore rules
│
├── job_sources.example.json        # Example job-source configuration
└── resume_profile.example.json    # Example candidate profile
```

Local databases, private configurations, backups, uploaded resumes and generated files are excluded from version control.

---

## Git and Local Setup

The repository keeps source code, tests and example configuration templates.

It excludes:

- Local SQLite databases.
- Uploaded resumes.
- Generated exports.
- Candidate profile information.
- Source credentials.
- API keys and environment files.
- Python virtual environments.
- Logs and backup snapshots.

### Clone the Repository

```powershell
git clone https://github.com/SHIVAGONDYALA/shiva-job-agent.git

cd shiva-job-agent
```

### Create Private Local Configuration

After cloning, create your local settings:

```powershell
if (-not (Test-Path job_sources.json)) {
    Copy-Item job_sources.example.json job_sources.json
}

if (-not (Test-Path resume_profile.json)) {
    Copy-Item resume_profile.example.json resume_profile.json
}
```

Fill in your own candidate profile and preferences locally.

Do not commit:

- `resume_profile.json`
- `job_sources.json`
- `.env` files
- Uploaded resumes
- API keys or access tokens

### Create a Python Virtual Environment

```powershell
python -m venv .venv
```

### Install Dependencies

```powershell
& ".\.venv\Scripts\python.exe" -m pip install -r requirements.txt
```

### Install Playwright Browser Support

```powershell
& ".\.venv\Scripts\python.exe" -m playwright install chrome
```

Ensure Google Chrome is installed for browser automation.

---

## Start the Application

From the project folder in PowerShell:

```powershell
& ".\.venv\Scripts\python.exe" -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

The application runs locally at:

| Resource | URL |
|---|---|
| Dashboard | http://127.0.0.1:8000/ |
| API Documentation | http://127.0.0.1:8000/docs |
| Health Check | http://127.0.0.1:8000/health |
| Application Status | http://127.0.0.1:8000/api/status |

Keep the server bound to localhost. The current API does not provide user authentication.

The website stores uploaded resumes under `uploads/`, exports under `exports/`, and workflow state in `jobs.db`.

Existing job rows are preserved; startup creates missing database tables. `SHIVA_JOB_DATABASE_URL` can point to another SQLAlchemy database URL.

---

## First-Use Checklist

1. Open **Career preferences** and confirm target roles, locations, salary and experience range. Saving updates the website settings and the existing matching/discovery configuration.

2. Upload a current PDF, DOCX, TXT or Markdown resume in **Resume**. Scanned PDFs may need OCR and are reported as such.

3. If you want AI resume analysis or tailored application materials, explicitly enable resume-processing consent in Preferences. Resume content is not sent to the AI provider while consent is off.

4. Choose an AI provider.

   **Local option – Ollama:**

   - Install [Ollama for Windows](https://ollama.com/download/windows).
   - Open Ollama.
   - Download the configured model:

   ```powershell
   ollama pull qwen3.5:2b-q4_K_M
   ```

   - In the same PowerShell window used to start the agent, configure:

   ```powershell
   $env:SHIVA_AI_PROVIDER="ollama"
   $env:OLLAMA_MODEL="qwen3.5:2b-q4_K_M"
   ```

   - Restart the server after changing provider settings.

   The model runs on your computer and uses local RAM and processing resources. Output quality may be more limited than larger models. The first response can take longer while the model loads.

   **Hosted option – OpenAI:**

   Configure:

   ```powershell
   $env:SHIVA_AI_PROVIDER="openai"
   $env:OPENAI_API_KEY="YOUR_API_KEY"
   ```

   Optionally configure `OPENAI_MODEL`.

   Hosted API usage may cost money. Never paste API keys into chat or save them in project files.

5. Install browser automation using the project virtual environment:

   ```powershell
   & ".\.venv\Scripts\python.exe" -m pip install -r requirements.txt
   ```

   Ensure Google Chrome and the Playwright browser installation are available. The submission workflow launches Chrome with a separate persistent local profile under `uploads/application-browser-profile`.

6. Run resume analysis. Review the 20 role suggestions, ATS keywords, strengths, gaps, questions and master resume draft. Generated content is a draft and must be checked for accuracy.

7. Start a discovery batch. The matching route and score are preserved; inspect source links and eligibility before proceeding.

8. Open a batch and choose **Prepare up to 10 applications**. The agent prepares target-role packets as one background run and saves each tailored resume, cover letter, supported answer and missing-information list in **Applications**.

9. Review the entire group. Each approval is limited to 10 individually selected applications, with a hard cap of 35 submissions per local calendar day.

   Chrome opens using the separate profile. Login walls, CAPTCHA, unsupported forms and unknown required answers stop the affected application; the agent does not guess. A detected employer confirmation is recorded for later verification.

10. Export the tracker from **Job discovery** or **Applications** to an Excel workbook.

---

## What Is Available Now

- Existing role, skill, location, experience and salary matching.
- Discovery batches and job deduplication.
- Approval workflow and application drafts.
- Dashboard, resume upload and extraction.
- Career preferences and agent chat.
- Background task status and application history.
- Excel export.
- AI-backed resume analysis and per-job resume, cover-letter and screening-answer drafts through Ollama or OpenAI when the provider is ready and resume-processing consent is enabled.
- One-click preparation of up to 10 target-role application packets.
- Persistent application materials in `jobs.db`.
- DOCX downloads from **Applications**.
- Explicit approval for supported browser submissions.
- Role matching through `GET /jobs/{job_id}/match`.

The local Ollama option sends prompts to the Ollama service on this computer and does not need an OpenAI key or API credits.

A local model still uses your computer's resources and its output quality may differ from hosted models.

Without either provider ready, local matching, discovery, review, status tracking and the rest of the UI continue to work, while AI analysis and tailoring report why the provider is unavailable.

---

## API Reference

FastAPI exposes interactive API documentation at:

```text
http://127.0.0.1:8000/docs
```

The following is a selected endpoint reference based on the current application routes.

### Health and Status

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Health check |
| GET | `/api/status` | Application status |
| GET | `/sources` | Job-source readiness |

### Job Management

| Method | Endpoint | Description |
|---|---|---|
| POST | `/jobs` | Create a job record |
| GET | `/jobs` | Retrieve jobs |
| GET | `/jobs/search` | Search jobs |
| PATCH | `/jobs/{job_id}/status` | Update job status |
| GET | `/jobs/{job_id}/match` | Evaluate job matching |

### Discovery and Batches

| Method | Endpoint | Description |
|---|---|---|
| POST | `/batches/discover` | Discover job opportunities |
| GET | `/batches` | Retrieve discovery batches |
| GET | `/batches/{batch_id}` | Retrieve a batch |
| POST | `/batches/{batch_id}/approve` | Approve a batch |

### Resume and Preferences

| Method | Endpoint | Description |
|---|---|---|
| GET | `/profile` | Retrieve profile information |
| GET | `/api/agent/workspace` | Retrieve agent workspace |
| PUT | `/api/agent/preferences` | Update preferences |
| POST | `/api/agent/resumes` | Upload a resume |
| GET | `/api/agent/resumes/{resume_id}/download` | Download a resume |

### AI and Application Workflow

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/agent/analyze-resume` | Start resume analysis |
| POST | `/api/agent/discover` | Start agent discovery |
| POST | `/api/agent/jobs/{job_id}/tailor` | Prepare job-specific materials |
| POST | `/api/agent/applications/prepare-batch` | Prepare application packets |
| POST | `/api/agent/applications/submit-batch` | Submit an approved batch |
| GET | `/api/agent/applications` | Retrieve applications |
| GET | `/api/agent/applications/daily-limit` | Retrieve daily submission limit |
| GET | `/api/agent/tasks` | Retrieve background tasks |
| GET | `/api/agent/tasks/{task_id}` | Retrieve task status |
| GET | `/api/agent/messages` | Retrieve agent messages |
| POST | `/api/agent/chat` | Send an agent chat message |

### Exports

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/exports/jobs.xlsx` | Export job tracking workbook |

This is a selected reference, not an exhaustive OpenAPI specification. Use `/docs` to inspect actual request and response schemas.

---

## AI Provider Configuration

The application supports two AI providers.

### Ollama – Local AI

Default configuration:

```text
SHIVA_AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen3.5:2b-q4_K_M
```

Install Ollama:

https://ollama.com/download/windows

Download the model:

```powershell
ollama pull qwen3.5:2b-q4_K_M
```

Verify installed models:

```powershell
ollama list
```

The local model uses your computer's processing resources. Performance depends on available memory, CPU/GPU and model size.

### OpenAI – Hosted AI

Configure the provider:

```powershell
$env:SHIVA_AI_PROVIDER="openai"
$env:OPENAI_API_KEY="YOUR_API_KEY"
```

Optionally configure:

```powershell
$env:OPENAI_MODEL="YOUR_SUPPORTED_MODEL"
```

Hosted API usage may incur charges.

Never commit API credentials or store them in public configuration files.

### Resume Processing Consent

Resume content may contain sensitive personal information.

The application includes a resume-processing consent mechanism. Resume content should not be sent to the AI provider while consent is disabled.

Review generated content before using it in an application.

---

## Job Source Configuration and Coverage

Edit `job_sources.json` to configure source identifiers and preferences.

| Source | Status | Notes |
|---|---|---|
| Remotive | Enabled | Subject to configured daily request budget |
| Greenhouse | Implemented | `boards` must be configured |
| Lever | Implemented | `sites` must be configured |
| Adzuna | Implemented, disabled | Requires credentials and explicit configuration |
| Google Search | Disabled | No configured provider or key |
| LinkedIn | Not implemented | Authorized access only |
| Naukri | Not implemented | Authorized access only |
| General company career pages | Not implemented | No general discovery connector |

### Remotive

Remotive is enabled, subject to its configured daily request budget.

Remote location and India eligibility require manual review.

### Greenhouse and Lever

Connectors are implemented, but `boards` and `sites` are empty until configured.

### Adzuna

Adzuna is implemented but disabled.

Set:

```text
ADZUNA_APP_ID
ADZUNA_APP_KEY
```

in the server environment and enable Adzuna in `job_sources.json`.

### Google Search

Google Search is disabled and has no configured provider or key.

### LinkedIn and Naukri

These sources are disabled and restricted to authorized access. No connector is implemented.

### Company Career Pages

No general career-page discovery connector is implemented.

The source status endpoint reports readiness rather than implying coverage.

### Search Coverage and Scoring

Search coverage depends on configured sources and their quotas.

A request for hundreds of jobs does not guarantee that many results.

Scoring uses:

- Role family.
- Skills.
- Location.
- Experience.
- Salary compatibility.

Salary and experience are soft unless their `strict` setting is enabled.

Undisclosed or unparsable salary information cannot be compared reliably.

---

## Application Safety

The application submitter handles common visible web forms through Playwright and Chrome.

It reports blocked or unverified outcomes instead of claiming success.

Employer-specific APIs and unusual portal flows may need additional connectors.

### Approval Controls

- Application packets are prepared before submission.
- Each batch authorization is limited to 10 individually selected applications.
- The daily submission cap is 35 per local calendar day.
- Only information supported by candidate profile evidence and prepared answers is filled.
- Unknown required answers are not guessed.

### Browser Safety

- Sign in only in the local Chrome window when required.
- The application does not save portal passwords.
- Login walls stop the affected application.
- CAPTCHA and bot verification stop the affected application.
- Unsupported forms are not treated as successful submissions.
- Unclear employer confirmation requires manual verification.
- An application with an unverified submission outcome is locked against automatic resubmission.

A batch authorization sends the approved group to employers and cannot be recalled after a form is submitted.

Never put portal passwords or access tokens in `resume_profile.json` or `job_sources.json`.

---

## Database and Storage

The application uses SQLAlchemy and SQLite by default.

The database stores job records and application workflow information.

Local storage directories:

| Directory | Purpose |
|---|---|
| `uploads/` | Uploaded resumes and browser profile data |
| `exports/` | Generated documents and exports |
| `jobs.db` | Local database |

Existing job rows are preserved. Application startup creates missing database tables rather than intentionally replacing existing records.

`SHIVA_JOB_DATABASE_URL` can point to another SQLAlchemy database URL.

---

## Testing

Run the following commands from the project directory.

### Python Syntax Validation

```powershell
& ".\.venv\Scripts\python.exe" -m py_compile main.py application_portal.py discovery.py matching.py test_roles.py test_discovery.py test_workflow.py test_pipeline.py
```

### Automated Unit Tests

```powershell
& ".\.venv\Scripts\python.exe" -m unittest test_roles test_discovery test_workflow test_pipeline -v
```

### Health Check

Start the server and run:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
```

### Application Status

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/status
```

### Current Verification Results

The following checks were completed during documentation preparation:

| Verification | Result |
|---|---|
| Python syntax compilation | Passed |
| Role matching tests | Passed |
| Discovery tests | Passed |
| Application workflow tests | Passed |
| Pipeline tests | Passed |
| Automated test count | 12 passed |
| FastAPI health endpoint | Healthy |
| Application status endpoint | Success |
| Ollama installation | Verified |
| Configured Ollama model | Installed |
| Git private-file tracking check | No matching files found |

Workflow tests use isolated in-memory SQLite databases and mocked discovery results. They do not call external job sources or modify `jobs.db`.

These results describe the checks completed during development and are not a guarantee that every external provider or employer portal works in production.

---

## Security and Privacy

The repository contains source code, tests and example configuration templates.

The following local files should remain excluded from Git:

```text
.venv/
venv/
__pycache__/
jobs.db
*.db
*.sqlite
*.sqlite3
resume_profile.json
job_sources.json
.env
.env.*
uploads/
exports/
*.log
*_backup_*.py
```

### Security Guidelines

- Never commit personal resumes.
- Never commit API keys or access tokens.
- Keep candidate profile information local.
- Do not store employer portal passwords in configuration files.
- Review AI-generated content before submission.
- Keep the application bound to localhost unless proper authentication and deployment security are implemented.
- Do not expose the current unauthenticated API to an untrusted network.

The application is currently designed as a local-first workspace. It is not production-hardened for multi-user or public internet deployment.

---

## Current Limitations

1. Discovery coverage depends on configured job providers and quotas.
2. LinkedIn and Naukri connectors are not implemented.
3. Google Search discovery is disabled.
4. Greenhouse and Lever require configured board identifiers.
5. Adzuna requires credentials and explicit configuration.
6. Remote job eligibility for India requires review.
7. Matching scores are guidance, not a guarantee of candidate suitability.
8. AI-generated content may contain inaccuracies.
9. Browser automation supports common visible forms, not every employer portal.
10. The current API does not provide user authentication.
11. Scanned PDFs may require OCR.
12. External service availability and employer portal changes may affect workflows.

---

## Future Roadmap

The following are planned improvements, not claims about currently implemented functionality.

### Product Improvements

- Improve job relevance and filtering.
- Expand job-source integrations.
- Improve role-family and skill matching.
- Add richer application analytics.
- Improve dashboard usability.
- Improve resume tailoring quality.
- Add more detailed application tracking.

### Engineering Improvements

- Refactor large API modules into smaller routers and services.
- Improve database models and migration management.
- Expand automated test coverage.
- Add integration tests for AI providers.
- Improve structured logging and error handling.
- Add stronger configuration validation.
- Add API authentication before multi-user or remote deployment.

### DevOps Improvements

- Add Docker support.
- Implement GitHub Actions CI/CD.
- Automate linting and testing.
- Add dependency and security checks.
- Prepare a secure deployment workflow.

---

## Author

**Gondyala Shiva**

Software Engineer | Python | Azure | DevOps | Cloud | Automation

GitHub: https://github.com/SHIVAGONDYALA

### Project Repository

https://github.com/SHIVAGONDYALA/shiva-job-agent

---

**Shiva Job Agent** – Building a smarter and more organized job discovery and application workflow.
