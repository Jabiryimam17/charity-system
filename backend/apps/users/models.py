from django.conf import settings
from django.db import models
from django.contrib.auth.models import AbstractUser



class User(AbstractUser):
    id = models.BigAutoField(primary_key=True)
    first_name = models.CharField(max_length=255)
    last_name = models.CharField(max_length=255)
    address_hash = models.CharField(max_length=64, unique=True)
    email = models.CharField(max_length=255, unique=True)
    phone_number = models.CharField(max_length=255, unique=True, null=True)
    identity_steps=models.IntegerField(default=0)
    auth_steps=models.IntegerField(default=0)
    email_code = models.CharField(max_length=6, default=None, null=True)
    email_code_expiry = models.DateTimeField(null=True)
    totp_secret = models.CharField(max_length=255, default=None, null=True)
    def get_full_name(self):
        return f"{self.first_name} {self.last_name}"
    def get_username(self):
        return self.email





class Config(models.Model):
    last_block = models.BigIntegerField()


class ExpertProfile(models.Model):
    """
    Optional profile marking a user as an approved domain expert.
    Required to submit ExpertReviews (Phase 2: Expert Review).
    `approved` must be set True by an admin before the user can review.
    """
    user        = models.OneToOneField(
                      settings.AUTH_USER_MODEL,
                      on_delete=models.CASCADE,
                      related_name="expert_profile"
                  )
    domain      = models.CharField(max_length=100)   # e.g. "Civil Engineering"
    bio         = models.TextField(blank=True)
    approved    = models.BooleanField(default=False)
    approved_by = models.ForeignKey(
                      settings.AUTH_USER_MODEL,
                      null=True, blank=True,
                      on_delete=models.SET_NULL,
                      related_name="approved_experts"
                  )
    approved_at = models.DateTimeField(null=True, blank=True)
    created_at  = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"ExpertProfile({self.user_id}, {self.domain}, approved={self.approved})"
