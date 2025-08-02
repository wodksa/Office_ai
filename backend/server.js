const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const iconv = require('iconv-lite');
const cheerio = require('cheerio');

const db = require('./database/sqlite-manager');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// SQLite数据库管理器已在模块导入时初始化

// JWT中间件
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: '访问令牌缺失' });
  }

  jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key', (err, user) => {
    if (err) {
      return res.status(403).json({ error: '令牌无效' });
    }
    req.user = user;
    next();
  });
};

// SQLite数据库初始化已在sqlite-manager模块中处理

// 用户注册
app.post('/api/register', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: '用户名和密码不能为空' });
    }

    // 检查用户是否已存在
    const [existingUsers] = await db.query(
      'SELECT id FROM users WHERE username = ?',
      [username]
    );

    if (existingUsers.length > 0) {
      return res.status(400).json({ error: '用户名已存在' });
    }

    // 加密密码
    const hashedPassword = await bcrypt.hash(password, 10);

    // 创建用户
    const [result] = await db.execute(
      'INSERT INTO users (username, password) VALUES (?, ?)',
      [username, hashedPassword]
    );

    res.status(201).json({ 
      message: '注册成功',
      userId: result.insertId
    });
  } catch (error) {
    console.error('注册错误:', error);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

// 用户登录
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: '用户名和密码不能为空' });
    }

    // 查找用户
    const [users] = await db.query(
      'SELECT id, username, password FROM users WHERE username = ?',
      [username]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }

    const user = users[0];

    // 验证密码
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }

    // 生成JWT令牌
    const token = jwt.sign(
      { userId: user.id, username: user.username },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '24h' }
    );

    res.json({
      message: '登录成功',
      token,
      user: {
        id: user.id,
        username: user.username
      }
    });
  } catch (error) {
    console.error('登录错误:', error);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

// AI聊天接口
app.post('/api/chat', authenticateToken, async (req, res) => {
  try {
    const { message, fileId, sessionId, conversationHistory } = req.body;
    const userId = req.user.userId;

    if (!message) {
      return res.status(400).json({ 
        success: false,
        error: '消息内容不能为空' 
      });
    }

    // 验证会话是否属于当前用户
    if (sessionId) {
      const [sessions] = await db.query(
        'SELECT id FROM chat_sessions WHERE id = ? AND user_id = ?',
        [sessionId, userId]
      );
      if (sessions.length === 0) {
        return res.status(400).json({ 
          success: false,
          error: '无效的会话ID' 
        });
      }
    }

    let systemPrompt = '你是一个智能办公助手，专门帮助用户处理办公相关的问题和任务。请用简洁、专业的语言回答用户的问题。请根据对话历史上下文来理解用户的问题，保持对话的连贯性。';
    let userMessage = message;
    let fileContent = '';

    // 如果有文件ID，获取文件信息并提取文件内容
    if (fileId) {
      const [files] = await db.query(
        'SELECT * FROM files WHERE id = ? AND user_id = ?',
        [fileId, userId]
      );

      if (files.length > 0) {
        const file = files[0];
        systemPrompt += ` 用户正在询问关于文件 "${file.original_name}" 的问题，这是一个${file.category}类型的文件，大小为${(file.file_size / 1024).toFixed(2)}KB。`;
        
        // 提取文件内容
        try {
          if (fs.existsSync(file.file_path)) {
            fileContent = await extractFileContent(file.file_path, file.mime_type);
            userMessage = `关于文件 "${file.original_name}"：${message}\n\n文件内容：\n${fileContent}`;
          } else {
            userMessage = `关于文件 "${file.original_name}"：${message}\n\n注意：文件内容无法读取，文件可能已被移动或删除。`;
          }
        } catch (extractError) {
          console.error('文件内容提取失败:', extractError);
          userMessage = `关于文件 "${file.original_name}"：${message}\n\n注意：文件内容提取失败。`;
        }
      }
    }

    // 保存用户消息到数据库
    await db.execute(
      'INSERT INTO chat_messages (user_id, session_id, message, message_type, file_id) VALUES (?, ?, ?, ?, ?)',
      [userId, sessionId, message, 'user', fileId || null]
    );

    // 构建消息历史，包含系统提示、对话历史和当前消息
    let messages = [
      {
        role: 'system',
        content: systemPrompt
      }
    ];

    // 添加对话历史上下文（如果提供）
    if (conversationHistory && Array.isArray(conversationHistory) && conversationHistory.length > 0) {
      console.log('添加对话历史上下文:', conversationHistory.length, '条消息');
      
      // 限制历史消息数量，避免token过多
      const maxHistoryMessages = 10;
      const recentHistory = conversationHistory.slice(-maxHistoryMessages);
      
      recentHistory.forEach(historyMsg => {
        if (historyMsg.role && historyMsg.content) {
          messages.push({
            role: historyMsg.role === 'user' ? 'user' : 'assistant',
            content: historyMsg.content
          });
        }
      });
    }

    // 添加当前用户消息
    messages.push({
      role: 'user',
      content: userMessage
    });

    console.log('发送给DeepSeek的消息数量:', messages.length);

    // 调用DeepSeek API
    const deepseekResponse = await axios.post(
      'https://api.deepseek.com/v1/chat/completions',
      {
        model: 'deepseek-chat',
        messages: messages,
        max_tokens: 1500,
        temperature: 0.7
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );

    const aiResponse = deepseekResponse.data.choices[0].message.content;

    // 保存AI回复到数据库
    await db.execute(
      'INSERT INTO chat_messages (user_id, session_id, message, message_type, file_id) VALUES (?, ?, ?, ?, ?)',
      [userId, sessionId, aiResponse, 'assistant', fileId || null]
    );

    res.json({
      success: true,
      data: {
        reply: aiResponse,
        timestamp: new Date().toISOString(),
        file_analyzed: !!fileId,
        context_used: conversationHistory ? conversationHistory.length : 0
      }
    });
  } catch (error) {
    console.error('AI聊天错误:', error);
    if (error.response) {
      res.status(500).json({ 
        success: false,
        error: 'AI服务调用失败',
        details: error.response.data
      });
    } else {
      res.status(500).json({ 
        success: false,
        error: '服务器内部错误' 
      });
    }
  }
});

// 获取聊天历史
app.get('/api/chat/history', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const sessionId = req.query.sessionId;
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;

    if (!sessionId) {
      return res.status(400).json({ error: '会话ID不能为空' });
    }

    // 验证会话是否属于当前用户
    const [sessions] = await db.query(
      'SELECT id FROM chat_sessions WHERE id = ? AND user_id = ?',
      [sessionId, userId]
    );
    if (sessions.length === 0) {
      return res.status(400).json({ error: '无效的会话ID' });
    }

    const [messages] = await db.query(
      `SELECT id, message, message_type, created_at 
       FROM chat_messages 
       WHERE user_id = ? AND session_id = ? 
       ORDER BY created_at DESC 
       LIMIT ? OFFSET ?`,
      [userId, sessionId, limit, offset]
    );

    res.json({
      messages: messages.reverse(), // 按时间正序返回
      total: messages.length
    });
  } catch (error) {
    console.error('获取聊天历史错误:', error);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

// 清空聊天历史
app.delete('/api/chat/history', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const sessionId = req.body.sessionId;

    if (sessionId) {
      // 清空指定会话的聊天历史
      const [sessions] = await db.query(
        'SELECT id FROM chat_sessions WHERE id = ? AND user_id = ?',
        [sessionId, userId]
      );
      if (sessions.length === 0) {
        return res.status(400).json({ error: '无效的会话ID' });
      }

      await db.execute(
        'DELETE FROM chat_messages WHERE user_id = ? AND session_id = ?',
        [userId, sessionId]
      );

      res.json({ message: '会话聊天历史已清空' });
    } else {
      // 清空所有聊天历史
      await db.execute(
        'DELETE FROM chat_messages WHERE user_id = ?',
        [userId]
      );

      res.json({ message: '所有聊天历史已清空' });
    }
  } catch (error) {
    console.error('清空聊天历史错误:', error);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

// 创建新会话
app.post('/api/chat/sessions', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { title } = req.body;

    const sessionTitle = title || '新对话';

    const [result] = await db.execute(
      'INSERT INTO chat_sessions (user_id, title) VALUES (?, ?)',
      [userId, sessionTitle]
    );

    res.status(201).json({
      message: '会话创建成功',
      session: {
        id: result.insertId,
        title: sessionTitle,
        created_at: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('创建会话错误:', error);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

// 获取会话列表
app.get('/api/chat/sessions', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;

    const [sessions] = await db.query(
      `SELECT s.id, s.title, s.created_at, s.updated_at,
              COUNT(m.id) as message_count,
              MAX(m.created_at) as last_message_time
       FROM chat_sessions s
       LEFT JOIN chat_messages m ON s.id = m.session_id
       WHERE s.user_id = ?
       GROUP BY s.id, s.title, s.created_at, s.updated_at
       ORDER BY COALESCE(MAX(m.created_at), s.created_at) DESC`,
      [userId]
    );

    res.json({
      sessions: sessions.map(session => ({
        id: session.id,
        title: session.title,
        message_count: session.message_count,
        created_at: session.created_at,
        updated_at: session.updated_at,
        last_message_time: session.last_message_time
      }))
    });
  } catch (error) {
    console.error('获取会话列表错误:', error);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

// 更新会话标题
app.put('/api/chat/sessions/:sessionId', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const sessionId = req.params.sessionId;
    const { title } = req.body;

    if (!title) {
      return res.status(400).json({ error: '会话标题不能为空' });
    }

    // 验证会话是否属于当前用户
    const [sessions] = await db.query(
      'SELECT id FROM chat_sessions WHERE id = ? AND user_id = ?',
      [sessionId, userId]
    );
    if (sessions.length === 0) {
      return res.status(400).json({ error: '无效的会话ID' });
    }

    await db.execute(
      'UPDATE chat_sessions SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?',
      [title, sessionId, userId]
    );

    res.json({ message: '会话标题更新成功' });
  } catch (error) {
    console.error('更新会话标题错误:', error);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

// 删除会话
app.delete('/api/chat/sessions/:sessionId', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const sessionId = req.params.sessionId;

    // 验证会话是否属于当前用户
    const [sessions] = await db.query(
      'SELECT id FROM chat_sessions WHERE id = ? AND user_id = ?',
      [sessionId, userId]
    );
    if (sessions.length === 0) {
      return res.status(400).json({ error: '无效的会话ID' });
    }

    // 删除会话（会自动删除相关的聊天记录，因为有外键约束）
    await db.execute(
      'DELETE FROM chat_sessions WHERE id = ? AND user_id = ?',
      [sessionId, userId]
    );

    res.json({ message: '会话删除成功' });
  } catch (error) {
    console.error('删除会话错误:', error);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

// 创建上传目录
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// 文件类型配置
const allowedFileTypes = {
  '文档类': ['.pdf', '.doc', '.docx', '.txt', '.rtf', '.html', '.htm'],
  '表格类': ['.xls', '.xlsx', '.csv'],
  '演示类': ['.ppt', '.pptx'],
  '数据类': ['.json', '.xml', '.csv', '.sql', '.yaml', '.yml'],
  '图片类': ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg', '.ico'],
  '其他类': []
};

// 获取所有允许的文件扩展名
const getAllowedExtensions = () => {
  const extensions = new Set();
  Object.values(allowedFileTypes).forEach(types => {
    types.forEach(ext => extensions.add(ext));
  });
  return Array.from(extensions);
};

// 根据文件扩展名获取分类
const getFileCategory = (filename) => {
  const ext = path.extname(filename).toLowerCase();
  for (const [category, extensions] of Object.entries(allowedFileTypes)) {
    if (extensions.includes(ext)) {
      return category;
    }
  }
  return '其他';
};

// 文件内容提取函数
async function extractFileContent(filePath, mimeType) {
  try {
    const ext = path.extname(filePath).toLowerCase();
    
    switch (ext) {
      case '.pdf':
        const pdfBuffer = fs.readFileSync(filePath);
        const pdfData = await pdfParse(pdfBuffer);
        return pdfData.text;
        
      case '.docx':
        const docxResult = await mammoth.extractRawText({ path: filePath });
        return docxResult.value;
        
      case '.txt':
      case '.md':
      case '.json':
      case '.xml':
      case '.csv':
      case '.js':
      case '.html':
      case '.htm':
        // HTML文件特殊处理，提取纯文本内容用于RAG
        const htmlBuffer = fs.readFileSync(filePath);
        let htmlContent;
        try {
          // 首先尝试UTF-8
          htmlContent = htmlBuffer.toString('utf8');
          // 检查是否有乱码
          if (htmlContent.includes('�')) {
            throw new Error('UTF-8 decode failed');
          }
        } catch (e) {
          // 尝试GBK编码
          try {
            htmlContent = iconv.decode(htmlBuffer, 'gbk');
          } catch (e2) {
            // 最后尝试latin1
            htmlContent = htmlBuffer.toString('latin1');
          }
        }
        
        // 使用cheerio解析HTML并提取纯文本
        try {
          const $ = cheerio.load(htmlContent);
          // 移除script和style标签
          $('script, style').remove();
          // 提取纯文本内容
          const textContent = $.text().replace(/\s+/g, ' ').trim();
          return textContent;
        } catch (parseError) {
          console.error('HTML解析失败，返回原始内容:', parseError);
          // 如果解析失败，返回原始HTML内容
          return htmlContent;
        }
        
      case '.css':
      case '.py':
      case '.java':
      case '.cpp':
      case '.c':
      case '.h':
      case '.php':
      case '.rb':
      case '.go':
      case '.sql':
        // 读取文本文件，处理编码
        const buffer = fs.readFileSync(filePath);
        // 尝试检测编码
        let content;
        try {
          // 首先尝试UTF-8
          content = buffer.toString('utf8');
          // 检查是否有乱码
          if (content.includes('�')) {
            throw new Error('UTF-8 decode failed');
          }
        } catch (e) {
          // 尝试GBK编码
          try {
            content = iconv.decode(buffer, 'gbk');
          } catch (e2) {
            // 最后尝试latin1
            content = buffer.toString('latin1');
          }
        }
        return content;
        
      default:
        return '此文件类型暂不支持内容提取';
    }
  } catch (error) {
    console.error('文件内容提取失败:', error);
    return '文件内容提取失败: ' + error.message;
  }
}

// Multer配置
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // 根据文件类型创建子目录
    const category = getFileCategory(file.originalname);
    let subDir = 'others';
    
    switch(category) {
      case '文档类':
        subDir = 'documents';
        break;
      case '表格类':
        subDir = 'spreadsheets';
        break;
      case '演示类':
        subDir = 'presentations';
        break;
      case '数据类':
        subDir = 'data';
        break;
      case '图片类':
        subDir = 'images';
        break;
      case '其他类':
      default:
        subDir = 'others';
    }
    
    const targetDir = path.join(uploadDir, subDir);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    
    cb(null, targetDir);
  },
  filename: (req, file, cb) => {
    // 处理中文文件名编码
    let originalname = file.originalname;
    
    try {
      // 多重编码检测和修复
      if (Buffer.isBuffer(file.originalname)) {
        // 如果是Buffer，尝试正确解码
        originalname = iconv.decode(file.originalname, 'utf8');
      } else if (typeof file.originalname === 'string') {
        // 检查是否包含乱码字符或控制字符
        if (originalname.includes('�') || /[\x00-\x1f\x7f-\x9f]/.test(originalname)) {
          // 尝试多种编码方式解码
          const encodings = ['utf8', 'gbk', 'gb2312', 'big5', 'latin1'];
          let bestDecoded = originalname;
          
          for (const encoding of encodings) {
            try {
              // 先转换为Buffer再解码
              const buffer = Buffer.from(originalname, 'latin1');
              const decoded = iconv.decode(buffer, encoding);
              
              // 检查解码结果质量
              if (!decoded.includes('�') && decoded.length > 0 && 
                  !/[\x00-\x1f\x7f-\x9f]/.test(decoded)) {
                bestDecoded = decoded;
                console.log(`文件名编码检测成功: ${encoding} -> ${decoded}`);
                break;
              }
            } catch (e) {
              continue;
            }
          }
          originalname = bestDecoded;
        }
        
        // 额外的Unicode规范化
        originalname = originalname.normalize('NFC');
      }
      
      // 确保文件名是有效的UTF-8字符串
      originalname = Buffer.from(originalname, 'utf8').toString('utf8');
      
    } catch (e) {
      console.log('文件名编码处理失败，使用时间戳文件名:', e.message);
      // 如果编码处理失败，使用时间戳作为文件名
      const ext = path.extname(file.originalname || '.txt');
      originalname = `file_${Date.now()}${ext}`;
    }
    
    // 保持原始文件名，但添加时间戳避免冲突
    const timestamp = Date.now();
    const randomSuffix = Math.round(Math.random() * 1E9);
    const ext = path.extname(originalname);
    const nameWithoutExt = path.basename(originalname, ext);
    
    // 清理文件名中的非法字符，但保留中文字符
    const cleanName = nameWithoutExt.replace(/[<>:"/\\|?*\x00-\x1f\x7f-\x9f]/g, '_');
    
    // 生成格式: file_时间戳_随机数_原始名称.扩展名
    const filename = `file_${timestamp}_${randomSuffix}_${cleanName}${ext}`;
    console.log(`最终文件名: ${filename}`);
    cb(null, filename);
  }
});

// 文件过滤器
const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedExts = getAllowedExtensions();
  
  if (allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error(`不支持的文件类型: ${ext}。支持的类型: ${allowedExts.join(', ')}`), false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB限制
  }
});

// 修复文件名编码的函数
const fixFilenameEncoding = (originalname) => {
  try {
    if (!originalname) return 'unknown_file';
    
    let fixedName = originalname;
    
    // 如果是Buffer，直接解码
    if (Buffer.isBuffer(originalname)) {
      fixedName = iconv.decode(originalname, 'utf8');
    } else if (typeof originalname === 'string') {
      // 检查是否包含乱码字符
      if (fixedName.includes('�') || /[\x00-\x1f\x7f-\x9f]/.test(fixedName)) {
        // 尝试多种编码方式解码
        const encodings = ['utf8', 'gbk', 'gb2312', 'big5'];
        let bestDecoded = fixedName;
        
        for (const encoding of encodings) {
          try {
            // 将字符串转换为Buffer，然后用指定编码解码
            const buffer = Buffer.from(fixedName, 'latin1');
            const decoded = iconv.decode(buffer, encoding);
            
            // 检查解码结果质量
            if (!decoded.includes('�') && decoded.length > 0 && 
                !/[\x00-\x1f\x7f-\x9f]/.test(decoded)) {
              bestDecoded = decoded;
              console.log(`文件名编码修复成功: ${encoding} -> ${decoded}`);
              break;
            }
          } catch (e) {
            continue;
          }
        }
        fixedName = bestDecoded;
      }
      
      // Unicode规范化
      fixedName = fixedName.normalize('NFC');
    }
    
    // 确保是有效的UTF-8字符串
    fixedName = Buffer.from(fixedName, 'utf8').toString('utf8');
    
    // 移除或替换非法字符，但保留中文字符
    fixedName = fixedName.replace(/[<>:"/\\|?*\x00-\x1f\x7f-\x9f]/g, '_');
    
    return fixedName || 'unknown_file';
  } catch (e) {
    console.log('文件名编码修复失败:', e.message);
    return `file_${Date.now()}`;
  }
};

// 文件上传接口
app.post('/api/upload', authenticateToken, upload.array('files', 10), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ 
        success: false,
        error: '没有上传文件' 
      });
    }

    const userId = req.user.userId;
    const uploadedFiles = [];

    // 处理每个上传的文件
    for (const file of req.files) {
      // 修复原始文件名编码
      const fixedOriginalName = fixFilenameEncoding(file.originalname);
      const category = getFileCategory(fixedOriginalName);
      
      console.log(`原始文件名: ${file.originalname}`);
      console.log(`修复后文件名: ${fixedOriginalName}`);

      // 保存文件信息到数据库，使用修复后的文件名
      const [result] = await db.execute(
        `INSERT INTO files (user_id, filename, original_name, file_path, file_size, mime_type, category, created_at) 
         VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [
          userId,
          file.filename,
          fixedOriginalName, // 使用修复后的文件名
          file.path,
          file.size,
          file.mimetype,
          category
        ]
      );

      uploadedFiles.push({
        id: result.insertId,
        filename: file.filename,
        original_name: fixedOriginalName, // 返回修复后的文件名
        size: file.size,
        type: file.mimetype,
        category: category,
        created_at: new Date().toISOString()
      });
    }

    res.json({
      success: true,
      message: `成功上传 ${uploadedFiles.length} 个文件`,
      data: {
        files: uploadedFiles
      }
    });
  } catch (error) {
    console.error('文件上传错误:', error);
    res.status(500).json({ 
      success: false,
      error: error.message || '文件上传失败' 
    });
  }
});

// 获取文件列表
app.get('/api/files', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const category = req.query.category;
    const search = req.query.search;
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;

    let query = `
      SELECT id, filename, original_name, file_size, mime_type, category, created_at 
      FROM files 
      WHERE user_id = ?
    `;
    let params = [userId];

    // 分类筛选
    if (category && category !== '全部' && category !== 'all') {
      query += ' AND category = ?';
      params.push(category);
    }

    // 搜索功能
    if (search && search.trim()) {
      query += ' AND (original_name LIKE ? OR filename LIKE ?)';
      const searchTerm = `%${search.trim()}%`;
      params.push(searchTerm, searchTerm);
    }

    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const [files] = await db.query(query, params);

    // 获取总数
    let countQuery = 'SELECT COUNT(*) as total FROM files WHERE user_id = ?';
    let countParams = [userId];
    
    if (category && category !== '全部' && category !== 'all') {
      countQuery += ' AND category = ?';
      countParams.push(category);
    }
    
    if (search && search.trim()) {
      countQuery += ' AND (original_name LIKE ? OR filename LIKE ?)';
      const searchTerm = `%${search.trim()}%`;
      countParams.push(searchTerm, searchTerm);
    }
    
    const [totalResult] = await db.query(countQuery, countParams);

    // 按分类统计文件数量
    const [categoryCounts] = await db.query(
      `SELECT category, COUNT(*) as count 
       FROM files 
       WHERE user_id = ? 
       GROUP BY category`,
      [userId]
    );

    // 构建统计数据
    const stats = {
      total: totalResult[0].total,
      documents: 0,
      spreadsheets: 0,
      presentations: 0,
      data: 0,
      images: 0,
      others: 0
    };

    categoryCounts.forEach(item => {
      switch(item.category) {
        case '文档类':
          stats.documents += item.count;
          break;
        case '表格类':
          stats.spreadsheets += item.count;
          break;
        case '演示类':
          stats.presentations += item.count;
          break;
        case '数据类':
          stats.data += item.count;
          break;
        case '图片类':
          stats.images += item.count;
          break;
        case '其他类':
        default:
          stats.others += item.count;
      }
    });

    res.json({
      success: true,
      data: {
        files: files,
        stats: stats
      }
    });
  } catch (error) {
    console.error('获取文件列表错误:', error);
    res.status(500).json({ 
      success: false,
      error: '获取文件列表失败' 
    });
  }
});

// 删除文件
app.delete('/api/files/:id', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const fileId = req.params.id;

    // 获取文件信息
    const [files] = await db.query(
      'SELECT file_path, original_name FROM files WHERE id = ? AND user_id = ?',
      [fileId, userId]
    );

    if (files.length === 0) {
      return res.status(404).json({ 
        success: false,
        error: '文件不存在' 
      });
    }

    const filePath = files[0].file_path;
    const originalName = files[0].original_name;

    // 删除数据库记录
    await db.execute(
      'DELETE FROM files WHERE id = ? AND user_id = ?',
      [fileId, userId]
    );

    // 删除物理文件
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    res.json({ 
      success: true,
      message: `文件 "${originalName}" 删除成功` 
    });
  } catch (error) {
    console.error('删除文件错误:', error);
    res.status(500).json({ 
      success: false,
      error: '删除文件失败' 
    });
  }
});

// 下载文件
app.get('/api/files/:id/download', async (req, res) => {
  try {
    const fileId = req.params.id;
    const token = req.query.token || req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ error: '访问令牌缺失' });
    }
    
    // 验证token
    let userId;
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
      userId = decoded.userId;
    } catch (err) {
      return res.status(401).json({ error: '无效的访问令牌' });
    }

    // 获取文件信息
    const [files] = await db.query(
      'SELECT file_path, original_name, mime_type FROM files WHERE id = ? AND user_id = ?',
      [fileId, userId]
    );

    if (files.length === 0) {
      return res.status(404).json({ error: '文件不存在' });
    }

    const filePath = files[0].file_path;
    const originalName = files[0].original_name;
    const mimeType = files[0].mime_type;

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: '文件不存在' });
    }

    // 如果是PDF文件且请求预览，设置适当的响应头
    if (mimeType === 'application/pdf' && req.query.preview === 'true') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'inline; filename="' + encodeURIComponent(originalName) + '"');
      res.sendFile(path.resolve(filePath));
    } else {
      res.download(filePath, originalName);
    }
  } catch (error) {
    console.error('下载文件错误:', error);
    res.status(500).json({ error: '下载文件失败' });
  }
});

// 获取文件内容（用于预览）
app.get('/api/files/:id/content', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const fileId = req.params.id;

    // 获取文件信息
    const [files] = await db.query(
      'SELECT file_path, original_name, mime_type, file_size FROM files WHERE id = ? AND user_id = ?',
      [fileId, userId]
    );

    if (files.length === 0) {
      return res.status(404).json({ error: '文件不存在' });
    }

    const filePath = files[0].file_path;
    const originalName = files[0].original_name;
    const mimeType = files[0].mime_type;
    const fileSize = files[0].file_size;

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: '文件不存在' });
    }

    // 检查文件大小限制（预览限制为10MB）
    if (fileSize > 10 * 1024 * 1024) {
      return res.status(413).json({ error: '文件过大，无法预览' });
    }

    // 根据文件类型返回内容
    const fileExtension = originalName.split('.').pop().toLowerCase();
    
    if (['html', 'htm'].includes(fileExtension)) {
      // HTML文件，直接渲染
      const content = fs.readFileSync(filePath, 'utf8');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(content);
    } else if (['txt', 'md', 'json', 'csv', 'xml', 'js', 'py', 'java', 'cpp', 'c', 'go', 'css', 'php', 'rb', 'swift', 'kt', 'ts', 'jsx', 'tsx', 'vue', 'sql', 'sh', 'bat', 'yml', 'yaml', 'ini', 'conf'].includes(fileExtension)) {
      // 文本文件，直接读取内容
      const content = fs.readFileSync(filePath, 'utf8');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.send(content);
    } else if (['docx', 'doc'].includes(fileExtension)) {
      // Word文档处理
      try {
        const result = await mammoth.convertToHtml({ path: filePath }, {
          convertImage: mammoth.images.imgElement(function(image) {
            return image.readAsBase64String().then(function(imageBuffer) {
              return {
                src: "data:" + image.contentType + ";base64," + imageBuffer
              };
            });
          })
        });
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(`
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <style>
              body { font-family: Arial, sans-serif; margin: 20px; line-height: 1.6; }
              img { max-width: 100%; height: auto; }
            </style>
          </head>
          <body>
            ${result.value}
          </body>
          </html>
        `);
      } catch (err) {
        console.error('Word文档转换错误:', err);
        res.status(500).json({ error: 'Word文档处理失败' });
      }
    } else {
      // 其他文件类型不支持内容预览
      res.status(415).json({ error: '不支持的文件类型' });
    }
  } catch (error) {
    console.error('获取文件内容错误:', error);
    res.status(500).json({ error: '获取文件内容失败' });
  }
});

// 文件内容提取
app.get('/api/files/:id/extract', authenticateToken, async (req, res) => {
  try {
    const fileId = req.params.id;
    const userId = req.user.userId;
    
    // 查询文件信息
    const [files] = await db.query(
      'SELECT * FROM files WHERE id = ? AND user_id = ?',
      [fileId, userId]
    );
    
    if (files.length === 0) {
      return res.status(404).json({ error: '文件不存在' });
    }
    
    const file = files[0];
    const filePath = file.file_path;
    
    // 检查文件是否存在
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: '文件不存在' });
    }
    
    // 提取文件内容
    const content = await extractFileContent(filePath, file.mime_type);
    
    res.json({
      success: true,
      file: {
        id: file.id,
        name: file.original_name,
        type: file.mime_type,
        size: file.file_size,
        category: file.category
      },
      content: content
    });
  } catch (error) {
    console.error('文件内容提取失败:', error);
    res.status(500).json({ error: '文件内容提取失败' });
  }
});

// 知识库搜索API - 增强版本
app.post('/api/knowledge/search', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { query, fileTypes = [], limit = 10, searchMode = 'hybrid' } = req.body;
    
    if (!query || query.trim().length === 0) {
      return res.status(400).json({ error: '搜索关键词不能为空' });
    }
    
    // 构建SQL查询条件
    let sql = `
      SELECT id, original_name, mime_type, category, file_size, created_at, file_path
      FROM files 
      WHERE user_id = ? AND (
        original_name LIKE ? OR 
        category LIKE ?
      )
    `;
    
    const params = [userId, `%${query}%`, `%${query}%`];
    
    // 如果指定了文件类型，添加过滤条件
    if (fileTypes.length > 0) {
      const typeConditions = fileTypes.map(() => 'category = ?').join(' OR ');
      sql += ` AND (${typeConditions})`;
      params.push(...fileTypes);
    }
    
    sql += ` ORDER BY created_at DESC LIMIT ?`;
    params.push(limit * 2); // 获取更多候选文件
    
    const [files] = await db.query(sql, params);
    
    // 对每个文件进行内容搜索和语义分析
    const searchResults = [];
    const keywords = extractKeywords(query);
    
    for (const file of files) {
      try {
        // 提取文件内容
        const content = await extractFileContent(file.file_path, file.mime_type);
        
        if (content) {
          // 多种搜索模式
          let isRelevant = false;
          let relevanceScore = 0;
          let snippets = [];
          
          if (searchMode === 'exact' || searchMode === 'hybrid') {
            // 精确匹配
            if (content.toLowerCase().includes(query.toLowerCase())) {
              isRelevant = true;
              snippets = extractSnippets(content, query, 3);
              relevanceScore += calculateRelevanceScore(content, query) * 0.6;
            }
          }
          
          if (searchMode === 'semantic' || searchMode === 'hybrid') {
            // 语义搜索（基于关键词匹配）
            let keywordMatches = 0;
            let keywordSnippets = [];
            
            for (const keyword of keywords) {
              if (content.toLowerCase().includes(keyword.toLowerCase())) {
                keywordMatches++;
                const kwSnippets = extractSnippets(content, keyword, 1);
                keywordSnippets.push(...kwSnippets);
              }
            }
            
            if (keywordMatches > 0) {
              isRelevant = true;
              relevanceScore += (keywordMatches / keywords.length) * 0.4;
              if (snippets.length === 0) {
                snippets = keywordSnippets.slice(0, 3);
              }
            }
          }
          
          // 文件名相关性加分
          if (file.original_name.toLowerCase().includes(query.toLowerCase())) {
            relevanceScore += 0.2;
            isRelevant = true;
          }
          
          if (isRelevant) {
            searchResults.push({
              file: {
                id: file.id,
                name: file.original_name,
                type: file.mime_type,
                category: file.category,
                size: file.file_size,
                created_at: file.created_at
              },
              snippets: snippets.length > 0 ? snippets : [content.substring(0, 200) + '...'],
              relevanceScore: Math.min(1, relevanceScore),
              matchType: searchMode
            });
          }
        }
      } catch (error) {
        console.error(`文件 ${file.original_name} 内容提取失败:`, error);
        // 即使内容提取失败，也包含文件信息（基于文件名匹配）
        if (file.original_name.toLowerCase().includes(query.toLowerCase())) {
          searchResults.push({
            file: {
              id: file.id,
              name: file.original_name,
              type: file.mime_type,
              category: file.category,
              size: file.file_size,
              created_at: file.created_at
            },
            snippets: [`文件名匹配: ${file.original_name}`],
            relevanceScore: 0.3,
            matchType: 'filename'
          });
        }
      }
    }
    
    // 按相关性排序
    searchResults.sort((a, b) => b.relevanceScore - a.relevanceScore);
    
    res.json({
      success: true,
      query: query,
      searchMode: searchMode,
      keywords: keywords,
      totalResults: searchResults.length,
      results: searchResults.slice(0, limit)
    });
    
  } catch (error) {
    console.error('知识库搜索错误:', error);
    res.status(500).json({ error: '知识库搜索失败' });
  }
});

// 提取文本片段的辅助函数
function extractSnippets(content, query, maxSnippets = 3) {
  const snippets = [];
  const queryLower = query.toLowerCase();
  const contentLower = content.toLowerCase();
  const snippetLength = 200; // 每个片段的长度
  
  let startIndex = 0;
  let foundCount = 0;
  
  while (foundCount < maxSnippets) {
    const index = contentLower.indexOf(queryLower, startIndex);
    if (index === -1) break;
    
    // 计算片段的开始和结束位置
    const snippetStart = Math.max(0, index - snippetLength / 2);
    const snippetEnd = Math.min(content.length, index + queryLower.length + snippetLength / 2);
    
    let snippet = content.substring(snippetStart, snippetEnd);
    
    // 添加省略号
    if (snippetStart > 0) snippet = '...' + snippet;
    if (snippetEnd < content.length) snippet = snippet + '...';
    
    // 高亮关键词
    const regex = new RegExp(`(${query})`, 'gi');
    snippet = snippet.replace(regex, '**$1**');
    
    snippets.push(snippet);
    foundCount++;
    startIndex = index + queryLower.length;
  }
  
  return snippets.length > 0 ? snippets : [content.substring(0, Math.min(200, content.length)) + '...'];
}

// 增强的相关性分数计算函数
function calculateRelevanceScore(content, query) {
  if (!content || !query) return 0;
  
  const contentLower = content.toLowerCase();
  const queryKeywords = extractKeywords(query);
  
  if (queryKeywords.length === 0) return 0;
  
  let totalScore = 0;
  let matchedKeywords = 0;
  
  queryKeywords.forEach(keyword => {
    const keywordLower = keyword.toLowerCase();
    
    // 精确匹配得分
    const exactMatches = (contentLower.match(new RegExp(keywordLower, 'g')) || []).length;
    if (exactMatches > 0) {
      matchedKeywords++;
      // TF-IDF 启发式计算
      const tf = exactMatches / content.split(/\s+/).length; // 词频
      const idf = Math.log(1000 / (exactMatches + 1)); // 逆文档频率近似
      totalScore += tf * idf * 10;
    }
    
    // 模糊匹配得分（权重较低）
    const words = contentLower.split(/\s+/);
    words.forEach(word => {
      if (fuzzyMatch(word, keywordLower, 0.7)) {
        totalScore += 0.3;
      }
    });
    
    // 前缀匹配得分
    words.forEach(word => {
      if (word.startsWith(keywordLower) || keywordLower.startsWith(word)) {
        totalScore += 0.5;
      }
    });
  });
  
  // 关键词覆盖率加权
  const coverageBonus = (matchedKeywords / queryKeywords.length) * 2;
  totalScore += coverageBonus;
  
  // 内容长度归一化
  const lengthNormalization = Math.log(content.length + 1) / 10;
  totalScore = totalScore / lengthNormalization;
  
  return Math.min(10, Math.max(0, totalScore)); // 限制在0-10之间
}

// AI对话中的智能知识库检索API - 全面增强版本
app.post('/api/chat/knowledge-search', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { message, context = [] } = req.body;
    
    if (!message || message.trim().length === 0) {
      return res.json({ success: true, results: [], debug: { reason: 'Empty message' } });
    }
    
    console.log(`[知识库搜索] 用户 ${userId} 搜索: "${message}"`);
    
    // 从用户消息和上下文中提取关键词
    const keywords = extractKeywords(message);
    const contextKeywords = context.length > 0 ? 
      extractKeywords(context.slice(-3).map(c => c.content).join(' ')) : [];
    
    const allKeywords = [...new Set([...keywords, ...contextKeywords])];
    
    console.log(`[知识库搜索] 提取的关键词:`, { keywords, contextKeywords, allKeywords });
    
    if (allKeywords.length === 0) {
      return res.json({ 
        success: true, 
        results: [], 
        debug: { reason: 'No keywords extracted', originalMessage: message }
      });
    }
    
    // 获取用户的所有文件进行全文搜索
    const [allFiles] = await db.query(
      `SELECT id, original_name, mime_type, category, file_size, file_path, created_at
       FROM files 
       WHERE user_id = ?
       ORDER BY created_at DESC`,
      [userId]
    );
    
    console.log(`[知识库搜索] 找到 ${allFiles.length} 个文件`);
    
    if (allFiles.length === 0) {
      return res.json({ 
        success: true, 
        results: [], 
        debug: { reason: 'No files found for user', userId }
      });
    }
    
    const searchResults = [];
    let processedCount = 0;
    let errorCount = 0;
    
    // 对每个文件进行智能匹配
    for (const file of allFiles) {
      try {
        processedCount++;
        
        // 文件名和分类的初步匹配
        let fileNameScore = 0;
        let categoryScore = 0;
        
        allKeywords.forEach(keyword => {
          // 文件名匹配（精确、模糊、前缀）
          if (file.original_name.toLowerCase().includes(keyword.toLowerCase())) {
            fileNameScore += 2;
          } else if (fuzzyMatch(file.original_name, keyword, 0.6)) {
            fileNameScore += 1;
          }
          
          // 分类匹配
          if (file.category && file.category.toLowerCase().includes(keyword.toLowerCase())) {
            categoryScore += 1;
          }
        });
        
        // 提取文件内容进行全文搜索
        let content = '';
        try {
          if (fs.existsSync(file.file_path)) {
            content = await extractFileContent(file.file_path, file.mime_type);
          }
        } catch (extractError) {
          console.error(`[知识库搜索] 文件内容提取失败: ${file.original_name}`, extractError);
          errorCount++;
        }
        
        if (!content && fileNameScore === 0 && categoryScore === 0) {
          continue; // 跳过无内容且文件名不匹配的文件
        }
        
        // 计算内容匹配分数
        let contentScore = 0;
        let matchedKeywords = [];
        let allSnippets = [];
        
        if (content) {
          const contentLower = content.toLowerCase();
          
          allKeywords.forEach(keyword => {
            const keywordLower = keyword.toLowerCase();
            
            // 精确匹配
            if (contentLower.includes(keywordLower)) {
              contentScore += 3;
              matchedKeywords.push(keyword);
              const snippets = extractSnippets(content, keyword, 2);
              allSnippets.push(...snippets);
            }
            // 模糊匹配
            else {
              const words = contentLower.split(/\s+/);
              let fuzzyMatches = 0;
              words.forEach(word => {
                if (fuzzyMatch(word, keywordLower, 0.7)) {
                  fuzzyMatches++;
                }
              });
              if (fuzzyMatches > 0) {
                contentScore += fuzzyMatches * 0.5;
                matchedKeywords.push(keyword + '(模糊)');
              }
            }
          });
        }
        
        // 计算总分数
        const totalScore = fileNameScore + categoryScore + contentScore;
        
        if (totalScore > 0) {
          // 计算相关性分数
          const relevanceScore = content ? 
            calculateRelevanceScore(content, allKeywords.join(' ')) : 0;
          
          // 时间衰减因子（新文件权重更高）
          const daysSinceCreation = (Date.now() - new Date(file.created_at).getTime()) / (1000 * 60 * 60 * 24);
          const timeDecay = Math.max(0.1, 1 - (daysSinceCreation / 365)); // 一年内的文件权重较高
          
          const finalScore = (totalScore + relevanceScore) * timeDecay;
          
          searchResults.push({
            file: {
              id: file.id,
              name: file.original_name,
              type: file.mime_type,
              category: file.category,
              size: file.file_size,
              created_at: file.created_at
            },
            matchedKeywords: [...new Set(matchedKeywords)],
            snippets: allSnippets.slice(0, 3),
            scores: {
              fileName: fileNameScore,
              category: categoryScore,
              content: contentScore,
              relevance: relevanceScore,
              timeDecay: timeDecay,
              final: finalScore
            },
            hasContent: !!content
          });
        }
      } catch (error) {
        console.error(`[知识库搜索] 处理文件失败: ${file.original_name}`, error);
        errorCount++;
      }
    }
    
    // 按最终分数排序
    searchResults.sort((a, b) => b.scores.final - a.scores.final);
    
    // 取前10个结果
    const topResults = searchResults.slice(0, 10);
    
    console.log(`[知识库搜索] 搜索完成: 处理 ${processedCount} 个文件, 错误 ${errorCount} 个, 匹配 ${searchResults.length} 个, 返回 ${topResults.length} 个`);
    
    res.json({
      success: true,
      query: {
        message: message,
        keywords: keywords,
        contextKeywords: contextKeywords,
        allKeywords: allKeywords
      },
      results: {
        total: searchResults.length,
        returned: topResults.length,
        items: topResults
      },
      stats: {
        filesProcessed: processedCount,
        filesWithErrors: errorCount,
        totalMatches: searchResults.length
      },
      hasResults: topResults.length > 0,
      // 兼容旧版本字段
      knowledgeResults: topResults,
      totalMatches: searchResults.length
    });
    
  } catch (error) {
    console.error('[知识库搜索] 系统错误:', error);
    res.status(500).json({ 
      success: false,
      error: '知识库检索失败',
      details: error.message
    });
  }
});

// 知识库文档分析和标签生成API
app.post('/api/knowledge/analyze', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { fileId } = req.body;
    
    if (!fileId) {
      return res.status(400).json({ error: '文件ID不能为空' });
    }
    
    // 获取文件信息
    const [files] = await db.query(
      'SELECT * FROM files WHERE id = ? AND user_id = ?',
      [fileId, userId]
    );
    
    if (files.length === 0) {
      return res.status(404).json({ error: '文件不存在' });
    }
    
    const file = files[0];
    
    try {
      const content = await extractFileContent(file.file_path, file.mime_type);
      
      if (!content) {
        return res.status(400).json({ error: '无法提取文件内容' });
      }
      
      // 生成文档摘要（取前500字符）
      const summary = content.length > 500 ? 
        content.substring(0, 500) + '...' : content;
      
      // 提取关键词作为标签
      const keywords = extractKeywords(content);
      const tags = keywords.slice(0, 10); // 最多10个标签
      
      // 计算文档统计信息
      const stats = {
        wordCount: content.split(/\s+/).length,
        charCount: content.length,
        paragraphs: content.split(/\n\s*\n/).length,
        keywords: keywords.length
      };
      
      res.json({
        success: true,
        analysis: {
          fileId: fileId,
          fileName: file.original_name,
          summary: summary,
          tags: tags,
          stats: stats,
          lastAnalyzed: new Date().toISOString()
        }
      });
      
    } catch (error) {
      console.error('文件内容分析失败:', error);
      res.status(500).json({ error: '文件分析失败' });
    }
    
  } catch (error) {
    console.error('知识库分析错误:', error);
    res.status(500).json({ error: '分析失败' });
  }
});

// 批量分析知识库API
app.post('/api/knowledge/batch-analyze', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { limit = 50 } = req.body;
    
    // 获取用户的所有文件
    const [files] = await db.query(
      'SELECT id, original_name, mime_type, file_path FROM files WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
      [userId, limit]
    );
    
    const results = [];
    let processed = 0;
    let errors = 0;
    
    for (const file of files) {
      try {
        const content = await extractFileContent(file.file_path, file.mime_type);
        
        if (content && content.length > 100) {
          const summary = content.length > 500 ? 
            content.substring(0, 500) + '...' : content;
          
          const keywords = extractKeywords(content);
          
          results.push({
            fileId: file.id,
            fileName: file.original_name,
            summary: summary.substring(0, 200),
            keywords: keywords.slice(0, 5),
            processed: true
          });
          
          processed++;
        }
      } catch (error) {
        console.error(`批量分析文件失败: ${file.original_name}`, error);
        errors++;
      }
    }
    
    res.json({
      success: true,
      summary: {
        totalFiles: files.length,
        processed: processed,
        errors: errors,
        skipped: files.length - processed - errors
      },
      results: results
    });
    
  } catch (error) {
    console.error('批量分析错误:', error);
    res.status(500).json({ error: '批量分析失败' });
  }
});

// 知识图谱构建API
app.post('/api/knowledge/graph', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { includeCategories = [], minConnections = 2 } = req.body;
    
    // 获取用户的所有文件
    let query = 'SELECT id, original_name, category, file_path, mime_type FROM files WHERE user_id = ?';
    let params = [userId];
    
    if (includeCategories.length > 0) {
      const placeholders = includeCategories.map(() => '?').join(',');
      query += ` AND category IN (${placeholders})`;
      params.push(...includeCategories);
    }
    
    const [files] = await db.query(query, params);
    
    // 构建知识图谱节点和边
    const nodes = [];
    const edges = [];
    const keywordMap = new Map();
    
    // 处理每个文件，提取关键词
    for (const file of files) {
      try {
        const content = await extractFileContent(file.file_path, file.mime_type);
        if (content) {
          const keywords = extractKeywords(content).slice(0, 8);
          
          // 添加文件节点
          nodes.push({
            id: `file_${file.id}`,
            label: file.original_name,
            type: 'file',
            category: file.category,
            size: Math.min(content.length / 100, 50)
          });
          
          // 处理关键词
          keywords.forEach(keyword => {
            if (!keywordMap.has(keyword)) {
              keywordMap.set(keyword, {
                files: [],
                count: 0
              });
            }
            
            const keywordData = keywordMap.get(keyword);
            keywordData.files.push(file.id);
            keywordData.count++;
          });
        }
      } catch (error) {
        console.error(`处理文件失败: ${file.original_name}`, error);
      }
    }
    
    // 添加关键词节点和边
    keywordMap.forEach((data, keyword) => {
      if (data.count >= minConnections) {
        // 添加关键词节点
        nodes.push({
          id: `keyword_${keyword}`,
          label: keyword,
          type: 'keyword',
          count: data.count,
          size: Math.min(data.count * 5, 30)
        });
        
        // 添加文件到关键词的边
        data.files.forEach(fileId => {
          edges.push({
            from: `file_${fileId}`,
            to: `keyword_${keyword}`,
            type: 'contains',
            weight: 1
          });
        });
        
        // 添加文件间的关联边（通过共同关键词）
        for (let i = 0; i < data.files.length; i++) {
          for (let j = i + 1; j < data.files.length; j++) {
            const edgeId = `${Math.min(data.files[i], data.files[j])}_${Math.max(data.files[i], data.files[j])}`;
            
            // 检查是否已存在该边
            const existingEdge = edges.find(e => 
              e.id === edgeId || 
              (e.from === `file_${data.files[i]}` && e.to === `file_${data.files[j]}`) ||
              (e.from === `file_${data.files[j]}` && e.to === `file_${data.files[i]}`)
            );
            
            if (!existingEdge) {
              edges.push({
                id: edgeId,
                from: `file_${data.files[i]}`,
                to: `file_${data.files[j]}`,
                type: 'related',
                weight: 1,
                label: keyword
              });
            }
          }
        }
      }
    });
    
    // 计算图谱统计信息
    const stats = {
      totalNodes: nodes.length,
      fileNodes: nodes.filter(n => n.type === 'file').length,
      keywordNodes: nodes.filter(n => n.type === 'keyword').length,
      totalEdges: edges.length,
      avgConnections: edges.length > 0 ? (edges.length * 2 / nodes.length).toFixed(2) : 0
    };
    
    res.json({
      success: true,
      graph: {
        nodes: nodes,
        edges: edges
      },
      stats: stats,
      generatedAt: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('知识图谱构建错误:', error);
    res.status(500).json({ error: '知识图谱构建失败' });
  }
});

// 增强的关键词提取函数
function extractKeywords(text) {
  if (!text || typeof text !== 'string') return [];
  
  // 扩展的停用词列表
  const stopWords = new Set([
    '的', '了', '在', '是', '我', '有', '和', '就', '不', '人', '都', '一', '一个', '上', '也', '很', '到', '说', '要', '去', '你', '会', '着', '没有', '看', '好', '自己', '这',
    '那', '他', '她', '它', '们', '我们', '你们', '他们', '这个', '那个', '什么', '怎么', '为什么', '哪里', '什么时候', '如何', '能够', '可以', '应该', '必须',
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'have', 'has', 'had', 'do', 'does', 'did',
    'will', 'would', 'could', 'should', 'may', 'might', 'can', 'this', 'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them'
  ]);
  
  // 预处理文本：保留中英文、数字和常见符号
  const cleanText = text
    .toLowerCase()
    .replace(/[^\u4e00-\u9fa5a-zA-Z0-9\s\-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  
  // 分词并过滤
  const words = cleanText
    .split(/\s+/)
    .filter(word => {
      // 过滤条件：长度大于1，不是停用词，不是纯数字
      return word.length > 1 && 
             !stopWords.has(word) && 
             !/^\d+$/.test(word);
    });
  
  // 计算词频
  const wordFreq = {};
  words.forEach(word => {
    wordFreq[word] = (wordFreq[word] || 0) + 1;
  });
  
  // 按词频排序，取前15个关键词
  const sortedWords = Object.entries(wordFreq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([word]) => word);
  
  return sortedWords;
}

// 模糊匹配函数
function fuzzyMatch(text, query, threshold = 0.6) {
  if (!text || !query) return false;
  
  const textLower = text.toLowerCase();
  const queryLower = query.toLowerCase();
  
  // 精确匹配
  if (textLower.includes(queryLower)) return true;
  
  // 计算编辑距离
  const editDistance = calculateEditDistance(textLower, queryLower);
  const maxLength = Math.max(textLower.length, queryLower.length);
  const similarity = 1 - (editDistance / maxLength);
  
  return similarity >= threshold;
}

// 计算编辑距离（Levenshtein距离）
function calculateEditDistance(str1, str2) {
  const matrix = [];
  
  for (let i = 0; i <= str2.length; i++) {
    matrix[i] = [i];
  }
  
  for (let j = 0; j <= str1.length; j++) {
    matrix[0][j] = j;
  }
  
  for (let i = 1; i <= str2.length; i++) {
    for (let j = 1; j <= str1.length; j++) {
      if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // 替换
          matrix[i][j - 1] + 1,     // 插入
          matrix[i - 1][j] + 1      // 删除
        );
      }
    }
  }
  
  return matrix[str2.length][str1.length];
}

// 引入RAG模块
const { generateAnswer, simpleRAG } = require('./services/rag-generator');

// RAG增强对话API
app.post('/api/chat/rag', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { message, sessionId, includeDebugInfo = false, conversationHistory = [] } = req.body;
    
    if (!message || message.trim().length === 0) {
      return res.status(400).json({ error: '消息内容不能为空' });
    }
    
    if (!sessionId) {
      return res.status(400).json({ error: '会话ID不能为空' });
    }
    
    console.log(`[RAG对话] 用户 ${userId} 在会话 ${sessionId} 中提问: "${message}"`);
    
    // 验证会话是否属于当前用户
    const [sessions] = await db.query(
      'SELECT id FROM chat_sessions WHERE id = ? AND user_id = ?',
      [sessionId, userId]
    );
    if (sessions.length === 0) {
      return res.status(400).json({ error: '无效的会话ID' });
    }
    
    // 获取对话历史（如果没有传入conversationHistory）
    let messageHistory = conversationHistory;
    if (!messageHistory || messageHistory.length === 0) {
      const [historyRows] = await db.query(
        `SELECT message, message_type, created_at 
         FROM chat_messages 
         WHERE user_id = ? AND session_id = ? 
         ORDER BY created_at DESC 
         LIMIT 10`,
        [userId, sessionId]
      );
      
      // 转换为对话历史格式并反转顺序（最新的在后面）
      messageHistory = historyRows.reverse().map(row => ({
        role: row.message_type === 'user' ? 'user' : 'assistant',
        content: row.message
      }));
    }
    
    // 获取用户的所有文件
    const [userFiles] = await db.query(
      `SELECT id, original_name, file_path, mime_type, category, file_size, created_at
       FROM files 
       WHERE user_id = ?
       ORDER BY created_at DESC`,
      [userId]
    );
    
    console.log(`[RAG对话] 找到 ${userFiles.length} 个用户文件`);
    
    // 准备文档数据
    const documents = [];
    let processedCount = 0;
    let errorCount = 0;
    
    for (const file of userFiles) {
      try {
        const content = await extractFileContent(file.file_path, file.mime_type);
        if (content && content.trim().length > 0) {
          documents.push({
            id: file.id,
            content: content,
            metadata: {
              name: file.original_name,
              type: file.mime_type,
              category: file.category,
              size: file.file_size,
              created_at: file.created_at
            }
          });
          processedCount++;
        }
      } catch (error) {
        console.error(`[RAG对话] 处理文件失败: ${file.original_name}`, error.message);
        errorCount++;
      }
    }
    
    console.log(`[RAG对话] 成功处理 ${processedCount} 个文档，失败 ${errorCount} 个`);
    
    // 保存用户消息到数据库
    await db.execute(
      'INSERT INTO chat_messages (user_id, session_id, message, message_type) VALUES (?, ?, ?, ?)',
      [userId, sessionId, message, 'user']
    );
    
    // 使用RAG生成答案，传入对话历史
    const ragResult = await generateAnswer(message, documents, {
      topK: 3,
      temperature: 0.3,
      includeDebugInfo: includeDebugInfo,
      language: 'zh',
      conversationHistory: messageHistory
    });
    
    if (!ragResult.success) {
      throw new Error(ragResult.error);
    }
    
    // 保存AI回复到数据库
    await db.execute(
      'INSERT INTO chat_messages (user_id, session_id, message, message_type) VALUES (?, ?, ?, ?)',
      [userId, sessionId, ragResult.answer, 'assistant']
    );
    
    // 构建响应
    const response = {
      success: true,
      data: {
        reply: ragResult.answer,
        timestamp: new Date().toISOString(),
        ragEnhanced: true,
        retrievedDocuments: ragResult.retrievedDocuments,
        stats: {
          ...ragResult.stats,
          processedFiles: processedCount,
          errorFiles: errorCount
        }
      }
    };
    
    if (includeDebugInfo && ragResult.debug) {
      response.debug = ragResult.debug;
    }
    
    console.log(`[RAG对话] 回复生成完成，使用了 ${ragResult.retrievedDocuments.length} 个文档作为上下文`);
    res.json(response);
    
  } catch (error) {
    console.error('[RAG对话] 处理失败:', error.message);
    res.status(500).json({
      success: false,
      error: '生成回复失败',
      details: error.message
    });
  }
});

// 简化的RAG问答API（无需会话）
app.post('/api/rag/ask', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { question, fileIds = [], topK = 3 } = req.body;
    
    if (!question || question.trim().length === 0) {
      return res.status(400).json({ error: '问题不能为空' });
    }
    
    console.log(`[RAG问答] 用户 ${userId} 提问: "${question}"`);
    
    // 获取指定文件或所有文件
    let query, params;
    if (fileIds.length > 0) {
      const placeholders = fileIds.map(() => '?').join(',');
      query = `SELECT id, original_name, file_path, mime_type, category, file_size, created_at
               FROM files 
               WHERE user_id = ? AND id IN (${placeholders})
               ORDER BY created_at DESC`;
      params = [userId, ...fileIds];
    } else {
      query = `SELECT id, original_name, file_path, mime_type, category, file_size, created_at
               FROM files 
               WHERE user_id = ?
               ORDER BY created_at DESC`;
      params = [userId];
    }
    
    const [userFiles] = await db.query(query, params);
    console.log(`[RAG问答] 找到 ${userFiles.length} 个文件`);
    
    if (userFiles.length === 0) {
      return res.json({
        success: true,
        answer: '抱歉，没有找到相关文档来回答您的问题。请先上传一些文档。',
        retrievedDocuments: [],
        stats: {
          totalDocuments: 0,
          retrievedCount: 0,
          hasContext: false
        }
      });
    }
    
    // 准备文档数据
    const documents = [];
    for (const file of userFiles) {
      try {
        const content = await extractFileContent(file.file_path, file.mime_type);
        if (content && content.trim().length > 0) {
          documents.push({
            id: file.id,
            content: content,
            metadata: {
              name: file.original_name,
              type: file.mime_type,
              category: file.category,
              size: file.file_size,
              created_at: file.created_at
            }
          });
        }
      } catch (error) {
        console.error(`[RAG问答] 处理文件失败: ${file.original_name}`, error.message);
      }
    }
    
    // 使用RAG生成答案
    const ragResult = await generateAnswer(question, documents, {
      topK: topK,
      temperature: 0.3,
      language: 'zh'
    });
    
    console.log(`[RAG问答] 问答完成，使用了 ${ragResult.retrievedDocuments.length} 个文档`);
    res.json(ragResult);
    
  } catch (error) {
    console.error('[RAG问答] 处理失败:', error.message);
    res.status(500).json({
      success: false,
      error: '问答处理失败',
      details: error.message
    });
  }
});

// RAG系统状态检查API
app.get('/api/rag/status', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    
    // 获取用户文件统计
    const [fileStats] = await db.query(
      `SELECT 
         COUNT(*) as totalFiles,
         SUM(CASE WHEN mime_type LIKE 'text/%' THEN 1 ELSE 0 END) as textFiles,
         SUM(CASE WHEN mime_type = 'application/pdf' THEN 1 ELSE 0 END) as pdfFiles,
         SUM(CASE WHEN mime_type LIKE 'application/vnd.openxmlformats%' THEN 1 ELSE 0 END) as officeFiles,
         SUM(file_size) as totalSize
       FROM files 
       WHERE user_id = ?`,
      [userId]
    );
    
    // 检查DeepSeek API配置
    const hasApiKey = !!process.env.DEEPSEEK_API_KEY;
    const apiKeyMasked = hasApiKey ? 
      process.env.DEEPSEEK_API_KEY.substring(0, 8) + '...' : 
      '未配置';
    
    res.json({
      success: true,
      status: {
        ragEnabled: hasApiKey,
        apiKey: apiKeyMasked,
        userFiles: fileStats[0] || {
          totalFiles: 0,
          textFiles: 0,
          pdfFiles: 0,
          officeFiles: 0,
          totalSize: 0
        },
        supportedFormats: [
          'PDF (.pdf)',
          'Word文档 (.docx, .doc)',
          '文本文件 (.txt, .md)',
          'JSON文件 (.json)',
          'CSV文件 (.csv)',
          '代码文件 (.js, .py, .java, .cpp, .html, .css, .htm, 等)'
        ],
        features: {
          semanticSearch: true,
          contextualAnswering: true,
          multiDocumentRetrieval: true,
          chineseSupport: true
        }
      },
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('[RAG状态] 检查失败:', error.message);
    res.status(500).json({
      success: false,
      error: '状态检查失败'
    });
  }
});

// ==================== 智能日程管理 API ====================

// 智能创建日程
app.post('/api/schedule/create', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { input, manualData } = req.body;
    
    if (!input && !manualData) {
      return res.status(400).json({ 
        success: false,
        error: '请提供日程输入或手动数据' 
      });
    }
    
    let scheduleData;
    
    if (manualData) {
      // 手动输入的结构化数据
      scheduleData = {
        success: true,
        ...manualData
      };
    } else {
      // 使用AI解析自然语言输入
      scheduleData = await parseScheduleWithAI(input, userId);
    }
    
    if (!scheduleData.success) {
      return res.status(400).json({
        success: false,
        error: scheduleData.message || '日程解析失败'
      });
    }
    
    // 验证必要字段
    if (!scheduleData.title || !scheduleData.start_time) {
      return res.status(400).json({
        success: false,
        error: '日程标题和开始时间不能为空'
      });
    }
    
    // 插入数据库
    const [result] = await db.execute(
      `INSERT INTO schedules 
       (user_id, title, description, start_time, end_time, location, reminder_time, priority, category) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        scheduleData.title,
        scheduleData.description || null,
        scheduleData.start_time,
        scheduleData.end_time || null,
        scheduleData.location || null,
        scheduleData.reminder_time || null,
        scheduleData.priority || 'medium',
        scheduleData.category || '其他'
      ]
    );
    
    res.status(201).json({
      success: true,
      message: '日程创建成功',
      data: {
        id: result.insertId,
        ...scheduleData,
        created_at: new Date().toISOString()
      }
    });
    
  } catch (error) {
    console.error('创建日程失败:', error);
    res.status(500).json({
      success: false,
      error: '服务器内部错误'
    });
  }
});

// 获取日程列表
app.get('/api/schedule/list', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { 
      start_date, 
      end_date, 
      status = 'all', 
      category = 'all',
      priority = 'all',
      page = 1, 
      limit = 50 
    } = req.query;
    
    let whereConditions = ['user_id = ?'];
    let queryParams = [userId];
    
    // 时间范围过滤
    if (start_date) {
      whereConditions.push('start_time >= ?');
      queryParams.push(start_date);
    }
    if (end_date) {
      whereConditions.push('start_time <= ?');
      queryParams.push(end_date);
    }
    
    // 状态过滤
    if (status !== 'all') {
      whereConditions.push('status = ?');
      queryParams.push(status);
    }
    
    // 分类过滤
    if (category !== 'all') {
      whereConditions.push('category = ?');
      queryParams.push(category);
    }
    
    // 优先级过滤
    if (priority !== 'all') {
      whereConditions.push('priority = ?');
      queryParams.push(priority);
    }
    
    const offset = (parseInt(page) - 1) * parseInt(limit);
    
    const [schedules] = await db.query(
      `SELECT * FROM schedules 
       WHERE ${whereConditions.join(' AND ')} 
       ORDER BY start_time ASC 
       LIMIT ? OFFSET ?`,
      [...queryParams, parseInt(limit), offset]
    );
    
    // 获取总数
    const [countResult] = await db.query(
      `SELECT COUNT(*) as total FROM schedules 
       WHERE ${whereConditions.join(' AND ')}`,
      queryParams
    );
    
    res.json({
      success: true,
      data: {
        schedules: schedules,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: countResult[0].total,
          pages: Math.ceil(countResult[0].total / parseInt(limit))
        }
      }
    });
    
  } catch (error) {
    console.error('获取日程列表失败:', error);
    res.status(500).json({
      success: false,
      error: '服务器内部错误'
    });
  }
});

// 获取单个日程详情
app.get('/api/schedule/:id', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const scheduleId = req.params.id;
    
    const [schedules] = await db.query(
      'SELECT * FROM schedules WHERE id = ? AND user_id = ?',
      [scheduleId, userId]
    );
    
    if (schedules.length === 0) {
      return res.status(404).json({
        success: false,
        error: '日程不存在'
      });
    }
    
    res.json({
      success: true,
      data: schedules[0]
    });
    
  } catch (error) {
    console.error('获取日程详情失败:', error);
    res.status(500).json({
      success: false,
      error: '服务器内部错误'
    });
  }
});

