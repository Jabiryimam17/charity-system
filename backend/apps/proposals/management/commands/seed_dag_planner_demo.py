from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from web3 import Web3

from apps.auths.enums import AuthSteps
from apps.proposals.models import (
    EvidenceRecord,
    NodeDependency,
    NodeStatus,
    Project,
    ProjectNode,
    RiskLevel,
)
from apps.users.models import User


DEMO_EMAIL = 'planner.demo@example.com'
DEMO_PASSWORD = 'PlannerDemo123!'
DEMO_PHONE_NUMBER = '+251900000001'
DEMO_ADDRESS = '0x1111111111111111111111111111111111111111'
DEMO_PROJECT_TITLE = 'Build Water Well'


NODES = [
    {
        'key': 'implementation',
        'title': 'Implementation Phase',
        'parent': None,
        'order': 0,
        'estimated_budget': '0.00',
        'status': NodeStatus.APPROVED,
        'description': 'Coordinates all implementation bundles and milestones.',
        'completion_action': 'Auto-complete when all child bundles are completed.',
        'expected_duration': timedelta(days=10),
        'risk_level': RiskLevel.MEDIUM,
        'acceptance_criteria': ['All child bundles completed'],
        'required_evidence': ['REPORT'],
    },
    {
        'key': 'survey',
        'title': 'Site Survey',
        'parent': 'implementation',
        'order': 1,
        'estimated_budget': '15000.00',
        'status': NodeStatus.COMPLETED,
        'description': 'Measure terrain and validate groundwater access points.',
        'completion_action': 'Share survey findings with field team.',
        'expected_duration': timedelta(days=2),
        'risk_level': RiskLevel.LOW,
        'acceptance_criteria': ['Survey map finalized', 'Coordinates validated'],
        'required_evidence': ['REPORT', 'PHOTO'],
    },
    {
        'key': 'digging',
        'title': 'Digging',
        'parent': 'implementation',
        'order': 2,
        'estimated_budget': '45000.00',
        'status': NodeStatus.EXECUTING,
        'description': 'Excavate the well shaft to approved depth and width.',
        'completion_action': 'Notify concrete team after required depth is reached.',
        'expected_duration': timedelta(days=5),
        'risk_level': RiskLevel.MEDIUM,
        'acceptance_criteria': ['Depth reaches 25 meters', 'Wall stability checks passed'],
        'required_evidence': ['PHOTO', 'VIDEO', 'SIGNATURE'],
    },
    {
        'key': 'concrete',
        'title': 'Concrete Work',
        'parent': 'implementation',
        'order': 3,
        'estimated_budget': '38000.00',
        'status': NodeStatus.APPROVED,
        'description': 'Cast a protective concrete ring around the shaft top.',
        'completion_action': 'Handover cured structure to pump installation team.',
        'expected_duration': timedelta(days=3),
        'risk_level': RiskLevel.HIGH,
        'acceptance_criteria': ['Ring cured for minimum 24h', 'No visible cracks after inspection'],
        'required_evidence': ['PHOTO', 'REPORT'],
    },
    {
        'key': 'pump',
        'title': 'Pump Installation',
        'parent': 'implementation',
        'order': 4,
        'estimated_budget': '62000.00',
        'status': NodeStatus.DRAFT,
        'description': 'Install pump and validate sustained flow output.',
        'completion_action': 'Report final commissioning metrics.',
        'expected_duration': timedelta(days=2),
        'risk_level': RiskLevel.MEDIUM,
        'acceptance_criteria': ['Pump installed', 'Water flow >= 50 L/min', 'Operational for 30 minutes'],
        'required_evidence': ['RECEIPT', 'PHOTO', 'VIDEO', 'SIGNATURE'],
    },
]


DEPENDENCIES = [
    ('digging', 'survey'),
    ('concrete', 'digging'),
    ('pump', 'concrete'),
]


EVIDENCE_RECORDS = [
    {
        'node': 'survey',
        'evidence_type': 'REPORT',
        'ipfs_hashes': ['QmYwAPJzv5CZsnAzt8auVTLB7n5d6W7vWn2G8p4mLKvJm1'],
    },
    {
        'node': 'digging',
        'evidence_type': 'PHOTO',
        'ipfs_hashes': ['QmNLei78zW8rR6aY7r8Y2Ct6JxYKCGM7f2Z8wD9GJ6T4h9'],
    },
]


