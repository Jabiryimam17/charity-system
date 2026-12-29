from django.db import models
from django.core.exceptions import ValidationError
from apps.auths.enums import Roles


class PromotionType(models.TextChoices):
    RANDOM = "random", "Random promotion"
    MOMENTUM = "momentum", "Momentum promotion"


class RiskLevel(models.TextChoices):
    LOW = 'LOW', 'Low'
    MEDIUM = 'MEDIUM', 'Medium'
    HIGH = 'HIGH', 'High'


class NodeStatus(models.TextChoices):
    DRAFT = 'DRAFT', 'Draft'
    APPROVED = 'APPROVED', 'Approved'
    RESERVED = 'RESERVED', 'Reserved'
    EXECUTING = 'EXECUTING', 'Executing'
    COMPLETED = 'COMPLETED', 'Completed'
    MANUAL_REVIEW = 'MANUAL_REVIEW', 'Manual review'


class ProjectStatus(models.TextChoices):
    """Lifecycle of a planned project under expert review (Phase 2 of the protocol)."""
    DRAFT = 'DRAFT', 'Draft'
    EXPERT_REVIEW = 'EXPERT_REVIEW', 'Expert review'
    APPROVED = 'APPROVED', 'Approved'
    REVISION_REQUIRED = 'REVISION_REQUIRED', 'Revision required'


class Proposal(models.Model):
    title = models.CharField(max_length=255)
    description = models.TextField()
    region_level = models.CharField(max_length=255)
    region_name = models.CharField(max_length=255)
    budget_estimate = models.IntegerField()
    beneficiaries_estimate = models.TextField()
    questions_criteria = models.JSONField()
    proposal_file = models.FileField(upload_to='proposals/')
    proposer = models.ForeignKey(
        'users.User',
        on_delete=models.CASCADE,
        related_name='proposals'
    )
    proposed_at = models.DateTimeField(auto_now_add=True)
    proposal_level = models.CharField(max_length=10, default='L1')
    proposal_score = models.DecimalField(max_digits=10, decimal_places=4, default=0)
    proposal_status = models.CharField(max_length=50, default='pending')
    daily_score_delta = models.DecimalField(max_digits=10, decimal_places=4, default=0)

class ProposalReview(models.Model):
    proposal = models.ForeignKey(
        Proposal,
        on_delete=models.CASCADE,
        related_name='reviews'
    )
    reviewer = models.ForeignKey(
        'users.User',
        on_delete=models.CASCADE,
        related_name='reviewed_proposals'
    )
    reviewer_role = models.PositiveSmallIntegerField(choices=[(role.value, role.name) for role in Roles])
    review_justification = models.TextField()
    raw_score = models.DecimalField(max_digits=5, decimal_places=2)
    reputation_at_time = models.DecimalField(max_digits=5, decimal_places=2)
    outcome = models.CharField(max_length=20)
    reviewed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['proposal', 'reviewer'],
                name='unique_proposal_reviewer'
            )
        ]


class ProposalRoleScoreset(models.Model):
    proposal = models.ForeignKey(
        Proposal,
        on_delete=models.CASCADE,
        related_name='role_scores'
    )
    proposal_role = models.PositiveSmallIntegerField(choices=[(role.value, role.name) for role in Roles])

    weighted_score_sum = models.DecimalField(max_digits=10, decimal_places=4, default=0)
    reputation_sum = models.DecimalField(max_digits=10, decimal_places=4, default=0)
    avg_weighted_score = models.DecimalField(max_digits=5, decimal_places=4, default=0)
    review_count = models.IntegerField(default=0)
    last_updated = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['proposal', 'proposal_role'],
                name='unique_proposal_role_score'
            )
        ]


class ProposalComment(models.Model):
    proposal = models.ForeignKey(
        Proposal,
        on_delete=models.CASCADE,
        related_name='comments'
    )
    user = models.ForeignKey(
        'users.User',
        on_delete=models.CASCADE,
        related_name='proposal_comments'
    )
    comment = models.TextField()
    likes = models.IntegerField(default=0)
    dislikes = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)


class TemporaryPromotion(models.Model):
    proposal = models.ForeignKey(
        Proposal,
        on_delete=models.CASCADE,
        related_name='promotions'
    )
    promotion_type = models.CharField(max_length=20, choices=PromotionType.choices)  # 'random' or 'momentum'
    promoted_from_level = models.CharField(max_length=10)
    promoted_to_level = models.CharField(max_length=10)
    promoted_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    trigger_reason = models.TextField()

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['proposal', 'promotion_type'],
                name='unique_active_promotion_type'
            )
        ]


