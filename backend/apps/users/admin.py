from django.contrib import admin

from apps.users.models import User, Config, ExpertProfile


@admin.register(ExpertProfile)
class ExpertProfileAdmin(admin.ModelAdmin):
    """Human-in-the-loop approval queue for expert accounts.

    An ExpertProfile can only submit ExpertReviews once `approved` is set
    True here in the admin (see apps/reviews/services.create_or_update_expert_review).
    """
    list_display = ("user", "domain", "approved", "approved_by", "approved_at", "created_at")
    list_filter = ("approved",)
    search_fields = ("user__email", "user__first_name", "user__last_name", "domain")
    readonly_fields = ("created_at",)
