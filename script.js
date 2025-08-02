// 全局变量
let currentUser = null;
let isLoggedIn = false;
let authToken = null;
let currentSessionId = null;
let sessions = [];
let chatHistory = [];

// DOM元素
const authContainer = document.getElementById('auth-container');
const mainApp = document.getElementById('main-app');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const authTitle = document.getElementById('auth-title');
const authSubtitle = document.getElementById('auth-subtitle');
const messageToast = document.getElementById('message-toast');

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', async function() {
    initializeApp();
    setupEventListeners();
    await checkAutoLogin();
});

// 初始化应用
function initializeApp() {
    console.log('Office AI 应用初始化中...');
    
    // 初始化仪表盘统计
    if (typeof DashboardStats !== 'undefined') {
        window.dashboardStats = new DashboardStats();
        console.log('仪表盘统计系统已初始化');
    }
    
    // 检查本地存储的用户信息和认证token
    const savedUser = localStorage.getItem('officeai_user');
    const savedToken = localStorage.getItem('officeai_token');
    
    if (savedUser && savedToken) {
        try {
            currentUser = JSON.parse(savedUser);
            authToken = savedToken;
            console.log('发现已保存的用户信息:', currentUser.username);
            console.log('已恢复认证token');
        } catch (e) {
            console.error('解析用户信息失败:', e);
            clearLoginInfo();
        }
    }
}

// 设置事件监听器
function setupEventListeners() {
    // 登录表单提交
    loginForm.addEventListener('submit', handleLogin);
    
    // 注册表单提交
    registerForm.addEventListener('submit', handleRegister);
    
    // 导航菜单点击
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
        item.addEventListener('click', handleNavigation);
    });
    
    // 实时表单验证
    setupFormValidation();
    
    // 快速操作按钮
    setupQuickActions();
}

// 检查自动登录
async function checkAutoLogin() {
    const rememberMe = localStorage.getItem('officeai_remember');
    if (rememberMe === 'true' && currentUser && authToken) {
        const loginTime = localStorage.getItem('officeai_login_time');
        const now = new Date().getTime();
        const sevenDays = 7 * 24 * 60 * 60 * 1000; // 7天毫秒数
        
        if (loginTime && (now - parseInt(loginTime)) < sevenDays) {
            // 验证token是否仍然有效
            try {
                const response = await fetch('http://localhost:3000/api/chat/sessions', {
                    headers: {
                        'Authorization': `Bearer ${authToken}`
                    }
                });
                
                if (response.ok) {
                    showMessage('欢迎回来，' + currentUser.username + '！', 'success');
                    loginSuccess(currentUser);
                    return;
                } else {
                    // Token无效，清除登录信息
                    console.log('Token已过期，需要重新登录');
                    clearLoginInfo();
                }
            } catch (error) {
                console.error('验证token失败:', error);
                // 网络错误时清除登录信息，要求重新登录
                console.log('网络错误，清除登录信息');
                clearLoginInfo();
            }
        }
    }
    
    // 清除过期的登录信息
    clearLoginInfo();
}

// 清除登录信息
function clearLoginInfo() {
    localStorage.removeItem('officeai_remember');
    localStorage.removeItem('officeai_login_time');
    localStorage.removeItem('officeai_user');
    localStorage.removeItem('officeai_token');
    if (currentUser && currentUser.id) {
        localStorage.removeItem(`officeai_current_session_${currentUser.id}`);
    }
    currentUser = null;
    authToken = null;
    isLoggedIn = false;
    currentSessionId = null;
    sessions = [];
    chatHistory = [];
}

// 处理登录
async function handleLogin(e) {
    e.preventDefault();
    
    const formData = new FormData(loginForm);
    const username = formData.get('username').trim();
    const password = formData.get('password');
    const rememberMe = document.getElementById('remember-me').checked;
    
    // 表单验证
    if (!validateLoginForm(username, password)) {
        return;
    }
    
    // 显示加载状态
    const submitBtn = loginForm.querySelector('button[type="submit"]');
    const originalText = submitBtn.textContent;
    submitBtn.innerHTML = '<span class="loading"></span> 登录中...';
    submitBtn.disabled = true;
    
    try {
        // 模拟API调用
        await simulateApiCall(1500);
        
        // 模拟登录验证
        const user = await authenticateUser(username, password);
        
        if (user) {
            // 保存记住我选项
            if (rememberMe) {
                localStorage.setItem('officeai_remember', 'true');
                localStorage.setItem('officeai_login_time', new Date().getTime().toString());
            }
            
            showMessage('登录成功！欢迎回来，' + user.username, 'success');
            loginSuccess(user);
        } else {
            showMessage('用户名或密码错误，请重试', 'error');
        }
    } catch (error) {
        console.error('登录错误:', error);
        showMessage('登录失败，请稍后重试', 'error');
    } finally {
        // 恢复按钮状态
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
    }
}

// 处理注册
async function handleRegister(e) {
    e.preventDefault();
    
    const formData = new FormData(registerForm);
    const username = formData.get('username').trim();
    const email = formData.get('email').trim();
    const password = formData.get('password');
    const confirmPassword = formData.get('confirmPassword');
    
    // 表单验证
    if (!validateRegisterForm(username, email, password, confirmPassword)) {
        return;
    }
    
    // 显示加载状态
    const submitBtn = registerForm.querySelector('button[type="submit"]');
    const originalText = submitBtn.textContent;
    submitBtn.innerHTML = '<span class="loading"></span> 注册中...';
    submitBtn.disabled = true;
    
    try {
        // 模拟API调用
        await simulateApiCall(2000);
        
        // 调用注册函数
        const result = await registerUser(username, email, password);
        
        if (result.success) {
            showMessage('注册成功！欢迎加入 Office AI，' + result.user.username, 'success');
            loginSuccess(result.user);
        } else {
            showMessage(result.error || '注册失败，请稍后重试', 'error');
        }
    } catch (error) {
        console.error('注册错误:', error);
        showMessage(error.message || '注册失败，请稍后重试', 'error');
    } finally {
        // 恢复按钮状态
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
    }
}

// 用户认证
async function authenticateUser(username, password) {
    try {
        const response = await fetch('http://localhost:3000/api/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ username, password })
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || '登录失败');
        }
        
        const data = await response.json();
        
        // 保存认证token
        authToken = data.token;
        localStorage.setItem('officeai_token', data.token);
        
        return data.user;
    } catch (error) {
        console.error('登录错误:', error);
        
        // 如果后端不可用，使用本地模拟认证作为后备
        const users = JSON.parse(localStorage.getItem('officeai_users') || '[]');
        
        // 查找用户
        const user = users.find(u => 
            (u.username === username || u.email === username) && u.password === password
        );
        
        if (user) {
            return {
                id: user.id,
                username: user.username,
                email: user.email,
                createdAt: user.createdAt,
                lastLogin: new Date().toISOString()
            };
        }
        
        // 如果没有找到用户，创建一个默认的演示用户
        if (username === 'demo' && password === '12345678') {
            return {
                id: 'demo',
                username: 'demo',
                email: 'demo@example.com',
                createdAt: new Date().toISOString(),
                lastLogin: new Date().toISOString()
            };
        }
        
        return null;
    }
}

// 用户注册
async function registerUser(username, email, password) {
    try {
        const response = await fetch('http://localhost:3000/api/register', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ username, email, password })
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            return {
                success: false,
                error: errorData.error || '注册失败'
            };
        }
        
        const data = await response.json();
        
        // 保存认证token
        authToken = data.token;
        localStorage.setItem('officeai_token', data.token);
        
        return {
            success: true,
            user: data.user || {
                id: data.userId,
                username: username,
                email: email,
                createdAt: new Date().toISOString(),
                lastLogin: new Date().toISOString()
            }
        };
    } catch (error) {
        console.error('注册错误:', error);
        
        // 如果后端不可用，使用本地模拟注册作为后备
        const users = JSON.parse(localStorage.getItem('officeai_users') || '[]');
        
        // 检查用户名和邮箱是否已存在
        const existingUser = users.find(u => u.username === username || u.email === email);
        if (existingUser) {
            return {
                success: false,
                error: '用户名或邮箱已存在'
            };
        }
        
        // 创建新用户
        const newUser = {
            id: 'user_' + Date.now(),
            username: username,
            email: email,
            password: password, // 实际应用中应该加密
            createdAt: new Date().toISOString(),
            lastLogin: new Date().toISOString()
        };
        
        // 保存到本地存储
        users.push(newUser);
        localStorage.setItem('officeai_users', JSON.stringify(users));
        
        return {
            success: true,
            user: {
                id: newUser.id,
                username: newUser.username,
                email: newUser.email,
                createdAt: newUser.createdAt,
                lastLogin: newUser.lastLogin
            }
        };
    }
}

// 登录成功处理
function loginSuccess(user) {
    currentUser = user;
    isLoggedIn = true;
    
    // 保存用户信息和认证token
    localStorage.setItem('officeai_user', JSON.stringify(user));
    if (authToken) {
        localStorage.setItem('officeai_token', authToken);
    }
    
    // 更新UI
    document.getElementById('user-name').textContent = user.username;
    document.getElementById('welcome-user').textContent = user.username;
    
    // 切换到主应用界面
    setTimeout(async () => {
        authContainer.style.display = 'none';
        mainApp.style.display = 'flex';
        mainApp.classList.add('fade-in');
        
        // 初始化聊天会话
        await initializeChatSessions();
    }, 500);
}

// 退出登录
function logout() {
    if (confirm('确定要退出登录吗？')) {
        // 清除当前用户的会话状态
        if (currentUser && currentUser.id) {
            localStorage.removeItem(`officeai_current_session_${currentUser.id}`);
        }
        
        currentUser = null;
        isLoggedIn = false;
        currentSessionId = null;
        sessions = [];
        chatHistory = [];
        
        // 清除本地存储
        localStorage.removeItem('officeai_user');
        localStorage.removeItem('officeai_token');
        localStorage.removeItem('officeai_remember');
        localStorage.removeItem('officeai_login_time');
        
        // 清除认证token
        authToken = null;
        
        // 重置表单
        loginForm.reset();
        registerForm.reset();
        
        // 切换到登录界面
        mainApp.style.display = 'none';
        authContainer.style.display = 'flex';
        
        // 确保显示登录表单
        switchToLogin();
        
        showMessage('已安全退出登录', 'success');
    }
}

// 切换到注册表单
function switchToRegister() {
    loginForm.style.display = 'none';
    registerForm.style.display = 'block';
    authTitle.textContent = '创建账户';
    authSubtitle.textContent = '注册新账户以开始使用智能办公助手';
    
    // 清除表单错误状态
    clearFormErrors();
}

// 切换到登录表单
function switchToLogin() {
    registerForm.style.display = 'none';
    loginForm.style.display = 'block';
    authTitle.textContent = '欢迎回来';
    authSubtitle.textContent = '登录您的账户以继续使用智能办公助手';
    
    // 清除表单错误状态
    clearFormErrors();
}

// 密码显示/隐藏切换
function togglePassword(inputId) {
    const input = document.getElementById(inputId);
    const toggle = input.parentNode.querySelector('.password-toggle');
    
    if (input.type === 'password') {
        input.type = 'text';
        toggle.textContent = '🙈';
    } else {
        input.type = 'password';
        toggle.textContent = '👁️';
    }
}

// 表单验证设置
function setupFormValidation() {
    // 用户名验证
    const usernameInputs = document.querySelectorAll('input[name="username"]');
    usernameInputs.forEach(input => {
        input.addEventListener('blur', validateUsername);
        input.addEventListener('input', clearFieldError);
    });
    
    // 邮箱验证
    const emailInput = document.getElementById('register-email');
    if (emailInput) {
        emailInput.addEventListener('blur', validateEmail);
        emailInput.addEventListener('input', clearFieldError);
    }
    
    // 密码验证
    const passwordInputs = document.querySelectorAll('input[type="password"]');
    passwordInputs.forEach(input => {
        input.addEventListener('blur', validatePassword);
        input.addEventListener('input', clearFieldError);
    });
    
    // 确认密码验证
    const confirmPasswordInput = document.getElementById('confirm-password');
    if (confirmPasswordInput) {
        confirmPasswordInput.addEventListener('blur', validateConfirmPassword);
        confirmPasswordInput.addEventListener('input', clearFieldError);
    }
}

// 验证用户名
function validateUsername(e) {
    const input = e.target;
    const username = input.value.trim();
    const formGroup = input.parentNode;
    
    if (username.length < 3 || username.length > 20) {
        showFieldError(formGroup, '用户名长度应为3-20个字符');
        return false;
    }
    
    if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]+$/.test(username)) {
        showFieldError(formGroup, '用户名只能包含中英文、数字和下划线');
        return false;
    }
    
    showFieldSuccess(formGroup);
    return true;
}

// 验证邮箱
function validateEmail(e) {
    const input = e.target;
    const email = input.value.trim();
    const formGroup = input.parentNode;
    
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showFieldError(formGroup, '请输入有效的邮箱地址');
        return false;
    }
    
    showFieldSuccess(formGroup);
    return true;
}

// 验证密码
function validatePassword(e) {
    const input = e.target;
    const password = input.value;
    const formGroup = input.parentNode;
    
    if (password.length < 8 || password.length > 20) {
        showFieldError(formGroup, '密码长度应为8-20个字符');
        return false;
    }
    
    if (!/(?=.*[a-zA-Z])(?=.*\d)/.test(password)) {
        showFieldError(formGroup, '密码必须包含字母和数字');
        return false;
    }
    
    showFieldSuccess(formGroup);
    return true;
}

// 验证确认密码
function validateConfirmPassword(e) {
    const input = e.target;
    const confirmPassword = input.value;
    const password = document.getElementById('register-password').value;
    const formGroup = input.parentNode;
    
    if (confirmPassword !== password) {
        showFieldError(formGroup, '两次输入的密码不一致');
        return false;
    }
    
    showFieldSuccess(formGroup);
    return true;
}

// 显示字段错误
function showFieldError(formGroup, message) {
    formGroup.classList.remove('success');
    formGroup.classList.add('error');
    
    let errorElement = formGroup.querySelector('.error-message');
    if (!errorElement) {
        errorElement = document.createElement('span');
        errorElement.className = 'error-message';
        formGroup.appendChild(errorElement);
    }
    errorElement.textContent = message;
}

// 显示字段成功
function showFieldSuccess(formGroup) {
    formGroup.classList.remove('error');
    formGroup.classList.add('success');
    
    const errorElement = formGroup.querySelector('.error-message');
    if (errorElement) {
        errorElement.remove();
    }
}

// 清除字段错误
function clearFieldError(e) {
    const formGroup = e.target.parentNode;
    formGroup.classList.remove('error', 'success');
    
    const errorElement = formGroup.querySelector('.error-message');
    if (errorElement) {
        errorElement.remove();
    }
}

// 清除所有表单错误
function clearFormErrors() {
    const formGroups = document.querySelectorAll('.form-group');
    formGroups.forEach(group => {
        group.classList.remove('error', 'success');
        const errorElement = group.querySelector('.error-message');
        if (errorElement) {
            errorElement.remove();
        }
    });
}

// 验证登录表单
function validateLoginForm(username, password) {
    let isValid = true;
    
    if (!username) {
        showMessage('请输入用户名或邮箱', 'error');
        isValid = false;
    }
    
    if (!password) {
        showMessage('请输入密码', 'error');
        isValid = false;
    }
    
    return isValid;
}

// 验证注册表单
function validateRegisterForm(username, email, password, confirmPassword) {
    let isValid = true;
    
    // 验证用户名
    if (username.length < 3 || username.length > 20) {
        showMessage('用户名长度应为3-20个字符', 'error');
        isValid = false;
    }
    
    // 验证邮箱
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showMessage('请输入有效的邮箱地址', 'error');
        isValid = false;
    }
    
    // 验证密码
    if (password.length < 8 || password.length > 20) {
        showMessage('密码长度应为8-20个字符', 'error');
        isValid = false;
    }
    
    if (!/(?=.*[a-zA-Z])(?=.*\d)/.test(password)) {
        showMessage('密码必须包含字母和数字', 'error');
        isValid = false;
    }
    
    // 验证确认密码
    if (password !== confirmPassword) {
        showMessage('两次输入的密码不一致', 'error');
        isValid = false;
    }
    
    return isValid;
}

// 处理导航
function handleNavigation(e) {
    e.preventDefault();
    
    const navItem = e.currentTarget;
    const page = navItem.dataset.page;
    
    // 更新导航状态
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    navItem.classList.add('active');
    
    // 更新页面标题
    const titles = {
        'dashboard': '仪表盘',
        'chat': '智能对话',
        'files': '文件管理',
        'schedule': '智能日程',
        'profile': '个人资料'
    };
    
    document.getElementById('page-title').textContent = titles[page] || '仪表盘';
    
    // 显示对应页面内容
    document.querySelectorAll('.page-content').forEach(content => {
        content.style.display = 'none';
    });
    
    const targetPage = document.getElementById(page + '-page');
    if (targetPage) {
        targetPage.style.display = 'block';
        targetPage.classList.add('fade-in');
    }
    
    // 根据页面执行特定初始化
    if (page === 'files') {
        loadFileList();
    } else if (page === 'schedule') {
        initializeSchedulePage();
    }
}

// 设置快速操作
function setupQuickActions() {
    const actionCards = document.querySelectorAll('.action-card');
    actionCards.forEach((card, index) => {
        card.addEventListener('click', () => {
            switch(index) {
                case 0: // 开始对话
                    switchToChat();
                    break;
                case 1: // 上传文件
                    handleFileUpload();
                    break;
                case 2: // 查看文件
                    handleFileManagement();
                    break;
            }
        });
    });
}

// AI聊天相关变量
let isTyping = false;

// 切换到聊天页面
function switchToChat() {
    // 更新导航状态
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    document.querySelector('[data-page="chat"]').classList.add('active');
    
    // 显示聊天页面
    document.querySelectorAll('.page-content').forEach(content => {
        content.style.display = 'none';
    });
    document.getElementById('chat-page').style.display = 'block';
    document.getElementById('page-title').textContent = '智能对话';
    
    // 初始化会话管理
    initializeChatSessions();
    
    // 聚焦输入框
    setTimeout(() => {
        if (currentSessionId) {
            document.getElementById('chat-input').focus();
        }
    }, 100);
}

// 发送消息（智能选择RAG或普通对话）
async function sendMessage() {
    const input = document.getElementById('chat-input');
    const message = input.value.trim();
    
    if (!message || isTyping) {
        return;
    }
    
    // 检查用户是否已登录
     if (!isLoggedIn || !authToken) {
         showMessage('请先登录后再使用AI对话功能', 'warning');
         return;
     }
     
     // 检查是否有当前会话
     if (!currentSessionId) {
         showMessage('请先创建或选择一个会话', 'warning');
         return;
     }
    
    // 获取文件ID（如果有）
    const fileId = input.dataset.fileId;
    
    // 添加用户消息到界面
    addMessageToChat(message, 'user');
    
    // 增加对话次数统计
    if (window.dashboardStats) {
        window.dashboardStats.incrementConversations();
    }
    
    // 清空输入框和文件ID
    input.value = '';
    delete input.dataset.fileId;
    autoResizeTextarea(input);
    
    // 显示AI正在输入
    showTypingIndicator();
    
    try {
        // 检测是否需要使用RAG增强对话
        const shouldUseRAG = detectRAGIntent(message);
        
        if (shouldUseRAG) {
            console.log('检测到RAG意图，使用RAG增强对话');
            await sendRAGMessage(message);
        } else {
            console.log('使用普通AI对话模式');
            await sendNormalMessage(message, fileId);
        }
        
    } catch (error) {
        console.error('发送消息失败:', error);
        hideTypingIndicator();
        
        // 如果是认证错误，提示重新登录
         if (error.message.includes('认证失败')) {
             showMessage('认证已过期，请重新登录', 'error');
             logout();
             return;
         }
        
        // 如果RAG失败，尝试普通对话
        if (error.message.includes('RAG')) {
            console.log('RAG失败，回退到普通对话模式');
            showMessage('RAG增强对话失败，切换到普通对话模式', 'warning');
            try {
                await sendNormalMessage(message, fileId);
            } catch (normalError) {
                console.error('普通对话也失败:', normalError);
                const mockResponse = generateMockResponse(message);
                addMessageToChat('抱歉，AI服务暂时不可用。这是一个模拟回复：' + mockResponse, 'assistant');
            }
        } else {
            // 模拟AI回复（当后端不可用时）
            const mockResponse = generateMockResponse(message);
            addMessageToChat('抱歉，AI服务暂时不可用。这是一个模拟回复：' + mockResponse, 'assistant');
        }
    }
}

