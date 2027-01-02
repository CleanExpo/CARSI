'use client';

import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import { matchesDiscipline } from '@/components/lms/CourseGrid';
import { disciplineTabToParam } from '@/lib/catalogue/discipline-param';
import type { CourseListItem } from '@/lib/course-list-item';
import { TOPICS } from '@/lib/marketing/topics';

const NONE: ReadonlySet<string> = new Set();

/** Photo doors into the catalogue, one per subject, with the number of courses behind each. */
export function CourseTopicTiles({ courses }: { courses: CourseListItem[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 lg:auto-rows-[13.5rem] lg:grid-cols-6 lg:gap-4">
      {TOPICS.map((topic, i) => {
        const count = courses.filter((c) => matchesDiscipline(c, topic.tab, NONE)).length;
        return (
          <li
            key={topic.tab}
            className={`relative min-h-[11rem] overflow-hidden rounded-3xl bg-[#12263f] ${
              i === 0 ? 'col-span-2 min-h-[15rem] lg:row-span-2' : 'lg:col-span-2'
            }`}
          >
            <Link
              href={`/courses?discipline=${disciplineTabToParam(topic.tab)}#catalogue`}
              className="group absolute inset-0 rounded-3xl text-white focus-visible:ring-4 focus-visible:ring-[#ffb224] focus-visible:outline-none focus-visible:ring-inset"
            >
              <Image
                src={topic.photo}
                alt=""
                fill
                priority={i === 0}
                sizes="(min-width: 1024px) 32vw, 94vw"
                className="object-cover transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none"
                style={{ objectPosition: topic.focus }}
              />
              <span className="absolute inset-0 bg-gradient-to-t from-[#071426] via-[#071426]/45 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 md:p-6">
                <span>
                  <span
                    className={`block font-[family-name:var(--font-display)] leading-tight font-semibold tracking-[-0.01em] text-balance ${
                      i === 0 ? 'text-3xl md:text-4xl' : 'text-lg md:text-2xl'
                    }`}
                  >
                    {topic.label}
                  </span>
                  {count > 2 ? (
                    <span className="mt-1.5 block text-sm text-[#dce7f2]">{count} courses</span>
                  ) : null}
                </span>
                <ArrowUpRight
                  className="hidden h-6 w-6 shrink-0 transition group-hover:text-[#ffb224] sm:block"
                  aria-hidden
                />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
