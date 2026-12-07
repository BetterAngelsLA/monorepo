from typing import Any, Dict, Optional
from unittest.mock import Mock, patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import IntegrityError
from django.test import TestCase, override_settings

from betterangels_backend import settings
from common.constants import HMIS_SESSION_KEY_NAME
from common.tests.utils import GraphQLBaseTestCase
from hmis import schema as schema_module
from hmis.models import HmisUserLink
from hmis.schema import _client_address
from hmis.services import CannotProvisionHmisUser

User = get_user_model()

HMIS_REST_URL = "https://clarity.example.com"
HMIS_HOST = "clarity.example.com"
COOKIE_HEADER = "session=abc; YII-XSRF-TOKEN=def"

SESSION_LINK_MUTATION = """
    mutation HmisSessionLink($cookies: String!) {
        hmisSessionLink(cookies: $cookies) {
            __typename
            ... on HmisLoginSuccess {
                user { id }
            }
            ... on HmisLoginError {
                message
            }
        }
    }
"""


def _clarity_response(
    status: int = 200,
    payload: Any = None,
) -> Mock:
    response = Mock(status_code=status)
    response.json.return_value = payload if payload is not None else {}

    return response


# `hmis.schema` reads the settings module, so the value has to be patched
# there; `override_settings` only reaches `django.conf.settings`. CI has no
# HMIS_REST_URL in its environment, hence `create=True`.
@patch.object(settings, "HMIS_REST_URL", HMIS_REST_URL, create=True)
@override_settings(AUTHENTICATION_BACKENDS=["django.contrib.auth.backends.ModelBackend"])
class HmisSessionLinkMutationTests(GraphQLBaseTestCase, TestCase):
    """The endpoint trades a Clarity session for a Django session.

    Clarity is the identity provider here, so every rejection has to look the
    same and nothing may be minted from a payload that is not a session.
    """

    def setUp(self) -> None:
        super().setUp()
        cache.clear()

    def _link(self, cookies: str = COOKIE_HEADER) -> Dict[str, Any]:
        response = self.execute_graphql(SESSION_LINK_MUTATION, variables={"cookies": cookies})
        self.assertIsNone(response.get("errors"))
        payload: Dict[str, Any] = response["data"]["hmisSessionLink"]

        return payload

    def _with_clarity(self, response: Optional[Mock] = None, **kwargs: Any) -> Any:
        resolved = response or _clarity_response(**kwargs)

        return patch("hmis.services.requests.get", return_value=resolved)

    def test_the_clarity_url_under_test_is_patched(self) -> None:
        # `hmis.schema` reads the settings module, so a test that forgets the
        # class-level patch silently exercises the real environment instead.
        self.assertEqual(settings.HMIS_REST_URL, HMIS_REST_URL)

    # --- rejections -------------------------------------------------------

    def test_empty_cookie_header_is_rejected_without_calling_clarity(self) -> None:
        with patch("hmis.services.requests.get") as get:
            payload = self._link(cookies="   ")

        self.assertEqual(payload["__typename"], "HmisLoginError")
        get.assert_not_called()

    def test_clarity_rejection_is_not_a_login(self) -> None:
        with self._with_clarity(status=401):
            payload = self._link()

        self.assertEqual(payload["__typename"], "HmisLoginError")
        self.assertNotIn("_auth_user_id", self.graphql_client.session)

    def test_non_json_body_is_not_a_login(self) -> None:
        response = Mock(status_code=200)
        response.json.side_effect = ValueError("not json")

        with patch("hmis.services.requests.get", return_value=response):
            payload = self._link()

        self.assertEqual(payload["__typename"], "HmisLoginError")

    def test_body_that_is_not_an_object_is_not_a_login(self) -> None:
        with self._with_clarity(payload=["not", "an", "object"]):
            payload = self._link()

        self.assertEqual(payload["__typename"], "HmisLoginError")

    def test_body_without_an_id_creates_nothing(self) -> None:
        with self._with_clarity(payload={"email": "new@example.com"}):
            payload = self._link()

        self.assertEqual(payload["__typename"], "HmisLoginError")
        self.assertFalse(HmisUserLink.objects.exists())

    def test_zero_id_creates_nothing(self) -> None:
        with self._with_clarity(payload={"id": 0, "email": "new@example.com"}):
            payload = self._link()

        self.assertEqual(payload["__typename"], "HmisLoginError")
        self.assertFalse(HmisUserLink.objects.exists())

    def test_a_non_string_email_is_rejected_not_a_500(self) -> None:
        with self._with_clarity(payload={"id": 95, "email": 42}):
            payload = self._link()

        self.assertEqual(payload["__typename"], "HmisLoginError")
        self.assertFalse(HmisUserLink.objects.filter(hmis_user_id=95).exists())

    def test_a_concurrent_first_login_retries_instead_of_failing(self) -> None:
        """Two people from a new agency signing in at once: the loser's first
        attempt hits the winner's unique constraint, and the retry joins it."""
        user = User.objects.create(username="raced", email="raced@example.com", is_active=True)
        link = HmisUserLink.objects.create(user=user, hmis_host=HMIS_HOST, hmis_user_id=96)

        with self._with_clarity(payload={"id": 96, "email": "raced@example.com"}):
            with patch.object(
                schema_module,
                "ensure_hmis_user",
                side_effect=[IntegrityError("duplicate key"), link],
            ) as ensure:
                payload = self._link()

        self.assertEqual(payload["__typename"], "HmisLoginSuccess")
        self.assertEqual(ensure.call_count, 2)

    def test_a_link_from_another_clarity_host_is_not_used(self) -> None:
        user = User.objects.create(username="other-host", email="other@example.com", is_active=True)
        HmisUserLink.objects.create(
            user=user,
            hmis_host="sandbox.example.com",
            hmis_user_id=98,
        )

        with self._with_clarity(payload={"id": 98, "email": "other@example.com"}):
            payload = self._link()

        self.assertEqual(payload["__typename"], "HmisLoginError")
        self.assertNotIn("_auth_user_id", self.graphql_client.session)

    def test_a_trusted_proxy_uses_the_forwarded_client_address(self) -> None:
        request = Mock(
            META={
                "REMOTE_ADDR": "10.0.0.1",
                "HTTP_X_FORWARDED_FOR": "203.0.113.7, 10.0.0.1",
            }
        )

        with patch.object(settings, "HMIS_TRUST_X_FORWARDED_FOR", True, create=True):
            self.assertEqual(_client_address(request), "203.0.113.7")

        spoofed = Mock(
            META={
                "REMOTE_ADDR": "10.0.0.1",
                "HTTP_X_FORWARDED_FOR": "198.51.100.9, 203.0.113.7, 10.0.0.1",
            }
        )
        with patch.object(settings, "HMIS_TRUST_X_FORWARDED_FOR", True, create=True):
            self.assertEqual(_client_address(spoofed), "203.0.113.7")

        # A public remote is never trusted implicitly, even with the flag off.
        public = Mock(
            META={
                "REMOTE_ADDR": "8.8.8.8",
                "HTTP_X_FORWARDED_FOR": "203.0.113.7",
            }
        )
        with patch.object(settings, "HMIS_TRUST_X_FORWARDED_FOR", False, create=True):
            self.assertEqual(_client_address(public), "8.8.8.8")

        # With the flag on the public caller's forwarded hop is trusted, but
        # only after the rightmost-hop selection above.
        with patch.object(settings, "HMIS_TRUST_X_FORWARDED_FOR", True, create=True):
            self.assertEqual(_client_address(public), "203.0.113.7")

    def test_a_malformed_hmis_url_is_configuration_error(self) -> None:
        with patch.object(settings, "HMIS_REST_URL", "https://"):
            response = self.execute_graphql(
                SESSION_LINK_MUTATION,
                variables={"cookies": COOKIE_HEADER},
            )

        self.assertTrue(response.get("errors"))
        self.assertIn("must include a host", response["errors"][0]["message"])

    def test_the_session_link_has_an_attempt_budget(self) -> None:
        # Use a real cookie so each allowed attempt reaches Clarity; a blank
        # cookie returns before requests.get and would make call-count
        # assertions vacuous.
        with self._with_clarity(status=401) as get:
            for _ in range(schema_module.HMIS_SESSION_LINK_MAX_ATTEMPTS):
                payload = self._link()
                self.assertEqual(payload["__typename"], "HmisLoginError")

            response = self.execute_graphql(
                SESSION_LINK_MUTATION,
                variables={"cookies": COOKIE_HEADER},
            )

        self.assertTrue(response.get("errors"))
        self.assertIn("Too many HMIS sign-in attempts", response["errors"][0]["message"])
        self.assertEqual(get.call_count, schema_module.HMIS_SESSION_LINK_MAX_ATTEMPTS)

    def test_a_successful_login_gives_back_one_attempt(self) -> None:
        with self._with_clarity(status=401):
            for _ in range(schema_module.HMIS_SESSION_LINK_MAX_ATTEMPTS - 1):
                self._link()

        with self._with_clarity(payload={"id": 92, "email": "clear@example.com"}):
            payload = self._link()

        self.assertEqual(payload["__typename"], "HmisLoginSuccess")

        # A success refunds exactly one attempt, not the whole budget: count
        # the failures still allowed before the endpoint refuses.
        allowed = 0
        with self._with_clarity(status=401):
            for _ in range(schema_module.HMIS_SESSION_LINK_MAX_ATTEMPTS + 1):
                response = self.execute_graphql(
                    SESSION_LINK_MUTATION,
                    variables={"cookies": COOKIE_HEADER},
                )
                if response.get("errors"):
                    break
                allowed += 1

        self.assertGreaterEqual(allowed, 1)
        self.assertLess(allowed, schema_module.HMIS_SESSION_LINK_MAX_ATTEMPTS)

    def test_agency_that_is_not_an_object_does_not_raise(self) -> None:
        with self._with_clarity(payload={"id": 91, "email": "agency@example.com", "agency": "nope"}):
            payload = self._link()

        self.assertEqual(payload["__typename"], "HmisLoginSuccess")

    # --- provisioning -----------------------------------------------------

    def test_first_login_provisions_the_user_and_the_link(self) -> None:
        with self._with_clarity(payload={"id": 91, "email": "new@example.com", "first_name": "New"}):
            payload = self._link()

        self.assertEqual(payload["__typename"], "HmisLoginSuccess")
        link = HmisUserLink.objects.select_related("user").get(hmis_user_id=91)
        self.assertEqual(link.user.email, "new@example.com")
        self.assertEqual(self.graphql_client.session["_auth_user_id"], str(link.user.pk))
        # The flag the HMIS-scoped permissions read.
        self.assertTrue(self.graphql_client.session[HMIS_SESSION_KEY_NAME])

    def test_deactivated_user_cannot_come_back_through_a_first_login(self) -> None:
        """`member_add` reactivates the users it re-adds, so this must refuse
        an inactive account before any membership work runs."""
        User.objects.create(
            username="deactivated",
            email="gone@example.com",
            is_active=False,
        )

        with self._with_clarity(payload={"id": 92, "email": "gone@example.com"}):
            payload = self._link()

        self.assertEqual(payload["__typename"], "HmisLoginError")
        self.assertFalse(HmisUserLink.objects.filter(hmis_user_id=92).exists())
        self.assertFalse(
            User.objects.get(email="gone@example.com").is_active,
            "a rejected login must not reactivate the account",
        )
        self.assertNotIn("_auth_user_id", self.graphql_client.session)

    def test_already_linked_user_is_signed_in_again(self) -> None:
        user = User.objects.create(username="linked", email="linked@example.com", is_active=True)
        HmisUserLink.objects.create(user=user, hmis_host=HMIS_HOST, hmis_user_id=93)

        with self._with_clarity(payload={"id": 93, "email": "linked@example.com"}):
            payload = self._link()

        self.assertEqual(payload["__typename"], "HmisLoginSuccess")
        self.assertEqual(payload["user"]["id"], str(user.pk))
        self.assertEqual(HmisUserLink.objects.filter(hmis_user_id=93).count(), 1)

    def test_every_authentication_rejection_reports_the_same_message(self) -> None:
        """Every way *in* has to collapse to one message.

        A distinct message on any single path is an enumeration oracle: it tells
        an anonymous caller which check they tripped. Comparing two paths cannot
        prove that, so this walks all of them.

        A Clarity outage is excluded on purpose — it is not a fact about the
        account, and telling the user their session is invalid because the
        network blipped would be wrong. The next two tests pin that exception.
        """
        not_json = Mock(status_code=200)
        not_json.json.side_effect = ValueError("not json")

        rejections = {
            "Clarity rejects the cookie": _clarity_response(status=401),
            "an HTML error page": not_json,
            "a body that is not an object": _clarity_response(payload=["a"]),
            "no id": _clarity_response(payload={}),
            "an id nobody owns": _clarity_response(payload={"id": 0}),
            "a negative id": _clarity_response(payload={"id": -1}),
            "no email to link with": _clarity_response(payload={"id": 94, "email": 42}),
        }

        messages = [self._link(cookies="   ")["message"]]

        for label, response in rejections.items():
            with self.subTest(label), patch("hmis.services.requests.get", return_value=response):
                messages.append(self._link()["message"])

        with self._with_clarity(payload={"id": 94, "email": "a@example.com"}):
            with patch("hmis.schema.ensure_hmis_user", side_effect=CannotProvisionHmisUser):
                messages.append(self._link()["message"])

        self.assertEqual(len(set(messages)), 1, messages)
        self.assertEqual(len(messages), 9)

    def test_an_unreachable_clarity_is_reported_as_such(self) -> None:
        """The one rejection that stays distinct: it is not about the account."""
        import requests

        # An instance, so the mock raises it rather than calling the class with
        # the call's kwargs (which would surface as a TypeError).
        with patch(
            "hmis.schema.requests.get",
            side_effect=requests.ConnectionError("clarity unreachable"),
        ):
            response = self.execute_graphql(SESSION_LINK_MUTATION, variables={"cookies": COOKIE_HEADER})

        errors = response.get("errors") or []
        self.assertEqual(len(errors), 1)
        self.assertIn("Could not reach HMIS", errors[0]["message"])
