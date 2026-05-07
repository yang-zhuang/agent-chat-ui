import { createHash, createHmac, randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";

const defaultMinioEndpoint = "http://192.168.110.74:9002";
const defaultMinioAccessKey = "yanlian";
const defaultMinioSecretKey = "Yljc123123";
const bucket = process.env.MINIO_BUCKET ?? "report-generate";
const objectPrefix = process.env.MINIO_OBJECT_PREFIX ?? "agent-chat-ui";
const maxFileSize = Number(process.env.MINIO_MAX_FILE_SIZE ?? 1_073_741_824);
const region = process.env.MINIO_REGION ?? "us-east-1";
const service = "s3";

const extensionByMimeType: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

function getMinioConfig() {
  const endpoint = (process.env.MINIO_ENDPOINT ?? defaultMinioEndpoint).replace(
    /\/$/,
    "",
  );
  const publicEndpoint = (process.env.MINIO_PUBLIC_ENDPOINT ?? endpoint).replace(
    /\/$/,
    "",
  );

  return {
    endpoint,
    publicEndpoint,
    accessKey: process.env.MINIO_ACCESS_KEY ?? defaultMinioAccessKey,
    secretKey: process.env.MINIO_SECRET_KEY ?? defaultMinioSecretKey,
    endpointUrl: new URL(endpoint),
  };
}

function sanitizeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function sanitizePathPart(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function createObjectName(file: File, threadId?: string) {
  const extension = extensionByMimeType[file.type] ?? "bin";
  const sanitizedName = sanitizeFileName(file.name || `upload.${extension}`);
  const date = new Date().toISOString().slice(0, 10);
  const sanitizedThreadId = threadId
    ? sanitizePathPart(threadId)
    : "unknown-thread";
  return `${objectPrefix}/${sanitizedThreadId}/${date}/${randomUUID()}-${sanitizedName}`;
}

function hashHex(value: Buffer | string) {
  return createHash("sha256").update(value).digest("hex");
}

function hmac(key: Buffer | string, value: string) {
  return createHmac("sha256", key).update(value).digest();
}

function hmacHex(key: Buffer | string, value: string) {
  return createHmac("sha256", key).update(value).digest("hex");
}

function encodePath(path: string) {
  return path
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
}

function createAwsDate(date: Date) {
  return date.toISOString().replace(/[:-]|\.\d{3}/g, "");
}

function createSigningKey(dateStamp: string, secretKey: string) {
  const dateKey = hmac(`AWS4${secretKey}`, dateStamp);
  const regionKey = hmac(dateKey, region);
  const serviceKey = hmac(regionKey, service);
  return hmac(serviceKey, "aws4_request");
}

function createSignatureHeaders(params: {
  method: string;
  objectName: string;
  contentType: string;
  payload: Buffer;
  endpointUrl: URL;
  accessKey: string;
  secretKey: string;
}) {
  const now = new Date();
  const amzDate = createAwsDate(now);
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = hashHex(params.payload);
  const host = params.endpointUrl.host;
  const canonicalUri = `/${bucket}/${encodePath(params.objectName)}`;
  const canonicalHeaders = [
    `content-type:${params.contentType}`,
    `host:${host}`,
    `x-amz-content-sha256:${payloadHash}`,
    `x-amz-date:${amzDate}`,
  ].join("\n");
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = [
    params.method,
    canonicalUri,
    "",
    `${canonicalHeaders}\n`,
    signedHeaders,
    payloadHash,
  ].join("\n");
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    hashHex(canonicalRequest),
  ].join("\n");
  const signingKey = createSigningKey(dateStamp, params.secretKey);
  const signature = hmacHex(signingKey, stringToSign);

  return {
    "Content-Type": params.contentType,
    "X-Amz-Content-Sha256": payloadHash,
    "X-Amz-Date": amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${params.accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

export async function POST(request: NextRequest) {
  try {
    const minioConfig = getMinioConfig();
    const formData = await request.formData();
    const file = formData.get("file");
    const threadId = formData.get("threadId");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing file" }, { status: 400 });
    }

    if (!Object.keys(extensionByMimeType).includes(file.type)) {
      return NextResponse.json(
        { error: `Unsupported file type: ${file.type}` },
        { status: 400 },
      );
    }

    if (file.size > maxFileSize) {
      return NextResponse.json(
        { error: `File size exceeds ${maxFileSize} bytes` },
        { status: 413 },
      );
    }

    const objectName = createObjectName(
      file,
      typeof threadId === "string" ? threadId : undefined,
    );
    const encodedObjectName = encodePath(objectName);
    const buffer = Buffer.from(await file.arrayBuffer());
    const uploadUrl = `${minioConfig.endpoint}/${bucket}/${encodedObjectName}`;
    const publicUrl = `${minioConfig.publicEndpoint}/${bucket}/${encodedObjectName}`;
    const uploadResponse = await fetch(uploadUrl, {
      method: "PUT",
      headers: createSignatureHeaders({
        method: "PUT",
        objectName,
        contentType: file.type,
        payload: buffer,
        endpointUrl: minioConfig.endpointUrl,
        accessKey: minioConfig.accessKey,
        secretKey: minioConfig.secretKey,
      }),
      body: buffer,
    });

    if (!uploadResponse.ok) {
      const errorText = await uploadResponse.text();
      console.error("MinIO upload failed", uploadResponse.status, errorText);
      return NextResponse.json(
        { error: "Failed to upload file" },
        { status: 502 },
      );
    }

    return NextResponse.json({
      url: publicUrl,
      objectName,
      bucket,
      mimeType: file.type,
      name: file.name,
      size: file.size,
    });
  } catch (error) {
    console.error("Failed to upload file to MinIO", error);
    return NextResponse.json(
      { error: "Failed to upload file" },
      { status: 500 },
    );
  }
}
