import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

export function SectionHeading({ eyebrow, title, action, to = '/shop' }) {
  return (
    <div className="flex items-end justify-between gap-5">
      <div className="space-y-2">
        {eyebrow && <p className="store-eyebrow">{eyebrow}</p>}
        <h2 className="font-display text-3xl font-medium leading-tight tracking-tight text-ink sm:text-4xl lg:text-[42px]">
          {title}
        </h2>
      </div>
      {action && (
        <Link to={to} className="group inline-flex shrink-0 items-center gap-2 pb-1 text-[10px] font-semibold uppercase tracking-[.13em] text-cedar">
          {action}<ArrowUpRight size={14} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </Link>
      )}
    </div>
  );
}
