#!/bin/bash

set -e

# ===== 🎨 彩色输出 =====
GREEN='\033[0;32m'
RED='\033[0;31m'
BLUE='\033[1;34m'
YELLOW='\033[1;33m'
RESET='\033[0m'

# ===== 🌐 网络检测 =====
ping -c 1 github.com > /dev/null 2>&1 || {
    echo -e "${RED}❌ 无法连接到 GitHub，请检查网络${RESET}"
    exit 1
}

# ===== 📁 输入路径 =====
echo -e "${BLUE}请输入项目路径（支持拖入文件夹）:${RESET}"
read target_path
target_path=$(eval echo "$target_path")

if [ ! -d "$target_path" ]; then
    echo -e "${RED}❌ 路径不存在: $target_path${RESET}"
    exit 1
fi

cd "$target_path"
echo -e "${GREEN}✅ 进入项目目录: $(pwd)${RESET}"

# ===== 🧱 初始化 Git 仓库 =====
if [ ! -d .git ]; then
    echo -e "${YELLOW}⚠️ 当前目录还不是 Git 仓库。是否初始化？(y/n)${RESET}"
    read init_ans
    if [ "$init_ans" = "y" ]; then
        git init
        echo -e "${GREEN}✅ Git 仓库已初始化${RESET}"
    else
        echo -e "${RED}❌ 取消操作${RESET}"
        exit 1
    fi
fi

# ===== 🔀 分支管理 =====
current_branch=$(git symbolic-ref --short HEAD 2>/dev/null || echo "main")
echo -e "${BLUE}当前分支为：$current_branch${RESET}"
echo -e "${BLUE}是否创建/切换到其他分支？(y/n)${RESET}"
read switch_branch
if [ "$switch_branch" = "y" ]; then
    echo -e "${BLUE}请输入分支名称:${RESET}"
    read new_branch
    git checkout -B "$new_branch"
    current_branch="$new_branch"
    echo -e "${GREEN}✅ 当前分支切换为：$current_branch${RESET}"
fi

# ===== 📝 自动添加 .gitignore =====
if [ ! -f .gitignore ]; then
    echo -e "${BLUE}是否生成常用 .gitignore 文件？(y/n)${RESET}"
    read create_ignore
    if [ "$create_ignore" = "y" ]; then
        echo -e "node_modules/\n.env\n.DS_Store\n*.log\nlib/**/.git" > .gitignore
        echo -e "${GREEN}✅ 已生成 .gitignore${RESET}"
    fi
fi

# ===== 📦 添加子模块 =====
echo -e "${BLUE}是否添加 Git 子模块？(y/n)${RESET}"
read add_submodule
while [ "$add_submodule" = "y" ]; do
    echo "请输入子模块 Git 地址："
    read submodule_url
    echo "子模块路径（如 lib/forge-std）："
    read submodule_path
    git submodule add "$submodule_url" "$submodule_path"
    echo -e "${GREEN}✅ 子模块添加成功：$submodule_path${RESET}"
    echo -e "${BLUE}继续添加子模块？(y/n)${RESET}"
    read add_submodule
done

# ===== 📝 Git 提交操作 =====
git add .

if git diff --cached --quiet; then
    echo -e "${YELLOW}⚠️ 没有变更需要提交${RESET}"
else
    echo -e "${BLUE}请输入提交信息：${RESET}"
    read commit_msg
    git commit -m "$commit_msg"
    echo -e "${GREEN}✅ 已提交：$commit_msg${RESET}"
fi

# ===== 🌍 设置远程仓库 =====
if ! git remote get-url origin > /dev/null 2>&1; then
    echo -e "${BLUE}请输入 GitHub 仓库地址（如 https://github.com/yourname/repo.git）：${RESET}"
    read remote_url
    git remote add origin "$remote_url"
    echo -e "${GREEN}✅ 已设置 origin 为：$remote_url${RESET}"
else
    echo -e "${GREEN}📡 已配置远程仓库：$(git remote get-url origin)${RESET}"
fi

# ===== 🔖 打标签 =====
echo -e "${BLUE}是否打 Git 标签？(y/n)${RESET}"
read tag_ans
if [ "$tag_ans" = "y" ]; then
    echo -e "${BLUE}请输入标签名（如 v1.0.0）：${RESET}"
    read tag_name
    echo -e "${BLUE}是轻量标签还是带说明的？ (light/annotated):${RESET}"
    read tag_type
    if [ "$tag_type" = "annotated" ]; then
        git tag -a "$tag_name" -m "版本：$tag_name"
    else
        git tag "$tag_name"
    fi
    echo -e "${GREEN}✅ 已打标签：$tag_name${RESET}"
fi

# ===== 📤 推送操作 =====
echo -e "${BLUE}是否推送到远程仓库？(y/n)${RESET}"
read push_ans
if [ "$push_ans" = "y" ]; then
    git push -u origin "$current_branch"
    if [ "$tag_ans" = "y" ]; then
        git push origin "$tag_name"
    fi
    git submodule update --init --recursive
    echo -e "${GREEN}🎉 项目成功推送到 GitHub！${RESET}"
else
    echo -e "${YELLOW}📌 已跳过推送操作${RESET}"
fi
