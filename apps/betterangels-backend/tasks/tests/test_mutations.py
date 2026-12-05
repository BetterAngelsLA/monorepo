from unittest.mock import ANY

import time_machine
from django.test import ignore_warnings
from model_bakery import baker

from clients.models import ClientProfile
from common.permissions.utils import PERMISSION_DENIED_MESSAGE
from common.tests.utils import GraphQLBaseTestCase
from hmis.models import HmisNoteLocation
from notes.models import Note
from tasks.enums import TaskStatusEnum
from tasks.models import Task
from tasks.tests.utils import TaskGraphQLUtilsMixin

OTHER_ORG_CLIENT_HMIS_ID = "8201"


@ignore_warnings(category=UserWarning)
class TaskMutationTestCase(GraphQLBaseTestCase, TaskGraphQLUtilsMixin):
    def setUp(self) -> None:
        super().setUp()
        self.graphql_client.force_login(self.org_1_case_manager_1)
        self.org = self.org_1_case_manager_1.organizations_organization.first()
        self.note = baker.make(Note, organization=self.org)
        self.hmis_note_hmis_id = "517"

    @time_machine.travel("07-31-2025 10:11:12+00:00", tick=False)
    def test_create_task_mutation(self) -> None:
        client_profile = baker.make(ClientProfile)
        assert self.org

        # 18 for the write path (the service skips the per-FK existence queries)
        # plus the savepoint that makes a multi-task batch all-or-nothing.
        expected_query_count = 20
        with self.assertNumQueriesWithoutCache(expected_query_count):
            variables = {
                "clientProfile": str(client_profile.pk),
                "description": "task description",
                "note": str(self.note.pk),
                "summary": "task summary",
                "teamId": str(self.org_1_team_1.pk),
            }

            self.graphql_client.force_login(self.org_1_case_manager_1)
            response = self.create_task_fixture(variables)

        created_task = response["data"]["createTask"]
        expected_task = {
            # teamId and organizationId are input-only — the response exposes
            # the team object and the org under ``organization``.
            **{k: v for k, v in variables.items() if k not in ("teamId", "organizationId")},
            "team": {"id": str(self.org_1_team_1.pk), "name": self.org_1_team_1.name},
            "id": ANY,
            "clientProfile": {
                "id": str(client_profile.pk),
                "firstName": client_profile.first_name,
                "lastName": client_profile.last_name,
            },
            "createdAt": "2025-07-31T10:11:12+00:00",
            "createdBy": {
                "id": str(self.org_1_case_manager_1.pk),
                "firstName": self.org_1_case_manager_1.first_name,
                "lastName": self.org_1_case_manager_1.last_name,
            },
            "assignee": None,
            "hmisNoteHmisId": "",
            "note": {"pk": str(self.note.pk)},
            "organization": {
                "id": str(self.org.pk),
                "name": self.org.name,
            },
            "status": TaskStatusEnum.TO_DO.name,
            "updatedAt": "2025-07-31T10:11:12+00:00",
        }
        self.assertEqual(created_task, expected_task)
        self.assertTrue(Task.objects.filter(id=created_task["id"]).exists())

    @time_machine.travel("07-31-2025 10:11:12+00:00", tick=False)
    def test_update_task_mutation(self) -> None:
        task_id = self.create_task_fixture({"summary": "task summary"})["data"]["createTask"]["id"]
        assert self.org

        variables = {
            "id": task_id,
            "description": "updated task description",
            "status": TaskStatusEnum.IN_PROGRESS.name,
            "summary": "updated task summary",
            "teamId": str(self.org_1_team_1.pk),
        }

        expected_query_count = 17
        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self.update_task_fixture(variables)

        updated_task = response["data"]["updateTask"]
        expected_task = {
            # teamId is input-only — the response exposes the team object.
            **{k: v for k, v in variables.items() if k != "teamId"},
            "team": {"id": str(self.org_1_team_1.pk), "name": self.org_1_team_1.name},
            "id": ANY,
            "clientProfile": None,
            "createdAt": "2025-07-31T10:11:12+00:00",
            "createdBy": {
                "id": str(self.org_1_case_manager_1.pk),
                "firstName": self.org_1_case_manager_1.first_name,
                "lastName": self.org_1_case_manager_1.last_name,
            },
            "assignee": None,
            "hmisNoteHmisId": "",
            "note": None,
            "organization": {
                "id": str(self.org.pk),
                "name": self.org.name,
            },
            "updatedAt": "2025-07-31T10:11:12+00:00",
        }
        self.assertEqual(updated_task, expected_task)

    def test_update_task_omitted_team_id_preserves_team(self) -> None:
        """Regression: an update that never mentions teamId used to clear it."""
        task_id = self.create_task_fixture({"summary": "task summary", "teamId": str(self.org_1_team_1.pk)})["data"][
            "createTask"
        ]["id"]

        response = self.update_task_fixture({"id": task_id, "summary": "updated summary"})

        self.assertIsNotNone(response["data"]["updateTask"])
        self.assertEqual(Task.objects.get(pk=task_id).team_id, self.org_1_team_1.pk)

    def test_update_task_explicit_null_team_id_clears_team(self) -> None:
        """The team picker offers "none", so the mutation has to accept an explicit null.

        A bare ``Maybe[ID]`` rejects one during argument conversion, which failed
        the whole mutation rather than clearing the team.
        """
        task_id = self.create_task_fixture({"summary": "task summary", "teamId": str(self.org_1_team_1.pk)})["data"][
            "createTask"
        ]["id"]

        response = self.update_task_fixture({"id": task_id, "teamId": None})

        self.assertIsNone(response.get("errors"))
        self.assertIsNone(response["data"]["updateTask"]["team"])
        self.assertIsNone(Task.objects.get(pk=task_id).team_id)

    def test_delete_task_mutation(self) -> None:
        task_id = self.create_task_fixture({"summary": "task summary"})["data"]["createTask"]["id"]

        expected_query_count = 6
        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self.delete_task_fixture(task_id)

        self.assertIsNotNone(response["data"]["deleteTask"])
        with self.assertRaises(Task.DoesNotExist):
            Task.objects.get(id=task_id)
            Task.objects.get(id=task_id)

    @time_machine.travel("07-31-2025 10:11:12+00:00", tick=False)
    def test_create_task_mutation_with_hmis_note(self) -> None:
        """
        Verify we can create a task linked specifically to an HMIS Note.
        """
        self._setup_hmis_session()

        variables = {
            "description": "hmis task description",
            "hmisNoteHmisId": self.hmis_note_hmis_id,
            "summary": "hmis task summary",
        }

        response = self.create_task_fixture(variables)
        created_task = response["data"]["createTask"]

        self.assertEqual(created_task["summary"], "hmis task summary")
        self.assertEqual(created_task["description"], "hmis task description")
        self.assertEqual(created_task["status"], TaskStatusEnum.TO_DO.name)
        self.assertEqual(created_task["hmisNoteHmisId"], self.hmis_note_hmis_id)

    def test_create_task_with_another_organizations_client_is_denied(self) -> None:
        """Clarity scopes which clients a session sees, but our link rows say whose they are.

        A client another agency has written notes about is theirs; a task naming
        its Clarity id would land in our organization against their client.
        """
        self._setup_hmis_session()
        baker.make(
            HmisNoteLocation,
            note_hmis_id="9001",
            client_hmis_id=OTHER_ORG_CLIENT_HMIS_ID,
            organization=self.org_2,
        )

        response = self.create_task_fixture(
            {
                "summary": "another agency's client",
                "clientHmisId": OTHER_ORG_CLIENT_HMIS_ID,
            }
        )

        self.assertGraphQLOperationInfo(response, "createTask", PERMISSION_DENIED_MESSAGE, kind="PERMISSION")
        self.assertFalse(Task.objects.filter(summary="another agency's client").exists())

    def test_create_task_with_a_client_we_hold_nothing_about_is_allowed(self) -> None:
        """No link rows means no agency has claimed the client; Clarity is the authority."""
        self._setup_hmis_session()

        response = self.create_task_fixture({"summary": "a new client", "clientHmisId": "another-client"})

        self.assertEqual(response["data"]["createTask"]["summary"], "a new client")

    def test_create_task_fails_when_linking_both_note_types(self) -> None:
        """A task links to one note, and ``task_single_parent_check`` is what enforces it.

        ``full_clean()`` checks the constraint before the insert, so the caller
        gets the constraint's own message rather than the Postgres text.
        """
        variables = {
            "summary": "Illegal Task",
            "note": str(self.note.pk),
            "hmisNoteHmisId": self.hmis_note_hmis_id,
        }

        response = self.create_task_fixture(variables)

        messages = response["data"]["createTask"]["messages"]
        self.assertEqual(messages[0]["kind"], "VALIDATION")
        self.assertEqual(
            messages[0]["message"],
            "A task belongs to one note, not both a note and a Clarity note id.",
        )
        self.assertFalse(Task.objects.filter(summary="Illegal Task").exists())


