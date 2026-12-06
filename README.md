# Shiva Job Agent

Shiva Job Agent is a local job search and application workspace. It combines the existing FastAPI matching and review workflow with a browser dashboard, resume tools, job discovery, application tracking, and an optional AI assistant.

## Git and local setup

The repository keeps source code, tests, and blank configuration templates. It excludes the local SQLite database, uploaded resumes, exports, candidate profile, source credentials, virtual environment, logs, and backup snapshots. After cloning, create your private local settings once:

```powershell
if (-not (Test-Path job_sources.json)) { Copy-Item job_sources.example.json job_sources.json }
if (-not (Test-Path resume_profile.json)) { Copy-Item resume_profile.example.json resume_profile.json }
```

Fill in your own profile and preferences locally. Do not commit `resume_profile.json`, `job_sources.json`, `.env` files, uploaded resumes, or API keys.

## Start the website

From `C:\ShivaJobAgent` in PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) for the dashboard. The API documentation remains at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs), and `/health`, `/jobs/{job_id}/match`, `/batches`, `/applications`, and other existing API routes remain available.

Keep the server on localhost. The API has no user authentication. The website stores uploaded resumes under `uploads/`, exports under `exports/`, and workflow state in `jobs.db`. Existing job rows are preserved; startup only creates any missing tables. `SHIVA_JOB_DATABASE_URL` can point to another SQLAlchemy database URL.

## First-use checklist

1. Open **Career preferences** and confirm target roles, locations, salary, and experience range. Saving updates both the website settings and the existing matching/discovery configuration.
2. Upload a current PDF, DOCX, TXT, or Markdown resume in **Resume**. Scanned PDFs need OCR and are reported as such.
3. If you want AI resume analysis or tailored application materials, explicitly enable resume processing consent in Preferences. Resume content is not sent to the AI provider while consent is off.
4. Choose an AI provider. **Local option (no API bill):** install [Ollama for Windows](https://ollama.com/download/windows), open Ollama, and download `qwen3.5:2b-q4_K_M` (`ollama pull qwen3.5:2b-q4_K_M`). In the same PowerShell window used to start the agent, set `$env:SHIVA_AI_PROVIDER="ollama"` and `$env:OLLAMA_MODEL="qwen3.5:2b-q4_K_M"`, then restart the server. The model runs on your PC; it still uses local RAM/CPU/GPU and the output quality is more limited than a larger model. The first response can take longer while it loads. **Hosted option:** set `OPENAI_API_KEY` and optionally `OPENAI_MODEL`; hosted API usage may cost money. Never paste keys into chat or save them in project files.
5. Install browser automation once, using the project virtual environment: `.\.venv\Scripts\python.exe -m pip install -r requirements.txt`. Ensure Google Chrome is installed; the submission workflow launches it with a separate persistent local profile under `uploads/application-browser-profile`.
6. Run resume analysis. Review the 20 role suggestions, ATS keywords, strengths, gaps, questions, and master resume draft. Generated content is a draft and must be checked for accuracy.
7. Start a discovery batch. The matching route and score are preserved; inspect source links and eligibility before proceeding.
8. Open a batch and choose **Prepare up to 10 applications**. The agent prepares target-role packets as one background run and saves each tailored resume, cover letter, supported answer, and missing-information list in **Applications**.
9. Review the entire group. Each approval is limited to 10 individually selected applications, with a hard cap of 35 submissions per local calendar day. Chrome opens using the separate profile. Login walls, CAPTCHA, unsupported forms, and unknown required answers stop the affected application; the agent does not guess. A detected employer confirmation is recorded for later verification.
10. Export the tracker from **Job discovery** or **Applications** to an Excel workbook.

## What is available now

- Existing role/skill/location/experience/salary matching, discovery batches, deduplication, approval workflow, application drafts, and verification gates.
- Dashboard, resume upload and extraction, preferences, agent chat, background task status, application history, and Excel export.
- AI-backed resume analysis and per-job resume/cover-letter/screening-answer drafts through either a local Ollama model or a hosted OpenAI API, when the provider is ready and resume-processing consent is enabled.
- One-click preparation of up to 10 target-role application packets; completed materials persist in `jobs.db` and can be downloaded as DOCX files from **Applications**.
- One explicit approval starts supported browser submissions for the prepared group of up to 10. Browser sessions are kept in a separate local Chrome profile; only fields supported by resume/profile evidence and prepared answers are filled.
- Existing role matching remains exposed through `GET /jobs/{job_id}/match` and is used in review results.

The local Ollama option sends prompts to the Ollama service on this computer and does not need an OpenAI key or API credits. A local model still uses your computer's resources and its output quality may differ from hosted models. Without either provider ready, local matching, discovery, review, status tracking, and the rest of the UI continue to work, while AI analysis and tailoring report why the provider is unavailable.

## Job source configuration and coverage

Edit `job_sources.json` to configure source IDs and preferences.

- **Remotive:** enabled, subject to its configured daily request budget. Remote location and India eligibility require review.
- **Greenhouse and Lever:** connectors are implemented, but `boards` and `sites` are empty until configured.
- **Adzuna:** implemented but disabled. Set `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` in the server environment and enable it in `job_sources.json`.
- **Google Search:** disabled and has no configured provider/key.
- **LinkedIn and Naukri:** disabled and restricted to authorized access; no connector is implemented.
- **Company career pages:** no general career-page discovery connector is implemented. The source status endpoint reports readiness rather than implying coverage.

Search coverage depends on configured sources and their quotas. A request for hundreds of jobs does not guarantee that many results. Scoring uses role family, skills, location, experience, and salary compatibility. Salary and experience are soft unless their `strict` setting is enabled; undisclosed or unparsable salary cannot be compared reliably.

## Application safety

The application submitter handles common visible web forms through Playwright and Chrome, and reports blocked or unverified outcomes instead of claiming success. Employer-specific APIs and unusual portal flows may need additional connectors. Sign in only in the local Chrome window when required; the app does not save portal passwords. A batch authorization sends the approved group to employers and cannot be recalled after a form is submitted. CAPTCHA, required information not supported by your profile, and unsupported forms stop that application. Never put portal passwords or access tokens in `resume_profile.json` or `job_sources.json`.

## Checks

From the project folder:

```powershell
.\.venv\Scripts\python.exe -m py_compile main.py application_portal.py discovery.py matching.py test_roles.py test_discovery.py test_workflow.py test_pipeline.py
.\.venv\Scripts\python.exe -m unittest test_roles test_discovery test_workflow test_pipeline -v
```

Workflow tests use isolated in-memory SQLite databases and mocked discovery results; they do not call job sources or modify `jobs.db`.

