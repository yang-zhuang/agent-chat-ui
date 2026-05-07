/** @type {import('next').NextConfig} */
const minioPublicEndpoint =
  process.env.MINIO_PUBLIC_ENDPOINT ||
  process.env.MINIO_ENDPOINT ||
  'http://192.168.110.74:9002';
const minioBucket = process.env.MINIO_BUCKET || 'report-generate';
const minioObjectPrefix = process.env.MINIO_OBJECT_PREFIX || 'agent-chat-ui';

function createRemotePatterns() {
  if (!minioPublicEndpoint) return [];

  const url = new URL(minioPublicEndpoint);
  return [
    {
      protocol: url.protocol.replace(':', ''),
      hostname: url.hostname,
      port: url.port,
      pathname: `/${minioBucket}/${minioObjectPrefix}/**`,
    },
  ];
}

const nextConfig = {
  // 必须添加这一行，建议你使用 Next.js Standalone (独立运行) 模式，这是部署到 1Panel 最专业、体积最小、性能最稳的方式。
  output: 'standalone',
  // 强制末尾带斜杠，避免 Next.js 自动重定向导致端口丢失
  trailingSlash: true,
  images: {
    remotePatterns: createRemotePatterns(),
  },

  experimental: {
    serverActions: {
      bodySizeLimit: "1024mb",
    },
  },
};

export default nextConfig;