// 发送普通AI对话消息（保留原有逻辑）
async function sendNormalMessage(message, fileId) {
    try {
        // 检测是否需要进行知识库检索
        const shouldSearchKnowledge = detectKnowledgeSearchIntent(message);
        let knowledgeContext = '';
        let knowledgeFiles = [];
        
        if (shouldSearchKnowledge) {
            try {
                const knowledgeResponse = await fetch('http://localhost:3000/api/chat/knowledge-search', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${authToken}`
                    },
                    body: JSON.stringify({
                        message: message,
                        context: chatHistory.slice(-5).map(h => ({ content: h.message, type: h.type })) // 提供上下文
                    })
                });
                
                if (knowledgeResponse.ok) {
                    const knowledgeData = await knowledgeResponse.json();
                    console.log('知识库搜索结果:', knowledgeData);
                    
                    // 适配新的API响应格式
                    const results = knowledgeData.results?.items || knowledgeData.knowledgeResults || [];
                    
                    if (knowledgeData.success && results.length > 0) {
                        knowledgeFiles = results.slice(0, 3); // 取前3个结果
                        
                        // 显示搜索统计信息
                        const stats = knowledgeData.stats;
                        if (stats) {
                            showMessage(`🔍 搜索完成：处理${stats.filesProcessed}个文件，找到${stats.totalMatches}个匹配项`, 'info');
                        }
                        
                        // 显示正在查看的文件提示
                        const fileNames = knowledgeFiles.map(result => result.file.name).join('、');
                        showMessage(`📚 找到相关文件：${fileNames}`, 'success');
                        
                        // 构建知识库上下文
                        const contextParts = knowledgeFiles.map(result => {
                            const file = result.file;
                            const snippets = result.snippets && result.snippets.length > 0 ? result.snippets.join('\n') : '文件内容片段';
                            const matchedKeywords = result.matchedKeywords && result.matchedKeywords.length > 0 ? 
                                `匹配关键词：${result.matchedKeywords.join('、')}` : '';
                            const scores = result.scores ? 
                                `相关性：${(result.scores.final * 100).toFixed(1)}%` : '';
                            
                            return `文件：${file.name}\n${matchedKeywords}\n${scores}\n内容片段：${snippets}`;
                        });
                        knowledgeContext = '\n\n[知识库相关内容]\n' + contextParts.join('\n\n') + '\n\n';
                    } else {
                        const debugInfo = knowledgeData.debug;
                        if (debugInfo) {
                            showMessage(`🔍 未找到相关内容 (${debugInfo.reason})`, 'warning');
                            console.log('搜索调试信息:', debugInfo);
                        } else {
                            showMessage('🔍 未在知识库中找到相关内容', 'info');
                        }
                    }
                } else {
                    const errorData = await knowledgeResponse.json().catch(() => ({}));
                    console.error('知识库搜索API错误:', errorData);
                    showMessage('知识库搜索失败，将进行普通对话', 'warning');
                }
            } catch (knowledgeError) {
                console.warn('知识库检索失败:', knowledgeError);
                showMessage('知识库检索失败，将进行普通对话', 'warning');
            }
        }
        
        // 准备请求体
        const requestBody = {
            message: message + knowledgeContext, // 将知识库上下文添加到消息中
            userId: currentUser?.id || 'anonymous',
            sessionId: currentSessionId,
            conversationHistory: chatHistory.slice(-10).map(h => ({
                role: h.type === 'user' ? 'user' : 'assistant',
                content: h.message
            })) // 传递最近10条对话历史作为上下文
        };
        
        // 如果有文件ID，添加到请求中
        if (fileId) {
            requestBody.file_id = fileId;
        }
        
        // 调用后端API
        const response = await fetch('http://localhost:3000/api/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify(requestBody)
        });
        
        if (!response.ok) {
            if (response.status === 401) {
                throw new Error('认证失败，请重新登录');
            }
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        // 隐藏输入指示器
        hideTypingIndicator();
        
        // 添加AI回复到界面
        let aiReply = data.data.reply;
        
        // 如果使用了知识库内容，在回复后添加引用信息
        if (knowledgeFiles.length > 0) {
            aiReply += '\n\n📚 **参考文件：**\n';
            knowledgeFiles.forEach((result, index) => {
                const file = result.file;
                const scores = result.scores;
                const matchedKeywords = result.matchedKeywords || [];
                
                let scoreText = '';
                if (scores) {
                    scoreText = `相关度: ${(scores.final * 100).toFixed(1)}%`;
                } else {
                    const relevanceScore = result.relevanceScore || 0;
                    scoreText = `相关度: ${(relevanceScore * 100).toFixed(1)}%`;
                }
                
                let keywordText = '';
                if (matchedKeywords.length > 0) {
                    keywordText = ` | 匹配: ${matchedKeywords.slice(0, 3).join('、')}`;
                }
                
                aiReply += `${index + 1}. ${file.name} (${scoreText}${keywordText})\n`;
            });
        }
        
        addMessageToChat(aiReply, 'assistant');
        
        // 估算Token使用量并更新统计
        if (window.dashboardStats) {
            const estimatedTokens = Math.ceil((message.length + aiReply.length) / 3); // 简单估算：3个字符约等于1个token
            window.dashboardStats.incrementTokenUsage(estimatedTokens);
        }
        
        // 显示相关提示
        if (data.data.file_analyzed) {
            showMessage('AI已分析文件内容并给出回复', 'success');
        } else if (knowledgeFiles.length > 0) {
            showMessage(`AI已检索知识库并找到${knowledgeFiles.length}个相关文件`, 'info');
        }
        
    } catch (error) {
        console.error('普通对话失败:', error);
        throw error; // 重新抛出错误，让调用者处理
    }
}

// 检测是否需要使用RAG增强对话
function detectRAGIntent(message) {
    const ragKeywords = [
        '分析', '总结', '解释', '说明', '介绍', '详细', '具体',
        '文档', '文件', '资料', '内容', '信息', '数据',
        '查找', '搜索', '找', '寻找', '检索',
        '对比', '比较', '差异', '区别', '相同',
        '提取', '整理', '归纳', '概括',
        '基于', '根据', '参考', '依据'
    ];
    
    const lowerMessage = message.toLowerCase();
    return ragKeywords.some(keyword => lowerMessage.includes(keyword));
}

// 发送RAG增强消息
async function sendRAGMessage(message) {
    console.log('使用RAG增强对话模式');
    
    try {
        const response = await fetch('http://localhost:3000/api/chat/rag', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({
                message: message,
                sessionId: currentSessionId,
                includeDebugInfo: false,
                conversationHistory: chatHistory.slice(-10).map(h => ({
                    role: h.type === 'user' ? 'user' : 'assistant',
                    content: h.message
                })) // 传递最近10条对话历史作为上下文
            })
        });
        
        if (!response.ok) {
            throw new Error(`RAG API错误: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.success && data.data) {
            let aiReply = data.data.reply;
            
            // 添加检索到的文档信息
            if (data.data.retrievedDocuments && data.data.retrievedDocuments.length > 0) {
                aiReply += '\n\n📚 **RAG参考文档：**\n';
                
                data.data.retrievedDocuments.forEach((doc, index) => {
                    const scoreText = doc.score ? ` (相关度: ${(doc.score * 100).toFixed(1)}%)` : '';
                    const categoryText = doc.metadata.category ? ` [${doc.metadata.category}]` : '';
                    aiReply += `${index + 1}. ${doc.metadata.name}${categoryText}${scoreText}\n`;
                });
                
                // 添加统计信息
                if (data.data.stats) {
                    aiReply += `\n💡 **检索统计：** 处理了 ${data.data.stats.processedFiles} 个文件，检索到 ${data.data.retrievedDocuments.length} 个相关文档`;
                }
            }
            
            addMessageToChat(aiReply, 'assistant');
            
            // 估算Token使用量并更新统计（RAG模式）
            if (window.dashboardStats) {
                const estimatedTokens = Math.ceil(aiReply.length / 3); // 简单估算：3个字符约等于1个token
                window.dashboardStats.incrementTokenUsage(estimatedTokens);
            }
            
            if (data.data.retrievedDocuments && data.data.retrievedDocuments.length > 0) {
                showMessage(`🤖 RAG增强回复完成，参考了 ${data.data.retrievedDocuments.length} 个文档`, 'success');
            } else {
                showMessage('🤖 RAG回复完成，但未找到相关文档', 'info');
            }
        } else {
            throw new Error(data.error || 'RAG回复失败');
        }
        
    } catch (error) {
        console.error('RAG对话失败:', error);
        throw error; // 重新抛出错误，让调用者处理
    }
}

// 简化的RAG问答（无需会话）
// 删除重复的askRAGQuestion函数，使用下面的完整版本

// 检查RAG系统状态
async function checkRAGStatus() {
    try {
        const response = await fetch('http://localhost:3000/api/rag/status', {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error(`RAG状态检查失败: ${response.status}`);
        }
        
        const data = await response.json();
        return data;
        
    } catch (error) {
        console.error('RAG状态检查失败:', error);
        return { success: false, error: error.message };
    }
}

// RAG模态框相关函数
function openRAGModal() {
    const modal = document.getElementById('rag-modal');
    modal.style.display = 'flex';
    
    // 加载文件列表用于选择
    loadFilesForRAG();
    
    // 检查系统状态
    refreshRAGStatus();
}

function closeRAGModal() {
    const modal = document.getElementById('rag-modal');
    modal.style.display = 'none';
}

function switchRAGTab(tabName) {
    // 隐藏所有标签页内容
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // 移除所有标签按钮的激活状态
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // 显示选中的标签页
    document.getElementById(tabName + '-tab').classList.add('active');
    
    // 激活对应的标签按钮
    event.target.classList.add('active');
    
    // 如果切换到状态页，刷新状态
    if (tabName === 'status') {
        refreshRAGStatus();
    }
}

// 加载文件列表用于RAG选择
async function loadFilesForRAG() {
    try {
        const response = await fetch('http://localhost:3000/api/files', {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (response.ok) {
            const data = await response.json();
            const files = Array.isArray(data) ? data : (data.files || []);
            const selectElement = document.getElementById('rag-specific-files');
            selectElement.innerHTML = '';
            
            if (Array.isArray(files)) {
                files.forEach(file => {
                    const option = document.createElement('option');
                    option.value = file.id;
                    const displayName = file.original_name || file.filename;
                    option.textContent = `${displayName} (${file.category || '未分类'})`;
                    selectElement.appendChild(option);
                });
            } else {
                console.error('API返回的数据不是数组格式:', data);
            }
        }
    } catch (error) {
        console.error('加载文件列表失败:', error);
    }
}

// RAG问答函数（从模态框调用）
async function askRAGQuestion() {
    const questionInput = document.getElementById('rag-question-input');
    const question = questionInput.value.trim();
    
    if (!question) {
        alert('请输入问题');
        return;
    }
    
    const askBtn = document.getElementById('rag-ask-btn');
    const originalText = askBtn.textContent;
    askBtn.textContent = '处理中...';
    askBtn.disabled = true;
    
    try {
        // 获取选择的参数
        const fileScope = document.getElementById('rag-file-scope').value;
        const topK = parseInt(document.getElementById('rag-top-k').value);
        
        let requestData = {
            question: question,
            topK: topK  // 修复参数名匹配后端
        };
        
        // 根据文件范围添加过滤条件
        if (fileScope === 'category') {
            requestData.category = document.getElementById('rag-category-filter').value;
        } else if (fileScope === 'specific') {
            const selectedFiles = Array.from(document.getElementById('rag-specific-files').selectedOptions)
                .map(option => option.value);
            if (selectedFiles.length > 0) {
                requestData.fileIds = selectedFiles; // 修复参数名
            }
        } else if (fileScope === 'recent') {
            requestData.recent_only = true;
        }
        
        const response = await fetch('http://localhost:3000/api/rag/ask', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify(requestData)
        });
        
        if (response.ok) {
            const result = await response.json();
            displayRAGAnswer(result);
        } else {
            const error = await response.json();
            throw new Error(error.message || 'RAG问答失败');
        }
    } catch (error) {
        console.error('RAG问答失败:', error);
        alert('问答失败: ' + error.message);
    } finally {
        askBtn.textContent = originalText;
        askBtn.disabled = false;
    }
}

// 显示RAG答案
function displayRAGAnswer(result) {
    const container = document.getElementById('rag-answer-container');
    const answerDiv = document.getElementById('rag-answer');
    const sourcesDiv = document.getElementById('rag-sources');
    const sourcesList = document.getElementById('rag-sources-list');
    const statsDiv = document.getElementById('rag-stats');
    const statsContent = document.getElementById('rag-stats-content');
    
    // 显示答案
    answerDiv.textContent = result.answer;
    container.style.display = 'block';
    
    // 显示参考文档
    const sources = result.retrievedDocuments || result.sources || [];
    if (sources && sources.length > 0) {
        sourcesList.innerHTML = '';
        sources.forEach(source => {
            const sourceItem = document.createElement('div');
            sourceItem.className = 'source-item';
            sourceItem.innerHTML = `
                <div class="source-icon">📄</div>
                <div class="source-info">
                    <div class="source-name">${source.metadata?.name || source.filename || '未知文档'}</div>
                    <div class="source-score">相关度: ${((source.similarity || source.score || 0) * 100).toFixed(1)}%</div>
                </div>
            `;
            sourcesList.appendChild(sourceItem);
        });
        sourcesDiv.style.display = 'block';
    } else {
        sourcesDiv.style.display = 'none';
    }
    
    // 显示统计信息
    const stats = result.stats || {};
    if (stats || result.retrievedDocuments) {
        const totalDocs = stats.totalDocuments || stats.total_docs || 0;
        const retrievedCount = stats.retrievedCount || stats.relevant_docs || (result.retrievedDocuments ? result.retrievedDocuments.length : 0);
        const processingTime = stats.processingTime || stats.processing_time || 0;
        
        statsContent.innerHTML = `
            <div class="stat-item">
                <div class="stat-value">${totalDocs}</div>
                <div class="stat-label">总文档</div>
            </div>
            <div class="stat-item">
                <div class="stat-value">${retrievedCount}</div>
                <div class="stat-label">检索文档</div>
            </div>
            <div class="stat-item">
                <div class="stat-value">${processingTime}ms</div>
                <div class="stat-label">处理时间</div>
            </div>
        `;
        statsDiv.style.display = 'block';
    } else {
        statsDiv.style.display = 'none';
    }
}

// 复制RAG答案
function copyRAGAnswer() {
    const answerText = document.getElementById('rag-answer').textContent;
    navigator.clipboard.writeText(answerText).then(() => {
        alert('答案已复制到剪贴板');
    }).catch(err => {
        console.error('复制失败:', err);
    });
}

// 导出RAG答案
function exportRAGAnswer() {
    const answerText = document.getElementById('rag-answer').textContent;
    const question = document.getElementById('rag-question-input').value;
    
    const content = `问题: ${question}\n\n答案: ${answerText}\n\n导出时间: ${new Date().toLocaleString()}`;
    
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RAG答案_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// 刷新RAG系统状态
async function refreshRAGStatus() {
    const statusContainer = document.getElementById('rag-system-status');
    
    // 显示加载状态
    statusContainer.innerHTML = `
        <div class="status-loading">
            <div class="loading-spinner"></div>
            <p>正在检查系统状态...</p>
        </div>
    `;
    
    try {
        const status = await checkRAGStatus();
        
        if (status && status.success !== false) {
            const statusData = status.status || status;
            const userFiles = statusData.userFiles || {};
            const ragEnabled = statusData.ragEnabled || false;
            
            statusContainer.innerHTML = `
                <div class="status-grid">
                    <div class="status-card">
                        <div class="status-icon">🤖</div>
                        <div class="status-title">AI服务</div>
                        <div class="status-value ${ragEnabled ? 'online' : 'offline'}">
                            ${ragEnabled ? '在线' : '离线'}
                        </div>
                    </div>
                    <div class="status-card">
                        <div class="status-icon">📚</div>
                        <div class="status-title">知识库</div>
                        <div class="status-value ${userFiles.totalFiles > 0 ? 'online' : 'offline'}">
                            ${userFiles.totalFiles > 0 ? '就绪' : '未就绪'}
                        </div>
                    </div>
                    <div class="status-card">
                        <div class="status-icon">🔍</div>
                        <div class="status-title">检索引擎</div>
                        <div class="status-value ${ragEnabled ? 'online' : 'offline'}">
                            ${ragEnabled ? '正常' : '异常'}
                        </div>
                    </div>
                    <div class="status-card">
                        <div class="status-icon">📄</div>
                        <div class="status-title">文档数量</div>
                        <div class="status-value">${userFiles.totalFiles || 0}</div>
                    </div>
                </div>
            `;
        } else {
            throw new Error(status?.error || '无法获取状态信息');
        }
    } catch (error) {
        statusContainer.innerHTML = `
            <div class="status-loading">
                <p style="color: #dc2626;">❌ 获取状态失败: ${error.message}</p>
            </div>
        `;
    }
}

// 测试RAG系统
async function testRAGSystem() {
    const testQuestion = "系统测试";
    
    try {
        const response = await fetch('http://localhost:3000/api/rag/ask', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({
                question: testQuestion,
                topK: 1  // 修复参数名
            })
        });
        
        if (response.ok) {
            alert('✅ RAG系统测试通过');
        } else {
            throw new Error('测试失败');
        }
    } catch (error) {
        alert('❌ RAG系统测试失败: ' + error.message);
    }
}

// 打开RAG帮助
function openRAGHelp() {
    const helpContent = `
🤖 RAG智能问答使用指南

1. 📝 提问技巧：
   • 使用具体、明确的问题
   • 可以要求总结、分析、对比等
   • 支持中英文问答

2. 🎯 文件范围选择：
   • 所有文件：在全部上传的文件中检索
   • 最近文件：仅在最近上传的文件中检索
   • 按分类：根据文件类型筛选
   • 指定文件：手动选择特定文件

3. 📊 检索数量：
   • 3个文档：快速响应，适合简单问题
   • 5个文档：平衡模式，适合一般问题
   • 10个文档：深度检索，适合复杂问题

4. 💡 最佳实践：
   • 上传相关文档后再提问
   • 问题越具体，答案越准确
   • 查看参考文档了解答案来源
    `;
    
    alert(helpContent);
}

// 检测是否需要进行知识库检索
function detectKnowledgeSearchIntent(message) {
    const searchKeywords = [
        // 查找相关词汇
        '找', '查找', '搜索', '寻找', '查询', '检索',
        // 文件相关词汇
        '文件', '文档', '资料', '材料', '内容',
        // 具体类型词汇
        '代码', '数据', '图片', '表格', '演示', '报告',
        // 动作词汇
        '帮我找', '给我找', '有没有', '是否有', '查看',
        // 疑问词汇
        '什么', '哪个', '哪些', '怎么', '如何',
        // 存在性词汇
        '存在', '包含', '涉及', '关于', '相关'
    ];
    
    const searchPatterns = [
        /帮我找.*文件/,
        /查找.*内容/,
        /有.*文档/,
        /搜索.*资料/,
        /找.*代码/,
        /查看.*数据/,
        /.*相关.*文件/,
        /.*关于.*资料/,
        /给我.*文档/,
        /需要.*文件/
    ];
    
    // 检查关键词
    const hasKeyword = searchKeywords.some(keyword => 
        message.toLowerCase().includes(keyword)
    );
    
    // 检查模式匹配
    const hasPattern = searchPatterns.some(pattern => 
        pattern.test(message)
    );
    
    return hasKeyword || hasPattern;
}

// 生成模拟AI回复
function generateMockResponse(userMessage) {
    const responses = [
        '我理解您的问题。作为您的智能办公助手，我会尽力帮助您解决这个问题。',
        '这是一个很好的问题！让我为您分析一下...',
        '根据您的描述，我建议您可以尝试以下几种方法：',
        '我已经为您整理了相关信息，希望对您有所帮助。',
        '感谢您的提问！基于我的分析，我认为...',
        '这个问题涉及多个方面，让我逐一为您解答。'
    ];
    
    // 根据用户消息内容选择合适的回复
    if (userMessage.includes('文档') || userMessage.includes('文件')) {
        return '我可以帮您分析文档内容、提取关键信息、生成摘要等。请上传您需要处理的文档，我会为您提供详细的分析。';
    } else if (userMessage.includes('会议') || userMessage.includes('纪要')) {
        return '我可以帮您整理会议纪要，包括：\n1. 会议主要议题总结\n2. 重要决策记录\n3. 行动项目清单\n4. 后续跟进事项\n\n请提供会议的相关信息，我会为您生成专业的会议纪要。';
    } else if (userMessage.includes('邮件') || userMessage.includes('邮箱')) {
        return '我可以协助您撰写各类商务邮件，包括：\n• 工作汇报邮件\n• 会议邀请邮件\n• 项目进度更新\n• 客户沟通邮件\n\n请告诉我邮件的具体用途和要点，我会为您起草专业的邮件内容。';
    } else if (userMessage.includes('数据') || userMessage.includes('分析')) {
        return '我可以帮助您进行数据分析和整理，包括：\n• 数据清洗和格式化\n• 趋势分析和图表制作\n• 报告生成和总结\n• 数据可视化建议\n\n请分享您的数据或具体需求，我会提供相应的分析方案。';
    }
    
    return responses[Math.floor(Math.random() * responses.length)];
}

// 添加消息到聊天界面
function addMessageToChat(message, type) {
    const chatMessages = document.getElementById('chat-messages');
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${type}`;
    
    const avatar = type === 'user' ? '👤' : '🤖';
    const time = new Date().toLocaleTimeString('zh-CN', { 
        hour: '2-digit', 
        minute: '2-digit' 
    });
    
    messageDiv.innerHTML = `
        <div class="message-avatar">${avatar}</div>
        <div class="message-content">
            <div class="message-text">${message.replace(/\n/g, '<br>')}</div>
            <div class="message-time">${time}</div>
        </div>
    `;
    
    chatMessages.appendChild(messageDiv);
    
    // 滚动到底部
    chatMessages.scrollTop = chatMessages.scrollHeight;
    
    // 保存到聊天历史
    chatHistory.push({
        message,
        type,
        timestamp: new Date().toISOString()
    });
}

// 显示AI正在输入指示器
function showTypingIndicator() {
    if (isTyping) return;
    
    isTyping = true;
    const chatMessages = document.getElementById('chat-messages');
    const typingDiv = document.createElement('div');
    typingDiv.className = 'message assistant';
    typingDiv.id = 'typing-indicator';
    
    typingDiv.innerHTML = `
        <div class="message-avatar">🤖</div>
        <div class="message-content">
            <div class="typing-indicator">
                <div class="typing-dot"></div>
                <div class="typing-dot"></div>
                <div class="typing-dot"></div>
            </div>
        </div>
    `;
    
    chatMessages.appendChild(typingDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    
    // 禁用发送按钮
    document.getElementById('send-btn').disabled = true;
}

// 隐藏AI正在输入指示器
function hideTypingIndicator() {
    const typingIndicator = document.getElementById('typing-indicator');
    if (typingIndicator) {
        typingIndicator.remove();
    }
    
    isTyping = false;
    
    // 启用发送按钮
    document.getElementById('send-btn').disabled = false;
}

// 处理聊天输入框按键
function handleChatKeydown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
}

// 自动调整文本框高度
function autoResizeTextarea(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
}

// 插入快速提示
function insertQuickPrompt(prompt) {
    const input = document.getElementById('chat-input');
    
    // 如果输入框有内容，在下一行追加，否则直接设置
    if (input.value.trim()) {
        input.value = input.value + '\n' + prompt;
    } else {
        input.value = prompt;
    }
    
    input.focus();
    autoResizeTextarea(input);
}

// 清空聊天历史
function clearChatHistory() {
    if (confirm('确定要清空所有聊天记录吗？此操作不可撤销。')) {
        const chatMessages = document.getElementById('chat-messages');
        
        // 保留欢迎消息
        const welcomeMessage = chatMessages.querySelector('.message.assistant');
        chatMessages.innerHTML = '';
        if (welcomeMessage) {
            chatMessages.appendChild(welcomeMessage);
        }
        
        // 清空历史记录
        chatHistory = [];
        
        showMessage('聊天记录已清空', 'success');
    }
}

// 导出聊天历史
function exportChatHistory() {
    if (chatHistory.length === 0) {
        showMessage('暂无聊天记录可导出', 'warning');
        return;
    }
    
    const exportData = {
        exportTime: new Date().toISOString(),
        user: currentUser?.username || 'Unknown',
        messages: chatHistory
    };
    
    const dataStr = JSON.stringify(exportData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    
    const link = document.createElement('a');
    link.href = URL.createObjectURL(dataBlob);
    link.download = `chat-history-${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    
    showMessage('聊天记录已导出', 'success');
}

// 文件管理相关变量
let selectedFiles = [];
let currentFileId = null;
let allFiles = [];

// 文件类型映射
const fileTypeMap = {
    // 文档类
    'pdf': { category: 'documents', icon: '📕', name: 'PDF文档' },
    'doc': { category: 'documents', icon: '📘', name: 'Word文档' },
    'docx': { category: 'documents', icon: '📘', name: 'Word文档' },
    'txt': { category: 'documents', icon: '📄', name: '文本文档' },
    'rtf': { category: 'documents', icon: '📄', name: 'RTF文档' },
    
    // 表格类
    'xls': { category: 'spreadsheets', icon: '📗', name: 'Excel表格' },
    'xlsx': { category: 'spreadsheets', icon: '📗', name: 'Excel表格' },
    'csv': { category: 'spreadsheets', icon: '📊', name: 'CSV数据' },
    
    // 演示类
    'ppt': { category: 'presentations', icon: '📙', name: 'PowerPoint演示' },
    'pptx': { category: 'presentations', icon: '📙', name: 'PowerPoint演示' },
    
    // 数据类
    'json': { category: 'data', icon: '📋', name: 'JSON文件' },
    'xml': { category: 'data', icon: '🔖', name: 'XML文件' },
    'sql': { category: 'data', icon: '🗃️', name: 'SQL文件' },
    'yaml': { category: 'data', icon: '📝', name: 'YAML文件' },
    'yml': { category: 'data', icon: '📝', name: 'YAML文件' },
    
    // 网页类
    'html': { category: 'documents', icon: '🌐', name: 'HTML网页' },
    'htm': { category: 'documents', icon: '🌐', name: 'HTML网页' },
    'css': { category: 'code', icon: '🎨', name: 'CSS样式' },
    
    // 代码类
    'js': { category: 'code', icon: '📜', name: 'JavaScript' },
    'py': { category: 'code', icon: '🐍', name: 'Python' },
    'java': { category: 'code', icon: '☕', name: 'Java' },
    'cpp': { category: 'code', icon: '⚙️', name: 'C++' },
    'c': { category: 'code', icon: '⚙️', name: 'C语言' },
    'h': { category: 'code', icon: '📋', name: 'C头文件' },
    'go': { category: 'code', icon: '🔷', name: 'Go语言' },
    'php': { category: 'code', icon: '🐘', name: 'PHP' },
    'rb': { category: 'code', icon: '💎', name: 'Ruby' },
    'swift': { category: 'code', icon: '🦉', name: 'Swift' },
    'kt': { category: 'code', icon: '🎯', name: 'Kotlin' },
    'md': { category: 'documents', icon: '📝', name: 'Markdown' },
    
    // 图片类
    'jpg': { category: 'images', icon: '🖼️', name: 'JPEG图片' },
    'jpeg': { category: 'images', icon: '🖼️', name: 'JPEG图片' },
    'png': { category: 'images', icon: '🖼️', name: 'PNG图片' },
    'gif': { category: 'images', icon: '🎞️', name: 'GIF动图' },
    'bmp': { category: 'images', icon: '🖼️', name: 'BMP图片' },
    'webp': { category: 'images', icon: '🖼️', name: 'WebP图片' },
    'svg': { category: 'images', icon: '🎨', name: 'SVG矢量图' },
    'ico': { category: 'images', icon: '🖼️', name: 'ICO图标' }
};

// 获取文件类型信息
function getFileTypeInfo(filename) {
    const ext = filename.split('.').pop().toLowerCase();
    return fileTypeMap[ext] || { category: 'others', icon: '📄', name: '未知文件' };
}

// 格式化文件大小
function formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// 打开文件上传模态框
function openUploadModal() {
    document.getElementById('upload-modal').style.display = 'flex';
    selectedFiles = [];
    updateSelectedFilesList();
    document.getElementById('upload-btn').disabled = true;
}

// 关闭文件上传模态框
function closeUploadModal() {
    document.getElementById('upload-modal').style.display = 'none';
    selectedFiles = [];
    document.getElementById('upload-progress').style.display = 'none';
    document.getElementById('progress-fill').style.width = '0%';
    document.getElementById('progress-text').textContent = '上传中... 0%';
}

// 处理文件选择
function handleFileSelect(event) {
    const files = Array.from(event.target.files);
    addFilesToSelection(files);
}

// 处理文件拖拽
function handleFileDrop(event) {
    event.preventDefault();
    event.stopPropagation();
    
    const uploadArea = document.getElementById('upload-area');
    uploadArea.classList.remove('drag-over');
    
    const files = Array.from(event.dataTransfer.files);
    addFilesToSelection(files);
}

function handleDragOver(event) {
    event.preventDefault();
    event.stopPropagation();
    
    const uploadArea = document.getElementById('upload-area');
    uploadArea.classList.add('drag-over');
}

function handleDragLeave(event) {
    event.preventDefault();
    event.stopPropagation();
    
    const uploadArea = document.getElementById('upload-area');
    uploadArea.classList.remove('drag-over');
}

// 添加文件到选择列表
function addFilesToSelection(files) {
    const validFiles = files.filter(file => {
        const ext = file.name.split('.').pop().toLowerCase();
        const isValid = fileTypeMap.hasOwnProperty(ext);
        
        if (!isValid) {
            showMessage(`不支持的文件类型: ${file.name}`, 'error');
        }
        
        return isValid;
    });
    
    selectedFiles = [...selectedFiles, ...validFiles];
    updateSelectedFilesList();
    
    if (selectedFiles.length > 0) {
        document.getElementById('upload-btn').disabled = false;
    }
}

// 更新选中文件列表显示
function updateSelectedFilesList() {
    const container = document.getElementById('selected-files');
    
    if (selectedFiles.length === 0) {
        container.innerHTML = '';
        return;
    }
    
    container.innerHTML = selectedFiles.map((file, index) => {
        const typeInfo = getFileTypeInfo(file.name);
        return `
            <div class="selected-file">
                <div class="selected-file-info">
                    <div class="selected-file-icon">${typeInfo.icon}</div>
                    <div class="selected-file-details">
                        <h5>${file.name}</h5>
                        <p>${formatFileSize(file.size)} • ${typeInfo.name}</p>
                    </div>
                </div>
                <button class="remove-file" onclick="removeSelectedFile(${index})">&times;</button>
            </div>
        `;
    }).join('');
}

// 移除选中的文件
function removeSelectedFile(index) {
    selectedFiles.splice(index, 1);
    updateSelectedFilesList();
    
    if (selectedFiles.length === 0) {
        document.getElementById('upload-btn').disabled = true;
    }
}

// 上传文件
async function uploadFiles() {
    if (selectedFiles.length === 0) {
        showMessage('请选择要上传的文件', 'error');
        return;
    }
    
    const progressContainer = document.getElementById('upload-progress');
    const progressFill = document.getElementById('progress-fill');
    const progressText = document.getElementById('progress-text');
    
    progressContainer.style.display = 'block';
    document.getElementById('upload-btn').disabled = true;
    
    try {
        // 使用多文件上传
        const formData = new FormData();
        selectedFiles.forEach(file => {
            formData.append('files', file);
        });
        
        // 更新进度
        progressFill.style.width = '50%';
        progressText.textContent = `上传中... 50%`;
        
        const response = await fetch('http://localhost:3000/api/upload', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${authToken}`
            },
            body: formData
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || '文件上传失败');
        }
        
        const result = await response.json();
        
        if (!result.success) {
            throw new Error(result.error || '文件上传失败');
        }
        
        // 完成进度
        progressFill.style.width = '100%';
        progressText.textContent = `上传完成 100%`;
        
        showMessage(`成功上传 ${result.data.files.length} 个文件`, 'success');
        
        // 增加文件数量统计
        if (window.dashboardStats) {
            window.dashboardStats.incrementFiles(result.data.files.length);
        }
        
        closeUploadModal();
        loadFileList();
        
    } catch (error) {
        console.error('文件上传错误:', error);
        showMessage(error.message || '文件上传失败', 'error');
    } finally {
        document.getElementById('upload-btn').disabled = false;
    }
}

// 加载文件列表
async function loadFileList() {
    try {
        const response = await fetch('http://localhost:3000/api/files', {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error('获取文件列表失败');
        }
        
        const data = await response.json();
        
        if (data.success) {
            allFiles = data.data.files || [];
        } else {
            allFiles = data.files || [];
        }
        
        displayFiles(allFiles);
        updateFilesStats();
        
    } catch (error) {
        console.error('加载文件列表错误:', error);
        showMessage('加载文件列表失败', 'error');
    }
}

// 显示文件列表
function displayFiles(files) {
    const filesGrid = document.getElementById('files-grid');
    const imagesGrid = document.getElementById('images-grid');
    const filesEmpty = document.getElementById('files-empty');
    const imagesSection = document.getElementById('images-section');
    const documentsSection = document.getElementById('documents-section');
    const imagesCount = document.getElementById('images-count');
    const documentsCount = document.getElementById('documents-count');
    
    if (files.length === 0) {
        filesGrid.style.display = 'none';
        imagesSection.style.display = 'none';
        documentsSection.style.display = 'none';
        filesEmpty.style.display = 'flex';
        return;
    }
    
    filesEmpty.style.display = 'none';
    
    // 分离图片文件和其他文件
    const imageFiles = [];
    const documentFiles = [];
    
    files.forEach(file => {
        const displayName = file.original_name || file.filename;
        const typeInfo = getFileTypeInfo(displayName);
        if (typeInfo.category === 'image') {
            imageFiles.push(file);
        } else {
            documentFiles.push(file);
        }
    });
    
    // 显示图片文件
    if (imageFiles.length > 0) {
        imagesSection.style.display = 'block';
        imagesCount.textContent = `${imageFiles.length} 张图片`;
        
        imagesGrid.innerHTML = imageFiles.map(file => {
            const displayName = file.original_name || file.filename;
            const typeInfo = getFileTypeInfo(displayName);
            const uploadDate = new Date(file.created_at).toLocaleDateString('zh-CN');
            const thumbnailUrl = `http://localhost:3000/api/files/${file.id}/download?token=${encodeURIComponent(authToken)}`;
            
            return `
                <div class="image-item" onclick="showFileDetail(${file.id})">
                    <div class="image-preview">
                        <img src="${thumbnailUrl}" alt="${displayName}" 
                             onerror="this.style.display='none'; this.parentElement.innerHTML='<div style=\"color:#999;font-size:48px;\">${typeInfo.icon}</div>'">
                    </div>
                    <div class="image-info">
                        <div class="image-name" title="${displayName}">${displayName}</div>
                        <div class="image-meta">
                            <span>${formatFileSize(file.file_size)}</span>
                            <span>${uploadDate}</span>
                        </div>
                        <div class="image-actions" onclick="event.stopPropagation()">
                            <button class="btn-download btn-sm" onclick="downloadFileById(${file.id})" title="下载">
                                📥
                            </button>
                            <button class="btn-danger btn-sm" onclick="deleteFileById(${file.id})" title="删除">
                                🗑️
                            </button>
                            <button class="btn-primary btn-sm" onclick="analyzeFileWithAI(${file.id})" title="AI分析">
                                🤖
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    } else {
        imagesSection.style.display = 'none';
    }
    
    // 显示其他文件
    if (documentFiles.length > 0) {
        documentsSection.style.display = 'block';
        filesGrid.style.display = 'grid';
        documentsCount.textContent = `${documentFiles.length} 个文档`;
        
        filesGrid.innerHTML = documentFiles.map(file => {
            const displayName = file.original_name || file.filename;
            const typeInfo = getFileTypeInfo(displayName);
            const uploadDate = new Date(file.created_at).toLocaleDateString('zh-CN');
            
            return `
                <div class="file-card" onclick="showFileDetail(${file.id})">
                    <div class="file-icon">${typeInfo.icon}</div>
                    <div class="file-info">
                        <h4 title="${displayName}">${displayName}</h4>
                        <div class="file-meta">
                            <span>${formatFileSize(file.file_size)}</span>
                            <span class="file-category">${typeInfo.name}</span>
                        </div>
                        <div class="file-meta">
                            <span>上传时间: ${uploadDate}</span>
                        </div>
                        <div class="file-actions" onclick="event.stopPropagation()">
                            <button class="btn-download" onclick="downloadFileById(${file.id})" title="下载">
                                📥
                            </button>
                            <button class="btn-danger" onclick="deleteFileById(${file.id})" title="删除">
                                🗑️
                            </button>
                            <button class="btn-primary" onclick="analyzeFileWithAI(${file.id})" title="AI分析">
                                🤖
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    } else {
        documentsSection.style.display = 'none';
    }
}

// 更新文件统计信息
function updateFilesStats() {
    const filesCount = document.getElementById('files-count');
    const filesSize = document.getElementById('files-size');
    
    // 分离图片和文档文件进行统计
    const imageFiles = allFiles.filter(file => {
        const displayName = file.original_name || file.filename;
        const typeInfo = getFileTypeInfo(displayName);
        return typeInfo.category === 'image';
    });
    
    const documentFiles = allFiles.filter(file => {
        const displayName = file.original_name || file.filename;
        const typeInfo = getFileTypeInfo(displayName);
        return typeInfo.category !== 'image';
    });
    
    const totalSize = allFiles.reduce((sum, file) => sum + file.file_size, 0);
    
    // 更新总体统计
    filesCount.textContent = `共 ${allFiles.length} 个文件 (${imageFiles.length} 张图片, ${documentFiles.length} 个文档)`;
    filesSize.textContent = `总大小: ${formatFileSize(totalSize)}`;
}

// 按分类筛选文件
function filterFilesByCategory() {
    const categoryFilter = document.getElementById('file-category-filter');
    const selectedCategory = categoryFilter.value;
    
    let filteredFiles = allFiles;
    
    if (selectedCategory !== 'all') {
        filteredFiles = allFiles.filter(file => {
            const displayName = file.original_name || file.filename;
            const typeInfo = getFileTypeInfo(displayName);
            return typeInfo.category === selectedCategory;
        });
    }
    
    // 应用搜索过滤
    const searchTerm = document.getElementById('file-search').value.toLowerCase();
    if (searchTerm) {
        filteredFiles = filteredFiles.filter(file => {
            const displayName = file.original_name || file.filename;
            return displayName.toLowerCase().includes(searchTerm);
        });
    }
    
    displayFiles(filteredFiles);
}

// 搜索文件
function searchFiles() {
    filterFilesByCategory(); // 重用分类筛选逻辑
}

// 显示文件详情
function showFileDetail(fileId) {
    const file = allFiles.find(f => f.id === fileId);
    if (!file) return;
    
    currentFileId = fileId;
    const displayName = file.original_name || file.filename;
    const typeInfo = getFileTypeInfo(displayName);
    
    document.getElementById('file-detail-title').textContent = displayName;
    document.getElementById('file-detail-info').innerHTML = `
        <div class="detail-row">
            <span class="detail-label">文件名:</span>
            <span class="detail-value">${displayName}</span>
        </div>
        <div class="detail-row">
            <span class="detail-label">文件类型:</span>
            <span class="detail-value">${typeInfo.icon} ${typeInfo.name}</span>
        </div>
        <div class="detail-row">
            <span class="detail-label">文件大小:</span>
            <span class="detail-value">${formatFileSize(file.file_size)}</span>
        </div>
        <div class="detail-row">
            <span class="detail-label">上传时间:</span>
            <span class="detail-value">${new Date(file.created_at || file.upload_date).toLocaleString('zh-CN')}</span>
        </div>
        <div class="detail-row">
            <span class="detail-label">文件分类:</span>
            <span class="detail-value">${typeInfo.name}</span>
        </div>
    `;
    
    // 加载文件预览
    loadFilePreview(file);
    
    document.getElementById('file-detail-modal').style.display = 'flex';
}

// 加载文件预览
async function loadFilePreview(file) {
    const previewContainer = document.getElementById('file-preview');
    const displayName = file.original_name || file.filename;
    const fileExtension = displayName.split('.').pop().toLowerCase();
    
    // 显示加载状态
    previewContainer.innerHTML = `
        <div class="preview-loading">
            <div class="loading-spinner"></div>
            <p>正在加载预览...</p>
        </div>
    `;
    
    try {
        // 根据文件类型选择预览方式
        if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg'].includes(fileExtension)) {
            await loadImagePreview(file);
        } else if (['txt', 'md', 'json', 'csv', 'xml'].includes(fileExtension)) {
            await loadTextPreview(file);
        } else if (['js', 'py', 'java', 'cpp', 'c', 'go', 'html', 'css', 'php', 'rb', 'swift', 'kt'].includes(fileExtension)) {
            await loadCodePreview(file);
        } else if (fileExtension === 'pdf') {
            await loadPdfPreview(file);
        } else if (['docx', 'doc'].includes(fileExtension)) {
            await loadOfficePreview(file);
        } else {
            showPreviewNotSupported(fileExtension);
        }
    } catch (error) {
        console.error('预览加载失败:', error);
        showPreviewError('预览加载失败');
    }
}

// 加载图片预览
async function loadImagePreview(file) {
    const previewContainer = document.getElementById('file-preview');
    const imageUrl = `http://localhost:3000/api/files/${file.id}/download?token=${encodeURIComponent(authToken)}`;
    
    previewContainer.innerHTML = `
        <div class="preview-content">
            <img class="preview-image" src="${imageUrl}" alt="${file.original_name || file.filename}" 
                 onload="this.style.opacity=1" onerror="showPreviewError('图片加载失败')" 
                 style="opacity:0; transition: opacity 0.3s;">
        </div>
    `;
}

// 加载文本预览
async function loadTextPreview(file) {
    const previewContainer = document.getElementById('file-preview');
    
    try {
        const response = await fetch(`http://localhost:3000/api/files/${file.id}/content`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error('获取文件内容失败');
        }
        
        const content = await response.text();
        
        previewContainer.innerHTML = `
            <div class="preview-content">
                <div class="preview-text">${escapeHtml(content)}</div>
            </div>
        `;
    } catch (error) {
        showPreviewError('文本预览失败');
    }
}

// 加载代码预览
async function loadCodePreview(file) {
    const previewContainer = document.getElementById('file-preview');
    
    try {
        const response = await fetch(`http://localhost:3000/api/files/${file.id}/content`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error('获取文件内容失败');
        }
        
        const content = await response.text();
        
        previewContainer.innerHTML = `
            <div class="preview-content">
                <div class="preview-code">${escapeHtml(content)}</div>
            </div>
        `;
    } catch (error) {
        showPreviewError('代码预览失败');
    }
}

// 加载PDF预览
async function loadPdfPreview(file) {
    const previewContainer = document.getElementById('file-preview');
    const pdfUrl = `http://localhost:3000/api/files/${file.id}/download?preview=true&token=${encodeURIComponent(authToken)}`;
    const downloadUrl = `http://localhost:3000/api/files/${file.id}/download?token=${encodeURIComponent(authToken)}`;
    
    previewContainer.innerHTML = `
        <div class="preview-content">
            <iframe class="preview-pdf" src="${pdfUrl}" type="application/pdf">
                <p>您的浏览器不支持PDF预览。<a href="${downloadUrl}" target="_blank">点击下载文件</a></p>
            </iframe>
        </div>
    `;
}

// 加载Office文档预览
async function loadOfficePreview(file) {
    const previewContainer = document.getElementById('file-preview');
    
    try {
        const response = await fetch(`http://localhost:3000/api/files/${file.id}/content`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error('获取文件内容失败');
        }
        
        const htmlContent = await response.text();
        
        previewContainer.innerHTML = `
            <div class="preview-content">
                <div class="preview-office">${htmlContent}</div>
            </div>
        `;
    } catch (error) {
        console.error('Office文档预览失败:', error);
        showPreviewError('Office文档预览失败');
    }
}

// 显示不支持的文件类型
function showPreviewNotSupported(fileExtension) {
    const previewContainer = document.getElementById('file-preview');
    previewContainer.innerHTML = `
        <div class="preview-error">
            <div class="error-icon">📄</div>
            <h4>暂不支持预览</h4>
            <p>文件类型 .${fileExtension} 暂不支持在线预览</p>
            <button class="btn-primary" onclick="downloadFile()">下载文件</button>
        </div>
    `;
}

// 显示预览错误
function showPreviewError(message) {
    const previewContainer = document.getElementById('file-preview');
    previewContainer.innerHTML = `
        <div class="preview-error">
            <div class="error-icon">❌</div>
            <h4>预览失败</h4>
            <p>${message}</p>
            <button class="btn-primary" onclick="downloadFile()">下载文件</button>
        </div>
    `;
}

// HTML转义函数
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 切换全屏预览
function togglePreviewFullscreen() {
    if (document.fullscreenElement) {
        exitFullscreenPreview();
    } else {
        enterFullscreenPreview();
    }
}

// 进入全屏预览
function enterFullscreenPreview() {
    const previewContainer = document.getElementById('file-preview-container');
    
    // 添加全屏样式类
    previewContainer.classList.add('preview-fullscreen');
    
    // 添加关闭按钮
    const previewHeader = previewContainer.querySelector('.preview-header');
    if (!previewHeader.querySelector('.preview-close')) {
        const closeBtn = document.createElement('button');
        closeBtn.className = 'preview-close';
        closeBtn.innerHTML = '×';
        closeBtn.onclick = exitFullscreenPreview;
        closeBtn.title = '退出全屏 (ESC)';
        previewHeader.appendChild(closeBtn);
    }
    
    // 隐藏页面滚动条
    document.body.style.overflow = 'hidden';
    
    // 尝试使用浏览器原生全屏API
    if (previewContainer.requestFullscreen) {
        previewContainer.requestFullscreen().catch(err => {
            console.warn('无法进入全屏模式:', err);
        });
    } else if (previewContainer.webkitRequestFullscreen) {
        previewContainer.webkitRequestFullscreen().catch(err => {
            console.warn('无法进入全屏模式:', err);
        });
    } else if (previewContainer.msRequestFullscreen) {
        previewContainer.msRequestFullscreen().catch(err => {
            console.warn('无法进入全屏模式:', err);
        });
    }
}

// 退出全屏预览
function exitFullscreenPreview() {
    const previewContainer = document.getElementById('file-preview-container');
    
    // 移除全屏样式类
    previewContainer.classList.remove('preview-fullscreen');
    document.body.style.overflow = '';
    
    // 移除关闭按钮
    const closeBtn = previewContainer.querySelector('.preview-close');
    if (closeBtn) {
        closeBtn.remove();
    }
    
    // 退出浏览器全屏
    if (document.fullscreenElement) {
        if (document.exitFullscreen) {
            document.exitFullscreen().catch(err => {
                console.warn('退出全屏失败:', err);
            });
        } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
        } else if (document.msExitFullscreen) {
            document.msExitFullscreen();
        }
    }
}

// 关闭文件详情模态框
function closeFileDetailModal() {
    document.getElementById('file-detail-modal').style.display = 'none';
    currentFileId = null;
    
    // 如果处于全屏模式，退出全屏
    const previewContainer = document.getElementById('file-preview-container');
    if (previewContainer.classList.contains('preview-fullscreen')) {
        exitFullscreenPreview();
    }
}

// 下载文件
function downloadFile() {
    if (currentFileId) {
        downloadFileById(currentFileId);
    }
}

// 根据ID下载文件
function downloadFileById(fileId) {
    const link = document.createElement('a');
    if (authToken) {
        link.href = `http://localhost:3000/api/files/${fileId}/download?token=${encodeURIComponent(authToken)}`;
    }
    link.download = '';
    link.click();
}

// 删除文件
function deleteFile() {
    if (currentFileId) {
        deleteFileById(currentFileId);
        closeFileDetailModal();
    }
}

// 根据ID删除文件
async function deleteFileById(fileId) {
    const file = allFiles.find(f => f.id === fileId);
    if (!file) return;
    
    const displayName = file.original_name || file.filename;
    if (!confirm(`确定要删除文件 "${displayName}" 吗？此操作不可撤销。`)) {
        return;
    }
    
    try {
        const response = await fetch(`http://localhost:3000/api/files/${fileId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error('删除文件失败');
        }
        
        showMessage('文件删除成功', 'success');
        
        // 更新文件统计
        if (window.dashboardStats) {
            window.dashboardStats.decrementFiles();
        }
        
        loadFileList();
        
    } catch (error) {
        console.error('删除文件错误:', error);
        showMessage('删除文件失败', 'error');
    }
}

// AI分析文件功能
async function analyzeFileWithAI(fileId) {
    const file = allFiles.find(f => f.id === fileId);
    if (!file) return;
    
    const displayName = file.original_name || file.filename;
    
    // 切换到聊天页面
    showPage('chat');
    
    // 等待页面切换完成
    await new Promise(resolve => setTimeout(resolve, 300));
    
    try {
        // 创建新会话
        await createNewSession();
        
        // 等待会话创建完成
        await new Promise(resolve => setTimeout(resolve, 200));
        
        const chatInput = document.getElementById('chat-input');
        
        try {
            // 提取文件内容
            showMessage('正在提取文件内容...', 'info');
            const response = await fetch(`http://localhost:3000/api/files/${fileId}/extract`, {
                headers: {
                    'Authorization': `Bearer ${authToken}`
                }
            });
            
            if (!response.ok) {
                throw new Error('文件内容提取失败');
            }
            
            const data = await response.json();
            
            // 生成包含文件内容的提示
            let prompt = `请帮我分析这个文件：${displayName}\n\n`;
            prompt += `文件信息：\n`;
            prompt += `- 文件名：${displayName}\n`;
            prompt += `- 文件大小：${formatFileSize(file.file_size)}\n`;
            prompt += `- 文件类型：${data.file.type}\n`;
            prompt += `- 上传时间：${new Date(file.created_at || file.upload_date).toLocaleString('zh-CN')}\n\n`;
            
            if (data.content && data.content !== '此文件类型暂不支持内容提取') {
                prompt += `文件内容：\n${data.content}\n\n`;
                prompt += `请根据以上文件内容，为我提供详细的分析和建议。`;
            } else {
                prompt += `注意：无法提取文件内容（${data.content}）\n\n`;
                prompt += `请根据文件类型和名称，为我提供相应的分析建议和处理方案。`;
            }
            
            chatInput.value = prompt;
            autoResizeTextarea(chatInput);
            chatInput.focus();
            
            // 存储文件ID以便发送时使用
            chatInput.dataset.fileId = fileId;
            
            showMessage(`文件内容已提取，您可以修改提示后发送给AI`, 'success');
            
        } catch (error) {
            console.error('文件分析失败:', error);
            
            // 如果提取失败，使用基本信息
            const prompt = `请帮我分析这个文件：${displayName}\n\n文件信息：\n- 文件名：${displayName}\n- 文件大小：${formatFileSize(file.file_size)}\n- 文件类型：${file.category || '未知'}\n- 上传时间：${new Date(file.created_at || file.upload_date).toLocaleString('zh-CN')}\n\n请根据文件类型和名称，为我提供相应的分析建议和处理方案。`;
            
            chatInput.value = prompt;
            autoResizeTextarea(chatInput);
            chatInput.focus();
            
            showMessage('文件内容提取失败，已生成基本分析提示', 'warning');
        }
    } catch (sessionError) {
        console.error('创建新会话失败:', sessionError);
        showMessage('创建新会话失败，请手动创建', 'error');
        
        // 即使创建会话失败，也要填充输入框
        const chatInput = document.getElementById('chat-input');
        if (chatInput) {
            const prompt = `请帮我分析这个文件：${displayName}\n\n文件信息：\n- 文件名：${displayName}\n- 文件大小：${formatFileSize(file.file_size)}\n- 文件类型：${file.category || '未知'}\n- 上传时间：${new Date(file.created_at || file.upload_date).toLocaleString('zh-CN')}\n\n请根据文件类型和名称，为我提供相应的分析建议和处理方案。`;
            
            chatInput.value = prompt;
            autoResizeTextarea(chatInput);
            chatInput.focus();
        }
    }
}

// 文件上传功能（聊天中的附件）
function attachFile() {
    // 创建文件选择器
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.txt,.pdf,.py,.java,.cpp,.go,.js,.csv,.xml,.json,.docx,.pptx,.xlsx,.md,.html,.css,.php,.rb,.sql,.c,.h';
    fileInput.multiple = false; // 聊天中一次只能选择一个文件
    
    fileInput.onchange = async function(event) {
        const file = event.target.files[0];
        if (!file) return;
        
        // 检查文件大小（50MB限制）
        if (file.size > 50 * 1024 * 1024) {
            showMessage('文件大小不能超过50MB', 'error');
            return;
        }
        
        // 检查文件类型
        const allowedExtensions = ['.txt', '.pdf', '.py', '.java', '.cpp', '.go', '.js', '.csv', '.xml', '.json', '.docx', '.pptx', '.xlsx', '.md', '.html', '.css', '.php', '.rb', '.sql', '.c', '.h'];
        const fileExtension = '.' + file.name.split('.').pop().toLowerCase();
        
        if (!allowedExtensions.includes(fileExtension)) {
            showMessage('不支持的文件类型', 'error');
            return;
        }
        
        try {
            showMessage('正在上传文件...', 'info');
            
            // 上传文件
            const formData = new FormData();
            formData.append('files', file);
            
            const response = await fetch('http://localhost:3000/api/upload', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${authToken}`
                },
                body: formData
            });
            
            if (!response.ok) {
                throw new Error('文件上传失败');
            }
            
            const data = await response.json();
            
            if (data.success && data.data && data.data.files && data.data.files.length > 0) {
                const uploadedFile = data.data.files[0];
                
                // 提取文件内容
                const extractResponse = await fetch(`http://localhost:3000/api/files/${uploadedFile.id}/extract`, {
                    headers: {
                        'Authorization': `Bearer ${authToken}`
                    }
                });
                
                if (extractResponse.ok) {
                    const extractData = await extractResponse.json();
                    
                    // 在聊天输入框中生成文件分析提示
                    const chatInput = document.getElementById('chat-input');
                    let prompt = `请帮我分析这个文件：${file.name}\n\n`;
                    prompt += `文件信息：\n`;
                    prompt += `- 文件名：${file.name}\n`;
                    prompt += `- 文件大小：${formatFileSize(file.size)}\n`;
                    prompt += `- 文件类型：${extractData.file.type}\n\n`;
                    
                    if (extractData.content && extractData.content !== '此文件类型暂不支持内容提取') {
                        prompt += `文件内容：\n${extractData.content}\n\n`;
                        prompt += `请根据以上文件内容，为我提供详细的分析和建议。`;
                    } else {
                        prompt += `注意：无法提取文件内容（${extractData.content}）\n\n`;
                        prompt += `请根据文件类型和名称，为我提供相应的分析建议和处理方案。`;
                    }
                    
                    chatInput.value = prompt;
                    chatInput.dataset.fileId = uploadedFile.id;
                    autoResizeTextarea(chatInput);
                    chatInput.focus();
                    
                    showMessage(`文件上传成功，已生成分析提示`, 'success');
                } else {
                    // 如果内容提取失败，仍然可以进行基本分析
                    const chatInput = document.getElementById('chat-input');
                    const prompt = `请帮我分析这个文件：${file.name}\n\n文件信息：\n- 文件名：${file.name}\n- 文件大小：${formatFileSize(file.size)}\n\n请根据文件类型和名称，为我提供相应的分析建议和处理方案。`;
                    
                    chatInput.value = prompt;
                    chatInput.dataset.fileId = uploadedFile.id;
                    autoResizeTextarea(chatInput);
                    chatInput.focus();
                    
                    showMessage(`文件上传成功，但内容提取失败，已生成基本分析提示`, 'warning');
                }
            } else {
                throw new Error('文件上传失败');
            }
            
        } catch (error) {
            console.error('文件上传失败:', error);
            showMessage('文件上传失败: ' + error.message, 'error');
        }
    };
    
    // 触发文件选择
    fileInput.click();
}

