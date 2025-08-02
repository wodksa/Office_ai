// 文档处理工具模块 - 提取和处理各种格式的文档内容
const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const iconv = require('iconv-lite');

/**
 * 检测文件编码
 * @param {Buffer} buffer - 文件缓冲区
 * @returns {string} 编码格式
 */
function detectEncoding(buffer) {
  // 检测BOM
  if (buffer.length >= 3) {
    if (buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
      return 'utf8';
    }
  }
  if (buffer.length >= 2) {
    if (buffer[0] === 0xFF && buffer[1] === 0xFE) {
      return 'utf16le';
    }
    if (buffer[0] === 0xFE && buffer[1] === 0xFF) {
      return 'utf16be';
    }
  }
  
  // 简单的中文检测
  const sample = buffer.slice(0, Math.min(1000, buffer.length));
  const utf8Text = iconv.decode(sample, 'utf8');
  const gbkText = iconv.decode(sample, 'gbk');
  
  // 检查是否包含中文字符
  const chineseRegex = /[\u4e00-\u9fff]/;
  
  if (chineseRegex.test(utf8Text) && !utf8Text.includes('�')) {
    return 'utf8';
  }
  if (chineseRegex.test(gbkText) && !gbkText.includes('�')) {
    return 'gbk';
  }
  
  return 'utf8'; // 默认使用UTF-8
}

/**
 * 提取PDF文件内容
 * @param {string} filePath - 文件路径
 * @returns {Promise<string>} 文件内容
 */
async function extractPDFContent(filePath) {
  try {
    const dataBuffer = fs.readFileSync(filePath);
    const data = await pdfParse(dataBuffer);
    return data.text || '';
  } catch (error) {
    console.error(`PDF内容提取失败: ${filePath}`, error.message);
    return '';
  }
}

/**
 * 提取Word文档内容
 * @param {string} filePath - 文件路径
 * @returns {Promise<string>} 文件内容
 */
async function extractWordContent(filePath) {
  try {
    const result = await mammoth.extractRawText({ path: filePath });
    return result.value || '';
  } catch (error) {
    console.error(`Word文档内容提取失败: ${filePath}`, error.message);
    return '';
  }
}

/**
 * 提取文本文件内容
 * @param {string} filePath - 文件路径
 * @returns {Promise<string>} 文件内容
 */
async function extractTextContent(filePath) {
  try {
    const buffer = fs.readFileSync(filePath);
    const encoding = detectEncoding(buffer);
    const content = iconv.decode(buffer, encoding);
    return content || '';
  } catch (error) {
    console.error(`文本文件内容提取失败: ${filePath}`, error.message);
    return '';
  }
}

/**
 * 提取JSON文件内容
 * @param {string} filePath - 文件路径
 * @returns {Promise<string>} 文件内容
 */
async function extractJSONContent(filePath) {
  try {
    const content = await extractTextContent(filePath);
    const jsonData = JSON.parse(content);
    // 将JSON对象转换为可读的文本格式
    return JSON.stringify(jsonData, null, 2);
  } catch (error) {
    console.error(`JSON文件内容提取失败: ${filePath}`, error.message);
    return '';
  }
}

/**
 * 提取CSV文件内容
 * @param {string} filePath - 文件路径
 * @returns {Promise<string>} 文件内容
 */
async function extractCSVContent(filePath) {
  try {
    const content = await extractTextContent(filePath);
    // 简单处理CSV，将其转换为更可读的格式
    const lines = content.split('\n').filter(line => line.trim());
    if (lines.length === 0) return '';
    
    // 取前100行避免内容过长
    const limitedLines = lines.slice(0, 100);
    return limitedLines.join('\n');
  } catch (error) {
    console.error(`CSV文件内容提取失败: ${filePath}`, error.message);
    return '';
  }
}

/**
 * 提取代码文件内容
 * @param {string} filePath - 文件路径
 * @returns {Promise<string>} 文件内容
 */
async function extractCodeContent(filePath) {
  try {
    const content = await extractTextContent(filePath);
    // 对于代码文件，保留原始格式
    return content;
  } catch (error) {
    console.error(`代码文件内容提取失败: ${filePath}`, error.message);
    return '';
  }
}

/**
 * 根据MIME类型提取文件内容
 * @param {string} filePath - 文件路径
 * @param {string} mimeType - MIME类型
 * @returns {Promise<string>} 文件内容
 */
