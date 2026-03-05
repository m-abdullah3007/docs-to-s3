"use client";

import { useState, useEffect } from "react";
import { gql, useQuery, useMutation } from "@apollo/client";

const LIST_SLACK_CHANNELS = gql`
  query ListSlackChannels {
    listSlackChannels {
      id
      name
      isPrivate
      memberCount
      topic
    }
  }
`;

const START_SLACK_EXPORT = gql`
  mutation StartSlackExport($channelIds: [ID!]!, $startDate: String!, $endDate: String!) {
    startSlackExport(channelIds: $channelIds, startDate: $startDate, endDate: $endDate) {
      jobGroupId
      status
      totalFiles
    }
  }
`;

const GET_SLACK_EXPORT_STATUS = gql`
  query GetSlackExportStatus($jobGroupId: ID!) {
    getSlackExportStatus(jobGroupId: $jobGroupId) {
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

interface SlackChannel {
  id: string;
  name: string;
  isPrivate: boolean;
  memberCount: number;
  topic: string;
}

interface StoredSlackExport {
  jobGroupId: string;
  startedAt: string;
  channels: number;
  dateRange: string;
  status: string;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function sevenDaysAgo(): string {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  return d.toISOString().slice(0, 10);
}

export default function SlackTab() {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [startDate, setStartDate] = useState(sevenDaysAgo());
  const [endDate, setEndDate] = useState(today());
  const [search, setSearch] = useState("");
  const [slackExports, setSlackExports] = useState<StoredSlackExport[]>([]);
  const [activeJobGroupId, setActiveJobGroupId] = useState<string | null>(null);

  const { data, loading, error, refetch } = useQuery(LIST_SLACK_CHANNELS);
  const [startExport, { loading: exporting, data: exportData, error: exportError }] =
    useMutation(START_SLACK_EXPORT);

  const { data: statusData } = useQuery(GET_SLACK_EXPORT_STATUS, {
    variables: { jobGroupId: activeJobGroupId },
    skip: !activeJobGroupId,
    pollInterval: 3000,
  });

  // When export completes, update status
  useEffect(() => {
    if (!statusData?.getSlackExportStatus) return;
    const s = statusData.getSlackExportStatus;
    if (s.status === "completed" || s.status === "failed") {
      setSlackExports((prev) =>
        prev.map((e) =>
          e.jobGroupId === s.jobGroupId ? { ...e, status: s.status } : e
        )
      );
      if (s.status === "completed" || s.status === "failed") {
        setActiveJobGroupId(null);
      }
    } else {
      setSlackExports((prev) =>
        prev.map((e) =>
          e.jobGroupId === s.jobGroupId ? { ...e, status: s.status } : e
        )
      );
    }
  }, [statusData]);

  // When mutation returns, update optimistic entry
  useEffect(() => {
    if (!exportData?.startSlackExport) return;
    const { jobGroupId } = exportData.startSlackExport;
    setSlackExports((prev) =>
      prev.map((e) =>
        e.status === "enqueuing" ? { ...e, jobGroupId, status: "active" } : e
      )
    );
    setActiveJobGroupId(jobGroupId);
  }, [exportData]);

  // Remove optimistic entry on error
  useEffect(() => {
    if (!exportError) return;
    setSlackExports((prev) => prev.filter((e) => e.status !== "enqueuing"));
  }, [exportError]);

  const channels: SlackChannel[] = data?.listSlackChannels ?? [];
  const filtered = channels.filter((ch) =>
    ch.name.toLowerCase().includes(search.toLowerCase())
  );

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (selectedIds.size === filtered.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((c) => c.id)));
    }
  }

  async function handleExport() {
    if (selectedIds.size === 0 || exporting) return;
    const channelIds = Array.from(selectedIds);

    // Optimistic entry
    const optimistic: StoredSlackExport = {
      jobGroupId: `enqueuing-${Date.now()}`,
      startedAt: new Date().toISOString(),
      channels: channelIds.length,
      dateRange: `${startDate} → ${endDate}`,
      status: "enqueuing",
    };
    setSlackExports((prev) => [optimistic, ...prev]);
    setSelectedIds(new Set());

    await startExport({ variables: { channelIds, startDate, endDate } });
  }

  const activeExport = activeJobGroupId
    ? slackExports.find((e) => e.jobGroupId === activeJobGroupId)
    : null;
  const activeStatus = statusData?.getSlackExportStatus;

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="bg-[#1a2236] rounded-xl p-5 flex flex-wrap gap-4 items-end">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs text-gray-400 mb-1">Search channels</label>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="#channel-name"
            className="w-full bg-[#0f1624] border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Start date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="bg-[#0f1624] border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">End date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="bg-[#0f1624] border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-blue-500"
          />
        </div>
        <button
          onClick={() => refetch()}
          className="px-4 py-2 bg-[#0f1624] border border-gray-700 text-gray-300 rounded-lg text-sm hover:border-blue-500 hover:text-blue-400 transition-colors"
        >
          Refresh
        </button>
        <button
          onClick={handleExport}
          disabled={selectedIds.size === 0 || exporting}
          className={`px-5 py-2 rounded-lg text-sm font-medium transition-colors ${
            selectedIds.size > 0 && !exporting
              ? "bg-green-600 hover:bg-green-500 text-white"
              : "bg-gray-700 text-gray-500 cursor-not-allowed"
          }`}
        >
          {exporting ? "Enqueuing..." : `Export to S3 (${selectedIds.size})`}
        </button>
      </div>

      {/* Active export progress */}
      {activeStatus && (activeStatus.status === "active" || activeStatus.status === "pending") && (
        <div className="bg-[#1a2236] rounded-xl p-5">
          <div className="flex justify-between text-sm text-gray-300 mb-2">
            <span>Exporting Slack messages…</span>
            <span>{activeStatus.processedFiles} / {activeStatus.totalFiles} days</span>
          </div>
          <div className="w-full bg-gray-700 rounded-full h-2">
            <div
              className="bg-green-500 h-2 rounded-full transition-all"
              style={{ width: `${activeStatus.progress}%` }}
            />
          </div>
          {activeStatus.failedFiles > 0 && (
            <p className="text-red-400 text-xs mt-1">{activeStatus.failedFiles} failed</p>
          )}
        </div>
      )}

      {/* Channel table */}
      <div className="bg-[#1a2236] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-700 flex justify-between items-center">
          <h2 className="text-sm font-semibold text-gray-200">
            Slack Channels
            {!loading && <span className="ml-2 text-gray-400">({filtered.length})</span>}
          </h2>
        </div>

        {loading && (
          <div className="px-5 py-8 text-center text-gray-400 text-sm">
            Loading channels…
          </div>
        )}

        {error && (
          <div className="px-5 py-8 text-center text-red-400 text-sm">
            {error.message}
          </div>
        )}

        {!loading && !error && (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-700 text-gray-400 text-xs uppercase">
                <th className="px-4 py-3 text-left w-10">
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && selectedIds.size === filtered.length}
                    onChange={toggleAll}
                    className="accent-blue-500"
                  />
                </th>
                <th className="px-4 py-3 text-left">Channel</th>
                <th className="px-4 py-3 text-left">Type</th>
                <th className="px-4 py-3 text-left">Members</th>
                <th className="px-4 py-3 text-left">Topic</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((ch) => (
                <tr
                  key={ch.id}
                  onClick={() => toggleSelect(ch.id)}
                  className={`border-b border-gray-800 cursor-pointer transition-colors ${
                    selectedIds.has(ch.id)
                      ? "bg-blue-900/20"
                      : "hover:bg-[#0f1624]"
                  }`}
                >
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(ch.id)}
                      onChange={() => toggleSelect(ch.id)}
                      className="accent-blue-500"
                    />
                  </td>
                  <td className="px-4 py-3 text-gray-200 font-medium">#{ch.name}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-medium ${
                        ch.isPrivate
                          ? "bg-yellow-900/30 text-yellow-400"
                          : "bg-blue-900/30 text-blue-400"
                      }`}
                    >
                      {ch.isPrivate ? "Private" : "Public"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-400">{ch.memberCount}</td>
                  <td className="px-4 py-3 text-gray-400 max-w-[300px] truncate">
                    {ch.topic || "—"}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-gray-500 text-sm">
                    No channels found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Export history */}
      {slackExports.length > 0 && (
        <div className="bg-[#1a2236] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-700">
            <h2 className="text-sm font-semibold text-gray-200">Slack Export History</h2>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-700 text-gray-400 text-xs uppercase">
                <th className="px-4 py-3 text-left">Job ID</th>
                <th className="px-4 py-3 text-left">Started</th>
                <th className="px-4 py-3 text-left">Channels</th>
                <th className="px-4 py-3 text-left">Date Range</th>
                <th className="px-4 py-3 text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {slackExports.map((e) => (
                <tr key={e.jobGroupId} className="border-b border-gray-800">
                  <td className="px-4 py-3 text-gray-400 font-mono text-xs">
                    {e.jobGroupId.startsWith("enqueuing-")
                      ? "Enqueuing…"
                      : e.jobGroupId.slice(0, 8) + "…"}
                  </td>
                  <td className="px-4 py-3 text-gray-400">
                    {new Date(e.startedAt).toLocaleTimeString()}
                  </td>
                  <td className="px-4 py-3 text-gray-300">{e.channels}</td>
                  <td className="px-4 py-3 text-gray-400 text-xs">{e.dateRange}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-medium ${
                        e.status === "completed"
                          ? "bg-green-900/30 text-green-400"
                          : e.status === "failed"
                          ? "bg-red-900/30 text-red-400"
                          : e.status === "enqueuing"
                          ? "bg-gray-700 text-gray-400"
                          : "bg-blue-900/30 text-blue-400"
                      }`}
                    >
                      {e.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
