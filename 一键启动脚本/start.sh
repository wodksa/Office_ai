# !/bin/bash

# Loongnix系统一键启动脚本
# 项目目录: /opt/Office_ai

# 切换到项目目录
cd /opt/Office_ai

# 启动后端服务 (3000端口)
cd backend
npm start &
cd ..

# 启动前端服务 (8000端口)
cd /opt/Office_ai
python3 -m http.server 8000 &

echo "Office AI 服务已启动：前端 http://localhost:8000，后端 http://localhost:3000"