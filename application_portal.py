"""Conservative, review-gated browser submission for common job forms."""
from __future__ import annotations

import re
import ipaddress
import socket
from pathlib import Path
from urllib.parse import urlsplit


def _visible_text(page) -> str:
    try:
        return page.locator("body").inner_text(timeout=5000)
    except Exception:
        return ""


def _safe_public_url(url: str) -> bool:
    parsed = urlsplit(url)
    if parsed.scheme != "https" or not parsed.hostname:
        return False
    try:
        addresses = {info[4][0] for info in socket.getaddrinfo(parsed.hostname, 443, type=socket.SOCK_STREAM)}
        return bool(addresses) and all(ipaddress.ip_address(address).is_global for address in addresses)
    except (OSError, ValueError):
        return False


def _field_label(locator) -> str:
    try:
        return locator.evaluate("""el => [el.getAttribute('aria-label'), el.getAttribute('placeholder'), el.name, el.id,
          el.labels ? Array.from(el.labels).map(x => x.innerText).join(' ') : ''].filter(Boolean).join(' ').trim()""")
    except Exception:
        return ""


def _resolve_value(label: str, candidate: dict, job: dict, answers: list[dict]):
    key = label.lower()
    name = str(candidate.get("name") or "").strip()
    first, _, last = name.partition(" ")
    values = [candidate.get("location")]
    location = next((", ".join(v) if isinstance(v, list) else v for v in values if v), "")
    if any(word in key for word in ("cover letter", "additional information", "message to the hiring")):
        return str(candidate.get("cover_letter") or "") or None
    mapping = (
        (("postal", "zip code", "postcode"), candidate.get("postal_code")),
        (("city",), candidate.get("city")),
        (("state", "province"), candidate.get("state")),
        (("email", "e-mail"), candidate.get("email")),
        (("phone", "mobile", "telephone"), candidate.get("phone")),
        (("first name", "given name"), first),
        (("last name", "family name", "surname"), last),
        (("full name", "your name", "name"), name),
        (("country",), "India" if "india" in location.lower() else None),
        (("location", "address", "zip", "postal"), location),
        (("current company", "employer"), candidate.get("current_company")),
        (("current title", "current role"), candidate.get("current_role")),
        (("cover letter", "additional information", "message to the hiring"), candidate.get("cover_letter")),
    )
    for words, value in mapping:
        if any(word in key for word in words) and value:
            return str(value)
    for answer in answers:
        question = str(answer.get("question") or "").strip().lower()
        answer_text = str(answer.get("answer") or "").strip()
        evidence = str(answer.get("evidence") or "").strip()
        if answer_text and evidence and question and (question in key or key in question):
            return answer_text
    if any(word in key for word in ("cover letter", "additional information", "message to the hiring")):
        return None
    return None


