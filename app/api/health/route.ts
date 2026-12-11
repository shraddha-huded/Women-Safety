import { healthResponse } from '@/lib/server/relay';

export const dynamic = 'force-dynamic';

export function GET() {
  return healthResponse();
}
