import { NextResponse } from "next/server";

/** Public sign-up is closed. Teachers are created by an admin; students join with a class code. */
export async function POST() {
  return NextResponse.json(
    {
      error:
        "Self sign-up is closed. Join a class with a class code, or ask an admin for a teacher account.",
    },
    { status: 403 },
  );
}
