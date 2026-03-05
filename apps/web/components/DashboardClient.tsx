"use client";

import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import { ApolloClient, InMemoryCache, ApolloProvider, HttpLink, useLazyQuery, useMutation, useQuery } from "@apollo/client";
import { gql } from "@apollo/client";
import FilterBar from "@/components/FilterBar";
import FileTable from "@/components/FileTable";
import ExportProgress from "@/components/ExportProgress";
import SlackTab from "@/components/SlackTab";
import type { DriveFile, ExportJob } from "@docs-to-s3/shared/types";

const apolloClient = new ApolloClient({
  link: new HttpLink({ uri: "/api/graphql" }),
  cache: new InMemoryCache(),
});

const LIST_FILES = gql`
  query ListDriveFiles($pageSize: Int) {
    listDriveFiles(pageSize: $pageSize) {
      files {
        id
        name
        mimeType
        size
        modifiedTime
        ownerEmail
      }
      totalCount
    }
  }
`;

const START_EXPORT = gql`
  mutation StartExport($files: [ExportFileInput!]!, $batchSize: Int) {
    startExport(files: $files, batchSize: $batchSize) {
      jobGroupId
      status
      totalFiles
      processedFiles
      failedFiles
      progress
    }
  }
`;

const GET_STATUS = gql`
  query GetExportStatus($jobGroupId: ID!) {
    getExportStatus(jobGroupId: $jobGroupId) {
      jobGroupId
      status
      totalFiles
      processedFiles
      failedFiles
      progress
      failedDetails {
        fileId
        fileName
        error
      }
    }
  }
`;

const MIME_EXT_MAP: Record<string, string> = {
  // Google-native formats
  "application/vnd.google-apps.document": "docx",
  "application/vnd.google-apps.spreadsheet": "xlsx",
  "application/vnd.google-apps.presentation": "pptx",
  "application/vnd.google-apps.form": "zip",
  // Microsoft Word
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  // Microsoft Excel
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  // Microsoft PowerPoint
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  // Common
  "application/pdf": "pdf",
  "text/plain": "txt",
  "text/csv": "csv",
  // Images
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
};

function getFileExt(mimeType: string): string {
  return MIME_EXT_MAP[mimeType] ?? mimeType.split("/")[1] ?? "file";
}

interface StoredExport {
  jobGroupId: string;
  startedAt: string;
  totalFiles: number;
  status: string;
}

type Tab = "files" | "exports" | "queue" | "slack";

export default function DashboardClient() {
  return (
    <ApolloProvider client={apolloClient}>
      <Dashboard />
    </ApolloProvider>
  );
}

