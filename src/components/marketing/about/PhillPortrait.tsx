import Image from 'next/image';

/** Phill McGurk's portrait, for pages where he is the trainer or the coach. */
export function PhillPortrait({ className = '' }: { className?: string }) {
  return (
    <div
      className={`relative aspect-[4/4.4] max-w-sm overflow-hidden rounded-[2rem] bg-[#c3d4e6] ${className}`}
    >
      <Image
        src="/board/phill-mcgurk.webp"
        alt="Portrait of Phill McGurk"
        fill
        sizes="(min-width: 1024px) 26vw, 90vw"
        className="object-cover object-bottom"
      />
    </div>
  );
}