class Command(BaseCommand):
    help = 'Create an idempotent planner login and project DAG demo data for the React planner UI.'

    @transaction.atomic
    def handle(self, *args, **options):
        planner = self._upsert_planner_user()
        project = self._upsert_project(planner)
        nodes_by_key = self._upsert_nodes(project, planner)
        self._upsert_dependencies(nodes_by_key)
        self._upsert_evidence(nodes_by_key, planner)

        self.stdout.write(self.style.SUCCESS('DAG planner demo data is ready.'))
        self.stdout.write(f'Login email: {DEMO_EMAIL}')
        self.stdout.write(f'Login password: {DEMO_PASSWORD}')
        self.stdout.write(f'Wallet address: {DEMO_ADDRESS}')
        self.stdout.write(f'Project id: {project.id}')
        self.stdout.write('Planner page: http://localhost:3000/proposals/dag-planner')

    def _upsert_planner_user(self) -> User:
        address_hash = Web3.keccak(text=DEMO_ADDRESS).hex()
        defaults = {
            'username': DEMO_EMAIL,
            'first_name': 'Demo',
            'last_name': 'Planner',
            'phone_number': DEMO_PHONE_NUMBER,
            'address_hash': address_hash,
            'auth_steps': int(AuthSteps.EMAIL | AuthSteps.WALLET),
        }
        planner, created = User.objects.get_or_create(email=DEMO_EMAIL, defaults=defaults)
        if created:
            planner.set_password(DEMO_PASSWORD)
            planner.save()
            return planner

        fields_to_update = []
        for field, value in defaults.items():
            if getattr(planner, field) != value:
                setattr(planner, field, value)
                fields_to_update.append(field)

        planner.set_password(DEMO_PASSWORD)
        fields_to_update.append('password')
        planner.save(update_fields=list(dict.fromkeys(fields_to_update)))
        return planner

    @staticmethod
    def _upsert_project(planner: User) -> Project:
        project, created = Project.objects.get_or_create(
            title=DEMO_PROJECT_TITLE,
            planner=planner,
            defaults={'description': 'Seeded persistent project for DAG planner UI demo.'},
        )
        if not created and project.description != 'Seeded persistent project for DAG planner UI demo.':
            project.description = 'Seeded persistent project for DAG planner UI demo.'
            project.save(update_fields=['description'])
        return project

    def _upsert_nodes(self, project: Project, planner: User) -> dict[str, ProjectNode]:
        nodes_by_key: dict[str, ProjectNode] = {}

        for payload in NODES:
            node = ProjectNode.objects.filter(project=project, title=payload['title']).first()
            parent = nodes_by_key.get(payload['parent']) if payload['parent'] else None

            if node is None:
                node = ProjectNode.objects.create(
                    project=project,
                    parent=parent,
                    order=payload['order'],
                    title=payload['title'],
                    description=payload['description'],
                    completion_action=payload['completion_action'],
                    estimated_budget=payload['estimated_budget'],
                    expected_duration=payload['expected_duration'],
                    risk_level=payload['risk_level'],
                    acceptance_criteria=payload['acceptance_criteria'],
                    required_evidence=payload['required_evidence'],
                    status=payload['status'],
                    executor=planner if payload['key'] == 'digging' else None,
                    verifier_a=planner if payload['key'] == 'digging' else None,
                    verifier_b=planner if payload['key'] == 'survey' else None,
                    supplier=planner if payload['key'] == 'digging' else None,
                )
            elif node.status != NodeStatus.COMPLETED:
                node.parent = parent
                node.order = payload['order']
                node.description = payload['description']
                node.completion_action = payload['completion_action']
                node.estimated_budget = payload['estimated_budget']
                node.expected_duration = payload['expected_duration']
                node.risk_level = payload['risk_level']
                node.acceptance_criteria = payload['acceptance_criteria']
                node.required_evidence = payload['required_evidence']
                node.status = payload['status']
                node.executor = planner if payload['key'] == 'digging' else None
                node.verifier_a = planner if payload['key'] == 'digging' else None
                node.verifier_b = planner if payload['key'] == 'survey' else None
                node.supplier = planner if payload['key'] == 'digging' else None
                node.save()

            nodes_by_key[payload['key']] = node

        return nodes_by_key

    @staticmethod
    def _upsert_dependencies(nodes_by_key: dict[str, ProjectNode]) -> None:
        for node_key, depends_on_key in DEPENDENCIES:
            NodeDependency.objects.get_or_create(
                node=nodes_by_key[node_key],
                depends_on=nodes_by_key[depends_on_key],
            )

    @staticmethod
    def _upsert_evidence(nodes_by_key: dict[str, ProjectNode], planner: User) -> None:
        for record in EVIDENCE_RECORDS:
            node = nodes_by_key[record['node']]
            if node.evidence.filter(evidence_type=record['evidence_type'], ipfs_hashes=record['ipfs_hashes']).exists():
                continue
            EvidenceRecord.objects.create(
                node=node,
                evidence_type=record['evidence_type'],
                ipfs_hashes=record['ipfs_hashes'],
                submitted_by=planner,
            )