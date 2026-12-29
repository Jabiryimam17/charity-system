from datetime import timedelta

import pytest
from django.core.exceptions import ValidationError

from apps.proposals.models import NodeDependency, NodeStatus, Project, ProjectNode, RiskLevel
from apps.proposals.services.completion_service import try_complete_node
from apps.proposals.services.dag_service import get_ready_nodes, topological_order
from apps.users.models import User


@pytest.fixture
def planner(db):
    return User.objects.create_user(
        username='planner@example.com',
        first_name='Plan',
        last_name='Ner',
        email='planner@example.com',
        password='password123',
        address_hash='hash-planner',
    )


@pytest.fixture
def project(db, planner):
    return Project.objects.create(
        title='Water Well',
        description='Build a water well',
        planner=planner,
    )


def _make_node(project, title, status=NodeStatus.APPROVED, parent=None, order=0):
    return ProjectNode.objects.create(
        project=project,
        parent=parent,
        order=order,
        title=title,
        description=f'{title} description',
        completion_action='Execute',
        estimated_budget='100.00',
        expected_duration=timedelta(hours=1),
        risk_level=RiskLevel.MEDIUM,
        acceptance_criteria=['done'],
        required_evidence=['photo'],
        status=status,
    )


@pytest.mark.django_db
def test_node_dependency_rejects_self_dependency(project):
    node = _make_node(project, 'Survey')

    dependency = NodeDependency(node=node, depends_on=node)
    with pytest.raises(ValidationError, match='cannot depend on itself'):
        dependency.full_clean()


@pytest.mark.django_db
def test_node_dependency_rejects_cross_project_dependency(project, planner):
    other_project = Project.objects.create(title='Other', description='Other project', planner=planner)
    node = _make_node(project, 'Digging')
    other_node = _make_node(other_project, 'Concrete')

    dependency = NodeDependency(node=node, depends_on=other_node)
    with pytest.raises(ValidationError, match='same project'):
        dependency.full_clean()


@pytest.mark.django_db
def test_node_dependency_rejects_cycle(project):
    first = _make_node(project, 'First')
    second = _make_node(project, 'Second')

    NodeDependency.objects.create(node=second, depends_on=first)

    with pytest.raises(ValidationError, match='introduces a cycle'):
        NodeDependency.objects.create(node=first, depends_on=second)


@pytest.mark.django_db
def test_topological_order_returns_dependency_first(project):
    survey = _make_node(project, 'Survey', order=0)
    digging = _make_node(project, 'Digging', order=1)
    concrete = _make_node(project, 'Concrete', order=2)

    NodeDependency.objects.create(node=digging, depends_on=survey)
    NodeDependency.objects.create(node=concrete, depends_on=digging)

    ordered = topological_order(project.id)
    assert [node.id for node in ordered] == [survey.id, digging.id, concrete.id]


@pytest.mark.django_db
def test_get_ready_nodes_returns_leaf_nodes_with_completed_dependencies(project):
    root = _make_node(project, 'Root Step', status=NodeStatus.APPROVED)
    survey = _make_node(project, 'Survey', parent=root, status=NodeStatus.APPROVED, order=0)
    digging = _make_node(project, 'Digging', parent=root, status=NodeStatus.APPROVED, order=1)
    NodeDependency.objects.create(node=digging, depends_on=survey)

    ready = get_ready_nodes(project.id)
    assert [node.id for node in ready] == [survey.id]

    survey.status = NodeStatus.COMPLETED
    survey.save(update_fields=['status'])

    ready_after = get_ready_nodes(project.id)
    assert [node.id for node in ready_after] == [digging.id]
    assert root.id not in [node.id for node in ready_after]


@pytest.mark.django_db
def test_try_complete_node_bubbles_completion_to_parent(project):
    root = _make_node(project, 'Root Step', status=NodeStatus.APPROVED)
    child_step = _make_node(project, 'Child Step', status=NodeStatus.APPROVED, parent=root)
    leaf_one = _make_node(project, 'Leaf One', status=NodeStatus.COMPLETED, parent=child_step)
    leaf_two = _make_node(project, 'Leaf Two', status=NodeStatus.COMPLETED, parent=child_step)
    assert leaf_one.status == NodeStatus.COMPLETED
    assert leaf_two.status == NodeStatus.COMPLETED

    completed = try_complete_node(child_step)

    assert completed is True
    child_step.refresh_from_db()
    root.refresh_from_db()
    assert child_step.status == NodeStatus.COMPLETED
    assert root.status == NodeStatus.COMPLETED


@pytest.mark.django_db
def test_completed_node_is_immutable(project):
    node = _make_node(project, 'Completed Leaf', status=NodeStatus.COMPLETED)
    node.title = 'Updated title'

    with pytest.raises(ValidationError, match='immutable'):
        node.save()