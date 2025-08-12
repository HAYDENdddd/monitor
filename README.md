# ERC20 Transfer Tracker

一个使用 Viem 索引链上 ERC20 转账数据的全栈应用，前端使用 React + Reown AppKit，后端使用 Node.js + SQLite。

## 功能特性

- 🔍 **链上数据索引**: 使用 Viem 实时索引 ERC20 转账事件
- 💾 **数据存储**: SQLite 数据库存储转账记录
- 🔗 **钱包连接**: 使用 Reown AppKit 连接多种钱包
- 📊 **转账展示**: 实时查看用户的转账历史记录
- 🔄 **自动同步**: 定时同步最新的链上数据
- 📱 **响应式设计**: 支持桌面和移动端

## 项目结构

```
├── frontend/          # React 前端应用
│   ├── src/
│   │   ├── config/    # 钱包配置
│   │   ├── App.jsx    # 主应用组件
│   │   └── main.jsx   # 应用入口
│   └── package.json
├── backend/           # Node.js 后端服务
│   ├── src/
│   │   ├── database/  # 数据库相关
│   │   ├── indexer/   # ERC20 索引器
│   │   ├── routes/    # API 路由
│   │   └── index.js   # 服务入口
│   └── package.json
└── .env.example       # 环境变量模板
```

## 快速开始

### 1. 环境准备

确保已安装 Node.js (版本 18+)

### 2. 克隆并安装依赖

```bash
# 安装所有依赖
npm run install:all
```

### 3. 配置环境变量

复制环境变量模板并填入配置：

```bash
cp .env.example .env
```

编辑 `.env` 文件，填入以下配置：

```env
# 前端配置
VITE_PROJECT_ID=your_reown_project_id_here
VITE_RPC_URL=https://eth-mainnet.g.alchemy.com/v2/your_api_key
VITE_API_BASE_URL=http://localhost:3001

# 后端配置
PORT=3001
RPC_URL=https://eth-mainnet.g.alchemy.com/v2/your_api_key
ERC20_CONTRACT_ADDRESS=0x1234567890123456789012345678901234567890
START_BLOCK=18000000
DB_PATH=./data/transfers.db
```

#### 配置说明：

- **VITE_PROJECT_ID**: 从 [Reown Cloud](https://cloud.reown.com) 获取的项目 ID
- **RPC_URL**: 以太坊 RPC 节点地址（推荐使用 Alchemy 或 Infura）
- **ERC20_CONTRACT_ADDRESS**: 要索引的 ERC20 代币合约地址
- **START_BLOCK**: 开始索引的区块号

### 4. 启动应用

#### 启动后端服务：

```bash
npm run dev:backend
```

后端服务将在 `http://localhost:3001` 启动

#### 启动前端应用：

```bash
npm run dev:frontend
```

前端应用将在 `http://localhost:3000` 启动

## API 接口

### 获取转账记录

```
GET /api/transfers/:address
```

查询参数：
- `page`: 页码（默认 1）
- `limit`: 每页数量（默认 50）
- `type`: 转账类型（`incoming` | `outgoing`）

### 获取转账统计

```
GET /api/transfers/:address/stats
```

### 获取索引器状态

```
GET /api/indexer/status
```

## 开发说明

### 数据库结构

**transfers 表**：
- `transaction_hash`: 交易哈希
- `block_number`: 区块号
- `from_address`: 发送地址
- `to_address`: 接收地址
- `amount`: 转账金额
- `timestamp`: 时间戳
- `contract_address`: 合约地址

### 索引器工作原理

1. 监听指定 ERC20 合约的 Transfer 事件
2. 批量获取历史事件数据
3. 存储到 SQLite 数据库
4. 定时同步最新数据（每 5 分钟）

### 前端钱包集成

使用 Reown AppKit 支持多种钱包：
- MetaMask
- WalletConnect
- Coinbase Wallet
- 等主流钱包

## 部署

### 生产环境构建

```bash
# 构建前端
npm run build:frontend

# 启动后端
npm run start:backend
```

### 环境变量配置

生产环境需要配置：
- 生产环境的 RPC 节点
- 数据库路径
- CORS 设置
- SSL 证书（如需要）

## 故障排除

### 常见问题

1. **钱包连接失败**
   - 检查 `VITE_PROJECT_ID` 是否正确
   - 确认网络配置是否匹配

2. **后端启动失败**
   - 检查 RPC 节点是否可访问
   - 确认合约地址格式正确

3. **数据同步缓慢**
   - 调整 `BLOCKS_PER_BATCH` 参数
   - 检查 RPC 节点速率限制

### 日志查看

后端服务会输出详细的索引日志，包括：
- 索引进度
- 错误信息
- 数据库操作状态

## 技术栈

- **前端**: React, Vite, Reown AppKit, Wagmi, Viem
- **后端**: Node.js, Express, SQLite
- **区块链**: Viem (以太坊交互)
- **样式**: 原生 CSS

## 许可证

MIT License