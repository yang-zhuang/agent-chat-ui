/** @type {import('next').NextConfig} */
const nextConfig = {
  // 必须添加这一行，建议你使用 Next.js Standalone (独立运行) 模式，这是部署到 1Panel 最专业、体积最小、性能最稳的方式。
  output: 'standalone',
  // 强制末尾带斜杠，避免 Next.js 自动重定向导致端口丢失
  trailingSlash: true,
  images: {
    remotePatterns: [
      {
        protocol: 'http',
        hostname: '192.168.110.74',
        port: '9002',
        pathname: '/report-generate/agent-chat-ui/**',
      },
    ],
  },
  
  experimental: {
    serverActions: {
      bodySizeLimit: "1024mb",
    },
  },
};

export default nextConfig;