// 更新日程
app.put('/api/schedule/:id', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const scheduleId = req.params.id;
    const updateData = req.body;
    
    // 验证日程是否存在且属于当前用户
    const [existingSchedules] = await db.query(
      'SELECT id FROM schedules WHERE id = ? AND user_id = ?',
      [scheduleId, userId]
    );
    
    if (existingSchedules.length === 0) {
      return res.status(404).json({
        success: false,
        error: '日程不存在'
      });
    }
    
    // 构建更新字段
    const allowedFields = ['title', 'description', 'start_time', 'end_time', 'location', 'reminder_time', 'status', 'priority', 'category'];
    const updateFields = [];
    const updateValues = [];
    
    for (const field of allowedFields) {
      if (updateData[field] !== undefined) {
        updateFields.push(`${field} = ?`);
        updateValues.push(updateData[field]);
      }
    }
    
    if (updateFields.length === 0) {
      return res.status(400).json({
        success: false,
        error: '没有提供要更新的字段'
      });
    }
    
    updateFields.push('updated_at = datetime(\'now\')');
    updateValues.push(scheduleId, userId);
    
    await db.execute(
      `UPDATE schedules SET ${updateFields.join(', ')} WHERE id = ? AND user_id = ?`,
      updateValues
    );
    
    // 如果更新了提醒时间，重置提醒状态
    if (updateData.reminder_time) {
      await db.execute(
        'UPDATE schedules SET reminder_sent = 0 WHERE id = ? AND user_id = ?',
        [scheduleId, userId]
      );
    }
    
    res.json({
      success: true,
      message: '日程更新成功'
    });
    
  } catch (error) {
    console.error('更新日程失败:', error);
    res.status(500).json({
      success: false,
      error: '服务器内部错误'
    });
  }
});

