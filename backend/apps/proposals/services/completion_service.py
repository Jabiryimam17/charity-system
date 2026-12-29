from apps.proposals.models import NodeStatus, ProjectNode


def try_complete_node(node: ProjectNode) -> bool:
    if node.status == NodeStatus.COMPLETED:
        if node.parent:
            return try_complete_node(node.parent)
        return False

    children = list(node.children.all())
    if not children:
        return False

    if all(child.status == NodeStatus.COMPLETED for child in children):
        node.status = NodeStatus.COMPLETED
        node.save(update_fields=['status'])

        if node.parent:
            try_complete_node(node.parent)
        return True

    return False