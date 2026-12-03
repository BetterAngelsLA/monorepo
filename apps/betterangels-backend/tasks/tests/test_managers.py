from django.db import IntegrityError
from model_bakery import baker

from clients.models import ClientProfile
from common.tests.utils import GraphQLBaseTestCase
from tasks.models import Task


class TaskManagerTestCase(GraphQLBaseTestCase):
    def setUp(self) -> None:
        super().setUp()
        self.client_profile = baker.make(ClientProfile)

        self.ba_task_1 = baker.make(Task, client_profile=self.client_profile)
        # Keyed on the Clarity client id alone: the split is what the task is
        # about, not whether a local mirror row happens to exist for it.
        self.hmis_task_1 = baker.make(Task, client_hmis_id="388")

    def test_tasks_non_hmis_user(self) -> None:
        task_count = Task.objects.count()
        task_ids = set(Task.objects.tasks_for_user(is_hmis_user=False).values_list("id", flat=True))  # type: ignore

        self.assertEqual(task_count, 2)
        self.assertEqual(len(task_ids), 1)
        self.assertIn(self.ba_task_1.id, task_ids)
        self.assertNotIn(self.hmis_task_1.id, task_ids)

    def test_tasks_hmis_user(self) -> None:
        task_count = Task.objects.count()
        task_ids = set(Task.objects.tasks_for_user(is_hmis_user=True).values_list("id", flat=True))  # type: ignore

        self.assertEqual(task_count, 2)
        self.assertEqual(len(task_ids), 1)
        self.assertNotIn(self.ba_task_1.id, task_ids)
        self.assertIn(self.hmis_task_1.id, task_ids)

    def test_a_task_cannot_belong_to_a_client_and_a_clarity_client(self) -> None:
        """One task, one client: the two kinds of client link are exclusive."""
        with self.assertRaises(IntegrityError):
            baker.make(Task, client_profile=self.client_profile, client_hmis_id="388")