// 语音输入功能
function toggleVoiceInput() {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
        showMessage('您的浏览器不支持语音识别功能', 'warning');
        return;
    }
    
    const recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
    recognition.lang = 'zh-CN';
    recognition.continuous = false;
    recognition.interimResults = false;
    
    recognition.onstart = function() {
        showMessage('正在监听语音输入...', 'info');
    };
    
    recognition.onresult = function(event) {
        const transcript = event.results[0][0].transcript;
        const chatInput = document.getElementById('chat-input');
        if (chatInput) {
            chatInput.value = transcript;
            autoResizeTextarea(chatInput);
        }
        showMessage(`语音识别结果: ${transcript}`, 'success');
    };
    
    recognition.onerror = function(event) {
        showMessage('语音识别出错，请重试', 'error');
    };
    
    recognition.start();
}

// 显示消息提示
function showMessage(message, type = 'info') {
    messageToast.textContent = message;
    messageToast.className = `message-toast ${type} show`;
    
    setTimeout(() => {
        messageToast.classList.remove('show');
    }, 3000);
}

// 模拟API调用
function simulateApiCall(delay = 1000) {
    return new Promise(resolve => {
        setTimeout(resolve, delay);
    });
}

// 工具函数：格式化日期
function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('zh-CN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// 工具函数：生成随机ID
function generateId() {
    return 'id_' + Math.random().toString(36).substr(2, 9);
}

// 页面切换函数
function showPage(pageName) {
    // 更新导航状态
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    
    const navItem = document.querySelector(`[data-page="${pageName}"]`);
    if (navItem) {
        navItem.classList.add('active');
    }
    
    // 隐藏所有页面
    document.querySelectorAll('.page-content').forEach(content => {
        content.style.display = 'none';
    });
    
    // 显示目标页面
    const targetPage = document.getElementById(`${pageName}-page`);
    if (targetPage) {
        targetPage.style.display = 'block';
    }
    
    // 更新页面标题
    const titles = {
        'dashboard': '仪表盘',
        'chat': '智能对话',
        'files': '文件管理',
        'profile': '个人资料'
    };
    
    const pageTitle = document.getElementById('page-title');
    if (pageTitle && titles[pageName]) {
        pageTitle.textContent = titles[pageName];
    }
    
    // 特殊处理
    if (pageName === 'chat') {
        // 聚焦输入框
        setTimeout(() => {
            const chatInput = document.getElementById('chat-input');
            if (chatInput) {
                chatInput.focus();
            }
        }, 100);
    } else if (pageName === 'files') {
        // 加载文件列表
        setTimeout(() => {
            loadFileList();
        }, 100);
    } else if (pageName === 'profile') {
        // 个人资料页面开发中提示
        setTimeout(() => {
            showMessage('个人资料页面正在开发中，敬请期待！', 'info');
        }, 100);
    }
}

// 导出函数供HTML调用
window.switchToRegister = switchToRegister;
window.switchToLogin = switchToLogin;
window.togglePassword = togglePassword;
window.logout = logout;
window.sendMessage = sendMessage;
window.handleChatKeydown = handleChatKeydown;
window.autoResizeTextarea = autoResizeTextarea;
window.insertQuickPrompt = insertQuickPrompt;
window.clearChatHistory = clearChatHistory;
window.exportChatHistory = exportChatHistory;
window.attachFile = attachFile;
window.toggleVoiceInput = toggleVoiceInput;
window.switchToChat = switchToChat;
window.showPage = showPage;

// 文件管理相关函数
window.openUploadModal = openUploadModal;
window.closeUploadModal = closeUploadModal;
window.handleFileSelect = handleFileSelect;
window.handleFileDrop = handleFileDrop;
window.handleDragOver = handleDragOver;
window.handleDragLeave = handleDragLeave;
window.removeSelectedFile = removeSelectedFile;
window.uploadFiles = uploadFiles;
window.filterFilesByCategory = filterFilesByCategory;
window.searchFiles = searchFiles;
window.loadFileList = loadFileList;
window.showFileDetail = showFileDetail;
window.closeFileDetailModal = closeFileDetailModal;
window.downloadFile = downloadFile;
window.downloadFileById = downloadFileById;
window.deleteFile = deleteFile;
window.deleteFileById = deleteFileById;
window.analyzeFileWithAI = analyzeFileWithAI;

// ==================== 会话管理功能 ====================

// 初始化聊天会话
async function initializeChatSessions() {
    if (!isLoggedIn || !authToken) {
        return;
    }
    
    try {
        await loadSessions();
        
        // 如果没有会话，显示无会话状态
        if (sessions.length === 0) {
            showNoSessionState();
        } else {
            // 尝试恢复用户上次选择的会话
            let sessionToSelect = null;
            
            if (currentUser && currentUser.id) {
                const savedSessionId = localStorage.getItem(`officeai_current_session_${currentUser.id}`);
                if (savedSessionId) {
                    // 检查保存的会话是否仍然存在
                    sessionToSelect = sessions.find(s => s.id.toString() === savedSessionId);
                }
            }
            
            // 如果没有找到保存的会话或会话不存在，选择第一个会话
            if (!sessionToSelect && sessions.length > 0) {
                sessionToSelect = sessions[0];
            }
            
            if (sessionToSelect) {
                await selectSession(sessionToSelect.id);
            }
        }
    } catch (error) {
        console.error('初始化会话失败:', error);
        showMessage('加载会话列表失败', 'error');
    }
}

// 加载会话列表
async function loadSessions() {
    try {
        const response = await fetch('http://localhost:3000/api/chat/sessions', {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error('获取会话列表失败');
        }
        
        const data = await response.json();
        sessions = data.sessions || [];
        
        renderSessionsList();
        
    } catch (error) {
        console.error('加载会话列表失败:', error);
        throw error;
    }
}

// 渲染会话列表
function renderSessionsList() {
    const sessionsList = document.getElementById('sessions-list');
    if (!sessionsList) return;
    
    sessionsList.innerHTML = '';
    
    sessions.forEach(session => {
        const sessionItem = document.createElement('div');
        sessionItem.className = `session-item ${session.id === currentSessionId ? 'active' : ''}`;
        sessionItem.onclick = () => selectSession(session.id);
        
        const lastMessageTime = session.last_message_time ? 
            new Date(session.last_message_time).toLocaleDateString('zh-CN', {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            }) : '暂无消息';
        
        sessionItem.innerHTML = `
            <div class="session-info">
                <div class="session-title">${session.title}</div>
                <div class="session-preview">${session.message_count || 0} 条消息</div>
                <div class="session-time">${lastMessageTime}</div>
            </div>
            <div class="session-actions">
                <button class="btn-session-action" onclick="event.stopPropagation(); editSessionTitle(${session.id})" title="重命名">
                    ✏️
                </button>
                <button class="btn-session-action" onclick="event.stopPropagation(); deleteSession(${session.id})" title="删除">
                    🗑️
                </button>
            </div>
        `;
        
        sessionsList.appendChild(sessionItem);
    });
}

// 创建新会话
async function createNewSession() {
    if (!isLoggedIn || !authToken) {
        showMessage('请先登录', 'warning');
        return;
    }
    
    try {
        const response = await fetch('http://localhost:3000/api/chat/sessions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({
                title: '新对话'
            })
        });
        
        if (!response.ok) {
            throw new Error('创建会话失败');
        }
        
        const data = await response.json();
        const newSession = data.session;
        
        // 添加到会话列表
        sessions.unshift(newSession);
        
        // 选中新会话
        await selectSession(newSession.id);
        
        showMessage('新对话已创建', 'success');
        
    } catch (error) {
        console.error('创建会话失败:', error);
        showMessage('创建会话失败: ' + error.message, 'error');
    }
}

