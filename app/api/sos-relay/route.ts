import { handleRelayRequest } from '@/lib/server/relay';

export function POST(request: Request) {
  return handleRelayRequest(request);
}
