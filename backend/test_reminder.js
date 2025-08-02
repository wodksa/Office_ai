// 测试日程提醒功能的脚本
const mysql = require('mysql2/promise');
require('dotenv').config();

async function createTestSchedule() {
  try {
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '123456',
      database: process.env.DB_NAME || 'office_ai',
      charset: 'utf8mb4'
    });
    
    // 创建一个2分钟后开始的测试日程
    const now = new Date();
    const startTime = new Date(now.getTime() + 2 * 60 * 1000); // 2分钟后
    const endTime = new Date(startTime.getTime() + 30 * 60 * 1000); // 持续30分钟
    const reminderTime = new Date(startTime.getTime() - 1 * 60 * 1000); // 开始前1分钟提醒
    
    const scheduleData = {
      user_id: 1, // 假设用户ID为1
      title: '测试日程提醒',
      description: '这是一个用于测试提醒功能的日程',
      start_time: startTime.toISOString().slice(0, 19).replace('T', ' '),
      end_time: endTime.toISOString().slice(0, 19).replace('T', ' '),
      location: '测试地点',
      category: 'work',
      priority: 'high',
      reminder_time: reminderTime.toISOString().slice(0, 19).replace('T', ' '),
      reminder_sent: 0,
      status: 'pending'
    };
    
    const insertQuery = `
      INSERT INTO schedules (
        user_id, title, description, start_time, end_time, 
        reminder_time, location, category, priority, status, reminder_sent
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    const values = [
      scheduleData.user_id,
      scheduleData.title,
      scheduleData.description,
      scheduleData.start_time,
      scheduleData.end_time,
      scheduleData.reminder_time,
      scheduleData.location,
      scheduleData.category,
      scheduleData.priority,
      scheduleData.status,
      scheduleData.reminder_sent
    ];
    
    const [result] = await connection.execute(insertQuery, values);
    
    console.log('测试日程创建成功!');
    console.log('日程ID:', result.insertId);
    console.log('开始时间:', scheduleData.start_time);
    console.log('提醒时间:', scheduleData.reminder_time);
    console.log('请在1分钟后查看前端页面，应该会收到提醒弹窗');
    
    await connection.end();
  } catch (error) {
    console.error('创建测试日程失败:', error);
  }
}

// 运行测试
createTestSchedule();