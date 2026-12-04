import { ArrowRight, CalendarDays } from "lucide-react";
import Link from "next/link";
import { formatWhen, STATUS_LABEL, STATUS_STYLE, TYPE_LABEL } from "./format";
import { SelectProgramButton } from "./SelectProgramButton";

export type ProgramSummary = {
  id: number;
  slug: string;
  title: string;
  shortDescription: string | null;
  coverImageUrl: string | null;
  type: string;
  status: string;
  startAt: Date | null;
  registrationOpen: boolean;
};

export function ProgramCard({ program }: { program: ProgramSummary }) {
  return (
    <div className="glass group flex flex-col overflow-hidden rounded-3xl transition hover:border-[var(--ii-accent-ink)]">
      <Link href={`/programs/${program.slug}`} className="flex flex-1 flex-col">
        {program.coverImageUrl && <img src={program.coverImageUrl} alt="" loading="lazy" className="h-40 w-full object-cover" />}
        <div className="flex flex-1 flex-col p-5 pb-4">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[.16em]">
            <span className={`rounded-full border px-2.5 py-1 ${STATUS_STYLE[program.status]}`}>{STATUS_LABEL[program.status]}</span>
            <span className="ii-text-subtle">{TYPE_LABEL[program.type] ?? program.type}</span>
          </div>
          <h3 className="ii-heading font-display mt-3 text-xl font-semibold leading-snug">{program.title}</h3>
          {program.shortDescription && <p className="ii-text-muted mt-2 line-clamp-3 text-sm leading-6">{program.shortDescription}</p>}
          <div className="ii-text-muted mt-auto flex items-center justify-between pt-5 text-sm">
            <span className="flex items-center gap-2"><CalendarDays className="ii-text-accent h-4 w-4" />{formatWhen(program.startAt)}</span>
            <ArrowRight className="ii-text-accent h-4 w-4 transition group-hover:translate-x-1" />
          </div>
        </div>
      </Link>
      <div className="px-5 pb-5">
        {program.registrationOpen
          ? <SelectProgramButton program={program} fullWidth />
          : <div className="ii-border ii-surface-subtle ii-text-subtle rounded-xl border px-4 py-3 text-center text-sm">{program.status === "COMPLETED" ? "Completed" : "Registration closed"}</div>}
      </div>
    </div>
  );
}
