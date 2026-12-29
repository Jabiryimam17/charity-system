from rest_framework import serializers

from .models import ExpertReview, BeneficiaryComment


class ExpertReviewSerializer(serializers.ModelSerializer):
    expert_name = serializers.CharField(source="expert.get_full_name", read_only=True)
    node_title  = serializers.CharField(source="node.title", read_only=True)

    class Meta:
        model  = ExpertReview
        fields = [
            "id", "node", "node_title",
            "expert", "expert_name",
            "score", "comment", "suggestion",
            "created_at", "updated_at",
        ]
        read_only_fields = ["id", "expert", "expert_name", "node_title", "created_at", "updated_at"]


class ExpertReviewWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model  = ExpertReview
        fields = ["node", "score", "comment", "suggestion"]

    def validate_score(self, value):
        if not (0 <= value <= 100):
            raise serializers.ValidationError("Score must be between 0 and 100.")
        return value


class BeneficiaryCommentSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.get_full_name", read_only=True)

    class Meta:
        model  = BeneficiaryComment
        fields = ["id", "node", "author", "author_name", "comment", "created_at"]
        read_only_fields = ["id", "author", "author_name", "created_at"]
