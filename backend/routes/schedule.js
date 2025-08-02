const express = require('express');
const router = express.Router();
const { parseSchedule, generateReminder, analyzeSchedulePattern } = require('../services/schedule-service');

// 模拟数据库存储（实际项目中应使用真实数据库）
let schedules = [];

/**
 * POST /api/schedule/parse
 * 解析自然语言日程描述
 */
router.post('/parse', async (req, res) => {
    try {
        const { text } = req.body;
        
        if (!text || typeof text !== 'string' || text.trim().length === 0) {
            return res.status(400).json({
                success: false,
                message: '请提供有效的日程描述文本'
            });
        }

        console.log('开始解析日程:', text);
        const parsedData = await parseSchedule(text.trim());
        
        res.json({
            success: true,
            data: parsedData,
            message: 'AI解析成功'
        });
        
    } catch (error) {
        console.error('解析日程失败:', error);
        res.status(500).json({
            success: false,
            message: error.message || '解析失败，请稍后重试'
        });
    }
});

/**
 * POST /api/schedule/create
 * 创建新日程
 */
router.post('/create', async (req, res) => {
    try {
        const scheduleData = req.body;
        
        // 验证必要字段
        if (!scheduleData.title || !scheduleData.start_time) {
            return res.status(400).json({
                success: false,
                message: '标题和开始时间是必填字段'
            });
        }

        // 生成唯一ID
        const newSchedule = {
            id: Date.now().toString(),
            ...scheduleData,
            created_at: new Date().toISOString(),
            status: 'pending'
        };

        // 保存到模拟数据库
        schedules.push(newSchedule);
        
        console.log('创建日程成功:', newSchedule.title);
        
        res.json({
            success: true,
            data: newSchedule,
            message: '日程创建成功'
        });
        
    } catch (error) {
        console.error('创建日程失败:', error);
        res.status(500).json({
            success: false,
            message: '创建日程失败，请稍后重试'
        });
    }
});

/**
 * GET /api/schedule/list
 * 获取日程列表
 */
router.get('/list', (req, res) => {
    try {
        const { start_date, end_date, category, priority } = req.query;
        
        let filteredSchedules = [...schedules];
        
        // 按日期范围过滤
        if (start_date) {
            filteredSchedules = filteredSchedules.filter(s => 
                new Date(s.start_time) >= new Date(start_date)
            );
        }
        
        if (end_date) {
            filteredSchedules = filteredSchedules.filter(s => 
                new Date(s.start_time) <= new Date(end_date)
            );
        }
        
        // 按分类过滤
        if (category) {
            filteredSchedules = filteredSchedules.filter(s => s.category === category);
        }
        
        // 按优先级过滤
        if (priority) {
            filteredSchedules = filteredSchedules.filter(s => s.priority === priority);
        }
        
        // 按开始时间排序
        filteredSchedules.sort((a, b) => new Date(a.start_time) - new Date(b.start_time));
        
        res.json({
            success: true,
            data: filteredSchedules,
            total: filteredSchedules.length
        });
        
    } catch (error) {
        console.error('获取日程列表失败:', error);
        res.status(500).json({
            success: false,
            message: '获取日程列表失败'
        });
    }
});

/**
 * GET /api/schedule/:id
 * 获取单个日程详情
 */
router.get('/:id', (req, res) => {
    try {
        const { id } = req.params;
        const schedule = schedules.find(s => s.id === id);
        
        if (!schedule) {
            return res.status(404).json({
                success: false,
                message: '日程不存在'
            });
        }
        
        res.json({
            success: true,
            data: schedule
        });
        
    } catch (error) {
        console.error('获取日程详情失败:', error);
        res.status(500).json({
            success: false,
            message: '获取日程详情失败'
        });
    }
});

/**
 * PUT /api/schedule/:id
 * 更新日程
 */
router.put('/:id', (req, res) => {
    try {
        const { id } = req.params;
        const updateData = req.body;
        
        const scheduleIndex = schedules.findIndex(s => s.id === id);
        
        if (scheduleIndex === -1) {
            return res.status(404).json({
                success: false,
                message: '日程不存在'
            });
        }
        
        // 更新日程
        schedules[scheduleIndex] = {
            ...schedules[scheduleIndex],
            ...updateData,
            updated_at: new Date().toISOString()
        };
        
        res.json({
            success: true,
            data: schedules[scheduleIndex],
            message: '日程更新成功'
        });
        
    } catch (error) {
        console.error('更新日程失败:', error);
        res.status(500).json({
            success: false,
            message: '更新日程失败'
        });
    }
});

/**
 * DELETE /api/schedule/:id
 * 删除日程
 */
router.delete('/:id', (req, res) => {
    try {
        const { id } = req.params;
        const scheduleIndex = schedules.findIndex(s => s.id === id);
        
        if (scheduleIndex === -1) {
            return res.status(404).json({
                success: false,
                message: '日程不存在'
            });
        }
        
        const deletedSchedule = schedules.splice(scheduleIndex, 1)[0];
        
        res.json({
            success: true,
            data: deletedSchedule,
            message: '日程删除成功'
        });
        
    } catch (error) {
        console.error('删除日程失败:', error);
        res.status(500).json({
            success: false,
            message: '删除日程失败'
        });
    }
});

/**
 * POST /api/schedule/analyze
 * 分析日程模式
 */
