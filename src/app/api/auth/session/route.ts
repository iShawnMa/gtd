import { NextResponse } from "next/server";
import { authRequired, isAuthed } from "@/lib/server/auth";

export async function GET(req: Request) {
  return NextResponse.json({
    authRequired: authRequired(),
    authed: isAuthed(req),
  });
}

