import Image from 'next/image';
import Link from 'next/link';

import { publicPathwayTarget } from '@/lib/iicrc-discipline-display';
import { getPageScene, type PageSceneKey } from '@/lib/marketing/page-scenes';

/** Photo by subject. The keys are routing codes and are never printed. */
const PHOTO_BY_SUBJECT: Record<string, PageSceneKey> = {
  WRT: 'closing',
  ASD: 'drying-office',
  AMRT: 'containment',
  FSRT: 'fire-check',
  OCT: 'contents',
  CCT: 'carpet-office',
  CRT: 'rug-wash',
};

interface LearningPathwayCardProps {
  pathway: {
    id: string;
    slug: string;
    title: string;
    description?: string | null;
    iicrc_discipline?: string | null;
    target_certification?: string | null;
    estimated_hours?: number | string | null;
  };
  courseCount?: number;
}

export function LearningPathwayCard({ pathway, courseCount }: LearningPathwayCardProps) {
  const hours =
    pathway.estimated_hours !== null && pathway.estimated_hours !== undefined
      ? parseFloat(String(pathway.estimated_hours))
      : null;

  const photo = getPageScene(
    PHOTO_BY_SUBJECT[pathway.iicrc_discipline?.trim().toUpperCase() ?? ''] ?? 'whole-job'
  );

  return (
    <Link
      href={`/pathways/${pathway.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-[#f1f5fa] transition-colors hover:bg-[#dcebfb] focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none"
    >
      <div className="relative aspect-[16/10] overflow-hidden">
        <Image
          src={photo.src}
          alt=""
          fill
          sizes="(min-width: 1024px) 30vw, (min-width: 640px) 46vw, 94vw"
          className="object-cover transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          style={{ objectPosition: photo.focus }}
        />
      </div>
      <div className="flex flex-1 flex-col p-7">
        <div className="mb-3 flex flex-wrap gap-x-4 text-[15px] font-semibold text-[#0f5fa8]">
          {typeof courseCount === 'number' ? (
            <span>
              {courseCount} course{courseCount !== 1 ? 's' : ''}
            </span>
          ) : null}
          {hours !== null && Number.isFinite(hours) ? <span>{hours}h estimated</span> : null}
        </div>
        <h3 className="font-[family-name:var(--font-display)] text-2xl leading-tight font-semibold tracking-[-0.015em] text-slate-950 group-hover:text-[#146fc2]">
          {pathway.title}
        </h3>
        {pathway.description ? (
          <p className="mt-3 line-clamp-3 text-[15px] leading-relaxed text-slate-600">
            {pathway.description}
          </p>
        ) : null}
        {publicPathwayTarget(pathway.target_certification) ? (
          <p className="mt-auto pt-5 text-sm text-slate-600">
            {publicPathwayTarget(pathway.target_certification)}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
