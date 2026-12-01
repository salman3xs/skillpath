import Link from "next/link";

export default function HomePage() {
  return (
    <>
      <h1 className="text-3xl font-semibold">SkillPath</h1>
      <p className="text-slate-600">Five minutes a day towards the role you want.</p>
      <Link href="/app" className="rounded-lg bg-slate-900 px-4 py-3 text-center text-white">
        Get started
      </Link>
    </>
  );
}