class TaskUnmatchableIdTestCase(GraphQLBaseTestCase, TaskGraphQLUtilsMixin):
    """An id the column cannot hold names no row, so it is a miss, not a crash."""

    def setUp(self) -> None:
        super().setUp()
        self.graphql_client.force_login(self.org_1_case_manager_1)

    def test_create_task_rejects_an_unmatchable_team_id(self) -> None:
        response = self.create_task_fixture({"summary": "Org 1 task", "teamId": "abc"})

        messages = response["data"]["createTask"]["messages"]
        self.assertEqual(len(messages), 1, messages)
        self.assertEqual(messages[0]["kind"], "VALIDATION")
        self.assertEqual(messages[0]["field"], "team")
        self.assertIn("abc", messages[0]["message"])
        self.assertEqual(Task.objects.filter(summary="Org 1 task").count(), 0)

    def test_update_task_denies_an_unmatchable_id(self) -> None:
        unmatchable = self.update_task_fixture({"id": "abc", "summary": "Amended"})
        missing = self.update_task_fixture({"id": "99999999", "summary": "Amended"})

        self.assertEqual(
            unmatchable["data"]["updateTask"]["messages"],
            missing["data"]["updateTask"]["messages"],
        )
        self.assertEqual(unmatchable["data"]["updateTask"]["messages"][0]["kind"], "PERMISSION")

    def test_delete_task_denies_an_unmatchable_id(self) -> None:
        unmatchable = self.delete_task_fixture("abc")
        missing = self.delete_task_fixture("99999999")

        self.assertEqual(
            unmatchable["data"]["deleteTask"]["messages"],
            missing["data"]["deleteTask"]["messages"],
        )
        self.assertEqual(unmatchable["data"]["deleteTask"]["messages"][0]["kind"], "PERMISSION")


