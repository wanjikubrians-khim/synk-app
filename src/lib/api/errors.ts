import { NextResponse } from 'next/server';
import { RPC_ERRORS, rpcErrorKey } from '../rpc-errors';

export function rpcErrorResponse(err: { message?: string } | null | undefined) {
  const key = rpcErrorKey(err);
  if (key) return NextResponse.json({ error: RPC_ERRORS[key].message, code: key }, { status: RPC_ERRORS[key].status });
  console.error('RPC error:', err);
  return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
}

export const unauthorized = () => NextResponse.json({ error: 'Not signed in' }, { status: 401 });

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
