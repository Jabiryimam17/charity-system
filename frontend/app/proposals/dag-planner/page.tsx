'use client';

import { useEffect, useState } from 'react';

import DagPlanner, { type DagPlannerData } from '@/components/proposals/dag-planner/DagPlanner';
import { getAccessToken } from '@/lib/auth';

const emptyData: DagPlannerData = {
  nodes: [],
  edges: [],
};

type DagPlannerApiResponse = DagPlannerData & {
  project_id: number | null;
  project_title: string;
};

export default function DagPlannerPage() {
  const [data, setData] = useState<DagPlannerData>(emptyData);
  const [projectTitle, setProjectTitle] = useState('Project DAG Planner');
  const [message, setMessage] = useState('Loading planner data...');

  useEffect(() => {
    const fetchPlannerData = async () => {
      const token = getAccessToken();
      if (!token) {
        setMessage('Please login first to load your planner project data.');
        return;
      }

      try {
        const response = await fetch('http://localhost:8000/api/proposals/dag-planner/', {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          setMessage('Unable to load planner data from backend.');
          return;
        }

        const payload = (await response.json()) as DagPlannerApiResponse;
        setProjectTitle(payload.project_title || 'Project DAG Planner');
        setData({
          nodes: payload.nodes || [],
          edges: payload.edges || [],
        });
        setMessage('');
      } catch {
        setMessage('Unable to reach backend planner API.');
      }
    };

    void fetchPlannerData();
  }, []);

  return (
    <div className="h-screen w-full">
      {message ? (
        <div className="absolute left-1/2 top-14 z-20 -translate-x-1/2 rounded-md bg-slate-900/90 px-4 py-2 text-sm text-slate-100">
          {message}
        </div>
      ) : null}
      <DagPlanner projectTitle={projectTitle} initialData={data} allowFallbackData={false} />
    </div>
  );
}