def inspect_application_form(url: str, profile_dir: Path) -> dict:
    """Read visible application field labels/options before materials are prepared."""
    if not _safe_public_url(url):
        return {"status": "unavailable", "reason": "Job link is not a public HTTPS URL.", "fields": []}
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        return {"status": "unavailable", "reason": "Playwright is not installed.", "fields": []}
    profile_dir.mkdir(parents=True, exist_ok=True)
    try:
        with sync_playwright() as playwright:
            context = playwright.chromium.launch_persistent_context(str(profile_dir), channel="chrome", headless=True)
            page = context.pages[0] if context.pages else context.new_page()
            try:
                page.goto(url, wait_until="domcontentloaded", timeout=45000)
                if not _safe_public_url(page.url):
                    return {"status": "unavailable", "reason": "Job link redirected outside public HTTPS.", "fields": []}
                page.wait_for_timeout(700)
                forms = page.locator("form")
                form = None
                for form_index in range(forms.count()):
                    candidate_form = forms.nth(form_index)
                    labels = [_field_label(candidate_form.locator("input, textarea, select").nth(i)).lower() for i in range(candidate_form.locator("input, textarea, select").count())]
                    has_email = candidate_form.locator('input[type="email"]').count() > 0 or any("email" in label for label in labels)
                    has_name = any(any(word in label for word in ("name", "first", "last")) for label in labels)
                    if has_email and has_name:
                        form = candidate_form
                        break
                if form is None or not forms.count():
                    apply_link = page.get_by_role("link", name=re.compile(r"apply( now)?", re.I)).first
                    if apply_link.count() and apply_link.is_visible():
                        apply_link.click(timeout=5000)
                        page.wait_for_load_state("domcontentloaded", timeout=15000)
                        if not _safe_public_url(page.url):
                            return {"status": "unavailable", "reason": "Application link redirected outside public HTTPS.", "fields": []}
                        forms = page.locator("form")
                        form = None
                        for form_index in range(forms.count()):
                            candidate_form = forms.nth(form_index)
                            labels = [_field_label(candidate_form.locator("input, textarea, select").nth(i)).lower() for i in range(candidate_form.locator("input, textarea, select").count())]
                            has_email = candidate_form.locator('input[type="email"]').count() > 0 or any("email" in label for label in labels)
                            has_name = any(any(word in label for word in ("name", "first", "last")) for label in labels)
                            if has_email and has_name:
                                form = candidate_form
                                break
                if form is None or not forms.count():
                    return {"status": "not_found", "reason": "No public standard application form was found.", "fields": []}
                fields = []
                controls = form.locator("input:not([type=hidden]), textarea, select")
                for index in range(controls.count()):
                    control = controls.nth(index)
                    if not control.is_visible():
                        continue
                    kind = (control.get_attribute("type") or control.evaluate("el => el.tagName.toLowerCase()")).lower()
                    label = _field_label(control) or control.get_attribute("name") or ""
                    if not label or kind in ("submit", "button", "reset", "password"):
                        continue
                    options = control.locator("option").all_text_contents() if kind == "select" else []
                    fields.append({
                        "label": label[:240],
                        "type": kind,
                        "required": control.get_attribute("required") is not None or control.get_attribute("aria-required") == "true",
                        "options": [option.strip()[:120] for option in options if option.strip()][:30],
                    })
                return {"status": "found", "reason": "Visible form fields inspected.", "fields": fields}
            finally:
                context.close()
    except Exception as error:
        return {"status": "unavailable", "reason": str(error)[:350], "fields": []}


