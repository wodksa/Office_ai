const axios = require('axios');

// DeepSeek API配置
const API_KEY = process.env.DEEPSEEK_API_KEY;
const API_BASE_URL = 'https://api.deepseek.com/v1/chat/completions';

/**
 * 使用DeepSeek API解析自然语言日程描述
 * @param {string} text - 用户输入的自然语言描述
 * @returns {Promise<Object>} 解析后的日程数据
 */
async function parseSchedule(text) {
    if (!API_KEY) {
        throw new Error('DeepSeek API密钥未配置');
    }

    const prompt = `请解析以下自然语言描述的日程信息，并以JSON格式返回结构化数据：

用户输入："${text}"

请返回以下格式的JSON（只返回JSON，不要其他文字）：
{
  "title": "日程标题",
  "description": "详细描述",
  "start_time": "YYYY-MM-DDTHH:mm",
  "end_time": "YYYY-MM-DDTHH:mm",
  "location": "地点",
  "category": "work|personal|meeting|appointment|reminder|other",
  "priority": "low|medium|high|urgent",
  "is_all_day": false,
  "reminder_time": 15
}

注意：
1. 如果没有明确的时间，请根据上下文推测合理的时间
2. 如果是相对时间（如"明天"、"下周"），请转换为具体日期
3. 如果没有结束时间，默认为开始时间后1小时
4. reminder_time单位为分钟，默认15分钟
5. 请确保返回的是有效的JSON格式`;

    try {
        const response = await axios.post(API_BASE_URL, {
            model: 'deepseek-chat',
            messages: [
                {
                    role: 'system',
                    content: '你是一个专业的日程管理助手，擅长解析自然语言并提取日程信息。请严格按照要求返回JSON格式的数据。'
                },
                {
                    role: 'user',
                    content: prompt
                }
            ],
            temperature: 0.1,
            max_tokens: 1000
        }, {
            headers: {
                'Authorization': `Bearer ${API_KEY}`,
                'Content-Type': 'application/json'
            },
            timeout: 10000
        });

        const aiResponse = response.data.choices[0].message.content.trim();
        
        // 尝试解析JSON
        let parsedData;
        try {
            // 提取JSON部分（去除可能的markdown格式）
            const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                parsedData = JSON.parse(jsonMatch[0]);
            } else {
                parsedData = JSON.parse(aiResponse);
            }
        } catch (parseError) {
            console.error('JSON解析失败:', parseError);
            console.error('AI返回内容:', aiResponse);
            throw new Error('AI返回的数据格式无效');
        }

        // 验证和补充必要字段
        const now = new Date();
        const defaultData = {
            title: parsedData.title || '新日程',
            description: parsedData.description || text,
            start_time: parsedData.start_time || now.toISOString().slice(0, 16),
            end_time: parsedData.end_time || new Date(now.getTime() + 60 * 60 * 1000).toISOString().slice(0, 16),
            location: parsedData.location || '',
            category: parsedData.category || 'other',
            priority: parsedData.priority || 'medium',
            is_all_day: parsedData.is_all_day || false,
            reminder_time: parsedData.reminder_time || 15
        };

        return defaultData;

    } catch (error) {
        console.error('DeepSeek API调用失败:', error);
        
        if (error.response) {
            console.error('API响应错误:', error.response.data);
            throw new Error(`API调用失败: ${error.response.status} ${error.response.statusText}`);
        } else if (error.request) {
            throw new Error('网络请求失败，请检查网络连接');
        } else {
            throw error;
        }
    }
}

/**
 * 生成日程提醒消息
 * @param {Object} schedule - 日程对象
 * @returns {Promise<string>} 提醒消息
 */
async function generateReminder(schedule) {
    if (!API_KEY) {
        return `提醒：您有一个日程 "${schedule.title}" 即将开始。`;
    }

    const prompt = `请为以下日程生成一个友好的提醒消息：

日程信息：
- 标题：${schedule.title}
- 时间：${schedule.start_time}
- 地点：${schedule.location || '无'}
- 描述：${schedule.description || '无'}

请生成一个简洁、友好的提醒消息（不超过100字）。`;

    try {
        const response = await axios.post(API_BASE_URL, {
            model: 'deepseek-chat',
            messages: [
                {
                    role: 'system',
                    content: '你是一个贴心的日程助手，请生成简洁友好的提醒消息。'
                },
                {
                    role: 'user',
                    content: prompt
                }
            ],
            temperature: 0.3,
            max_tokens: 200
        }, {
            headers: {
                'Authorization': `Bearer ${API_KEY}`,
                'Content-Type': 'application/json'
            },
            timeout: 5000
        });

        return response.data.choices[0].message.content.trim();

    } catch (error) {
        console.error('生成提醒消息失败:', error);
        return `提醒：您有一个日程 "${schedule.title}" 即将开始。`;
    }
}

/**
 * 分析日程模式
 * @param {Array} schedules - 日程数组
 * @returns {Promise<string>} 分析结果
 */
async function analyzeSchedulePattern(schedules) {
    if (!API_KEY || !schedules || schedules.length === 0) {
        return '暂无足够的日程数据进行分析。';
    }

    const scheduleText = schedules.map(s => 
        `${s.title} (${s.start_time}, ${s.category}, ${s.priority})`
    ).join('\n');

    const prompt = `请分析以下日程数据，总结用户的日程模式和习惯：

${scheduleText}

请从以下角度分析：
1. 时间偏好（喜欢在什么时间安排事务）
2. 分类分布（工作、个人、会议等的比例）
3. 优先级分布
4. 可能的改进建议

请用简洁的中文回复（不超过300字）。`;

    try {
        const response = await axios.post(API_BASE_URL, {
            model: 'deepseek-chat',
            messages: [
                {
                    role: 'system',
                    content: '你是一个专业的时间管理顾问，擅长分析用户的日程模式并提供建议。'
                },
                {
                    role: 'user',
                    content: prompt
                }
            ],
            temperature: 0.5,
            max_tokens: 500
        }, {
            headers: {
                'Authorization': `Bearer ${API_KEY}`,
                'Content-Type': 'application/json'
            },
            timeout: 10000
        });

        return response.data.choices[0].message.content.trim();

    } catch (error) {
        console.error('分析日程模式失败:', error);
        return '分析失败，请稍后重试。';
    }
}

module.exports = {
    parseSchedule,
    generateReminder,
    analyzeSchedulePattern
};