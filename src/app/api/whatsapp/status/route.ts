import { whatsappConfigStatus } from "@/lib/whatsapp";

export async function GET() {
  return Response.json(whatsappConfigStatus());
}
