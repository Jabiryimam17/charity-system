from django.core.management import call_command

import pytest

from apps.proposals.management.commands.seed_dag_planner_demo import (
    DEMO_EMAIL,
    DEMO_PASSWORD,
    DEMO_PROJECT_TITLE,
)
from apps.proposals.models import NodeDependency, Project
from apps.users.models import User


@pytest.mark.django_db
def test_seed_dag_planner_demo_command_is_idempotent():
    call_command('seed_dag_planner_demo')

    planner = User.objects.get(email=DEMO_EMAIL)
    assert planner.check_password(DEMO_PASSWORD)

    project = Project.objects.get(title=DEMO_PROJECT_TITLE, planner=planner)
    assert project.nodes.count() == 5
    assert NodeDependency.objects.filter(node__project=project).count() == 3

    call_command('seed_dag_planner_demo')

    assert Project.objects.filter(title=DEMO_PROJECT_TITLE, planner=planner).count() == 1
    project.refresh_from_db()
    assert project.nodes.count() == 5
    assert NodeDependency.objects.filter(node__project=project).count() == 3


@pytest.mark.django_db
def test_dag_planner_data_endpoint_returns_seeded_project(api_client):
    call_command('seed_dag_planner_demo')
    planner = User.objects.get(email=DEMO_EMAIL)
    api_client.force_authenticate(user=planner)

    response = api_client.get('/api/proposals/dag-planner/')

    assert response.status_code == 200
    assert response.data['project_title'] == DEMO_PROJECT_TITLE
    assert len(response.data['nodes']) == 5
    assert len(response.data['edges']) == 3
