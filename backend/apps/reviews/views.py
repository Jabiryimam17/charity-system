from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import ExpertReview, BeneficiaryComment
from .serializers import (
    ExpertReviewSerializer,
    ExpertReviewWriteSerializer,
    BeneficiaryCommentSerializer,
)
from .services import (
    APPROVAL_THRESHOLD,
    create_or_update_expert_review,
    create_beneficiary_comment,
    compute_node_score,
    evaluate_project_approval,
)


class ExpertReviewCreateUpdateView(APIView):
    """
    POST   /reviews/expert/          → create or update expert review
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ExpertReviewWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        try:
            review = create_or_update_expert_review(
                expert     = request.user,
                node_id    = d["node"].id,
                score      = d["score"],
                comment    = d["comment"],
                suggestion = d.get("suggestion", ""),
            )
        except (PermissionError, ValueError) as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(ExpertReviewSerializer(review).data, status=status.HTTP_200_OK)


class NodeExpertReviewsView(APIView):
    """
    GET  /reviews/nodes/<node_id>/expert/   → list all expert reviews for a node
                                              includes per-node weighted score
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, node_id):
        reviews = ExpertReview.objects.filter(node_id=node_id).select_related("expert", "node")
        score   = compute_node_score(node_id)
        return Response({
            "node_id":        node_id,
            "weighted_score": score,
            "threshold":      APPROVAL_THRESHOLD,
            "passed":         score is not None and score >= APPROVAL_THRESHOLD,
            "reviews":        ExpertReviewSerializer(reviews, many=True).data,
        })


class BeneficiaryCommentCreateView(APIView):
    """
    POST  /reviews/beneficiary/   → submit a comment on a node
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = BeneficiaryCommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        try:
            comment = create_beneficiary_comment(
                author   = request.user,
                node_id  = d["node"].id,
                comment  = d["comment"],
            )
        except Exception as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(BeneficiaryCommentSerializer(comment).data, status=status.HTTP_201_CREATED)


class NodeBeneficiaryCommentsView(APIView):
    """
    GET  /reviews/nodes/<node_id>/comments/  → list beneficiary comments for a node
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, node_id):
        comments = BeneficiaryComment.objects.filter(node_id=node_id).select_related("author")
        return Response(BeneficiaryCommentSerializer(comments, many=True).data)


class ProjectApprovalEvaluationView(APIView):
    """
    POST  /reviews/projects/<project_id>/evaluate/
    Triggers approval evaluation across all nodes.
    Staff or system use only — TODO: add IsAdminUser permission when ready.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, project_id):
        try:
            all_passed, results = evaluate_project_approval(project_id)
        except Exception as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            "project_id": project_id,
            "all_passed": all_passed,
            "results":    results,
        })
