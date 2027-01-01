import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({
    status: "ok",
    service: "ruleforge",
    mode: "stateless",
    version: "1.0.0",
  });
}
