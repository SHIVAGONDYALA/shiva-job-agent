import json
import os
from pathlib import Path
from datetime import datetime, timezone

import requests


BASE_DIR = Path(__file__).resolve().parent
CONFIG_FILE = BASE_DIR / "job_sources.json"

SESSION = requests.Session()
SESSION.headers.update({
    "User-Agent": "ShivaJobPilot/0.1 (personal job discovery)",
    "Accept": "application/json"
})

TIMEOUT = 20


def load_config():
    with CONFIG_FILE.open("r", encoding="utf-8-sig") as file:
        return json.load(file)


def get_json(url, params=None):
    response = SESSION.get(
        url,
        params=params,
        timeout=TIMEOUT
    )
    response.raise_for_status()
    return response.json()


def normalize_job(
    source,
    external_id,
    title,
    company,
    location,
    description,
    url,
    salary="Not disclosed",
    posted_at=None,
    job_type="Not specified"
):
    return {
        "external_id": str(external_id or ""),
        "source": source,
        "company": company or "Not specified",
        "title": title or "Untitled role",
        "location": location or "Not specified",
        "description": description or "",
        "job_url": url or "",
        "salary": salary or "Not disclosed",
        "posted_at": posted_at,
        "job_type": job_type or "Not specified",
        "discovered_at": datetime.now(timezone.utc).isoformat()
    }


def remotive_search_terms():
    profile_path = BASE_DIR / "resume_profile.json"
    with profile_path.open("r", encoding="utf-8-sig") as file:
        profile = json.load(file)
    terms = []
    for role in profile.get("target_roles", []):
        term = role.strip()
        if term.lower().endswith(" engineer"):
            term = term[:-len(" engineer")]
        if term and term.lower() not in {item.lower() for item in terms}:
            terms.append(term)
    return terms


def fetch_remotive(request_budget=1, start_index=0):
    config = load_config()
    settings = config["discovery"]["remotive"]

    if not settings.get("enabled"):
        return {"jobs": [], "errors": [], "requests_made": 0}

    jobs = []
    errors = []
    terms = remotive_search_terms()
    attempts = min(max(0, request_budget), len(terms))

    requests_made = 0
    for offset in range(attempts):
        term = terms[(start_index + offset) % len(terms)]
        try:
            data = get_json(
                "https://remotive.com/api/remote-jobs",
                params={"limit": 100, "search": term},
            )
            requests_made += 1
        except (requests.RequestException, ValueError) as error:
            requests_made += 1
            errors.append({"source": "Remotive", "query": term, "error": str(error)})
            continue

        for item in data.get("jobs", []):
            jobs.append(normalize_job(
                source="Remotive",
                external_id=item.get("id"),
                title=item.get("title"),
                company=item.get("company_name"),
                location=item.get("candidate_required_location"),
                description=item.get("description"),
                url=item.get("url"),
                salary=item.get("salary"),
                posted_at=item.get("publication_date"),
                job_type=item.get("job_type")
            ))

    return {"jobs": jobs, "errors": errors, "requests_made": requests_made}


def fetch_greenhouse():
    config = load_config()
    settings = config["discovery"]["greenhouse"]

    if not settings.get("enabled"):
        return []

    jobs = []

    for board in settings.get("boards", []):
        try:
            data = get_json(
                f"https://boards-api.greenhouse.io/v1/boards/{board}/jobs",
                params={"content": "true"}
            )

            for item in data.get("jobs", []):
                location = item.get("location") or {}

                jobs.append(normalize_job(
                    source="Greenhouse",
                    external_id=item.get("id"),
                    title=item.get("title"),
                    company=board,
                    location=location.get("name"),
                    description=item.get("content"),
                    url=item.get("absolute_url"),
                    posted_at=item.get("updated_at")
                ))

        except requests.RequestException as error:
            print(f"Greenhouse board '{board}' failed: {error}")

    return jobs


