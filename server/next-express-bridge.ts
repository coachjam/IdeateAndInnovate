import http from "node:http";
import { Duplex } from "node:stream";
import type { Express } from "express";
import { createApp } from "./app.js";

declare global {
  var __ideateExpressApp: Express | undefined;
}

export function getExpressApp(): Express {
  if (!globalThis.__ideateExpressApp) {
    globalThis.__ideateExpressApp = createApp();
  }
  return globalThis.__ideateExpressApp;
}

export async function handleExpressRequest(request: Request): Promise<Response> {
  const app = getExpressApp();
  const url = new URL(request.url);
  const pathWithQuery = `${url.pathname}${url.search}`;

  const bodyBytes =
    request.method === "GET" || request.method === "HEAD"
      ? null
      : Buffer.from(await request.arrayBuffer());

  return new Promise<Response>((resolve, reject) => {
    const socket = new Duplex({
      read() {},
      write(_chunk, _encoding, callback) {
        callback();
      },
    }) as any;
    socket.remoteAddress = "127.0.0.1";
    socket.encrypted = url.protocol === "https:";
    socket.writable = true;

    const nodeReq = new http.IncomingMessage(socket);
    nodeReq.method = request.method;
    nodeReq.url = pathWithQuery;
    (nodeReq as any).originalUrl = pathWithQuery;

    const headers: Record<string, string> = {};
    request.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    if (bodyBytes && !headers["content-length"]) {
      headers["content-length"] = String(bodyBytes.byteLength);
    }
    nodeReq.headers = headers;

    if (bodyBytes && bodyBytes.byteLength > 0) {
      nodeReq.push(bodyBytes);
    }
    nodeReq.push(null);

    const nodeRes = new http.ServerResponse(nodeReq);
    const chunks: Buffer[] = [];
    let settled = false;

    const finalize = () => {
      if (settled) return;
      settled = true;

      const responseHeaders = new Headers();
      const rawHeaders = nodeRes.getHeaders();
      for (const [key, value] of Object.entries(rawHeaders)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) {
          for (const item of value) {
            responseHeaders.append(key, String(item));
          }
        } else {
          responseHeaders.set(key, String(value));
        }
      }

      const status = nodeRes.statusCode || 200;
      const bodyBuffer = Buffer.concat(chunks);
      const isBodyless = status === 204 || status === 304 || request.method === "HEAD";
      resolve(
        new Response(isBodyless ? null : bodyBuffer, {
          status,
          statusText: nodeRes.statusMessage || undefined,
          headers: responseHeaders,
        })
      );
    };

    const origWrite = nodeRes.write.bind(nodeRes);
    const origEnd = nodeRes.end.bind(nodeRes);

    nodeRes.write = ((chunk: any, ...args: any[]) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      return origWrite(chunk, ...args);
    }) as any;

    nodeRes.end = ((chunk: any, ...args: any[]) => {
      if (chunk && typeof chunk !== "function") {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const result = origEnd(chunk, ...args);
      finalize();
      return result;
    }) as any;

    nodeRes.on("error", (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    try {
      app(nodeReq as any, nodeRes as any, (err?: unknown) => {
        if (err && !settled) {
          settled = true;
          reject(err);
        } else if (!nodeRes.writableEnded && !settled) {
          nodeRes.statusCode = 404;
          nodeRes.end("Not Found");
        }
      });
    } catch (err) {
      if (!settled) {
        settled = true;
        reject(err);
      }
    }
  });
}
