"use client";

import type { ExportJob } from "@docs-to-s3/shared/types";

interface ExportProgressProps {
  status: ExportJob | null;
}

export default function ExportProgress({ status }: ExportProgressProps) {
  if (!status) return null;

  const { progress, processedFiles, totalFiles, failedFiles, failedDetails, status: jobStatus } = status;
  const pct = Math.round(progress);

  const statusColors: Record<string, string> = {
    pending: "text-yellow-400",
    active: "text-blue-400",
    completed: "text-emerald-400",
    failed: "text-red-400",
  };

  const barColors: Record<string, string> = {
    pending: "bg-yellow-500",
    active: "bg-blue-500",
    completed: "bg-emerald-500",
    failed: "bg-red-500",
  };

  return (
    <div className="bg-navy-800 rounded-xl border border-navy-500 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-gray-300">Export Progress</span>
        <span className={`text-xs font-medium uppercase tracking-wider ${statusColors[jobStatus] ?? "text-gray-400"}`}>
          {jobStatus}
        </span>
      </div>

      {/* Progress bar */}
      <div className="space-y-1">
        <div className="w-full bg-navy-600 rounded-full h-2.5">
          <div
            className={`h-2.5 rounded-full transition-all duration-500 ${barColors[jobStatus] ?? "bg-blue-500"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex justify-between text-xs text-gray-500">
          <span>{pct}%</span>
          <span>{processedFiles} / {totalFiles} files</span>
        </div>
      </div>

      {/* Stats row */}
      <div className="flex gap-6 text-sm">
        <div>
          <span className="text-gray-500 text-xs">Completed</span>
          <p className="text-emerald-400 font-semibold">{processedFiles}</p>
        </div>
        <div>
          <span className="text-gray-500 text-xs">Failed</span>
          <p className={failedFiles > 0 ? "text-red-400 font-semibold" : "text-gray-400 font-semibold"}>{failedFiles}</p>
        </div>
        <div>
          <span className="text-gray-500 text-xs">Total</span>
          <p className="text-gray-300 font-semibold">{totalFiles}</p>
        </div>
      </div>

      {/* Failed details */}
      {failedDetails && failedDetails.length > 0 && (
        <div className="space-y-1">
          <span className="text-xs text-red-400 font-medium">Failed Files</span>
          <div className="max-h-28 overflow-y-auto space-y-1">
            {failedDetails.map((f) => (
              <div key={f.fileId} className="flex gap-2 text-xs text-red-300 bg-red-900/20 rounded px-2 py-1">
                <span className="font-medium truncate">{f.fileName}</span>
                <span className="text-red-400 shrink-0">— {f.error}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
