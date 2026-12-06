const state = { workspace: null, page: "overview", timer: null, messages: [] };
const titles = { overview: "Overview", resume: "Resume & analysis", discovery: "Job discovery", applications: "Applications", agent: "Agent workspace", preferences: "Preferences" };
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]));
const dateText = value => value ? new Date(value).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}) : "—";

async function api(url, options = {}) {
  const response = await fetch(url, options);
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() : await response.text();
  if (!response.ok) throw new Error(typeof data === "object" ? (data.detail || "Request failed") : data || "Request failed");
  return data;
}
function toast(message, error = false) {
  const node = document.createElement("div"); node.className = `toast${error ? " error" : ""}`; node.textContent = message;
  $("#toast-region").append(node); setTimeout(() => node.remove(), 4200);
}
function setPage(page) {
  state.page = page; $$(".page").forEach(node => node.classList.toggle("active", node.id === `page-${page}`));
  $$(".nav-item").forEach(node => node.classList.toggle("active", node.dataset.page === page));
  $("#page-title").textContent = titles[page] || "Overview"; $("#sidebar").classList.remove("open"); renderPage();
}
function badge(status) {
  const style = ({completed:"badge-green",approved:"badge-green",applied:"badge-green",submitted_pending_verification:"badge-amber",ready_for_batch_review:"badge-amber",submitting:"badge-blue",running:"badge-blue",queued:"badge-blue",pending_approval:"badge-amber",partially_approved:"badge-amber",completed_with_issues:"badge-amber",application_needs_attention:"badge-red",failed:"badge-red",rejected:"badge-red",no_matches:"badge"})[status] || "badge";
  return `<span class="badge ${style}">${esc(String(status || "unknown").replaceAll("_"," "))}</span>`;
}
function taskCard(task) {
  return `<div class="task-card card"><div class="task-card-top"><div><h3>${esc(task.task_type.replaceAll("_"," "))}</h3><p>${esc(task.summary || "Working…")}</p></div>${badge(task.status)}</div><div class="progress-track"><div class="progress-fill" style="width:${Math.max(0,Math.min(100,task.progress || 0))}%"></div></div><div class="task-meta"><span>${dateText(task.created_at)}</span><span>${task.progress || 0}%</span></div>${task.error ? `<p class="subtle">${esc(task.error)}</p>` : ""}${task.output?.batch_id ? `<a class="text-link" href="#discovery" data-open-batch="${task.output.batch_id}">Open batch #${task.output.batch_id}</a>` : ""}${task.output?.analysis ? renderAnalysisSummary(task.output.analysis) : ""}${task.output?.tailored_resume ? `<div class="task-actions"><button class="btn btn-sm btn-light" data-download-task="${task.id}" data-asset="resume">Download tailored resume</button><button class="btn btn-sm" data-download-task="${task.id}" data-asset="cover_letter">Cover letter</button></div>` : ""}</div>`;
}
function renderAnalysisSummary(report) {
  const roles = (report.top_job_titles || []).slice(0, 20);
  const strengths = (report.strengths || []).slice(0, 5);
  return `<div class="analysis-grid task-analysis"><div class="analysis-block"><h4>Best-fit role titles</h4><ol>${roles.map(item => `<li>${esc(typeof item === "string" ? item : item.title)}</li>`).join("") || "<li>See report output</li>"}</ol></div><div class="analysis-block"><h4>Profile strengths</h4><ul>${strengths.map(item => `<li>${esc(typeof item === "string" ? item : item.strength)}</li>`).join("") || "<li>See report output</li>"}</ul></div></div>`;
}
function taskList(tasks, limit = 6) { return tasks?.length ? tasks.slice(0,limit).map(taskCard).join("") : `<div class="empty-state"><div class="empty-icon">✳</div>No agent tasks yet. Upload your resume or start a job search to begin.</div>`; }
function jobRows(jobs, limit = 8) {
  if (!jobs?.length) return `<tr><td colspan="6"><div class="empty-state">No jobs saved yet. Start a discovery batch to find matches.</div></td></tr>`;
  return jobs.slice(0,limit).map(job => `<tr><td><strong>${esc(job.title)}</strong><small>${esc(job.company)}</small></td><td>${esc(job.location || "—")}</td><td>${esc(job.source || "Manual")}</td><td>${badge(job.status)}</td><td>${esc(job.salary || "Not disclosed")}</td><td><button class="btn btn-sm" data-match="${job.id}">Match</button></td></tr>`).join("");
}
function experienceRange(job) {
  const text = `${job.experience || ""} ${job.description || ""}`.toLowerCase();
  const match = text.match(/\b(\d+)\s*(?:\+|\-|–|to)\s*(\d+)?\s+years?\b|\b(\d+)\s+years?\b/);
  if (!match) return null;
  if (match[3]) return [Number(match[3]), Number(match[3])];
  const low = Number(match[1]);
  const high = match[0].includes("+") ? Infinity : Number(match[2] || match[1]);
  return [low, high];
}
function normalizeLocation(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function locationMatchesFilter(jobLocation, query) {
  const location = normalizeLocation(jobLocation);
  const filter = normalizeLocation(query);
  if (!filter || location.includes(filter)) return true;
  const indiaSearch = filter === "india" || filter === "indian" || filter.startsWith("india ");
  if (indiaSearch) {
    const indianPlaces = [
      "hyderabad telangana", "bengaluru bangalore karnataka", "chennai tamil nadu", "mumbai bombay maharashtra",
      "pune maharashtra", "delhi new delhi ncr gurgaon gurugram noida haryana", "kolkata calcutta west bengal",
      "ahmedabad gujarat", "jaipur rajasthan", "kochi cochin kerala", "coimbatore tamil nadu",
      "indore madhya pradesh", "visakhapatnam vizag andhra pradesh", "lucknow uttar pradesh",
      "bhopal madhya pradesh", "chandigarh", "mysuru mysore karnataka", "nagpur maharashtra",
      "surat gujarat", "thiruvananthapuram trivandrum kerala", "mangaluru mangalore karnataka",
      ...(state.workspace?.settings?.locations || []),
    ].map(normalizeLocation);
    return indianPlaces.some(place => place.split(" ").some(term => term.length > 3 && location.split(" ").includes(term)));
  }
  const locationAliases = {
    bangalore: ["bengaluru"], bengaluru: ["bangalore"], bombay: ["mumbai"], mumbai: ["bombay"],
    gurgaon: ["gurugram"], gurugram: ["gurgaon"], calcutta: ["kolkata"], kolkata: ["calcutta"],
    vizag: ["visakhapatnam"], visakhapatnam: ["vizag"], cochin: ["kochi"], kochi: ["cochin"],
    mysore: ["mysuru"], mysuru: ["mysore"], trivandrum: ["thiruvananthapuram"], thiruvananthapuram: ["trivandrum"],
  };
  return filter.split(" ").some(term => locationAliases[term]?.some(alias => location.split(" ").includes(alias)));
}
function sourceRows(sources) {
  const entries = Object.entries(sources?.sources || {});
  return entries.map(([name, info]) => `<div class="source-row"><span class="source-name"><i class="status-dot ${info.ready ? "online" : (info.enabled ? "warn" : "offline")}"></i>${esc(name)}</span><span>${info.ready ? `<span class="badge badge-green">Ready</span>` : `<span class="badge ${info.enabled ? "badge-amber" : ""}">${info.enabled ? "Needs setup" : "Off"}</span>`}</span></div>`).join("");
}
function renderOverview() {
  const ws = state.workspace || {}, stats = ws.stats || {}, resume = ws.resume, ai = ws.ai || {};
  const name = state.candidateName || "Shiva";
  $("#page-overview").innerHTML = `
    <div class="page-heading"><div><div class="eyebrow">PERSONAL JOB SEARCH</div><h1>Good to see you, ${esc(name.split(" ")[0])}.</h1><p>Your job search, resume work, and applications live in one workspace.</p></div><div class="heading-actions"><button class="btn" data-page-link="resume">▤&nbsp; ${resume ? "View resume" : "Add resume"}</button><button class="btn btn-primary" data-page-link="discovery">⌕&nbsp; Find jobs</button></div></div>
    ${!ai.configured ? `<div class="notice notice-warning" style="margin-bottom:16px"><strong>AI provider needs setup.</strong> ${esc(ai.message || "Configure Ollama locally or select a hosted provider.")} The website and local job workflow remain available. Resume processing still requires consent in Preferences.</div>` : ""}
    ${resume && resume.extraction_status !== "ready" ? `<div class="notice notice-warning" style="margin-bottom:16px">Resume uploaded, but text extraction is ${esc(resume.extraction_status.replaceAll("_"," "))}. Add the PDF reader dependency or upload a DOCX/TXT copy before analysis.</div>` : ""}
    <div class="hero-banner"><div><h2>Move from job search to a focused shortlist.</h2><p>Discover roles, review evidence-based matches, prepare tailored application materials, and keep each decision visible.</p><div class="hero-actions"><button class="btn btn-light" data-page-link="resume">${resume ? "Analyze resume" : "Upload your resume"}</button><button class="btn" data-page-link="agent">Open agent workspace</button></div></div><div class="hero-spark">✳</div></div>
    <div class="grid grid-4"><div class="card metric"><div class="metric-top"><span class="metric-label">JOBS TRACKED</span><span class="metric-icon">▤</span></div><div class="metric-value">${stats.jobs || 0}</div><div class="metric-foot">Saved across all discovery batches</div></div><div class="card metric"><div class="metric-top"><span class="metric-label">BATCHES TO REVIEW</span><span class="metric-icon">⌕</span></div><div class="metric-value">${stats.pending_batches || 0}</div><div class="metric-foot">Your approval is required</div></div><div class="card metric"><div class="metric-top"><span class="metric-label">APPLICATION DRAFTS</span><span class="metric-icon">✎</span></div><div class="metric-value">${stats.applications_prepared || 0}</div><div class="metric-foot">Ready for your review</div></div><div class="card metric"><div class="metric-top"><span class="metric-label">SUBMISSIONS VERIFIED</span><span class="metric-icon">✓</span></div><div class="metric-value">${stats.applications_applied || 0}</div><div class="metric-foot">Recorded after confirmation</div></div></div>
    <div class="dashboard-layout section-gap"><div><div class="card card-pad"><div class="card-head"><div><div class="card-title">Recent jobs</div><div class="card-subtitle">Latest saved opportunities</div></div><button class="text-link" data-page-link="discovery">View discovery →</button></div><div class="table-wrap"><table class="data-table"><thead><tr><th>ROLE</th><th>LOCATION</th><th>SOURCE</th><th>STATUS</th><th>SALARY</th><th></th></tr></thead><tbody id="recent-jobs"></tbody></table></div></div><div class="card card-pad section-gap"><div class="card-head"><div><div class="card-title">Agent activity</div><div class="card-subtitle">Task progress and latest outputs</div></div><button class="text-link" data-page-link="agent">Open workspace →</button></div><div>${taskList(ws.tasks,4)}</div></div></div>
      <div><div class="card card-pad"><div class="card-head"><div><div class="card-title">AI connection</div><div class="card-subtitle">${ai.local ? "Runs on this computer" : "Hosted AI provider"}</div></div>${badge(ai.configured ? "connected" : "not configured")}</div><div class="notice ${ai.configured ? "notice-success" : "notice-info"}">${ai.configured ? `Provider ${esc(ai.provider)} · model ${esc(ai.model)}. Resume processing consent: ${ai.resume_processing_allowed ? "on" : "off"}.` : `${esc(ai.message || "Configure an AI provider.")} Local discovery, matching, review, and status tracking still work.`}</div><div class="separator"></div><div class="card-title">Job sources</div><div class="card-subtitle">Enable only sources you can access</div><div style="margin-top:10px">${sourceRows(ws.sources)}</div><button class="btn btn-sm" style="margin-top:12px" data-page-link="discovery">Configure discovery →</button></div><div class="card card-pad section-gap"><div class="card-head"><div><div class="card-title">Next steps</div><div class="card-subtitle">A human-reviewed workflow</div></div></div><div class="task-row"><div class="task-line"><strong>1. Add a master resume</strong><span>${resume ? "Done" : "To do"}</span></div></div><div class="task-row"><div class="task-line"><strong>2. Set role preferences</strong><span>${state.workspace?.settings?.target_roles?.length ? "Done" : "To do"}</span></div></div><div class="task-row"><div class="task-line"><strong>3. Discover and review</strong><span>On demand</span></div></div><div class="task-row"><div class="task-line"><strong>4. Approve before applying</strong><span>Always required</span></div></div></div></div></div>`;
}

function renderResume() {
  const resume = state.workspace?.resume, ai = state.workspace?.ai || {}, analysisTask = (state.workspace?.tasks || []).find(task => task.task_type === "resume_analysis");
  $("#page-resume").innerHTML = `<div class="page-heading"><div><div class="eyebrow">PROFILE FOUNDATION</div><h1>Resume & analysis</h1><p>Upload your source resume. The agent will separate confirmed evidence from gaps and questions.</p></div><div class="heading-actions"><button class="btn btn-primary" id="analyze-resume" ${!resume || resume.extraction_status !== "ready" || !ai.configured || !ai.resume_processing_allowed ? "disabled" : ""}>✳ Analyze master resume</button></div></div>
    <div class="grid grid-2"><div class="card form-card"><div class="card-head"><div><div class="card-title">Master resume</div><div class="card-subtitle">PDF, DOCX, TXT, or Markdown · up to 10 MB</div></div>${resume ? badge(resume.extraction_status) : badge("not uploaded")}</div>
      <div class="upload-box" id="upload-box"><div class="upload-icon">⇧</div><h3>Drop your resume here</h3><p>or choose a file from your device</p><label class="btn btn-sm" for="resume-file">Browse files</label><input hidden type="file" id="resume-file" accept=".pdf,.docx,.txt,.md"><div class="file-name" id="file-name">${resume ? `${esc(resume.filename)} · ${Math.ceil(resume.byte_size/1024)} KB` : "No file selected"}</div></div>
      <div class="consent-callout">Your resume stays in this local workspace until you allow AI processing. Enabling consent in Preferences sends its extracted text to the configured AI provider for analysis.</div>
      ${resume ? `<div class="space-between" style="margin-top:12px"><span class="subtle">Uploaded ${dateText(resume.uploaded_at)} · ${esc(resume.extraction_status)}</span><a class="text-link" href="${esc(resume.download_url)}">Download original</a></div>` : ""}
      ${!ai.configured ? `<div class="notice notice-info section-gap">${esc(ai.message || "Configure an AI provider")} Resume analysis will be available when the provider is ready.</div>` : ""}</div>
      <div class="card form-card"><div class="card-head"><div><div class="card-title">Analysis plan</div><div class="card-subtitle">The agent will prepare an editable, evidence-grounded report</div></div><span class="metric-icon">✳</span></div><div class="analysis-block"><h4>Included in the report</h4><ul><li>20 ranked job titles with evidence and fit notes</li><li>ATS keyword groups for target roles</li><li>Profile strengths, gaps, and recruiter red flags</li><li>ATS-friendly master resume draft for your review</li><li>Facts the source resume does not establish</li></ul></div><div class="notice notice-warning section-gap">Generated materials are drafts. The agent must not invent metrics, skills, credentials, or employment history.</div>${analysisTask ? `<div class="section-gap">${taskCard(analysisTask)}</div>` : ""}</div></div>
    ${analysisTask?.output?.analysis ? `<div class="card card-pad section-gap"><div class="card-head"><div><div class="card-title">Latest resume report</div><div class="card-subtitle">${dateText(analysisTask.updated_at)}</div></div><button class="btn btn-sm" data-download-task="${analysisTask.id}" data-asset="report">Download report</button></div>${renderAnalysisDetails(analysisTask.output.analysis)}</div>` : ""}`;
  $("#resume-file")?.addEventListener("change", uploadResume);
  const box = $("#upload-box"); if (box) { box.ondragover = e => {e.preventDefault();box.classList.add("drag")}; box.ondragleave = () => box.classList.remove("drag"); box.ondrop = e => {e.preventDefault();box.classList.remove("drag");if(e.dataTransfer.files[0]) uploadResumeFile(e.dataTransfer.files[0])}; }
  $("#analyze-resume")?.addEventListener("click", startResumeAnalysis);
}
function renderAnalysisDetails(report) {
  const list = (items, key) => (items || []).map(item => `<li>${esc(typeof item === "string" ? item : (item[key] || item.title || JSON.stringify(item)))}</li>`).join("") || "<li>None reported</li>";
  return `<div class="analysis-grid"><div class="analysis-block"><h4>Top job titles</h4><ol>${list(report.top_job_titles,"title")}</ol></div><div class="analysis-block"><h4>ATS keywords</h4><ul>${list(report.ats_keywords,"keyword")}</ul></div><div class="analysis-block"><h4>Strengths</h4><ul>${list(report.strengths,"strength")}</ul></div><div class="analysis-block"><h4>Gaps & red flags</h4><ul>${list([...(report.gaps||[]),...(report.red_flags||[])],"item")}</ul></div></div>`;
}

function renderPreferences() {
  const s = state.workspace?.settings || {};
  $("#page-preferences").innerHTML = `<div class="page-heading"><div><div class="eyebrow">MAKE IT YOURS</div><h1>Career preferences</h1><p>These settings drive search, scoring, and agent responses. Nothing here authorizes an application submission.</p></div></div><form class="card form-card" id="preferences-form"><div class="form-grid"><div class="field full"><label for="pref-roles">Target roles</label><textarea id="pref-roles" rows="4" required>${esc((s.target_roles||[]).join("\n"))}</textarea><span class="hint">One role per line. Add DevOps, Cloud, Azure, Linux Administration, Platform, or other roles.</span></div><div class="field"><label for="pref-locations">Preferred locations</label><textarea id="pref-locations" rows="3" required>${esc((s.locations||[]).join("\n"))}</textarea><span class="hint">One city/region per line.</span></div><div class="field"><label>Experience range (years)</label><div class="form-grid"><input type="number" min="0" max="60" id="pref-exp-min" value="${esc(s.experience_min_years ?? 1)}" aria-label="Minimum experience"><input type="number" min="0" max="60" id="pref-exp-max" value="${esc(s.experience_max_years ?? 2)}" aria-label="Maximum experience"></div><span class="hint">A missing requirement is marked for review, not treated as a verified match.</span></div><div class="field"><label>Preferred salary (LPA)</label><div class="form-grid"><input type="number" min="0" step="0.5" id="pref-salary-min" value="${esc(s.salary_min_lpa ?? 10)}" aria-label="Minimum salary LPA"><input type="number" min="0" step="0.5" id="pref-salary-max" value="${esc(s.salary_max_lpa ?? 12)}" aria-label="Maximum salary LPA"></div><span class="hint">Salary formats the scorer can’t compare stay flagged for your review.</span></div><div class="field full"><label for="pref-instructions">Custom agent instructions</label><textarea id="pref-instructions" rows="4" placeholder="For example: prioritize roles with Azure operations, Linux, and CI/CD; call out US-only eligibility clearly.">${esc(s.custom_instructions||"")}</textarea></div><div class="field full"><label class="checkbox-field"><input id="pref-ai-consent" type="checkbox" ${s.allow_ai_resume_processing ? "checked" : ""}><span>I consent to sending my uploaded resume text to the configured AI provider for analysis and tailored application drafts. I can turn this off at any time.</span></label></div><div class="field full"><div class="space-between"><span class="hint">API keys belong in the server environment, not this profile or browser storage.</span><button class="btn btn-primary" type="submit">Save preferences</button></div></div></div></form>`;
  $("#preferences-form")?.addEventListener("submit", savePreferences);
}

function renderDiscovery() {
  const sources = state.workspace?.sources;
  const preferences = state.workspace?.settings || {};
  $("#page-discovery").innerHTML = `<div class="page-heading"><div><div class="eyebrow">FIND YOUR NEXT ROLE</div><h1>Job discovery</h1><p>Searches use your saved role preferences. Each batch is saved for review; approval is always explicit.</p></div><div class="heading-actions"><a class="btn" href="/api/exports/jobs.xlsx">↓ Export spreadsheet</a></div></div>
    <div class="grid grid-2"><div class="card form-card"><div class="card-head"><div><div class="card-title">Start a discovery batch</div><div class="card-subtitle">Choose how many relevant matches to bring back</div></div><span class="metric-icon">⌕</span></div><form id="discover-form"><div class="field"><label for="batch-size">Maximum jobs in this review batch</label><input type="number" id="batch-size" min="1" max="500" value="20" required><span class="hint">Only roles that match a target or related role family are placed in the approval batch.</span></div><button class="btn btn-primary section-gap" type="submit">⌕&nbsp; Find jobs</button></form><div class="notice notice-info section-gap">Search uses up to the remaining daily Remotive request allowance. This first request after the old batch may use up to 3 requests.</div></div>
      <div class="card form-card"><div class="card-head"><div><div class="card-title">Connected job sources</div><div class="card-subtitle">Configure readiness before expecting broad coverage</div></div><button class="text-link" data-page-link="preferences">Edit roles →</button></div>${sourceRows(sources)}<div class="notice notice-warning section-gap">Greenhouse and Lever need board IDs. Adzuna needs a key and must be enabled. Google Search, LinkedIn, Naukri, and general career-page search are not connected yet.</div></div></div>
    <div class="card card-pad section-gap"><div class="card-head"><div><div class="card-title">Saved review batches</div><div class="card-subtitle">Open a batch to inspect scores, flags, and source links</div></div></div><div id="batch-list"><div class="empty-state"><span class="loading"></span> Loading batches</div></div></div>
    <div class="card card-pad section-gap"><div class="card-head"><div><div class="card-title">Tracked jobs</div><div class="card-subtitle">Search and filter saved opportunities</div></div></div><div class="toolbar"><input id="job-filter" placeholder="Search title or company" aria-label="Search title or company"><input id="job-location-filter" placeholder="Filter location (e.g. India)" aria-label="Filter by location"><select id="job-status-filter" aria-label="Filter by status"><option value="">All statuses</option><option>shortlisted</option><option>prepared</option><option>applied</option><option>interview</option><option>rejected</option></select><select id="job-experience-filter" aria-label="Filter by experience"><option value="">Any experience fit</option><option value="within">Within my saved range (${esc(preferences.experience_min_years ?? 1)}–${esc(preferences.experience_max_years ?? 2)} years)</option><option value="outside">Outside my saved range</option><option value="unknown">Experience not specified</option></select></div><div id="job-filter-summary" class="subtle" style="font-size:9px;margin:-3px 0 10px"></div><div class="table-wrap"><table class="data-table"><thead><tr><th>ROLE</th><th>LOCATION</th><th>SOURCE</th><th>STATUS</th><th>SALARY</th><th>MATCH</th></tr></thead><tbody id="all-jobs"></tbody></table></div></div>`;
  $("#discover-form")?.addEventListener("submit", startDiscovery);
  $("#job-filter")?.addEventListener("input", renderJobTable);
  $("#job-location-filter")?.addEventListener("input", renderJobTable);
  $("#job-status-filter")?.addEventListener("change", renderJobTable);
  $("#job-experience-filter")?.addEventListener("change", renderJobTable);
  loadDiscoveryData();
}
let discoveryJobs = [];
async function loadDiscoveryData() {
  try {
    const [batches,jobs] = await Promise.all([api("/batches"),api("/jobs")]);
    discoveryJobs = jobs;
    const batchRoot = $("#batch-list"); if (!batchRoot) return;
    batchRoot.innerHTML = batches.length ? batches.map(batch => `<div class="list-row"><div class="list-main"><strong>Batch #${batch.batch_id} · ${batch.discovered_count} roles</strong><small>${dateText(batch.created_at)} · ${batch.target_count||0} target · ${batch.review_count||0} review · ${esc(batch.errors?.length ? batch.errors[0].error : "No source errors")}</small></div>${badge(batch.status)}<button class="btn btn-sm" data-view-batch="${batch.batch_id}">Review</button></div>`).join("") : `<div class="empty-state">No discovery batches yet.</div>`;
    $$("[data-view-batch]").forEach(button => button.addEventListener("click", () => showBatch(button.dataset.viewBatch)));
    renderJobTable();
  } catch (error) { toast(error.message,true); }
}
function renderJobTable() {
  const body = $("#all-jobs"); if (!body) return;
  const text = ($("#job-filter")?.value || "").trim().toLowerCase();
  const location = ($("#job-location-filter")?.value || "").trim().toLowerCase();
  const status = $("#job-status-filter")?.value || "";
  const experienceFilter = $("#job-experience-filter")?.value || "";
  const settings = state.workspace?.settings || {};
  const wantedLow = Number(settings.experience_min_years ?? 1);
  const wantedHigh = Number(settings.experience_max_years ?? 2);
  const jobs = discoveryJobs.filter(job => {
    const range = experienceRange(job);
    const fitsSavedRange = range ? range[0] <= wantedHigh && range[1] >= wantedLow : null;
    return (!status || job.status === status)
      && (!text || `${job.title} ${job.company}`.toLowerCase().includes(text))
      && (!location || locationMatchesFilter(job.location, location))
      && (!experienceFilter || (experienceFilter === "unknown" ? !range : experienceFilter === "within" ? fitsSavedRange === true : fitsSavedRange === false));
  });
  const summary = $("#job-filter-summary");
  if (summary) summary.textContent = discoveryJobs.length ? `Showing ${jobs.length} of ${discoveryJobs.length} saved jobs · experience is compared with your saved range (${wantedLow}–${wantedHigh} years)` : "No jobs are saved yet. Location and experience filters apply to saved jobs; preferences guide future discovery.";
  body.innerHTML = jobs.length ? jobRows(jobs,100) : `<tr><td colspan="6"><div class="empty-state">${discoveryJobs.length ? "No saved jobs match these filters." : "No jobs saved yet. Start a discovery batch to find matches."}</div></td></tr>`;
  $$("[data-match]").forEach(button => button.addEventListener("click", () => showJobMatch(button.dataset.match)));
}

function renderApplications() {
  $("#page-applications").innerHTML = `<div class="page-heading"><div><div class="eyebrow">APPLICATION WORKSPACE</div><h1>Applications</h1><p>Review the complete set of tailored application packets together.</p></div><a class="btn" href="/api/exports/jobs.xlsx">↓ Export tracker</a></div><div class="card card-pad"><div class="card-head"><div><div class="card-title">Prepared application packets</div><div class="card-subtitle">Each packet includes a tailored resume, cover letter, supported answers, and missing information.</div></div></div><div id="application-list"><div class="empty-state"><span class="loading"></span> Loading applications</div></div></div><div class="notice notice-info section-gap">One approval can submit up to 10 applications together. The agent fills supported fields in Chrome and reports blocked forms without guessing.</div>`;
  loadApplications();
}

function renderAgent() {
  $("#page-agent").innerHTML = `<div class="page-heading"><div><div class="eyebrow">YOUR AI WORKSPACE</div><h1>Agent workspace</h1><p>Give the agent an instruction, watch its progress, and review every result.</p></div><div class="heading-actions"><button class="btn" data-page-link="resume">Resume analysis</button><button class="btn btn-primary" data-page-link="discovery">Find jobs</button></div></div><div class="chat-layout"><div class="card chat-card"><div class="chat-top"><span class="agent-avatar">✳</span><div><strong>Shiva Job Hunter Agent</strong><small id="chat-ai-state">Local workflow ready · checking AI</small></div><span class="badge badge-green" style="margin-left:auto">Human approval required</span></div><div class="chat-messages" id="chat-messages"><div class="message assistant">Hi! I can analyze a resume, find relevant jobs, prepare application materials, and track your review. Resume processing requires a ready AI provider and your consent.</div></div><form class="chat-compose" id="chat-form"><textarea id="chat-input" placeholder="Ask for a resume analysis, job search, or status update…" rows="1"></textarea><button class="btn btn-primary" type="submit" aria-label="Send">➤</button></form><div class="chat-hint">Enter to send · Shift+Enter for a new line · Never share passwords or API keys here.</div></div><aside class="chat-side"><div class="card card-pad"><div class="card-title">Quick instructions</div><button class="suggestion" data-chat-suggestion="Analyze my uploaded resume and identify 20 role titles.">Analyze my resume</button><button class="suggestion" data-chat-suggestion="Find 20 relevant jobs using my preferences.">Find 20 relevant jobs</button><button class="suggestion" data-chat-suggestion="Show my workflow status and pending approvals.">Show workflow status</button><button class="suggestion" data-page-link="preferences">Edit custom agent instructions</button></div><div class="card card-pad"><div class="card-title">Recent task progress</div><div style="margin-top:8px">${taskList(state.workspace?.tasks,3)}</div></div><div class="notice notice-warning">The AI provider is configured by the server. Resume text is sent only after you grant consent in Preferences.</div></aside></div>`;
  $("#chat-ai-state").textContent = state.workspace?.ai?.configured ? `${state.workspace.ai.provider} connected · ${state.workspace.ai.model}` : (state.workspace?.ai?.message || "AI provider not configured · local workflow ready");
  $("#chat-form")?.addEventListener("submit", sendChat);
  $("#chat-input")?.addEventListener("keydown", event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendChat(event); } });
  $$("[data-chat-suggestion]").forEach(button => button.addEventListener("click", () => { $("#chat-input").value = button.dataset.chatSuggestion; $("#chat-form").requestSubmit(); }));
  loadMessages();
}
function renderPage() {
  if (state.page === "overview") renderOverview();
  if (state.page === "resume") renderResume();
  if (state.page === "discovery") renderDiscovery();
  if (state.page === "applications") renderApplications();
  if (state.page === "agent") renderAgent();
  if (state.page === "preferences") renderPreferences();
}

