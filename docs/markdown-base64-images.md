# Markdown Base64 图片渲染

本文档说明 Agent Chat UI 如何渲染包含 base64 编码图片的 Markdown 内容。

## 概述

Agent Chat UI 支持渲染包含 base64 data URI 图片的 Markdown 内容。图片会在 Markdown 中的原始位置显示，而不是显示在文本下方。

## 后端数据格式

后端（LangGraph 服务器）返回的数据格式：

```json
{
  "role": "assistant",
  "content": [
    {
      "type": "text",
      "text": "# 报告标题\n\n## 第一部分\n\n内容...\n\n## 附件\n\n### 附件A\n\n![图片标题](data:image/png;base64,iVBORw0KGgo...)\n\n### 附件B\n\n![另一张图片](data:image/jpeg;base64,/9j/4AAQSkZJRg...)"
    }
  ]
}
```

**关键点**：
- 只有一个 `text` 类型的 content block
- 图片以标准 Markdown 语法嵌入：`![alt](data:image/...;base64,...)`
- 图片会在它们在 Markdown 中的原始位置显示

## 前端实现

### 1. ReactMarkdown 配置

**文件**: `src/components/thread/markdown-text.tsx`

在 ReactMarkdown 组件中添加 `urlTransform` prop，允许 data URLs 通过：

```tsx
<ReactMarkdown
  remarkPlugins={[remarkGfm, remarkMath]}
  rehypePlugins={[rehypeKatex]}
  components={defaultComponents}
  urlTransform={(src) => {
    // 允许 data: URLs 通过，支持 base64 图片
    if (src?.startsWith('data:')) {
      return src;
    }
    return src; // 其他 URL 使用默认处理
  }}
>
  {children}
</ReactMarkdown>
```

**为什么需要 `urlTransform`**？

ReactMarkdown v10+ 默认会阻止 `data:` URLs（安全考虑）。通过添加 `urlTransform` 配置，显式允许 data URLs 通过，使得 base64 编码的图片可以正常显示。

### 2. 消息渲染

**文件**: `src/components/thread/messages/ai.tsx`

AI 消息组件渲染 markdown 内容：

```tsx
{contentString.length > 0 && (
  <div className="py-1">
    <MarkdownText>{contentString}</MarkdownText>
  </div>
)}
```

**关键点**：
- 使用 `contentString`（文本内容）而不是直接处理 content blocks
- 图片通过 MarkdownText 组件内的 ReactMarkdown 渲染
- 不需要单独的图片渲染逻辑

### 3. 移除的代码

**已删除**（如果之前存在）：
- 独立的 image content blocks 渲染代码
- `MultimodalPreview` 组件的使用
- `isBase64ContentBlock` 工具函数的导入

**原因**：图片现在通过 ReactMarkdown 在 Markdown 中内联渲染，不需要独立的图片块处理。

## 图片显示效果

### 正确显示

图片会在 Markdown 中的原始位置显示：

```markdown
## 附件

### 附件A：建筑外观照片

#### 建筑正面外观
![建筑正面外观](data:image/png;base64,...)
```

显示效果：
- 标题 "附件A：建筑外观照片" 正常显示
- 图片 "建筑正面外观" 紧跟在标题下方显示
- 图片位置准确，不偏移

### 常见问题

#### 问题 1: 图片不显示

**症状**: 图片位置显示为空白或 broken 图标

**可能原因**:
- `urlTransform` 配置缺失
- base64 数据格式错误
- MIME 类型不正确

**解决方案**:
```tsx
// 确保添加了 urlTransform 配置
urlTransform={(src) => {
  if (src?.startsWith('data:')) {
    return src;
  }
  return src;
}}
```

#### 问题 2: 图片显示在文本下方

**症状**: 所有图片都显示在文本内容下方，而不是在 Markdown 中的原始位置

**可能原因**:
- 后端返回了独立的 image content blocks
- 前端有额外的图片渲染逻辑

**解决方案**:
- 确保后端只返回单个 text block
- 移除前端的独立图片渲染代码

#### 问题 3: 图片重复显示

**症状**: 同一张图片显示两次（一次在正确位置，一次在底部）

**可能原因**:
- Markdown 中有图片 + 独立的 image blocks
- 前端同时渲染了 Markdown 图片和独立图片

**解决方案**:
- 后端：移除独立的 image blocks
- 前端：移除独立的图片渲染代码

## 开发建议

### 1. 调试

在浏览器控制台中检查：

```javascript
// 检查消息内容
console.log('Content blocks:', message.content);

// 检查是否有独立的图片块
const hasImageBlocks = message.content.some(
  block => block.type === 'image'
);
console.log('Has image blocks:', hasImageBlocks);

// 检查 markdown 中的图片
const textBlock = message.content.find(
  block => block.type === 'text'
);
console.log('Text preview:', textBlock?.text?.substring(0, 200));
```

### 2. 性能优化

对于包含大量 base64 图片的文档：

- 后端：考虑压缩图片或使用图床
- 前端：使用虚拟滚动或分页
- 数据：限制单个文档中的图片数量

### 3. 错误处理

添加图片加载错误处理：

```tsx
// 在 markdown-text.tsx 中添加自定义 img 组件
const defaultComponents = {
  // ... 其他组件
  img: ({ src, alt, ...props }) => {
    const [hasError, setHasError] = useState(false);

    if (hasError) {
      return <div className="text-red-500">图片加载失败: {alt}</div>;
    }

    return (
      <img
        src={src}
        alt={alt}
        onError={() => setHasError(true)}
        {...props}
      />
    );
  },
};
```

## 相关文件

- `src/components/thread/markdown-text.tsx` - Markdown 渲染组件
- `src/components/thread/messages/ai.tsx` - AI 消息组件
- `src/lib/utils.ts` - 工具函数

## 参考资源

- [ReactMarkdown 文档](https://github.com/remarkjs/react-markdown)
- [Data URI 格式说明](https://developer.mozilla.org/en-US/docs/Web/HTTP/Basics_of_HTTP/Data_URLs)
- [Markdown 图片语法](https://www.markdownguide.org/basic-syntax/#images-1)

---

**总结**: 通过 ReactMarkdown 的 `urlTransform` 配置，Agent Chat UI 能够正确渲染包含 base64 图片的 Markdown 内容，图片会在原始位置显示，提供更好的用户体验。
