import { makeGateway } from "../../../gateway";
export const runtime = "nodejs";
export const maxDuration = 30;
const gateway = makeGateway();
export async function GET(request) {
  return gateway.fetch(request);
}
export async function POST(request) {
  return gateway.fetch(request);
}
