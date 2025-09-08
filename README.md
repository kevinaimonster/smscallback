# 腾讯云短信回调接收器

一个简单的 Node.js 应用，用于接收和展示腾讯云短信服务的状态回调。

## 功能特性

- 接收腾讯云短信状态回调
- 使用 SQLite 数据库存储回调记录
- Web 界面展示回调历史记录
- 支持分页查看
- 支持删除单条记录或清空所有记录
- 自动刷新（每30秒）
- 飞书机器人实时通知（可选）

## 安装

```bash
# 安装依赖
npm install
```

## 运行

```bash
# 启动服务器
npm start

# 或者使用开发模式（支持热重载）
npm run dev
```

服务器默认运行在 `http://localhost:3000`

## 使用说明

1. **配置回调地址**
   - 在腾讯云短信控制台配置回调地址为: `http://你的服务器地址:3000/sms/callback`
   - 如果是本地测试，需要使用内网穿透工具（如 ngrok）将本地服务暴露到公网

2. **查看回调记录**
   - 访问 `http://localhost:3000` 查看所有回调记录
   - 页面会显示回调的详细信息，包括手机号、发送状态、错误信息等

3. **配置飞书通知（可选）**
   - 在飞书群聊中添加自定义机器人
   - 获取 Webhook 地址
   - 配置环境变量 `FEISHU_WEBHOOK`
   - 收到回调时会自动发送通知到飞书群

4. **API 端点**
   - `POST /sms/callback` - 接收腾讯云短信回调
   - `GET /api/callbacks` - 获取回调记录列表（支持分页）
   - `DELETE /api/callbacks/:id` - 删除指定记录
   - `DELETE /api/callbacks` - 清空所有记录

## 数据库

应用使用 SQLite 数据库，数据文件自动创建在项目根目录：`sms_callbacks.db`

## 环境变量

创建 `.env` 文件（可参考 `.env.example`）：

- `PORT` - 服务器端口（默认: 3000）
- `FEISHU_WEBHOOK` - 飞书机器人 Webhook 地址
- `ENABLE_FEISHU_NOTIFY` - 是否启用飞书通知（默认: true，设置为 false 禁用）

## 注意事项

- 确保服务器能够被腾讯云服务访问到
- 回调接口返回 `{"result": 0, "errmsg": "OK"}` 表示成功接收
- 所有回调数据都会保存到本地数据库中