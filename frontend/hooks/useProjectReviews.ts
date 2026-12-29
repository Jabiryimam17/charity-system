'use client';

import { useCallback, useEffect, useState } from 'react';
import { getAccessToken } from '@/lib/auth';

const REVIEWS_BASE = 'http://localhost:8000/api/reviews';

type ExpertReviewItem = {
  id: number;
  node: number;
  node_title: string;
  expert: number;
  expert_name: string;
  score: number;
  comment: string;
  suggestion: string;
  created_at: string;
  updated_at: string;
};

type BeneficiaryCommentItem = {
  id: number;
  node: number;
  author: number;
  author_name: string;
  comment: string;
  created_at: string;
};

export type NodeReviews = {
  weighted_score: number | null;
  threshold: number;
  passed: boolean;
  reviews: ExpertReviewItem[];
};

export type ReviewsByNode = Record<string, NodeReviews>;
export type CommentsByNode = Record<string, BeneficiaryCommentItem[]>;

type UseProjectReviewsReturn = {
  reviewsByNode: ReviewsByNode;
  commentsByNode: CommentsByNode;
  loading: boolean;
  error: string | null;
  submitReview: (nodeId: number, fields: { score: number; comment: string; suggestion?: string }) => Promise<void>;
  submitComment: (nodeId: number, fields: { comment: string }) => Promise<void>;
  refetch: () => void;
};

function authHeaders(): Record<string, string> {
  const token = getAccessToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export function useProjectReviews(projectId: string, nodes: { id: string; title: string }[]): UseProjectReviewsReturn {
  const [reviewsByNode, setReviewsByNode] = useState<ReviewsByNode>({});
  const [commentsByNode, setCommentsByNode] = useState<CommentsByNode>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const token = getAccessToken();
      if (!token) {
        setError('Please log in to view reviews.');
        setLoading(false);
        return;
      }

      const headers = authHeaders();
      const reviewPromises = nodes.map(async (node) => {
        const res = await fetch(`${REVIEWS_BASE}/nodes/${node.id}/expert/`, { headers });
        if (!res.ok) throw new Error(`Failed to load reviews for node ${node.id}`);
        const data = await res.json();
        return { nodeId: node.id, data: data as NodeReviews };
      });

      const commentPromises = nodes.map(async (node) => {
        const res = await fetch(`${REVIEWS_BASE}/nodes/${node.id}/comments/`, { headers });
        if (!res.ok) throw new Error(`Failed to load comments for node ${node.id}`);
        const data = await res.json();
        return { nodeId: node.id, data: data as BeneficiaryCommentItem[] };
      });

      const [reviewResults, commentResults] = await Promise.all([
        Promise.all(reviewPromises),
        Promise.all(commentPromises),
      ]);

      const newReviews: ReviewsByNode = {};
      const newComments: CommentsByNode = {};
      for (const { nodeId, data } of reviewResults) newReviews[nodeId] = data;
      for (const { nodeId, data } of commentResults) newComments[nodeId] = data;

      setReviewsByNode(newReviews);
      setCommentsByNode(newComments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load reviews.');
    } finally {
      setLoading(false);
    }
  }, [nodes]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const refetch = useCallback(() => {
    void fetchData();
  }, [fetchData]);

  const submitReview = useCallback(
    async (nodeId: number, fields: { score: number; comment: string; suggestion?: string }) => {
      const res = await fetch(`${REVIEWS_BASE}/expert/`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          node: nodeId,
          score: fields.score,
          comment: fields.comment,
          suggestion: fields.suggestion ?? '',
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as Record<string, string>).detail || 'Failed to submit review.');
      }

      // Refetch reviews for this node only
      try {
        const r = await fetch(`${REVIEWS_BASE}/nodes/${nodeId}/expert/`, { headers: authHeaders() });
        if (r.ok) {
          const data = (await r.json()) as NodeReviews;
          setReviewsByNode((prev) => ({ ...prev, [String(nodeId)]: data }));
        }
      } catch {
        // Silent — the review was saved, just the refetch failed
      }
    },
    [],
  );

  const submitComment = useCallback(
    async (nodeId: number, fields: { comment: string }) => {
      const res = await fetch(`${REVIEWS_BASE}/beneficiary/`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          node: nodeId,
          comment: fields.comment,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as Record<string, string>).detail || 'Failed to submit comment.');
      }

      // Refetch comments for this node only
      try {
        const r = await fetch(`${REVIEWS_BASE}/nodes/${nodeId}/comments/`, { headers: authHeaders() });
        if (r.ok) {
          const data = (await r.json()) as BeneficiaryCommentItem[];
          setCommentsByNode((prev) => ({ ...prev, [String(nodeId)]: data }));
        }
      } catch {
        // Silent — the comment was saved, just the refetch failed
      }
    },
    [],
  );

  return { reviewsByNode, commentsByNode, loading, error, submitReview, submitComment, refetch };
}