router.post('/analyze', async (req, res) => {
    try {
        const { type = 'pattern' } = req.body;
        
        if (schedules.length === 0) {
            return res.json({
                success: true,
                data: {
                    analysis: '暂无日程数据，无法进行分析。请先添加一些日程。',
                    type: type
                }
            });
        }
        
        let analysis;
        
        switch (type) {
            case 'pattern':
                analysis = await analyzeSchedulePattern(schedules);
                break;
            case 'time_usage':
                analysis = analyzeTimeUsage(schedules);
                break;
            case 'productivity':
                analysis = analyzeProductivity(schedules);
                break;
            default:
                analysis = await analyzeSchedulePattern(schedules);
        }
        
        res.json({
            success: true,
            data: {
                analysis: analysis,
                type: type,
                schedule_count: schedules.length
            }
        });
        
    } catch (error) {
        console.error('分析日程失败:', error);
        res.status(500).json({
            success: false,
            message: '分析失败，请稍后重试'
        });
    }
});

/**
 * POST /api/schedule/suggestions
 * 获取智能建议
 */
router.post('/suggestions', (req, res) => {
    try {
        const { type = 'optimization' } = req.body;
        
        let suggestions = [];
        
        switch (type) {
            case 'optimization':
                suggestions = getOptimizationSuggestions(schedules);
                break;
            case 'conflicts':
                suggestions = getConflictSuggestions(schedules);
                break;
            case 'balance':
                suggestions = getBalanceSuggestions(schedules);
                break;
            default:
                suggestions = getOptimizationSuggestions(schedules);
        }
        
        res.json({
            success: true,
            data: {
                suggestions: suggestions,
                type: type
            }
        });
        
    } catch (error) {
        console.error('获取建议失败:', error);
        res.status(500).json({
            success: false,
            message: '获取建议失败'
        });
    }
});

// 辅助函数：时间使用分析
function analyzeTimeUsage(schedules) {
    const categories = {};
    const priorities = {};
    
    schedules.forEach(schedule => {
        categories[schedule.category] = (categories[schedule.category] || 0) + 1;
        priorities[schedule.priority] = (priorities[schedule.priority] || 0) + 1;
    });
    
    return `时间使用分析：\n分类分布：${Object.entries(categories).map(([k, v]) => `${k}: ${v}个`).join(', ')}\n优先级分布：${Object.entries(priorities).map(([k, v]) => `${k}: ${v}个`).join(', ')}`;
}

// 辅助函数：效率分析
function analyzeProductivity(schedules) {
    const highPriorityCount = schedules.filter(s => s.priority === 'high' || s.priority === 'urgent').length;
    const totalCount = schedules.length;
    const highPriorityRatio = totalCount > 0 ? (highPriorityCount / totalCount * 100).toFixed(1) : 0;
    
    return `效率分析：\n总日程数：${totalCount}\n高优先级日程：${highPriorityCount}个 (${highPriorityRatio}%)\n建议：${highPriorityRatio > 50 ? '高优先级日程较多，建议合理安排时间' : '日程安排较为合理'}`;
}

// 辅助函数：优化建议
function getOptimizationSuggestions(schedules) {
    const suggestions = [];
    
    if (schedules.length === 0) {
        suggestions.push('开始添加日程来更好地管理您的时间');
        return suggestions;
    }
    
    const categories = {};
    schedules.forEach(s => {
        categories[s.category] = (categories[s.category] || 0) + 1;
    });
    
    if (categories.work > categories.personal * 3) {
        suggestions.push('工作日程较多，建议增加一些个人时间');
    }
    
    if (schedules.filter(s => s.priority === 'high').length > schedules.length * 0.5) {
        suggestions.push('高优先级日程过多，建议重新评估优先级');
    }
    
    if (suggestions.length === 0) {
        suggestions.push('您的日程安排看起来很合理！');
    }
    
    return suggestions;
}

// 辅助函数：冲突检测
function getConflictSuggestions(schedules) {
    const conflicts = [];
    
    for (let i = 0; i < schedules.length; i++) {
        for (let j = i + 1; j < schedules.length; j++) {
            const schedule1 = schedules[i];
            const schedule2 = schedules[j];
            
            const start1 = new Date(schedule1.start_time);
            const end1 = new Date(schedule1.end_time);
            const start2 = new Date(schedule2.start_time);
            const end2 = new Date(schedule2.end_time);
            
            if ((start1 < end2 && end1 > start2)) {
                conflicts.push(`"${schedule1.title}" 与 "${schedule2.title}" 时间冲突`);
            }
        }
    }
    
    return conflicts.length > 0 ? conflicts : ['未发现时间冲突'];
}

// 辅助函数：工作生活平衡建议
function getBalanceSuggestions(schedules) {
    const workCount = schedules.filter(s => s.category === 'work' || s.category === 'meeting').length;
    const personalCount = schedules.filter(s => s.category === 'personal').length;
    const total = schedules.length;
    
    if (total === 0) {
        return ['开始规划您的工作和生活日程'];
    }
    
    const workRatio = (workCount / total * 100).toFixed(1);
    const personalRatio = (personalCount / total * 100).toFixed(1);
    
    const suggestions = [
        `工作相关日程占比：${workRatio}%`,
        `个人生活日程占比：${personalRatio}%`
    ];
    
    if (workRatio > 70) {
        suggestions.push('建议增加更多个人时间，保持工作生活平衡');
    } else if (personalRatio > 70) {
        suggestions.push('个人时间较多，可以考虑增加一些工作或学习安排');
    } else {
        suggestions.push('工作生活平衡良好！');
    }
    
    return suggestions;
}

module.exports = router;