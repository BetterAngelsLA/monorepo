from django.db import IntegrityError
from model_bakery import baker

from clients.models import ClientProfile
from common.tests.utils import GraphQLBaseTestCase
from tasks.models import Task


class TaskManagerTestCase(GraphQLBaseTestCase):
    def setUp(self) -> None:
        super().setUp()
        self.client_profile = baker.make(ClientProfile)

        self.ba_task_1 = baker.make(Task, client_profile=self.client_profile, organization=self.org_1)
        # Keyed on the Clarity client id alone: the split is what the task is
        # about, not whether a local mirror row happens to exist for it.
        self.hmis_task_1 = baker.make(Task, client_hmis_id="388", organization=self.org_1)
        # Same shape, another agency: a Clarity client id names a client in any
        # agency, so the id alone must not be the scope.
        self.other_org_hmis_task = baker.make(Task, client_hmis_id="389", organization=self.org_2)

    def test_tasks_non_hmis_user(self) -> None:
        task_count = Task.objects.count()
        task_ids = set(
            Task.objects.tasks_for_user(self.org_1_case_manager_1, is_hmis_user=False).values_list("id", flat=True)
        )

        self.assertEqual(task_count, 3)
        self.assertEqual(len(task_ids), 1)
        self.assertIn(self.ba_task_1.id, task_ids)
        self.assertNotIn(self.hmis_task_1.id, task_ids)

    def test_tasks_hmis_user(self) -> None:
        task_count = Task.objects.count()
        task_ids = set(
            Task.objects.tasks_for_user(self.org_1_case_manager_1, is_hmis_user=True).values_list("id", flat=True)
        )

        self.assertEqual(task_count, 3)
        self.assertEqual(len(task_ids), 1)
        self.assertNotIn(self.ba_task_1.id, task_ids)
        self.assertIn(self.hmis_task_1.id, task_ids)
        # Another agency's HMIS task is not ours to list.
        self.assertNotIn(self.other_org_hmis_task.id, task_ids)

    def test_a_task_cannot_belong_to_a_client_and_a_clarity_client(self) -> None:
        """One task, one client: the two kinds of client link are exclusive."""
        with self.assertRaises(IntegrityError):
            baker.make(Task, client_profile=self.client_profile, client_hmis_id="388")