class TaskTeamValidationMutationTestCase(GraphQLBaseTestCase, TaskGraphQLUtilsMixin):
    """A task may only reference a team from its own organization."""

    def setUp(self) -> None:
        super().setUp()
        self.graphql_client.force_login(self.org_1_case_manager_1)

    def test_create_task_rejects_a_team_from_another_org(self) -> None:
        response = self.create_task_fixture({"summary": "Org 1 task", "teamId": str(self.org_2_team_1.pk)})

        messages = response["data"]["createTask"]["messages"]
        self.assertEqual(messages[0]["kind"], "VALIDATION")
        self.assertEqual(messages[0]["message"], "The selected team does not belong to this organization.")
        self.assertEqual(messages[0]["field"], "team")
        self.assertEqual(Task.objects.filter(summary="Org 1 task").count(), 0)

    def test_update_task_rejects_a_team_from_another_org(self) -> None:
        task_id = self.create_task_fixture(
            {
                "summary": "Org 1 task to amend",
                "teamId": str(self.org_1_team_1.pk),
            }
        )["data"]["createTask"]["id"]

        response = self.update_task_fixture({"id": task_id, "teamId": str(self.org_2_team_1.pk)})

        messages = response["data"]["updateTask"]["messages"]
        self.assertEqual(messages[0]["kind"], "VALIDATION")
        self.assertEqual(messages[0]["message"], "The selected team does not belong to this organization.")
        self.assertEqual(messages[0]["field"], "team")
        self.assertEqual(Task.objects.get(pk=task_id).team_id, self.org_1_team_1.pk)


