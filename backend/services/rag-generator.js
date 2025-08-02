// RAG生成模块 - 基于DeepSeek API的增强生成
const axios = require('axios');
const { search } = require('./rag-retriever');
require('dotenv').config();

/**
 * 调用DeepSeek API
 * @param {Array} messages - 消息数组
 * @param {Object} options - 配置选项
 * @returns {Promise<string>} AI回复
 */
async function callDeepSeekAPI(messages, options = {}) {
  const {
    model = 'deepseek-chat',
    temperature = 0.3,
    max_tokens = 2000,
    stream = false
  } = options;
  
  try {
    console.log(`[RAG生成] 调用DeepSeek API，模型: ${model}`);
    
    const response = await axios.post(
      'https://api.deepseek.com/v1/chat/completions',
      {
        model,
        messages,
        temperature,
        max_tokens,
        stream
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY}`,
          'Content-Type': 'application/json'
        },
        timeout: 30000 // 30秒超时
      }
    );
    
    if (response.data && response.data.choices && response.data.choices.length > 0) {
      const content = response.data.choices[0].message.content;
      console.log(`[RAG生成] API调用成功，回复长度: ${content.length}`);
      return content;
    } else {
      throw new Error('API响应格式异常');
    }
  } catch (error) {
    console.error('[RAG生成] DeepSeek API调用失败:', error.message);
    
    if (error.response) {
      console.error('[RAG生成] API错误详情:', error.response.data);
      throw new Error(`API调用失败: ${error.response.data.error?.message || error.response.statusText}`);
    } else if (error.code === 'ECONNABORTED') {
      throw new Error('API调用超时，请稍后重试');
    } else {
      throw new Error(`网络错误: ${error.message}`);
    }
  }
}

/**
 * 构建RAG提示词
 * @param {string} question - 用户问题
 * @param {Array} contexts - 检索到的上下文
 * @param {Object} options - 配置选项
 * @returns {string} 构建的提示词
 */
function buildRAGPrompt(question, contexts, options = {}) {
  const {
    includeMetadata = true,
    maxContextLength = 3000,
    language = 'zh'
  } = options;
  
  if (!contexts || contexts.length === 0) {
    return language === 'zh' ? 
      '根据你的知识回答以下问题，如果不确定请说明。' :
      'Answer the following question based on your knowledge. If uncertain, please indicate so.';
  }
  
  // 构建上下文部分
  let contextText = '';
  let currentLength = 0;
  
  contexts.forEach((ctx, index) => {
    if (currentLength >= maxContextLength) return;
    
    let contextPart = `\n=== 文档 ${index + 1} ===\n`;
    
    if (includeMetadata && ctx.metadata) {
      contextPart += `文件名: ${ctx.metadata.name || '未知'}\n`;
      contextPart += `类型: ${ctx.metadata.type || '未知'}\n`;
      if (ctx.matchedKeywords && ctx.matchedKeywords.length > 0) {
        contextPart += `匹配关键词: ${ctx.matchedKeywords.join(', ')}\n`;
      }
      contextPart += `相关度: ${(ctx.score * 100).toFixed(1)}%\n`;
      contextPart += '---\n';
    }
    
    // 优先使用片段，如果没有则使用完整内容的前部分
    let content = '';
    if (ctx.snippets && ctx.snippets.length > 0) {
      content = ctx.snippets.join('\n\n');
    } else if (ctx.content) {
      content = ctx.content.substring(0, 800) + (ctx.content.length > 800 ? '...' : '');
    }
    
    contextPart += content + '\n';
    
    if (currentLength + contextPart.length <= maxContextLength) {
      contextText += contextPart;
      currentLength += contextPart.length;
    }
  });
  
  // 构建完整提示词
  const prompt = language === 'zh' ? `
你是一个智能助手，请严格根据以下提供的上下文信息回答用户问题。

**重要指示：**
1. 只能基于提供的上下文信息回答问题
2. 如果上下文中没有相关信息，请明确说明"根据提供的文档，我无法找到相关信息"
3. 回答时请引用具体的文档内容
4. 保持回答的准确性和客观性
5. 如果信息不完整，请说明需要更多信息

**上下文信息：**${contextText}

**用户问题：** ${question}

**回答：**
` : `
You are an intelligent assistant. Please answer the user's question strictly based on the provided context information.

**Important Instructions:**
1. Only answer based on the provided context information
2. If there's no relevant information in the context, clearly state "Based on the provided documents, I cannot find relevant information"
3. Quote specific document content when answering
4. Maintain accuracy and objectivity
5. If information is incomplete, indicate that more information is needed

**Context Information:**${contextText}

**User Question:** ${question}

**Answer:**
`;
  
  return prompt;
}

/**
 * RAG增强生成主函数
 * @param {string} question - 用户问题
 * @param {Array} documents - 文档数组
 * @param {Object} options - 配置选项
 * @returns {Promise<Object>} 生成结果
 */
async function generateAnswer(question, documents = [], options = {}) {
  const {
    topK = 3,
    temperature = 0.3,
    includeDebugInfo = false,
    language = 'zh',
    conversationHistory = []
  } = options;
  
  console.log(`[RAG生成] 开始生成答案，问题: "${question}"`);
  
  try {
    // 1. 检索相关文档
    const retrievedDocs = search(question, documents, topK);
    console.log(`[RAG生成] 检索到 ${retrievedDocs.length} 个相关文档`);
    
    // 2. 构建提示词
    const systemPrompt = buildRAGPrompt(question, retrievedDocs, { language });
    
    // 3. 准备消息，包含对话历史
    const messages = [
      {
        role: 'system',
        content: systemPrompt
      }
    ];
    
    // 添加对话历史（限制最近10条）
    if (conversationHistory && conversationHistory.length > 0) {
      const recentHistory = conversationHistory.slice(-10);
      messages.push(...recentHistory);
      console.log(`[RAG生成] 包含 ${recentHistory.length} 条对话历史`);
    }
    
    // 添加当前问题
    messages.push({
      role: 'user',
      content: question
    });
    
    // 4. 调用DeepSeek API生成答案
    const answer = await callDeepSeekAPI(messages, { temperature });
    
    // 5. 构建返回结果
    const result = {
      success: true,
      answer: answer,
      retrievedDocuments: retrievedDocs.map(doc => ({
        id: doc.id,
        metadata: doc.metadata,
        score: doc.score,
        matchedKeywords: doc.matchedKeywords,
        snippets: doc.snippets
      })),
      stats: {
        totalDocuments: documents.length,
        retrievedCount: retrievedDocs.length,
        hasContext: retrievedDocs.length > 0
      }
    };
    
    if (includeDebugInfo) {
      result.debug = {
        systemPrompt: systemPrompt,
        promptLength: systemPrompt.length,
        retrievalScores: retrievedDocs.map(doc => ({
          id: doc.id,
          score: doc.score,
          name: doc.metadata?.name
        }))
      };
    }
    
    console.log(`[RAG生成] 答案生成完成，使用了 ${retrievedDocs.length} 个文档作为上下文`);
    return result;
    
  } catch (error) {
    console.error('[RAG生成] 生成答案失败:', error.message);
    
    return {
      success: false,
      error: error.message,
      answer: language === 'zh' ? 
        '抱歉，生成答案时遇到了问题，请稍后重试。' :
        'Sorry, there was an issue generating the answer. Please try again later.',
      retrievedDocuments: [],
      stats: {
        totalDocuments: documents.length,
        retrievedCount: 0,
        hasContext: false
      }
    };
  }
}

/**
 * 简化的RAG问答函数（兼容现有接口）
 * @param {string} question - 用户问题
 * @param {Array} documents - 文档数组
 * @returns {Promise<string>} 答案文本
 */
async function simpleRAG(question, documents = []) {
  try {
    const result = await generateAnswer(question, documents, { topK: 3 });
    return result.success ? result.answer : result.error;
  } catch (error) {
    console.error('[RAG生成] 简化RAG调用失败:', error.message);
    return '抱歉，无法生成答案，请稍后重试。';
  }
}

module.exports = {
  callDeepSeekAPI,
  buildRAGPrompt,
  generateAnswer,
  simpleRAG
};