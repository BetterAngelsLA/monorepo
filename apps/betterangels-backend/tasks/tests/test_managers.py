from model_bakery import baker

from clients.models import ClientProfile
from common.tests.utils import GraphQLBaseTestCase
from hmis.models import HmisClientProfile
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

    def test_a_task_linked_only_to_an_hmis_client_profile_is_not_an_hmis_task(self) -> None:
        """The link row alone no longer decides which list a task belongs to.

        An unbackfillable row (a profile with no Clarity id) must not show up in
        the HMIS user's list, because nothing can be looked up in Clarity for it.
        """
        profile_without_hmis_id = baker.make(HmisClientProfile, hmis_id=None)
        legacy_task = baker.make(Task, hmis_client_profile=profile_without_hmis_id)

        task_ids = set(Task.objects.tasks_for_user(is_hmis_user=True).values_list("id", flat=True))  # type: ignore

        self.assertNotIn(legacy_task.id, task_ids)
