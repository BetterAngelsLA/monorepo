from django.contrib import admin

from hmis.models import HmisNoteLocation, HmisNoteServiceRequest


@admin.register(HmisNoteLocation)
class HmisNoteLocationAdmin(admin.ModelAdmin):
    list_display = ("note_hmis_id", "client_hmis_id", "location", "created_at")
    search_fields = ("note_hmis_id", "client_hmis_id")


@admin.register(HmisNoteServiceRequest)
class HmisNoteServiceRequestAdmin(admin.ModelAdmin):
    list_display = ("note_hmis_id", "service_request", "service_request_type", "created_at")
    search_fields = ("note_hmis_id",)