// 选择会话
async function selectSession(sessionId) {
    try {
        currentSessionId = sessionId;
        
        // 保存当前会话ID到本地存储
        if (currentUser && currentUser.id) {
            localStorage.setItem(`officeai_current_session_${currentUser.id}`, sessionId);
        }
        
        // 更新会话列表UI
        renderSessionsList();
        
        // 加载会话消息
        await loadSessionMessages(sessionId);
        
        // 显示聊天界面
        showChatInterface();
        
        // 更新会话标题
        const session = sessions.find(s => s.id === sessionId);
        if (session) {
            updateChatHeader(session.title);
        }
        
    } catch (error) {
        console.error('选择会话失败:', error);
        showMessage('加载会话失败', 'error');
    }
}

// 加载会话消息
async function loadSessionMessages(sessionId) {
    try {
        const response = await fetch(`http://localhost:3000/api/chat/history?sessionId=${sessionId}`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error('获取聊天历史失败');
        }
        
        const data = await response.json();
        const messages = data.messages || [];
        
        // 清空当前聊天界面
        const chatMessages = document.getElementById('chat-messages');
        chatMessages.innerHTML = '';
        
        // 重置聊天历史
        chatHistory = [];
        
        // 渲染消息
        messages.forEach(msg => {
            addMessageToChat(msg.message, msg.message_type, false);
        });
        
    } catch (error) {
        console.error('加载会话消息失败:', error);
        throw error;
    }
}

// 删除会话
async function deleteSession(sessionId) {
    if (!confirm('确定要删除这个对话吗？删除后无法恢复。')) {
        return;
    }
    
    try {
        const response = await fetch(`http://localhost:3000/api/chat/sessions/${sessionId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error('删除会话失败');
        }
        
        // 从会话列表中移除
        sessions = sessions.filter(s => s.id !== sessionId);
        
        // 如果删除的是当前会话
        if (currentSessionId === sessionId) {
            currentSessionId = null;
            
            // 如果还有其他会话，选中第一个
            if (sessions.length > 0) {
                await selectSession(sessions[0].id);
            } else {
                // 没有会话了，显示无会话状态
                showNoSessionState();
            }
        }
        
        renderSessionsList();
        showMessage('对话已删除', 'success');
        
    } catch (error) {
        console.error('删除会话失败:', error);
        showMessage('删除会话失败: ' + error.message, 'error');
    }
}

// 编辑会话标题
async function editSessionTitle(sessionId) {
    const session = sessions.find(s => s.id === sessionId);
    if (!session) return;
    
    // 创建自定义输入模态框
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content">
            <div class="modal-header">
                <h3>重命名对话</h3>
                <span class="close" onclick="this.closest('.modal').remove()">&times;</span>
            </div>
            <div class="modal-body">
                <label for="session-title-input">对话标题:</label>
                <input type="text" id="session-title-input" value="${session.title}" maxlength="50">
            </div>
            <div class="modal-footer">
                <button class="btn-secondary" onclick="this.closest('.modal').remove()">取消</button>
                <button class="btn-primary" onclick="confirmEditSessionTitle(${sessionId})">确定</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // 聚焦输入框并选中文本
    const input = document.getElementById('session-title-input');
    input.focus();
    input.select();
    
    // 支持回车确认
    input.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            confirmEditSessionTitle(sessionId);
        }
    });
}

// 确认编辑会话标题
async function confirmEditSessionTitle(sessionId) {
    const input = document.getElementById('session-title-input');
    const newTitle = input.value.trim();
    const session = sessions.find(s => s.id === sessionId);
    
    if (!newTitle || newTitle === session.title) {
        document.querySelector('.modal').remove();
        return;
    }
    
    try {
        const response = await fetch(`http://localhost:3000/api/chat/sessions/${sessionId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({
                title: newTitle
            })
        });
        
        if (!response.ok) {
            throw new Error('更新会话标题失败');
        }
        
        // 更新本地会话数据
        session.title = newTitle;
        
        // 重新渲染会话列表
        renderSessionsList();
        
        // 如果是当前会话，更新标题
        if (currentSessionId === sessionId) {
            updateChatHeader(newTitle);
        }
        
        showMessage('对话标题已更新', 'success');
        
        // 关闭模态框
        document.querySelector('.modal').remove();
        
    } catch (error) {
        console.error('更新会话标题失败:', error);
        showMessage('更新标题失败: ' + error.message, 'error');
        // 关闭模态框
        document.querySelector('.modal').remove();
    }
}

// 显示无会话状态
function showNoSessionState() {
    const chatContainer = document.querySelector('.chat-container');
    const chatInputContainer = document.getElementById('chat-input-container');
    
    if (chatContainer) {
        chatContainer.innerHTML = `
            <div class="no-session">
                <div class="no-session-icon">💬</div>
                <h3>暂无对话</h3>
                <p>点击左侧的"+ 新对话"按钮开始您的第一次AI对话</p>
                <button class="btn-primary" onclick="createNewSession()">创建新对话</button>
            </div>
        `;
    }
    
    if (chatInputContainer) {
        chatInputContainer.style.display = 'none';
    }
    
    currentSessionId = null;
}

// 显示聊天界面
function showChatInterface() {
    const chatContainer = document.querySelector('.chat-container');
    const chatInputContainer = document.getElementById('chat-input-container');
    
    if (chatContainer && chatContainer.querySelector('.no-session')) {
        chatContainer.innerHTML = `
            <div class="chat-header">
                <div class="chat-info">
                    <h3 id="current-session-title">AI 智能助手</h3>
                    <span class="chat-status online">在线</span>
                </div>
                <div class="chat-actions">
                    <button class="btn-secondary" onclick="clearCurrentSession()">清空当前对话</button>
                    <button class="btn-secondary" onclick="exportCurrentSession()">导出对话</button>
                </div>
            </div>
            <div class="chat-messages" id="chat-messages"></div>
        `;
    }
    
    if (chatInputContainer) {
        chatInputContainer.style.display = 'block';
    }
}

// 更新聊天头部标题
function updateChatHeader(title) {
    const titleElement = document.getElementById('current-session-title');
    if (titleElement) {
        titleElement.textContent = title;
    }
}

// 清空当前会话
async function clearCurrentSession() {
    if (!currentSessionId) return;
    
    if (!confirm('确定要清空当前对话的所有消息吗？此操作无法撤销。')) {
        return;
    }
    
    try {
        const response = await fetch(`http://localhost:3000/api/chat/history?sessionId=${currentSessionId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error('清空对话失败');
        }
        
        // 清空聊天界面
        const chatMessages = document.getElementById('chat-messages');
        if (chatMessages) {
            chatMessages.innerHTML = '';
        }
        
        // 重置聊天历史
        chatHistory = [];
        
        showMessage('当前对话已清空', 'success');
        
    } catch (error) {
        console.error('清空对话失败:', error);
        showMessage('清空对话失败: ' + error.message, 'error');
    }
}

// 导出当前会话
async function exportCurrentSession() {
    if (!currentSessionId) return;
    
    try {
        const session = sessions.find(s => s.id === currentSessionId);
        const sessionTitle = session ? session.title : '对话记录';
        
        const exportData = {
            sessionTitle,
            exportTime: new Date().toISOString(),
            messages: chatHistory
        };
        
        const blob = new Blob([JSON.stringify(exportData, null, 2)], {
            type: 'application/json'
        });
        
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${sessionTitle}-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        
        showMessage('对话记录已导出', 'success');
        
    } catch (error) {
        console.error('导出对话失败:', error);
        showMessage('导出对话失败', 'error');
    }
}

// 修改addMessageToChat函数，支持不保存到历史记录
function addMessageToChat(message, type, saveToHistory = true) {
    const chatMessages = document.getElementById('chat-messages');
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${type}`;
    
    const avatar = type === 'user' ? '👤' : '🤖';
    const time = new Date().toLocaleTimeString('zh-CN', { 
        hour: '2-digit', 
        minute: '2-digit' 
    });
    
    messageDiv.innerHTML = `
        <div class="message-avatar">${avatar}</div>
        <div class="message-content">
            <div class="message-text">${message.replace(/\n/g, '<br>')}</div>
            <div class="message-time">${time}</div>
        </div>
    `;
    
    chatMessages.appendChild(messageDiv);
    
    // 滚动到底部
    chatMessages.scrollTop = chatMessages.scrollHeight;
    
    // 保存到聊天历史
    if (saveToHistory) {
        chatHistory.push({
            message,
            type,
            timestamp: new Date().toISOString()
        });
    }
}

// 导出会话管理函数供HTML调用
window.createNewSession = createNewSession;
window.selectSession = selectSession;
window.deleteSession = deleteSession;
window.deleteCurrentEvent = deleteCurrentEvent;
window.editSessionTitle = editSessionTitle;
window.clearCurrentSession = clearCurrentSession;
window.exportCurrentSession = exportCurrentSession;
window.initializeChatSessions = initializeChatSessions;

// 知识库搜索相关函数
let currentSearchResults = [];

// 打开知识库搜索模态框
function openKnowledgeSearchModal() {
    if (!isLoggedIn || !authToken) {
        showMessage('请先登录后再使用知识库搜索功能', 'warning');
        return;
    }
    
    const modal = document.getElementById('knowledge-search-modal');
    const input = document.getElementById('knowledge-search-input');
    const resultsDiv = document.getElementById('knowledge-search-results');
    const emptyDiv = document.getElementById('knowledge-search-empty');
    const chatBtn = document.getElementById('chat-with-results-btn');
    
    // 重置界面
    input.value = '';
    resultsDiv.style.display = 'none';
    emptyDiv.style.display = 'none';
    chatBtn.style.display = 'none';
    currentSearchResults = [];
    
    modal.style.display = 'flex';
    input.focus();
}

// 关闭知识库搜索模态框
function closeKnowledgeSearchModal() {
    const modal = document.getElementById('knowledge-search-modal');
    modal.style.display = 'none';
}

// 处理搜索框回车键
function handleKnowledgeSearchKeydown(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
        performKnowledgeSearch();
    }
}

// 执行知识库搜索
async function performKnowledgeSearch() {
    const input = document.getElementById('knowledge-search-input');
    const fileType = document.getElementById('knowledge-file-type').value;
    const limit = parseInt(document.getElementById('knowledge-search-limit').value);
    const searchBtn = document.getElementById('knowledge-search-btn');
    const resultsDiv = document.getElementById('knowledge-search-results');
    const emptyDiv = document.getElementById('knowledge-search-empty');
    const chatBtn = document.getElementById('chat-with-results-btn');
    
    const query = input.value.trim();
    if (!query) {
        showMessage('请输入搜索关键词', 'warning');
        return;
    }
    
    // 显示加载状态
    searchBtn.disabled = true;
    searchBtn.textContent = '搜索中...';
    resultsDiv.style.display = 'none';
    emptyDiv.style.display = 'none';
    chatBtn.style.display = 'none';
    
    try {
        const response = await fetch('http://localhost:3000/api/knowledge/search', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({
                query: query,
                fileTypes: fileType === 'all' ? [] : [fileType],
                limit: limit,
                searchMode: 'hybrid'
            })
        });
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.success && data.results && data.results.length > 0) {
            currentSearchResults = data.results;
            displaySearchResults(data.results);
            chatBtn.style.display = 'inline-block';
        } else {
            emptyDiv.style.display = 'block';
            currentSearchResults = [];
        }
        
    } catch (error) {
        console.error('知识库搜索失败:', error);
        showMessage('搜索失败，请稍后重试', 'error');
        emptyDiv.style.display = 'block';
    } finally {
        searchBtn.disabled = false;
        searchBtn.textContent = '搜索';
    }
}

// 显示搜索结果
function displaySearchResults(results) {
    const resultsDiv = document.getElementById('knowledge-search-results');
    const resultsList = document.getElementById('search-results-list');
    const resultsCount = document.getElementById('results-count');
    
    resultsCount.textContent = `找到 ${results.length} 个相关结果`;
    
    resultsList.innerHTML = '';
    
    results.forEach((result, index) => {
        const resultItem = document.createElement('div');
        resultItem.className = 'search-result-item';
        resultItem.onclick = () => selectSearchResult(result);
        
        // 高亮搜索关键词
        const query = document.getElementById('knowledge-search-input').value.trim();
        
        // 适配后端返回的数据结构
        const file = result.file || result;
        const fileName = file.name || file.original_name || file.filename;
        const fileId = file.id || result.file_id;
        const relevanceScore = result.relevanceScore || result.relevance_score || 0;
        const contentSnippet = result.snippets && result.snippets.length > 0 ? result.snippets[0] : (result.content_snippet || '暂无内容片段');
        
        const highlightedSnippet = highlightSearchTerms(contentSnippet, query);
        
        resultItem.innerHTML = `
            <div class="result-header">
                <div class="result-filename">${fileName}</div>
                <div class="result-relevance">${(relevanceScore * 100).toFixed(1)}%</div>
            </div>
            <div class="result-snippet">${highlightedSnippet}</div>
            <div class="result-meta">
                <span>📁 ${file.category || result.category}</span>
                <span>📏 ${formatFileSize(file.size || file.file_size)}</span>
                <span>📅 ${formatDate(file.created_at)}</span>
            </div>
            <div class="result-actions">
                <button class="btn-sm btn-primary" onclick="event.stopPropagation(); viewFileFromSearch(${fileId})">查看文件</button>
                <button class="btn-sm btn-secondary" onclick="event.stopPropagation(); chatWithFile(${fileId}, '${fileName}')">基于此文件对话</button>
            </div>
        `;
        
        resultsList.appendChild(resultItem);
    });
    
    resultsDiv.style.display = 'block';
}

// 高亮搜索关键词
function highlightSearchTerms(text, query) {
    if (!query) return text;
    
    const keywords = query.split(/\s+/).filter(word => word.length > 0);
    let highlightedText = text;
    
    keywords.forEach(keyword => {
        const regex = new RegExp(`(${keyword})`, 'gi');
        highlightedText = highlightedText.replace(regex, '<span class="search-highlight">$1</span>');
    });
    
    return highlightedText;
}

// 选择搜索结果
function selectSearchResult(result) {
    console.log('选择了搜索结果:', result);
    // 可以在这里添加选择结果的逻辑
}

// 从搜索结果查看文件
function viewFileFromSearch(fileId) {
    // 关闭搜索模态框
    closeKnowledgeSearchModal();
    
    // 切换到文件管理页面
    showPage('files');
    
    // 打开文件详情
    setTimeout(() => {
        showFileDetail(fileId);
        document.getElementById('file-detail-modal').style.display = 'block';
    }, 300);
}

// 基于搜索结果中的文件开始对话
async function chatWithFile(fileId, filename) {
    // 关闭搜索模态框
    closeKnowledgeSearchModal();
    
    // 切换到对话页面
    showPage('chat');
    
    // 等待页面切换完成
    await new Promise(resolve => setTimeout(resolve, 300));
    
    try {
        // 创建新会话
        await createNewSession();
        
        // 等待会话创建完成
        await new Promise(resolve => setTimeout(resolve, 200));
        
        // 设置文件上下文并开始对话
        const chatInput = document.getElementById('chat-input');
        if (chatInput) {
            chatInput.value = `请帮我分析文件：${filename}`;
            // 自动聚焦到输入框
            chatInput.focus();
        }
    } catch (error) {
        console.error('创建新会话失败:', error);
        showMessage('创建新会话失败，请手动创建', 'error');
        
        // 即使创建会话失败，也要填充输入框
        setTimeout(() => {
            const chatInput = document.getElementById('chat-input');
            if (chatInput) {
                chatInput.value = `请帮我分析文件：${filename}`;
                chatInput.focus();
            }
        }, 100);
    }
}

// 添加全屏事件监听器
document.addEventListener('fullscreenchange', handleFullscreenChange);
document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
document.addEventListener('msfullscreenchange', handleFullscreenChange);

// 添加ESC键退出全屏
document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && document.fullscreenElement) {
        exitFullscreenPreview();
    }
});

// 处理全屏状态变化
function handleFullscreenChange() {
    const previewContainer = document.getElementById('file-preview-container');
    if (!document.fullscreenElement && previewContainer && previewContainer.classList.contains('preview-fullscreen')) {
        // 用户通过其他方式退出全屏（如按ESC键），同步更新UI状态
        exitFullscreenPreview();
    }
}

// ==================== 知识库管理功能 ====================

// 打开知识库管理模态框
function openKnowledgeManageModal() {
    const modal = document.getElementById('knowledge-manage-modal');
    modal.style.display = 'flex';
    
    // 加载文件列表到分析选择器
    loadFilesForAnalysis();
}

// 关闭知识库管理模态框
function closeKnowledgeManageModal() {
    const modal = document.getElementById('knowledge-manage-modal');
    modal.style.display = 'none';
}

// 切换知识库管理标签页
function switchKnowledgeTab(tabName) {
    // 隐藏所有标签内容
    const tabContents = document.querySelectorAll('.tab-content');
    tabContents.forEach(content => {
        content.classList.remove('active');
    });
    
    // 移除所有标签按钮的激活状态
    const tabButtons = document.querySelectorAll('.tab-btn');
    tabButtons.forEach(btn => {
        btn.classList.remove('active');
    });
    
    // 显示选中的标签内容
    const selectedTab = document.getElementById(tabName + '-tab');
    if (selectedTab) {
        selectedTab.classList.add('active');
    }
    
    // 激活选中的标签按钮
    const selectedBtn = document.querySelector('[onclick="switchKnowledgeTab(\'' + tabName + '\')"');
    if (selectedBtn) {
        selectedBtn.classList.add('active');
    }
}

