from collections import defaultdict

from django.db.models import Exists, OuterRef

from apps.proposals.models import NodeDependency, NodeStatus, ProjectNode


def _dependency_pairs(project_id, extra_edges=None, exclude_dependency_id=None):
    dependencies = NodeDependency.objects.filter(node__project_id=project_id)
    if exclude_dependency_id:
        dependencies = dependencies.exclude(id=exclude_dependency_id)

    pairs = list(dependencies.values_list('node_id', 'depends_on_id'))
    if extra_edges:
        pairs.extend(extra_edges)
    return pairs


def has_cycle(project_id: int, extra_edges=None, exclude_dependency_id=None) -> bool:
    node_ids = list(ProjectNode.objects.filter(project_id=project_id).values_list('id', flat=True))
    adjacency = {node_id: set() for node_id in node_ids}

    for node_id, depends_on_id in _dependency_pairs(
        project_id,
        extra_edges=extra_edges,
        exclude_dependency_id=exclude_dependency_id,
    ):
        if node_id in adjacency and depends_on_id in adjacency:
            adjacency[node_id].add(depends_on_id)

    visited = set()
    stack = set()

    def _dfs(node_id):
        visited.add(node_id)
        stack.add(node_id)

        for neighbor in adjacency[node_id]:
            if neighbor not in visited:
                if _dfs(neighbor):
                    return True
            elif neighbor in stack:
                return True

        stack.remove(node_id)
        return False

    for node_id in node_ids:
        if node_id not in visited and _dfs(node_id):
            return True
    return False


def topological_order(project_id: int) -> list[ProjectNode]:
    nodes = list(ProjectNode.objects.filter(project_id=project_id).order_by('order', 'id'))
    node_by_id = {node.id: node for node in nodes}
    order_index = {node.id: idx for idx, node in enumerate(nodes)}

    outgoing = defaultdict(set)
    indegree = {node.id: 0 for node in nodes}

    for node_id, depends_on_id in _dependency_pairs(project_id):
        if node_id not in indegree or depends_on_id not in indegree:
            continue
        if node_id not in outgoing[depends_on_id]:
            outgoing[depends_on_id].add(node_id)
            indegree[node_id] += 1

    queue = [node_id for node_id, degree in indegree.items() if degree == 0]
    queue.sort(key=order_index.get)

    ordered_ids = []
    while queue:
        node_id = queue.pop(0)
        ordered_ids.append(node_id)

        for dependent_id in sorted(outgoing[node_id], key=order_index.get):
            indegree[dependent_id] -= 1
            if indegree[dependent_id] == 0:
                queue.append(dependent_id)
        queue.sort(key=order_index.get)

    if len(ordered_ids) != len(nodes):
        raise ValueError('Dependency graph has a cycle')

    return [node_by_id[node_id] for node_id in ordered_ids]


def get_ready_nodes(project_id: int) -> list[ProjectNode]:
    children = ProjectNode.objects.filter(parent_id=OuterRef('pk'))
    candidates = (
        ProjectNode.objects.filter(
            project_id=project_id,
            status__in=[NodeStatus.APPROVED, NodeStatus.RESERVED],
        )
        .annotate(has_children=Exists(children))
        .filter(has_children=False)
        .order_by('order', 'id')
        .prefetch_related('dependencies__depends_on')
    )

    ready_nodes = []
    for node in candidates:
        dependency_statuses = [dependency.depends_on.status for dependency in node.dependencies.all()]
        if all(status == NodeStatus.COMPLETED for status in dependency_statuses):
            ready_nodes.append(node)

    return ready_nodes