def fetch_lever():
    config = load_config()
    settings = config["discovery"]["lever"]

    if not settings.get("enabled"):
        return []

    jobs = []

    for site in settings.get("sites", []):
        try:
            data = get_json(
                f"https://api.lever.co/v0/postings/{site}",
                params={"mode": "json"}
            )

            for item in data:
                categories = item.get("categories") or {}

                jobs.append(normalize_job(
                    source="Lever",
                    external_id=item.get("id"),
                    title=item.get("text"),
                    company=site,
                    location=categories.get("location"),
                    description=item.get("descriptionPlain")
                                 or item.get("description"),
                    url=item.get("hostedUrl"),
                    posted_at=item.get("createdAt"),
                    job_type=categories.get("commitment")
                ))

        except requests.RequestException as error:
            print(f"Lever site '{site}' failed: {error}")

    return jobs


def fetch_adzuna():
    config = load_config()
    settings = config["discovery"]["adzuna"]
    if not settings.get("enabled"):
        return []

    app_id = os.getenv("ADZUNA_APP_ID") or settings.get("app_id", "")
    app_key = os.getenv("ADZUNA_APP_KEY") or settings.get("app_key", "")
    if not app_id or not app_key:
        raise ValueError("Adzuna is enabled but ADZUNA_APP_ID/ADZUNA_APP_KEY are missing")

    country = settings.get("country", "in")
    data = get_json(
        f"https://api.adzuna.com/v1/api/jobs/{country}/search/1",
        params={
            "app_id": app_id,
            "app_key": app_key,
            "results_per_page": 100,
            "content-type": "application/json",
        },
    )
    jobs = []
    for item in data.get("results", []):
        salary_min = item.get("salary_min")
        salary_max = item.get("salary_max")
        salary = "Not disclosed"
        if salary_min is not None and salary_max is not None:
            salary = f"INR {salary_min:.0f}-{salary_max:.0f} per year"
        elif salary_min is not None:
            salary = f"INR {salary_min:.0f}+ per year"

        jobs.append(normalize_job(
            source="Adzuna",
            external_id=item.get("id"),
            title=item.get("title"),
            company=(item.get("company") or {}).get("display_name"),
            location=(item.get("location") or {}).get("display_name"),
            description=item.get("description"),
            url=item.get("redirect_url"),
            salary=salary,
            posted_at=item.get("created"),
            job_type=item.get("contract_type") or "Not specified",
        ))
    return jobs


def discover_jobs(enabled_sources=None, remotive_request_budget=1, remotive_start_index=0):
    config = load_config()
    results = []
    errors = []
    request_counts = {}

    connectors = [
        ("Remotive", lambda: fetch_remotive(remotive_request_budget, remotive_start_index)),
        ("Greenhouse", fetch_greenhouse),
        ("Lever", fetch_lever),
        ("Adzuna", fetch_adzuna)
    ]

    allowed = set(enabled_sources) if enabled_sources is not None else None
    for source_name, connector in connectors:
        if allowed is not None and source_name not in allowed:
            continue
        try:
            connector_result = connector()
            if source_name == "Remotive" and isinstance(connector_result, dict):
                source_jobs = connector_result.get("jobs", [])
                errors.extend(connector_result.get("errors", []))
                request_counts[source_name] = connector_result.get("requests_made", 0)
            else:
                source_jobs = connector_result
            results.extend(source_jobs)
            print(f"{source_name}: {len(source_jobs)} jobs retrieved")

        except (requests.RequestException, ValueError, KeyError) as error:
            errors.append({
                "source": source_name,
                "error": str(error)
            })
            print(f"{source_name} error: {error}")

    # Remove duplicate URLs within this discovery run.
    unique_jobs = []
    seen_urls = set()

    for job in results:
        url = job.get("job_url", "").strip()

        if not url or url in seen_urls:
            continue

        seen_urls.add(url)
        unique_jobs.append(job)

    return {
        "total_jobs": len(unique_jobs),
        "jobs": unique_jobs,
        "errors": errors,
        "request_counts": request_counts,
    }


if __name__ == "__main__":
    print("\n=== SHIVA JOBPILOT DISCOVERY TEST ===")

    result = discover_jobs()

    print("\nTotal unique jobs:", result["total_jobs"])
    print("Source errors:", len(result["errors"]))

    for job in result["jobs"][:5]:
        print("\n------------------------------")
        print("Title:", job["title"])
        print("Company:", job["company"])
        print("Location:", job["location"])
        print("Source:", job["source"])
        print("Salary:", job["salary"])
        print("URL:", job["job_url"])
