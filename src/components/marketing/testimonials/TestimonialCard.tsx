import { PANEL_WHITE } from '@/components/marketing/page/PageSection';

export interface Testimonial {
  name: string;
  company: string;
  quote: string;
  featured?: boolean;
}

function StarRow() {
  return (
    <div className="flex gap-0.5" role="img" aria-label="5 out of 5 stars">
      {Array.from({ length: 5 }).map((_, i) => (
        <svg
          key={i}
          className="h-4 w-4 text-[#146fc2]"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
}

export function TestimonialCard({ testimonial }: { testimonial: Testimonial }) {
  return (
    <figure className={`break-inside-avoid ${PANEL_WHITE}`}>
      <StarRow />
      <blockquote className="mt-5 text-[17px] leading-relaxed text-slate-800">
        &ldquo;{testimonial.quote}&rdquo;
      </blockquote>
      <figcaption className="mt-6 text-[15px]">
        <p className="font-semibold text-slate-950">{testimonial.name}</p>
        <p className="mt-0.5 text-slate-600">{testimonial.company}</p>
      </figcaption>
    </figure>
  );
}
