'use client';

import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Inter } from 'next/font/google';
import { type MouseEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReviewsPanel from '@/components/reviews/ReviewsPanel';

const inter = Inter({ subsets: ['latin'] });

type NodeStatus = 'DRAFT' | 'APPROVED' | 'RESERVED' | 'EXECUTING' | 'COMPLETED' | 'MANUAL_REVIEW';
type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';
type EvidenceType = 'RECEIPT' | 'PHOTO' | 'VIDEO' | 'REPORT' | 'SIGNATURE';
type AuditStatus = 'NOT_SELECTED' | 'ASSIGNED' | 'APPROVED' | 'FLAGGED';

type Assignment = { name: string } | null;
type Supplier = { name: string; rating: number } | null;

type EvidenceRecord = {
  type: string;
  submitted_by: string;
  submitted_at: string;
  ipfs_hash: string;
};

type Audit = {
  probability: number;
  status: AuditStatus;
} | null;

export type DagPlannerNode = {
  id: string;
  title: string;
  budget: number;
  status: NodeStatus;
  is_leaf: boolean;
  description: string;
  completion_action: string;
  expected_duration: string;
  risk_level: RiskLevel;
  acceptance_criteria: string[];
  required_evidence: EvidenceType[];
  dependencies: string[];
  last_edited: string;
  executor: Assignment;
  verifier_a: Assignment;
  verifier_b: Assignment;
  supplier: Supplier;
  evidence_records: EvidenceRecord[];
  audit: Audit;
};

export type DagPlannerEdge = {
  source: string;
  target: string;
};

export type DagPlannerData = {
  nodes: DagPlannerNode[];
  edges: DagPlannerEdge[];
};

type DagPlannerProps = {
  projectTitle: string;
  initialData: DagPlannerData;
  onNodeSave?: (nodeId: string, fields: Partial<DagPlannerNode>) => void;
  onEdgeCreate?: (sourceId: string, targetId: string) => void;
  onNodeAdd?: (parentId: string | null) => void;
  allowFallbackData?: boolean;
};

type PlannerNodeData = DagPlannerNode & {
  isDependencySource: boolean;
  highlighted?: boolean;
};

const STATUS_COLORS: Record<NodeStatus, { bg: string; text: string }> = {
  DRAFT: { bg: '#6b7280', text: '#f9fafb' },
  APPROVED: { bg: '#2563eb', text: '#eff6ff' },
  RESERVED: { bg: '#ca8a04', text: '#fefce8' },
  EXECUTING: { bg: '#ea580c', text: '#fff7ed' },
  COMPLETED: { bg: '#16a34a', text: '#f0fdf4' },
  MANUAL_REVIEW: { bg: '#dc2626', text: '#fef2f2' },
};

const RISK_COLORS: Record<RiskLevel, { bg: string; text: string }> = {
  LOW: { bg: '#166534', text: '#dcfce7' },
  MEDIUM: { bg: '#ca8a04', text: '#fef9c3' },
  HIGH: { bg: '#b91c1c', text: '#fee2e2' },
};

const EVIDENCE_TYPES: EvidenceType[] = ['RECEIPT', 'PHOTO', 'VIDEO', 'REPORT', 'SIGNATURE'];

const DEFAULT_SECTIONS = {
  details: true,
  planning: false,
  criteria: false,
  assignments: false,
  evidence: false,
  audit: false,
};

const FALLBACK_DATA: DagPlannerData = {
  nodes: [
    {
      id: 'survey',
      title: 'Site Survey',
      budget: 15000,
      status: 'COMPLETED',
      is_leaf: true,
      description: 'Measure terrain and validate groundwater access points.',
      completion_action: 'Share report with implementation team.',
      expected_duration: '2 days',
      risk_level: 'LOW',
      acceptance_criteria: ['Survey map finalized', 'Coordinates validated with local committee'],
      required_evidence: ['REPORT', 'PHOTO'],
      dependencies: [],
      last_edited: new Date().toISOString(),
      executor: { name: 'Abel T.' },
      verifier_a: { name: 'Marta K.' },
      verifier_b: { name: 'Ruth L.' },
      supplier: { name: 'Geo Tools Hub', rating: 4.7 },
      evidence_records: [
        {
          type: 'REPORT',
          submitted_by: 'Marta K.',
          submitted_at: new Date().toISOString(),
          ipfs_hash: 'QmYwAPJzv5CZsnAzt8auVTLB7n5d6W7vWn2G8p4mLKvJm1',
        },
      ],
      audit: { probability: 12, status: 'NOT_SELECTED' },
    },
    {
      id: 'digging',
      title: 'Digging',
      budget: 45000,
      status: 'EXECUTING',
      is_leaf: true,
      description: 'Excavate well shaft according to approved depth and diameter.',
      completion_action: 'Notify concrete team after depth threshold is reached.',
      expected_duration: '5 days',
      risk_level: 'MEDIUM',
      acceptance_criteria: ['Depth reaches 25 meters', 'Wall stability checks passed'],
      required_evidence: ['PHOTO', 'VIDEO', 'SIGNATURE'],
      dependencies: ['survey'],
      last_edited: new Date().toISOString(),
      executor: { name: 'Daniel M.' },
      verifier_a: { name: 'Marta K.' },
      verifier_b: { name: 'Ruth L.' },
      supplier: { name: 'Alem Machinery', rating: 4.4 },
      evidence_records: [
        {
          type: 'PHOTO',
          submitted_by: 'Daniel M.',
          submitted_at: new Date().toISOString(),
          ipfs_hash: 'QmNLei78zW8rR6aY7r8Y2Ct6JxYKCGM7f2Z8wD9GJ6T4h9',
        },
      ],
      audit: null,
    },
    {
      id: 'concrete',
      title: 'Concrete Work',
      budget: 38000,
      status: 'APPROVED',
      is_leaf: true,
      description: 'Cast protective concrete ring and secure upper shaft.',
      completion_action: 'Handover cured structure to pump team.',
      expected_duration: '3 days',
      risk_level: 'HIGH',
      acceptance_criteria: ['Ring cured for minimum 24h', 'No visible crack after inspection'],
      required_evidence: ['PHOTO', 'REPORT'],
      dependencies: ['digging'],
      last_edited: new Date().toISOString(),
      executor: null,
      verifier_a: null,
      verifier_b: null,
      supplier: null,
      evidence_records: [],
      audit: null,
    },
    {
      id: 'pump',
      title: 'Pump Installation',
      budget: 62000,
      status: 'DRAFT',
      is_leaf: true,
      description: 'Install pump and test continuous flow output.',
      completion_action: 'Report final commissioning metrics.',
      expected_duration: '2 days',
      risk_level: 'MEDIUM',
      acceptance_criteria: ['Pump installed', 'Water flow >= 50 L/min', 'Operational for 30 minutes'],
      required_evidence: ['RECEIPT', 'PHOTO', 'VIDEO', 'SIGNATURE'],
      dependencies: ['concrete'],
      last_edited: new Date().toISOString(),
      executor: null,
      verifier_a: null,
      verifier_b: null,
      supplier: null,
      evidence_records: [],
      audit: null,
    },
    {
      id: 'implementation',
      title: 'Implementation Phase',
      budget: 0,
      status: 'APPROVED',
      is_leaf: false,
      description: 'Coordinates operational child bundles for field execution.',
      completion_action: 'Auto-complete when all child bundles complete.',
      expected_duration: '10 days',
      risk_level: 'MEDIUM',
      acceptance_criteria: ['All child bundles completed'],
      required_evidence: ['REPORT'],
      dependencies: [],
      last_edited: new Date().toISOString(),
      executor: null,
      verifier_a: null,
      verifier_b: null,
      supplier: null,
      evidence_records: [],
      audit: null,
    },
  ],
  edges: [],
};

function formatBudget(budget: number): string {
  return `ETB ${Number(budget || 0).toLocaleString()}`;
}

function formatDate(value: string): string {
  if (!value) {
    return '-';
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString();
}

function truncateHash(hash: string): string {
  if (!hash) {
    return '-';
  }
  if (hash.length <= 16) {
    return hash;
  }
  return `${hash.slice(0, 8)}...${hash.slice(-8)}`;
}

function normalizeNode(raw: DagPlannerNode): DagPlannerNode {
  return {
    ...raw,
    id: String(raw.id),
    budget: Number(raw.budget || 0),
    dependencies: Array.isArray(raw.dependencies) ? raw.dependencies.map((dep) => String(dep)) : [],
    acceptance_criteria: Array.isArray(raw.acceptance_criteria) ? raw.acceptance_criteria : [],
    required_evidence: Array.isArray(raw.required_evidence)
      ? raw.required_evidence.filter((item): item is EvidenceType => EVIDENCE_TYPES.includes(item))
      : [],
    evidence_records: Array.isArray(raw.evidence_records) ? raw.evidence_records : [],
    last_edited: raw.last_edited || new Date().toISOString(),
  };
}

function toFlowNodes(rawNodes: DagPlannerNode[]): Node<PlannerNodeData>[] {
  return rawNodes.map((raw, index) => {
    const node = normalizeNode(raw);
    return {
      id: node.id,
      type: 'projectNode',
      position: {
        x: 100 + (index % 3) * 300,
        y: 80 + Math.floor(index / 3) * 220,
      },
      data: {
        ...node,
        isDependencySource: false,
      },
    };
  });
}

function buildEdges(rawNodes: DagPlannerNode[]): Edge[] {
  const dedupe = new Set<string>();
  const edges: Edge[] = [];

  for (const node of rawNodes) {
    const target = String(node.id);
    for (const dependencyId of node.dependencies || []) {
      const source = String(dependencyId);
      const id = `${source}->${target}`;
      if (dedupe.has(id)) {
        continue;
      }
      dedupe.add(id);
      edges.push({
        id,
        source,
        target,
        type: 'smoothstep',
        markerEnd: {
          type: MarkerType.ArrowClosed,
        },
      });
    }
  }

  return edges;
}

function toPanelNode(data: PlannerNodeData): DagPlannerNode {
  const { isDependencySource, ...node } = data;
  void isDependencySource;
  return node;
}

function NodeCard({ data, selected }: NodeProps<Node<PlannerNodeData>>) {
  const statusColors = STATUS_COLORS[data.status] || STATUS_COLORS.DRAFT;
  const isLeaf = data.is_leaf;

  return (
    <div
      className={`relative ${isLeaf ? 'w-[220px]' : 'w-[240px]'} overflow-hidden rounded-xl border-2 ${
        isLeaf ? 'border-solid' : 'border-dashed'
      } border-slate-300 bg-white shadow-sm ${data.highlighted ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-100' : ''}`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-500"
      />
      <div
        className="px-3 py-2 text-xs font-semibold tracking-wide"
        style={{
          backgroundColor: statusColors.bg,
          color: statusColors.text,
        }}
      >
        {data.status}
      </div>
      <div
        className={`space-y-1 px-3 py-3 ${
          data.isDependencySource ? 'ring-2 ring-indigo-300 ring-inset' : ''
        } ${selected ? 'ring-2 ring-blue-500 ring-inset' : ''}`}
      >
        <div className="text-[14px] font-bold text-slate-900">{data.title}</div>
        <div className="text-xs text-slate-500">{formatBudget(data.budget)}</div>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-500"
      />
    </div>
  );
}

type CollapsibleProps = {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
};

function CollapsibleSection({ title, open, onToggle, children }: CollapsibleProps) {
  return (
    <section className="rounded-lg border border-slate-700 bg-slate-900/30">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-slate-100"
      >
        <span>{title}</span>
        <span className="text-slate-300">{open ? '▾' : '▸'}</span>
      </button>
      {open ? <div className="space-y-4 border-t border-slate-700 px-4 py-4">{children}</div> : null}
    </section>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400">{children}</label>;
}

function TextInput({
  value,
  onChange,
  placeholder,
  type = 'text',
}: {
  value: string | number;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: 'text' | 'number';
}) {
  return (
    <input
      type={type}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      className="w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-blue-400"
    />
  );
}

function TextArea({
  value,
  onChange,
  placeholder,
  rows = 3,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <textarea
      rows={rows}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      className="w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-blue-400"
    />
  );
}

function AssignmentItem({ title, name, trailing }: { title: string; name?: string; trailing?: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-900/40 px-3 py-2">
      <div className="flex items-center gap-2">
        <div className="h-8 w-8 rounded-full bg-slate-600" />
        <div>
          <div className="text-xs uppercase tracking-wide text-slate-400">{title}</div>
          <div className="text-sm text-slate-100">{name || 'Not assigned'}</div>
        </div>
      </div>
      {trailing ? <div className="text-xs text-slate-200">{trailing}</div> : null}
    </div>
  );
}

export default function DagPlanner({
  projectTitle,
  initialData,
  onNodeSave,
  onEdgeCreate,
  onNodeAdd,
  allowFallbackData = true,
}: DagPlannerProps) {
  const effectiveData = useMemo(() => {
    if (allowFallbackData && !initialData?.nodes?.length) {
      return FALLBACK_DATA;
    }
    return initialData;
  }, [allowFallbackData, initialData]);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<PlannerNodeData>>(toFlowNodes(effectiveData.nodes));
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(buildEdges(effectiveData.nodes));
  const [panelNode, setPanelNode] = useState<DagPlannerNode | null>(null);
  const [isCreatingNode, setIsCreatingNode] = useState(false);
  const [dependencyMode, setDependencyMode] = useState(false);
  const [pendingSource, setPendingSource] = useState<string | null>(null);
  const [sections, setSections] = useState(DEFAULT_SECTIONS);
  const [activeTab, setActiveTab] = useState<'graph' | 'reviews'>('graph');
  const rfApiRef = useRef<ReactFlowInstance<Node<PlannerNodeData>, Edge> | null>(null);

  const handleReactFlowInit = useCallback((instance: ReactFlowInstance<Node<PlannerNodeData>, Edge>) => {
    rfApiRef.current = instance;
  }, []);

  const handleScrollToNode = useCallback(
    (nodeId: number) => {
      // 1. Switch to graph tab
      setActiveTab('graph');

      // 2. After tab switch renders, scroll the canvas to the target node
      setTimeout(() => {
        const api = rfApiRef.current;
        if (!api) return;

        const flowNodes = api.getNodes();
        const node = flowNodes.find((n) => n.id === String(nodeId));
        if (!node) return;

        api.setCenter(
          node.position.x + (node.width ?? 220) / 2,
          node.position.y + (node.height ?? 80) / 2,
          { zoom: 1.2, duration: 600 },
        );

        // 3. Briefly highlight the node
        setNodes((nds) =>
          nds.map((n) => ({
            ...n,
            data: { ...n.data, highlighted: n.id === String(nodeId) },
          })),
        );
        setTimeout(() => {
          setNodes((nds) =>
            nds.map((n) => ({ ...n, data: { ...n.data, highlighted: false } })),
          );
        }, 1800);
      }, 80);
    },
    [setNodes],
  );

  // Nodes list for reviews panel (id + title, string IDs)
  const reviewNodes = useMemo(
    () => nodes.map((n) => ({ id: n.id, title: n.data.title })),
    [nodes],
  );

  useEffect(() => {
    setNodes(toFlowNodes(effectiveData.nodes));
    setEdges(buildEdges(effectiveData.nodes));
  }, [effectiveData, setNodes, setEdges]);

  useEffect(() => {
    setNodes((current) =>
      current.map((node) => ({
        ...node,
        data: {
          ...node.data,
          isDependencySource: node.id === pendingSource,
        },
      }))
    );
  }, [pendingSource, setNodes]);

  const callbacks = useMemo(
    () => ({
      onNodeSave: onNodeSave || (() => undefined),
      onEdgeCreate: onEdgeCreate || (() => undefined),
      onNodeAdd: onNodeAdd || (() => undefined),
    }),
    [onNodeSave, onEdgeCreate, onNodeAdd]
  );

  const nodeTypeMap = useMemo(() => ({ projectNode: NodeCard }), []);

  const titleById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const node of nodes) {
      map[node.id] = node.data.title;
    }
    return map;
  }, [nodes]);

  const toggleSection = useCallback((key: keyof typeof DEFAULT_SECTIONS) => {
    setSections((current) => ({
      ...current,
      [key]: !current[key],
    }));
  }, []);

  const closePanel = useCallback(() => {
    setPanelNode(null);
    setIsCreatingNode(false);
  }, []);

  const updatePanelField = useCallback((field: keyof DagPlannerNode, value: unknown) => {
    setPanelNode((current) => {
      if (!current) {
        return null;
      }
      return {
        ...current,
        [field]: value,
      };
    });
  }, []);

  const updateListField = useCallback((field: 'acceptance_criteria' | 'required_evidence', index: number, value: string) => {
    setPanelNode((current) => {
      if (!current) {
        return null;
      }
      const next = [...current[field]];
      if (field === 'required_evidence') {
        (next as EvidenceType[])[index] = value as EvidenceType;
      } else {
        (next as string[])[index] = value;
      }
      return {
        ...current,
        [field]: next,
      };
    });
  }, []);

  const addListField = useCallback((field: 'acceptance_criteria' | 'required_evidence', value: string) => {
    setPanelNode((current) => {
      if (!current) {
        return null;
      }
      return {
        ...current,
        [field]: [...current[field], value],
      };
    });
  }, []);

  const removeListField = useCallback((field: 'acceptance_criteria' | 'required_evidence', index: number) => {
    setPanelNode((current) => {
      if (!current) {
        return null;
      }
      const next = [...current[field]];
      next.splice(index, 1);
      return {
        ...current,
        [field]: next,
      };
    });
  }, []);

  const createDependency = useCallback(
    (source: string, target: string) => {
      if (!source || !target || source === target) {
        return;
      }

      const edgeId = `${source}->${target}`;
      let wasCreated = false;

      setEdges((current) => {
        if (current.some((edge) => edge.id === edgeId)) {
          return current;
        }
        wasCreated = true;
        return [
          ...current,
          {
            id: edgeId,
            source,
            target,
            type: 'smoothstep',
            markerEnd: {
              type: MarkerType.ArrowClosed,
            },
          },
        ];
      });

      if (!wasCreated) {
        return;
      }

      setNodes((current) =>
        current.map((node) => {
          if (node.id !== target) {
            return node;
          }
          const dependencies = Array.from(new Set([...(node.data.dependencies || []), source]));
          return {
            ...node,
            data: {
              ...node.data,
              dependencies,
            },
          };
        })
      );

      setPanelNode((current) => {
        if (!current || current.id !== target) {
          return current;
        }
        return {
          ...current,
          dependencies: Array.from(new Set([...(current.dependencies || []), source])),
        };
      });

      callbacks.onEdgeCreate(source, target);
    },
    [setEdges, setNodes, callbacks]
  );

  const handleNodeClick = useCallback(
    (_event: MouseEvent, node: Node<PlannerNodeData>) => {
      setPanelNode(toPanelNode(node.data));
      setIsCreatingNode(false);
      setSections(DEFAULT_SECTIONS);

      if (!dependencyMode) {
        return;
      }

      if (!pendingSource) {
        setPendingSource(node.id);
        return;
      }

      if (pendingSource === node.id) {
        setPendingSource(null);
        return;
      }

      createDependency(pendingSource, node.id);
      setPendingSource(null);
    },
    [dependencyMode, pendingSource, createDependency]
  );

  const handleAddNode = useCallback(() => {
    const newNode: DagPlannerNode = {
      id: `new-${Date.now()}`,
      title: 'New Node',
      budget: 0,
      status: 'DRAFT',
      is_leaf: true,
      description: '',
      completion_action: '',
      expected_duration: '',
      risk_level: 'LOW',
      acceptance_criteria: [''],
      required_evidence: ['PHOTO'],
      dependencies: [],
      last_edited: new Date().toISOString(),
      executor: null,
      verifier_a: null,
      verifier_b: null,
      supplier: null,
      evidence_records: [],
      audit: null,
    };

    setPanelNode(newNode);
    setIsCreatingNode(true);
    setSections(DEFAULT_SECTIONS);
    setDependencyMode(false);
    setPendingSource(null);
    callbacks.onNodeAdd(null);
  }, [callbacks]);

  const savePanelNode = useCallback(() => {
    if (!panelNode || panelNode.status !== 'DRAFT') {
      return;
    }

    const savedFields: Partial<DagPlannerNode> = {
      title: panelNode.title.trim() || 'Untitled Node',
      budget: Number(panelNode.budget || 0),
      description: panelNode.description,
      completion_action: panelNode.completion_action,
      expected_duration: panelNode.expected_duration,
      risk_level: panelNode.risk_level,
      acceptance_criteria: panelNode.acceptance_criteria.map((item) => item.trim()).filter(Boolean),
      required_evidence: panelNode.required_evidence,
      last_edited: new Date().toISOString(),
    };

    callbacks.onNodeSave(panelNode.id, savedFields);

    if (isCreatingNode) {
      const flowNode: Node<PlannerNodeData> = {
        id: panelNode.id,
        type: 'projectNode',
        position: {
          x: 100 + (nodes.length % 3) * 300,
          y: 80 + Math.floor(nodes.length / 3) * 220,
        },
        data: {
          ...(normalizeNode({ ...panelNode, ...savedFields } as DagPlannerNode) as DagPlannerNode),
          isDependencySource: false,
        },
      };
      setNodes((current) => [...current, flowNode]);
      setPanelNode(toPanelNode(flowNode.data));
      setIsCreatingNode(false);
      return;
    }

    setNodes((current) =>
      current.map((node) => {
        if (node.id !== panelNode.id) {
          return node;
        }
        return {
          ...node,
          data: {
            ...node.data,
            ...savedFields,
          },
        };
      })
    );

    setPanelNode((current) => {
      if (!current) {
        return current;
      }
      return {
        ...current,
        ...savedFields,
      } as DagPlannerNode;
    });
  }, [panelNode, callbacks, isCreatingNode, nodes.length, setNodes]);

  const statusColors = panelNode ? STATUS_COLORS[panelNode.status] : STATUS_COLORS.DRAFT;
  const riskColors = panelNode ? RISK_COLORS[panelNode.risk_level] : RISK_COLORS.LOW;
  const editMode = panelNode?.status === 'DRAFT';
  const showAssignments = panelNode ? !['DRAFT', 'APPROVED'].includes(panelNode.status) : false;
  const showEvidence = panelNode ? ['EXECUTING', 'COMPLETED'].includes(panelNode.status) : false;
  const showAudit = panelNode?.status === 'COMPLETED';

  return (
    <div className={`${inter.className} h-screen w-screen overflow-hidden bg-slate-100 text-slate-900`}>
      <header className="fixed inset-x-0 top-0 z-30 flex h-12 items-center justify-between border-b border-slate-300 bg-white px-4 shadow-sm">
        <div className="text-sm font-semibold tracking-wide">{projectTitle}</div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleAddNode}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Add Node
          </button>
          <button
            type="button"
            onClick={() => {
              setDependencyMode((current) => !current);
              setPendingSource(null);
            }}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
              dependencyMode
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Add Dependency
          </button>
        </div>
      </header>

      {/* Tab bar */}
      <div className="fixed inset-x-0 top-12 z-20 flex border-b border-slate-300 bg-white" style={{ paddingLeft: '1rem' }}>
        <button
          type="button"
          onClick={() => setActiveTab('graph')}
          className={`px-6 py-3 text-sm font-medium transition-colors ${
            activeTab === 'graph'
              ? 'border-b-2 border-slate-900 text-slate-900'
              : 'text-slate-400 hover:text-slate-700'
          }`}
        >
          Graph
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('reviews')}
          className={`px-6 py-3 text-sm font-medium transition-colors ${
            activeTab === 'reviews'
              ? 'border-b-2 border-slate-900 text-slate-900'
              : 'text-slate-400 hover:text-slate-700'
          }`}
        >
          Reviews
        </button>
      </div>

      <main className="h-full pt-[6rem]">
        <div className="relative h-full">
          {/* Canvas — hidden via display:none to preserve React Flow state */}
          <div style={{ display: activeTab === 'graph' ? 'block' : 'none' }} className="h-full w-full bg-slate-200">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypeMap}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeClick={handleNodeClick}
              onInit={handleReactFlowInit}
              fitView
              proOptions={{ hideAttribution: true }}
              nodesConnectable={false}
            >
              <MiniMap
                position="bottom-left"
                style={{ background: '#f8fafc', border: '1px solid #cbd5e1' }}
                nodeColor={(node) => (STATUS_COLORS[node.data.status as NodeStatus] || STATUS_COLORS.DRAFT).bg}
              />
              <Controls position="bottom-right" />
              <Background variant={BackgroundVariant.Dots} gap={18} size={1.1} color="#94a3b8" />
            </ReactFlow>
          </div>

          {/* Reviews panel — shown when reviews tab is active */}
          {activeTab === 'reviews' && (
            <ReviewsPanel
              projectId={String(projectTitle)}
              nodes={reviewNodes}
              role="planner" // TODO: wire to real role from auth context when available
              onScrollToNode={handleScrollToNode}
            />
          )}

          <aside
            className={`absolute right-0 top-0 z-40 h-full w-[400px] transform bg-[#1e1e2e] text-slate-100 shadow-2xl transition-transform duration-300 ${
              panelNode ? 'translate-x-0' : 'translate-x-full'
            }`}
          >
            {panelNode ? (
              <div className="flex h-full flex-col">
                <div className="border-b border-slate-700 px-5 py-4">
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <span
                      className="inline-flex rounded-md px-2 py-1 text-xs font-semibold"
                      style={{ backgroundColor: statusColors.bg, color: statusColors.text }}
                    >
                      {panelNode.status}
                    </span>
                    <button
                      type="button"
                      onClick={closePanel}
                      className="rounded-md px-2 py-1 text-lg leading-none text-slate-300 transition hover:bg-slate-700 hover:text-white"
                      aria-label="Close panel"
                    >
                      ×
                    </button>
                  </div>

                  {editMode ? (
                    <div className="space-y-3">
                      <div>
                        <SectionLabel>Title</SectionLabel>
                        <TextInput value={panelNode.title} onChange={(value) => updatePanelField('title', value)} />
                      </div>
                      <div>
                        <SectionLabel>Budget</SectionLabel>
                        <TextInput
                          type="number"
                          value={panelNode.budget}
                          onChange={(value) => updatePanelField('budget', Number(value || 0))}
                        />
                      </div>
                      <div className="text-xs text-slate-400">Last edited: {formatDate(panelNode.last_edited)}</div>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <div className="text-lg font-semibold text-white">{panelNode.title}</div>
                      <div className="text-sm text-slate-300">{formatBudget(panelNode.budget)}</div>
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                  <CollapsibleSection
                    title="Details"
                    open={sections.details}
                    onToggle={() => toggleSection('details')}
                  >
                    <div>
                      <SectionLabel>Description</SectionLabel>
                      {editMode ? (
                        <TextArea
                          value={panelNode.description}
                          onChange={(value) => updatePanelField('description', value)}
                          rows={4}
                        />
                      ) : (
                        <p className="text-sm text-slate-200">{panelNode.description || '-'}</p>
                      )}
                    </div>

                    <div>
                      <SectionLabel>What to do when children complete</SectionLabel>
                      {editMode ? (
                        <TextArea
                          value={panelNode.completion_action}
                          onChange={(value) => updatePanelField('completion_action', value)}
                        />
                      ) : (
                        <p className="text-sm text-slate-200">{panelNode.completion_action || '-'}</p>
                      )}
                    </div>
                  </CollapsibleSection>

                  <CollapsibleSection
                    title="Planning"
                    open={sections.planning}
                    onToggle={() => toggleSection('planning')}
                  >
                    <div>
                      <SectionLabel>Expected Duration</SectionLabel>
                      {editMode ? (
                        <TextInput
                          value={panelNode.expected_duration}
                          onChange={(value) => updatePanelField('expected_duration', value)}
                          placeholder="X days or X hours"
                        />
                      ) : (
                        <p className="text-sm text-slate-200">{panelNode.expected_duration || '-'}</p>
                      )}
                    </div>

                    <div>
                      <SectionLabel>Risk Level</SectionLabel>
                      {editMode ? (
                        <select
                          value={panelNode.risk_level}
                          onChange={(event) => updatePanelField('risk_level', event.target.value as RiskLevel)}
                          className="w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-blue-400"
                        >
                          <option value="LOW">LOW</option>
                          <option value="MEDIUM">MEDIUM</option>
                          <option value="HIGH">HIGH</option>
                        </select>
                      ) : (
                        <span
                          className="inline-flex rounded-md px-2 py-1 text-xs font-semibold"
                          style={{ backgroundColor: riskColors.bg, color: riskColors.text }}
                        >
                          {panelNode.risk_level}
                        </span>
                      )}
                    </div>

                    <div>
                      <SectionLabel>Dependencies</SectionLabel>
                      {panelNode.dependencies.length ? (
                        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-200">
                          {panelNode.dependencies.map((dep) => (
                            <li key={dep}>{titleById[dep] || dep}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-slate-400">No dependencies</p>
                      )}
                    </div>
                  </CollapsibleSection>

                  <CollapsibleSection
                    title="Criteria & Evidence"
                    open={sections.criteria}
                    onToggle={() => toggleSection('criteria')}
                  >
                    <div>
                      <SectionLabel>Acceptance Criteria</SectionLabel>
                      {editMode ? (
                        <div className="space-y-2">
                          {panelNode.acceptance_criteria.map((criterion, index) => (
                            <div key={`${panelNode.id}-criterion-${index}`} className="flex items-center gap-2">
                              <TextInput
                                value={criterion}
                                onChange={(value) => updateListField('acceptance_criteria', index, value)}
                              />
                              <button
                                type="button"
                                onClick={() => removeListField('acceptance_criteria', index)}
                                className="rounded-md border border-slate-600 px-2 py-1 text-xs text-slate-200"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => addListField('acceptance_criteria', '')}
                            className="rounded-md border border-slate-600 px-3 py-1.5 text-xs text-slate-200"
                          >
                            Add Criterion
                          </button>
                        </div>
                      ) : panelNode.acceptance_criteria.length ? (
                        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-200">
                          {panelNode.acceptance_criteria.map((criterion, index) => (
                            <li key={`${panelNode.id}-criterion-view-${index}`}>{criterion}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-slate-400">No criteria defined</p>
                      )}
                    </div>

                    <div>
                      <SectionLabel>Required Evidence</SectionLabel>
                      {editMode ? (
                        <div className="space-y-2">
                          {panelNode.required_evidence.map((value, index) => (
                            <div key={`${panelNode.id}-evidence-${index}`} className="flex items-center gap-2">
                              <select
                                value={value}
                                onChange={(event) =>
                                  updateListField(
                                    'required_evidence',
                                    index,
                                    event.target.value as EvidenceType
                                  )
                                }
                                className="w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-blue-400"
                              >
                                {EVIDENCE_TYPES.map((evidenceType) => (
                                  <option key={evidenceType} value={evidenceType}>
                                    {evidenceType}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => removeListField('required_evidence', index)}
                                className="rounded-md border border-slate-600 px-2 py-1 text-xs text-slate-200"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => addListField('required_evidence', 'RECEIPT')}
                            className="rounded-md border border-slate-600 px-3 py-1.5 text-xs text-slate-200"
                          >
                            Add Evidence Type
                          </button>
                        </div>
                      ) : panelNode.required_evidence.length ? (
                        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-200">
                          {panelNode.required_evidence.map((evidence, index) => (
                            <li key={`${panelNode.id}-evidence-view-${index}`}>{evidence}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-slate-400">No evidence requirements</p>
                      )}
                    </div>
                  </CollapsibleSection>

                  {showAssignments ? (
                    <CollapsibleSection
                      title="Assignments"
                      open={sections.assignments}
                      onToggle={() => toggleSection('assignments')}
                    >
                      <AssignmentItem title="Executor" name={panelNode.executor?.name} />
                      <AssignmentItem title="Verifier A" name={panelNode.verifier_a?.name} />
                      <AssignmentItem title="Verifier B" name={panelNode.verifier_b?.name} />
                      <AssignmentItem
                        title="Supplier"
                        name={panelNode.supplier?.name}
                        trailing={panelNode.supplier ? `Rating ${panelNode.supplier.rating}` : undefined}
                      />
                    </CollapsibleSection>
                  ) : null}

                  {showEvidence ? (
                    <CollapsibleSection
                      title="Evidence Records"
                      open={sections.evidence}
                      onToggle={() => toggleSection('evidence')}
                    >
                      {panelNode.evidence_records.length ? (
                        <div className="space-y-2">
                          {panelNode.evidence_records.map((record, index) => (
                            <div
                              key={`${panelNode.id}-record-${index}`}
                              className="rounded-md border border-slate-700 bg-slate-900/50 px-3 py-2 text-xs text-slate-200"
                            >
                              <div className="mb-1 flex items-center gap-2">
                                <span className="rounded bg-slate-700 px-2 py-0.5 font-semibold">{record.type}</span>
                                <span>{record.submitted_by || '-'}</span>
                                <span className="text-slate-400">{formatDate(record.submitted_at)}</span>
                              </div>
                              <a
                                href={`https://ipfs.io/ipfs/${record.ipfs_hash}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-blue-300 underline"
                              >
                                {truncateHash(record.ipfs_hash)}
                              </a>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-slate-400">No evidence records yet</p>
                      )}
                    </CollapsibleSection>
                  ) : null}

                  {showAudit ? (
                    <CollapsibleSection title="Audit" open={sections.audit} onToggle={() => toggleSection('audit')}>
                      <div>
                        <SectionLabel>Audit Probability</SectionLabel>
                        <div className="mb-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-700">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{
                              width: `${Math.max(
                                0,
                                Math.min(100, Number(panelNode.audit?.probability || 0))
                              )}%`,
                            }}
                          />
                        </div>
                        <p className="text-sm text-slate-200">{Number(panelNode.audit?.probability || 0)}%</p>
                      </div>

                      <div>
                        <SectionLabel>Audit Status</SectionLabel>
                        <span className="inline-flex rounded-md bg-slate-700 px-2 py-1 text-xs font-semibold">
                          {panelNode.audit?.status || 'NOT_SELECTED'}
                        </span>
                      </div>
                    </CollapsibleSection>
                  ) : null}
                </div>

                {editMode ? (
                  <div className="sticky bottom-0 border-t border-slate-700 bg-[#181825] px-5 py-4">
                    <button
                      type="button"
                      onClick={savePanelNode}
                      className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
                    >
                      Save
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </aside>
        </div>
      </main>

      {dependencyMode ? (
        <div className="pointer-events-none fixed bottom-5 left-1/2 z-20 -translate-x-1/2 rounded-full bg-indigo-600/90 px-4 py-2 text-xs font-medium text-white shadow-lg">
          {pendingSource ? 'Select target node to create dependency' : 'Select source node to start dependency'}
        </div>
      ) : null}
    </div>
  );
}
