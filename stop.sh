# !/bin/bash

# Loongnix系统一键关闭脚本
# 项目目录: /opt/Office_ai

# 杀死后端服务
pkill -f "npm start"

# 杀死前端服务
pkill -f "python3 -m http.server 8000"

echo "Office AI 服务已停止"