function Dashboard() {
  const [activeTab, setActiveTab] = useState<Tab>("files");
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [jobGroupId, setJobGroupId] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<ExportJob | null>(null);
  const [exportHistory, setExportHistory] = useState<StoredExport[]>([]);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  // Load export history from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem("docs-to-s3:export-history");
      if (stored) setExportHistory(JSON.parse(stored));
    } catch {}
  }, []);

  const filteredFiles = useMemo(() => {
    return files.filter((f) => {
      if (search && !f.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (dateFrom && f.modifiedTime && f.modifiedTime < dateFrom) return false;
      if (dateTo && f.modifiedTime && f.modifiedTime > dateTo + "T23:59:59Z") return false;
      if (selectedTypes.length > 0 && !selectedTypes.includes(getFileExt(f.mimeType))) return false;
      return true;
    });
  }, [files, search, dateFrom, dateTo, selectedTypes]);

  const [loadFiles, { loading, data: filesData }] = useLazyQuery(LIST_FILES);

  useEffect(() => {
    if (filesData) {
      setFiles(filesData.listDriveFiles.files);
      setSelectedIds(new Set());
    }
  }, [filesData]);

  const [startExport, { loading: exporting, data: exportData, error: exportError }] = useMutation(START_EXPORT);

  useEffect(() => {
    if (exportData) {
      // Replace the "enqueuing" optimistic entry with the real jobGroupId
      setExportHistory((prev) => {
        const next = prev.map((e) =>
          e.status === "enqueuing"
            ? { ...e, jobGroupId: exportData.startExport.jobGroupId, status: "active" }
            : e
        );
        try { localStorage.setItem("docs-to-s3:export-history", JSON.stringify(next)); } catch {}
        return next;
      });
      setJobGroupId(exportData.startExport.jobGroupId);
      setExportStatus(exportData.startExport);
    }
  }, [exportData]);

  useEffect(() => {
    if (exportError) {
      // Remove the optimistic entry if the mutation failed
      setExportHistory((prev) => {
        const next = prev.filter((e) => e.status !== "enqueuing");
        try { localStorage.setItem("docs-to-s3:export-history", JSON.stringify(next)); } catch {}
        return next;
      });
    }
  }, [exportError]);

  const { refetch: refetchStatus, data: statusData } = useQuery(GET_STATUS, {
    variables: { jobGroupId: jobGroupId ?? "" },
    skip: !jobGroupId,
  });

  useEffect(() => {
    if (statusData) {
      const updated = statusData.getExportStatus;
      setExportStatus(updated);
      // Update history entry with final status
      if (updated.status === "completed" || updated.status === "failed") {
        setExportHistory((prev) => {
          const next = prev.map((e) =>
            e.jobGroupId === updated.jobGroupId ? { ...e, status: updated.status } : e
          );
          try { localStorage.setItem("docs-to-s3:export-history", JSON.stringify(next)); } catch {}
          return next;
        });
      }
    }
  }, [statusData]);

  useEffect(() => {
    if (!jobGroupId) return;
    if (exportStatus?.status === "completed" || exportStatus?.status === "failed") {
      if (pollingRef.current) clearInterval(pollingRef.current);
      return;
    }
    pollingRef.current = setInterval(() => refetchStatus(), 3000);
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [jobGroupId, exportStatus?.status, refetchStatus]);

  const handleTypeToggle = useCallback((ext: string) => {
    setSelectedTypes((prev) =>
      prev.includes(ext) ? prev.filter((t) => t !== ext) : [...prev, ext]
    );
  }, []);

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const handleToggleAll = useCallback(() => {
    setSelectedIds((prev) =>
      prev.size === filteredFiles.length
        ? new Set()
        : new Set(filteredFiles.map((f) => f.id))
    );
  }, [filteredFiles]);

  const handleExport = useCallback(() => {
    const toExport = filteredFiles.filter((f) => selectedIds.has(f.id));
    if (toExport.length === 0) return;

    // Optimistic history entry — visible immediately in Export History tab
    const optimisticEntry: StoredExport = {
      jobGroupId: `enqueuing-${Date.now()}`,
      startedAt: new Date().toISOString(),
      totalFiles: toExport.length,
      status: "enqueuing",
    };
    setExportHistory((prev) => {
      const updated = [optimisticEntry, ...prev].slice(0, 50);
      try { localStorage.setItem("docs-to-s3:export-history", JSON.stringify(updated)); } catch {}
      return updated;
    });

    setSelectedIds(new Set());
    setExportStatus(null);
    setJobGroupId(null);
    startExport({
      variables: {
        files: toExport.map((f) => ({
          id: f.id,
          name: f.name,
          mimeType: f.mimeType,
          ownerEmail: f.ownerEmail,
        })),
      },
    });
  }, [filteredFiles, selectedIds, startExport]);

  const TABS: { id: Tab; label: string }[] = [
    { id: "files", label: "Files" },
    { id: "exports", label: "Export History" },
    { id: "slack", label: "Slack" },
    { id: "queue", label: "Queue Monitor" },
  ];

  return (
    <div className="min-h-screen bg-[#0d1117]">
      {/* Header */}
      <header className="bg-[#161b22] border-b border-[#30363d] px-6 py-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-white tracking-tight">Docs to S3</h1>
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center text-sm font-semibold text-white">
            A
          </div>
          <div className="text-right">
            <p className="text-sm font-medium text-gray-200">Admin</p>
            <p className="text-xs text-gray-500">muhammad-abdullah@ontoolhub.com</p>
          </div>
        </div>
      </header>

      {/* Tab navigation */}
      <nav className="bg-[#161b22] border-b border-[#30363d] px-6">
        <div className="flex max-w-7xl mx-auto">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-5 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? "border-blue-500 text-blue-400"
                  : "border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500"
              }`}
            >
              {tab.label}
              {tab.id === "exports" && exportHistory.length > 0 && (
                <span className="ml-2 px-1.5 py-0.5 rounded-full text-xs bg-[#30363d] text-gray-400">
                  {exportHistory.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {/* Tab content */}
      <main className="max-w-7xl mx-auto px-6 py-6">
        {activeTab === "files" && (
          <div className="space-y-5">
            <FilterBar
              search={search}
              onSearchChange={setSearch}
              dateFrom={dateFrom}
              onDateFromChange={setDateFrom}
              dateTo={dateTo}
              onDateToChange={setDateTo}
              selectedTypes={selectedTypes}
              onTypeToggle={handleTypeToggle}
              onLoadFiles={() => loadFiles({ variables: { pageSize: 100 } })}
              onExport={handleExport}
              loading={loading}
              exporting={exporting}
              selectedCount={selectedIds.size}
            />
            {exportStatus && <ExportProgress status={exportStatus} />}
            <FileTable
              files={filteredFiles}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onToggleAll={handleToggleAll}
            />
          </div>
        )}

        {activeTab === "exports" && (
          <ExportHistoryTab history={exportHistory} activeJobGroupId={jobGroupId} activeStatus={exportStatus} />
        )}

        {activeTab === "slack" && <SlackTab />}

        {activeTab === "queue" && <QueueMonitorTab />}
      </main>
    </div>
  );
}

function ExportHistoryTab({
  history,
  activeJobGroupId,
  activeStatus,
}: {
  history: StoredExport[];
  activeJobGroupId: string | null;
  activeStatus: ExportJob | null;
}) {
  if (history.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-gray-500">
        <svg className="w-12 h-12 mb-4 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        <p className="text-sm">No exports yet. Go to the Files tab to start an export.</p>
      </div>
    );
  }

  const statusColor = (status: string) => {
    if (status === "completed") return "text-emerald-400 bg-emerald-400/10";
    if (status === "failed") return "text-red-400 bg-red-400/10";
    if (status === "active") return "text-blue-400 bg-blue-400/10";
    if (status === "enqueuing") return "text-yellow-400 bg-yellow-400/10";
    return "text-gray-400 bg-gray-400/10";
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-gray-200">Export History</h2>
        <span className="text-xs text-gray-500">{history.length} export{history.length !== 1 ? "s" : ""}</span>
      </div>

      <div className="bg-[#161b22] border border-[#30363d] rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#30363d]">
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Job ID</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Started</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Files</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Status</th>
              {activeJobGroupId && <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Progress</th>}
            </tr>
          </thead>
          <tbody>
            {history.map((entry, i) => {
              const isActive = entry.jobGroupId === activeJobGroupId;
              const liveStatus = isActive && activeStatus ? activeStatus.status : entry.status;
              const liveProgress = isActive && activeStatus ? activeStatus.progress : null;
              return (
                <tr key={entry.jobGroupId} className={`border-b border-[#30363d] last:border-0 ${isActive ? "bg-blue-500/5" : i % 2 === 0 ? "" : "bg-white/[0.02]"}`}>
                  <td className="px-4 py-3 font-mono text-xs text-gray-400">
                    {entry.jobGroupId.slice(0, 8)}…
                  </td>
                  <td className="px-4 py-3 text-gray-300">
                    {new Date(entry.startedAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-gray-300">{entry.totalFiles}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor(liveStatus)}`}>
                      {liveStatus}
                    </span>
                  </td>
                  {activeJobGroupId && (
                    <td className="px-4 py-3">
                      {isActive && liveProgress !== null ? (
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-[#30363d] rounded-full overflow-hidden w-24">
                            <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${liveProgress}%` }} />
                          </div>
                          <span className="text-xs text-gray-400">{Math.round(liveProgress)}%</span>
                        </div>
                      ) : (
                        <span className="text-xs text-gray-600">—</span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function QueueMonitorTab() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-semibold text-gray-200 mb-1">Queue Monitor</h2>
        <p className="text-sm text-gray-400">View and manage BullMQ jobs via Bull Board.</p>
      </div>

      <div className="bg-[#161b22] border border-[#30363d] rounded-xl p-6 flex flex-col items-start gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#1c2129] border border-[#30363d] flex items-center justify-center">
            <svg className="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-medium text-gray-200">Bull Board UI</p>
            <p className="text-xs text-gray-500">Queue: s3-upload · Port 3001</p>
          </div>
        </div>

        <div className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg p-3 font-mono text-xs text-gray-400">
          http://localhost:3001/queues
        </div>

        <a
          href="http://localhost:3001/queues"
          target="_blank"
          rel="noopener noreferrer"
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-sm font-medium text-white transition flex items-center gap-2"
        >
          Open Bull Board
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
          </svg>
        </a>

        <div className="w-full border-t border-[#30363d] pt-4 space-y-2 text-xs text-gray-500">
          <p className="font-medium text-gray-400">What you can do in Bull Board:</p>
          <ul className="space-y-1 list-disc list-inside">
            <li>View all jobs — waiting, active, completed, failed</li>
            <li>Inspect job data and error details</li>
            <li>Retry failed jobs individually or in bulk</li>
            <li>Clean old completed/failed jobs</li>
            <li>Pause or resume the queue</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