async function refreshWorkspace() {
  try {
    state.workspace = await api("/api/agent/workspace");
    const profile = await api("/profile").catch(() => ({}));
    state.candidateName = profile.name || "Shiva";
    $("#candidate-name").textContent = state.candidateName;
    const connected = state.workspace.ai.configured;
    $("#sidebar-ai-label").textContent = connected ? "AI connected" : "AI not configured";
    $("#sidebar-ai-dot").className = `status-dot ${connected ? "online" : "warn"}`;
    $("#today-label").textContent = new Date().toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});
    renderPage();
  } catch (error) { toast(error.message,true); }
}
function startPolling() {
  clearInterval(state.timer);
  state.timer = setInterval(async () => {
    try {
      const previous = state.workspace?.tasks || [];
      const fresh = await api("/api/agent/workspace"); state.workspace = fresh;
      const active = fresh.tasks.some(task => ["queued","running"].includes(task.status));
      if (active || previous.some(task => ["queued","running"].includes(task.status))) renderPage();
    } catch { /* server may be restarting */ }
  }, 2500);
}

async function uploadResumeFile(file) {
  if (!file) return;
  $("#file-name").textContent = `Uploading ${file.name}…`;
  const form = new FormData(); form.append("file",file);
  try { const result = await api("/api/agent/resumes",{method:"POST",body:form}); toast(`Resume uploaded: ${result.filename}`); await refreshWorkspace(); setPage("resume"); }
  catch(error) { toast(error.message,true); if ($("#file-name")) $("#file-name").textContent = file.name; }
}
function uploadResume(event) { uploadResumeFile(event.target.files[0]); }
async function savePreferences(event) {
  event.preventDefault();
  const split = id => $(id).value.split(/\n|,/).map(value => value.trim()).filter(Boolean);
  const payload = {target_roles:split("#pref-roles"),locations:split("#pref-locations"),salary_min_lpa:Number($("#pref-salary-min").value),salary_max_lpa:Number($("#pref-salary-max").value),experience_min_years:Number($("#pref-exp-min").value),experience_max_years:Number($("#pref-exp-max").value),custom_instructions:$("#pref-instructions").value,allow_ai_resume_processing:$("#pref-ai-consent").checked};
  try { await api("/api/agent/preferences",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}); toast("Preferences saved"); await refreshWorkspace(); setPage("preferences"); }
  catch(error) { toast(error.message,true); }
}
async function startResumeAnalysis() {
  try { const result = await api("/api/agent/analyze-resume",{method:"POST"}); toast(`Resume analysis started · task #${result.task_id}`); await refreshWorkspace(); startPolling(); }
  catch(error) { toast(error.message,true); }
}
async function startDiscovery(event) {
  event.preventDefault(); const batch_size = Number($("#batch-size").value);
  try { const result = await api("/api/agent/discover",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({batch_size})}); toast(`Job discovery started · task #${result.task_id}`); startPolling(); }
  catch(error) { toast(error.message,true); }
}

