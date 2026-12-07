from django.contrib import admin

from hmis.models import HmisNoteLocation, HmisNoteServiceRequest, HmisUserLink


@admin.register(HmisNoteLocation)
class HmisNoteLocationAdmin(admin.ModelAdmin):
    list_display = ("note_hmis_id", "client_hmis_id", "location", "created_at")
    search_fields = ("note_hmis_id", "client_hmis_id")


@admin.register(HmisUserLink)
class HmisUserLinkAdmin(admin.ModelAdmin):
    list_display = ("user", "hmis_host", "hmis_user_id", "verified_at")
    list_select_related = ("user",)
    search_fields = ("user__email", "hmis_user_id", "hmis_host")
    raw_id_fields = ("user",)


@admin.register(HmisNoteServiceRequest)
class HmisNoteServiceRequestAdmin(admin.ModelAdmin):
    list_display = ("note_hmis_id", "service_request", "service_request_type", "created_at")
    # `service_request` and `service_request_type` both read through the FK;
    # without this a page costs one query per row.
    list_select_related = ("service_request",)
    search_fields = ("note_hmis_id",)
