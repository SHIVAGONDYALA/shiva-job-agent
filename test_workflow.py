import os
import unittest
from unittest.mock import patch

os.environ["SHIVA_JOB_DATABASE_URL"] = "sqlite://"

from fastapi import BackgroundTasks, HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import main


class AgentWorkflowTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        main.Base.metadata.create_all(bind=cls.engine)
        cls.TestSession = sessionmaker(bind=cls.engine, expire_on_commit=False)

    @classmethod
    def tearDownClass(cls):
        cls.engine.dispose()

    def setUp(self):
        main.Base.metadata.drop_all(bind=self.engine)
        main.Base.metadata.create_all(bind=self.engine)

    def test_discover_approve_prepare_and_verify_submission(self):
        db = self.TestSession()
        legacy_job = main.Job(
            title="Existing saved job",
            company="Example Co",
            location="Hyderabad",
            job_url="https://example.com/existing",
        )
        db.add(legacy_job)
        db.commit()
        legacy_id = legacy_job.id

        discovered = [{
            "external_id": "abc-1",
            "source": "TestSource",
            "company": "Example Cloud",
            "title": "Cloud DevOps Engineer",
            "location": "Hyderabad, India",
            "description": "1-2 years experience with Azure and Linux.",
            "job_url": "https://example.com/cloud-devops",
            "salary": "INR 1000000-1200000 per year",
            "posted_at": "2026-12-01",
            "job_type": "Full-time",
            "discovered_at": "2026-12-04T00:00:00+00:00",
        }]

        with patch("main.discover_jobs", return_value={
            "total_jobs": 1,
            "jobs": discovered,
            "errors": [],
        }):
            batch = main.create_discovery_batch(main.DiscoveryRequest(batch_size=10), db)
        self.assertEqual(batch["status"], "pending_approval")
        self.assertEqual(batch["discovered_count"], 1)
        job_id = batch["jobs"][0]["job_id"]
        self.assertEqual(batch["jobs"][0]["category"], "target")
        self.assertEqual(batch["jobs"][0]["match"]["salary_alignment"], "within_range")

        # The configured workflow allows preparation before approval.
        prepared = main.prepare_application(
            job_id,
            main.PrepareApplicationRequest(batch_id=batch["batch_id"]),
            db,
        )
        draft_id = prepared["draft_id"]

        with self.assertRaises(HTTPException) as blocked:
            main.record_submission(
                draft_id,
                main.RecordSubmissionRequest(
                    verification_status="pending",
                    verification_note="Applied",
                ),
                db,
            )
        self.assertEqual(blocked.exception.status_code, 403)

        approved = main.approve_batch(
            batch["batch_id"],
            main.BatchApprovalRequest(
                approved_job_ids=[job_id],
                approval_note="Reviewed batch",
            ),
            db,
        )
        self.assertEqual(approved["status"], "approved")

        recorded = main.record_submission(
            draft_id,
            main.RecordSubmissionRequest(
                verification_status="pending",
                verification_note="Submitted on employer careers page",
                application_reference="APP-123",
            ),
            db,
        )
        self.assertEqual(recorded["status"], "submitted_pending_verification")

        verified = main.verify_submission(
            draft_id,
            main.VerifySubmissionRequest(
                verification_note="Confirmation page and email received",
            ),
            db,
        )
        self.assertEqual(verified["job_status"], "applied")

        with self.assertRaises(HTTPException) as bypass:
            main.update_status(job_id, "applied", db)
        self.assertEqual(bypass.exception.status_code, 400)

        self.assertIsNotNone(db.query(main.Job).filter_by(id=legacy_id).first())
        db.close()

    def test_rejected_job_cannot_be_recorded_as_submitted(self):
        db = self.TestSession()
        discovered = [{
            "source": "TestSource",
            "company": "Example Co",
            "title": "DevOps Engineer",
            "location": "Bengaluru, India",
            "description": "",
            "job_url": "https://example.com/rejected-job",
            "salary": "Not disclosed",
        }]
        with patch("main.discover_jobs", return_value={"jobs": discovered, "errors": []}):
            batch = main.create_discovery_batch(main.DiscoveryRequest(batch_size=1), db)
        job_id = batch["jobs"][0]["job_id"]
        draft = main.prepare_application(
            job_id,
            main.PrepareApplicationRequest(batch_id=batch["batch_id"]),
            db,
        )
        rejected = main.approve_batch(
            batch["batch_id"],
            main.BatchApprovalRequest(rejected_job_ids=[job_id]),
            db,
        )
        self.assertEqual(rejected["status"], "rejected")
        with self.assertRaises(HTTPException) as blocked:
            main.record_submission(
                draft["draft_id"],
                main.RecordSubmissionRequest(
                    verification_status="confirmed",
                    verification_note="Submitted",
                ),
                db,
            )
        self.assertEqual(blocked.exception.status_code, 403)
        db.close()

    def test_unrelated_discovery_does_not_fill_approval_batch(self):
        db = self.TestSession()
        discovered = [{
            "source": "TestSource",
            "company": "Example Co",
            "title": "Content Reviewer - United States",
            "location": "USA",
            "description": "Review web content and classify results.",
            "job_url": "https://example.com/content-reviewer",
            "salary": "$20/hour",
        }]
        with patch("main.discover_jobs", return_value={"jobs": discovered, "errors": []}):
            batch = main.create_discovery_batch(main.DiscoveryRequest(batch_size=20), db)
        self.assertEqual(batch["status"], "no_matches")
        self.assertEqual(batch["discovered_count"], 0)
        self.assertEqual(batch["jobs"], [])
        self.assertEqual(batch["errors"][0]["filtered_out_count"], 1)
        self.assertEqual(db.query(main.Job).count(), 0)
        db.close()

    def test_one_batch_authorization_starts_up_to_ten_submissions(self):
        db = self.TestSession()
        batch = main.JobBatch(requested_count=2, discovered_count=2, inserted_count=2, status="pending_approval")
        db.add(batch)
        db.flush()
        for index in range(2):
            job = main.Job(
                title=f"Cloud Engineer {index}",
                company="Example Co",
                location="Hyderabad",
                job_url=f"https://example.com/jobs/{index}",
            )
            db.add(job)
            db.flush()
            db.add(main.BatchJob(batch_id=batch.id, job_id=job.id, category="target", match_json='{"score": 90}'))
            db.add(main.ApplicationDraft(
                batch_id=batch.id,
                job_id=job.id,
                payload_json="{}",
                status="ready_for_batch_review",
            ))
        db.commit()

        background = BackgroundTasks()
        result = main.submit_application_batch(
            main.SubmitApplicationBatchRequest(batch_id=batch.id),
            background,
            db,
        )
        self.assertEqual(result["count"], 2)
        self.assertEqual(len(background.tasks), 1)
        self.assertEqual(db.query(main.ApplicationDraft).filter_by(batch_id=batch.id, status="submitting").count(), 2)
        self.assertEqual(db.query(main.BatchJob).filter_by(batch_id=batch.id, review_status="approved").count(), 2)
        db.close()

    def test_batch_authorization_rejects_more_than_ten_ready_applications(self):
        db = self.TestSession()
        batch = main.JobBatch(requested_count=11, discovered_count=11, inserted_count=11)
        db.add(batch)
        db.flush()
        for index in range(11):
            job = main.Job(title=f"Engineer {index}", company="Example Co", location="India", job_url=f"https://example.com/{index}")
            db.add(job)
            db.flush()
            db.add(main.ApplicationDraft(batch_id=batch.id, job_id=job.id, payload_json="{}", status="ready_for_batch_review"))
        db.commit()

        with self.assertRaises(HTTPException) as blocked:
            main.submit_application_batch(
                main.SubmitApplicationBatchRequest(batch_id=batch.id),
                BackgroundTasks(),
                db,
            )
        self.assertEqual(blocked.exception.status_code, 409)
        self.assertEqual(db.query(main.ApplicationDraft).filter_by(batch_id=batch.id, status="ready_for_batch_review").count(), 11)
        db.close()

    def test_daily_submission_limit_blocks_application_36(self):
        db = self.TestSession()
        now = main.datetime.now(main.timezone.utc)
        submitted_batch = main.JobBatch(requested_count=35, discovered_count=35, inserted_count=35)
        db.add(submitted_batch)
        db.flush()
        for index in range(35):
            job = main.Job(title=f"Previously applied {index}", company="Example Co", location="India", job_url=f"https://example.com/applied/{index}")
            db.add(job)
            db.flush()
            db.add(main.ApplicationDraft(
                batch_id=submitted_batch.id,
                job_id=job.id,
                payload_json="{}",
                status="submitted_verified",
                submitted_at=now,
            ))

        pending_batch = main.JobBatch(requested_count=1, discovered_count=1, inserted_count=1)
        db.add(pending_batch)
        db.flush()
        job = main.Job(title="Next Cloud Engineer", company="Example Co", location="Hyderabad", job_url="https://example.com/next")
        db.add(job)
        db.flush()
        draft = main.ApplicationDraft(batch_id=pending_batch.id, job_id=job.id, payload_json="{}", status="ready_for_batch_review")
        db.add(draft)
        db.commit()

        usage = main.get_application_daily_limit(db)
        self.assertEqual(usage, {"limit": 35, "used": 35, "remaining": 0})
        with self.assertRaises(HTTPException) as blocked:
            main.submit_application_batch(
                main.SubmitApplicationBatchRequest(batch_id=pending_batch.id, draft_ids=[draft.id]),
                BackgroundTasks(),
                db,
            )
        self.assertEqual(blocked.exception.status_code, 429)
        self.assertEqual(db.query(main.ApplicationDraft).filter_by(id=draft.id).one().status, "ready_for_batch_review")
        db.close()


if __name__ == "__main__":
    unittest.main()
