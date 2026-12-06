import json
import re
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PROFILE_FILE = BASE_DIR / "resume_profile.json"
CONFIG_FILE = BASE_DIR / "job_sources.json"

# Broad title families intentionally catch variations such as Cloud Support,
# Cloud Architect, Infrastructure Operations, Platform SRE, and DevOps Lead.
ROLE_PATTERNS = {
    "DevOps": re.compile(r"\bdev\s*ops\b|\bdevops\b", re.IGNORECASE),
    "Cloud": re.compile(r"\bcloud\b", re.IGNORECASE),
    "Azure": re.compile(r"\bazure\b", re.IGNORECASE),
    "SRE": re.compile(r"\bsre\b|\bsite reliability\b|\breliability engineer\b", re.IGNORECASE),
    "Infrastructure": re.compile(r"\binfrastructure\b|\bsystems? engineer\b", re.IGNORECASE),
    "Platform": re.compile(r"\bplatform\b", re.IGNORECASE),
}

RELATED_ROLE_KEYWORDS = [
    "cloud administrator", "system administrator", "systems administrator",
    "linux administrator", "automation engineer", "production engineer",
    "operations engineer", "network engineer", "build and release",
    "release engineer", "ci/cd"
]

# Service-desk-heavy titles are surfaced for review and cannot receive a strong
# recommendation solely from incidental matches in a compound title.
SUPPORT_HEAVY_ROLE_KEYWORDS = [
    "service desk", "help desk", "desktop support", "customer support",
    "technical support", "it support", "end user support", "service support"
]

EXCLUDED_ROLE_KEYWORDS = SUPPORT_HEAVY_ROLE_KEYWORDS + [
    "content reviewer", "sales representative", "freelance writer",
    "office assistant"
]


def load_profile():
    with PROFILE_FILE.open("r", encoding="utf-8-sig") as file:
        return json.load(file)


def load_preferences():
    with CONFIG_FILE.open("r", encoding="utf-8-sig") as file:
        return json.load(file).get("search_preferences", {})


def salary_lpa_range(value):
    """Parse a disclosed INR salary range into lakh per annum."""
    text = (value or "").lower().replace(",", "")
    numbers = [float(item) for item in re.findall(r"\d+(?:\.\d+)?", text)]
    if not numbers:
        return None
    if "lpa" in text or "lakh" in text:
        return min(numbers), max(numbers)
    if any(unit in text for unit in ("₹", "inr", "rs.", "rupee")):
        numbers = [item / 100000 for item in numbers]
        return min(numbers), max(numbers)
    return None


def contains_any(text, keywords):
    return any(keyword in text for keyword in keywords)