// 删除日程
app.delete('/api/schedule/:id', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const scheduleId = req.params.id;
    
    const [result] = await db.execute(
      'DELETE FROM schedules WHERE id = ? AND user_id = ?',
      [scheduleId, userId]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        error: '日程不存在'
      });
    }
    
    res.json({
      success: true,
      message: '日程删除成功'
    });
    
  } catch (error) {
    console.error('删除日程失败:', error);
    res.status(500).json({
      success: false,
      error: '服务器内部错误'
    });
  }
});

// 获取今日日程
app.get('/api/schedule/today', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const today = new Date();
    const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    
    const [schedules] = await db.query(
      `SELECT * FROM schedules 
       WHERE user_id = ? 
       AND start_time >= ? 
       AND start_time < ? 
       AND status = 'pending'
       ORDER BY start_time ASC`,
      [userId, startOfDay, endOfDay]
    );
    
    res.json({
      success: true,
      data: {
        date: today.toISOString().split('T')[0],
        schedules: schedules,
        count: schedules.length
      }
    });
    
  } catch (error) {
    console.error('获取今日日程失败:', error);
    res.status(500).json({
      success: false,
      error: '服务器内部错误'
    });
  }
});

// 获取即将到来的日程
app.get('/api/schedule/upcoming', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { days = 7, limit = 10 } = req.query;
    
    const now = new Date();
    const futureDate = new Date(now.getTime() + parseInt(days) * 24 * 60 * 60 * 1000);
    
    const [schedules] = await db.query(
      `SELECT * FROM schedules 
       WHERE user_id = ? 
       AND start_time >= ? 
       AND start_time <= ? 
       AND status = 'pending'
       ORDER BY start_time ASC 
       LIMIT ?`,
      [userId, now, futureDate, parseInt(limit)]
    );
    
    res.json({
      success: true,
      data: {
        schedules: schedules,
        period: `${days}天内`,
        count: schedules.length
      }
    });
    
  } catch (error) {
    console.error('获取即将到来的日程失败:', error);
    res.status(500).json({
      success: false,
      error: '服务器内部错误'
    });
  }
});

