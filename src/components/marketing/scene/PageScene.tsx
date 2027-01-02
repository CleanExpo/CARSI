import Image from 'next/image';

import { getPageScene, type PageSceneKey } from '@/lib/marketing/page-scenes';

/**
 * Photo scenes for public pages. Server components: every effect is a CSS scroll timeline
 * (see "PUBLIC PAGE SCENES" in globals.css), so they add no client JavaScript. Browsers without
 * scroll timelines, and readers who prefer reduced motion, get the finished still.
 */

/**
 * Full-screen photo behind a hero. Put it as the last child of the hero `<section>`: globals.css
 * sets the section to near full height, lays the copy over the photo and recolours it for dark.
 * `compact` is for pages whose form or table should show without much scrolling.
 */
export function HeroScene({ scene, compact }: { scene: PageSceneKey; compact?: boolean }) {
  const { src, alt, focus } = getPageScene(scene);
  return (
    <div className={`hero-scene ${compact ? 'hero-scene--compact' : ''}`}>
      <div className="hero-scene__frame">
        <Image
          src={src}
          alt={alt}
          fill
          priority
          sizes="100vw"
          className="hero-scene__image object-cover"
          style={{ objectPosition: focus }}
        />
      </div>
    </div>
  );
}

/** Full-width photo that opens from a rounded card to edge to edge as it scrolls into view. */
export function SceneBand({ scene, className = '' }: { scene: PageSceneKey; className?: string }) {
  const { src, alt } = getPageScene(scene);
  return (
    <div className={`scene-band ${className}`}>
      <div className="scene-band__frame">
        <Image src={src} alt={alt} fill sizes="100vw" className="scene-band__image object-cover" />
      </div>
    </div>
  );
}

/** Darkened photo behind a closing call to action. Decorative: the section's own text leads. */
export function SceneBackdrop({ scene }: { scene: PageSceneKey }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <Image
        src={getPageScene(scene).src}
        alt=""
        fill
        sizes="100vw"
        className="scene-drift object-cover"
      />
      <div className="absolute inset-0 bg-[#071426]/75" />
    </div>
  );
}
