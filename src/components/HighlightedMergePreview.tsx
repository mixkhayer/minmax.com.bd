import React from 'react';
import { splitMergeTagSegments } from '../core/mergeTags';

interface HighlightedMergePreviewProps {
  text: string;
  values: Record<string, string | undefined>;
  accent?: 'emerald' | 'indigo';
  className?: string;
}

export const HighlightedMergePreview: React.FC<HighlightedMergePreviewProps> = ({
  text,
  values,
  accent = 'emerald',
  className = '',
}) => {
  const segments = splitMergeTagSegments(text, values);
  const resolvedStyle =
    accent === 'emerald'
      ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border border-emerald-500/30 font-semibold'
      : 'bg-sky-500/15 text-sky-900 dark:text-sky-200 border border-sky-500/30 font-semibold';

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.kind === 'text') {
          return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
        }
        if (seg.kind === 'resolved') {
          return (
            <mark
              key={idx}
              title={`Resolved {{${seg.key}}}`}
              className={`px-1 py-0 rounded whitespace-nowrap ${resolvedStyle}`}
            >
              {seg.text}
            </mark>
          );
        }
        return (
          <mark
            key={idx}
            title={`Dynamic merge tag: {{${seg.key}}}`}
            className="px-1 py-0 rounded whitespace-nowrap bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/30 font-mono text-[0.92em]"
          >
            {seg.text}
          </mark>
        );
      })}
    </span>
  );
};