class TaskAssigneeMutationTestCase(GraphQLBaseTestCase, TaskGraphQLUtilsMixin):
    """A task may only be assigned to a member of its own organization."""

    def setUp(self) -> None:
        super().setUp()
        self.graphql_client.force_login(self.org_1_case_manager_1)
        self.assignee = self.org_1_case_manager_2

    def get_assignee_payload(self, user) -> dict:  # type: ignore[no-untyped-def]
        return {
            "id": str(user.pk),
            "firstName": user.first_name,
            "lastName": user.last_name,
        }

    def test_create_task_with_assignee(self) -> None:
        response = self.create_task_fixture({"summary": "assigned task", "assigneeId": str(self.assignee.pk)})

        created_task = response["data"]["createTask"]
        self.assertEqual(created_task["assignee"], self.get_assignee_payload(self.assignee))
        self.assertEqual(Task.objects.get(pk=created_task["id"]).assignee_id, self.assignee.pk)

    def test_create_task_without_assignee(self) -> None:
        response = self.create_task_fixture({"summary": "unassigned task"})

        self.assertIsNone(response["data"]["createTask"]["assignee"])

    def test_create_task_rejects_an_assignee_from_another_org(self) -> None:
        response = self.create_task_fixture({"summary": "Org 1 task", "assigneeId": str(self.org_2_case_manager_1.pk)})

        messages = response["data"]["createTask"]["messages"]
        self.assertEqual(messages[0]["kind"], "VALIDATION")
        self.assertEqual(messages[0]["message"], "The selected assignee is not a member of this organization.")
        self.assertEqual(messages[0]["field"], "assignee")
        self.assertEqual(Task.objects.filter(summary="Org 1 task").count(), 0)

    def test_update_task_sets_the_assignee(self) -> None:
        task_id = self.create_task_fixture({"summary": "task to assign"})["data"]["createTask"]["id"]

        response = self.update_task_fixture({"id": task_id, "assigneeId": str(self.assignee.pk)})

        self.assertEqual(response["data"]["updateTask"]["assignee"], self.get_assignee_payload(self.assignee))
        self.assertEqual(Task.objects.get(pk=task_id).assignee_id, self.assignee.pk)

    def test_update_task_clears_the_assignee(self) -> None:
        task_id = self.create_task_fixture({"summary": "task to unassign", "assigneeId": str(self.assignee.pk)})[
            "data"
        ]["createTask"]["id"]

        response = self.update_task_fixture({"id": task_id, "assigneeId": None})

        self.assertIsNone(response["data"]["updateTask"]["assignee"])
        self.assertIsNone(Task.objects.get(pk=task_id).assignee_id)

    def test_update_task_omitted_assignee_id_preserves_the_assignee(self) -> None:
        task_id = self.create_task_fixture({"summary": "task to amend", "assigneeId": str(self.assignee.pk)})["data"][
            "createTask"
        ]["id"]

        response = self.update_task_fixture({"id": task_id, "summary": "task amended"})

        self.assertEqual(response["data"]["updateTask"]["assignee"], self.get_assignee_payload(self.assignee))
        self.assertEqual(Task.objects.get(pk=task_id).assignee_id, self.assignee.pk)

    def test_update_task_rejects_an_assignee_from_another_org(self) -> None:
        task_id = self.create_task_fixture({"summary": "task to reassign", "assigneeId": str(self.assignee.pk)})[
            "data"
        ]["createTask"]["id"]

        response = self.update_task_fixture({"id": task_id, "assigneeId": str(self.org_2_case_manager_1.pk)})

        messages = response["data"]["updateTask"]["messages"]
        self.assertEqual(messages[0]["kind"], "VALIDATION")
        self.assertEqual(messages[0]["message"], "The selected assignee is not a member of this organization.")
        self.assertEqual(messages[0]["field"], "assignee")
        self.assertEqual(Task.objects.get(pk=task_id).assignee_id, self.assignee.pk)
