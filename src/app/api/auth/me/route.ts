import { getSessionUser, jsonError } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const user = getSessionUser(request);

    return Response.json({
      success: true,
      user,
    });
  } catch (error) {
    return jsonError(error);
  }
}
