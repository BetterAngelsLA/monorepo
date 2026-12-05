from django.contrib import admin

from hmis.models import HmisClientProfile, HmisNoteLocation, HmisNoteServiceRequest


@admin.register(HmisClientProfile)
class HmisClientProfileAdmin(admin.ModelAdmin):
    list_display = ("hmis_id", "first_name", "last_name", "email")
    search_fields = ("hmis_id", "email", "last_name")


@admin.register(HmisNoteLocation)
class HmisNoteLocationAdmin(admin.ModelAdmin):
    list_display = ("note_hmis_id", "client_hmis_id", "location", "created_at")
    search_fields = ("note_hmis_id", "client_hmis_id")


@admin.register(HmisNoteServiceRequest)
class HmisNoteServiceRequestAdmin(admin.ModelAdmin):
    list_display = ("note_hmis_id", "service_request", "service_request_type", "created_at")
    # `service_request` and `service_request_type` both read through the FK;
    # without this a page costs one query per row.
    list_select_related = ("service_request",)
    search_fields = ("note_hmis_id",)
