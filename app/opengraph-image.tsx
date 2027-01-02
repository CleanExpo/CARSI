import { ImageResponse } from 'next/og';

import { FROM_IICRC_APPROVED_CEC_PROVIDER } from '@/lib/iicrc/approved-wording';
export const runtime = 'edge';

export const alt = 'CARSI — Professional Restoration Training';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image() {
  // The reversed wordmark for dark grounds (src/components/landing/carsi-logo.ts). ImageResponse
  // accepts an ArrayBuffer as src; the img type does not know that.
  const logo = (await fetch(new URL('../public/logo/dark-logo.png', import.meta.url)).then((res) =>
    res.arrayBuffer()
  )) as unknown as string;

  return new ImageResponse(
    <div
      style={{
        height: '100%',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        justifyContent: 'center',
        backgroundColor: '#0a0f1a',
        backgroundImage:
          'radial-gradient(ellipse 80% 50% at 50% 0%, rgba(36,144,237,0.15) 0%, transparent 50%)',
        padding: '60px 80px',
      }}
    >
      {/* Logo */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          marginBottom: '40px',
        }}
      >
        <img src={logo} width={199} height={56} alt="" />
      </div>

      {/* Headline */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          marginBottom: '32px',
        }}
      >
        <span
          style={{
            fontSize: '64px',
            fontWeight: 'bold',
            color: 'rgba(255,255,255,0.95)',
            lineHeight: 1.1,
            letterSpacing: '-0.03em',
          }}
        >
          Industry-leading training.
        </span>
        <span
          style={{
            fontSize: '64px',
            fontWeight: 'bold',
            color: '#2490ed',
            lineHeight: 1.1,
            letterSpacing: '-0.03em',
          }}
        >
          Available 24/7.
        </span>
      </div>

      {/* Subheadline */}
      <p
        style={{
          fontSize: '24px',
          color: 'rgba(255,255,255,0.5)',
          marginBottom: '48px',
          maxWidth: '700px',
          lineHeight: 1.4,
        }}
      >
        Restoration courses for healthcare, hospitality, government, mining and restoration
        professionals across Australia, {FROM_IICRC_APPROVED_CEC_PROVIDER}.
      </p>

      {/* Stats row */}
      <div
        style={{
          display: 'flex',
          gap: '48px',
        }}
      >
        {[
          { value: '91+', label: 'Courses' },
          { value: '6', label: 'Restoration Disciplines' },
          { value: '12+', label: 'Industries' },
          { value: '24/7', label: 'Online Access' },
        ].map((stat) => (
          <div key={stat.label} style={{ display: 'flex', flexDirection: 'column' }}>
            <span
              style={{
                fontSize: '36px',
                fontWeight: 'bold',
                color: '#2490ed',
              }}
            >
              {stat.value}
            </span>
            <span
              style={{
                fontSize: '14px',
                color: 'rgba(255,255,255,0.4)',
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
              }}
            >
              {stat.label}
            </span>
          </div>
        ))}
      </div>

      {/* Bottom accent line */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: '4px',
          background: 'linear-gradient(90deg, #146fc2 0%, #7cc4ff 100%)',
        }}
      />
    </div>,
    {
      ...size,
    }
  );
}
