import { NextResponse } from "next/server";

/**
 * Fallback for the phone Share menu when the service worker isn't running yet:
 * pass shared text and links on to the app (screenshots need the worker).
 */
export async function POST(request: Request) {
  const target = new URL("/", request.url);
  target.searchParams.set("share-target", "1");
  try {
    const form = await request.formData();
    for (const key of ["title", "text", "url"]) {
      const value = form.get(key);
      if (typeof value === "string" && value) target.searchParams.set(key, value.slice(0, 2000));
    }
  } catch {
    // Open the app anyway.
  }
  return NextResponse.redirect(target, 303);
}

export function GET(request: Request) {
  const target = new URL("/", request.url);
  target.searchParams.set("share-target", "1");
  for (const key of ["title", "text", "url"]) {
    const value = new URL(request.url).searchParams.get(key);
    if (value) target.searchParams.set(key, value.slice(0, 2000));
  }
  return NextResponse.redirect(target, 303);
}
