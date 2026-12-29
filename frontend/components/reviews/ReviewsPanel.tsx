'use client';

import { type FormEvent, useCallback, useMemo, useState } from 'react';
import { useProjectReviews, type NodeReviews } from '@/hooks/useProjectReviews';
import ReviewCard from '@/components/reviews/ReviewCard';
import CommentCard from '@/components/reviews/CommentCard';
import ExpertReviewForm from '@/components/reviews/ExpertReviewForm';

/* ---------- constants ---------- */

type FeedItem =
  | { kind: 'review'; data: NodeReviews['reviews'][number]; updatedAt: string }
  | { kind: 'comment'; data: { id: number; node_id: number; node_title: string; author_name: string; comment: string; created_at: string }; createdAt: string };

/* ---------- helpers ---------- */

function scoreColor(score: number): string {
  if (score >= 70) return '#22c55e';
  if (score >= 50) return '#eab308';
  return '#ef4444';
}

function aggregateLabel(avg: number): { text: string; color: string } {
  if (avg >= 70) return { text: '✓ On track', color: '#22c55e' };
  if (avg >= 50) return { text: '⚠ At risk', color: '#eab308' };
  return { text: '✗ Below threshold', color: '#ef4444' };
}

/* ---------- component ---------- */

type ReviewsPanelProps = {
  projectId: string;
  nodes: { id: string; title: string }[];
  role: string;
  onScrollToNode: (nodeId: number) => void;
};

