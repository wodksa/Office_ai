// RAG检索模块 - 基于TF-IDF的文档检索
const fs = require('fs');
const path = require('path');

// 停用词列表
const STOP_WORDS = new Set([
  '的', '了', '在', '是', '我', '有', '和', '就', '不', '人', '都', '一', '一个', '上', '也', '很', '到', '说', '要', '去', '你', '会', '着', '没有', '看', '好', '自己', '这', '那', '什么', '时候', '可以', '还', '能', '这个', '那个', '现在', '已经', '如果', '因为', '所以', '但是', '然后', '或者', '虽然', '虽说', '虽则', '虽然如此', '虽说如此', '虽则如此', '帮我', '给我', '请', '一下', '找一下', '查找', '搜索',
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them'
]);

// 中文分词正则表达式
const CHINESE_WORD_REGEX = /[\u4e00-\u9fff]+/g;
const ENGLISH_WORD_REGEX = /[a-zA-Z]+/g;

/**
 * 提取文本关键词
 * @param {string} text - 输入文本
 * @param {number} maxKeywords - 最大关键词数量
 * @returns {Array} 关键词数组
 */
function extractKeywords(text, maxKeywords = 10) {
  if (!text || typeof text !== 'string') return [];
  
  const words = [];
  
  // 提取中文词汇（2-4个字符的中文词组）
  const chineseMatches = text.match(CHINESE_WORD_REGEX) || [];
  chineseMatches.forEach(match => {
    // 将长的中文字符串分解为2-4字的词组
    for (let i = 0; i < match.length; i++) {
      // 2字词
      if (i + 1 < match.length) {
        words.push(match.substring(i, i + 2));
      }
      // 3字词
      if (i + 2 < match.length) {
        words.push(match.substring(i, i + 3));
      }
      // 4字词
      if (i + 3 < match.length) {
        words.push(match.substring(i, i + 4));
      }
    }
  });
  
  // 提取英文单词
  const englishMatches = text.toLowerCase().match(ENGLISH_WORD_REGEX) || [];
  words.push(...englishMatches);
  
  // 提取数字
  const numberMatches = text.match(/\d+/g) || [];
  words.push(...numberMatches);
  
  // 统计词频，过滤停用词和短词
  const wordFreq = {};
  words.forEach(word => {
    const cleanWord = word.toLowerCase().trim();
    if (cleanWord.length >= 2 && !STOP_WORDS.has(cleanWord)) {
      wordFreq[cleanWord] = (wordFreq[cleanWord] || 0) + 1;
    }
  });
  
  // 按词频排序并返回前N个关键词
  return Object.entries(wordFreq)
    .sort(([,a], [,b]) => b - a)
    .slice(0, maxKeywords)
    .map(([word]) => word);
}

/**
 * 计算TF-IDF分数
 * @param {string} term - 词项
 * @param {Array} document - 文档词数组
 * @param {Array} corpus - 语料库（所有文档）
 * @returns {number} TF-IDF分数
 */
function calculateTFIDF(term, document, corpus) {
  // 计算TF (Term Frequency)
  const termCount = document.filter(word => word === term).length;
  const tf = termCount / document.length;
  
  // 计算IDF (Inverse Document Frequency)
  const documentsWithTerm = corpus.filter(doc => doc.includes(term)).length;
  const idf = Math.log(corpus.length / (documentsWithTerm + 1));
  
  return tf * idf;
}

/**
 * 计算文档相似度
 * @param {Array} queryKeywords - 查询关键词
 * @param {string} documentContent - 文档内容
 * @param {Array} allDocuments - 所有文档内容数组
 * @returns {number} 相似度分数
 */
