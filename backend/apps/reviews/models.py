from django.conf import settings
from django.core.validators import MinValueValidator, MaxValueValidator
from django.db import models


class ExpertReview(models.Model):
    """
    One review per expert per node. Updated in place when the expert revises.
    Score is 0–100 and is weighted by the expert's on-chain reputation when
    computing the node aggregate (see services.compute_node_score).
    """
    node    = models.ForeignKey(
                  "proposals.ProjectNode",
                  on_delete=models.CASCADE,
                  related_name="expert_reviews"
              )
    expert  = models.ForeignKey(
                  settings.AUTH_USER_MODEL,
                  on_delete=models.CASCADE,
                  related_name="expert_reviews"
              )
    score      = models.PositiveSmallIntegerField(
                     validators=[MinValueValidator(0), MaxValueValidator(100)]
                 )
    comment    = models.TextField()
    suggestion = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("node", "expert")

    def __str__(self):
        return f"ExpertReview(node={self.node_id}, expert={self.expert_id}, score={self.score})"


class BeneficiaryComment(models.Model):
    """
    Purely informational. No score. Does not affect node approval.
    Multiple comments per beneficiary per node are allowed (no unique_together).
    """
    node    = models.ForeignKey(
                  "proposals.ProjectNode",
                  on_delete=models.CASCADE,
                  related_name="beneficiary_comments"
              )
    author  = models.ForeignKey(
                  settings.AUTH_USER_MODEL,
                  on_delete=models.CASCADE,
                  related_name="beneficiary_comments"
              )
    comment    = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"BeneficiaryComment(node={self.node_id}, author={self.author_id})"
