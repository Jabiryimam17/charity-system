'use client';

function truncate(text: string, max: number): string {
  return text.length > max ? text.slice(0, max) + '…' : text;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

type CommentCardProps = {
  comment: {
    id: number;
    node_id: number;
    node_title: string;
    author_name: string;
    comment: string;
    created_at: string;
  };
  onNodeClick: (nodeId: number) => void;
};

export default function CommentCard({ comment, onNodeClick }: CommentCardProps) {
  const truncatedTitle = truncate(comment.node_title, 24);

  return (
    <div
      className="rounded-xl p-4"
      style={{
        background: '#1a1a24',
        border: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      {/* Top row: node chip + author + time */}
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex flex-1 flex-col gap-1">
          {/* Node chip */}
          <button
            type="button"
            onClick={() => onNodeClick(comment.node_id)}
            className="inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition"
            style={{ background: 'rgba(255,255,255,0.06)', color: '#f0f0f0' }}
            title={`Scroll to node: ${comment.node_title}`}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="3" cy="3" r="1.5" fill="currentColor" opacity="0.5" />
              <circle cx="9" cy="9" r="1.5" fill="currentColor" opacity="0.5" />
              <line x1="4" y1="4" x2="8" y2="8" stroke="currentColor" strokeWidth="1" opacity="0.5" />
            </svg>
            <span className="hover:underline">{truncatedTitle}</span>
          </button>
          <span className="text-sm font-medium" style={{ color: '#f0f0f0' }}>
            {comment.author_name}
          </span>
          <span className="text-xs" style={{ color: '#6b7280' }}>{timeAgo(comment.created_at)}</span>
        </div>
      </div>

      {/* Comment body */}
      <p className="mb-2 text-sm leading-relaxed" style={{ color: '#d1d5db' }}>
        &ldquo;{comment.comment}&rdquo;
      </p>

      {/* Role badge */}
      <div className="flex justify-end">
        <span
          className="rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
          style={{ background: 'rgba(255,255,255,0.06)', color: '#6b7280' }}
        >
          Community
        </span>
      </div>
    </div>
  );
}
