"""
Phase 2 — Expert Review & Beneficiary Comments.

All guards and aggregation logic live here. Views and serializers must stay
thin (see AGENTS.md §1 — service-layer routing).
"""
import logging

from decimal import Decimal

from django.conf import settings

from apps.reputation.services.chain_service import get_process_score, get_min_max_score

logger = logging.getLogger(__name__)

# Configurable approval threshold. Override per environment via
# NODE_APPROVAL_THRESHOLD in settings (default 70).
APPROVAL_THRESHOLD = getattr(settings, "NODE_APPROVAL_THRESHOLD", 70)

# On-chain keys for expert review reputation queries.
# These must match the rows seeded in GovernanceProcess / UserRole via admin.
_EXPERT_REVIEW_PROCESS_KEY = "proposal_plan_review"
_EXPERT_REVIEW_ROLE_KEY = "verifier"


def _get_reputation(user) -> Decimal:
    """
    Fetch the expert's reputation weight from the on-chain UserRegistrar
    contract via the reputation translation layer.

    Calls ``calc_score(process, role)`` on-chain for the user's wallet address
    using the "proposal_plan_review" process and "verifier" role, then
    normalises the result into a [0, 1] ``Decimal`` weight using the
    contract's ``min_score`` / ``max_score`` bounds.

    Returns ``Decimal("0")`` when:
      - the user has no wallet address linked
      - the on-chain call fails (contract not deployed, RPC down, etc.)
      - ``min_score == max_score`` (div-by-zero guard)

    The function signature is unchanged from the original stub so that
    ``compute_node_score`` and downstream callers are unaffected.
    """
    address = getattr(user, "address_hash", None)
    if not address:
        logger.warning("User %s has no address_hash — reputation weight defaults to 0.", user.pk)
        return Decimal("0")

    try:
        raw_score = get_process_score(
            user_address=address,
            process_key=_EXPERT_REVIEW_PROCESS_KEY,
            role_key=_EXPERT_REVIEW_ROLE_KEY,
        )
        min_score, max_score = get_min_max_score()

        score_range = max_score - min_score
        if score_range <= 0:
            logger.warning("Contract min_score == max_score (%s) — cannot normalise.", min_score)
            return Decimal("0")

        normalised = (raw_score - min_score) / score_range
        return Decimal(str(normalised))

    except Exception:
        logger.exception(
            "Failed to fetch on-chain reputation for user %s — defaulting weight to 0.",
            user.pk,
        )
        return Decimal("0")


def compute_node_score(node_id: int) -> float | None:
    """
    Compute the reputation-weighted average score for a node.
    Returns None if no reviews exist.
    """
    from .models import ExpertReview

    reviews = (
        ExpertReview.objects
        .filter(node_id=node_id)
        .select_related("expert")
    )

    if not reviews.exists():
        return None

    total_weight = Decimal("0")
    weighted_sum = Decimal("0")

    for review in reviews:
        weight        = _get_reputation(review.expert)
        weighted_sum  += weight * Decimal(str(review.score))
        total_weight  += weight

    if total_weight == 0:
        return None

    return float(weighted_sum / total_weight)


def evaluate_project_approval(project_id: int) -> tuple[bool, dict]:
    """
    Evaluates whether all nodes in a project have passed the approval threshold.

    Returns:
        (all_passed: bool, results: dict)

    results shape:
        {
          <node_id>: {
            "title":  str,
            "score":  float | None,
            "passed": bool
          }
        }

    Side effects:
        - If all_passed: sets project.status = "APPROVED"
        - Otherwise:     sets project.status = "REVISION_REQUIRED"
    """
    from apps.proposals.models import ProjectNode, Project

    project = Project.objects.get(pk=project_id)
    nodes   = ProjectNode.objects.filter(project_id=project_id)
    results = {}

    for node in nodes:
        score = compute_node_score(node.id)
        passed = score is not None and score >= APPROVAL_THRESHOLD
        results[node.id] = {
            "title":  node.title,
            "score":  score,
            "passed": passed,
        }

    all_passed = all(r["passed"] for r in results.values())
    project.status = "APPROVED" if all_passed else "REVISION_REQUIRED"
    project.save(update_fields=["status"])

    return all_passed, results


def create_or_update_expert_review(expert, node_id: int, score: int, comment: str, suggestion: str = "") -> "ExpertReview":
    """
    Guards:
      - expert must have an approved ExpertProfile
      - expert must not be the planner of the node's project
      - node's project must have status EXPERT_REVIEW

    Creates or updates (in place) the review for this (expert, node) pair.
    Uses update_or_create to enforce the one-review-per-expert-per-node rule.
    """
    from .models import ExpertReview
    from apps.proposals.models import ProjectNode
    from apps.users.models import ExpertProfile

    try:
        profile = expert.expert_profile
    except ExpertProfile.DoesNotExist:
        raise PermissionError("User does not have an expert profile.")

    if not profile.approved:
        raise PermissionError("Expert profile is not approved.")

    node    = ProjectNode.objects.select_related("project").get(pk=node_id)
    project = node.project

    if project.planner == expert:
        raise PermissionError("Expert cannot review their own project.")

    if project.status != "EXPERT_REVIEW":
        raise ValueError(f"Project is not open for review (status={project.status}).")

    review, _ = ExpertReview.objects.update_or_create(
        node=node,
        expert=expert,
        defaults={
            "score":      score,
            "comment":    comment,
            "suggestion": suggestion,
        }
    )
    return review


def create_beneficiary_comment(author, node_id: int, comment: str) -> "BeneficiaryComment":
    """
    No guards beyond authentication. Any authenticated user can comment.
    Beneficiaries cannot submit expert reviews — that is enforced in
    create_or_update_expert_review by checking ExpertProfile existence.
    """
    from .models import BeneficiaryComment
    from apps.proposals.models import ProjectNode

    node = ProjectNode.objects.get(pk=node_id)
    return BeneficiaryComment.objects.create(
        node=node,
        author=author,
        comment=comment,
    )
