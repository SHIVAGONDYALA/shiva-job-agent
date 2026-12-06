import unittest
from unittest.mock import patch

import discovery


class RemotiveDiscoveryTests(unittest.TestCase):
    def test_roles_are_searched_separately_within_daily_budget(self):
        with patch.object(discovery, "get_json", return_value={"jobs": []}) as get_json:
            result = discovery.fetch_remotive(request_budget=3, start_index=2)

        self.assertEqual(result["requests_made"], 3)
        self.assertEqual(
            [call.kwargs["params"]["search"] for call in get_json.call_args_list],
            ["Azure", "Site Reliability", "Infrastructure"],
        )
        self.assertEqual(result["jobs"], [])
        self.assertEqual(result["errors"], [])

    def test_zero_budget_makes_no_remote_requests(self):
        with patch.object(discovery, "get_json") as get_json:
            result = discovery.fetch_remotive(request_budget=0)

        get_json.assert_not_called()
        self.assertEqual(result["requests_made"], 0)


if __name__ == "__main__":
    unittest.main()
