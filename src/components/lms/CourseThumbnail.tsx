'use client';

import { useMemo, useState } from 'react';

import { bypassNextImageOptimizer, normalizePublicAssetUrl } from '@/lib/remote-image';

import { CourseTextThumbnail } from '@/components/lms/CourseTextThumbnail';
import type { LearningTimeEstimate } from '@/lib/lms/learning-time-estimates';

interface CourseThumbnailProps {
  src?: string | null;
  title: string;
  /** Omit bottom margin when nested in dense layouts (e.g. enrolment cards). */
  compact?: boolean;
  category?: string | null;
  discipline?: string | null;
  priceLabel?: string | null;
  isFree?: boolean;
  moduleCount?: number | null;
  lessonCount?: number | null;
  level?: string | null;
  cecHoursLabel?: string | null;
  durationHours?: string | null;
  durationEstimate?: LearningTimeEstimate | null;
  shortDescription?: string | null;
  instructorName?: string | null;
  draft?: boolean;
}

export function CourseThumbnail({
  src,
  title,
  compact,
  category,
  discipline,
  priceLabel,
  isFree,
  moduleCount,
  lessonCount,
  level,
  cecHoursLabel,
  durationHours,
  durationEstimate,
  shortDescription,
  instructorName,
  draft,
}: CourseThumbnailProps) {
  const [backdropFailed, setBackdropFailed] = useState(false);
  // Reset the load-failed flag when the source changes so a new thumbnail
  // re-attempts instead of staying on the previous failure. Deriving the reset
  // during render (React's documented "adjust state on prop change" pattern) is
  // behaviour-identical to a reset-in-effect but avoids the extra commit pass.
  const [prevSrc, setPrevSrc] = useState(src);
  if (prevSrc !== src) {
    setPrevSrc(src);
    setBackdropFailed(false);
  }

  const resolvedSrc = useMemo(() => {
    const normalized = normalizePublicAssetUrl(src);
    if (!normalized) return null;
    if (normalized.startsWith('http://') || normalized.startsWith('https://')) {
      if (bypassNextImageOptimizer(normalized)) return normalized;
      return `/api/image-proxy?url=${encodeURIComponent(normalized)}`;
    }
    return normalized.startsWith('/') ? normalized : `/${normalized}`;
  }, [src]);

  const variant = compact ? 'card' : 'hero';
  const wrapClass = compact ? 'overflow-hidden rounded-lg' : 'mb-4 overflow-hidden rounded-lg';

  const backdrop =
    resolvedSrc && !backdropFailed ? resolvedSrc : undefined;

  return (
    <div className={wrapClass} style={{ border: '1px solid rgba(15,23,42,0.1)' }}>
      <div className="aspect-video">
        <CourseTextThumbnail
          variant={variant}
          title={title}
          category={category}
          discipline={discipline}
          priceLabel={priceLabel}
          isFree={isFree}
          moduleCount={moduleCount}
          lessonCount={lessonCount}
          level={level}
          cecHoursLabel={cecHoursLabel}
          durationHours={durationHours}
          durationEstimate={durationEstimate}
          shortDescription={shortDescription}
          instructorName={instructorName}
          draft={draft}
          backdropImageSrc={backdrop}
          backdropImageLoading="eager"
          backdropImageFetchPriority={compact ? 'auto' : 'high'}
          onBackdropImageError={() => setBackdropFailed(true)}
        />
      </div>
    </div>
  );
}
