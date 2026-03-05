"use client";

interface FilterBarProps {
  search: string;
  onSearchChange: (v: string) => void;
  dateFrom: string;
  onDateFromChange: (v: string) => void;
  dateTo: string;
  onDateToChange: (v: string) => void;
  selectedTypes: string[];
  onTypeToggle: (ext: string) => void;
  onLoadFiles: () => void;
  onExport: () => void;
  loading: boolean;
  exporting: boolean;
  selectedCount: number;
}

const FILE_TYPE_GROUPS = [
  { label: "Documents", types: ["doc", "docx", "pdf", "txt"] },
  { label: "Spreadsheets", types: ["xls", "xlsx", "csv"] },
  { label: "Slides", types: ["ppt", "pptx"] },
  { label: "Images", types: ["jpg", "png", "gif"] },
];

export default function FilterBar({
  search,
  onSearchChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  selectedTypes,
  onTypeToggle,
  onLoadFiles,
  onExport,
  loading,
  exporting,
  selectedCount,
}: FilterBarProps) {
  return (
    <div className="bg-navy-800 rounded-xl border border-navy-500 p-5 space-y-5">
      {/* Top row: search + date + buttons */}
      <div className="flex flex-wrap gap-3 items-end">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs text-gray-400 mb-1">Search Files</label>
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by name..."
            className="w-full bg-navy-700 border border-navy-500 rounded-lg px-3 py-2 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500 transition"
          />
        </div>

        <div className="min-w-[150px]">
          <label className="block text-xs text-gray-400 mb-1">From Date</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => onDateFromChange(e.target.value)}
            className="w-full bg-navy-700 border border-navy-500 rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-blue-500 transition"
          />
        </div>

        <div className="min-w-[150px]">
          <label className="block text-xs text-gray-400 mb-1">To Date</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => onDateToChange(e.target.value)}
            className="w-full bg-navy-700 border border-navy-500 rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-blue-500 transition"
          />
        </div>

        <button
          onClick={onLoadFiles}
          disabled={loading}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-900 disabled:cursor-not-allowed rounded-lg text-sm font-medium text-white transition"
        >
          {loading ? "Loading..." : "Load from Drive"}
        </button>

        <button
          onClick={onExport}
          disabled={exporting || selectedCount === 0}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-900 disabled:cursor-not-allowed rounded-lg text-sm font-medium text-white transition"
        >
          {exporting ? "Exporting..." : `Export to S3 (${selectedCount})`}
        </button>
      </div>

      {/* File type chips */}
      <div className="space-y-3">
        <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">File Types</span>
        <div className="space-y-2">
          {FILE_TYPE_GROUPS.map((group) => (
            <div key={group.label} className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-gray-500 w-24">{group.label}</span>
              {group.types.map((ext) => (
                <button
                  key={ext}
                  onClick={() => onTypeToggle(ext)}
                  className={`px-3 py-1 rounded-md text-xs font-medium border transition ${
                    selectedTypes.includes(ext)
                      ? "bg-blue-600 border-blue-500 text-white"
                      : "bg-navy-700 border-navy-500 text-gray-400 hover:border-blue-500 hover:text-gray-200"
                  }`}
                >
                  {ext}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
