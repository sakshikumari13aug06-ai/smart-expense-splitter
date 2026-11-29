import { NextResponse } from "next/server";
import { createSessionToken, setSessionCookie, verifyPassword } from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const data = loginSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { email: data.email },
      select: { id: true, email: true, name: true, passwordHash: true },
    });

    if (!user) {
      return NextResponse.json(
        {
          error: "No account found for this email yet.",
          code: "USER_NOT_FOUND",
        },
        { status: 401 },
      );
    }

    if (!(await verifyPassword(data.password, user.passwordHash))) {
      return NextResponse.json(
        {
          error: "Incorrect password. Please double-check and try again.",
          code: "INVALID_PASSWORD",
        },
        { status: 401 },
      );
    }

    const sessionUser = { id: user.id, email: user.email, name: user.name };
    const token = await createSessionToken(sessionUser);
    await setSessionCookie(token);

    return NextResponse.json({ user: sessionUser });
  } catch (error) {
    return handleApiError(error);
  }
}