def evaluate_job(job):
    profile = load_profile()
    preferences = load_preferences()

    title = (job.get("title") or "").strip()
    title_lower = title.lower()
    description = (job.get("description") or "").lower()
    location = (job.get("location") or "Not specified").strip()
    location_lower = location.lower()
    combined = f"{title_lower} {description}"

    matched_roles = [
        role for role, pattern in ROLE_PATTERNS.items()
        if pattern.search(title)
    ]
    related_roles = [keyword for keyword in RELATED_ROLE_KEYWORDS if keyword in title_lower]
    support_heavy_matches = [
        keyword for keyword in SUPPORT_HEAVY_ROLE_KEYWORDS if keyword in title_lower
    ]
    excluded_roles = [keyword for keyword in EXCLUDED_ROLE_KEYWORDS if keyword in title_lower]

    professional = profile["skills"]["professional_exposure"]
    project = profile["skills"]["project_experience"]
    foundational = profile["skills"]["foundational_knowledge"]
    other = profile["skills"].get("other", [])

    professional_matches = [skill for skill in professional if skill.lower() in combined]
    project_matches = [skill for skill in project if skill.lower() in combined]
    foundational_matches = [skill for skill in foundational if skill.lower() in combined]
    other_matches = [skill for skill in other if skill.lower() in combined]

    # Weighted relevance: role 30, skills 30, location 15, experience 15, salary 10.
    if matched_roles:
        role_score = min(30, len(matched_roles) * 15)
    elif related_roles:
        role_score = 15
    else:
        role_score = 0

    skill_score = min(
        30,
        len(set(professional_matches)) * 4
        + len(set(project_matches)) * 2
        + len(set(foundational_matches)) * 1.5,
    )

    preferred_locations = [
        item.lower()
        for item in preferences.get("locations", profile["preferred_locations"])
    ]
    location_flags = []
    if any(item in location_lower for item in preferred_locations):
        location_score = 15
    elif "india" in location_lower:
        location_score = 12
    elif "worldwide" in location_lower:
        location_score = 10
        location_flags.append("Worldwide eligibility must be verified")
    elif "remote" in location_lower:
        location_score = 8
        location_flags.append("Remote country eligibility must be verified")
    elif location_lower == "not specified":
        location_score = 5
        location_flags.append("Location not disclosed")
    else:
        location_score = 0
        location_flags.append("Location may not support India-based applicants")

    experience_text = (str(job.get("experience", "")) + " " + description).lower()
    experience_match = re.search(
        r"\b(\d+)\s*(?:\+|\-|–|to)\s*(\d+)?\s+years?\b|\b(\d+)\s+years?\b",
        experience_text,
    )
    experience_flags = []
    experience_alignment = "unknown"
    if experience_match:
        if experience_match.group(3):
            low = high = int(experience_match.group(3))
        else:
            low = int(experience_match.group(1))
            high = int(experience_match.group(2) or low)
        experience_preference = preferences.get("experience_years", {})
        wanted_low = int(experience_preference.get("minimum", 1))
        wanted_high = int(experience_preference.get("maximum", 2))
        if low <= wanted_high and high >= wanted_low:
            experience_score = 15
            experience_alignment = "within_range"
        else:
            experience_score = 0
            experience_alignment = "outside_range"
            experience_flags.append("Experience range needs review")
    else:
        experience_score = 8
        experience_flags.append("Experience requirement not verified")

    salary = job.get("salary") or "Not disclosed"
    salary_preference = preferences.get("preferred_salary_lpa", {})
    wanted_salary_low = float(salary_preference.get("minimum", 0))
    wanted_salary_high = float(salary_preference.get("maximum", 0))
    parsed_salary = salary_lpa_range(salary)
    salary_alignment = "unknown"
    salary_flags = []
    if parsed_salary:
        salary_low, salary_high = parsed_salary
        salary_alignment = (
            "within_range"
            if salary_low <= wanted_salary_high and salary_high >= wanted_salary_low
            else "outside_range"
        )
        salary_score = 10 if salary_alignment == "within_range" else 0
        if salary_alignment == "outside_range":
            salary_flags.append("Salary range is outside the preferred range")
    else:
        salary_score = 5
        if salary == "Not disclosed":
            salary_flags.append("Salary not disclosed; user review required")
        else:
            salary_flags.append("Salary currency or period could not be compared")

    strict_failures = []
    if experience_alignment == "outside_range" and preferences.get("experience_years", {}).get("strict"):
        strict_failures.append("Experience range does not meet the strict preference")
    if salary_alignment != "within_range" and salary_preference.get("strict"):
        strict_failures.append("Salary does not meet the strict preference")

    total = role_score + skill_score + location_score + experience_score + salary_score
    flags = location_flags + experience_flags + salary_flags + strict_failures
    if not matched_roles and not related_roles:
        flags.append("No recognized target-role title match")
    if support_heavy_matches:
        flags.append("Service-desk-heavy support role; review duties before treating as a target-role fit")

    if strict_failures:
        recommendation = "Strict preference mismatch - review before approval"
    elif excluded_roles:
        recommendation = "Outside preferred role category - review"
    elif location_score == 0:
        recommendation = "Location review required"
    elif support_heavy_matches:
        recommendation = "Support-heavy role - review duties"
    elif matched_roles and total >= 65:
        recommendation = "Strong potential match"
    elif matched_roles or related_roles:
        recommendation = "Potential match - review"
    else:
        recommendation = "Low role relevance - manual review"

    return {
        "job_url": job.get("job_url"),
        "title": job.get("title"),
        "company": job.get("company"),
        "location": location,
        "source": job.get("source"),
        "salary": salary,
        "posted_at": job.get("posted_at"),
        "job_type": job.get("job_type"),
        "score": total,
        "experience_alignment": experience_alignment,
        "salary_alignment": salary_alignment,
        "salary_range_lpa": list(parsed_salary) if parsed_salary else None,
        "preferred_salary_lpa": {
            "minimum": wanted_salary_low,
            "maximum": wanted_salary_high,
        },
        "score_breakdown": {
            "role": role_score,
            "skills": skill_score,
            "location": location_score,
            "experience": experience_score,
            "salary": salary_score,
        },
        "matched_roles": matched_roles,
        "related_roles": related_roles,
        "excluded_role_matches": excluded_roles,
        "professional_skill_matches": professional_matches,
        "project_skill_matches": project_matches,
        "foundational_skill_matches": foundational_matches,
        "other_skill_matches": other_matches,
        "flags": flags,
        "strict_preference_failures": strict_failures,
        "recommendation": recommendation,
        "automatic_rejection": False
    }


if __name__ == "__main__":
    print("Matching module loaded successfully.")