// 加载文件列表到分析选择器
async function loadFilesForAnalysis() {
    const select = document.getElementById('analyze-file-select');
    
    try {
        const response = await fetch('http://localhost:3000/api/files', {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error('获取文件列表失败');
        }
        
        const data = await response.json();
        
        // 清空现有选项
        select.innerHTML = '<option value="">选择要分析的文件...</option>';
        
        // 添加文件选项
        if (data.success && data.data.files) {
            data.data.files.forEach(file => {
                const option = document.createElement('option');
                option.value = file.id;
                option.textContent = `${file.original_name || file.filename} (${formatFileSize(file.file_size)})`;
                select.appendChild(option);
            });
        }
        
    } catch (error) {
        console.error('加载文件列表失败:', error);
        showMessage('加载文件列表失败', 'error');
    }
}

// 分析选中的文件
async function analyzeSelectedFile() {
    const select = document.getElementById('analyze-file-select');
    const fileId = select.value;
    
    if (!fileId) {
        showMessage('请先选择要分析的文件', 'warning');
        return;
    }
    
    const resultsDiv = document.getElementById('analyze-results');
    const summaryDiv = document.getElementById('document-summary');
    const tagsDiv = document.getElementById('document-tags');
    const statsDiv = document.getElementById('document-stats');
    
    // 显示加载状态
    resultsDiv.style.display = 'block';
    summaryDiv.innerHTML = '<div class="loading-text">正在分析文档内容...</div>';
    tagsDiv.innerHTML = '<div class="loading-text">正在生成智能标签...</div>';
    statsDiv.innerHTML = '<div class="loading-text">正在计算文档统计...</div>';
    
    try {
        const response = await fetch('http://localhost:3000/api/knowledge/analyze', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({ fileId: parseInt(fileId) })
        });
        
        if (!response.ok) {
            throw new Error('文档分析失败');
        }
        
        const data = await response.json();
        
        if (data.success) {
            const analysis = data.analysis || data.data;
            
            // 显示文档摘要
            summaryDiv.innerHTML = analysis.summary || '暂无摘要';
            
            // 显示智能标签
            tagsDiv.innerHTML = '';
            if (analysis.tags && analysis.tags.length > 0) {
                analysis.tags.forEach(tag => {
                    const tagElement = document.createElement('span');
                    tagElement.className = 'tag';
                    tagElement.textContent = tag;
                    tagsDiv.appendChild(tagElement);
                });
            } else {
                tagsDiv.innerHTML = '<span class="text-muted">暂无标签</span>';
            }
            
            // 显示文档统计
            const stats = analysis.stats;
            statsDiv.innerHTML = `
                <div class="stat-item">
                    <span class="stat-value">${stats.wordCount || 0}</span>
                    <span class="stat-label">字数</span>
                </div>
                <div class="stat-item">
                    <span class="stat-value">${stats.charCount || 0}</span>
                    <span class="stat-label">字符数</span>
                </div>
                <div class="stat-item">
                    <span class="stat-value">${stats.paragraphs || stats.paragraphCount || 0}</span>
                    <span class="stat-label">段落数</span>
                </div>
                <div class="stat-item">
                    <span class="stat-value">${stats.keywords || stats.keywordCount || 0}</span>
                    <span class="stat-label">关键词数</span>
                </div>
            `;
            
            showMessage('文档分析完成', 'success');
        } else {
            throw new Error(data.error || '分析失败');
        }
        
    } catch (error) {
        console.error('文档分析失败:', error);
        showMessage('文档分析失败: ' + error.message, 'error');
        
        summaryDiv.innerHTML = '<div class="error-text">分析失败</div>';
        tagsDiv.innerHTML = '<div class="error-text">分析失败</div>';
        statsDiv.innerHTML = '<div class="error-text">分析失败</div>';
    }
}

// 生成知识图谱
async function generateKnowledgeGraph() {
    const categoriesSelect = document.getElementById('graph-categories');
    const minConnections = parseInt(document.getElementById('min-connections').value) || 2;
    const graphContainer = document.getElementById('knowledge-graph-container');
    const graphViz = document.getElementById('knowledge-graph-viz');
    const nodesCount = document.getElementById('graph-nodes-count');
    const edgesCount = document.getElementById('graph-edges-count');
    const avgConnections = document.getElementById('graph-avg-connections');
    
    // 获取选中的文件类别
    const selectedCategories = Array.from(categoriesSelect.selectedOptions).map(option => option.value);
    
    // 显示加载状态
    graphContainer.style.display = 'block';
    graphViz.innerHTML = '<div class="loading-text">正在构建知识图谱...</div>';
    nodesCount.textContent = '0';
    edgesCount.textContent = '0';
    avgConnections.textContent = '0';
    
    try {
        const response = await fetch('http://localhost:3000/api/knowledge/graph', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({
                categories: selectedCategories.length > 0 ? selectedCategories : undefined,
                minConnections: minConnections
            })
        });
        
        if (!response.ok) {
            throw new Error('知识图谱生成失败');
        }
        
        const data = await response.json();
        
        if (data.success) {
            const graph = data.graph || data.data;
            
            // 更新统计信息
            nodesCount.textContent = graph.stats ? graph.stats.totalNodes : graph.nodes.length;
            edgesCount.textContent = graph.stats ? graph.stats.totalEdges : graph.edges.length;
            avgConnections.textContent = graph.stats ? graph.stats.avgConnections.toFixed(1) : '0';
            
            // 显示图谱可视化（简化版本）
            displayKnowledgeGraph(graph);
            
            showMessage('知识图谱生成完成', 'success');
        } else {
            throw new Error(data.error || '生成失败');
        }
        
    } catch (error) {
        console.error('知识图谱生成失败:', error);
        showMessage('知识图谱生成失败: ' + error.message, 'error');
        
        graphViz.innerHTML = '<div class="error-text">图谱生成失败</div>';
    }
}

// 显示知识图谱（简化版本）
function displayKnowledgeGraph(graph) {
    const graphViz = document.getElementById('knowledge-graph-viz');
    
    // 创建简化的图谱显示
    let html = '<div class="graph-simple">';
    
    // 显示文件节点
    html += '<div class="graph-section"><h6>📁 文件节点</h6>';
    graph.nodes.filter(node => node.type === 'file').slice(0, 10).forEach(node => {
        html += `<div class="graph-node file-node">${node.label}</div>`;
    });
    html += '</div>';
    
    // 显示关键词节点
    html += '<div class="graph-section"><h6>🏷️ 关键词节点</h6>';
    graph.nodes.filter(node => node.type === 'keyword').slice(0, 15).forEach(node => {
        html += `<div class="graph-node keyword-node">${node.label}</div>`;
    });
    html += '</div>';
    
    html += '</div>';
    
    // 添加简单的CSS样式
    html += `
        <style>
        .graph-simple { padding: 20px; }
        .graph-section { margin-bottom: 20px; }
        .graph-section h6 { margin-bottom: 10px; color: #4a5568; }
        .graph-node { display: inline-block; margin: 4px; padding: 6px 12px; border-radius: 16px; font-size: 12px; }
        .file-node { background: #e6fffa; color: #234e52; border: 1px solid #b2f5ea; }
        .keyword-node { background: #fef5e7; color: #744210; border: 1px solid #f6e05e; }
        </style>
    `;
    
    graphViz.innerHTML = html;
}

// 开始批量分析
async function startBatchAnalysis() {
    const limit = parseInt(document.getElementById('batch-limit').value) || 50;
    const progressDiv = document.getElementById('batch-progress');
    const resultsDiv = document.getElementById('batch-results');
    const processedSpan = document.getElementById('batch-processed');
    const errorsSpan = document.getElementById('batch-errors');
    const skippedSpan = document.getElementById('batch-skipped');
    const progressFill = document.getElementById('batch-progress-fill');
    const resultsList = document.getElementById('batch-results-list');
    
    // 显示进度区域
    progressDiv.style.display = 'block';
    resultsDiv.style.display = 'none';
    
    // 重置计数器
    let processed = 0;
    let errors = 0;
    let skipped = 0;
    
    processedSpan.textContent = '0';
    errorsSpan.textContent = '0';
    skippedSpan.textContent = '0';
    progressFill.style.width = '0%';
    resultsList.innerHTML = '';
    
    try {
        const response = await fetch('http://localhost:3000/api/knowledge/batch-analyze', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({ limit: limit })
        });
        
        if (!response.ok) {
            throw new Error('批量分析失败');
        }
        
        const data = await response.json();
        
        if (data.success) {
            const results = data.results || data.data?.results || [];
            const summary = data.summary || data.data?.summary || {};
            
            // 更新最终统计
            processed = summary.processed || results.filter(r => r.processed).length;
            errors = summary.errors || 0;
            skipped = summary.skipped || 0;
            
            processedSpan.textContent = processed;
            errorsSpan.textContent = errors;
            skippedSpan.textContent = skipped;
            progressFill.style.width = '100%';
            
            // 显示结果列表
            results.forEach(result => {
                const resultItem = document.createElement('div');
                const status = result.processed ? 'success' : (result.error ? 'error' : 'skipped');
                resultItem.className = `result-item ${status}`;
                
                let statusText = '';
                if (result.processed) {
                    statusText = '成功';
                } else if (result.error) {
                    statusText = '失败';
                } else {
                    statusText = '跳过';
                }
                
                resultItem.innerHTML = `
                    <div class="result-filename">${result.fileName || result.original_name || result.filename}</div>
                    <div class="result-status ${status}">${statusText}</div>
                `;
                
                resultsList.appendChild(resultItem);
            });
            
            resultsDiv.style.display = 'block';
            showMessage(`批量分析完成：成功 ${processed} 个，失败 ${errors} 个，跳过 ${skipped} 个`, 'success');
        } else {
            throw new Error(data.error || '批量分析失败');
        }
        
    } catch (error) {
        console.error('批量分析失败:', error);
        showMessage('批量分析失败: ' + error.message, 'error');
    }
}

// 导出知识库数据
function exportKnowledgeData() {
    if (!filesData || filesData.length === 0) {
        showMessage('没有可导出的知识库数据', 'warning');
        return;
    }
    
    const exportData = filesData.map(file => ({
        文件名: file.original_name,
        文件类型: file.mime_type,
        文件大小: formatFileSize(file.file_size),
        分类: file.category,
        上传时间: new Date(file.created_at).toLocaleString('zh-CN'),
        文件ID: file.id
    }));
    
    const jsonStr = JSON.stringify(exportData, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `知识库导出_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    
    URL.revokeObjectURL(url);
    showMessage('知识库数据导出成功', 'success');
}

// RAG文件范围选择事件监听器
document.addEventListener('DOMContentLoaded', function() {
    // 文件范围选择变化事件
    const fileRangeSelect = document.getElementById('rag-file-range');
    if (fileRangeSelect) {
        fileRangeSelect.addEventListener('change', handleFileRangeChange);
    }
    
    // 文件分类选择变化事件
    const fileCategorySelect = document.getElementById('rag-file-category');
    if (fileCategorySelect) {
        fileCategorySelect.addEventListener('change', function() {
            if (fileRangeSelect.value === 'category') {
                loadFilesForRAG();
            }
        });
    }
    
    // RAG问答表单提交事件
    const ragForm = document.getElementById('rag-question-form');
    if (ragForm) {
        ragForm.addEventListener('submit', function(e) {
            e.preventDefault();
            askRAGQuestion();
        });
    }
    
    // RAG问题输入框回车事件
    const ragQuestionInput = document.getElementById('rag-question-input');
    if (ragQuestionInput) {
        ragQuestionInput.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                askRAGQuestion();
            }
        });
    }
});

// 处理文件范围选择变化
function handleFileRangeChange() {
    const fileRange = document.getElementById('rag-file-range').value;
    const categoryDiv = document.getElementById('rag-category-selection');
    const specificDiv = document.getElementById('rag-specific-selection');
    
    // 隐藏所有条件选择
    categoryDiv.style.display = 'none';
    specificDiv.style.display = 'none';
    
    // 根据选择显示相应的条件
    if (fileRange === 'category') {
        categoryDiv.style.display = 'block';
        loadFilesForRAG();
    } else if (fileRange === 'specific') {
        specificDiv.style.display = 'block';
        loadFilesForRAG();
    }
}

// ==================== 智能日程功能 ====================

// 智能日程相关变量
let currentDate = new Date();
let currentView = 'month';
let scheduleData = [];
let scheduleStats = {
    total: 0,
    today: 0,
    upcoming: 0,
    completed: 0
};

// 初始化智能日程页面
function initializeSchedulePage() {
    console.log('初始化智能日程页面');
    
    // 设置事件监听器
    setupScheduleEventListeners();
    
    // 加载日程数据
    loadScheduleData();
    
    // 渲染当前视图
    renderCurrentView();
    
    // 更新统计信息
    updateScheduleStats();
}

// 设置智能日程事件监听器
function setupScheduleEventListeners() {
    // 视图切换按钮
    document.querySelectorAll('.view-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const view = e.target.dataset.view;
            if (view) {
                switchView(view);
            }
        });
    });
    
    // 日历导航按钮
    const prevBtn = document.getElementById('calendar-prev');
    const nextBtn = document.getElementById('calendar-next');
    const todayBtn = document.getElementById('calendar-today');
    
    if (prevBtn) prevBtn.addEventListener('click', navigatePrevious);
    if (nextBtn) nextBtn.addEventListener('click', navigateNext);
    if (todayBtn) todayBtn.addEventListener('click', navigateToday);
    
    // 创建日程按钮
    const createBtn = document.getElementById('create-schedule-btn');
    if (createBtn) {
        createBtn.addEventListener('click', showCreateEventModal);
    }
    
    // AI助手按钮
    const aiBtn = document.getElementById('ai-assistant-btn');
    if (aiBtn) {
        aiBtn.addEventListener('click', showAIScheduleModal);
    }
    
    // 搜索输入框
    const searchInput = document.getElementById('schedule-search');
    if (searchInput) {
        searchInput.addEventListener('input', handleScheduleSearch);
    }
    
    // 筛选下拉框
    const categoryFilter = document.getElementById('schedule-category-filter');
    const priorityFilter = document.getElementById('schedule-priority-filter');
    
    if (categoryFilter) {
        categoryFilter.addEventListener('change', handleScheduleFilter);
    }
    if (priorityFilter) {
        priorityFilter.addEventListener('change', handleScheduleFilter);
    }
    
    // 模态框事件监听器
    setupModalEventListeners();
}

// 设置模态框事件监听器
function setupModalEventListeners() {
    // 创建日程模态框
    const createModal = document.getElementById('create-event-modal');
    const createForm = document.getElementById('create-event-form');
    const createCloseBtn = createModal?.querySelector('.close-btn');
    
    if (createForm) {
        createForm.addEventListener('submit', handleCreateEvent);
    }
    if (createCloseBtn) {
        createCloseBtn.addEventListener('click', () => hideModal('create-event-modal'));
    }
    
    // AI日程助手模态框
    const aiModal = document.getElementById('ai-schedule-modal');
    const aiCloseBtn = aiModal?.querySelector('.close-btn');
    
    if (aiCloseBtn) {
        aiCloseBtn.addEventListener('click', () => hideModal('ai-schedule-modal'));
    }
    
    // AI标签页切换
    document.querySelectorAll('.ai-schedule-tabs .tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const tab = e.target.dataset.tab;
            if (tab) {
                switchAITab(tab);
            }
        });
    });
    
    // AI功能按钮
    const aiParseBtn = document.getElementById('ai-parse-btn');
    const aiAnalyzeBtn = document.getElementById('ai-analyze-btn');
    const aiSuggestBtn = document.getElementById('ai-suggest-btn');
    
    if (aiParseBtn) aiParseBtn.addEventListener('click', parseScheduleWithAI);
    if (aiAnalyzeBtn) aiAnalyzeBtn.addEventListener('click', handleAIAnalyze);
    if (aiSuggestBtn) aiSuggestBtn.addEventListener('click', handleAISuggest);
    
    // AI示例点击
    document.querySelectorAll('.example-item').forEach(item => {
        item.addEventListener('click', (e) => {
            const text = e.target.textContent;
            const textarea = document.getElementById('ai-schedule-input');
            if (textarea) {
                textarea.value = text;
            }
        });
    });
    
    // 日程详情模态框
    const detailModal = document.getElementById('event-detail-modal');
    const detailCloseBtn = detailModal?.querySelector('.close-btn');
    const editBtn = document.getElementById('edit-event-btn');
    const deleteBtn = document.getElementById('delete-event-btn');
    
    if (detailCloseBtn) {
        detailCloseBtn.addEventListener('click', () => hideModal('event-detail-modal'));
    }
    if (editBtn) editBtn.addEventListener('click', handleEditEvent);
    if (deleteBtn) deleteBtn.addEventListener('click', handleDeleteEvent);
    
    // 点击模态框外部关闭
    document.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal')) {
            hideModal(e.target.id);
        }
    });
}

// 切换视图
function switchView(view) {
    currentView = view;
    
    // 更新按钮状态
    document.querySelectorAll('.view-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    document.querySelector(`[data-view="${view}"]`).classList.add('active');
    
    // 渲染对应视图
    renderCurrentView();
}

// 渲染当前视图
function renderCurrentView() {
    const calendarView = document.getElementById('calendar-view');
    const agendaView = document.getElementById('agenda-view');
    
    if (currentView === 'agenda') {
        calendarView.style.display = 'none';
        agendaView.style.display = 'block';
        renderAgendaView();
    } else {
        agendaView.style.display = 'none';
        calendarView.style.display = 'block';
        renderCalendarView();
    }
    
    updateCalendarHeader();
}

// 更新日历头部
function updateCalendarHeader() {
    const monthYearElement = document.getElementById('calendar-title');
    if (monthYearElement) {
        let titleText = '';
        
        switch (currentView) {
            case 'month':
                titleText = currentDate.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long' });
                break;
            case 'week':
                const startOfWeek = new Date(currentDate);
                startOfWeek.setDate(currentDate.getDate() - currentDate.getDay());
                const endOfWeek = new Date(startOfWeek);
                endOfWeek.setDate(startOfWeek.getDate() + 6);
                
                if (startOfWeek.getMonth() === endOfWeek.getMonth()) {
                    titleText = `${startOfWeek.getDate()}-${endOfWeek.getDate()}日 ${startOfWeek.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long' })}`;
                } else {
                    titleText = `${startOfWeek.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })} - ${endOfWeek.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })} ${currentDate.getFullYear()}年`;
                }
                break;
            case 'day':
                titleText = currentDate.toLocaleDateString('zh-CN', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                    weekday: 'long'
                });
                break;
            default:
                titleText = currentDate.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long' });
        }
        
        monthYearElement.textContent = titleText;
    }
}

// 渲染日历视图
function renderCalendarView() {
    switch (currentView) {
        case 'month':
            renderMonthView();
            break;
        case 'week':
            renderWeekView();
            break;
        case 'day':
            renderDayView();
            break;
        default:
            renderMonthView();
    }
}

// 渲染月视图
function renderMonthView() {
    const calendarGrid = document.getElementById('calendar-grid');
    if (!calendarGrid) return;
    
    // 清空现有内容
    calendarGrid.innerHTML = '';
    calendarGrid.className = 'calendar-grid month-view';
    
    // 添加星期头部
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    weekdays.forEach(day => {
        const dayHeader = document.createElement('div');
        dayHeader.className = 'calendar-day-header';
        dayHeader.textContent = day;
        calendarGrid.appendChild(dayHeader);
    });
    
    // 获取当月第一天和最后一天
    const firstDay = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    const lastDay = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
    
    // 获取第一天是星期几
    const startDay = firstDay.getDay();
    
    // 添加上个月的日期
    for (let i = startDay - 1; i >= 0; i--) {
        const prevDate = new Date(firstDay);
        prevDate.setDate(prevDate.getDate() - i - 1);
        createCalendarDay(prevDate, true);
    }
    
    // 添加当月的日期
    for (let day = 1; day <= lastDay.getDate(); day++) {
        const date = new Date(currentDate.getFullYear(), currentDate.getMonth(), day);
        createCalendarDay(date, false);
    }
    
    // 添加下个月的日期（填满6行）
    const totalCells = calendarGrid.children.length - 7; // 减去星期头部
    const remainingCells = 42 - totalCells; // 6行 * 7列 = 42
    
    for (let day = 1; day <= remainingCells; day++) {
        const nextDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, day);
        createCalendarDay(nextDate, true);
    }
}

// 渲染周视图
function renderWeekView() {
    const calendarGrid = document.getElementById('calendar-grid');
    if (!calendarGrid) return;
    
    calendarGrid.innerHTML = '';
    calendarGrid.className = 'calendar-grid week-view';
    
    // 获取当前周的开始日期（周日）
    const startOfWeek = new Date(currentDate);
    startOfWeek.setDate(currentDate.getDate() - currentDate.getDay());
    
    // 添加星期头部
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    weekdays.forEach(day => {
        const dayHeader = document.createElement('div');
        dayHeader.className = 'calendar-day-header';
        dayHeader.textContent = day;
        calendarGrid.appendChild(dayHeader);
    });
    
    // 添加一周的日期
    for (let i = 0; i < 7; i++) {
        const date = new Date(startOfWeek);
        date.setDate(startOfWeek.getDate() + i);
        createWeekDay(date);
    }
}

// 渲染日视图
function renderDayView() {
    const calendarGrid = document.getElementById('calendar-grid');
    if (!calendarGrid) return;
    
    calendarGrid.innerHTML = '';
    calendarGrid.className = 'calendar-grid day-view';
    
    // 创建日视图容器
    const dayContainer = document.createElement('div');
    dayContainer.className = 'day-view-container';
    
    // 日期头部
    const dayHeader = document.createElement('div');
    dayHeader.className = 'day-view-header';
    dayHeader.textContent = currentDate.toLocaleDateString('zh-CN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        weekday: 'long'
    });
    dayContainer.appendChild(dayHeader);
    
    // 时间轴
    const timeAxis = document.createElement('div');
    timeAxis.className = 'time-axis';
    
    // 创建24小时时间轴
    for (let hour = 0; hour < 24; hour++) {
        const timeSlot = document.createElement('div');
        timeSlot.className = 'time-slot';
        
        const timeLabel = document.createElement('div');
        timeLabel.className = 'time-label';
        timeLabel.textContent = `${hour.toString().padStart(2, '0')}:00`;
        
        const eventArea = document.createElement('div');
        eventArea.className = 'event-area';
        
        // 获取该小时的事件
        const hourEvents = getDayEvents(currentDate).filter(event => {
            const eventHour = new Date(event.start_time).getHours();
            return eventHour === hour;
        });
        
        hourEvents.forEach(event => {
            const eventElement = document.createElement('div');
            eventElement.className = `day-event ${event.category} ${event.priority}`;
            eventElement.textContent = event.title;
            eventElement.addEventListener('click', () => showEventDetail(event));
            eventArea.appendChild(eventElement);
        });
        
        // 点击时间段创建事件
        eventArea.addEventListener('click', (e) => {
            // 如果点击的是事件，不触发创建新事件
            if (e.target.classList.contains('day-event')) {
                return;
            }
            
            // 创建正确的日期，避免时区问题
            const eventDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate(), hour, 0, 0, 0);
            showCreateEventModalWithTime(eventDate);
        });
        
        timeSlot.appendChild(timeLabel);
        timeSlot.appendChild(eventArea);
        timeAxis.appendChild(timeSlot);
    }
    
    dayContainer.appendChild(timeAxis);
    calendarGrid.appendChild(dayContainer);
}

// 创建周视图日期单元格
function createWeekDay(date) {
    const calendarGrid = document.getElementById('calendar-grid');
    const dayElement = document.createElement('div');
    dayElement.className = 'calendar-day week-day';
    
    // 检查是否是今天
    const today = new Date();
    if (date.toDateString() === today.toDateString()) {
        dayElement.classList.add('today');
    }
    
    // 添加日期信息
    const dayInfo = document.createElement('div');
    dayInfo.className = 'day-info';
    
    const dayNumber = document.createElement('div');
    dayNumber.className = 'day-number';
    dayNumber.textContent = date.getDate();
    
    const dayName = document.createElement('div');
    dayName.className = 'day-name';
    dayName.textContent = date.toLocaleDateString('zh-CN', { weekday: 'short' });
    
    dayInfo.appendChild(dayName);
    dayInfo.appendChild(dayNumber);
    dayElement.appendChild(dayInfo);
    
    // 添加事件容器
    const eventsContainer = document.createElement('div');
    eventsContainer.className = 'day-events';
    
    // 获取当天的事件
    const dayEvents = getDayEvents(date);
    dayEvents.forEach(event => {
        const eventElement = document.createElement('div');
        eventElement.className = `event-item ${event.category} ${event.priority}`;
        eventElement.textContent = event.title;
        eventElement.addEventListener('click', (e) => {
            e.stopPropagation();
            showEventDetail(event);
        });
        eventsContainer.appendChild(eventElement);
    });
    
    dayElement.appendChild(eventsContainer);
    
    // 点击日期创建事件
    dayElement.addEventListener('click', () => {
        showCreateEventModal(date);
    });
    
    calendarGrid.appendChild(dayElement);
}

// 创建日历日期单元格
function createCalendarDay(date, isOtherMonth) {
    const calendarGrid = document.getElementById('calendar-grid');
    const dayElement = document.createElement('div');
    dayElement.className = 'calendar-day';
    
    if (isOtherMonth) {
        dayElement.classList.add('other-month');
    }
    
    // 检查是否是今天
    const today = new Date();
    if (date.toDateString() === today.toDateString()) {
        dayElement.classList.add('today');
    }
    
    // 添加日期数字
    const dayNumber = document.createElement('div');
    dayNumber.className = 'day-number';
    dayNumber.textContent = date.getDate();
    dayElement.appendChild(dayNumber);
    
    // 添加事件容器
    const eventsContainer = document.createElement('div');
    eventsContainer.className = 'day-events';
    
    // 获取当天的事件
    const dayEvents = getDayEvents(date);
    dayEvents.forEach(event => {
        const eventElement = document.createElement('div');
        eventElement.className = `event-item ${event.category} ${event.priority}`;
        eventElement.textContent = event.title;
        eventElement.addEventListener('click', (e) => {
            e.stopPropagation();
            showEventDetail(event);
        });
        eventsContainer.appendChild(eventElement);
    });
    
    dayElement.appendChild(eventsContainer);
    
    // 点击日期创建事件
    dayElement.addEventListener('click', () => {
        showCreateEventModal(date);
    });
    
    calendarGrid.appendChild(dayElement);
}

