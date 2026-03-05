export const typeDefs = `#graphql
  type DriveFile {
    id: ID!
    name: String!
    mimeType: String!
    size: String
    modifiedTime: String
    ownerEmail: String!
  }

  type DriveFilesResult {
    files: [DriveFile!]!
    nextPageToken: String
    totalCount: Int!
  }

  type FailedFile {
    fileId: ID!
    fileName: String!
    error: String!
  }

  type ExportStatus {
    jobGroupId: ID!
    status: String!
    totalFiles: Int!
    processedFiles: Int!
    failedFiles: Int!
    progress: Float!
    failedDetails: [FailedFile!]
  }

  type SlackChannel {
    id: ID!
    name: String!
    isPrivate: Boolean!
    memberCount: Int!
    topic: String!
    purpose: String!
  }

  input ExportFileInput {
    id: ID!
    name: String!
    mimeType: String!
    ownerEmail: String!
  }

  type Query {
    listDriveFiles(pageSize: Int, pageToken: String): DriveFilesResult!
    getExportStatus(jobGroupId: ID!): ExportStatus!
    listSlackChannels: [SlackChannel!]!
    getSlackExportStatus(jobGroupId: ID!): ExportStatus!
  }

  type Mutation {
    startExport(files: [ExportFileInput!]!, batchSize: Int): ExportStatus!
    startSlackExport(channelIds: [ID!]!, startDate: String!, endDate: String!): ExportStatus!
  }
`;
