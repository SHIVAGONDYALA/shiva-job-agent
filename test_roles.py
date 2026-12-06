import unittest
from unittest.mock import patch

import matching


PROFILE = {
    "skills": {
        "professional_exposure": [],
        "project_experience": [],
        "foundational_knowledge": [],
    },
    "preferred_locations": ["Bengaluru", "India"],
}


class RoleMatchingTests(unittest.TestCase):
    def evaluate(self, title):
        with patch.object(matching, "load_profile", return_value=PROFILE):
            return matching.evaluate_job({"title": title, "location": "Bengaluru, India"})

    def test_devops_variants_match(self):
        for title in ("Senior DevOps Engineer", "DevOps Lead", "Dev Ops Specialist"):
            with self.subTest(title=title):
                self.assertIn("DevOps", self.evaluate(title)["matched_roles"])

    def test_cloud_family_titles_match(self):
        for title in ("Cloud Support Engineer", "Cloud Architect", "Cloud Infrastructure Engineer"):
            with self.subTest(title=title):
                self.assertIn("Cloud", self.evaluate(title)["matched_roles"])

    def test_adjacent_families_match(self):
        for title, family in (
            ("Site Reliability Engineer", "SRE"),
            ("Infrastructure Operations Engineer", "Infrastructure"),
            ("Platform Engineer", "Platform"),
        ):
            with self.subTest(title=title):
                self.assertIn(family, self.evaluate(title)["matched_roles"])

    def test_service_desk_support_is_flagged_and_not_strong(self):
        result = self.evaluate("Cloud Support Engineer - Service Desk")
        self.assertIn("Cloud", result["matched_roles"])
        self.assertTrue(result["excluded_role_matches"])
        self.assertTrue(any("Service-desk-heavy" in flag for flag in result["flags"]))
        self.assertNotEqual(result["recommendation"], "Strong potential match")


if __name__ == "__main__":
    unittest.main()