async function loadMessages() {
  try { const messages = await api("/api/agent/messages"); state.messages = messages; const root = $("#chat-messages"); if (!root) return; root.innerHTML = messages.length ? messages.map(message => `<div class="message ${message.role === "user" ? "user" : "assistant"}">${esc(message.content)}<div class="message-time">${dateText(message.created_at)}${message.task_id ? ` · Task #${message.task_id}` : ""}</div></div>`).join("") : ""; root.scrollTop = root.scrollHeight; }
  catch { /* keep the welcome message visible */ }
}
async function sendChat(event) {
  event.preventDefault(); const input = $("#chat-input"), message = input.value.trim(); if (!message) return;
  input.value = "";
  try { const result = await api("/api/agent/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message})}); await loadMessages(); if (result.task_id) startPolling(); }
  catch(error) { toast(error.message,true); }
}

async function loadApplications() {
  try {
    const [records, usage] = await Promise.all([api("/api/agent/applications"), api("/api/agent/applications/daily-limit")]); const root = $("#application-list"); if (!root) return;
    const groups = new Map(); records.filter(item=>["ready_for_batch_review","application_needs_attention"].includes(item.draft_status)).forEach(item=>{const group=groups.get(item.batch_id)||{items:[]};group.items.push(item);groups.set(item.batch_id,group)});
    let preselectRemaining = usage.remaining;
    const approvals = [...groups].map(([batchId,group])=>{const choices=group.items.map(item=>{const checked=preselectRemaining>0;if(checked)preselectRemaining--;return `<label class="checkbox-field" style="padding:7px 0;border-top:1px solid #f0f2f5"><input class="application-select" type="checkbox" data-batch="${batchId}" data-draft="${item.draft_id}" ${checked?"checked":""}><span>${esc(item.job_title)} · ${esc(item.company)}${item.draft_status==="application_needs_attention"?" · needs attention":""}</span></label>`}).join("");return `<div class="card card-pad section-gap"><div class="space-between"><div><strong>Batch #${batchId} · ${group.items.length} prepared</strong><div class="subtle" style="font-size:9px;margin-top:4px">Select up to 10 individually reviewed applications for one approval.</div></div><button class="btn btn-sm btn-primary" data-submit-batch="${batchId}">Approve selected</button></div><div style="margin-top:10px">${choices}</div></div>`}).join("");
    root.innerHTML = `<div class="notice notice-info">Daily submission cap: <strong>${usage.limit}</strong> · used or in progress: <strong>${usage.used}</strong> · remaining today: <strong>${usage.remaining}</strong>. Preparation does not count as a submission.</div>${records.length ? `${approvals?`<div class="section-gap">${approvals}</div>`:""}<div class="table-wrap"><table class="data-table"><thead><tr><th>ROLE</th><th>COMPANY</th><th>DRAFT</th><th>JOB STATUS</th><th>CREATED</th><th></th></tr></thead><tbody>${records.map(item=>`<tr><td><strong>${esc(item.job_title)}</strong><small>${esc(item.location)}</small></td><td>${esc(item.company)}</td><td>${badge(item.draft_status)}</td><td>${badge(item.job_status)}</td><td>${dateText(item.created_at)}</td><td><button class="btn btn-sm" data-open-draft="${item.draft_id}">Open</button></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty-state"><div class="empty-icon">✓</div>No application packets yet. Open a discovery batch with target-role matches and prepare up to 10 together.</div>`}`;
    $$("[data-open-draft]").forEach(button=>button.addEventListener("click",()=>showDraft(button.dataset.openDraft)));
    $$("[data-submit-batch]").forEach(button=>button.addEventListener("click",()=>{const ids=$$(`.application-select[data-batch="${button.dataset.submitBatch}"]:checked`).map(input=>Number(input.dataset.draft));submitApplicationBatch(button.dataset.submitBatch,ids)}));
  } catch(error) { toast(error.message,true); }
}

async function showBatch(id) {
  try {
    const batch=await api(`/batches/${id}`);
    const rows=batch.jobs.map(item=>`<tr><td><strong>${esc(item.job.title)}</strong><small>${esc(item.job.company)} · ${esc(item.job.location)}</small></td><td>${item.match.score}</td><td>${badge(item.category)}</td><td>${badge(item.review_status)}</td><td>${esc(item.match.recommendation)}</td><td><a href="${esc(item.job.job_url)}" target="_blank" rel="noreferrer">Open job</a></td></tr>`).join("");
    showModal(`Batch #${batch.batch_id}`,`<div class="space-between"><div>${badge(batch.status)} <span class="subtle">${batch.target_count} target · ${batch.review_count} review</span></div><button class="btn btn-sm btn-primary" id="prepare-targets" ${batch.target_count ? "" : "disabled"}>Prepare up to 10 applications</button></div><div class="notice notice-warning section-gap">The agent will prepare tailored resumes, cover letters, and evidence-based answers for up to 10 target-role jobs. It will not submit anything during preparation. Review the complete group together in Applications.</div><div class="table-wrap section-gap"><table class="data-table"><thead><tr><th>ROLE</th><th>SCORE</th><th>GROUP</th><th>REVIEW</th><th>RECOMMENDATION</th><th>LINK</th></tr></thead><tbody>${rows || `<tr><td colspan="6">No relevant jobs in this batch.</td></tr>`}</tbody></table></div><div class="subtle section-gap">${esc((batch.errors||[]).map(error=>error.error).join(" · "))}</div>`);
    $("#prepare-targets")?.addEventListener("click",()=>prepareBatchApplications(id));
  } catch(error) { toast(error.message,true); }
}
async function approveSelected(batchId) {
  const approved_job_ids = $$(".batch-approve:checked").map(input=>Number(input.value));
  if (!approved_job_ids.length) return toast("Select at least one job to approve",true);
  try { await api(`/batches/${batchId}/approve`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({approved_job_ids,approval_note:"Reviewed and approved in website dashboard"})}); toast("Selected jobs approved"); closeModal(); await refreshWorkspace(); }
  catch(error) { toast(error.message,true); }
}
async function showJobMatch(id) {
  try { const match=await api(`/jobs/${id}/match`); showModal("Resume match",`<div class="space-between"><div><strong>${esc(match.job_title)}</strong><div class="subtle">${esc(match.company)}</div></div><span class="badge badge-blue">Score ${match.match_score}/100</span></div><div class="notice notice-info section-gap">${esc(match.recommendation)} · salary ${esc(match.salary_alignment)} · experience ${esc(match.experience_alignment)}</div><div class="analysis-grid section-gap"><div class="analysis-block"><h4>Matched roles</h4><p>${esc((match.matched_roles||[]).join(", ")||"No target role match")}</p></div><div class="analysis-block"><h4>Flags</h4><ul>${(match.flags||[]).map(item=>`<li>${esc(item)}</li>`).join("")||"<li>None</li>"}</ul></div></div>`); }
  catch(error) { toast(error.message,true); }
}
async function showDraft(id) {
  try { const result=await api(`/applications/${id}`); const d=result.draft, candidate=d.candidate||d.candidate_facts_from_profile||{}, job=d.job||{}, answers=d.application_answers||[], form=d.application_form||{}; showModal(`Application packet #${id}`,`<div class="space-between">${badge(result.status)}<a class="btn btn-sm" href="${esc(job.url||job.job_url||"#")}" target="_blank" rel="noreferrer">Open job</a></div><div class="analysis-block section-gap"><h4>${esc(job.title)} · ${esc(job.company)}</h4><p>${esc(candidate.name)} · ${esc(candidate.email)} · ${esc(candidate.phone)}</p><p class="subtle">${esc(job.location)} · batch #${result.batch_id} · ${esc(d.submission_state||"not submitted")}</p></div><div class="task-actions"><button class="btn btn-sm btn-light" data-download-draft="${id}" data-asset="resume">Download tailored resume</button><button class="btn btn-sm" data-download-draft="${id}" data-asset="cover_letter">Download cover letter</button></div>${form.reason?`<div class="notice notice-info section-gap">Application form check: ${esc(form.status)} · ${esc(form.reason)}</div>`:""}${d.missing_information?.length?`<div class="notice notice-warning section-gap"><strong>Needs your information</strong><ul>${d.missing_information.map(x=>`<li>${esc(typeof x==="string"?x:JSON.stringify(x))}</li>`).join("")}</ul></div>`:""}<div class="analysis-block section-gap"><h4>Evidence-based application answers</h4>${answers.length?answers.map(a=>`<p><strong>${esc(a.question||"Answer")}</strong><br>${esc(a.answer||"Not supplied")}${a.evidence?`<br><span class="subtle">Evidence: ${esc(a.evidence)}</span>`:""}</p>`).join(""):`<p>No screening answers were generated.</p>`}</div>${d.tailored_resume?`<details class="section-gap"><summary>Tailored resume preview</summary><pre class="draft-json">${esc(d.tailored_resume)}</pre></details>`:""}${d.cover_letter?`<details class="section-gap"><summary>Cover letter preview</summary><pre class="draft-json">${esc(d.cover_letter)}</pre></details>`:""}${result.verification_note?`<div class="notice ${result.status==="submitted_verified"?"notice-success":"notice-warning"} section-gap">${esc(result.verification_note)}${result.application_reference?`<br><a href="${esc(result.application_reference)}" target="_blank" rel="noreferrer">View recorded confirmation</a>`:""}</div>`:`<div class="notice notice-info section-gap">Prepared locally for review. This packet has not been submitted to the employer.</div>`}`); }
  catch(error) { toast(error.message,true); }
}
async function startTailor(jobId,batchId) {
  try { const result=await api(`/api/agent/jobs/${jobId}/tailor`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({batch_id:Number(batchId)})}); closeModal(); toast(`Tailoring task started · #${result.task_id}`); await refreshWorkspace(); setPage("agent"); startPolling(); }
  catch(error) { toast(error.message,true); }
}
async function prepareBatchApplications(batchId) {
  try { const result=await api("/api/agent/applications/prepare-batch",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({batch_id:Number(batchId),limit:10})}); closeModal(); toast(`Preparing ${result.count} application packets as one batch`); setPage("applications"); startPolling(); }
  catch(error) { toast(error.message,true); }
}
async function submitApplicationBatch(batchId,draftIds) {
  if(!draftIds.length) return toast("Select at least one prepared application",true);
  if(draftIds.length>10) return toast("Review and submit no more than 10 applications at a time",true);
  const message=`Authorize submission of these ${draftIds.length} reviewed application(s) from batch #${batchId}? The 35-per-day cap is enforced. Unknown required questions, login walls, and bot challenges will stop those applications; completed submissions are irreversible.`;
  if(!window.confirm(message)) return;
  try { const result=await api("/api/agent/applications/submit-batch",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({batch_id:Number(batchId),draft_ids:draftIds})}); toast(`Batch submission started · ${result.count} applications`); startPolling(); await loadApplications(); }
  catch(error) { toast(error.message,true); }
}
function showModal(title,content) {
  closeModal(); const backdrop=document.createElement("div"); backdrop.className="modal-backdrop"; backdrop.id="active-modal"; backdrop.innerHTML=`<div class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn" id="close-modal" aria-label="Close">×</button></div>${content}</div>`; document.body.append(backdrop); $("#close-modal").onclick=closeModal; backdrop.addEventListener("click",event=>{if(event.target===backdrop)closeModal()});
}
function closeModal() { $("#active-modal")?.remove(); }
async function downloadTask(taskId,asset) {
  try { const response=await fetch(`/api/agent/tasks/${taskId}/download/${asset}`); if(!response.ok) {const data=await response.json();throw new Error(data.detail||"Download unavailable")}; const blob=await response.blob(); const url=URL.createObjectURL(blob); const link=document.createElement("a");link.href=url;link.download=`shiva-job-agent-${taskId}-${asset}.docx`;link.click();URL.revokeObjectURL(url); }
  catch(error) { toast(error.message,true); }
}
async function downloadDraft(draftId,asset) {
  try { const response=await fetch(`/api/agent/applications/${draftId}/download/${asset}`); if(!response.ok){const data=await response.json();throw new Error(data.detail||"Download unavailable")}; const blob=await response.blob(); const url=URL.createObjectURL(blob); const link=document.createElement("a");link.href=url;link.download=`shiva-application-${draftId}-${asset}.docx`;link.click();URL.revokeObjectURL(url); }
  catch(error) { toast(error.message,true); }
}

document.addEventListener("click",event=>{
  const nav=event.target.closest("[data-page]"); if(nav){setPage(nav.dataset.page);return;}
  const link=event.target.closest("[data-page-link]"); if(link){setPage(link.dataset.pageLink);return;}
  const download=event.target.closest("[data-download-task]"); if(download){downloadTask(download.dataset.downloadTask,download.dataset.asset);return;}
  const draftDownload=event.target.closest("[data-download-draft]"); if(draftDownload){downloadDraft(draftDownload.dataset.downloadDraft,draftDownload.dataset.asset);return;}
  const batchLink=event.target.closest("[data-open-batch]"); if(batchLink){setPage("discovery");setTimeout(()=>showBatch(batchLink.dataset.openBatch),50);}
});
$("#mobile-menu").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
refreshWorkspace(); startPolling();
