const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

class SQLiteManager {
  constructor() {
    this.db = null;
    this.SQL = null;
    this.dbPath = path.join(__dirname, '..', 'data', 'office_ai.db');
  }

  async init() {
    try {
      // 初始化sql.js
      this.SQL = await initSqlJs();
      
      // 确保数据目录存在
      const dataDir = path.dirname(this.dbPath);
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }

      // 尝试加载现有数据库文件
      let filebuffer;
      if (fs.existsSync(this.dbPath)) {
        filebuffer = fs.readFileSync(this.dbPath);
      }

      // 创建数据库实例
      this.db = new this.SQL.Database(filebuffer);
      console.log('SQLite数据库连接成功:', this.dbPath);
      
      // 启用外键约束
      this.db.exec('PRAGMA foreign_keys = ON');
      
      await this.initTables();
      
      // 保存数据库到文件
      this.saveDatabase();
    } catch (err) {
      console.error('SQLite数据库连接失败:', err.message);
      throw err;
    }
  }

  // 保存数据库到文件
  saveDatabase() {
    try {
      const data = this.db.export();
      fs.writeFileSync(this.dbPath, data);
    } catch (err) {
      console.error('保存数据库失败:', err);
    }
  }

  // 初始化数据库表
  async initTables() {
    try {
      // 创建用户表
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT UNIQUE NOT NULL,
          password TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // 创建会话表
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS chat_sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          title TEXT NOT NULL DEFAULT '新对话',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          last_message_time DATETIME,
          message_count INTEGER DEFAULT 0,
          is_deleted INTEGER DEFAULT 0,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
      `);

      // 创建文件表
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS files (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          filename TEXT NOT NULL,
          original_name TEXT NOT NULL,
          file_path TEXT NOT NULL,
          file_size INTEGER NOT NULL,
          mime_type TEXT,
          category TEXT DEFAULT '其他',
          description TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          is_deleted INTEGER DEFAULT 0,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
      `);

      // 创建聊天记录表
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS chat_messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          session_id INTEGER NOT NULL,
          message TEXT NOT NULL,
          response TEXT,
          message_type TEXT DEFAULT 'user' CHECK (message_type IN ('user', 'assistant')),
          file_id INTEGER DEFAULT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
          FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE,
          FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE SET NULL
        )
      `);

      // 创建智能日程表
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS schedules (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          title TEXT NOT NULL,
          description TEXT,
          start_time DATETIME NOT NULL,
          end_time DATETIME,
          location TEXT,
          reminder_time DATETIME,
          reminder_sent INTEGER DEFAULT 0,
          status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled')),
          priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
          category TEXT DEFAULT '其他',
          is_all_day INTEGER DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
      `);

      // 创建日程提醒记录表
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS schedule_reminders (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          schedule_id INTEGER NOT NULL,
          user_id INTEGER NOT NULL,
          reminder_type TEXT DEFAULT 'system' CHECK (reminder_type IN ('email', 'system', 'sms')),
          reminder_content TEXT NOT NULL,
          sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          status TEXT DEFAULT 'sent' CHECK (status IN ('sent', 'failed')),
          FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
      `);

      // 创建文档向量嵌入表
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS document_embeddings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          file_id INTEGER NOT NULL,
          user_id INTEGER NOT NULL,
          chunk_text TEXT NOT NULL,
          chunk_index INTEGER NOT NULL DEFAULT 0,
          embedding_vector TEXT,
          metadata TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
      `);

      // 创建RAG会话表
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS rag_sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          query_text TEXT NOT NULL,
          retrieved_chunks TEXT,
          generated_response TEXT,
          relevance_scores TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
      `);

      // 创建知识库分析表
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS knowledge_analysis (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          file_id INTEGER NOT NULL,
          user_id INTEGER NOT NULL,
          summary TEXT,
          tags TEXT,
          keywords TEXT,
          word_count INTEGER DEFAULT 0,
          char_count INTEGER DEFAULT 0,
          paragraph_count INTEGER DEFAULT 0,
          keyword_count INTEGER DEFAULT 0,
          analysis_time DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
      `);

      // 创建知识图谱节点表
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS knowledge_nodes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          node_type TEXT NOT NULL CHECK (node_type IN ('file', 'keyword', 'concept')),
          label TEXT NOT NULL,
          file_id INTEGER NULL,
          weight REAL DEFAULT 1.0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
          FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE
        )
      `);

      // 创建知识图谱边表
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS knowledge_edges (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          source_node_id INTEGER NOT NULL,
          target_node_id INTEGER NOT NULL,
          edge_type TEXT DEFAULT 'related',
          weight REAL DEFAULT 1.0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
          FOREIGN KEY (source_node_id) REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
          FOREIGN KEY (target_node_id) REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
          UNIQUE(source_node_id, target_node_id)
        )
      `);

      // 创建索引
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)');
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_id ON chat_sessions(user_id)');
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_files_user_id ON files(user_id)');
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_files_category ON files(category)');
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_chat_messages_user_session ON chat_messages(user_id, session_id)');
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_schedules_user_start_time ON schedules(user_id, start_time)');
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_schedules_reminder_time ON schedules(reminder_time, reminder_sent)');

      // 检查是否已存在默认用户
      const stmt = this.db.prepare('SELECT COUNT(*) as count FROM users WHERE username = ?');
      const result = stmt.get(['111']);
      
      if (result.count === 0) {
        // 插入默认用户（用户名: 111, 密码: Qw123456）
        const insertUser = this.db.prepare('INSERT INTO users (username, password) VALUES (?, ?)');
        const userResult = insertUser.run(['111', '$2a$10$RvGyCF86BEz2A5a/bnudNeg7yCMQGTdHSxXALTIl24041arKB./.G']);
        
        console.log('默认用户创建成功');
        
        const userId = userResult.lastInsertRowid;
        
        // 为默认用户创建默认会话
        const insertSession = this.db.prepare('INSERT INTO chat_sessions (user_id, title) VALUES (?, ?)');
        insertSession.run([userId, '默认对话']);

        // 插入示例日程数据
        const insertSchedule = this.db.prepare(`
          INSERT INTO schedules (user_id, title, description, start_time, end_time, category, priority, location) 
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        
        insertSchedule.run([userId, '项目会议', '讨论Q1项目进展和下一步计划', '2025-01-22 14:00:00', '2025-01-22 15:30:00', '工作', 'high', '会议室A']);
        insertSchedule.run([userId, '健身锻炼', '每周三次的健身计划', '2025-01-22 18:00:00', '2025-01-22 19:00:00', '个人', 'medium', '健身房']);
        insertSchedule.run([userId, '学习新技术', 'AI和机器学习相关课程', '2025-01-23 20:00:00', '2025-01-23 21:30:00', '学习', 'medium', '家里']);
      } else {
        console.log('默认用户已存在');
      }

      console.log('SQLite数据库表初始化完成');
      
      // 保存数据库
      this.saveDatabase();
    } catch (err) {
      console.error('数据库表初始化失败:', err);
      throw err;
    }
  }

  // 执行查询（SELECT）
  query(sql, params = []) {
    try {
      const stmt = this.db.prepare(sql);
      const rows = [];
      
      if (params.length > 0) {
        stmt.bind(params);
      }
      
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
      }
      
      stmt.free();
      return Promise.resolve([rows]); // 返回格式与mysql2保持一致
    } catch (err) {
      return Promise.reject(err);
    }
  }

  // 执行操作（INSERT, UPDATE, DELETE）
  execute(sql, params = []) {
    try {
      const stmt = this.db.prepare(sql);
      
      if (params.length > 0) {
        stmt.run(params);
      } else {
        stmt.run();
      }
      
      const result = {
        insertId: this.db.exec('SELECT last_insert_rowid()')[0]?.values[0]?.[0] || 0,
        affectedRows: this.db.getRowsModified()
      };
      
      stmt.free();
      
      // 保存数据库
      this.saveDatabase();
      
      return Promise.resolve([result]);
    } catch (err) {
      return Promise.reject(err);
    }
  }

  // 开始事务
  beginTransaction() {
    try {
      this.db.exec('BEGIN TRANSACTION');
      return Promise.resolve();
    } catch (err) {
      return Promise.reject(err);
    }
  }

  // 提交事务
  commit() {
    try {
      this.db.exec('COMMIT');
      this.saveDatabase();
      return Promise.resolve();
    } catch (err) {
      return Promise.reject(err);
    }
  }

  // 回滚事务
  rollback() {
    try {
      this.db.exec('ROLLBACK');
      return Promise.resolve();
    } catch (err) {
      return Promise.reject(err);
    }
  }

  // 关闭数据库连接
  close() {
    try {
      if (this.db) {
        this.saveDatabase();
        this.db.close();
        console.log('SQLite数据库连接已关闭');
      }
      return Promise.resolve();
    } catch (err) {
      return Promise.reject(err);
    }
  }
}

// 创建单例实例
const sqliteManager = new SQLiteManager();

module.exports = sqliteManager;