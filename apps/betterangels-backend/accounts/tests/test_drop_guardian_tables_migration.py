"""Guardian teardown migration: tables dropped, bookkeeping account removed."""

from importlib import import_module
from typing import Any

import pytest
from django.apps import apps
from django.db import connection
from model_bakery import baker

from accounts.models import User

delete_anonymous_user = import_module(
    "accounts.migrations.0014_drop_legacy_guardian_tables"
).delete_guardian_anonymous_user


@pytest.mark.django_db
def test_guardian_object_permission_tables_are_dropped() -> None:
    tables = set(connection.introspection.table_names())

    assert "accounts_biggroupobjectpermission" not in tables
    assert "accounts_biguserobjectpermission" not in tables


@pytest.mark.django_db
def test_migration_deletes_only_the_guardian_anonymous_account() -> None:
    anonymous: Any = baker.make(User, username="anonymoususer")
    real: Any = baker.make(User, username="not-anonymoususer")

    delete_anonymous_user(apps, None)

    assert not User.objects.filter(pk=anonymous.pk).exists()
    assert User.objects.filter(pk=real.pk).exists()
