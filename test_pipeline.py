from discovery import discover_jobs
from matching import evaluate_job

print("\n=== JOBPILOT DISCOVERY + MATCHING ===")

result = discover_jobs()
evaluated = []

for job in result["jobs"]:
    try:
        evaluated.append(evaluate_job(job))
    except Exception as error:
        print("Matching error:", error)

evaluated.sort(
    key=lambda item: item["score"],
    reverse=True
)

target_matches = [
    job for job in evaluated
    if job["matched_roles"]
    and not job["excluded_role_matches"]
]

review_jobs = [
    job for job in evaluated
    if job not in target_matches
]

def display_jobs(title, jobs):
    print(f"\n=== {title}: {len(jobs)} ===")

    for index, job in enumerate(jobs[:10], start=1):
        print(f"\n{index}. {job['title']}")
        print("Company:", job["company"])
        print("Location:", job["location"])
        print("Source:", job["source"])
        print("Salary:", job["salary"])
        print("Score:", job["score"])
        print("Matched roles:", job["matched_roles"])
        print("Recommendation:", job["recommendation"])
        print("Flags:", ", ".join(job["flags"]) or "None")
        print("URL:", job["job_url"])


print("\nRetrieved:", result["total_jobs"])
print("Successfully evaluated:", len(evaluated))

display_jobs("TARGET ROLE MATCHES", target_matches)
display_jobs("OTHER JOBS FOR REVIEW", review_jobs)

print("\n=== PIPELINE TEST COMPLETE ===")
