import { ContentBlock } from "@langchain/core/messages";
import { toast } from "sonner";

const supportedImageTypes = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
];
const supportedFileTypes = [...supportedImageTypes, "application/pdf"];

interface UploadResponse {
  url: string;
  objectName: string;
  bucket: string;
  mimeType: string;
  name: string;
  size: number;
}

type ContentBlockWithName = ContentBlock.Multimodal.Data & {
  name: string;
};

async function uploadFile(
  file: File,
  threadId?: string | null,
): Promise<UploadResponse> {
  const formData = new FormData();
  formData.append("file", file);
  if (threadId) {
    formData.append("threadId", threadId);
  }

  const response = await fetch("./api/upload", {
    method: "POST",
    body: formData,
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(result.error || "Failed to upload file");
  }

  return result as UploadResponse;
}

// Returns a Promise of a typed multimodal block for images or PDFs
export async function fileToContentBlock(
  file: File,
  threadId?: string | null,
): Promise<ContentBlockWithName> {
  if (!supportedFileTypes.includes(file.type)) {
    toast.error(
      `Unsupported file type: ${file.type}. Supported types are: ${supportedFileTypes.join(", ")}`,
    );
    return Promise.reject(new Error(`Unsupported file type: ${file.type}`));
  }

  let uploadedFile: UploadResponse;
  try {
    uploadedFile = await uploadFile(file, threadId);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to upload file";
    toast.error(message);
    throw error;
  }

  if (supportedImageTypes.includes(file.type)) {
    return {
      type: "image",
      mimeType: file.type,
      url: uploadedFile.url,
      name: uploadedFile.name || file.name,
      metadata: {
        name: file.name,
        objectName: uploadedFile.objectName,
        bucket: uploadedFile.bucket,
        size: uploadedFile.size,
      },
    };
  }

  return {
    type: "file",
    mimeType: "application/pdf",
    url: uploadedFile.url,
    name: uploadedFile.name || file.name,
    metadata: {
      filename: file.name,
      objectName: uploadedFile.objectName,
      bucket: uploadedFile.bucket,
      size: uploadedFile.size,
    },
  };
}

// Type guard for multimodal file/image content blocks
export function isBase64ContentBlock(
  block: unknown,
): block is ContentBlock.Multimodal.Data {
  if (typeof block !== "object" || block === null || !("type" in block))
    return false;
  // file type (legacy)
  if (
    (block as { type: unknown }).type === "file" &&
    "mimeType" in block &&
    typeof (block as { mimeType?: unknown }).mimeType === "string" &&
    ((block as { mimeType: string }).mimeType.startsWith("image/") ||
      (block as { mimeType: string }).mimeType === "application/pdf") &&
    ("data" in block || "url" in block)
  ) {
    return true;
  }
  // image type (new)
  if (
    (block as { type: unknown }).type === "image" &&
    "mimeType" in block &&
    typeof (block as { mimeType?: unknown }).mimeType === "string" &&
    (block as { mimeType: string }).mimeType.startsWith("image/") &&
    ("data" in block || "url" in block)
  ) {
    return true;
  }
  return false;
}