// 获取日程统计
app.get('/api/schedule/stats', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    
    // 总体统计
    const [totalStats] = await db.query(
      `SELECT 
         COUNT(*) as total,
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
         SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled
       FROM schedules WHERE user_id = ?`,
      [userId]
    );
    
    // 按分类统计
    const [categoryStats] = await db.query(
      `SELECT category, COUNT(*) as count 
       FROM schedules 
       WHERE user_id = ? 
       GROUP BY category 
       ORDER BY count DESC`,
      [userId]
    );
    
    // 按优先级统计
    const [priorityStats] = await db.query(
      `SELECT priority, COUNT(*) as count 
       FROM schedules 
       WHERE user_id = ? AND status = 'pending'
       GROUP BY priority`,
      [userId]
    );
    
    // 本周日程
    const now = new Date();
    const startOfWeek = new Date(now.setDate(now.getDate() - now.getDay()));
    const endOfWeek = new Date(now.setDate(now.getDate() - now.getDay() + 6));
    
    const [weekStats] = await db.query(
      `SELECT COUNT(*) as thisWeek 
       FROM schedules 
       WHERE user_id = ? 
       AND start_time >= ? 
       AND start_time <= ? 
       AND status = 'pending'`,
      [userId, startOfWeek, endOfWeek]
    );
    
    res.json({
      success: true,
      data: {
        total: totalStats[0],
        byCategory: categoryStats,
        byPriority: priorityStats,
        thisWeek: weekStats[0].thisWeek
      }
    });
    
  } catch (error) {
    console.error('获取日程统计失败:', error);
    res.status(500).json({
      success: false,
      error: '服务器内部错误'
    });
  }
});

