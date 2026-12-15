import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/rbac";
import { uploadToCloudinary, deleteFromCloudinary, UploadOptions } from "@/lib/cloudinary";

const ALLOWED_FOLDERS = ["members", "staff", "branding", "products", "general"] as const;
const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const DATA_URL_RE = /^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/i;

export async function POST(req: NextRequest) {
  const authResult = await requireAuth(["owner", "manager", "receptionist", "trainer"]);
  if ("response" in authResult) return authResult.response;

  const { auth } = authResult;

  try {
    const contentType = req.headers.get("content-type") || "";
    let fileData: string = "";
    let requestedFolder: UploadOptions["folder"] = "members";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const folderVal = formData.get("folder") as string | null;

      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { error: { code: "VALIDATION_ERROR", message: "No image file provided" } },
          { status: 422 }
        );
      }

      if (!ALLOWED_IMAGE_MIMES.has(file.type.toLowerCase())) {
        return NextResponse.json(
          { error: { code: "INVALID_FILE_TYPE", message: "Only JPEG, PNG, WEBP, or GIF images are supported" } },
          { status: 422 }
        );
      }

      // Max size: 10MB
      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: { code: "FILE_TOO_LARGE", message: "Image exceeds maximum allowed size (10MB)" } },
          { status: 422 }
        );
      }

      if (folderVal && (ALLOWED_FOLDERS as readonly string[]).includes(folderVal)) {
        requestedFolder = folderVal as UploadOptions["folder"];
      }

      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);
      fileData = `data:${file.type};base64,${buffer.toString("base64")}`;
    } else {
      // JSON payload containing Base64 data URL
      const body = await req.json();
      const { image, folder } = body;

      if (!image || typeof image !== "string") {
        return NextResponse.json(
          { error: { code: "VALIDATION_ERROR", message: "Image data string is required" } },
          { status: 422 }
        );
      }

      const trimmedImage = image.trim();
      const match = DATA_URL_RE.exec(trimmedImage);
      if (!match || !ALLOWED_IMAGE_MIMES.has(match[1].toLowerCase())) {
        return NextResponse.json(
          {
            error: {
              code: "INVALID_FILE_TYPE",
              message: "Only JPEG, PNG, WEBP, or GIF base64 image data URLs are supported",
            },
          },
          { status: 422 }
        );
      }

      const decodedByteSize = Buffer.byteLength(match[2], "base64");
      if (decodedByteSize === 0 || decodedByteSize > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          {
            error: {
              code: decodedByteSize === 0 ? "VALIDATION_ERROR" : "FILE_TOO_LARGE",
              message:
                decodedByteSize === 0
                  ? "Image payload is empty"
                  : "Image exceeds maximum allowed size (10MB)",
            },
          },
          { status: 422 }
        );
      }

      if (folder && (ALLOWED_FOLDERS as readonly string[]).includes(folder)) {
        requestedFolder = folder as UploadOptions["folder"];
      }

      fileData = trimmedImage;
    }

    const uploadResult = await uploadToCloudinary(fileData, {
      gymId: auth.gymId,
      folder: requestedFolder,
      maxDim: requestedFolder === "members" ? 800 : 1200,
    });

    return NextResponse.json({
      data: {
        url: uploadResult.url,
        publicId: uploadResult.publicId,
        width: uploadResult.width,
        height: uploadResult.height,
        format: uploadResult.format,
      },
    });
  } catch (error: unknown) {
    console.error("Cloudinary upload error:", error);
    return NextResponse.json(
      {
        error: {
          code: "UPLOAD_FAILED",
          message: (error as Error).message || "Failed to upload image to cloud storage",
        },
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const authResult = await requireAuth(["owner", "manager", "receptionist"]);
  if ("response" in authResult) return authResult.response;

  try {
    const { publicId } = await req.json();
    if (!publicId || typeof publicId !== "string") {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Image publicId is required" } },
        { status: 422 }
      );
    }

    const deleted = await deleteFromCloudinary(publicId);
    return NextResponse.json({ data: { success: deleted } });
  } catch (error: unknown) {
    console.error("Cloudinary delete error:", error);
    return NextResponse.json(
      { error: { code: "DELETE_FAILED", message: "Failed to remove image asset" } },
      { status: 500 }
    );
  }
}
