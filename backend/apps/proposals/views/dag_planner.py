from datetime import timedelta

from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.proposals.models import NodeDependency, Project


def _format_duration(duration: timedelta | None) -> str:
    if duration is None:
        return ''

    seconds = int(duration.total_seconds())
    if seconds <= 0:
        return '0 hours'
    if seconds % 86400 == 0:
        days = seconds // 86400
        return f'{days} day' if days == 1 else f'{days} days'
    if seconds % 3600 == 0:
        hours = seconds // 3600
        return f'{hours} hour' if hours == 1 else f'{hours} hours'

    minutes = max(1, seconds // 60)
    return f'{minutes} minute' if minutes == 1 else f'{minutes} minutes'


class ProposalDagPlannerDataView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        project_id = request.query_params.get('project_id')
        if project_id:
            project = get_object_or_404(Project, id=project_id, planner=request.user)
        else:
            project = Project.objects.filter(planner=request.user).order_by('-id').first()
            if project is None:
                return Response({'project_title': '', 'project_id': None, 'nodes': [], 'edges': []})

        nodes = list(
            project.nodes.select_related('executor', 'verifier_a', 'verifier_b', 'supplier').prefetch_related(
                'children',
                'dependencies__depends_on',
                'evidence__submitted_by',
            )
        )

        dependencies = list(NodeDependency.objects.filter(node__project=project).select_related('node', 'depends_on'))
        dependencies_by_node_id: dict[int, list[str]] = {}
        for dependency in dependencies:
            dependencies_by_node_id.setdefault(dependency.node_id, []).append(str(dependency.depends_on_id))

        payload_nodes = []
        for node in nodes:
            audit_payload = None
            if node.status == 'COMPLETED':
                audit_payload = {'probability': 10, 'status': 'NOT_SELECTED'}

            payload_nodes.append(
                {
                    'id': str(node.id),
                    'title': node.title,
                    'budget': float(node.estimated_budget),
                    'status': node.status,
                    'is_leaf': node.is_leaf,
                    'description': node.description,
                    'completion_action': node.completion_action,
                    'expected_duration': _format_duration(node.expected_duration),
                    'risk_level': node.risk_level,
                    'acceptance_criteria': node.acceptance_criteria,
                    'required_evidence': node.required_evidence,
                    'dependencies': dependencies_by_node_id.get(node.id, []),
                    'last_edited': project.created_at.isoformat(),
                    'executor': {'name': node.executor.get_full_name()} if node.executor else None,
                    'verifier_a': {'name': node.verifier_a.get_full_name()} if node.verifier_a else None,
                    'verifier_b': {'name': node.verifier_b.get_full_name()} if node.verifier_b else None,
                    'supplier': {'name': node.supplier.get_full_name(), 'rating': 4.4} if node.supplier else None,
                    'evidence_records': [
                        {
                            'type': evidence.evidence_type,
                            'submitted_by': evidence.submitted_by.get_full_name() if evidence.submitted_by else 'Unknown',
                            'submitted_at': evidence.submitted_at.isoformat(),
                            'ipfs_hash': (evidence.ipfs_hashes[0] if evidence.ipfs_hashes else ''),
                        }
                        for evidence in node.evidence.all()
                    ],
                    'audit': audit_payload,
                }
            )

        edges = [{'source': str(dependency.depends_on_id), 'target': str(dependency.node_id)} for dependency in dependencies]

        return Response(
            {
                'project_id': project.id,
                'project_title': project.title,
                'nodes': payload_nodes,
                'edges': edges,
            }
        )