// 获取提醒历史
app.get('/api/schedule/reminders', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { page = 1, limit = 20 } = req.query;
    
    const offset = (parseInt(page) - 1) * parseInt(limit);
    
    const [reminders] = await db.query(
      `SELECT sr.*, s.title, s.start_time 
       FROM schedule_reminders sr 
       JOIN schedules s ON sr.schedule_id = s.id 
       WHERE sr.user_id = ? 
       ORDER BY sr.sent_at DESC 
       LIMIT ? OFFSET ?`,
      [userId, parseInt(limit), offset]
    );
    
    const [countResult] = await db.query(
      'SELECT COUNT(*) as total FROM schedule_reminders WHERE user_id = ?',
      [userId]
    );
    
    res.json({
      success: true,
      data: {
        reminders: reminders,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: countResult[0].total,
          pages: Math.ceil(countResult[0].total / parseInt(limit))
        }
      }
    });
    
  } catch (error) {
    console.error('获取提醒历史失败:', error);
    res.status(500).json({
      success: false,
      error: '服务器内部错误'
    });
  }
});

// 引入路由
const scheduleRoutes = require('./routes/schedule');

// 使用路由
app.use('/api/schedule', scheduleRoutes);

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    service: 'Office AI Backend',
    features: {
      rag: !!process.env.DEEPSEEK_API_KEY,
      knowledgeBase: true,
      fileManagement: true,
      smartSchedule: true
    }
  });
});