async function extractFileContent(filePath, mimeType) {
  if (!fs.existsSync(filePath)) {
    console.warn(`文件不存在: ${filePath}`);
    return '';
  }
  
  const fileExtension = path.extname(filePath).toLowerCase();
  
  try {
    // 根据MIME类型或文件扩展名选择合适的提取方法
    if (mimeType === 'application/pdf' || fileExtension === '.pdf') {
      return await extractPDFContent(filePath);
    }
    
    if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || 
        mimeType === 'application/msword' || 
        fileExtension === '.docx' || fileExtension === '.doc') {
      return await extractWordContent(filePath);
    }
    
    if (mimeType === 'application/json' || fileExtension === '.json') {
      return await extractJSONContent(filePath);
    }
    
    if (mimeType === 'text/csv' || fileExtension === '.csv') {
      return await extractCSVContent(filePath);
    }
    
    // 代码文件
    if (['.js', '.ts', '.jsx', '.tsx', '.py', '.java', '.cpp', '.c', '.h', '.css', '.html', '.xml', '.sql', '.php', '.rb', '.go', '.rs', '.swift', '.kt', '.scala', '.sh', '.bat', '.ps1'].includes(fileExtension)) {
      return await extractCodeContent(filePath);
    }
    
    // 文本文件（默认处理）
    if (mimeType && mimeType.startsWith('text/') || 
        ['.txt', '.md', '.markdown', '.log', '.ini', '.conf', '.cfg', '.yml', '.yaml', '.toml'].includes(fileExtension)) {
      return await extractTextContent(filePath);
    }
    
    // 对于未知类型，尝试作为文本文件处理
    console.log(`未知文件类型，尝试作为文本处理: ${filePath} (${mimeType})`);
    return await extractTextContent(filePath);
    
  } catch (error) {
    console.error(`文件内容提取失败: ${filePath}`, error.message);
    return '';
  }
}

/**
 * 清理和预处理文档内容
 * @param {string} content - 原始内容
 * @param {Object} options - 处理选项
 * @returns {string} 处理后的内容
 */
function preprocessContent(content, options = {}) {
  if (!content || typeof content !== 'string') return '';
  
  const {
    removeExtraWhitespace = true,
    removeEmptyLines = true,
    maxLength = 10000,
    preserveFormatting = false
  } = options;
  
  let processed = content;
  
  if (!preserveFormatting) {
    // 移除多余的空白字符
    if (removeExtraWhitespace) {
      processed = processed.replace(/\s+/g, ' ');
    }
    
    // 移除空行
    if (removeEmptyLines) {
      processed = processed.replace(/\n\s*\n/g, '\n');
    }
  }
  
  // 限制内容长度
  if (processed.length > maxLength) {
    processed = processed.substring(0, maxLength) + '...[内容已截断]';
  }
  
  return processed.trim();
}

/**
 * 批量处理文档
 * @param {Array} filePaths - 文件路径数组
 * @param {Object} options - 处理选项
 * @returns {Promise<Array>} 处理结果数组
 */
async function batchProcessDocuments(filePaths, options = {}) {
  const results = [];
  const { concurrency = 5 } = options;
  
  // 分批处理以避免内存溢出
  for (let i = 0; i < filePaths.length; i += concurrency) {
    const batch = filePaths.slice(i, i + concurrency);
    
    const batchPromises = batch.map(async (filePath) => {
      try {
        const content = await extractFileContent(filePath.path, filePath.mimeType);
        const processedContent = preprocessContent(content, options);
        
        return {
          id: filePath.id,
          path: filePath.path,
          content: processedContent,
          metadata: filePath.metadata || {},
          success: true
        };
      } catch (error) {
        console.error(`批量处理文档失败: ${filePath.path}`, error.message);
        return {
          id: filePath.id,
          path: filePath.path,
          content: '',
          metadata: filePath.metadata || {},
          success: false,
          error: error.message
        };
      }
    });
    
    const batchResults = await Promise.all(batchPromises);
    results.push(...batchResults);
  }
  
  return results;
}

module.exports = {
  detectEncoding,
  extractPDFContent,
  extractWordContent,
  extractTextContent,
  extractJSONContent,
  extractCSVContent,
  extractCodeContent,
  extractFileContent,
  preprocessContent,
  batchProcessDocuments
};