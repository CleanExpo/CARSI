'use client';

import { useState } from 'react';

import { cardSizedThumbnail, courseFallbackPhoto } from '@/lib/marketing/course-photo';

/** A course's photo: its own thumbnail, or a job photo of the subject when it has none. */
export function CoursePhoto({
  course,
  fallback,
  eager,
}: {
  course: { title: string; category?: string | null; thumbnail_url?: string | null };
  /** Stand-in photo picked for the whole list; defaults to the course's own subject. */
  fallback?: string;
  eager?: boolean;
}) {
  const own = course.thumbnail_url ? cardSizedThumbnail(course.thumbnail_url) : null;
  const [failed, setFailed] = useState<string | null>(null);

  return (
    // eslint-disable-next-line @next/next/no-img-element -- remote thumbnails skip the optimiser (src/lib/remote-image.ts)
    <img
      src={own && failed !== own ? own : (fallback ?? courseFallbackPhoto(course))}
      alt=""
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => own && setFailed(own)}
      className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
    />
  );
}
