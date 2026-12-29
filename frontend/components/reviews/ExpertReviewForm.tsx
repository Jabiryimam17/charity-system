'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';

type ExpertReviewFormProps = {
  nodes: { id: string; title: string }[];
  existingReviews: Record<string, { score: number; comment: string; suggestion: string }>;
  onSubmit: (nodeId: number, fields: { score: number; comment: string; suggestion: string }) => Promise<void>;
};

export default function ExpertReviewForm({ nodes, existingReviews, onSubmit }: ExpertReviewFormProps) {
  const [selectedNodeId, setSelectedNodeId] = useState('');
  const [score, setScore] = useState(50);
  const [comment, setComment] = useState('');
  const [suggestion, setSuggestion] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Pre-fill when a node is selected and the expert already reviewed it
  useEffect(() => {
    if (!selectedNodeId) return;
    const existing = existingReviews[selectedNodeId];
    if (existing) {
      setScore(existing.score);
      setComment(existing.comment);
      setSuggestion(existing.suggestion);
    } else {
      setScore(50);
      setComment('');
      setSuggestion('');
    }
    setSuccessMsg('');
    setErrorMsg('');
  }, [selectedNodeId, existingReviews]);

  const canSubmit = selectedNodeId !== '' && comment.trim().length > 0;

  const handleSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      if (!canSubmit || submitting) return;

      setSubmitting(true);
      setSuccessMsg('');
      setErrorMsg('');

      try {
        await onSubmit(Number(selectedNodeId), {
          score,
          comment: comment.trim(),
          suggestion: suggestion.trim(),
        });
        setSuccessMsg('Review saved');
        setTimeout(() => setSuccessMsg(''), 2500);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to save review.');
      } finally {
        setSubmitting(false);
      }
    },
    [canSubmit, submitting, selectedNodeId, score, comment, suggestion, onSubmit],
  );

  const isUpdating = selectedNodeId !== '' && !!existingReviews[selectedNodeId];

  return (
    <div
      className="rounded-xl p-4"
      style={{
        background: '#1a1a24',
        border: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <h3 className="mb-3 text-sm font-semibold" style={{ color: '#f0f0f0' }}>
        Submit Review
      </h3>

      <form onSubmit={handleSubmit} className="space-y-3">
        {/* Node selector */}
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide" style={{ color: '#6b7280' }}>
            Node
          </label>
          <select
            value={selectedNodeId}
            onChange={(e) => setSelectedNodeId(e.target.value)}
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none transition"
            style={{
              background: '#0f0f14',
              borderColor: 'rgba(255,255,255,0.08)',
              color: '#f0f0f0',
            }}
          >
            <option value="">Select node…</option>
            {nodes.map((node) => (
              <option key={node.id} value={node.id}>
                {node.title}
              </option>
            ))}
          </select>
        </div>

        {/* Score slider */}
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide" style={{ color: '#6b7280' }}>
            Score
          </label>
          <div className="flex items-center gap-3">
            <span className="text-xs" style={{ color: '#6b7280' }}>0</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={score}
              onChange={(e) => setScore(Number(e.target.value))}
              className="h-2 flex-1 cursor-pointer appearance-none rounded-full"
              style={{
                background: 'rgba(255,255,255,0.1)',
                accentColor: score >= 70 ? '#22c55e' : score >= 50 ? '#eab308' : '#ef4444',
              }}
            />
            <span className="text-xs" style={{ color: '#6b7280' }}>100</span>
            <span
              className="w-10 rounded-md px-1.5 py-0.5 text-center text-sm font-bold"
              style={{ color: score >= 70 ? '#22c55e' : score >= 50 ? '#eab308' : '#ef4444' }}
            >
              {score}
            </span>
          </div>
        </div>

        {/* Comment */}
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide" style={{ color: '#6b7280' }}>
            Comment
          </label>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            placeholder="Your assessment of this node…"
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none transition"
            style={{
              background: '#0f0f14',
              borderColor: 'rgba(255,255,255,0.08)',
              color: '#f0f0f0',
            }}
          />
        </div>

        {/* Suggestion */}
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide" style={{ color: '#6b7280' }}>
            Suggestion (optional)
          </label>
          <textarea
            value={suggestion}
            onChange={(e) => setSuggestion(e.target.value)}
            rows={2}
            placeholder="Improvement suggestions…"
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none transition"
            style={{
              background: '#0f0f14',
              borderColor: 'rgba(255,255,255,0.08)',
              color: '#f0f0f0',
            }}
          />
        </div>

        {/* Updating indicator */}
        {isUpdating ? (
          <p className="text-xs italic" style={{ color: '#6b7280' }}>
            Updating existing review
          </p>
        ) : null}

        {/* Messages */}
        {successMsg ? (
          <p className="text-xs font-medium" style={{ color: '#22c55e' }}>{successMsg}</p>
        ) : null}
        {errorMsg ? (
          <p className="text-xs font-medium" style={{ color: '#ef4444' }}>{errorMsg}</p>
        ) : null}

        {/* Submit */}
        <button
          type="submit"
          disabled={!canSubmit || submitting}
          className="w-full rounded-lg px-4 py-2 text-sm font-semibold transition"
          style={{
            background: canSubmit && !submitting ? '#2563eb' : 'rgba(255,255,255,0.1)',
            color: canSubmit && !submitting ? '#fff' : '#6b7280',
            cursor: canSubmit && !submitting ? 'pointer' : 'not-allowed',
          }}
        >
          {submitting ? 'Saving…' : 'Save Review'}
        </button>
      </form>
    </div>
  );
}