class PromotionHistory(models.Model):
    proposal = models.ForeignKey(
        Proposal,
        on_delete=models.CASCADE,
        related_name='promotion_history'
    )
    promotion_type = models.CharField(max_length=20, choices=PromotionType.choices)
    promoted_from_level = models.CharField(max_length=10)
    promoted_to_level = models.CharField(max_length=10)
    started_at = models.DateTimeField()
    expired_at = models.DateTimeField()
    trigger_reason = models.TextField()


class Project(models.Model):
    proposal = models.OneToOneField(
        Proposal,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='project',
    )
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=30, choices=ProjectStatus.choices, default=ProjectStatus.DRAFT)
    planner = models.ForeignKey(
        'users.User',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='planned_projects',
    )
    created_at = models.DateTimeField(auto_now_add=True)


class ProjectNode(models.Model):
    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name='nodes',
    )
    parent = models.ForeignKey(
        'self',
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name='children',
    )
    order = models.PositiveIntegerField(default=0)

    title = models.CharField(max_length=255)
    description = models.TextField()
    completion_action = models.TextField(blank=True)
    estimated_budget = models.DecimalField(max_digits=12, decimal_places=2)
    expected_duration = models.DurationField()
    risk_level = models.CharField(max_length=10, choices=RiskLevel.choices)
    acceptance_criteria = models.JSONField(default=list)
    required_evidence = models.JSONField(default=list)

    status = models.CharField(max_length=30, choices=NodeStatus.choices, default=NodeStatus.DRAFT)

    executor = models.ForeignKey(
        'users.User',
        null=True,
        blank=True,
        related_name='executing_nodes',
        on_delete=models.SET_NULL,
    )
    verifier_a = models.ForeignKey(
        'users.User',
        null=True,
        blank=True,
        related_name='verifying_a_nodes',
        on_delete=models.SET_NULL,
    )
    verifier_b = models.ForeignKey(
        'users.User',
        null=True,
        blank=True,
        related_name='verifying_b_nodes',
        on_delete=models.SET_NULL,
    )
    supplier = models.ForeignKey(
        'users.User',
        null=True,
        blank=True,
        related_name='supplying_nodes',
        on_delete=models.SET_NULL,
    )

    evidence_records = models.ManyToManyField('EvidenceRecord', blank=True)

    class Meta:
        ordering = ['order', 'id']

    def save(self, *args, **kwargs):
        if self.pk:
            current_status = ProjectNode.objects.filter(pk=self.pk).values_list('status', flat=True).first()
            if current_status == NodeStatus.COMPLETED:
                raise ValidationError('Completed nodes are immutable')
        return super().save(*args, **kwargs)

    @property
    def is_leaf(self):
        return not self.children.exists()


class EvidenceRecord(models.Model):
    node = models.ForeignKey(
        ProjectNode,
        on_delete=models.CASCADE,
        related_name='evidence',
    )
    ipfs_hashes = models.JSONField(default=list)
    evidence_type = models.CharField(max_length=50)
    submitted_by = models.ForeignKey(
        'users.User',
        on_delete=models.SET_NULL,
        null=True,
        related_name='submitted_evidence_records',
    )
    submitted_at = models.DateTimeField(auto_now_add=True)
    supplier = models.ForeignKey(
        'users.User',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='supplier_evidence_records',
    )


class NodeDependency(models.Model):
    node = models.ForeignKey(
        ProjectNode,
        related_name='dependencies',
        on_delete=models.CASCADE,
    )
    depends_on = models.ForeignKey(
        ProjectNode,
        related_name='dependents',
        on_delete=models.CASCADE,
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['node', 'depends_on'], name='unique_node_dependency'),
            models.CheckConstraint(condition=~models.Q(node=models.F('depends_on')), name='node_dependency_not_self'),
        ]

    def clean(self):
        errors = {}
        if self.node_id and self.depends_on_id and self.node_id == self.depends_on_id:
            errors['depends_on'] = 'A node cannot depend on itself.'

        if self.node_id and self.depends_on_id and self.node.project_id != self.depends_on.project_id:
            errors['depends_on'] = 'Dependencies must be within the same project.'

        if errors:
            raise ValidationError(errors)

        if self.node_id and self.depends_on_id:
            from apps.proposals.services.dag_service import has_cycle

            if has_cycle(
                self.node.project_id,
                extra_edges=[(self.node_id, self.depends_on_id)],
                exclude_dependency_id=self.pk,
            ):
                raise ValidationError({'depends_on': 'Dependency introduces a cycle.'})

    def save(self, *args, **kwargs):
        self.full_clean()
        return super().save(*args, **kwargs)
