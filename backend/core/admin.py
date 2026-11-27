from django.contrib import admin

from .models import AuditLog, Collecte, Contribution, Membership, Notification, Payout, Report, User, Validation, Vendor


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ("full_name", "phone", "email", "is_staff")
    search_fields = ("full_name", "phone", "email")


class VendorInline(admin.TabularInline):
    model = Vendor
    extra = 0


class MembershipInline(admin.TabularInline):
    model = Membership
    extra = 0


@admin.register(Collecte)
class CollecteAdmin(admin.ModelAdmin):
    list_display = ("title", "event_type", "goal", "status", "organizer", "deadline")
    list_filter = ("status", "mode")
    inlines = [VendorInline, MembershipInline]


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ("created_at", "action", "label", "actor", "collecte")

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


for m in (Contribution, Payout, Validation, Notification, Report):
    admin.site.register(m)
