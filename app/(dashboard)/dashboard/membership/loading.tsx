export default function MemberDashboardLoading() {
  return (
    <main className="learner-home -mx-4 animate-pulse px-4 pb-16 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
      <div className="mt-4 h-10 w-72 rounded-lg bg-slate-200" />
      <div className="mt-6 h-32 rounded-[1.25rem] bg-slate-200/80" />
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="h-64 rounded-[1.25rem] bg-slate-200/70" />
        <div className="h-64 rounded-[1.25rem] bg-slate-200/70" />
      </div>
      <div className="mt-6 h-48 rounded-[1.25rem] bg-slate-200/60" />
    </main>
  );
}
