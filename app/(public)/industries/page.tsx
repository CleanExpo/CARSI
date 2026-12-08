import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

import { BreadcrumbSchema } from '@/components/seo/JsonLd';
import { IndustriesHubRoleBridge } from '@/components/marketing/IndustriesHubRoleBridge';
import { industryHubCards } from '@/lib/marketing/industry-hub';
import { industryHubSupplementalCards } from '@/lib/marketing/industry-hub-supplemental';
import { getPublicSiteUrl } from '@/lib/env/public-url';

import {
  FROM_IICRC_APPROVED_CEC_PROVIDER,
  IICRC_APPROVED_CEC_PROVIDER,
} from '@/lib/iicrc/approved-wording';

const industryCount = industryHubCards.length + industryHubSupplementalCards.length;
const siteUrl = getPublicSiteUrl();

export const metadata: Metadata = {
  title: 'Industry Training Solutions',
  description: `Restoration training for ${industryCount} industries across Australia, ${FROM_IICRC_APPROVED_CEC_PROVIDER}. Sector-specific restoration courses with verifiable credentials for healthcare, hospitality, mining, plumbing, NDIS, real estate, and more.`,
  alternates: { canonical: `${siteUrl}/industries` },
};

export default function IndustriesPage() {
  return (
    <main className="min-h-screen" style={{ background: '#060a14' }}>
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: '/' },
          { name: 'Industries', url: '/industries' },
        ]}
      />
      <div className="mesh-bg" aria-hidden="true">
        <div className="mesh-blob mesh-blob-1" />
        <div className="mesh-blob mesh-blob-2" />
      </div>

      <div className="relative z-10">
        <section className="mx-auto max-w-6xl px-6 pt-20 pb-12">
          <p
            className="mb-2 text-xs tracking-wide uppercase"
            style={{ color: 'rgba(255,255,255,0.3)' }}
          >
            Industry Solutions
          </p>
          <h1
            className="mb-4 text-4xl font-bold tracking-tight"
            style={{ color: 'rgba(255,255,255,0.95)' }}
          >
            Industry Training Solutions
          </h1>
          <p
            className="max-w-2xl text-lg leading-relaxed"
            style={{ color: 'rgba(255,255,255,0.5)' }}
          >
            Restoration training for {industryCount} industries across Australia, from an{' '}
            {IICRC_APPROVED_CEC_PROVIDER}. Each pathway uses CARSI course areas, verifiable
            credentials, and CEC hours only where the IICRC has approved the course.
          </p>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-20">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {industryHubCards.map((industry) => (
              <Link
                key={industry.slug}
                href={`/industries/${industry.slug}`}
                className="group rounded-lg p-6 transition-all duration-200 hover:-translate-y-1"
                style={{
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <div
                  className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg"
                  style={{
                    background: `${industry.color}15`,
                    border: `1px solid ${industry.color}30`,
                  }}
                >
                  <industry.Icon className="h-5 w-5" style={{ color: industry.color }} />
                </div>

                <h2
                  className="mb-2 text-lg font-semibold transition-colors duration-150 group-hover:text-white"
                  style={{ color: 'rgba(255,255,255,0.9)' }}
                >
                  {industry.label}
                  <ArrowRight
                    className="ml-2 inline h-4 w-4 opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                    style={{ color: '#2490ed' }}
                  />
                </h2>

                <p
                  className="mb-4 text-sm leading-relaxed"
                  style={{ color: 'rgba(255,255,255,0.45)' }}
                >
                  {industry.description}
                </p>

                <div className="flex flex-wrap gap-1.5">
                  {industry.areas.map((area) => (
                    <span
                      key={area}
                      className="rounded px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        background: 'rgba(36,144,237,0.1)',
                        color: '#2490ed',
                        border: '1px solid rgba(36,144,237,0.2)',
                      }}
                    >
                      {area}
                    </span>
                  ))}
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-16">
          <p
            className="mb-2 text-xs tracking-wide uppercase"
            style={{ color: 'rgba(255,255,255,0.3)' }}
          >
            Specialist sectors
          </p>
          <h2 className="mb-6 text-2xl font-bold" style={{ color: 'rgba(255,255,255,0.9)' }}>
            Additional industries in the catalogue
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {industryHubSupplementalCards.map((industry) => (
              <Link
                key={industry.slug}
                href={`/industries/${industry.slug}`}
                className="group rounded-lg p-5 transition-all duration-200 hover:-translate-y-1"
                style={{
                  background: 'rgba(255,255,255,0.02)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <div
                  className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg"
                  style={{
                    background: `${industry.color}15`,
                    border: `1px solid ${industry.color}30`,
                  }}
                >
                  <industry.Icon className="h-4 w-4" style={{ color: industry.color }} />
                </div>
                <h3
                  className="text-base font-semibold transition-colors duration-150 group-hover:text-white"
                  style={{ color: 'rgba(255,255,255,0.85)' }}
                >
                  {industry.label}
                </h3>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.45)' }}>
                  {industry.description}
                </p>
              </Link>
            ))}
          </div>
        </section>

        <IndustriesHubRoleBridge />

        <section className="px-6 py-16" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="mb-4 text-2xl font-bold" style={{ color: 'rgba(255,255,255,0.95)' }}>
              Not sure which pathway?
            </h2>
            <p className="mb-6 text-sm" style={{ color: 'rgba(255,255,255,0.5)' }}>
              Browse all courses by CARSI course area or contact us for guidance.
            </p>
            <div className="flex justify-center gap-3">
              <Link
                href="/courses"
                className="inline-flex items-center gap-2 rounded-md px-6 py-2.5 text-sm font-medium text-white transition-opacity duration-150 hover:opacity-90"
                style={{ background: '#a85500' }}
              >
                Browse All Courses
              </Link>
              <Link
                href="/pathways"
                className="inline-flex items-center gap-2 rounded-md px-6 py-2.5 text-sm font-medium transition-colors duration-150 hover:text-white"
                style={{
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: 'rgba(255,255,255,0.7)',
                }}
              >
                View Pathways
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
