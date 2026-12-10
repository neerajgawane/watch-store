import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/auth";

const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

// Generate a signed Supabase upload URL so large phone photos bypass Vercel's 4.5MB limit
export async function GET(req: Request) {
  try {
    await requireAdmin();

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || "watches";

    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json(
        { error: "Supabase Storage is not configured." },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(req.url);
    const contentType = String(searchParams.get("contentType") || "image/jpeg").toLowerCase();
    const ext = ALLOWED_MIME_EXT[contentType];
    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported image type. Use JPG, PNG, WebP, or AVIF." },
        { status: 400 }
      );
    }

    const fileName = `watch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const supabase = createClient(supabaseUrl, serviceKey);

    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUploadUrl(fileName);

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Could not create signed upload URL." },
        { status: 500 }
      );
    }

    const { data: publicUrlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(fileName);

    return NextResponse.json({
      signedUrl: data.signedUrl,
      publicUrl: publicUrlData.publicUrl,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Signed URL generation failed." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || "watches";

    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json(
        {
          error:
            "Supabase Storage is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env, or paste an image URL directly.",
        },
        { status: 400 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const ext = ALLOWED_MIME_EXT[file.type.toLowerCase()];
    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported image type. Use JPG, PNG, WebP, or AVIF." },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Image must be smaller than 10 MB." },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const fileName = `watch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;

    const supabase = createClient(supabaseUrl, serviceKey);
    const { error } = await supabase.storage
      .from(bucket)
      .upload(fileName, bytes, {
        contentType: file.type,
        upsert: false,
      });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const { data: publicUrlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(fileName);

    return NextResponse.json({ url: publicUrlData.publicUrl });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("Upload error:", err);
    return NextResponse.json({ error: "Upload failed." }, { status: 500 });
  }
}
