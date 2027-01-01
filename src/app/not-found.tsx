import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto my-20 max-w-md rounded-lg border border-[#2E2E34] bg-[#18181B] p-6 text-center">
      <p className="font-mono text-xs uppercase tracking-wider text-[#F59E0B]">
        404
      </p>
      <h1 className="mt-2 font-display text-2xl font-semibold text-[#F4F4F5]">
        Route not found
      </h1>
      <p className="mt-2 text-sm text-[#A1A1AA]">
        Return to the ruleforge Audit Studio to inspect coding-agent instruction files.
      </p>
      <Link href="/" className="rf-btn rf-btn-primary mt-5 inline-flex">
        Back to Audit Studio
      </Link>
    </div>
  );
}
