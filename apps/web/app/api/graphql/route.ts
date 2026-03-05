import { ApolloServer, HeaderMap } from "@apollo/server";
import { typeDefs } from "@/graphql/schema";
import { resolvers } from "@/graphql/resolvers";
import { NextRequest, NextResponse } from "next/server";

let apolloServer: ApolloServer | null = null;

async function getServer(): Promise<ApolloServer> {
  if (!apolloServer) {
    apolloServer = new ApolloServer({ typeDefs, resolvers });
    await apolloServer.start();
  }
  return apolloServer;
}

async function handleRequest(req: NextRequest): Promise<NextResponse> {
  const server = await getServer();

  const headers = new HeaderMap();
  req.headers.forEach((value, key) => headers.set(key, value));

  let body: unknown;
  if (req.method === "POST") {
    const text = await req.text();
    body = JSON.parse(text);
  }

  const result = await server.executeHTTPGraphQLRequest({
    httpGraphQLRequest: {
      method: req.method as "GET" | "POST",
      headers,
      body,
      search: req.nextUrl.search ?? "",
    },
    context: async () => ({}),
  });

  const responseHeaders: Record<string, string> = {};
  result.headers.forEach((value, key) => {
    responseHeaders[key] = value;
  });

  if (result.body.kind === "complete") {
    return new NextResponse(result.body.string, {
      status: result.status ?? 200,
      headers: responseHeaders,
    });
  }

  // Chunked / incremental response
  const encoder = new TextEncoder();
  const asyncIter = result.body.asyncIterator;
  const stream = new ReadableStream({
    async start(controller) {
      for await (const chunk of asyncIter) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });

  return new NextResponse(stream, {
    status: result.status ?? 200,
    headers: responseHeaders,
  });
}

export const GET = handleRequest;
export const POST = handleRequest;