export default function ReviewsPanel({ projectId, nodes, role, onScrollToNode }: ReviewsPanelProps) {
  const [filterNode, setFilterNode] = useState('all');
  const [filterType, setFilterType] = useState<'all' | 'reviews' | 'comments'>('all');

  const { reviewsByNode, commentsByNode, loading, error, submitReview, submitComment, refetch } =
    useProjectReviews(projectId, nodes);

  /* ----- aggregate score ----- */
  const aggregateScore = useMemo(() => {
    const scores: number[] = [];
    for (const data of Object.values(reviewsByNode)) {
      if (data.weighted_score !== null) scores.push(data.weighted_score);
    }
    if (scores.length === 0) return null;
    return scores.reduce((a, b) => a + b, 0) / scores.length;
  }, [reviewsByNode]);

  const agg = aggregateScore !== null ? aggregateLabel(aggregateScore) : null;
  const aggColor = aggregateScore !== null ? scoreColor(aggregateScore) : 'rgba(255,255,255,0.1)';

  /* ----- flat feed ----- */
  const titleById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const node of nodes) map[node.id] = node.title;
    return map;
  }, [nodes]);

  const feed = useMemo((): FeedItem[] => {
    const items: FeedItem[] = [];

    for (const [nodeId, data] of Object.entries(reviewsByNode)) {
      if (filterNode !== 'all' && nodeId !== filterNode) continue;
      if (filterType !== 'all' && filterType !== 'reviews') continue;
      for (const review of data.reviews) {
        items.push({ kind: 'review', data: review, updatedAt: review.updated_at });
      }
    }

    for (const [nodeId, comments] of Object.entries(commentsByNode)) {
      if (filterNode !== 'all' && nodeId !== filterNode) continue;
      if (filterType !== 'all' && filterType !== 'comments') continue;
      const nodeTitle = titleById[nodeId] ?? `Node ${nodeId}`;
      for (const comment of comments) {
        items.push({
          kind: 'comment',
          data: {
            id: comment.id,
            node_id: Number(comment.node),
            node_title: nodeTitle,
            author_name: comment.author_name,
            comment: comment.comment,
            created_at: comment.created_at,
          },
          createdAt: comment.created_at,
        });
      }
    }

    items.sort((a, b) => {
      const tA = new Date(a.kind === 'review' ? a.updatedAt : a.createdAt).getTime();
      const tB = new Date(b.kind === 'review' ? b.updatedAt : b.createdAt).getTime();
      return tB - tA;
    });

    return items;
  }, [reviewsByNode, commentsByNode, filterNode, filterType, titleById]);

  /* ----- existing reviews map for ExpertReviewForm pre-fill ----- */
  const existingReviews = useMemo(() => {
    const map: Record<string, { score: number; comment: string; suggestion: string }> = {};
    for (const [nodeId, data] of Object.entries(reviewsByNode)) {
      // Take the latest review per node (first in array since ordered by updated_at desc from backend)
      if (data.reviews.length > 0) {
        const latest = data.reviews[0];
        map[nodeId] = { score: latest.score, comment: latest.comment, suggestion: latest.suggestion };
      }
    }
    return map;
  }, [reviewsByNode]);

  /* ----- beneficiary comment input state ----- */
  const [beneficiaryNodeId, setBeneficiaryNodeId] = useState('');
  const [beneficiaryComment, setBeneficiaryComment] = useState('');
  const [beneficiarySubmitting, setBeneficiarySubmitting] = useState(false);
  const [beneficiarySuccess, setBeneficiarySuccess] = useState('');

  const canPostComment = beneficiaryNodeId !== '' && beneficiaryComment.trim().length > 0;

  const handleCommentSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      if (!canPostComment || beneficiarySubmitting) return;

      setBeneficiarySubmitting(true);
      setBeneficiarySuccess('');
      try {
        await submitComment(Number(beneficiaryNodeId), { comment: beneficiaryComment.trim() });
        setBeneficiaryNodeId('');
        setBeneficiaryComment('');
        setBeneficiarySuccess('Comment posted');
        setTimeout(() => setBeneficiarySuccess(''), 2000);
      } catch {
        // Error is silent here for simplicity — the form stays filled
      } finally {
        setBeneficiarySubmitting(false);
      }
    },
    [canPostComment, beneficiarySubmitting, beneficiaryNodeId, beneficiaryComment, submitComment],
  );

  /* ----- render ----- */

  return (
    <div className="flex h-full flex-col" style={{ background: '#0f0f14' }}>
      {/* Aggregate score bar */}
      <div className="border-b px-4 py-3" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
        {aggregateScore !== null && agg ? (
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium uppercase tracking-wide" style={{ color: '#6b7280' }}>
              Project Score
            </span>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.1)' }}>
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${Math.min(100, aggregateScore)}%`, background: aggColor }}
              />
            </div>
            <span className="text-sm font-bold" style={{ color: aggColor }}>
              {Math.round(aggregateScore)} / 100
            </span>
            <span className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ color: aggColor }}>
              {agg.text}
            </span>
          </div>
        ) : (
          <p className="text-xs" style={{ color: '#6b7280' }}>No scores yet</p>
        )}
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-3 border-b px-4 py-2" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
        <select
          value={filterNode}
          onChange={(e) => setFilterNode(e.target.value)}
          className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
          style={{
            background: '#0f0f14',
            borderColor: 'rgba(255,255,255,0.08)',
            color: '#f0f0f0',
          }}
        >
          <option value="all">All Nodes</option>
          {nodes.map((node) => (
            <option key={node.id} value={node.id}>{node.title}</option>
          ))}
        </select>

        <div className="flex gap-1">
          {(['all', 'reviews', 'comments'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setFilterType(type)}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium capitalize transition"
              style={{
                background: filterType === type ? 'rgba(255,255,255,0.12)' : 'transparent',
                color: filterType === type ? '#f0f0f0' : '#6b7280',
              }}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable feed area */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {/* Loading state — skeleton cards */}
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="animate-pulse rounded-xl p-4"
                style={{ background: '#1a1a24', border: '1px solid rgba(255,255,255,0.08)' }}
              >
                <div className="mb-2 h-3 w-24 rounded" style={{ background: 'rgba(255,255,255,0.06)' }} />
                <div className="mb-1 h-4 w-48 rounded" style={{ background: 'rgba(255,255,255,0.06)' }} />
                <div className="h-3 w-64 rounded" style={{ background: 'rgba(255,255,255,0.06)' }} />
              </div>
            ))}
          </div>
        ) : null}

        {/* Error state */}
        {error && !loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <p className="text-sm font-medium" style={{ color: '#ef4444' }}>Could not load reviews. Try again.</p>
            <button
              type="button"
              onClick={refetch}
              className="rounded-lg px-4 py-2 text-xs font-semibold transition"
              style={{ background: 'rgba(255,255,255,0.08)', color: '#f0f0f0' }}
            >
              Retry
            </button>
          </div>
        ) : null}

        {/* Expert review form — pinned above feed */}
        {!loading && role === 'expert' ? (
          <div className="mb-4">
            <ExpertReviewForm
              nodes={nodes}
              existingReviews={existingReviews}
              onSubmit={submitReview}
            />
          </div>
        ) : null}

        {/* Beneficiary comment input — pinned above feed */}
        {!loading && role === 'beneficiary' ? (
          <div className="mb-4 rounded-xl p-4" style={{ background: '#1a1a24', border: '1px solid rgba(255,255,255,0.08)' }}>
            <h3 className="mb-3 text-sm font-semibold" style={{ color: '#f0f0f0' }}>Leave a comment</h3>
            <form onSubmit={handleCommentSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium uppercase tracking-wide" style={{ color: '#6b7280' }}>Node</label>
                <select
                  value={beneficiaryNodeId}
                  onChange={(e) => setBeneficiaryNodeId(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                  style={{ background: '#0f0f14', borderColor: 'rgba(255,255,255,0.08)', color: '#f0f0f0' }}
                >
                  <option value="">Select node…</option>
                  {nodes.map((node) => (
                    <option key={node.id} value={node.id}>{node.title}</option>
                  ))}
                </select>
              </div>
              <textarea
                value={beneficiaryComment}
                onChange={(e) => setBeneficiaryComment(e.target.value)}
                rows={3}
                placeholder="Your comment…"
                className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                style={{ background: '#0f0f14', borderColor: 'rgba(255,255,255,0.08)', color: '#f0f0f0' }}
              />
              {beneficiarySuccess ? (
                <p className="text-xs font-medium" style={{ color: '#22c55e' }}>{beneficiarySuccess}</p>
              ) : null}
              <button
                type="submit"
                disabled={!canPostComment || beneficiarySubmitting}
                className="w-full rounded-lg px-4 py-2 text-sm font-semibold transition"
                style={{
                  background: canPostComment && !beneficiarySubmitting ? '#2563eb' : 'rgba(255,255,255,0.1)',
                  color: canPostComment && !beneficiarySubmitting ? '#fff' : '#6b7280',
                  cursor: canPostComment && !beneficiarySubmitting ? 'pointer' : 'not-allowed',
                }}
              >
                {beneficiarySubmitting ? 'Posting…' : 'Post'}
              </button>
            </form>
          </div>
        ) : null}

        {/* Feed */}
        {!loading && feed.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-12">
            {/* Clipboard inline SVG */}
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="12" y="6" width="24" height="36" rx="3" stroke="#6b7280" strokeWidth="2" />
              <path d="M18 6V4a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v2" stroke="#6b7280" strokeWidth="2" />
              <line x1="18" y1="18" x2="30" y2="18" stroke="#6b7280" strokeWidth="1.5" />
              <line x1="18" y1="24" x2="30" y2="24" stroke="#6b7280" strokeWidth="1.5" />
              <line x1="18" y1="30" x2="26" y2="30" stroke="#6b7280" strokeWidth="1.5" />
            </svg>
            <p className="text-sm" style={{ color: '#6b7280' }}>
              {filterType === 'comments' ? 'No community comments yet' : 'No reviews submitted yet'}
            </p>
          </div>
        ) : null}

        <div className="space-y-3">
          {feed.map((item) => {
            if (item.kind === 'review') {
              // Look up the node_title from reviewsByNode if missing
              const review = item.data;
              return (
                <ReviewCard
                  key={`review-${review.id}`}
                  review={{
                    id: review.id,
                    node_id: review.node,
                    node_title: review.node_title,
                    expert_name: review.expert_name,
                    score: review.score,
                    comment: review.comment,
                    suggestion: review.suggestion,
                    updated_at: review.updated_at,
                  }}
                  onNodeClick={onScrollToNode}
                />
              );
            }

            const comment = item.data;
            return (
              <CommentCard
                key={`comment-${comment.id}`}
                comment={{
                  id: comment.id,
                  node_id: comment.node_id,
                  node_title: comment.node_title,
                  author_name: comment.author_name,
                  comment: comment.comment,
                  created_at: comment.created_at,
                }}
                onNodeClick={onScrollToNode}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