def submit_prepared_batch(items: list[dict], profile_dir: Path, progress_callback=None) -> list[dict]:
    """Fill and submit common visible application forms after explicit batch approval.

    Unknown required questions, CAPTCHA, and sign-in walls stop that application.
    The dedicated persistent Chrome profile is local to the project.
    """
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as error:
        raise RuntimeError("Browser submission needs Playwright. Install project requirements and run `playwright install chrome`.") from error

    results = []
    profile_dir.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        context = playwright.chromium.launch_persistent_context(
            str(profile_dir), channel="chrome", headless=False, accept_downloads=False,
        )
        page = context.pages[0] if context.pages else context.new_page()
        try:
            for index, item in enumerate(items, start=1):
                if progress_callback:
                    progress_callback(index, len(items), item)
                draft = item["draft"]
                job = draft.get("job", {})
                candidate = draft.get("candidate", {})
                answers = draft.get("application_answers", [])
                url = job.get("url") or job.get("job_url")
                result = {"draft_id": item["draft_id"], "job_id": item["job_id"], "status": "blocked", "note": ""}
                if not url or not _safe_public_url(url):
                    result["note"] = "Application link is missing or is not a public HTTPS address."
                    results.append(result)
                    continue
                try:
                    page.goto(url, wait_until="domcontentloaded", timeout=60000)
                    if not _safe_public_url(page.url):
                        result["note"] = "The job page redirected outside public HTTPS; stopped without submitting."
                        results.append(result)
                        continue
                    page.wait_for_timeout(1200)
                    # Some job details pages have a separate application link.
                    apply_link = page.get_by_role("link", name=re.compile(r"apply( now)?", re.I)).first
                    if apply_link.count() and apply_link.is_visible():
                        apply_link.click(timeout=5000)
                        page.wait_for_load_state("domcontentloaded", timeout=20000)
                        if not _safe_public_url(page.url):
                            result["note"] = "The application link redirected outside public HTTPS; stopped without submitting."
                            results.append(result)
                            continue
                    body = _visible_text(page)
                    if page.locator('input[type="password"]').count() and not page.locator("form input[type='file']").count():
                        result["note"] = "Sign in to the opened Chrome window if required; continuing this approved application after login."
                        try:
                            page.wait_for_function("() => !document.querySelector('input[type=password]')", timeout=180000)
                        except Exception:
                            result["note"] = "Employer sign-in did not complete; this application was not submitted. Retry the group after signing in."
                            results.append(result)
                            continue
                        body = _visible_text(page)
                    forms = page.locator("form")
                    if not forms.count():
                        result["note"] = "No standard application form was found; this portal needs a site-specific connector."
                        results.append(result)
                        continue
                    form = forms.first
                    for form_index in range(forms.count()):
                        candidate_form = forms.nth(form_index)
                        if candidate_form.locator('input[type="file"]').count() or candidate_form.locator('input[type="email"]').count():
                            form = candidate_form
                            break
                    required_missing = []
                    controls = form.locator("input:not([type=hidden]), textarea, select")
                    for index in range(controls.count()):
                        control = controls.nth(index)
                        if not control.is_visible():
                            continue
                        label = _field_label(control)
                        kind = (control.get_attribute("type") or "text").lower()
                        required = control.get_attribute("required") is not None or control.get_attribute("aria-required") == "true"
                        if kind in ("submit", "button", "reset", "password"):
                            continue
                        if kind == "file":
                            resume_path = item.get("resume_path")
                            cover_letter_path = item.get("cover_letter_path")
                            if cover_letter_path and "cover" in label.lower():
                                control.set_input_files(str(cover_letter_path))
                            elif resume_path and any(word in label.lower() for word in ("resume", "cv", "curriculum")):
                                control.set_input_files(str(resume_path))
                            elif resume_path and not label and controls.locator('input[type="file"]').count() == 1:
                                control.set_input_files(str(resume_path))
                            elif required:
                                required_missing.append(label or "Required file upload")
                            continue
                        if kind in ("checkbox", "radio"):
                            if required and not control.is_checked():
                                required_missing.append(label or "Required consent or choice")
                            continue
                        value = _resolve_value(label, candidate, job, answers)
                        if value:
                            if control.evaluate("el => el.tagName.toLowerCase()") == "select":
                                try:
                                    options = control.locator("option").all_text_contents()
                                    match = next((option.strip() for option in options if value.lower() in option.lower()), None)
                                    if match:
                                        control.select_option(label=match)
                                    elif required:
                                        required_missing.append(label or "Required selection")
                                except Exception:
                                    if required:
                                        required_missing.append(label or "Required selection")
                            else:
                                control.fill(value)
                        elif required and not control.input_value().strip():
                            required_missing.append(label or control.get_attribute("name") or "Required field")
                    if required_missing:
                        result["note"] = "Required fields need verified answers: " + ", ".join(dict.fromkeys(required_missing))
                        results.append(result)
                        continue
                    if re.search(r"captcha|verify you are human|robot check", body, re.I):
                        result["note"] = "Bot verification is present; this application was not submitted."
                        results.append(result)
                        continue
                    submit = form.locator('button[type="submit"], input[type="submit"]').first
                    if not submit.count():
                        submit = form.get_by_role("button", name=re.compile(r"submit application|send application|submit", re.I)).first
                    if not submit.count():
                        result["note"] = "Could not identify the form's submit control."
                        results.append(result)
                        continue
                    submit.click(timeout=10000)
                    try:
                        page.wait_for_load_state("domcontentloaded", timeout=15000)
                    except Exception:
                        pass
                    page.wait_for_timeout(1000)
                    after = _visible_text(page)
                    if re.search(r"thank you|application (has been )?submitted|successfully applied|we received your application", after, re.I):
                        result["status"] = "submitted_verified"
                        result["reference"] = page.url
                        result["note"] = "Employer confirmation page detected after submit; confirmation URL recorded."
                    else:
                        result["status"] = "submission_confirmation_unknown"
                        result["note"] = "The submit action was clicked, but a clear employer confirmation was not detected. Verify manually before retrying; this item is locked against automatic resubmission."
                except Exception as error:
                    result["note"] = f"Portal stopped before verified submission: {str(error)[:350]}"
                results.append(result)
        finally:
            context.close()
    return results