// 渲染议程视图
function renderAgendaView() {
    const agendaList = document.getElementById('agenda-list');
    if (!agendaList) return;
    
    agendaList.innerHTML = '';
    
    // 获取未来7天的日程
    const today = new Date();
    const endDate = new Date(today);
    endDate.setDate(endDate.getDate() + 7);
    
    const agendaEvents = getEventsInRange(today, endDate);
    
    if (agendaEvents.length === 0) {
        showScheduleEmpty();
        return;
    }
    
    // 按日期分组
    const eventsByDate = {};
    agendaEvents.forEach(event => {
        const dateKey = event.start_time.split('T')[0];
        if (!eventsByDate[dateKey]) {
            eventsByDate[dateKey] = [];
        }
        eventsByDate[dateKey].push(event);
    });
    
    // 渲染每一天
    Object.keys(eventsByDate).sort().forEach(dateKey => {
        const date = new Date(dateKey);
        const dayContainer = document.createElement('div');
        dayContainer.className = 'agenda-day';
        
        // 日期头部
        const dayHeader = document.createElement('div');
        dayHeader.className = 'agenda-day-header';
        dayHeader.textContent = formatDateForAgenda(date);
        dayContainer.appendChild(dayHeader);
        
        // 事件列表
        const eventsContainer = document.createElement('div');
        eventsContainer.className = 'agenda-events';
        
        eventsByDate[dateKey].forEach(event => {
            const eventElement = createAgendaEvent(event);
            eventsContainer.appendChild(eventElement);
        });
        
        dayContainer.appendChild(eventsContainer);
        agendaList.appendChild(dayContainer);
    });
}

// 创建议程事件元素
function createAgendaEvent(event) {
    const eventElement = document.createElement('div');
    eventElement.className = 'agenda-event';
    
    // 时间
    const timeElement = document.createElement('div');
    timeElement.className = 'event-time';
    timeElement.textContent = formatEventTime(event);
    
    // 内容
    const contentElement = document.createElement('div');
    contentElement.className = 'event-content';
    
    const titleElement = document.createElement('div');
    titleElement.className = 'event-title';
    titleElement.textContent = event.title;
    
    const detailsElement = document.createElement('div');
    detailsElement.className = 'event-details';
    
    // 分类标签
    const categoryElement = document.createElement('span');
    categoryElement.className = `event-category ${event.category}`;
    categoryElement.textContent = getCategoryName(event.category);
    
    // 优先级标签
    if (event.priority && event.priority !== 'normal') {
        const priorityElement = document.createElement('span');
        priorityElement.className = `event-priority ${event.priority}`;
        priorityElement.textContent = getPriorityName(event.priority);
        detailsElement.appendChild(priorityElement);
    }
    
    // 地点
    if (event.location) {
        const locationElement = document.createElement('span');
        locationElement.textContent = `📍 ${event.location}`;
        detailsElement.appendChild(locationElement);
    }
    
    detailsElement.appendChild(categoryElement);
    contentElement.appendChild(titleElement);
    contentElement.appendChild(detailsElement);
    
    eventElement.appendChild(timeElement);
    eventElement.appendChild(contentElement);
    
    // 点击显示详情
    eventElement.addEventListener('click', () => {
        showEventDetail(event);
    });
    
    return eventElement;
}

// 导航到上一个月/周/日
function navigatePrevious() {
    switch (currentView) {
        case 'month':
            currentDate.setMonth(currentDate.getMonth() - 1);
            break;
        case 'week':
            currentDate.setDate(currentDate.getDate() - 7);
            break;
        case 'day':
            currentDate.setDate(currentDate.getDate() - 1);
            break;
    }
    renderCurrentView();
}

// 导航到下一个月/周/日
function navigateNext() {
    switch (currentView) {
        case 'month':
            currentDate.setMonth(currentDate.getMonth() + 1);
            break;
        case 'week':
            currentDate.setDate(currentDate.getDate() + 7);
            break;
        case 'day':
            currentDate.setDate(currentDate.getDate() + 1);
            break;
    }
    renderCurrentView();
}

// 导航到今天
function navigateToday() {
    currentDate = new Date();
    renderCurrentView();
}

// 显示创建事件模态框
function showCreateEventModal(selectedDate = null) {
    const modal = document.getElementById('create-event-modal');
    const form = document.getElementById('create-event-form');
    
    if (form) {
        form.reset();
        
        // 如果有选中日期，设置默认日期
        if (selectedDate) {
            const startDateInput = document.getElementById('event-start-date');
            const endDateInput = document.getElementById('event-end-date');
            
            if (startDateInput) {
                startDateInput.value = formatDateForInput(selectedDate);
            }
            if (endDateInput) {
                endDateInput.value = formatDateForInput(selectedDate);
            }
        }
    }
    
    showModal('create-event-modal');
}

// 显示创建事件模态框（带时间）
function showCreateEventModalWithTime(selectedDateTime) {
    const modal = document.getElementById('create-event-modal');
    const form = document.getElementById('create-event-form');
    
    if (form) {
        form.reset();
        
        // 设置日期和时间
        const startDateInput = document.getElementById('event-start-date');
        const endDateInput = document.getElementById('event-end-date');
        const startTimeInput = document.getElementById('event-start-time');
        const endTimeInput = document.getElementById('event-end-time');
        
        if (startDateInput) {
            startDateInput.value = formatDateForInput(selectedDateTime);
        }
        if (endDateInput) {
            endDateInput.value = formatDateForInput(selectedDateTime);
        }
        
        // 设置开始时间
        if (startTimeInput) {
            const hours = selectedDateTime.getHours().toString().padStart(2, '0');
            startTimeInput.value = `${hours}:00`;
        }
        
        // 设置结束时间（默认1小时后）
        if (endTimeInput) {
            const endHour = (selectedDateTime.getHours() + 1) % 24;
            const endHours = endHour.toString().padStart(2, '0');
            endTimeInput.value = `${endHours}:00`;
        }
    }
    
    showModal('create-event-modal');
}

// 显示AI日程助手模态框
function showAIScheduleModal() {
    showModal('ai-schedule-modal');
    switchAITab('create');
}

// 切换AI标签页
function switchAITab(tab) {
    // 更新标签按钮状态
    document.querySelectorAll('.ai-schedule-tabs .tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // 找到对应的标签按钮并激活
    const tabBtns = document.querySelectorAll('.ai-schedule-tabs .tab-btn');
    tabBtns.forEach((btn, index) => {
        if ((tab === 'create' && index === 0) || 
            (tab === 'analyze' && index === 1) || 
            (tab === 'suggest' && index === 2)) {
            btn.classList.add('active');
        }
    });
    
    // 隐藏所有标签页内容
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });
    
    // 显示对应的标签页内容
    const targetTab = document.getElementById(`ai-${tab}-tab`);
    if (targetTab) {
        targetTab.classList.add('active');
    }
}

// 上一个周期
function previousPeriod() {
    if (currentView === 'month') {
        currentDate.setMonth(currentDate.getMonth() - 1);
    } else if (currentView === 'week') {
        currentDate.setDate(currentDate.getDate() - 7);
    } else if (currentView === 'day') {
        currentDate.setDate(currentDate.getDate() - 1);
    }
    renderCurrentView();
}

// 下一个周期
function nextPeriod() {
    if (currentView === 'month') {
        currentDate.setMonth(currentDate.getMonth() + 1);
    } else if (currentView === 'week') {
        currentDate.setDate(currentDate.getDate() + 7);
    } else if (currentView === 'day') {
        currentDate.setDate(currentDate.getDate() + 1);
    }
    renderCurrentView();
}

// 处理创建事件
function handleCreateEvent(e) {
    e.preventDefault();
    
    const formData = new FormData(e.target);
    const startDate = formData.get('startDate') || formData.get('start-date');
    const startTime = formData.get('startTime') || formData.get('start-time') || '09:00';
    const endDate = formData.get('endDate') || formData.get('end-date') || startDate;
    const endTime = formData.get('endTime') || formData.get('end-time') || '10:00';
    
    const eventData = {
        id: Date.now().toString(), // 生成唯一ID
        title: formData.get('title'),
        description: formData.get('description'),
        start_time: `${startDate}T${startTime}`,
        end_time: `${endDate}T${endTime}`,
        category: formData.get('category'),
        priority: formData.get('priority'),
        location: formData.get('location'),
        reminder_time: formData.get('reminderMinutes') || formData.get('reminder'),
        is_all_day: formData.get('allDay') === 'on' || formData.get('all-day') === 'on',
        status: 'pending',
        created_at: new Date().toISOString()
    };
    
    try {
        // 添加到本地数据
        scheduleData.push(eventData);
        
        // 保存到本地存储
        localStorage.setItem('scheduleData', JSON.stringify(scheduleData));
        
        showMessage('日程创建成功', 'success');
        
        // 增加日程数量统计
        if (window.dashboardStats) {
            window.dashboardStats.updateScheduleCount();
        }
        
        hideModal('create-event-modal');
        
        // 重新加载数据和视图
        loadScheduleData();
        renderCurrentView();
        
        // 清空表单
        e.target.reset();
        
    } catch (error) {
        console.error('创建日程失败:', error);
        showMessage('创建日程失败: ' + error.message, 'error');
    }
}

// 处理AI智能创建
function handleAICreate() {
    const input = document.getElementById('ai-schedule-input');
    const resultDiv = document.getElementById('ai-parsed-result');
    const createBtn = document.getElementById('ai-parse-btn');
    
    if (!input || !input.value.trim()) {
        showMessage('请输入日程描述', 'warning');
        return;
    }
    
    const originalText = createBtn.textContent;
    createBtn.textContent = '解析中...';
    createBtn.disabled = true;
    
    try {
        // 简单的本地AI解析逻辑
        const parsedData = parseNaturalLanguage(input.value.trim());
        
        // 显示解析结果
        displayParsedResult(parsedData);
        resultDiv.style.display = 'block';
        
        // 存储解析结果供确认创建使用
        window.currentParsedData = parsedData;
        
        showMessage('AI解析成功，请确认信息后创建日程', 'success');
        
    } catch (error) {
        console.error('AI创建失败:', error);
        showMessage('AI创建失败: ' + error.message, 'error');
    } finally {
        createBtn.textContent = originalText;
        createBtn.disabled = false;
    }
}

// 简单的自然语言解析函数
function parseNaturalLanguage(text) {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const dayAfterTomorrow = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
    
    // 默认值 - 使用当前时间作为基础
    let parsedData = {
        title: '新日程',
        description: text,
        start_time: formatDateForInput(now) + 'T09:00',
        end_time: formatDateForInput(now) + 'T10:00',
        category: 'work',
        priority: 'medium',
        location: '',
        is_all_day: false
    };
    
    // 提取标题 - 更智能的标题识别
    let extractedTitle = extractTitle(text);
    if (extractedTitle) {
        parsedData.title = extractedTitle;
    }
    
    // 增强的关键词匹配和分类
    const categoryKeywords = {
        'meeting': ['会议', '开会', '讨论', '沟通', '汇报', '例会', '晨会', '周会', '月会', '年会', '座谈', '研讨'],
        'study': ['学习', '培训', '课程', '讲座', '研修', '进修', '考试', '复习', '预习', '作业', '论文', '研究'],
        'personal': ['运动', '健身', '锻炼', '跑步', '游泳', '瑜伽', '购物', '娱乐', '休息', '放松', '约会', '聚餐'],
        'work': ['工作', '项目', '任务', '开发', '设计', '测试', '部署', '维护', '优化', '调试', '编程', '代码'],
        'health': ['体检', '看病', '医院', '诊所', '治疗', '复查', '手术', '康复', '理疗', '按摩'],
        'travel': ['出差', '旅行', '出游', '度假', '机票', '酒店', '景点', '旅游', '探亲', '访友']
    };
    
    for (const [category, keywords] of Object.entries(categoryKeywords)) {
        if (keywords.some(keyword => text.includes(keyword))) {
            parsedData.category = category;
            break;
        }
    }
    
    // 增强的时间解析
    parsedData = parseDateTime(text, parsedData, now, tomorrow, dayAfterTomorrow);
    
    // 地点解析
    const location = extractLocation(text);
    if (location) {
        parsedData.location = location;
    }
    
    // 优先级解析 - 更全面的关键词
    const priorityKeywords = {
        'high': ['重要', '紧急', '急', '优先', '关键', '核心', '必须', '立即', '马上', '尽快'],
        'low': ['不急', '有空', '可选', '备选', '次要', '一般般', '随便', '看情况']
    };
    
    for (const [priority, keywords] of Object.entries(priorityKeywords)) {
        if (keywords.some(keyword => text.includes(keyword))) {
            parsedData.priority = priority;
            break;
        }
    }
    
    // 全天事件检测
    const allDayKeywords = ['全天', '整天', '一天', '一整天', '全日', '整日'];
    if (allDayKeywords.some(keyword => text.includes(keyword))) {
        parsedData.is_all_day = true;
        parsedData.start_time = parsedData.start_time.split('T')[0] + 'T00:00';
        parsedData.end_time = parsedData.end_time.split('T')[0] + 'T23:59';
    }
    
    return parsedData;
}

// 提取标题的辅助函数
function extractTitle(text) {
    // 移除常见的时间和地点描述，提取核心内容作为标题
    let title = text;
    
    // 移除时间相关词汇
    const timeWords = ['明天', '后天', '今天', '上午', '下午', '晚上', '早上', '中午', '傍晚', '点', '时', '分'];
    timeWords.forEach(word => {
        title = title.replace(new RegExp(word, 'g'), '');
    });
    
    // 移除地点标识词
    const locationWords = ['在', '去', '到', '从', '地点', '位置'];
    locationWords.forEach(word => {
        title = title.replace(new RegExp(word, 'g'), '');
    });
    
    // 移除优先级词汇
    const priorityWords = ['重要', '紧急', '急', '优先', '不急', '有空'];
    priorityWords.forEach(word => {
        title = title.replace(new RegExp(word, 'g'), '');
    });
    
    // 清理空格和标点
    title = title.replace(/[，。！？；：、\s]+/g, ' ').trim();
    
    // 如果标题太短或为空，返回null使用默认逻辑
    if (title.length < 2) {
        return null;
    }
    
    // 限制标题长度
    return title.length > 20 ? title.substring(0, 20) + '...' : title;
}

