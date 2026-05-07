/** @type {import('next').NextConfig} */
const nextConfig = {
  // 必须添加这一行，建议你使用 Next.js Standalone (独立运行) 模式，这是部署到 1Panel 最专业、体积最小、性能最稳的方式。
  output: 'standalone',
  // 核心配置：添加这一行，让 Next.js 知道自己运行在子路径下
  basePath: '/web/agent-chat-ui',
  // 同时也建议加上这个，强制静态资源路径加上前缀
  assetPrefix: '/web/agent-chat-ui',
  // 强制末尾带斜杠，避免 Next.js 自动重定向导致端口丢失
  trailingSlash: true,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'minio-oss.server.wongy.cn',
        port: '23350',
        pathname: '/yljc/agent-chat-ui/**',
      },
    ],
  },
  
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
