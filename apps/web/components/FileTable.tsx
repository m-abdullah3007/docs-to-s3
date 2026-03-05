"use client";

import type { DriveFile } from "@docs-to-s3/shared/types";

interface FileTableProps {
  files: DriveFile[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleAll: () => void;
}

function formatSize(size?: string): string {
  if (!size) return "—";
  const bytes = parseInt(size);
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso?: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getMimeLabel(mimeType: string): string {
  const map: Record<string, string> = {
    "application/vnd.google-apps.document": "Google Doc",
    "application/vnd.google-apps.spreadsheet": "Google Sheet",
    "application/vnd.google-apps.presentation": "Google Slides",
    "application/pdf": "PDF",
    "image/jpeg": "JPG",
    "image/png": "PNG",
    "image/gif": "GIF",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX",
    "application/vnd.ms-excel": "XLS",
    "text/plain": "TXT",
    "text/csv": "CSV",
  };
  return map[mimeType] ?? mimeType.split("/")[1]?.toUpperCase() ?? "FILE";
}

export default function FileTable({
  files,
  selectedIds,
  onToggleSelect,
  onToggleAll,
}: FileTableProps) {
  const allSelected = files.length > 0 && selectedIds.size === files.length;

  if (files.length === 0) {
    return (
      <div className="bg-navy-800 rounded-xl border border-navy-500 p-12 text-center">
        <p className="text-gray-500 text-sm">No files loaded. Click &quot;Load from Drive&quot; to fetch documents.</p>
      </div>
    );
  }

  return (
    <div className="bg-navy-800 rounded-xl border border-navy-500 overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3 border-b border-navy-500">
        <span className="text-sm font-semibold text-gray-300">Files from Drive</span>
        <span className="text-xs text-gray-500">Total: {files.length} files</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-navy-500 text-gray-400 text-xs uppercase tracking-wider">
              <th className="px-4 py-3 w-10 text-center">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={onToggleAll}
                  className="accent-blue-500 w-4 h-4 cursor-pointer"
                />
              </th>
              <th className="px-4 py-3 text-left">File Name</th>
              <th className="px-4 py-3 text-left">Owner</th>
              <th className="px-4 py-3 text-left">Type</th>
              <th className="px-4 py-3 text-left">Modified</th>
              <th className="px-4 py-3 text-left">Size</th>
            </tr>
          </thead>
          <tbody>
            {files.map((file, i) => (
              <tr
                key={file.id}
                onClick={() => onToggleSelect(file.id)}
                className={`border-b border-navy-600 cursor-pointer transition ${
                  selectedIds.has(file.id)
                    ? "bg-blue-900/20"
                    : i % 2 === 0
                    ? "hover:bg-navy-700"
                    : "bg-navy-800/50 hover:bg-navy-700"
                }`}
              >
                <td className="px-4 py-3 text-center">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(file.id)}
                    onChange={() => onToggleSelect(file.id)}
                    onClick={(e) => e.stopPropagation()}
                    className="accent-blue-500 w-4 h-4 cursor-pointer"
                  />
                </td>
                <td className="px-4 py-3 text-gray-200 max-w-[280px] truncate">
                  {file.name}
                </td>
                <td className="px-4 py-3 text-gray-400 text-xs">{file.ownerEmail}</td>
                <td className="px-4 py-3">
                  <span className="px-2 py-0.5 bg-navy-600 rounded text-xs text-gray-300">
                    {getMimeLabel(file.mimeType)}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-400">{formatDate(file.modifiedTime)}</td>
                <td className="px-4 py-3 text-gray-400">{formatSize(file.size)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