// 增强的日期时间解析函数
function parseDateTime(text, parsedData, now, tomorrow, dayAfterTomorrow) {
    let targetDate = now;
    
    // 日期解析
    if (text.includes('明天')) {
        targetDate = tomorrow;
    } else if (text.includes('后天')) {
        targetDate = dayAfterTomorrow;
    } else if (text.includes('今天')) {
        targetDate = now;
    }
    
    // 星期解析
    const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];
    const weekdayMap = {
        '周一': 1, '星期一': 1, '周二': 2, '星期二': 2, '周三': 3, '星期三': 3,
        '周四': 4, '星期四': 4, '周五': 5, '星期五': 5, '周六': 6, '星期六': 6,
        '周日': 0, '星期日': 0
    };
    
    for (const weekday of weekdays) {
        if (text.includes(weekday)) {
            const targetWeekday = weekdayMap[weekday];
            const currentWeekday = now.getDay();
            let daysToAdd = targetWeekday - currentWeekday;
            if (daysToAdd <= 0) daysToAdd += 7; // 下周
            targetDate = new Date(now.getTime() + daysToAdd * 24 * 60 * 60 * 1000);
            break;
        }
    }
    
    // 具体时间解析
    const timeRegex = /(\d{1,2})[：:点](\d{0,2})/g;
    const timeMatches = [...text.matchAll(timeRegex)];
    
    let startHour = 9, startMinute = 0, endHour = 10, endMinute = 0;
    
    if (timeMatches.length > 0) {
        const firstTime = timeMatches[0];
        startHour = parseInt(firstTime[1]);
        startMinute = firstTime[2] ? parseInt(firstTime[2]) : 0;
        
        if (timeMatches.length > 1) {
            const secondTime = timeMatches[1];
            endHour = parseInt(secondTime[1]);
            endMinute = secondTime[2] ? parseInt(secondTime[2]) : 0;
        } else {
            // 如果只有一个时间，默认持续1小时
            endHour = startHour + 1;
            endMinute = startMinute;
        }
    } else {
        // 时段解析
        if (text.includes('早上') || text.includes('早晨')) {
            startHour = 8; endHour = 9;
        } else if (text.includes('上午')) {
            startHour = 9; endHour = 11;
        } else if (text.includes('中午')) {
            startHour = 12; endHour = 13;
        } else if (text.includes('下午')) {
            startHour = 14; endHour = 16;
        } else if (text.includes('傍晚')) {
            startHour = 17; endHour = 18;
        } else if (text.includes('晚上')) {
            startHour = 19; endHour = 21;
        }
    }
    
    // 格式化时间
    const formatTime = (hour, minute) => {
        return `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
    };
    
    parsedData.start_time = formatDateForInput(targetDate) + 'T' + formatTime(startHour, startMinute);
    parsedData.end_time = formatDateForInput(targetDate) + 'T' + formatTime(endHour, endMinute);
    
    return parsedData;
}

// 地点提取函数
function extractLocation(text) {
    // 地点关键词模式
    const locationPatterns = [
        /在(.{1,10}?)(?:[，。！？；：、\s]|$)/,
        /去(.{1,10}?)(?:[，。！？；：、\s]|$)/,
        /到(.{1,10}?)(?:[，。！？；：、\s]|$)/,
        /地点[：:](.{1,10}?)(?:[，。！？；：、\s]|$)/
    ];
    
    for (const pattern of locationPatterns) {
        const match = text.match(pattern);
        if (match && match[1]) {
            const location = match[1].trim();
            // 过滤掉一些非地点词汇
            const nonLocationWords = ['会议', '学习', '工作', '运动', '看', '做', '吃', '买'];
            if (!nonLocationWords.some(word => location.includes(word))) {
                return location;
            }
        }
    }
    
    return '';
}
 
 // 打开创建日程模态框
function openCreateEventModal() {
    showModal('create-event-modal');
}

// 关闭创建日程模态框
function closeCreateEventModal() {
    hideModal('create-event-modal');
    resetCreateEventModal();
}

// 打开AI日程助手模态框
function openAIScheduleModal() {
    showModal('ai-schedule-modal');
}

// 打开导入日历模态框
function openImportCalendarModal() {
    // 创建导入日历模态框
    const modalHtml = `
        <div id="import-calendar-modal" class="modal" style="display: block;">
            <div class="modal-content">
                <div class="modal-header">
                    <h3>📥 导入日历</h3>
                    <button class="modal-close" onclick="closeImportCalendarModal()">&times;</button>
                </div>
                <div class="modal-body">
                    <div class="import-options">
                        <div class="import-option">
                            <h4>📄 导入 ICS 文件</h4>
                            <p>支持从其他日历应用导出的 .ics 文件</p>
                            <input type="file" id="ics-file-input" accept=".ics" onchange="handleICSImport(event)">
                            <button class="btn-secondary" onclick="document.getElementById('ics-file-input').click()">选择文件</button>
                        </div>
                        
                        <div class="import-option">
                            <h4>📊 导入 CSV 文件</h4>
                            <p>支持 Excel 或其他表格软件导出的 CSV 格式</p>
                            <input type="file" id="csv-file-input" accept=".csv" onchange="handleCSVImport(event)">
                            <button class="btn-secondary" onclick="document.getElementById('csv-file-input').click()">选择文件</button>
                        </div>
                        
                        <div class="import-option">
                            <h4>🔗 同步外部日历</h4>
                            <p>从 Google Calendar、Outlook 等同步</p>
                            <button class="btn-info" onclick="syncExternalCalendar()">配置同步</button>
                        </div>
                    </div>
                    
                    <div class="import-preview" id="import-preview" style="display: none;">
                        <h4>📋 导入预览</h4>
                        <div id="import-preview-content"></div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn-secondary" onclick="closeImportCalendarModal()">取消</button>
                    <button class="btn-primary" id="confirm-import-btn" onclick="confirmImport()" style="display: none;">确认导入</button>
                </div>
            </div>
        </div>
    `;
    
    // 添加到页面
    document.body.insertAdjacentHTML('beforeend', modalHtml);
}

// 关闭导入日历模态框
function closeImportCalendarModal() {
    const modal = document.getElementById('import-calendar-modal');
    if (modal) {
        modal.remove();
    }
}

// 处理 ICS 文件导入
function handleICSImport(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const icsContent = e.target.result;
            const events = parseICSContent(icsContent);
            showImportPreview(events, 'ICS');
        } catch (error) {
            console.error('ICS 解析失败:', error);
            showMessage('ICS 文件格式错误，请检查文件', 'error');
        }
    };
    reader.readAsText(file);
}

// 处理 CSV 文件导入
function handleCSVImport(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const csvContent = e.target.result;
            const events = parseCSVContent(csvContent);
            showImportPreview(events, 'CSV');
        } catch (error) {
            console.error('CSV 解析失败:', error);
            showMessage('CSV 文件格式错误，请检查文件', 'error');
        }
    };
    reader.readAsText(file);
}

// 解析 ICS 内容
function parseICSContent(icsContent) {
    const events = [];
    const lines = icsContent.split('\n');
    let currentEvent = null;
    
    for (let line of lines) {
        line = line.trim();
        
        if (line === 'BEGIN:VEVENT') {
            currentEvent = {};
        } else if (line === 'END:VEVENT' && currentEvent) {
            if (currentEvent.summary && currentEvent.dtstart) {
                events.push({
                    id: Date.now() + Math.random(),
                    title: currentEvent.summary,
                    description: currentEvent.description || '',
                    start_time: formatICSDateTime(currentEvent.dtstart),
                    end_time: formatICSDateTime(currentEvent.dtend || currentEvent.dtstart),
                    location: currentEvent.location || '',
                    category: 'imported',
                    priority: 'medium',
                    status: 'pending'
                });
            }
            currentEvent = null;
        } else if (currentEvent) {
            const [key, value] = line.split(':');
            if (key && value) {
                switch (key) {
                    case 'SUMMARY':
                        currentEvent.summary = value;
                        break;
                    case 'DESCRIPTION':
                        currentEvent.description = value;
                        break;
                    case 'DTSTART':
                        currentEvent.dtstart = value;
                        break;
                    case 'DTEND':
                        currentEvent.dtend = value;
                        break;
                    case 'LOCATION':
                        currentEvent.location = value;
                        break;
                }
            }
        }
    }
    
    return events;
}

// 解析 CSV 内容
function parseCSVContent(csvContent) {
    const events = [];
    const lines = csvContent.split('\n');
    const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
    
    for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',');
        if (values.length < headers.length) continue;
        
        const event = {
            id: Date.now() + Math.random(),
            category: 'imported',
            priority: 'medium',
            status: 'pending'
        };
        
        headers.forEach((header, index) => {
            const value = values[index]?.trim();
            switch (header) {
                case 'title':
                case 'subject':
                case 'summary':
                    event.title = value;
                    break;
                case 'description':
                case 'content':
                    event.description = value;
                    break;
                case 'start_time':
                case 'start_date':
                case 'start':
                    event.start_time = formatCSVDateTime(value);
                    break;
                case 'end_time':
                case 'end_date':
                case 'end':
                    event.end_time = formatCSVDateTime(value);
                    break;
                case 'location':
                case 'place':
                    event.location = value;
                    break;
            }
        });
        
        if (event.title && event.start_time) {
            if (!event.end_time) {
                const startDate = new Date(event.start_time);
                startDate.setHours(startDate.getHours() + 1);
                event.end_time = startDate.toISOString().slice(0, 19);
            }
            events.push(event);
        }
    }
    
    return events;
}

// 格式化 ICS 日期时间
function formatICSDateTime(icsDateTime) {
    if (!icsDateTime) return new Date().toISOString().slice(0, 19);
    
    // ICS 格式: 20250121T140000Z
    const year = icsDateTime.substr(0, 4);
    const month = icsDateTime.substr(4, 2);
    const day = icsDateTime.substr(6, 2);
    const hour = icsDateTime.substr(9, 2) || '00';
    const minute = icsDateTime.substr(11, 2) || '00';
    
    return `${year}-${month}-${day}T${hour}:${minute}:00`;
}

// 格式化 CSV 日期时间
function formatCSVDateTime(csvDateTime) {
    if (!csvDateTime) return new Date().toISOString().slice(0, 19);
    
    try {
        const date = new Date(csvDateTime);
        return date.toISOString().slice(0, 19);
    } catch (error) {
        return new Date().toISOString().slice(0, 19);
    }
}

// 显示导入预览
function showImportPreview(events, type) {
    const previewDiv = document.getElementById('import-preview');
    const contentDiv = document.getElementById('import-preview-content');
    const confirmBtn = document.getElementById('confirm-import-btn');
    
    if (!previewDiv || !contentDiv) return;
    
    contentDiv.innerHTML = `
        <p>从 ${type} 文件中解析到 <strong>${events.length}</strong> 个日程：</p>
        <div class="preview-list">
            ${events.slice(0, 5).map(event => `
                <div class="preview-item">
                    <strong>${event.title}</strong><br>
                    <small>${event.start_time} - ${event.end_time}</small>
                    ${event.location ? `<br><small>📍 ${event.location}</small>` : ''}
                </div>
            `).join('')}
            ${events.length > 5 ? `<div class="preview-more">... 还有 ${events.length - 5} 个日程</div>` : ''}
        </div>
    `;
    
    previewDiv.style.display = 'block';
    confirmBtn.style.display = 'inline-block';
    
    // 存储待导入的事件
    window.pendingImportEvents = events;
}

// 确认导入
function confirmImport() {
    if (!window.pendingImportEvents || window.pendingImportEvents.length === 0) {
        showMessage('没有可导入的日程', 'warning');
        return;
    }
    
    try {
        // 添加到本地数据
        scheduleData.push(...window.pendingImportEvents);
        
        // 保存到本地存储
        localStorage.setItem('scheduleData', JSON.stringify(scheduleData));
        
        showMessage(`成功导入 ${window.pendingImportEvents.length} 个日程`, 'success');
        closeImportCalendarModal();
        
        // 重新加载数据和视图
        loadScheduleData();
        renderCurrentView();
        
        // 清理临时数据
        window.pendingImportEvents = null;
        
    } catch (error) {
        console.error('导入日程失败:', error);
        showMessage('导入日程失败: ' + error.message, 'error');
    }
}

// 同步外部日历
function syncExternalCalendar() {
    // 模拟外部日历同步
    showMessage('正在同步外部日历...', 'info');
    
    setTimeout(() => {
        const mockEvents = [
            {
                id: Date.now().toString(),
                title: '团队会议',
                start_time: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                end_time: new Date(Date.now() + 24 * 60 * 60 * 1000 + 60 * 60 * 1000).toISOString(),
                category: 'meeting',
                description: '从外部日历同步的会议',
                status: 'pending',
                created_at: new Date().toISOString()
            }
        ];
        
        // 添加到本地日程数据
        scheduleData.push(...mockEvents);
        localStorage.setItem('scheduleData', JSON.stringify(scheduleData));
        renderCurrentView();
        updateScheduleStats();
        showMessage('外部日历同步完成，已添加1个新日程', 'success');
    }, 2000);
}

// 跳转到今天
function goToToday() {
    currentDate = new Date();
    renderCurrentView();
}

// 切换日程视图
function changeScheduleView() {
    const viewSelect = document.getElementById('schedule-view-filter');
    if (viewSelect) {
        currentView = viewSelect.value;
        renderCurrentView();
    }
}

// 创建日程（表单提交）
function createScheduleEvent() {
    const form = document.getElementById('create-event-form');
    const modal = document.getElementById('create-event-modal');
    
    if (!form) {
        console.error('创建日程表单未找到');
        showMessage('表单未找到，请刷新页面重试', 'error');
        return;
    }
    
    try {
        const formData = new FormData(form);
        const startDate = formData.get('startDate') || formData.get('event-start-date');
        const startTime = formData.get('startTime') || formData.get('event-start-time') || '09:00';
        const endDate = formData.get('endDate') || formData.get('event-end-date') || startDate;
        const endTime = formData.get('endTime') || formData.get('event-end-time') || '10:00';
        
        // 验证必填字段
        const title = formData.get('title') || formData.get('event-title');
        if (!title || !title.trim()) {
            showMessage('请输入日程标题', 'warning');
            return;
        }
        
        if (!startDate) {
            showMessage('请选择开始日期', 'warning');
            return;
        }
        
        // 检查是否为编辑模式
        const isEditMode = modal.dataset.editMode === 'true';
        const editEventId = modal.dataset.editEventId;
        
        const eventData = {
            id: isEditMode ? editEventId : Date.now().toString(),
            title: title.trim(),
            description: (formData.get('description') || formData.get('event-description') || '').trim(),
            start_time: `${startDate}T${startTime}`,
            end_time: `${endDate}T${endTime}`,
            category: formData.get('category') || formData.get('event-category') || 'work',
            priority: formData.get('priority') || formData.get('event-priority') || 'medium',
            location: (formData.get('location') || formData.get('event-location') || '').trim(),
            reminder_time: formData.get('reminderMinutes') || formData.get('event-reminder'),
            is_all_day: formData.get('allDay') === 'on' || formData.get('event-all-day') === 'on',
            status: 'pending',
            created_at: isEditMode ? undefined : new Date().toISOString(),
            updated_at: isEditMode ? new Date().toISOString() : undefined
        };
        
        // 清理undefined字段
        Object.keys(eventData).forEach(key => {
            if (eventData[key] === undefined) {
                delete eventData[key];
            }
        });
        
        try {
            if (isEditMode) {
                // 编辑模式：更新现有事件
                console.log('编辑模式 - 查找事件ID:', editEventId, '类型:', typeof editEventId);
                console.log('现有事件IDs:', scheduleData.map(e => ({id: e.id, type: typeof e.id})));
                
                const eventIndex = scheduleData.findIndex(event => {
                    // 确保ID类型匹配
                    return String(event.id) === String(editEventId);
                });
                
                if (eventIndex !== -1) {
                    // 保留原有的created_at字段
                    eventData.created_at = scheduleData[eventIndex].created_at;
                    scheduleData[eventIndex] = eventData;
                    showMessage('日程修改成功', 'success');
                } else {
                    console.error('未找到要编辑的日程，editEventId:', editEventId);
                    throw new Error('未找到要编辑的日程');
                }
            } else {
                // 创建模式：添加新事件
                scheduleData.push(eventData);
                showMessage('日程创建成功', 'success');
            }
            
            // 保存到本地存储
            localStorage.setItem('scheduleData', JSON.stringify(scheduleData));
            
            hideModal('create-event-modal');
            
            // 重新加载数据和视图
            loadScheduleData();
            renderCurrentView();
            
            // 清空表单和重置模态框状态
            form.reset();
            resetCreateEventModal();
            
        } catch (error) {
            console.error(isEditMode ? '修改日程失败:' : '创建日程失败:', error);
            showMessage((isEditMode ? '修改日程失败: ' : '创建日程失败: ') + error.message, 'error');
        }
    } catch (error) {
        console.error('创建/编辑日程时发生错误:', error);
        showMessage('操作失败，请重试', 'error');
    }
}

// 重置创建事件模态框状态
function resetCreateEventModal() {
    const modal = document.getElementById('create-event-modal');
    
    // 清除编辑模式标记
    delete modal.dataset.editMode;
    delete modal.dataset.editEventId;
    
    // 恢复原始标题和按钮文本
    document.querySelector('#create-event-modal .modal-header h3').textContent = '📅 创建新日程';
    document.querySelector('#create-event-modal .btn-primary').textContent = '创建日程';
}

// 关闭AI日程助手模态框
function closeAIScheduleModal() {
    hideModal('ai-schedule-modal');
}

// 关闭日程详情模态框
function closeEventDetailModal() {
    hideModal('event-detail-modal');
}

// 编辑当前事件
function editCurrentEvent() {
    const modal = document.getElementById('event-detail-modal');
    const eventId = modal.dataset.eventId;
    
    if (!eventId) {
        showMessage('无法获取事件信息', 'error');
        return;
    }
    
    // 查找事件数据
    const event = scheduleData.find(e => e.id === eventId);
    if (!event) {
        showMessage('未找到事件数据', 'error');
        return;
    }
    
    // 关闭详情模态框
    hideModal('event-detail-modal');
    
    // 打开编辑模态框并填充数据
    openEditEventModal(event);
}

// 打开编辑事件模态框
function openEditEventModal(event) {
    // 填充表单数据
    document.getElementById('event-title').value = event.title || '';
    document.getElementById('event-description').value = event.description || '';
    document.getElementById('event-location').value = event.location || '';
    
    // 处理开始时间
    if (event.start_time) {
        const startDate = new Date(event.start_time);
        document.getElementById('event-start-date').value = startDate.toISOString().split('T')[0];
        document.getElementById('event-start-time').value = startDate.toTimeString().slice(0, 5);
    }
    
    // 处理结束时间
    if (event.end_time) {
        const endDate = new Date(event.end_time);
        document.getElementById('event-end-date').value = endDate.toISOString().split('T')[0];
        document.getElementById('event-end-time').value = endDate.toTimeString().slice(0, 5);
    }
    
    // 设置分类和优先级
    document.getElementById('event-category').value = event.category || 'work';
    document.getElementById('event-priority').value = event.priority || 'medium';
    
    // 设置提醒时间
    if (event.reminder_time) {
        const reminderMinutes = Math.floor((new Date(event.start_time) - new Date(event.reminder_time)) / (1000 * 60));
        document.getElementById('event-reminder').value = reminderMinutes.toString();
    }
    
    // 标记为编辑模式
    const modal = document.getElementById('create-event-modal');
    modal.dataset.editMode = 'true';
    modal.dataset.editEventId = event.id;
    
    // 更改模态框标题和按钮文本
    document.querySelector('#create-event-modal .modal-header h3').textContent = '✏️ 编辑日程';
    document.querySelector('#create-event-modal .btn-primary').textContent = '保存修改';
    
    // 显示模态框
    showModal('create-event-modal');
}

// 删除当前事件
function deleteCurrentEvent() {
    handleDeleteEvent();
}

// 切换全天事件
function toggleAllDay() {
    const allDayCheckbox = document.getElementById('event-all-day');
    const startTime = document.getElementById('event-start-time');
    const endTime = document.getElementById('event-end-time');
    
    if (allDayCheckbox && allDayCheckbox.checked) {
        if (startTime) startTime.disabled = true;
        if (endTime) endTime.disabled = true;
    } else {
        if (startTime) startTime.disabled = false;
        if (endTime) endTime.disabled = false;
    }
}

// AI解析日程
async function parseScheduleWithAI() {
    const input = document.getElementById('ai-schedule-input');
    const parseBtn = document.getElementById('ai-parse-btn');
    const resultDiv = document.getElementById('ai-parsed-result');
    
    if (!input || !input.value.trim()) {
        showMessage('请输入日程描述', 'warning');
        return;
    }
    
    const originalText = parseBtn.textContent;
    parseBtn.textContent = '🤖 解析中...';
    parseBtn.disabled = true;
    
    try {
        // 使用本地AI解析功能
        console.log('开始解析日程描述:', input.value.trim());
        const parsedData = parseNaturalLanguage(input.value.trim());
        
        if (parsedData && parsedData.title) {
            // 显示解析结果
            displayParsedResult(parsedData);
            resultDiv.style.display = 'block';
            
            // 存储解析结果
            window.currentParsedData = parsedData;
            
            showMessage('AI解析成功！', 'success');
        } else {
            throw new Error('解析结果无效，请检查输入内容');
        }
        
    } catch (error) {
        console.error('AI解析失败:', error);
        showMessage('AI解析失败: ' + error.message, 'error');
        
    } finally {
        parseBtn.textContent = originalText;
        parseBtn.disabled = false;
    }
}

// 填充AI示例
function fillAIExample(element) {
    const input = document.getElementById('ai-schedule-input');
    if (input && element) {
        input.value = element.textContent.replace(/"/g, '');
    }
}

// 编辑解析的日程
function editParsedSchedule() {
    if (!window.currentParsedData) {
        showMessage('没有可编辑的解析结果', 'warning');
        return;
    }
    
    // 打开编辑模态框并填充解析的数据
    openEditEventModal(window.currentParsedData);
    hideModal('ai-schedule-modal');
}

// 分析日程模式
function analyzeSchedulePattern() {
    const patterns = {
        workHours: scheduleData.filter(e => {
            const hour = new Date(e.start_time).getHours();
            return hour >= 9 && hour <= 17;
        }).length,
        meetings: scheduleData.filter(e => e.category === 'meeting').length,
        personal: scheduleData.filter(e => e.category === 'personal').length
    };
    
    showMessage(`模式分析: 工作时间日程${patterns.workHours}个，会议${patterns.meetings}个，个人事务${patterns.personal}个`, 'info');
}

// 分析时间使用
function analyzeTimeUsage() {
    const totalEvents = scheduleData.length;
    const todayEvents = scheduleData.filter(e => {
        const today = new Date().toISOString().split('T')[0];
        return e.start_time.split('T')[0] === today;
    }).length;
    
    showMessage(`时间使用分析: 总计${totalEvents}个日程，今日${todayEvents}个，平均每日${Math.round(totalEvents/7)}个`, 'info');
}

// 分析效率
function analyzeProductivity() {
    const completed = scheduleData.filter(e => e.status === 'completed').length;
    const total = scheduleData.length;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
    
    showMessage(`效率分析: 完成率${completionRate}%，已完成${completed}个，总计${total}个日程`, 'info');
}

// 获取建议
function getSuggestions(type) {
    const suggestions = {
        schedule: '建议合理安排工作与休息时间，避免连续安排过多会议',
        time: '建议使用时间块管理法，将相似任务集中处理',
        priority: '建议优先处理高优先级任务，合理分配精力'
    };
    
    showMessage(suggestions[type] || '建议定期回顾和优化日程安排', 'info');
}

// 打开AI帮助
function openAIHelp() {
    const helpContent = `
        AI助手使用指南：
        1. 智能创建：输入自然语言描述，AI自动解析为日程
        2. 模式分析：分析您的日程安排模式和习惯
        3. 时间管理：提供个性化的时间管理建议
        4. 效率优化：根据完成情况提供效率提升建议
    `;
    showMessage(helpContent, 'info');
}

// 确认创建AI解析的日程
 function confirmParsedSchedule() {
     if (!window.currentParsedData) {
         showMessage('没有可创建的日程数据', 'warning');
         return;
     }
     
     try {
         // 生成唯一ID和其他必要字段
         const eventData = {
             ...window.currentParsedData,
             id: Date.now().toString(),
             status: 'pending',
             created_at: new Date().toISOString()
         };
         
         // 添加到本地数据
         scheduleData.push(eventData);
         
         // 保存到本地存储
         localStorage.setItem('scheduleData', JSON.stringify(scheduleData));
         
         showMessage('AI日程创建成功', 'success');
        
        // 更新日程统计
        if (window.dashboardStats) {
            window.dashboardStats.updateScheduleCount();
        }
        
        // 清空AI输入和结果
        const input = document.getElementById('ai-schedule-input');
        const resultDiv = document.getElementById('ai-parsed-result');
         if (input) input.value = '';
         if (resultDiv) resultDiv.style.display = 'none';
         
         // 清空存储的解析数据
         window.currentParsedData = null;
         
         // 重新加载数据和视图
         loadScheduleData();
         renderCurrentView();
         
     } catch (error) {
         console.error('创建AI日程失败:', error);
         showMessage('创建AI日程失败: ' + error.message, 'error');
     }
 }
 
 // 显示解析结果
function displayParsedResult(parsedData) {
    const contentDiv = document.querySelector('#ai-parsed-result .parsed-content');
    if (!contentDiv) return;
    
    contentDiv.innerHTML = `
        <div class="parsed-field">
            <span class="parsed-label">标题:</span>
            <span class="parsed-value">${parsedData.title || '未指定'}</span>
        </div>
        <div class="parsed-field">
            <span class="parsed-label">开始时间:</span>
            <span class="parsed-value">${formatDateTime(parsedData.start_time)}</span>
        </div>
        <div class="parsed-field">
            <span class="parsed-label">结束时间:</span>
            <span class="parsed-value">${formatDateTime(parsedData.end_time)}</span>
        </div>
        <div class="parsed-field">
            <span class="parsed-label">分类:</span>
            <span class="parsed-value">${getCategoryName(parsedData.category)}</span>
        </div>
        <div class="parsed-field">
            <span class="parsed-label">优先级:</span>
            <span class="parsed-value">${getPriorityName(parsedData.priority)}</span>
        </div>
        <div class="parsed-field">
            <span class="parsed-label">地点:</span>
            <span class="parsed-value">${parsedData.location || '未指定'}</span>
        </div>
        <div class="parsed-field">
            <span class="parsed-label">描述:</span>
            <span class="parsed-value">${parsedData.description || '无'}</span>
        </div>
    `;
}

// 处理AI分析
async function handleAIAnalyze() {
    const analysisType = document.querySelector('input[name="analysis-type"]:checked')?.value;
    
    if (!analysisType) {
        showMessage('请选择分析类型', 'warning');
        return;
    }
    
    const analysisResult = document.getElementById('ai-analysis-result');
    if (analysisResult) {
        let content = '';
        
        switch(analysisType) {
            case 'pattern':
                content = `
                    <div class="analysis-item">
                        <h4>📊 日程模式分析</h4>
                        <p>工作日程主要集中在上午9-12点</p>
                        <p>会议类型日程占比: ${Math.round((scheduleData.filter(e => e.category === 'meeting').length / scheduleData.length) * 100)}%</p>
                        <p>建议: 将重要任务安排在高效时段</p>
                    </div>
                `;
                break;
            case 'time':
                content = `
                    <div class="analysis-item">
                        <h4>⏰ 时间使用分析</h4>
                        <p>总日程数: ${scheduleStats.total}</p>
                        <p>平均每日日程: ${Math.round(scheduleStats.total / 7)} 个</p>
                        <p>建议: 合理分配工作与休息时间</p>
                    </div>
                `;
                break;
            case 'efficiency':
                content = `
                    <div class="analysis-item">
                        <h4>🎯 效率分析</h4>
                        <p>完成率: ${Math.round((scheduleStats.completed / scheduleStats.total) * 100)}%</p>
                        <p>高优先级任务: ${scheduleData.filter(e => e.priority === 'high' || e.priority === 'urgent').length} 个</p>
                        <p>建议: 优先处理高优先级任务</p>
                    </div>
                `;
                break;
            default:
                content = `
                    <div class="analysis-item">
                        <h4>📈 综合分析</h4>
                        <p>总日程: ${scheduleStats.total} | 今日: ${scheduleStats.today} | 即将到来: ${scheduleStats.upcoming}</p>
                        <p>日程安排较为合理，建议保持当前节奏</p>
                    </div>
                `;
        }
        
        analysisResult.innerHTML = content;
        analysisResult.style.display = 'block';
    }
    
    showMessage('AI分析完成', 'success');
}

// 处理AI建议
async function handleAISuggest() {
    const suggestionType = document.querySelector('input[name="suggestion-type"]:checked')?.value;
    
    if (!suggestionType) {
        showMessage('请选择建议类型', 'warning');
        return;
    }
    
    const suggestionResult = document.getElementById('ai-suggestion-result');
    if (suggestionResult) {
        let content = '';
        
        switch(suggestionType) {
            case 'schedule':
                content = `
                    <div class="suggestion-item">
                        <h4>📅 日程优化建议</h4>
                        <ul>
                            <li>建议将会议安排在上午10-11点，效率最高</li>
                            <li>重要任务建议安排在精力充沛的时段</li>
                            <li>每天预留30分钟缓冲时间处理突发事务</li>
                        </ul>
                    </div>
                `;
                break;
            case 'time':
                content = `
                    <div class="suggestion-item">
                        <h4>⏰ 时间管理建议</h4>
                        <ul>
                            <li>使用番茄工作法，25分钟专注+5分钟休息</li>
                            <li>批量处理相似任务，提高效率</li>
                            <li>设置明确的开始和结束时间</li>
                        </ul>
                    </div>
                `;
                break;
            case 'priority':
                content = `
                    <div class="suggestion-item">
                        <h4>🎯 优先级管理建议</h4>
                        <ul>
                            <li>使用四象限法则：重要紧急 > 重要不紧急 > 紧急不重要 > 不重要不紧急</li>
                            <li>每天确定3个最重要的任务</li>
                            <li>避免在低优先级任务上花费过多时间</li>
                        </ul>
                    </div>
                `;
                break;
            default:
                content = `
                    <div class="suggestion-item">
                        <h4>💡 综合建议</h4>
                        <ul>
                            <li>保持工作与生活的平衡</li>
                            <li>定期回顾和调整日程安排</li>
                            <li>为重要任务设置提醒</li>
                        </ul>
                    </div>
                `;
        }
        
        suggestionResult.innerHTML = content;
        suggestionResult.style.display = 'block';
    }
    
    showMessage('AI建议生成完成', 'success');
}

// 显示事件详情
function showEventDetail(event) {
    const modal = document.getElementById('event-detail-modal');
    const contentDiv = document.querySelector('#event-detail-modal .event-detail-content');
    
    if (contentDiv) {
        contentDiv.innerHTML = `
            <div class="detail-field">
                <span class="detail-label">标题:</span>
                <span class="detail-value">${event.title}</span>
            </div>
            <div class="detail-field">
                <span class="detail-label">时间:</span>
                <span class="detail-value">${formatEventTimeRange(event)}</span>
            </div>
            <div class="detail-field">
                <span class="detail-label">分类:</span>
                <span class="detail-value">${getCategoryName(event.category)}</span>
            </div>
            <div class="detail-field">
                <span class="detail-label">优先级:</span>
                <span class="detail-value">${getPriorityName(event.priority)}</span>
            </div>
            ${event.location ? `
            <div class="detail-field">
                <span class="detail-label">地点:</span>
                <span class="detail-value">${event.location}</span>
            </div>
            ` : ''}
            ${event.description ? `
            <div class="detail-field">
                <span class="detail-label">描述:</span>
                <span class="detail-value description">${event.description}</span>
            </div>
            ` : ''}
            <div class="detail-field">
                <span class="detail-label">状态:</span>
                <span class="detail-value">${getStatusName(event.status)}</span>
            </div>
        `;
    }
    
    // 存储当前事件ID用于编辑和删除
    modal.dataset.eventId = event.id;
    
    showModal('event-detail-modal');
}

// 处理编辑事件
function handleEditEvent() {
    const modal = document.getElementById('event-detail-modal');
    const eventId = modal.dataset.eventId;
    
    if (eventId) {
        editCurrentEvent();
    }
}

// 处理删除事件
function handleDeleteEvent() {
    const modal = document.getElementById('event-detail-modal');
    const eventId = modal.dataset.eventId;
    
    if (!eventId) return;
    
    if (!confirm('确定要删除这个日程吗？')) {
        return;
    }
    
    try {
        // 从本地数据中删除
        const eventIndex = scheduleData.findIndex(event => event.id === eventId);
        if (eventIndex !== -1) {
            scheduleData.splice(eventIndex, 1);
            
            // 保存到本地存储
            localStorage.setItem('scheduleData', JSON.stringify(scheduleData));
            
            showMessage('日程删除成功', 'success');
            
            // 更新日程统计
            if (window.dashboardStats) {
                window.dashboardStats.updateScheduleCount();
            }
            
            hideModal('event-detail-modal');
            
            // 重新加载数据和视图
            loadScheduleData();
            renderCurrentView();
        } else {
            throw new Error('未找到要删除的日程');
        }
        
    } catch (error) {
        console.error('删除日程失败:', error);
        showMessage('删除日程失败: ' + error.message, 'error');
    }
}

// 处理日程搜索
function handleScheduleSearch(e) {
    const searchTerm = e.target.value.toLowerCase();
    
    if (searchTerm) {
        // 过滤日程数据
        const filteredEvents = scheduleData.filter(event => 
            event.title.toLowerCase().includes(searchTerm) ||
            (event.description && event.description.toLowerCase().includes(searchTerm)) ||
            (event.location && event.location.toLowerCase().includes(searchTerm))
        );
        
        // 重新渲染视图
        renderFilteredView(filteredEvents);
    } else {
        // 显示所有日程
        renderCurrentView();
    }
}

// 处理日程筛选
function handleScheduleFilter() {
    const categoryFilter = document.getElementById('schedule-category-filter')?.value;
    const priorityFilter = document.getElementById('schedule-priority-filter')?.value;
    
    let filteredEvents = [...scheduleData];
    
    if (categoryFilter && categoryFilter !== 'all') {
        filteredEvents = filteredEvents.filter(event => event.category === categoryFilter);
    }
    
    if (priorityFilter && priorityFilter !== 'all') {
        filteredEvents = filteredEvents.filter(event => event.priority === priorityFilter);
    }
    
    renderFilteredView(filteredEvents);
}

// 渲染过滤后的视图
function renderFilteredView(filteredEvents) {
    // 临时替换数据
    const originalData = scheduleData;
    scheduleData = filteredEvents;
    
    renderCurrentView();
    
    // 恢复原始数据
    scheduleData = originalData;
}

// 加载日程数据
function loadScheduleData() {
    try {
        // 从本地存储加载日程数据
        const savedData = localStorage.getItem('scheduleData');
        if (savedData) {
            scheduleData = JSON.parse(savedData);
        } else {
            // 使用模拟数据
            scheduleData = generateMockScheduleData();
            // 保存到本地存储
            localStorage.setItem('scheduleData', JSON.stringify(scheduleData));
        }
        updateScheduleStats();
        console.log('日程数据加载成功:', scheduleData.length + '条记录');
    } catch (error) {
        console.error('加载日程失败:', error);
        // 使用模拟数据作为备用
        scheduleData = generateMockScheduleData();
        updateScheduleStats();
    }
}

// 更新日程统计
function updateScheduleStats() {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    
    scheduleStats.total = scheduleData.length;
    scheduleStats.today = scheduleData.filter(event => 
        event.start_time.split('T')[0] === todayStr
    ).length;
    scheduleStats.upcoming = scheduleData.filter(event => 
        new Date(event.start_time) > today
    ).length;
    scheduleStats.completed = scheduleData.filter(event => 
        event.status === 'completed'
    ).length;
    
    // 更新统计显示
    const statsElement = document.querySelector('.schedule-stats');
    if (statsElement) {
        statsElement.innerHTML = `
            <span>总计: ${scheduleStats.total}</span>
            <span>今日: ${scheduleStats.today}</span>
            <span>即将到来: ${scheduleStats.upcoming}</span>
            <span>已完成: ${scheduleStats.completed}</span>
        `;
    }
}

// 获取指定日期的事件
function getDayEvents(date) {
    // 使用本地日期格式，避免时区问题
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    
    return scheduleData.filter(event => {
        const eventDate = event.start_time.split('T')[0];
        return eventDate === dateStr;
    });
}

// 获取日期范围内的事件
function getEventsInRange(startDate, endDate) {
    return scheduleData.filter(event => {
        const eventDate = new Date(event.start_time);
        return eventDate >= startDate && eventDate <= endDate;
    }).sort((a, b) => new Date(a.start_time) - new Date(b.start_time));
}

// 显示空状态
function showScheduleEmpty() {
    const container = document.getElementById('schedule-container');
    if (container) {
        container.innerHTML = `
            <div class="schedule-empty">
                <div class="empty-icon">📅</div>
                <h3>暂无日程安排</h3>
                <p>点击"创建日程"按钮开始添加您的第一个日程</p>
                <button class="btn btn-primary" onclick="showCreateEventModal()">创建日程</button>
            </div>
        `;
    }
}

// 显示/隐藏模态框
function showModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.style.display = 'flex';
        document.body.style.overflow = 'hidden';
    }
}

function hideModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.style.display = 'none';
        document.body.style.overflow = 'auto';
    }
}

// 工具函数
function formatDateForInput(date) {
    // 修复时区问题，使用本地日期
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function formatDateForAgenda(date) {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    if (date.toDateString() === today.toDateString()) {
        return '今天 ' + date.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });
    } else if (date.toDateString() === tomorrow.toDateString()) {
        return '明天 ' + date.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });
    } else {
        return date.toLocaleDateString('zh-CN', { 
            weekday: 'long', 
            month: 'long', 
            day: 'numeric' 
        });
    }
}

function formatEventTime(event) {
    if (event.is_all_day) {
        return '全天';
    }
    
    const startTime = new Date(event.start_time);
    return startTime.toLocaleTimeString('zh-CN', { 
        hour: '2-digit', 
        minute: '2-digit' 
    });
}

function formatEventTimeRange(event) {
    if (event.is_all_day) {
        return '全天事件';
    }
    
    const startTime = new Date(event.start_time);
    const endTime = new Date(event.end_time);
    
    const startStr = startTime.toLocaleString('zh-CN', {
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
    
    const endStr = endTime.toLocaleString('zh-CN', {
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
    
    return `${startStr} - ${endStr}`;
}

function formatDateTime(dateTimeStr) {
    if (!dateTimeStr) return '未指定';
    
    const date = new Date(dateTimeStr);
    return date.toLocaleString('zh-CN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function getCategoryName(category) {
    const categories = {
        'work': '工作',
        'personal': '个人',
        'meeting': '会议',
        'appointment': '约会',
        'reminder': '提醒',
        'other': '其他'
    };
    return categories[category] || '其他';
}

function getPriorityName(priority) {
    const priorities = {
        'low': '低',
        'normal': '普通',
        'high': '高',
        'urgent': '紧急'
    };
    return priorities[priority] || '普通';
}

function getStatusName(status) {
    const statuses = {
        'pending': '待处理',
        'in_progress': '进行中',
        'completed': '已完成',
        'cancelled': '已取消'
    };
    return statuses[status] || '待处理';
}

// 生成模拟日程数据
function generateMockScheduleData() {
    const today = new Date();
    const mockData = [];
    
    // 今天的日程
    mockData.push({
        id: 1,
        title: '团队会议',
        description: '讨论项目进度和下周计划',
        start_time: `${today.toISOString().split('T')[0]}T09:00:00`,
        end_time: `${today.toISOString().split('T')[0]}T10:30:00`,
        category: 'meeting',
        priority: 'high',
        location: '会议室A',
        status: 'pending',
        is_all_day: false
    });
    
    // 明天的日程
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    mockData.push({
        id: 2,
        title: '客户拜访',
        description: '与重要客户讨论合作事宜',
        start_time: `${tomorrow.toISOString().split('T')[0]}T14:00:00`,
        end_time: `${tomorrow.toISOString().split('T')[0]}T16:00:00`,
        category: 'work',
        priority: 'urgent',
        location: '客户办公室',
        status: 'pending',
        is_all_day: false
    });
    
    return mockData;
}

// 文件上传功能
function handleFileUpload() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.txt,.doc,.docx,.pdf';
    input.onchange = function(e) {
        const file = e.target.files[0];
        if (file) {
            showMessage(`文件 "${file.name}" 上传成功`, 'success');
            // 这里可以添加实际的文件处理逻辑
        }
    };
    input.click();
}

// 文件管理功能
function handleFileManagement() {
    showMessage('文件管理：当前支持上传文档文件，可用于日程解析', 'info');
    // 显示文件列表或管理界面
    const fileList = ['示例文档.docx', '会议记录.pdf', '项目计划.txt'];
    const listText = fileList.map((file, index) => `${index + 1}. ${file}`).join('\n');
    showMessage(`已上传文件：\n${listText}`, 'info');
}

// 个人资料相关函数
function changeAvatar() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = function(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                document.getElementById('profile-avatar-img').src = e.target.result;
                showMessage('头像更新成功', 'success');
            };
            reader.readAsDataURL(file);
        }
    };
    input.click();
}

function saveProfile() {
    const profileData = {
        username: document.getElementById('profile-username').value,
        email: document.getElementById('profile-email-input').value,
        phone: document.getElementById('profile-phone').value,
        bio: document.getElementById('profile-bio').value,
        theme: document.getElementById('theme-select').value,
        defaultReminder: document.getElementById('default-reminder').value,
        workStart: document.getElementById('work-start').value,
        workEnd: document.getElementById('work-end').value,
        weekendWork: document.getElementById('weekend-work').checked,
        emailNotifications: document.getElementById('email-notifications').checked
    };
    
    // 保存到本地存储
    localStorage.setItem('userProfile', JSON.stringify(profileData));
    
    // 更新显示的用户信息
    document.getElementById('profile-name').textContent = profileData.username;
    document.getElementById('profile-email').textContent = profileData.email;
    
    showMessage('个人资料保存成功', 'success');
}

function resetProfile() {
    if (confirm('确定要重置个人资料吗？')) {
        // 重置表单
        document.getElementById('profile-username').value = '用户名';
        document.getElementById('profile-email-input').value = 'user@example.com';
        document.getElementById('profile-phone').value = '';
        document.getElementById('profile-bio').value = '';
        document.getElementById('theme-select').value = 'light';
        document.getElementById('default-reminder').value = '15';
        document.getElementById('work-start').value = '09:00';
        document.getElementById('work-end').value = '18:00';
        document.getElementById('weekend-work').checked = true;
        document.getElementById('email-notifications').checked = true;
        
        showMessage('个人资料已重置', 'info');
    }
}

function exportUserData() {
    const userData = {
        profile: JSON.parse(localStorage.getItem('userProfile') || '{}'),
        scheduleData: scheduleData,
        knowledgeBase: JSON.parse(localStorage.getItem('knowledgeBase') || '[]'),
        chatHistory: JSON.parse(localStorage.getItem('chatHistory') || '[]')
    };
    
    const dataStr = JSON.stringify(userData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    
    const link = document.createElement('a');
    link.href = URL.createObjectURL(dataBlob);
    link.download = `用户数据导出_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    
    showMessage('用户数据导出成功', 'success');
}

