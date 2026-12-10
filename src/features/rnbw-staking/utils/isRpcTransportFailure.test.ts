import { createServer, type RequestListener, type Server } from 'node:http';
import { type AddressInfo } from 'node:net';

import { StaticJsonRpcProvider } from '@ethersproject/providers';
import { afterEach, describe, expect, it } from 'vitest';

import { isRpcTransportFailure } from './isRpcTransportFailure';

const CALL = { to: '0x288ea8Bcb51d53aD361D786EFa904C401904aF70', data: '0x57b17a52' };

const servers: Server[] = [];

afterEach(() => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    server.close();
  }
});

async function startRpcServer(handler: RequestListener): Promise<{ server: Server; url: string }> {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>(resolve => {
    server.listen(0, '127.0.0.1', resolve);
  });
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

async function closedPortUrl(): Promise<string> {
  const { server, url } = await startRpcServer(() => undefined);
  await new Promise(resolve => {
    server.close(resolve);
  });
  return url;
}

function respondWithJsonRpcError(status: number): RequestListener {
  return (request, response) => {
    let raw = '';
    request.on('data', chunk => (raw += chunk));
    request.on('end', () => {
      const { id } = JSON.parse(raw) as { id: number };
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32000, message: 'execution reverted' } }));
    });
  };
}

async function callError(url: string, timeout?: number): Promise<unknown> {
  const provider = new StaticJsonRpcProvider({ url, timeout }, 8453);
  return provider.call(CALL).then(
    () => expect.unreachable('call should fail'),
    (error: unknown) => error
  );
}

describe('isRpcTransportFailure', () => {
  it.each([
    { name: 'connection refused ("missing response")', expected: true, getError: async () => callError(await closedPortUrl()) },
    {
      name: 'no response before the timeout',
      expected: true,
      getError: async () => callError((await startRpcServer(() => undefined)).url, 50),
    },
    {
      name: 'node reports a revert without data',
      expected: false,
      getError: async () => callError((await startRpcServer(respondWithJsonRpcError(200))).url),
    },
    {
      name: 'RPC endpoint answers with an HTTP error',
      expected: false,
      getError: async () => callError((await startRpcServer(respondWithJsonRpcError(503))).url),
    },
    { name: 'non-ethers error', expected: false, getError: async () => new Error('missing response') },
  ])('$name → $expected', async ({ getError, expected }) => {
    expect(isRpcTransportFailure(await getError())).toBe(expected);
  });
});
