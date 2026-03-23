require('dotenv').config();
const express = require('express');
const Anthropic = require('@anthropic-ai/sdk');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MODEL_SPECS = {
  chatgpt: {
    name: 'ChatGPT',
    style: '结构化程度高，包含明确的角色设定、任务分解和格式约束',
    rules: [
      '使用 [角色] 标签定义AI的身份和专业背景',
      '使用 [任务] 标签明确具体操作步骤',
      '使用 [格式] 标签规定输出格式',
      '使用 [约束] 标签列出限制条件',
      '温度建议设置为0.7，适合创意与准确的平衡'
    ],
    temperature: '0.7',
    bestFor: '创意写作、角色扮演、多轮对话、通用任务'
  },
  claudecode: {
    name: 'Claude / ClaudeCode',
    style: '注重清晰的任务分解、XML标签结构和思维链推理',
    rules: [
      '使用 <task> XML标签包裹主要任务',
      '使用 <context> 提供背景信息',
      '使用 <instructions> 列出分步骤指令',
      '使用 <output_format> 定义期望的输出结构',
      '鼓励使用 think step by step 引导推理',
      '温度建议设置为0.5，适合精确任务'
    ],
    temperature: '0.5',
    bestFor: '代码编写、逻辑分析、文档撰写、复杂推理'
  },
  gemini: {
    name: 'Gemini',
    style: '偏好具体场景描述、多模态指引和详细的上下文背景',
    rules: [
      '提供详细的场景背景和使用情境',
      '明确描述期望的输出风格和受众',
      '可加入示例（few-shot）增强理解',
      '描述具体的使用场景而非抽象需求',
      '温度建议设置为0.8，适合探索性任务'
    ],
    temperature: '0.8',
    bestFor: '多模态任务、研究分析、内容生成、信息检索'
  },
  deepseek: {
    name: 'DeepSeek',
    style: '需要明确的技术术语、精确的参数定义和领域专业表达',
    rules: [
      '使用精确的技术术语和行业标准词汇',
      '明确指定输入输出的数据类型和格式',
      '提供技术约束条件（如复杂度、性能要求）',
      '使用编号列表明确执行步骤',
      '温度建议设置为0.3，适合技术精确任务'
    ],
    temperature: '0.3',
    bestFor: '代码生成、数学推理、技术文档、算法设计'
  }
};

app.post('/api/generate', async (req, res) => {
  const { description, model } = req.body;

  if (!description || !model) {
    return res.status(400).json({ error: '请提供需求描述和模型选择' });
  }

  const spec = MODEL_SPECS[model];
  if (!spec) {
    return res.status(400).json({ error: '不支持的模型类型' });
  }

  const systemPrompt = `你是一位专业的AI提示词工程师，精通为各类AI模型编写高质量提示词。
你的任务是将用户的自然语言需求转化为专为 ${spec.name} 优化的专业提示词。

${spec.name} 的提示词风格：${spec.style}

编写规则：
${spec.rules.map((r, i) => `${i + 1}. ${r}`).join('\n')}

输出必须使用以下Markdown格式，用中文回复：

# 生成的提示词（${spec.name}）

[在此处写入完整的优化提示词，严格遵循该模型的最佳实践格式]

---

## 适用场景说明

[说明该提示词最适合的使用场景和预期效果]

## 使用建议

- **最佳温度设置**：${spec.temperature}
- **推荐使用场景**：${spec.bestFor}
- **注意事项**：[具体的使用注意事项]
- **优化技巧**：[如何进一步优化该提示词的建议]`;

  try {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const stream = client.messages.stream({
      model: 'claude-sonnet-4-6',
      max_tokens: 2048,
      system: systemPrompt,
      messages: [{ role: 'user', content: `请将以下需求转化为适合 ${spec.name} 的专业提示词：\n\n${description}` }]
    });

    for await (const chunk of stream) {
      if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
        res.write(`data: ${JSON.stringify({ text: chunk.delta.text })}\n\n`);
      }
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    console.error('Error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'AI生成失败，请检查API密钥配置' });
    } else {
      res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
      res.end();
    }
  }
});

app.get('/api/models', (req, res) => {
  const models = Object.entries(MODEL_SPECS).map(([id, spec]) => ({
    id,
    name: spec.name,
    bestFor: spec.bestFor,
    temperature: spec.temperature
  }));
  res.json(models);
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`AI提示词生成器运行在 http://localhost:${PORT}`);
});