function loadProfile() {
    const savedProfile = localStorage.getItem('userProfile');
    if (savedProfile) {
        const profileData = JSON.parse(savedProfile);
        
        // 加载个人信息
        document.getElementById('profile-username').value = profileData.username || '用户名';
        document.getElementById('profile-email-input').value = profileData.email || 'user@example.com';
        document.getElementById('profile-phone').value = profileData.phone || '';
        document.getElementById('profile-bio').value = profileData.bio || '';
        
        // 加载偏好设置
        document.getElementById('theme-select').value = profileData.theme || 'light';
        document.getElementById('default-reminder').value = profileData.defaultReminder || '15';
        document.getElementById('work-start').value = profileData.workStart || '09:00';
        document.getElementById('work-end').value = profileData.workEnd || '18:00';
        document.getElementById('weekend-work').checked = profileData.weekendWork !== false;
        document.getElementById('email-notifications').checked = profileData.emailNotifications !== false;
        
        // 更新显示的用户信息
        document.getElementById('profile-name').textContent = profileData.username || '用户名';
        document.getElementById('profile-email').textContent = profileData.email || 'user@example.com';
    }
}

function updateProfileStats() {
    // 更新统计数据
    const totalEvents = scheduleData.length;
    const completedEvents = scheduleData.filter(event => event.status === 'completed').length;
    const activeDays = new Set(scheduleData.map(event => event.start_time.split('T')[0])).size;
    
    document.getElementById('total-events').textContent = totalEvents;
    document.getElementById('completed-events').textContent = completedEvents;
    document.getElementById('active-days').textContent = activeDays;
}

// 页面加载时初始化个人资料
document.addEventListener('DOMContentLoaded', function() {
    loadProfile();
    updateProfileStats();
});

// 待办事项管理
let todoItems = JSON.parse(localStorage.getItem('todoItems')) || [];

// 更新待办事项统计
function updateTodoCount() {
    const todoCountElement = document.getElementById('todo-count');
    if (todoCountElement) {
        const pendingCount = todoItems.filter(item => !item.completed).length;
        todoCountElement.textContent = pendingCount;
    }
}

// 仪表盘统计管理
class DashboardStats {
    constructor() {
        this.stats = this.loadStats();
        this.initRealTimeClock();
        this.updateAllStats();
    }

    // 加载统计数据
    loadStats() {
        const defaultStats = {
            conversationCount: 0,
            fileCount: 0,
            scheduleCount: 0,
            tokenUsage: 0,
            lastUpdated: new Date().toISOString()
        };
        
        const saved = localStorage.getItem('dashboardStats');
        return saved ? { ...defaultStats, ...JSON.parse(saved) } : defaultStats;
    }

    // 保存统计数据
    saveStats() {
        this.stats.lastUpdated = new Date().toISOString();
        localStorage.setItem('dashboardStats', JSON.stringify(this.stats));
    }

    // 初始化实时时钟
    initRealTimeClock() {
        const updateClock = () => {
            const now = new Date();
            const timeString = now.toLocaleTimeString('zh-CN', {
                hour12: false,
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            });
            
            const clockElement = document.getElementById('real-time-clock');
            if (clockElement) {
                clockElement.textContent = timeString;
            }
        };
        
        // 立即更新一次
        updateClock();
        // 每秒更新
        setInterval(updateClock, 1000);
    }

    // 增加对话次数
    incrementConversations() {
        this.stats.conversationCount++;
        this.saveStats();
        this.updateConversationCount();
    }

    // 增加文件数量
    incrementFiles(count = 1) {
        this.stats.fileCount += count;
        this.saveStats();
        this.updateFileCount();
    }

    // 减少文件数量
    decrementFiles(count = 1) {
        this.stats.fileCount = Math.max(0, this.stats.fileCount - count);
        this.saveStats();
        this.updateFileCount();
    }

    // 更新日程数量
    updateScheduleCount() {
        this.stats.scheduleCount = scheduleData.length;
        this.saveStats();
        const element = document.getElementById('schedule-count');
        if (element) {
            element.textContent = this.stats.scheduleCount;
        }
    }

    // 增加Token使用量
    incrementTokenUsage(tokens) {
        this.stats.tokenUsage += tokens;
        this.saveStats();
        this.updateTokenUsage();
    }

    // 获取在线用户数
    getOnlineUsers() {
        // 模拟在线用户数统计
        const users = JSON.parse(localStorage.getItem('officeai_users') || '[]');
        const currentTime = new Date().getTime();
        const onlineThreshold = 30 * 60 * 1000; // 30分钟内活跃视为在线
        
        let onlineCount = 0;
        users.forEach(user => {
            const lastActive = localStorage.getItem(`user_last_active_${user.id}`);
            if (lastActive && (currentTime - parseInt(lastActive)) < onlineThreshold) {
                onlineCount++;
            }
        });
        
        // 至少显示当前用户在线
        return Math.max(onlineCount, 1);
    }

    // 更新用户活跃时间
    updateUserActivity() {
        if (currentUser && currentUser.id) {
            localStorage.setItem(`user_last_active_${currentUser.id}`, new Date().getTime().toString());
            this.updateOnlineUsers();
        }
    }

    // 更新各项统计显示
    updateConversationCount() {
        const element = document.getElementById('conversation-count');
        if (element) {
            element.textContent = this.stats.conversationCount;
        }
    }

    updateFileCount() {
        const element = document.getElementById('file-count');
        if (element) {
            element.textContent = this.stats.fileCount;
        }
    }

    updateTokenUsage() {
        const element = document.getElementById('token-usage');
        if (element) {
            // 格式化Token数量显示
            const formatted = this.stats.tokenUsage > 1000 ? 
                (this.stats.tokenUsage / 1000).toFixed(1) + 'K' : 
                this.stats.tokenUsage.toString();
            element.textContent = formatted;
        }
    }

    updateOnlineUsers() {
        const element = document.getElementById('online-users');
        if (element) {
            element.textContent = this.getOnlineUsers();
        }
    }

    // 更新所有统计
    updateAllStats() {
        this.updateConversationCount();
        this.updateFileCount();
        this.updateScheduleCount();
        this.updateTokenUsage();
        this.updateOnlineUsers();
        updateTodoCount();
    }

    // 重置统计数据（可选功能）
    resetStats() {
        this.stats = {
            conversationCount: 0,
            fileCount: 0,
            scheduleCount: scheduleData.length,
            tokenUsage: 0,
            lastUpdated: new Date().toISOString()
        };
        this.saveStats();
        this.updateAllStats();
    }
}

// 创建全局仪表盘统计实例
let dashboardStats = null;

// 初始化仪表盘统计
function initDashboardStats() {
    dashboardStats = new DashboardStats();
    
    // 定期更新用户活跃状态
    setInterval(() => {
        if (dashboardStats) {
            dashboardStats.updateUserActivity();
        }
    }, 60000); // 每分钟更新一次
}

// 添加待办事项
function addTodoItem(title, description = '', priority = 'medium', dueDate = null) {
    const newTodo = {
        id: Date.now().toString(),
        title: title,
        description: description,
        priority: priority, // low, medium, high
        completed: false,
        createdAt: new Date().toISOString(),
        dueDate: dueDate,
        completedAt: null
    };
    
    todoItems.push(newTodo);
    saveTodoItems();
    updateTodoCount();
    return newTodo;
}

// 完成待办事项
function completeTodoItem(todoId) {
    const todo = todoItems.find(item => item.id === todoId);
    if (todo) {
        todo.completed = true;
        todo.completedAt = new Date().toISOString();
        saveTodoItems();
        updateTodoCount();
    }
}

// 删除待办事项
function deleteTodoItem(todoId) {
    todoItems = todoItems.filter(item => item.id !== todoId);
    saveTodoItems();
    updateTodoCount();
}

// 保存待办事项到本地存储
function saveTodoItems() {
    localStorage.setItem('todoItems', JSON.stringify(todoItems));
}

// 获取待办事项列表
function getTodoItems(filter = 'all') {
    switch (filter) {
        case 'pending':
            return todoItems.filter(item => !item.completed);
        case 'completed':
            return todoItems.filter(item => item.completed);
        case 'high':
            return todoItems.filter(item => item.priority === 'high' && !item.completed);
        default:
            return todoItems;
    }
}

// 页面加载时更新待办事项统计
document.addEventListener('DOMContentLoaded', function() {
    updateTodoCount();
});

// 添加搜索日程功能
function searchSchedule() {
    const searchInput = document.getElementById('schedule-search');
    const searchTerm = searchInput ? searchInput.value.toLowerCase().trim() : '';
    
    if (!searchTerm) {
        // 如果搜索为空，显示所有日程
        renderCurrentView();
        return;
    }
    
    // 过滤匹配的日程
    const filteredSchedules = scheduleData.filter(event => {
        return event.title.toLowerCase().includes(searchTerm) ||
               (event.description && event.description.toLowerCase().includes(searchTerm)) ||
               (event.location && event.location.toLowerCase().includes(searchTerm)) ||
               getCategoryName(event.category).toLowerCase().includes(searchTerm);
    });
    
    // 渲染搜索结果
    renderSearchResults(filteredSchedules, searchTerm);
}

// 渲染搜索结果
function renderSearchResults(results, searchTerm) {
    const container = document.querySelector('.schedule-container');
    if (!container) return;
    
    if (results.length === 0) {
        container.innerHTML = `
            <div class="search-no-results">
                <div class="no-results-icon">🔍</div>
                <h3>未找到相关日程</h3>
                <p>没有找到包含 "${searchTerm}" 的日程</p>
                <button class="btn-secondary" onclick="clearSearch()">清空搜索</button>
            </div>
        `;
        return;
    }
    
    let html = `
        <div class="search-results-header">
            <h3>搜索结果 (${results.length} 个)</h3>
            <button class="btn-secondary" onclick="clearSearch()">清空搜索</button>
        </div>
        <div class="search-results-list">
    `;
    
    results.forEach(event => {
        const startDate = new Date(event.start_time);
        const endDate = new Date(event.end_time);
        
        html += `
            <div class="search-result-item" onclick="showEventDetailById('${event.id}')">
                <div class="result-time">
                    <div class="result-date">${formatDate(startDate)}</div>
                    <div class="result-time-range">${formatTime(startDate)} - ${formatTime(endDate)}</div>
                </div>
                <div class="result-content">
                    <h4 class="result-title">${highlightSearchTerm(event.title, searchTerm)}</h4>
                    <p class="result-description">${highlightSearchTerm(event.description || '', searchTerm)}</p>
                    <div class="result-meta">
                        <span class="result-category">${getCategoryName(event.category)}</span>
                        <span class="result-priority priority-${event.priority}">${getPriorityName(event.priority)}</span>
                        ${event.location ? `<span class="result-location">📍 ${highlightSearchTerm(event.location, searchTerm)}</span>` : ''}
                    </div>
                </div>
            </div>
        `;
    });
    
    html += '</div>';
    container.innerHTML = html;
}

// 高亮搜索关键词
function highlightSearchTerm(text, searchTerm) {
    if (!text || !searchTerm) return text;
    const regex = new RegExp(`(${searchTerm})`, 'gi');
    return text.replace(regex, '<mark>$1</mark>');
}

// 清空搜索
function clearSearch() {
    const searchInput = document.getElementById('schedule-search');
    if (searchInput) {
        searchInput.value = '';
    }
    renderCurrentView();
}

// 根据ID显示事件详情
function showEventDetailById(eventId) {
    const event = scheduleData.find(e => e.id === eventId);
    if (event) {
        showEventDetail(event);
    } else {
        showMessage('未找到指定的日程', 'error');
    }
}

// ==================== 日程提醒功能 ====================

// 日程提醒相关变量
let reminderCheckInterval = null;
let currentReminder = null;
let snoozeTimers = new Map();

// 初始化日程提醒功能
function initScheduleReminder() {
    console.log('初始化日程提醒功能');
    
    // 每分钟检查一次日程提醒
    reminderCheckInterval = setInterval(checkScheduleReminders, 60000);
    
    // 页面加载时立即检查一次
    setTimeout(checkScheduleReminders, 2000);
}

// 检查日程提醒
async function checkScheduleReminders() {
    try {
        // 检查是否已登录
        if (!authToken) {
            console.log('用户未登录，跳过日程提醒检查');
            return;
        }
        
        const response = await fetch('http://localhost:3000/api/schedule-reminders/pending', {
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (response.ok) {
            const reminders = await response.json();
            
            // 处理每个待提醒的日程
            reminders.forEach(reminder => {
                showScheduleReminderModal(reminder);
            });
        } else if (response.status === 401) {
            console.log('认证失败，可能需要重新登录');
            // 清除无效的登录信息
            clearLoginInfo();
        } else if (response.status === 404) {
            console.log('日程提醒API端点未找到，请检查后端服务');
        } else {
            console.log('获取日程提醒失败，状态码:', response.status);
        }
    } catch (error) {
        console.error('检查日程提醒失败:', error);
    }
}

// 显示日程提醒弹窗
function showScheduleReminderModal(reminder) {
    currentReminder = reminder;
    
    const modal = document.getElementById('schedule-reminder-modal');
    const content = document.getElementById('reminder-content');
    
    if (!modal || !content) {
        console.error('找不到提醒弹窗元素');
        return;
    }
    
    // 构建提醒内容
    const startTime = new Date(reminder.start_time);
    const endTime = new Date(reminder.end_time);
    const now = new Date();
    
    // 计算时间差
    const timeDiff = startTime.getTime() - now.getTime();
    const minutesDiff = Math.round(timeDiff / (1000 * 60));
    
    let timeStatus = '';
    if (minutesDiff <= 0) {
        timeStatus = '⚠️ 现在开始';
    } else if (minutesDiff <= 5) {
        timeStatus = `⏰ ${minutesDiff}分钟后开始`;
    } else if (minutesDiff <= 15) {
        timeStatus = `🔔 ${minutesDiff}分钟后开始`;
    } else {
        timeStatus = `📅 ${Math.round(minutesDiff / 60)}小时后开始`;
    }
    
    content.innerHTML = `
        <div class="reminder-title">${reminder.title}</div>
        <div class="reminder-time">${timeStatus}</div>
        <div class="reminder-time">📅 ${formatDateTime(startTime)} - ${formatTime(endTime)}</div>
        ${reminder.location ? `<div class="reminder-location">📍 ${reminder.location}</div>` : ''}
        ${reminder.description ? `<div class="reminder-description">${reminder.description}</div>` : ''}
    `;
    
    // 显示弹窗
    modal.style.display = 'flex';
    
    // 播放提醒音效（如果浏览器支持）
    playReminderSound();
    
    // 如果支持通知API，也发送桌面通知
    showDesktopNotification(reminder);
}

// 关闭提醒弹窗
function closeReminderModal() {
    const modal = document.getElementById('schedule-reminder-modal');
    if (modal) {
        modal.style.display = 'none';
    }
    
    // 标记提醒已查看
    if (currentReminder) {
        markReminderAsViewed(currentReminder.id);
        currentReminder = null;
    }
}

// 延迟提醒
function snoozeReminder(minutes) {
    if (!currentReminder) return;
    
    const reminderId = currentReminder.id;
    const snoozeTime = new Date(Date.now() + minutes * 60000);
    
    // 清除现有的延迟定时器
    if (snoozeTimers.has(reminderId)) {
        clearTimeout(snoozeTimers.get(reminderId));
    }
    
    // 设置新的延迟定时器
    const timer = setTimeout(() => {
        showScheduleReminderModal(currentReminder);
        snoozeTimers.delete(reminderId);
    }, minutes * 60000);
    
    snoozeTimers.set(reminderId, timer);
    
    // 关闭当前弹窗
    closeReminderModal();
    
    // 显示延迟确认消息
    showMessage(`已设置${minutes}分钟后再次提醒`, 'info');
}

// 标记日程为已完成
async function markAsCompleted() {
    if (!currentReminder) return;
    
    try {
        const response = await fetch(`http://localhost:3000/api/schedules/${currentReminder.id}/complete`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (response.ok) {
            showMessage('日程已标记为完成', 'success');
            closeReminderModal();
            
            // 刷新日程数据
            if (typeof loadScheduleData === 'function') {
                loadScheduleData();
            }
        } else {
            showMessage('标记完成失败', 'error');
        }
    } catch (error) {
        console.error('标记日程完成失败:', error);
        showMessage('标记完成失败', 'error');
    }
}

// 标记提醒为已查看
async function markReminderAsViewed(reminderId) {
    try {
        await fetch(`http://localhost:3000/api/schedule-reminders/${reminderId}/viewed`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            }
        });
    } catch (error) {
        console.error('标记提醒已查看失败:', error);
    }
}

// 播放提醒音效
function playReminderSound() {
    try {
        // 创建音频上下文
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        
        // 创建振荡器
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        
        // 连接节点
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        // 设置音频参数
        oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
        oscillator.frequency.setValueAtTime(1000, audioContext.currentTime + 0.1);
        oscillator.frequency.setValueAtTime(800, audioContext.currentTime + 0.2);
        
        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);
        
        // 播放音效
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.3);
    } catch (error) {
        console.log('无法播放提醒音效:', error);
    }
}

// 显示桌面通知
function showDesktopNotification(reminder) {
    // 检查浏览器是否支持通知
    if (!('Notification' in window)) {
        return;
    }
    
    // 检查通知权限
    if (Notification.permission === 'granted') {
        createNotification(reminder);
    } else if (Notification.permission !== 'denied') {
        Notification.requestPermission().then(permission => {
            if (permission === 'granted') {
                createNotification(reminder);
            }
        });
    }
}

// 创建桌面通知
function createNotification(reminder) {
    const startTime = new Date(reminder.start_time);
    const options = {
        icon: '/favicon.ico',
        body: `时间: ${formatDateTime(startTime)}\n${reminder.location ? `地点: ${reminder.location}\n` : ''}${reminder.description || ''}`,
        tag: `schedule-${reminder.id}`,
        requireInteraction: true
    };
    
    const notification = new Notification(`📅 ${reminder.title}`, options);
    
    // 点击通知时聚焦到窗口
    notification.onclick = function() {
        window.focus();
        notification.close();
    };
    
    // 5秒后自动关闭
    setTimeout(() => {
        notification.close();
    }, 5000);
}

// 页面加载时初始化提醒功能
document.addEventListener('DOMContentLoaded', function() {
    // 延迟初始化，确保其他功能已加载
    setTimeout(initScheduleReminder, 3000);
});

// 页面卸载时清理定时器
window.addEventListener('beforeunload', function() {
    if (reminderCheckInterval) {
        clearInterval(reminderCheckInterval);
    }
    
    // 清理所有延迟定时器
    snoozeTimers.forEach(timer => clearTimeout(timer));
    snoozeTimers.clear();
});

// 调试信息
console.log('Office AI 脚本加载完成');
console.log('演示账户: 用户名: 111, 密码: Qw123456');
console.log('多会话管理功能已启用');
console.log('全屏预览功能已增强');
console.log('知识库管理功能已加载');
console.log('RAG问答功能已加载');
console.log('智能日程功能已加载');
console.log('个人资料功能已加载');
console.log('待办事项管理功能已加载');
console.log('搜索日程功能已加载');
console.log('日程提醒功能已加载');