// 智能日程解析函数
async function parseScheduleWithAI(userInput, userId) {
  try {
    const systemPrompt = `你是一个智能日程助手，专门负责解析用户的日程安排输入。请根据用户的输入，提取出日程的关键信息，并以JSON格式返回。

要求：
1. 仔细分析用户输入中的时间信息（日期、时间）
2. 提取日程标题、描述、地点等信息
3. 设置合理的提醒时间（通常在开始时间前15-30分钟）
4. 判断优先级（low/medium/high）
5. 分类日程类型（工作、会议、个人、学习、娱乐、其他）

返回格式（必须是有效的JSON）：
{
  "title": "日程标题",
  "description": "详细描述",
  "start_time": "YYYY-MM-DD HH:MM:SS",
  "end_time": "YYYY-MM-DD HH:MM:SS",
  "location": "地点",
  "reminder_time": "YYYY-MM-DD HH:MM:SS",
  "priority": "medium",
  "category": "分类",
  "success": true,
  "message": "解析成功的提示信息"
}

如果无法解析，返回：
{
  "success": false,
  "message": "无法解析的原因"
}

注意：
- 时间格式必须是 YYYY-MM-DD HH:MM:SS
- 如果用户没有指定具体时间，请合理推测
- 如果是相对时间（如"明天"、"下周"），请转换为具体日期
- 当前时间参考：${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`;

    const response = await axios.post(
      'https://api.deepseek.com/v1/chat/completions',
      {
        model: 'deepseek-chat',
        messages: [
          {
            role: 'system',
            content: systemPrompt
          },
          {
            role: 'user',
            content: userInput
          }
        ],
        max_tokens: 1000,
        temperature: 0.3
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );

    const aiResponse = response.data.choices[0].message.content;
    console.log('AI解析结果:', aiResponse);

    // 尝试解析JSON
    try {
      const parsedResult = JSON.parse(aiResponse);
      return parsedResult;
    } catch (jsonError) {
      console.error('JSON解析失败:', jsonError);
      // 尝试提取JSON部分
      const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const extractedResult = JSON.parse(jsonMatch[0]);
          return extractedResult;
        } catch (extractError) {
          console.error('提取JSON失败:', extractError);
        }
      }
      
      return {
        success: false,
        message: 'AI返回格式错误，无法解析日程信息'
      };
    }
  } catch (error) {
    console.error('AI日程解析失败:', error);
    return {
      success: false,
      message: 'AI服务调用失败，请稍后重试'
    };
  }
}











// 启动服务器
app.listen(PORT, async () => {
  console.log(`服务器运行在端口 ${PORT}`);
  await db.init();
});

// 优雅关闭
process.on('SIGTERM', async () => {
  console.log('正在关闭服务器...');
  await db.close();
  process.exit(0);
});