function calculateSimilarity(queryKeywords, documentContent, allDocuments) {
  if (!documentContent || queryKeywords.length === 0) return 0;
  
  const docWords = extractKeywords(documentContent, 100);
  const corpus = allDocuments.map(doc => extractKeywords(doc, 100));
  
  let totalScore = 0;
  let matchedTerms = 0;
  
  // 检查直接匹配和包含匹配
  queryKeywords.forEach(keyword => {
    let matched = false;
    
    // 1. 精确匹配
    if (docWords.includes(keyword)) {
      const tfidfScore = calculateTFIDF(keyword, docWords, corpus);
      totalScore += tfidfScore;
      matched = true;
    }
    
    // 2. 包含匹配（查询词包含在文档内容中）
    if (!matched && documentContent.toLowerCase().includes(keyword.toLowerCase())) {
      totalScore += 0.5; // 给包含匹配较低的分数
      matched = true;
    }
    
    // 3. 部分匹配（对于较长的关键词）
    if (!matched && keyword.length >= 3) {
      const found = docWords.some(docWord => 
        docWord.includes(keyword) || keyword.includes(docWord)
      );
      if (found) {
        totalScore += 0.3; // 给部分匹配更低的分数
        matched = true;
      }
    }
    
    if (matched) {
      matchedTerms++;
    }
  });
  
  // 归一化分数
  return matchedTerms > 0 ? totalScore / queryKeywords.length : 0;
}

/**
 * 提取文档片段
 * @param {string} content - 文档内容
 * @param {Array} keywords - 关键词数组
 * @param {number} snippetLength - 片段长度（字符数）
 * @returns {Array} 文档片段数组
 */
function extractSnippets(content, keywords, snippetLength = 200) {
  if (!content || keywords.length === 0) return [];
  
  const snippets = [];
  const contentLower = content.toLowerCase();
  
  keywords.forEach(keyword => {
    const keywordLower = keyword.toLowerCase();
    let index = contentLower.indexOf(keywordLower);
    
    while (index !== -1 && snippets.length < 3) {
      const start = Math.max(0, index - snippetLength / 2);
      const end = Math.min(content.length, index + keyword.length + snippetLength / 2);
      
      let snippet = content.substring(start, end).trim();
      
      // 添加省略号
      if (start > 0) snippet = '...' + snippet;
      if (end < content.length) snippet = snippet + '...';
      
      // 高亮关键词
      const regex = new RegExp(`(${keyword})`, 'gi');
      snippet = snippet.replace(regex, '**$1**');
      
      if (!snippets.some(s => s.includes(snippet.substring(10, 50)))) {
        snippets.push(snippet);
      }
      
      index = contentLower.indexOf(keywordLower, index + 1);
    }
  });
  
  return snippets;
}

/**
 * 主要的文档检索函数
 * @param {string} query - 查询文本
 * @param {Array} documents - 文档数组 [{id, content, metadata}]
 * @param {number} topK - 返回前K个结果
 * @returns {Array} 检索结果
 */
function search(query, documents, topK = 3) {
  if (!query || !documents || documents.length === 0) {
    return [];
  }
  
  console.log(`[RAG检索] 开始检索，查询: "${query}", 文档数量: ${documents.length}`);
  
  // 提取查询关键词
  const queryKeywords = extractKeywords(query, 15);
  console.log(`[RAG检索] 提取的查询关键词:`, queryKeywords);
  
  if (queryKeywords.length === 0) {
    return [];
  }
  
  // 计算每个文档的相关性分数
  const allContents = documents.map(doc => doc.content || '');
  const scoredDocuments = documents.map(doc => {
    const similarity = calculateSimilarity(queryKeywords, doc.content, allContents);
    const snippets = extractSnippets(doc.content, queryKeywords);
    
    return {
      ...doc,
      score: similarity,
      snippets: snippets,
      matchedKeywords: queryKeywords.filter(kw => 
        doc.content && doc.content.toLowerCase().includes(kw.toLowerCase())
      )
    };
  });
  
  // 按分数排序并返回前K个结果
  const results = scoredDocuments
    .filter(doc => doc.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
  
  console.log(`[RAG检索] 检索完成，找到 ${results.length} 个相关文档`);
  
  return results;
}

module.exports = {
  extractKeywords,
  calculateTFIDF,
  calculateSimilarity,
  extractSnippets,
  search
};