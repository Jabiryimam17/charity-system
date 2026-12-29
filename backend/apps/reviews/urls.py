from django.urls import path

from .views import (
    ExpertReviewCreateUpdateView,
    NodeExpertReviewsView,
    BeneficiaryCommentCreateView,
    NodeBeneficiaryCommentsView,
    ProjectApprovalEvaluationView,
)

urlpatterns = [
    path("expert/",                              ExpertReviewCreateUpdateView.as_view()),
    path("nodes/<int:node_id>/expert/",          NodeExpertReviewsView.as_view()),
    path("beneficiary/",                         BeneficiaryCommentCreateView.as_view()),
    path("nodes/<int:node_id>/comments/",        NodeBeneficiaryCommentsView.as_view()),
    path("projects/<int:project_id>/evaluate/",  ProjectApprovalEvaluationView.as_view()),
]
